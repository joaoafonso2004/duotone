/**
 * O gosto do momento (28/12, o João: "eu já n ouço muito o tipo de músicas q aparece na home
 * page recomendada ... os meus liked songs q é o que eu ouço, n costumo ouvir playlists"):
 * a Home, o Discover e a Daily mix seguem o que se ouve e guarda agora; o Smart Shuffle, o
 * Radio e a Jam ficam com o perfil de antes.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  artistasDoMomento, ESCUTAS_DE_UMA_GOSTADA, juntarParecidas, MEIA_VIDA_DIAS, musicasDeOndePartir, ordemPeloPeso, osQueSeOuvem, PESO_DO_PRIMEIRO,
} from '../src/lib/gostoDoMomento.ts';
import { artistasAprendidos, lerAceites } from '../src/lib/novoParaTi.ts';

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU  ${nome}\n${(e as Error).message}`); }
}
const AGORA = Date.parse('2026-12-28T06:00:00Z');
const DIA = 86_400_000;
const ouvir = (artista: string, vezes: number, diasAtras: number) =>
  Array.from({ length: vezes }, () => ({ em: AGORA - diasAtras * DIA, chave: artista, nome: artista, capa: null }));
const gostada = (a: string) => ({ chave: a, nome: a, capa: null });

caso('o que se ouve agora passa à frente do que se ouviu muito há meses', () => {
  const r = artistasDoMomento([...ouvir('verão', 300, 70), ...ouvir('agora', 12, 1), ...ouvir('ontem', 6, 2)], [], 10);
  assert.deepEqual(r.map((a) => a.name), ['agora', 'ontem', 'verão']);
  assert.equal(r[0]!.plays, PESO_DO_PRIMEIRO);
  assert.deepEqual(osQueSeOuvem([...r, { name: 'x', plays: 400, artworkUrl: null }, { name: 'y', plays: 100, artworkUrl: null }]).map((a) => a.name),
    ['agora', 'ontem', 'verão', 'x'], 'quem ficou para trás sai (com um mínimo de quatro)');
});
caso('uma escuta vale metade a cada meia-vida, contada da última escuta', () => {
  const r = artistasDoMomento([...ouvir('a', 8, 100), ...ouvir('b', 8, 100 + MEIA_VIDA_DIAS)], [], 5);
  assert.deepEqual(r.map((a) => a.plays), [1000, 500], 'cem dias sem ouvir nada não apagam o gosto');
});
caso('uma gostada nova conta mesmo sem se ter ouvido ainda, e a de há muitas já não', () => {
  const lista = [gostada('nova'), ...Array.from({ length: 60 }, (_, i) => gostada(i === 59 ? 'antiga' : 'meio'))];
  const r = artistasDoMomento(ouvir('a', ESCUTAS_DE_UMA_GOSTADA, 0), lista, 10);
  assert.ok(r.find((a) => a.name === 'nova')!.plays > 0);
  assert.equal(r.find((a) => a.name === 'antiga'), undefined);
});
caso('a ordem do dia: a mesma no dia, e quem pesa mais sai à frente mais vezes', () => {
  const l = [1000, 500, 200, 60, 60, 60, 60, 60, 60, 60, 60, 60].map((plays, i) => ({ name: `a${i}`, plays }));
  assert.deepEqual(ordemPeloPeso(l, 5), ordemPeloPeso(l, 5));
  const naFrente = (nome: string) => Array.from({ length: 400 }, (_, d) => ordemPeloPeso(l, 20000 + d).slice(0, 6).some((a) => a.name === nome)).filter(Boolean).length;
  assert.ok(naFrente('a0') > 360, `o primeiro quase sempre (${naFrente('a0')}/400; por igual seriam 200)`);
  assert.ok(naFrente('a11') < 190 && naFrente('a11') > 20, `o último de vez em quando (${naFrente('a11')}/400)`);
});
caso('as músicas de onde partir: uma por artista, e um upload sem artista no catálogo também serve', () => {
  const f = (id: string, artista: string) => ({ id, artista });
  const escutas = [
    ...Array.from({ length: 30 }, (_, i) => ({ em: AGORA - (i % 5) * DIA, faixa: f(`isak${i % 3}`, 'isak') })),
    ...Array.from({ length: 10 }, () => ({ em: AGORA - DIA, faixa: f('slowed', 'canal') })),
    { em: AGORA, faixa: f('uma-vez', 'solto') },
    ...Array.from({ length: 200 }, () => ({ em: AGORA - 120 * DIA, faixa: f('velha', 'velho') })),
  ];
  const sai = new Set<string>();
  for (let d = 0; d < 60; d++) {
    const r = musicasDeOndePartir(escutas, [f('gostei', 'novo')], (t) => t.id, (t) => t.artista, d, 4);
    assert.equal(new Set(r.map((t) => t.artista)).size, r.length);
    r.forEach((t) => sai.add(t.id));
  }
  assert.ok(sai.has('slowed') && sai.has('gostei') && sai.has('isak0'));
  assert.ok(!sai.has('uma-vez') && !sai.has('velha'), [...sai].join(','));
});
caso('as parecidas: alternadas, duas por artista, sem repetidas nem as que não servem', () => {
  const t = (id: string, a: string) => ({ id, a });
  const r = juntarParecidas([[t('1', 'x'), t('2', 'x'), t('3', 'x'), t('4', 'y')], [], [t('1', 'x'), t('5', 'z'), t('tida', 'w')]],
    (f) => f.id !== 'tida', (f) => [f.id], (f) => f.a, 10);
  assert.deepEqual(r.map((f) => f.id), ['1', '5', '2', '4']);
  assert.equal(juntarParecidas([[t('1', 'x'), t('2', 'y')]], () => true, (f) => [f.id], (f) => f.a, 1).length, 1);
});
caso('o que se aprendeu na Home passa em duas semanas', () => {
  const a = (dias: number, faixa: string) => ({ artista: faixa, nome: faixa, faixa, em: AGORA - dias * DIA });
  assert.deepEqual(artistasAprendidos(lerAceites([a(20, 'v'), a(3, 'n')], AGORA)).map((x) => x.nome), ['n']);
});
caso('quem lê isto: a Home, o Discover e a Daily mix; nunca o Smart Shuffle, o Radio ou a Jam', () => {
  const r = ler('src/state/recomendacoes.ts');
  assert.match(r, /artistasParaAHome\(CANDIDATOS\)/);
  assert.doesNotMatch(r, /artistasParaRecomendacoes/);
  assert.match(r, /copiaLida\.then\(podarOMonte\)/);
  const d = ler('src/api/descoberta.ts');
  assert.match(d, /const perfil = await perfilDoMomento\(\);/);
  assert.match(d, /parecidasComAsTuas\(biblioteca, Math\.round\(limite \/ 2\)/);
  for (const p of ['src/state/player.ts', 'src/api/radio.ts', 'src/api/perfilDeRecomendacoes.ts', 'src/lib/jam.ts']) {
    assert.doesNotMatch(ler(p), /gostoDoMomento|parecidasComAsTuas/, p);
  }
  assert.match(ler('src/api/parecidasComAsTuas.ts'), /const MUSICAS_POR_DIA = 4;/, 'quatro pedidos por dia');
});
if (falhas) { console.error(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ngosto do momento: ok');
