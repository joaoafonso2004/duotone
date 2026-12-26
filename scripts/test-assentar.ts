/** Muitas mudanças seguidas, um só trabalho (26/12) -- src/lib/assentar.ts, e quem o usa. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock } from 'node:test';
import { criarAssentador } from '../src/lib/assentar.ts';

mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}
const passar = (ms: number) => mock.timers.tick(ms);

caso('um lote de doze dá dois trabalhos (o primeiro e o do fim), e não doze', () => {
  let n = 0; const a = criarAssentador(() => { n++; });
  for (let i = 0; i < 12; i++) { a.mudou(); passar(700); }
  assert.equal(n, 1, 'a primeira vale logo'); passar(3000); assert.equal(n, 2); passar(60_000); assert.equal(n, 2);
});
caso('uma mudança sozinha vale logo, e outra muito depois também', () => {
  let n = 0; const a = criarAssentador(() => { n++; });
  a.mudou(); assert.equal(n, 1); passar(10_000); assert.equal(n, 1); a.mudou(); assert.equal(n, 2);
});
caso('a última mudança nunca se perde', () => {
  let versao = 0, vista = -1; const a = criarAssentador(() => { vista = versao; });
  for (let i = 0; i < 40; i++) { versao++; a.mudou(); passar(i % 7 * 500); }
  passar(5000); assert.equal(vista, versao);
});
caso('um varrimento longo não espera mais do que o teto', () => {
  let n = 0; const a = criarAssentador(() => { n++; });
  for (let i = 0; i < 100; i++) { a.mudou(); passar(1000); }
  assert.ok(n >= 3 && n <= 5, `${n} vezes em 100 s`);
});
caso('espera pela vez, e as que chegam entretanto vão nela', () => {
  let n = 0, vez: (() => void) | null = null;
  const a = criarAssentador(() => { n++; }, { quando: (fn) => { vez = fn; return { cancel() { vez = null; } }; } });
  a.mudou(); a.mudou(); passar(5000); assert.equal(n, 0); vez!(); assert.equal(n, 1); passar(10_000); assert.equal(n, 1);
  a.mudou(); a.largar(); assert.equal(vez, null, 'quem sai cancela');
});
caso('largar a meio não deixa nada a correr', () => {
  let n = 0; const a = criarAssentador(() => { n++; });
  a.mudou(); a.mudou(); a.largar(); passar(60_000); assert.equal(n, 1);
});
caso('a lista dos artistas usa-o, e o leitor só ouve a entrada da música que mostra', () => {
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const ecra = ler('src/screens/ArtistsScreen.tsx');
  assert.match(ecra, /const catalogVersion = useCatalogoAssente\(\);/);
  assert.doesNotMatch(ecra, /useCatalogoDeFaixas\(/);
  assert.match(ler('src/hooks/useCatalogoAssente.ts'), /quando: depoisDoMovimento/);
  const estado = ler('src/state/catalogoDeFaixas.ts');
  const gancho = estado.slice(estado.indexOf('export function useComCatalogo'), estado.indexOf('export function comCatalogo'));
  assert.match(gancho, /s\.porFaixa\[chaveDoCatalogo\(faixa\.source, faixa\.sourceId\)\]/);
  assert.doesNotMatch(gancho, /s\.versao/);
});
if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  Todos os casos passaram.\n');
