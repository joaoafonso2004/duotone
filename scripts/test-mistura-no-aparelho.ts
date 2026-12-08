// A Daily mix aparece logo (8/12, plano da fluidez): a última fica no aparelho
// e entra ao arrancar, mesmo sem rede; a de hoje não pede nada ao Supabase.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
const caso = (nome: string, fn: () => void) => {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
};

caso('a loja lê a cópia do aparelho, por conta, e guarda a de hoje', () => {
  const loja = ler('src/state/misturaDoDia.ts');
  assert.match(loja, /const chaveNoAparelho = \(conta: string\) => `mistura-do-dia:aparelho:v1:\$\{conta\}`;/);
  assert.match(loja, /daCopia: async \(\) => \{\n\s+if \(get\(\)\.faixas\.length > 0\) return;/);
  assert.match(loja, /estado: copia\.dia === diaDe\(\) \? 'pronto' : 'a-carregar'/, 'a de outro dia mostra-se, mas refaz-se');
  assert.match(loja, /if \(!forcar && get\(\)\.estado === 'pronto' && get\(\)\.dia === diaDe\(\)\) \{/, 'a de hoje não vai à rede');
  assert.match(loja, /if \(conta && esta === geracao\) guardarNoAparelho\(conta, dia, faixas\);/);
  assert.match(loja, /if \(faixas\.length === 0 && get\(\)\.faixas\.length > 0\) \{ set\(\{ estado: 'pronto' \}\); return; \}/, 'vazia não tira a que está');
  assert.match(loja, /const faixas = semExplicitas\(await misturaDoDia\(/, 'o filtro das explícitas continua antes de guardar');
});

caso('o arranque pede a cópia sem esperar pela abertura nem pela rede', () => {
  const aquecer = ler('src/hooks/useAquecerSeccoes.ts');
  assert.match(aquecer, /useEffect\(\(\) => \{\n\s+if \(userId\) void useMisturaDoDia\.getState\(\)\.daCopia\(\);\n\s+\}, \[userId\]\);/);
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  A Daily mix do aparelho: todos os casos passaram.\n');
