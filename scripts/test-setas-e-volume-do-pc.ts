/**
 * As setas das prateleiras e o volume do PC (3/12, feedback do João).
 *
 * - O react-native-web troca o `scrollTo` de um nó de ScrollView pelo dele, que lê
 *   `{ x, y }`: um `scrollTo({ left })` vai SEMPRE para o começo. As setas da Home
 *   não andavam por isso. O que rola à maneira do DOM usa `scroll(...)`.
 * - O volume é uma barra uniforme, igual à da música: a cunha de 4/11 caiu.
 *
 * Correr: node --experimental-strip-types scripts/test-setas-e-volume-do-pc.ts
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

function ficheiros(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const f = join(pasta, n);
    return statSync(f).isDirectory() ? ficheiros(f) : /\.tsx?$/.test(n) ? [f] : [];
  });
}

caso('ninguém rola um nó do react-native-web com scrollTo({ left/top/behavior })', () => {
  const maus: string[] = [];
  for (const f of [...ficheiros('src/desktop'), ...ficheiros('src/components'), ...ficheiros('src/screens')]) {
    ler(f).split('\n').forEach((linha, i) => {
      if (/\.scrollTo\(\{\s*(left|top|behavior)\b/.test(linha)) maus.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(maus, [], 'usar el.scroll({ left, behavior }) ou scrollTo({ x, animated })');
});

caso('as setas e o largar de um arrasto rolam pela prateleira', () => {
  const ui = ler('src/desktop/ui.web.tsx');
  assert.match(ui, /el\.scroll\(\{ left: alvo, behavior:/);
  assert.match(ui, /el\.scroll\(\{ left: pertoDe\(paragensDaPrateleira\(el\), el\.scrollLeft\), behavior:/);
});

caso('o volume é uma barra uniforme, como a da música', () => {
  const casca = ler('src/desktop/casca.web.tsx');
  const estilos = ler('src/desktop/estilos.web.ts');
  assert.doesNotMatch(casca, /marcar\('cunha'\)/);
  assert.doesNotMatch(casca, /\[data-dt~="cunha"\]/);
  const altura = (nome: string) => Number(new RegExp(`${nome}: \\{ height: (\\d+)`).exec(estilos)?.[1]);
  assert.equal(altura('volumeTrack'), altura('progressTrack'));
  assert.equal(altura('volumeFill'), altura('progressFill'));
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
