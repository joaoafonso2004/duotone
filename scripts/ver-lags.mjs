/**
 * `npm run lags`: o que pode encravar a app no iPhone, em segundos (30/12, o João: "verificar
 * se não está a criar estes lags antes de se criar builds, porque senão estamos a gastar").
 *
 * Corre-se a cada mudança, com o typecheck. São testes da suite, que o CI também corre antes
 * de compilar: uma falha aqui é uma build que não sai. Um teste novo de fluidez entra nas duas.
 *
 * O que isto NÃO vê: fotogramas a sério. Esses vêm do iPhone (`abertura_lenta`), e leem-se
 * antes de lançar -- a consulta está em .claude/decisoes/leitor-ios.md.
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const FLUIDEZ = [
  'test-sem-travoes.cjs', // nada espera na thread que desenha
  'test-degrade.ts', // os degradês na placa gráfica
  'test-folha-antes-da-musica.cjs', // a folha arranca antes de a música entrar
  'test-transicao-do-leitor.ts', 'test-abertura-do-leitor.cjs', 'test-transicao-da-capa.ts',
  'test-passos-da-abertura.cjs', 'test-medicao-da-abertura.ts', 'test-medicao-da-rolagem.ts',
  'test-fluidez-e-correcoes.cjs', // os 120 Hz
  'test-separadores-a-montar.ts', 'test-conversa-sem-redesenhos.ts', 'test-cor-por-tras-do-leitor.cjs',
  'test-poupanca-em-segundo-plano.cjs', 'test-aquecer-ao-tocar.ts',
  'test-acrilico.ts', 'test-medicao-do-skip.ts', // a capa em acrílico e o skip (31/12)
];

const lista = readFileSync(new URL('./correr-testes.mjs', import.meta.url), 'utf8');
const porCorrer = FLUIDEZ.map((nome) => {
  const linha = lista.split(/\r?\n/).find((l) => l.includes(`scripts/${nome}`));
  if (!linha) { console.error(`✗ ${nome} não está no scripts/correr-testes.mjs`); process.exit(1); }
  const args = linha.includes('${DUPLOS}') ? ['--experimental-strip-types', '--import', './scripts/registar-duplos.mjs']
    : /\$\{RESOLVER\}|registar-resolver/.test(linha) ? ['--experimental-strip-types', '--import', './scripts/registar-resolver.mjs']
      : nome.endsWith('.ts') ? ['--experimental-strip-types'] : [];
  return { nome, args: [...args, `scripts/${nome}`] };
});

const inicio = Date.now();
let falhas = 0;
const correr = (t) => new Promise((acaba) => {
  let texto = '';
  const p = spawn(process.execPath, t.args, { cwd: raiz });
  p.stdout.on('data', (d) => { texto += d; });
  p.stderr.on('data', (d) => { texto += d; });
  p.on('close', (codigo) => {
    if (codigo) falhas++;
    console.log(codigo ? `✗ ${t.nome}\n${texto}` : `✓ ${t.nome}`);
    acaba();
  });
});
await Promise.all(Array.from({ length: Math.min(6, availableParallelism()) }, async () => {
  while (porCorrer.length) await correr(porCorrer.shift());
}));
const s = ((Date.now() - inicio) / 1000).toFixed(1);
if (falhas) { console.error(`\n✗ ${falhas} de ${FLUIDEZ.length} falharam (${s} s): não lançar assim.`); process.exit(1); }
console.log(`\n✓ Sem lags conhecidos: ${FLUIDEZ.length} verificações em ${s} s.`);
