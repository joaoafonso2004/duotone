/**
 * As versões clean que já estavam na biblioteca (23/12): `lib/cleanNaBiblioteca.ts`.
 *
 * As fichas são a resposta real do `music/get_queue` recortada
 * (`fixtures/ytmusic-fichas.json`: a clean, a explícita e um videoclipe) e a
 * pesquisa a de sempre (`fixtures/ytmusic-cancoes.json`). Nada sai para a rede: a
 * volta corre com dependências falsas que CONTAM os pedidos.
 *
 * Correr: node --experimental-strip-types scripts/test-clean-na-biblioteca.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lerCancoes } from '../src/lib/cancoesDoYtMusic.ts';
import {
  darVolta, dizClean, explicitaDe, faixaDeAudioDe, FICHAS_POR_PEDIDO, lerFichas, semMarcaClean, temExplicita,
  type Alvo, type DaBiblioteca, type Dependencias, type DoCatalogo, type Ficha, type Troca,
} from '../src/lib/cleanNaBiblioteca.ts';

let falhas = 0;
async function caso(nome: string, fn: () => void | Promise<void>): Promise<void> {
  try { await fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const EXPLICITA = 'YZLJ_GWJ5Ag', CLEAN = 'zbWpjizpJfI', CLIPE = 'dQw4w9WgXcQ';
const FICHAS = lerFichas(JSON.parse(ler('scripts/fixtures/ytmusic-fichas.json')));
const CANCOES = lerCancoes(JSON.parse(ler('scripts/fixtures/ytmusic-cancoes.json')));
const LNCL: Alvo = { titulo: 'Laugh Now Cry Later (feat. Lil Durk)', artistas: ['Drake'], duracaoSec: 262 };
const doCatalogo = (titulo: string, artista: string, duracaoSec: number, conteudo: number): DoCatalogo => ({ titulo, artista, duracaoSec, conteudo });

console.log('\nas regras');
await caso('as fichas reais: a clean, a explícita e o videoclipe', () => {
  assert.deepEqual(FICHAS.map((f) => [f.videoId, f.explicita, f.cancao, f.duracaoSec, f.artistas]), [
    [CLEAN, false, true, 262, ['Drake']], [EXPLICITA, true, true, 262, ['Drake']], [CLIPE, false, false, 214, ['Rick Astley']],
  ]);
  assert.deepEqual(lerFichas({}), []);
});
await caso('a explícita sai da pesquisa real, e só com o mesmo título, artista e duração', () => {
  assert.equal(explicitaDe(LNCL, CANCOES)?.videoId, EXPLICITA);
  assert.equal(explicitaDe({ ...LNCL, duracaoSec: 240 }, CANCOES), null);
  assert.equal(explicitaDe({ ...LNCL, artistas: ['Future'] }, CANCOES), null);
  assert.equal(explicitaDe({ ...LNCL, titulo: 'Laugh Now Cry Later (Remix)' }, CANCOES), null);
  assert.equal(explicitaDe({ ...LNCL, titulo: '***' }, CANCOES), null, 'um título sem letras não bate com nada');
});
await caso('títulos noutros alfabetos não ficam todos iguais', () => {
  const c = { videoId: 'x', titulo: '怪物', artista: 'YOASOBI', duracaoSec: 206, explicita: true };
  assert.equal(explicitaDe({ titulo: '夜に駆ける', artistas: ['YOASOBI'], duracaoSec: 206 }, [c]), null);
  assert.equal(explicitaDe({ titulo: '怪物', artistas: ['YOASOBI'], duracaoSec: 206 }, [c])?.videoId, 'x');
});
await caso('o artista com vírgula no nome e os convidados', () => {
  const c = (artista: string) => [{ videoId: 'x', titulo: 'See You Again', artista, duracaoSec: 180, explicita: true }];
  const t: Alvo = { titulo: 'See You Again (feat. Kali Uchis)', artistas: ['Tyler, The Creator'], duracaoSec: 181 };
  assert.ok(explicitaDe(t, c('Tyler, The Creator')));
  assert.ok(explicitaDe(t, c('Tyler, The Creator & Kali Uchis')));
  assert.equal(explicitaDe(t, c('Wiz Khalifa')), null);
});
await caso('"(Clean)" é marca; "Clean" num nome não', () => {
  for (const t of ['HUMBLE. (Clean)', 'HUMBLE. [Clean Version]', 'HUMBLE. - Clean', 'HUMBLE. (Censored)']) {
    assert.ok(dizClean(t), t); assert.equal(semMarcaClean(t), 'HUMBLE.', t);
  }
  assert.equal(semMarcaClean('Last Resort Censored Version'), 'Last Resort');
  for (const t of ['Clean', 'Clean Up', 'A Clean Version of Me', 'So Fresh, So Clean', 'Rather Be (feat. Clean Bandit)', 'Mr. Clean']) assert.ok(!dizClean(t), t);
});
await caso('o catálogo: explícita ou editada diz que há; só normais diz que não; nada igual é "não sei"', () => {
  assert.equal(temExplicita(LNCL, [doCatalogo('Laugh Now Cry Later', 'Drake', 261, 1), doCatalogo('Laugh Now Cry Later', 'Drake', 261, 3)]), 'sim');
  assert.equal(temExplicita(LNCL, [doCatalogo('Laugh Now Cry Later', 'Drake', 261, 3)]), 'sim');
  assert.equal(temExplicita(LNCL, [doCatalogo('Laugh Now Cry Later', 'Drake', 261, 0)]), 'nao');
  assert.equal(temExplicita(LNCL, [doCatalogo('Laugh Now Cry Later (Instrumental Version)', 'Karaoke Pro', 261, 1)]), 'nao-sei');
});

console.log('\na volta');
type F = { nome: string };
const musica = (id: string, titulo = 'Song', artista = 'Artist'): DaBiblioteca<F> => ({ id, faixa: { nome: titulo }, titulo, artista, duracaoSec: 200 });
const ficha = (id: string, o: Partial<Ficha> = {}): Ficha => ({ videoId: id, titulo: `T ${id}`, artistas: ['A'], duracaoSec: 200, explicita: false, cancao: true, ...o });
function bancada(biblioteca: DaBiblioteca<F>[], o: Partial<Dependencias<F>> = {}) {
  const n = { fichas: 0, catalogo: 0, pesquisas: 0 }, vistas = new Set<string>(), trocas: Troca<F>[] = [];
  const d: Dependencias<F> = {
    biblioteca: async () => biblioteca, conhecidas: async () => ({}), vista: (id) => vistas.has(id),
    marcarVistas: (ids) => ids.forEach((i) => vistas.add(i)),
    fichas: async (ids) => ids.map((i) => ficha(i)), catalogo: async () => [], pesquisar: async () => [],
    trocar: async (t) => { trocas.push(...t); return t.length; },
    podeAgora: () => true, gastarPesquisa: () => true, esperar: async () => {}, ...o,
  };
  const { fichas, catalogo, pesquisar } = d;
  d.fichas = (i) => { n.fichas++; return fichas(i); };
  d.catalogo = (q) => { n.catalogo++; return catalogo(q); };
  d.pesquisar = (q) => { n.pesquisas++; return pesquisar(q); };
  return { d, n, vistas, trocas };
}
const REAL: Partial<Dependencias<F>> = {
  fichas: async (ids) => FICHAS.filter((f) => ids.includes(f.videoId)),
  catalogo: async () => [doCatalogo('Laugh Now Cry Later', 'Drake', 261, 1)],
  pesquisar: async () => CANCOES,
};

await caso('de ponta a ponta com as respostas reais: a clean troca-se, o resto fica visto', async () => {
  const b = bancada([musica(CLEAN), musica(EXPLICITA), musica(CLIPE)], REAL);
  assert.equal(await darVolta(b.d), 1);
  assert.deepEqual(b.trocas.map((t) => [t.de.id, t.para]), [[CLEAN, EXPLICITA]]);
  assert.deepEqual([...b.vistas].sort(), [EXPLICITA, CLIPE].sort());
  assert.deepEqual(b.n, { fichas: 1, catalogo: 1, pesquisas: 1 });
});
await caso('uma música sem versão explícita não gasta pesquisa, e não se volta a perguntar', async () => {
  const b = bancada([musica('a')], { catalogo: async () => [doCatalogo('T a', 'A', 200, 0)] });
  assert.equal(await darVolta(b.d), 0);
  await darVolta(b.d);
  assert.deepEqual(b.n, { fichas: 1, catalogo: 1, pesquisas: 0 });
});
await caso('um par conhecido troca-se sem pedido nenhum', async () => {
  const b = bancada([musica('a')], { conhecidas: async () => ({ a: 'b' }) });
  assert.equal(await darVolta(b.d), 1);
  assert.deepEqual(b.n, { fichas: 0, catalogo: 0, pesquisas: 0 });
});
await caso('o que a pessoa quis de volta não se troca, nem com o par conhecido', async () => {
  const b = bancada([musica('a')], { conhecidas: async () => ({ a: 'b' }), vista: () => true });
  assert.equal(await darVolta(b.d), 0);
  assert.equal(b.trocas.length, 0);
});
await caso('o vídeo de outra pessoa que se diz "(Clean)" procura-se pelo que o ecrã mostra', async () => {
  let pergunta = '';
  const b = bancada([musica('a', 'HUMBLE. (Clean)', 'Kendrick Lamar')], {
    fichas: async () => [ficha('a', { cancao: false, titulo: 'Kendrick Lamar - HUMBLE. (Clean)', artistas: ['uploads'] })],
    pesquisar: async (q) => { pergunta = q; return [{ videoId: 'b', titulo: 'HUMBLE.', artista: 'Kendrick Lamar', duracaoSec: 197, explicita: true }]; },
  });
  assert.equal(await darVolta(b.d), 1);
  assert.equal(pergunta, 'Kendrick Lamar HUMBLE.');
  assert.equal(b.n.catalogo, 0);
});
await caso(`as fichas pedem-se de ${FICHAS_POR_PEDIDO} em ${FICHAS_POR_PEDIDO}`, async () => {
  const b = bancada(Array.from({ length: 120 }, (_, i) => musica(`v${i}`)), { fichas: async (ids) => ids.map((i) => ficha(i, { explicita: true })) });
  await darVolta(b.d);
  assert.equal(b.n.fichas, 3);
  assert.equal(b.vistas.size, 120);
});
await caso('uma falha pára a volta e não marca a música como vista', async () => {
  const b = bancada([musica('a'), musica('b')], { pesquisar: async () => null });
  await darVolta(b.d);
  assert.equal(b.n.pesquisas, 1);
  assert.equal(b.vistas.size, 0);
  const c = bancada([musica('a')], { fichas: async () => null });
  await darVolta(c.d);
  assert.equal(c.vistas.size, 0);
  const e = bancada(['a', 'b', 'c', 'd', 'e'].map((i) => musica(i)), { catalogo: async () => null });
  await darVolta(e.d);
  assert.equal(e.n.catalogo, 3, 'o catálogo sem responder três vezes seguidas pára');
  assert.equal(e.vistas.size, 0);
});
await caso('sem pesquisas para hoje pára, e o que já se provou troca-se', async () => {
  let resto = 1;
  const b = bancada([musica('a'), musica('b')], {
    gastarPesquisa: () => resto-- > 0,
    pesquisar: async () => [{ videoId: 'x', titulo: 'T a', artista: 'A', duracaoSec: 200, explicita: true }],
  });
  assert.equal(await darVolta(b.d), 1);
  assert.equal(b.n.pesquisas, 1);
  assert.ok(!b.vistas.has('b'));
});

console.log('\nquem corre');
await caso('só com a app à vista, com rede, fora do recuo e com as explícitas permitidas', () => {
  const s = ler('src/state/cleanNaBiblioteca.ts');
  assert.match(s, /AppState\.currentState === 'active' && !useConnectivity\.getState\(\)\.offline && !emRecuo\(\) && explicitasPermitidas\(\)/);
  assert.match(s, /if \(await idDaConta\(\) !== conta\) throw/);
  assert.match(ler('App.tsx'), /lerPermitirExplicitas\(\);\n.*\n\s*ligarTrocaDasClean\(\);/);
});
await caso('o "Undo" deixa a clean ficar', () => {
  assert.match(ler('src/state/verificacaoDaBiblioteca.ts'), /if \(limpas\.length\) await manterClean\(limpas\);/);
  assert.match(ler('src/state/cleanNaBiblioteca.ts'), /vista: \(id\) => vistas\.has\(id\) \|\| manter\.has\(id\)/);
});
await caso('no PC, o comando está declarado, autorizado nas duas identidades e na ponte', () => {
  assert.match(ler('desktop/build.rs'), /"ytmusic_fichas"/);
  assert.match(ler('desktop/src/main.rs'), /rede::ytmusic_fichas/);
  for (const c of ['preview', 'producao']) assert.match(ler(`desktop/capabilities/${c}/default.json`), /"allow-ytmusic-fichas"/);
  assert.match(ler('desktop/src/ponte.js'), /lerFichasDoYtMusic: \(pedido\) => pedir\('ytmusic_fichas', \{ pedido \}\)/);
});

if (falhas) { console.error(`\n${falhas} falharam`); process.exit(1); }
console.log('\nTudo certo.');
