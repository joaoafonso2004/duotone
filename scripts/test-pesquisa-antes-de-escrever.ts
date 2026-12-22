/**
 * A pesquisa antes de escrever (20/12, `docs/pesquisa-maquete.html`, a P1): o
 * "Recent searches" em etiquetas em cima (tiram-se a segurar, 22/12), o "Sent to you" (a inbox que o Social já
 * tem, sem as guardadas) e o "You opened" (só do aparelho, por conta). Sem o cartão
 * "What's playing?" (o João: "remove o quadrado"). As regras são puras; a
 * ligação lê-se como TEXTO.
 *
 * Correr: node --experimental-strip-types scripts/test-pesquisa-antes-de-escrever.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { abertoDaMusica, juntarAberto, lerAbertos, MAXIMO_DE_ABERTOS, rotuloDoAberto, type AbertoDaPesquisa } from '../src/lib/abertosDaPesquisa.ts';
import { DIAS_DAS_ENVIADAS, enviadasParaTi } from '../src/lib/enviadasParaTi.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
// Os finais de linha do Windows (o CI faz checkout com CRLF): tudo em LF.
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const faixa = (id: string) => ({ source: 'youtube', sourceId: id, title: `Song ${id}`, artist: 'Artist', album: null, artworkUrl: `https://img/${id}.jpg`, durationSeconds: 180 }) as never;
const artista = (canal: string): AbertoDaPesquisa => ({ tipo: 'artista', chave: canal, nome: `Artist ${canal}`, capa: null, canal });

console.log('\nYou opened');
caso('o mais recente à frente, sem repetir, e com teto', () => {
  let l = juntarAberto([], artista('a'));
  l = juntarAberto(l, artista('b'));
  l = juntarAberto(l, artista('a'));
  assert.deepEqual(l.map((a) => a.chave), ['a', 'b'], 'o mesmo aberto outra vez sobe');
  for (let i = 0; i < 20; i++) l = juntarAberto(l, artista(`x${i}`));
  assert.equal(l.length, MAXIMO_DE_ABERTOS);
  // Um álbum e um artista com a mesma chave são coisas diferentes.
  const juntos = juntarAberto([artista('k')], { tipo: 'album', chave: 'k', nome: 'Album', capa: null, id: 'k' });
  assert.equal(juntos.length, 2);
});
caso('uma música guarda a faixa, e os rótulos são os da interface', () => {
  const m = abertoDaMusica(faixa('s1'));
  assert.equal(m.tipo, 'musica');
  assert.equal(m.chave, 'youtube:s1');
  assert.equal(rotuloDoAberto(m), 'Song');
  assert.equal(rotuloDoAberto(artista('a')), 'Artist');
  assert.equal(rotuloDoAberto({ tipo: 'playlist', chave: 'p', nome: 'P', capa: null, id: 'p' }), 'Playlist');
});
caso('o que vem do disco não é de confiança', () => {
  assert.deepEqual(lerAbertos(null), []);
  assert.deepEqual(lerAbertos('{não é json'), []);
  assert.deepEqual(lerAbertos('{"a":1}'), []);
  const lidos = lerAbertos(JSON.stringify([
    artista('a'),
    { tipo: 'artista', chave: 'sem-canal', nome: 'X' },
    { tipo: 'album', chave: 'al', nome: 'Album', id: 'al', capa: 42 },
    { tipo: 'musica', chave: 'youtube:s1', nome: 'Song', faixa: faixa('s1') },
    { tipo: 'musica', chave: 'm2', nome: 'Song', faixa: { title: 'sem id' } },
    { tipo: 'outro', chave: 'z', nome: 'Z' },
  ]));
  assert.deepEqual(lidos.map((a) => `${a.tipo}:${a.chave}`), ['artista:a', 'album:al', 'musica:youtube:s1']);
  assert.equal(lidos[1].capa, null, 'uma capa que não é texto sai');
});

console.log('\nSent to you');
const agora = Date.parse('2026-12-20T12:00:00Z');
const recebida = (id: string, sourceId: string | null, diasAtras: number, itemType = 'track') => ({
  id, itemType, trackData: sourceId ? faixa(sourceId) : null,
  createdAt: new Date(agora - diasAtras * 86_400_000).toISOString(),
});
caso('as mais recentes, só músicas, uma por música, sem as guardadas e sem as velhas', () => {
  const lista = [
    recebida('1', 'a', 5),
    recebida('2', 'b', 1),
    recebida('3', 'a', 0.5),                  // a mesma música, mandada outra vez: fica a mais recente
    recebida('4', null, 0.2, 'playlist'),     // uma playlist não é uma música
    recebida('5', 'g', 2),                    // guardada: já não é preciso lembrar
    recebida('6', 'velha', DIAS_DAS_ENVIADAS + 1),
    recebida('7', 'c', 3),
    recebida('8', 'd', 4),
  ];
  const r = enviadasParaTi(lista, (f: { sourceId: string }) => f.sourceId === 'g', agora);
  assert.deepEqual(r.map((x) => x.id), ['3', '2', '7'], 'três, da mais recente para trás');
});

console.log('\na ligação');
caso('sem o cartão "What\'s playing?": o ouvido vive no campo', () => {
  const antes = ler('src/components/AntesDeEscrever.tsx');
  // Sem os comentários (que contam porque é que o cartão saiu).
  const codigo = antes.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(codigo, /What's playing|ear-outline|setAReconhecer/);
  assert.match(antes, /enviadasParaTi\(recebidas, \(f\) => guardadas\.has\(savedKey\(f\)\) && !guardadasAqui/, 'a inbox do Social, sem pedidos');
  assert.match(antes, /useSemSalto\(`\$\{enviadas\.length\}:\$\{abertos\.length\}:\$\{historico\.length\}`\);/);
  assert.ok(!/supabase|getInboxItems|fetch\(/.test(antes), 'não vai à rede ao abrir');
  // As pesquisas em cima, no lugar do cartão (o João, 20/12); depois o Sent to you e o You opened.
  const ordem = ['>Recent searches<', '>Sent to you<', '>You opened<'].map((t) => codigo.indexOf(t));
  assert.ok(ordem.every((i) => i > 0) && ordem[0]! < ordem[1]! && ordem[1]! < ordem[2]!, `ordem ${ordem}`);
});
caso('o que se abre da pesquisa fica lembrado (artista, álbum ou playlist, música)', () => {
  const ecra = ler('src/screens/SearchScreen.tsx');
  assert.match(ecra, /lembrarAberto\(\{ tipo: 'artista', chave: a\.canal, nome: a\.nome, capa: a\.foto, canal: a\.canal \}\);/);
  assert.match(ecra, /lembrarAberto\(\{ tipo: tipoAtivo === 'playlists' \? 'playlist' : 'album', chave: item\.id/);
  assert.match(ecra, /const tocarDaPesquisa = [\s\S]{0,120}gravarPesquisa\(\);\n\s+lembrarAberto\(abertoDaMusica\(t\)\);/);
  assert.ok((ecra.match(/tocarDaPesquisa\(t/g) ?? []).length >= 4, 'o melhor, as tuas, pela letra e os outros resultados');
  const loja = ler('src/state/abertosDaPesquisa.ts');
  assert.match(loja, /const chave = \(conta: string\) => `abertos-da-pesquisa:v1:\$\{conta\}`;/, 'por conta');
  assert.match(loja, /idDaConta\(\)/, 'sem ir ao Auth');
});
caso('segurar numa etiqueta tira-a com as parecidas, da conta e do aparelho, com "Undo"', () => {
  const api = ler('src/api/searchHistory.ts');
  assert.match(api, /\.from\('search_history'\)\.delete\(\)\.eq\('user_id', uid\)\.in\('query', todas\)/);
  assert.match(api, /for \(const x of todas\) await removeLocal\(x\);/);
  const etiqueta = ler('src/components/AntesDeEscrever.tsx');
  assert.match(etiqueta, /onLongPress=\{\(\) => aoTirarPesquisa\(q\)\}/);
  assert.match(etiqueta, /accessibilityActions=\{\[\{ name: 'delete', label: 'Remove' \}\]\}/, 'e o VoiceOver também a tira');
  assert.match(ler('src/screens/SearchScreen.tsx'), /desfazer: \(\) => addSearchHistoryEntry\(q\)\.then\(setHistory\)/);
  assert.match(ler('src/lib/prefs.ts'), /export async function removeSearchHistoryEntry\(query: string\)/);
  assert.match(ler('src/screens/SearchScreen.tsx'), /setHistory\(\(h\) => h\.filter\(\(x\) => x !== q\)\);\n\s+void removeSearchHistoryEntry\(q\);/);
});

console.log(falhas ? `\n  ${falhas} caso(s) falharam.\n` : '\n  Todos os casos passaram.\n');
process.exit(falhas ? 1 : 0);
