/**
 * As folhas do leitor vivem fora dele (28/12, auditoria): abrir o "…" ou uma folha não volta a
 * desenhar o leitor inteiro, e um desenho do leitor não volta a correr o motor de som.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-folhas-do-leitor.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  abrirFolhaDoLeitor, abrirMenuDoLeitor, esquecerAsFolhasDoLeitor, fecharFolhaDoLeitor, fecharOMenuEEntao, menuDoLeitorFechado, useFolhasDoLeitor,
} from '../src/state/folhasDoLeitor.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const estado = () => useFolhasDoLeitor.getState();
const ancora = { x: 1, y: 2, width: 3, height: 4 };

caso('a folha só abre depois de o menu sair de vez, e uma só vez', () => {
  abrirMenuDoLeitor(ancora);
  assert.deepEqual([estado().menu, estado().ancora], [true, ancora]);
  let vezes = 0;
  fecharOMenuEEntao(() => { vezes++; abrirFolhaDoLeitor('sobre'); });
  assert.deepEqual([estado().menu, estado().aberta, vezes], [false, null, 0]);
  menuDoLeitorFechado(); menuDoLeitorFechado();
  assert.deepEqual([estado().aberta, vezes], ['sobre', 1]);
});
caso('uma que sai atrasada não fecha a que entrou a seguir', () => {
  abrirFolhaDoLeitor('sobre'); abrirFolhaDoLeitor('eq');
  fecharFolhaDoLeitor('sobre');
  assert.equal(estado().aberta, 'eq');
  fecharFolhaDoLeitor('eq');
  assert.equal(estado().aberta, null);
});
caso('sem música nada fica à espera da próxima', () => {
  abrirMenuDoLeitor(ancora); abrirFolhaDoLeitor('corte');
  let correu = false;
  fecharOMenuEEntao(() => { correu = true; });
  esquecerAsFolhasDoLeitor(); menuDoLeitorFechado();
  assert.deepEqual([estado(), correu], [{ menu: false, ancora: null, aberta: null }, false]);
});
caso('o leitor não lê que folha está aberta, e o motor é memorizado', () => {
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.doesNotMatch(leitor, /useFolhasDoLeitor/);
  assert.match(leitor, /<FolhasDoLeitor accoes=\{accoesDaFaixa\} \/>/);
  assert.match(leitor, /const MotorDeSom = React\.memo\(YouTubePlayerView\);/);
  assert.doesNotMatch(leitor, /<YouTubePlayerView/);
});
process.exit(falhas ? 1 : 0);
