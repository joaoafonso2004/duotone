// A Home com vida do iPhone (10/12, o João escolheu a Home A, as peças R2, M2 e S1 e o
// Made for you F3 em docs/home-viva-maquete.html): as capas novas, o "Your mixes" e os
// amigos em capas grandes com quem as ouve.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { corDoNome, PALETA_DAS_CAPAS } from '../src/lib/capasDaHome.ts';
import {
  albunsDeQueGostas, artistaParaMaisComo, artistasParaTi, escolherParaHoje, modoDoAgora, paraComecar, pertoDeQuem, pesosDoGosto, sorteDe,
  type Candidata,
} from '../src/lib/homeViva.ts';
import { esquecer, ordemAprendida, parametros, semFormasSeguidas, somar, type Contadores } from '../src/lib/ordemDaHome.ts';

const ler = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const HOME = ler('src/screens/SearchScreen.tsx') + ler('src/components/PrateleirasDaHome.tsx');
const CAPAS = ler('src/components/CapasDaHome.tsx');

console.log('as capas (R2 e M2)');
caso('a cor sai do nome: a mesma sempre, e da paleta', () => {
  assert.equal(corDoNome('Playboi Carti radio'), corDoNome('Playboi Carti radio'));
  for (const n of ['Future', 'Gunnr', 'Your mixes', '']) assert.ok(PALETA_DAS_CAPAS.includes(corDoNome(n) as never));
  assert.ok(new Set(['Future', 'Gunnr', 'Isak', 'Yeat', 'Destroy Lonely', 'Lil Uzi Vert', 'Juice WRLD'].map(corDoNome)).size >= 3, 'não é tudo da mesma cor');
});
caso('o rádio leva as caras do artista e de dois parecidos, e a etiqueta RADIO', () => {
  assert.match(CAPAS, /export function CapaDoRadio/);
  assert.match(CAPAS, />RADIO</);
  assert.match(HOME, /case 'radios': return <PrateleiraDeMisturas titulo="Radio" lista=\{radiosAMostrar\} forma="radio" /);
  assert.match(HOME, /<CapaDoRadio artista=\{artista\} vizinhos=\{nomes\.slice\(0, 2\)\}/);
});
caso('a mistura é uma capa com a risca do nome, e não o mosaico', () => {
  assert.match(HOME, /<CapaDaMistura capa=\{capa\} nome=\{m\.nome\}/);
  assert.doesNotMatch(HOME, /styles\.mosaico/);
});

console.log('\nas secções');
caso('"Your mixes" junta os estilos, os géneros e as playlists de artista', () => {
  assert.match(HOME, /const listas = \[misturasDeEstilo, generos, misturasDeArtista\];/);
  assert.match(HOME, /<PrateleiraDeMisturas titulo="Your mixes" lista=\{asMisturas\} /);
  assert.doesNotMatch(HOME, /case 'generos'|case 'playlists'/);
  const ap = ler('src/lib/aparencia.ts');
  assert.match(ap, /estilos: 'Your mixes'/);
  assert.doesNotMatch(ap, /'generos'|'playlists'/);
});
caso('os favoritos dos amigos em capas grandes, com quem os ouve', () => {
  assert.match(HOME, /case 'amigos': return <PrateleiraDeFaixas nome="amigos" title="Your friends' favourites" data=\{amigosAMostrar\} chegou=\{jaChegou\('amigos'\)\} aoAbrirAcoes=\{abrirAcoes\} largura=\{LADO_DE_HOJE\} porque=\{porqueDoAmigo\} \/>/);
  assert.match(ler('src/lib/seccoesDaHome.ts'), /`Loved by \$\{nomes\[0\]\}`/);
});
caso('os textos novos têm francês', () => {
  const fr = ler('src/i18n/fr.ts');
  for (const k of ['"Your mixes"', '"Loved by {0}"', '"Loved by {0} +{1:n}"', '"Daily mix {0:n}"', '"{0:n} new today"', '"NEW SINGLE"']) {
    assert.ok(fr.includes(`${k}:`), k);
  }
});

console.log('\nPicked for today');
const cand = (id: string, artista: string, fonte: Candidata<string>['fonte'], porque = 'x'): Candidata<string> => ({ faixa: id, chave: id, artista, porque, fonte });
const muitas: Candidata<string>[] = [
  ...['a', 'b', 'c', 'd', 'e'].map((x) => cand(`i${x}`, `art-i${x}`, 'inedita', 'Unheard')),
  ...['a', 'b', 'c', 'd', 'e'].map((x) => cand(`m${x}`, `art-m${x}`, 'amigo', 'Loved by Rita')),
  ...['a', 'b', 'c', 'd', 'e'].map((x) => cand(`d${x}`, `art-d${x}`, 'descoberta', 'Close to Future')),
];
caso('oito, no máximo três de cada fonte, e um artista uma vez só', () => {
  const r = escolherParaHoje([...muitas, cand('outra', 'art-ia', 'amigo')], () => 0.5, 7);
  assert.equal(r.length, 8);
  for (const f of ['inedita', 'amigo', 'descoberta']) assert.ok(r.filter((c) => c.fonte === f).length <= 3, f);
  assert.equal(new Set(r.map((c) => c.artista)).size, r.length);
});
caso('a mesma semente dá a mesma escolha; outra abertura, outra', () => {
  const a = escolherParaHoje(muitas, () => 0.5, 7).map((c) => c.chave);
  assert.deepEqual(escolherParaHoje(muitas, () => 0.5, 7).map((c) => c.chave), a);
  const outras = [1, 2, 3, 4, 5].map((s) => escolherParaHoje(muitas, () => 0.5, s).map((c) => c.chave).join());
  assert.ok(outras.some((o) => o !== a.join()), 'muda com a abertura');
});
caso('a sorte de uma música não muda quando chegam outras', () => {
  assert.equal(sorteDe('ia', 9), sorteDe('ia', 9));
  const so = escolherParaHoje(muitas.slice(0, 10), () => 0.5, 9).filter((c) => c.fonte === 'inedita').map((c) => c.chave);
  const com = escolherParaHoje(muitas, () => 0.5, 9).filter((c) => c.fonte === 'inedita').map((c) => c.chave);
  assert.deepEqual(com, so, 'as descobertas que chegam depois não baralham as outras');
});
caso('o gosto pesa: o artista que mais se ouve sai quase sempre', () => {
  let vezes = 0;
  for (let s = 0; s < 200; s++) {
    if (escolherParaHoje(muitas, (k) => (k === 'art-da' ? 1 : 0.05), s).some((c) => c.chave === 'da')) vezes++;
  }
  assert.ok(vezes > 150, `saiu ${vezes} em 200`);
});

console.log('\no gosto, o More like e os artistas');
caso('o agora pesa 60 % e o sempre 40 %; sem perfil, a raiz das escutas da conta', () => {
  const p = pesosDoGosto(new Map([['a', 10], ['b', 0]]), new Map([['a', 5], ['b', 10]]));
  assert.ok(Math.abs(p.get('a')! - (0.6 + 0.2)) < 1e-9);
  assert.ok(Math.abs(p.get('b')! - 0.4) < 1e-9);
  const c = pesosDoGosto(null, null, [{ chave: 'x', escutas: 100 }, { chave: 'y', escutas: 25 }]);
  assert.equal(c.get('x'), 1);
  assert.equal(c.get('y'), 0.5);
});
caso('o More like é o primeiro do agora com novas que cheguem', () => {
  const novas = new Map([['uzi', ['1', '2']], ['gunnr', ['1', '2', '3', '4', '5']]]);
  assert.deepEqual(artistaParaMaisComo([{ chave: 'uzi', nome: 'Lil Uzi Vert' }, { chave: 'gunnr', nome: 'Gunnr' }], (k) => novas.get(k) ?? []),
    { chave: 'gunnr', nome: 'Gunnr' });
  assert.equal(artistaParaMaisComo([{ chave: 'uzi', nome: 'Lil Uzi Vert' }], (k) => novas.get(k) ?? []), null);
});
caso('os artistas para ti: vizinhos nunca ouvidos, primeiro os que estão perto de mais dos teus', () => {
  const viz: Record<string, string[]> = { future: ['Nettspend', 'Lil Uzi Vert', 'Che'], carti: ['Che', 'Nettspend', 'Osamason'], gunnr: ['Bladee'] };
  const r = artistasParaTi(
    [{ chave: 'future', nome: 'Future', peso: 1 }, { chave: 'carti', nome: 'Playboi Carti', peso: 0.8 }, { chave: 'gunnr', nome: 'Gunnr', peso: 0.3 }],
    (k) => viz[k] ?? [], new Set(['lil uzi vert']), (n) => n.toLowerCase(),
  );
  assert.deepEqual(r.map((a) => a.nome).slice(0, 2).sort(), ['Che', 'Nettspend']);
  assert.ok(!r.some((a) => a.nome === 'Lil Uzi Vert'), 'o que já se ouviu não entra');
  assert.ok(!r.some((a) => a.nome === 'Future'), 'os teus não entram');
  assert.equal(r.find((a) => a.nome === 'Nettspend')!.perto[0], 'Future');
  assert.equal(pertoDeQuem(r)['bladee'], 'Gunnr');
});

console.log('\nStart listening e os álbuns');
caso('o modo do agora é o que soma mais escutas recentes', () => {
  const modos = [{ chaves: ['carti', 'uzi'] }, { chaves: ['gunnr', 'isak'] }];
  assert.equal(modoDoAgora(modos, new Map([['gunnr', 5], ['isak', 4], ['carti', 6]])), 1);
  assert.equal(modoDoAgora(modos, new Map()), -1);
});
caso('a sessão intercala uma conhecida e uma nova, sem repetidas, e enche do lado que tem', () => {
  assert.deepEqual(paraComecar(['k1', 'k2', 'k3'], ['n1', 'k2', 'n2'], (x) => x, 5), ['k1', 'n1', 'k2', 'k3', 'n2']);
  assert.deepEqual(paraComecar(['k1'], ['n1', 'n2', 'n3'], (x) => x, 3), ['k1', 'n1', 'n2']);
});
caso('os álbuns: três músicas ou mais, pelo campo da biblioteca, sem os "álbuns" com o nome do artista', () => {
  const f = (album: string | null, artista: string) => ({ album, artista });
  const lib = [f('Die Lit', 'Playboi Carti'), f('Die Lit', 'Playboi Carti'), f('Die Lit', 'Playboi Carti'), f('Die Lit', 'Playboi Carti'),
    f('Eternal Atake', 'Lil Uzi Vert'), f('Eternal Atake', 'Lil Uzi Vert'), f('Eternal Atake', 'Lil Uzi Vert'),
    f('Pluto', 'Future'), f('Pluto', 'Future'), f('Gunnr', 'Gunnr'), f('Gunnr', 'Gunnr'), f('Gunnr', 'Gunnr'), f(null, 'X')];
  const r = albunsDeQueGostas(lib, (t) => t.album, (t) => t.artista);
  assert.deepEqual(r.map((a) => [a.album, a.faixas.length]), [['Die Lit', 4], ['Eternal Atake', 3]]);
});

console.log('\nas secções na Home');
caso('as cinco secções novas estão no Customise, na ordem da maquete, e a Home desenha-as', () => {
  const ap = ler('src/lib/aparencia.ts');
  assert.match(ap, /'escolhidas', 'maisComo', 'radios', 'comecar', 'albuns', 'estilos', 'artistas',\n\s+'amigos', 'decadas'/);
  for (const x of ['escolhidas', 'maisComo', 'comecar', 'albuns', 'artistas']) assert.match(HOME, new RegExp(`case '${x}': return`), x);
});
caso('quem tinha a ordem de origem antiga passa à da Home A; quem mexeu fica com a sua', () => {
  const ap = ler('src/lib/aparencia.ts');
  assert.match(ap, /if \(eOrdemDeOrigem\(ordem\)\) return \[\.\.\.SECOES_DA_HOME\];/);
  assert.match(ap, /return igual\(SECOES_DA_HOME\) \|\| igual\(ORDEM_DE_ORIGEM_ANTERIOR\);/);
});
caso('nada se repete: o Picked for today tira dos amigos, e o More like tira o rádio do artista', () => {
  assert.match(HOME, /const amigosAMostrar = useMemo\(\(\) => dosAmigos\.filter\(\(t\) => !porqueDaEscolha\.has\(trackKey\(t\)\)\)/);
  assert.match(HOME, /radios\.filter\(\(m\) => m\.id !== `radio:\$\{chaveDeArtista\(maisComo\.artista\)\}`\)/);
});
caso('sem pedidos novos: as secções saem das descobertas que as misturas já trazem', () => {
  const rec = ler('src/state/recomendacoes.ts');
  assert.match(rec, /await montarSeccoesDaHome\(lib, artistas, vizinhas, rows, doAgora\)/);
  assert.match(rec, /const pelaOrdemDoDia = \[\.\.\.doAgora\.map\(\(a\) => a\.nome\), \.\.\.rodados\.filter/);
  assert.match(rec, /descobertasPorAncora\(lib, pelaOrdemDoDia, MISTURAS, undefined, perfil\)/, 'os mesmos seis');
  const lib = ler('src/lib/homeViva.ts');
  assert.doesNotMatch(lib, /^import /m, 'as regras não importam nada');
});

console.log('\na ordem que aprende');
const MEIO = ['escolhidas', 'maisComo', 'radios', 'comecar', 'albuns', 'estilos', 'artistas', 'amigos', 'decadas'] as const;
const FORMA: Record<string, string> = { escolhidas: 'soltas', maisComo: 'soltas', amigos: 'soltas', radios: 'radio', comecar: 'linhas', albuns: 'albuns', estilos: 'mistura', decadas: 'mistura', artistas: 'circulos' };
const vazio: Contadores = { em: 0, porSeccao: {} };
const media = (c: Contadores, s: string, voltas = 300) => {
  let soma = 0;
  for (let i = 0; i < voltas; i++) soma += ordemAprendida([...MEIO], c, i + 1, (x) => FORMA[x]!).indexOf(s as never);
  return soma / voltas;
};
caso('sem dados é quase a ordem de origem: a primeira fica em cima, a última em baixo', () => {
  assert.ok(media(vazio, 'escolhidas') < 2.5, `escolhidas em ${media(vazio, 'escolhidas')}`);
  assert.ok(media(vazio, 'decadas') > 5.5, `decadas em ${media(vazio, 'decadas')}`);
});
caso('a que se toca sobe; a que se vê e nunca se toca desce', () => {
  let c: Contadores = vazio;
  for (let i = 0; i < 20; i++) { c = somar(c, 'decadas', 'mostradas', 0); c = somar(c, 'decadas', 'tocadas', 0); }
  for (let i = 0; i < 20; i++) c = somar(c, 'escolhidas', 'mostradas', 0);
  assert.ok(media(c, 'decadas') < 2, `decadas em ${media(c, 'decadas')}`);
  assert.ok(media(c, 'escolhidas') > media(vazio, 'escolhidas') + 2, `escolhidas em ${media(c, 'escolhidas')}`);
});
caso('guardar pesa o dobro de tocar, e saltar conta contra', () => {
  const a = parametros({ mostradas: 2, tocadas: 1, guardadas: 1, saltadas: 1 }, 0, 9);
  assert.equal(a.a, 1 + 3 + 1 + 2);
  assert.equal(a.b, 1 + 0 + 1 + 1);
});
caso('a mesma abertura dá a mesma ordem; outra abertura pode dar outra', () => {
  const um = ordemAprendida([...MEIO], vazio, 42, (x) => FORMA[x]!);
  assert.deepEqual(ordemAprendida([...MEIO], vazio, 42, (x) => FORMA[x]!), um);
  assert.ok([1, 2, 3, 4, 5, 6].some((s) => ordemAprendida([...MEIO], vazio, s, (x) => FORMA[x]!).join() !== um.join()));
});
caso('nunca duas da mesma forma seguidas', () => {
  for (let s = 1; s <= 200; s++) {
    const o = ordemAprendida([...MEIO], vazio, s, (x) => FORMA[x]!);
    for (let i = 1; i < o.length; i++) assert.notEqual(FORMA[o[i]!], FORMA[o[i - 1]!], `${o.join()} (abertura ${s})`);
  }
  assert.deepEqual(semFormasSeguidas(['a1', 'a2', 'b1', 'a3'], (x) => x[0]!), ['a1', 'b1', 'a2', 'a3']);
});
caso('os contadores esquecem com meia-vida de 30 dias', () => {
  const c = somar(vazio, 'radios', 'tocadas', 0, 8);
  assert.ok(Math.abs(esquecer(c, 30 * 86_400_000).porSeccao.radios!.tocadas - 4) < 1e-9);
});
caso('o contador ouve os eventos que já existem, no aparelho, e a Home usa-o só sem o Customise mexido', () => {
  const st = ler('src/state/contadorDasSeccoes.ts');
  assert.match(st, /const parar = aoRegistar\(\(nome, dados\) => \{/);
  assert.match(st, /recomendacao_tocada: 'tocadas',\n\s+recomendacao_guardada: 'guardadas',\n\s+recomendacao_saltada: 'saltadas',/);
  assert.match(ler('src/lib/eventos.ts'), /for \(const o of ouvintes\) \{ try \{ o\(nome, dados\); \} catch/);
  assert.match(HOME, /return ficha === 'tudo' && eOrdemDeOrigem\(ordemGuardada\) \? ordenarParaEstaAbertura\(base\) : base;/);
  assert.match(ler('App.tsx'), /const pararContador = iniciarContadorDasSeccoes\(userId\);/);
  // Cada superfície das secções do meio leva a uma secção.
  for (const sup of ['picked_for_today', 'more_like', 'start_listening', 'artist_radio', 'style_mix', 'friends_favourites']) {
    assert.match(st, new RegExp(`${sup}: '`), sup);
  }
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  Todos os casos passaram.\n');
