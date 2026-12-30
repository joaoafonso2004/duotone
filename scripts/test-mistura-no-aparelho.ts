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
  assert.match(loja, /const chaveNoAparelho = \(conta: string\) => `mistura-do-dia:aparelho:v2:\$\{conta\}`;/);
  assert.match(loja, /daCopia: async \(\) => \{\n\s+if \(get\(\)\.faixas\.length > 0\) return;/);
  assert.match(loja, /estado: copia\.dia === diaDe\(\) \? 'pronto' : 'a-carregar'/, 'a de outro dia mostra-se, mas refaz-se');
  assert.match(loja, /if \(!forcar && get\(\)\.estado === 'pronto' && get\(\)\.dia === diaDe\(\) && !curta\) \{/, 'a de hoje não vai à rede');
  assert.match(loja, /if \(conta && esta === geracao\) guardarNoAparelho\(conta, dia, faixas, modos\.length >= 2 \? modos : \[\]\);/, 'guarda também as mix de cada modo (10/12, F3)');
  assert.match(loja, /if \(faixas\.length === 0\) \{ set\(\{ estado: 'pronto' \}\); return; \}/, 'vazia não tira a que está, nem fica como a de hoje (24/12)');
  assert.match(loja, /const lidas = await misturaDoDia\(/);
  assert.match(loja, /const faixas = semExplicitas\(lidas\.faixas\);/, 'o filtro das explícitas continua antes de guardar');
  assert.match(loja, /faixas: semExplicitas\(m\.faixas\)/, 'e também nas mix de cada modo');
});

caso('o arranque pede a cópia sem esperar pela abertura nem pela rede', () => {
  const aquecer = ler('src/hooks/useAquecerSeccoes.ts');
  assert.match(aquecer, /useEffect\(\(\) => \{\n\s+if \(!userId\) return;\n\s+void useMisturaDoDia\.getState\(\)\.daCopia\(\);\n\s+void abrirOrdemDasGostadas\(\)\.catch\(\(\) => \{\}\);\n\s+\}, \[userId\]\);/);
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  A Daily mix do aparelho: todos os casos passaram.\n');
