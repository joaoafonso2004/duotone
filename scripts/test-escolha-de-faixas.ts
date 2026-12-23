/**
 * O "Add tracks" nunca tira o que a pessoa não desmarcou (23/12, auditoria, C1):
 * "Done" antes de a biblioteca carregar apagava a playlist inteira.
 *
 * Correr: node --experimental-strip-types scripts/test-escolha-de-faixas.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estaMarcada, mexer, mudancasDaEscolha, type Mexidas } from '../src/lib/escolhaDeFaixas.ts';

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const f = (...ids: string[]) => ids.map((sourceId) => ({ sourceId }));
const ids = (l: { sourceId: string }[]) => l.map((t) => t.sourceId);
const nada: Mexidas = new Map();
const naPlaylist = new Set(['a', 'b', 'fora']);

caso('sem tocar em nada, nada muda: com a biblioteca por carregar, vazia ou inteira', () => {
  for (const biblioteca of [f(), f('a', 'b', 'c')]) {
    assert.deepEqual(mudancasDaEscolha(nada, biblioteca, f('a', 'b', 'fora')), { juntar: [], tirar: [] });
  }
});
caso('as da playlist aparecem marcadas desde logo', () => {
  assert.equal(estaMarcada(nada, naPlaylist, 'a'), true);
  assert.equal(estaMarcada(nada, naPlaylist, 'c'), false);
});
caso('junta as marcadas e tira só as desmarcadas; a que não está na biblioteca fica', () => {
  let m: Mexidas = mexer(nada, naPlaylist, 'c');
  m = mexer(m, naPlaylist, 'a');
  const r = mudancasDaEscolha(m, f('a', 'b', 'c', 'd'), f('a', 'b', 'fora'));
  assert.deepEqual(ids(r.juntar), ['c']);
  assert.deepEqual(ids(r.tirar), ['a']);
});
caso('tocar duas vezes volta ao que estava', () => {
  for (const id of ['a', 'c']) assert.equal(mexer(mexer(nada, naPlaylist, id), naPlaylist, id).size, 0);
});
caso('uma mudança de outra pessoa a meio não se desfaz nem se repete', () => {
  const m = mexer(mexer(nada, naPlaylist, 'c'), naPlaylist, 'b');
  // Entretanto, alguém juntou a "c" e a "nova", e tirou a "b".
  assert.deepEqual(mudancasDaEscolha(m, f('a', 'b', 'c'), f('a', 'fora', 'c', 'nova')), { juntar: [], tirar: [] });
});
caso('o ecrã usa a conta daqui, e uma falha a ler a biblioteca vê-se', () => {
  const ecra = readFileSync(new URL('../src/screens/PlaylistDetailScreen.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(ecra, /mudancasDaEscolha\(mexidas, libraryTracks, tracks\)/);
  assert.doesNotMatch(ecra, /selectedIds/);
  assert.match(ecra, /libraryFailed \? \(/);
  assert.match(ecra, /\}, \[addTracksOpen, lerBibliotecaParaJuntar\]\);/, 'a escolha não se repõe quando as faixas mudam');
});

if (falhas > 0) { console.error(`\n${falhas} caso(s) falharam`); process.exit(1); }
