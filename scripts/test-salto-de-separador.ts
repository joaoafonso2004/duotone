/**
 * Tocar num separador troca já, sem a página a deslizar (8/12, o plano da fluidez;
 * antes, 28/11, só os saltos de mais de um separador). Deslizar com o dedo continua.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

caso('o navegador troca sem animação e continua a deslizar com o dedo', () => {
  const raiz = ler('src/navigation/RootNavigator.tsx');
  assert.match(raiz, /animationEnabled: false,/);
  assert.match(raiz, /swipeEnabled: !reducedMotion && naRaiz\(route\),/);
  assert.doesNotMatch(raiz, /saltando/);
});

caso('o toque navega sem marcar saltos', () => {
  const barra = ler('src/navigation/BarraDeSeparadores.tsx');
  assert.doesNotMatch(barra, /saltarSemDeslizar|eSaltoLongo/);
  assert.match(barra, /if \(evento\.defaultPrevented\) return;\n[^\n]*\n\s+navigation\.navigate\(route\.name\);/);
  assert.equal(existsSync(new URL('../src/state/saltoDeSeparador.ts', import.meta.url)), false);
});

console.log(falhas ? `\n  ${falhas} caso(s) falharam.\n` : '\n  Todos os casos passaram.\n');
process.exit(falhas ? 1 : 0);
