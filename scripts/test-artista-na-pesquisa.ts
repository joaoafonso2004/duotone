/**
 * O artista em primeiro na pesquisa (25/12, `docs/pesquisa-artista-maquete.html`, a B): quando
 * é que uma pergunta é um artista, e o que o topo mostra. Os três primeiros artistas são os da
 * resposta real a "playboi carti" (25/12).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chaveDeArtista } from '../src/lib/artistName.ts';
import { decidirDestaque, nomeJunto, pareceONome, type MusicaDaPesquisa } from '../src/lib/pesquisaPorTipo.ts';

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok    ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const a = (nome: string, legenda = '') => ({ nome, canal: `UC${nome}`, legenda, foto: null });
const m = (titulo: string, ...artistas: string[]): MusicaDaPesquisa => ({ titulo, artistas });
const CARTI = [a('Playboi Carti', '56.4M monthly listeners'), a('Ken Carson', '3.66M monthly listeners'), a('Lil Uzi Vert', '28.6M monthly listeners')];
const DELE = [m('Magnolia', 'Playboi Carti'), m('Sky', 'Playboi Carti'), m('Shoota', 'Playboi Carti', 'Lil Uzi Vert'), m('FE!N', 'Travis Scott', 'Playboi Carti')];
const decidir = (pergunta: string, artistas: ReturnType<typeof a>[], online: MusicaDaPesquisa[] | null, daBiblioteca: MusicaDaPesquisa[] = []) =>
  decidirDestaque({ pergunta, artistas, chave: chaveDeArtista, online, daBiblioteca });

caso('o nome a meio, colado ou com um engano é ele, com as músicas a prová-lo', () => {
  for (const q of ['playboi carti', 'Playboi Carti songs', 'carti', 'playboi cart', 'playboicarti', 'playboy carti', 'playboi crti', 'playbo']) {
    const d = decidir(q, CARTI, DELE);
    assert.equal(d?.artista.nome, 'Playboi Carti', q);
    assert.equal(d?.aFrente, true, q);
  }
});
caso('o nome certo não espera pelas músicas; o parecido espera', () => {
  assert.equal(decidir('playboi carti', CARTI, null)?.aFrente, true);
  assert.equal(decidir('carti', CARTI, null), undefined);
  assert.equal(decidir('carti', CARTI, []), null, 'sem músicas dele, não é ele');
});
caso('quem procura uma música fica com a música', () => {
  const park = [a('Magnolia Park', '312K monthly listeners'), a('Magnolia Electric Co.', '90K monthly listeners')];
  assert.equal(decidir('magnolia', park, DELE), null);
  assert.equal(decidir('magnolia', park, [m('Magnolia', 'Playboi Carti'), m('A', 'Magnolia Park'), m('B', 'Magnolia Park'), m('C', 'Magnolia Park')]), null, 'nem com músicas do outro');
  assert.equal(decidir('playboi carti magnolia', CARTI, DELE), null, 'artista e música é uma música');
  assert.equal(decidir('love', [a('Lovejoy', '2M monthly listeners')], [m('Love Story', 'Taylor Swift'), m('LOVE.', 'Kendrick Lamar')]), null);
});
caso('um artista pequeno com o nome de uma música fica por baixo dela', () => {
  const pequeno = [a('Magnolia', '12K monthly listeners')];
  assert.equal(decidir('magnolia', pequeno, DELE)?.aFrente, false);
  assert.equal(decidir('magnolia', pequeno, null), undefined, 'espera-se pelas músicas');
  assert.equal(decidir('magnolia', pequeno, DELE, [m('Porch', 'Magnolia')])?.aFrente, true, 'a não ser que o tenhas');
  assert.equal(decidir('magnolia', [a('Magnolia', '4M monthly listeners')], DELE)?.aFrente, true, 'ou que seja grande');
});
caso('um nome por que ele é conhecido ganha a um homónimo pequeno', () => {
  // Os três primeiros da resposta real a "ye" (26/12), e a música que aparecia em cima.
  const YE = [a('Kanye West', '336M monthly listeners'), a('¥$', '85.3K fans'), a('¡Ye!')];
  const burna = [m('Ye', 'Burna Boy')];
  const d = decidir('ye', YE, burna);
  assert.deepEqual([d?.artista.nome, d?.aFrente], ['Kanye West', true]);
  assert.equal(decidir('ye', YE, null), undefined, 'espera-se pelas músicas');
  assert.equal(decidir('ye', YE, burna, [m('Outra', '¡Ye!')])?.artista.nome, '¡Ye!', 'a não ser que tenhas o pequeno');
  assert.equal(decidir('isak', [a('Isak Danielson', '2.1M monthly listeners'), a('Isak', '1.6K fans')], [])?.artista.nome, 'Isak', 'um nome que só começa igual não tira o lugar');
  assert.equal(decidir('magnolia', [CARTI[0]!, a('Magnolia', '12K monthly listeners')], DELE)?.artista.nome, 'Magnolia', 'nem quem tem uma música com esse nome');
  assert.equal(decidir('isak', [a('Outro', '1.2M monthly listeners'), a('Isak', '90K monthly listeners')], [])?.artista.nome, 'Isak', 'nem quem é só um pouco maior');
});
caso('nomes noutros alfabetos, e com símbolos', () => {
  for (const nome of ['米津玄師', 'Скриптонит', 'عمرو دياب']) {
    assert.ok(nomeJunto(nome, chaveDeArtista), nome);
    assert.equal(decidir(nome, [a(nome, '5M monthly listeners')], null)?.artista.nome, nome);
  }
  assert.equal(decidir('скрип', [a('Скриптонит')], [m('a', 'Скриптонит'), m('b', 'Скриптонит'), m('c', 'Скриптонит')])?.artista.nome, 'Скриптонит');
  assert.equal(decidir('米津玄師', [a('宇多田ヒカル', '5M monthly listeners')], DELE), null, 'um alfabeto sem chave não dá qualquer um');
  assert.equal(decidir('pink', [a('P!nk', '40M monthly listeners')], null)?.artista.nome, 'P!nk');
});
caso('os enganos têm limite', () => {
  const p = (q: string, n: string) => pareceONome(q, n, chaveDeArtista);
  assert.equal(p('drke', 'Drake'), true);
  assert.equal(p('kendrick l', 'Kendrick Lamar'), true);
  assert.equal(p('lamar kendrick', 'Kendrick Lamar'), true);
  for (const [q, n] of [['sia', 'Sade'], ['adele', 'Abel'], ['isak telescopio', 'Isak'], ['ab', 'Drake'], ['', 'Drake'], ['k', 'Kendrick Lamar']] as const) assert.equal(p(q, n), false, `${q} / ${n}`);
});
caso('uma falha do pedido volta a tentar, poucas vezes e sem intervalo', () => {
  const hook = ler('src/hooks/usePesquisaPorTipo.ts');
  assert.match(hook, /const NOVAS_TENTATIVAS_MS = \[1500, 6000\];/);
  assert.match(hook, /const espera = NOVAS_TENTATIVAS_MS\[vez\+\+\];\n\s+if \(espera\) timer = setTimeout\(tentar, espera\);/);
  assert.match(hook, /aoVoltar\(\(\) => \{ if \(falhou\)/, 'e quando a rede volta');
  assert.doesNotMatch(hook, /setInterval/);
});
caso('as duas apps: o cartão, as músicas dele por baixo, e o melhor resultado só para uma música', () => {
  const ios = ler('src/screens/SearchScreen.tsx'), pc = ler('src/desktop/paginas/BibliotecaPages.web.tsx');
  assert.match(ios, /const melhor = destaque\?\.aFrente \? null : naBiblioteca\[0\]/);
  assert.match(ios, /useSemSalto\(destaque \? /, 'entra sem saltar');
  for (const [nome, s] of [['iPhone', ios], ['PC', pc]] as const) {
    assert.match(s, /<ArtistaNaPesquisa key=/, nome);
    assert.match(s, /tuasDele\.includes\(t\) \? tuasDele : undefined/, `${nome}: a fila são só as tuas`);
    assert.ok(s.includes('>Songs<') && s.includes('>See all<'), nome);
  }
  assert.ok(ios.indexOf('{destaque?.aFrente ? cartaoDoDestaque') < ios.indexOf('{musicasDele.map(') && ios.indexOf('{musicasDele.map(') < ios.indexOf('{melhor ? <MelhorResultado'));
  assert.match(ler('src/desktop/ArtistaNaPesquisa.web.tsx'), /referrerPolicy="no-referrer"/, 'com Referer as fotografias dão 429');
});

console.log(falhas ? `\n${falhas} falharam` : '\ntudo bem');
process.exit(falhas ? 1 : 0);
