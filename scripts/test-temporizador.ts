/**
 * O temporizador de dormir (28/12, a 3B de docs/auditoria-2026-12-28-maquete.html): os minutos
 * à escolha, a descida do volume no fim e a folha.
 *
 * Correr: node --experimental-strip-types scripts/test-temporizador.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DESCIDA_PARA_DORMIR_MS, faltaParaDormirMs, fraccaoDosMinutos, minutosCertos, minutosDaFraccao, volumeParaDormir,
} from '../src/lib/temporizador.ts';
import { FR } from '../src/i18n/fr.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

console.log('\nos minutos');
caso('de 5 em 5, entre 5 e 120; o que não é número dá 30', () => {
  assert.deepEqual([0, 7, 8, 31, 500].map(minutosCertos), [5, 5, 10, 30, 120]);
  assert.deepEqual([undefined, null, NaN, '20'].map(minutosCertos), [30, 30, 30, 30]);
});
caso('a barra vai e volta, e não sai das pontas', () => {
  for (let m = 5; m <= 120; m += 5) assert.equal(minutosDaFraccao(fraccaoDosMinutos(m)), m);
  assert.equal(minutosDaFraccao(-1), 5);
  assert.equal(minutosDaFraccao(2), 120);
});

console.log('\na descida');
caso('só nos últimos 30 segundos, sempre a descer, até zero', () => {
  assert.equal(volumeParaDormir(null), 1);
  assert.equal(volumeParaDormir(DESCIDA_PARA_DORMIR_MS), 1);
  assert.equal(volumeParaDormir(0), 0);
  let antes = 1;
  for (let f = 29_500; f >= 0; f -= 500) { const v = volumeParaDormir(f); assert.ok(v < antes && v >= 0, `${f}`); antes = v; }
});
caso('quanto falta: o prazo, ou o resto da música à velocidade dela', () => {
  const base = { fimEm: null, noFimDaFaixa: false, agora: 1000, posicaoS: 170, duracaoS: 200, velocidade: 1 };
  assert.equal(faltaParaDormirMs(base), null);
  assert.equal(faltaParaDormirMs({ ...base, fimEm: 6000 }), 5000);
  assert.equal(faltaParaDormirMs({ ...base, fimEm: 500 }), 0);
  assert.equal(faltaParaDormirMs({ ...base, noFimDaFaixa: true }), 30_000);
  assert.equal(faltaParaDormirMs({ ...base, noFimDaFaixa: true, velocidade: 1.5 }), 20_000);
  assert.equal(faltaParaDormirMs({ ...base, noFimDaFaixa: true, duracaoS: null }), null, 'sem duração de confiança não se desce às cegas');
});

console.log('\no motor do iPhone');
const motor = ler('src/components/YouTubePlayerView.tsx');
caso('nenhum volume se escreve com o teto cru', () => {
  assert.doesNotMatch(motor, /\.volume\s*=\s*ceilingRef\.current/);
  assert.match(motor, /const tetoAgora = \(\) => ceilingRef\.current \* volumeDoSono\(\);/);
  assert.match(motor, /const volumeDeSempre = \(\) => tetoAgora\(\) \* abafoDoRefrao\(\) \* descidaRef\.current;/);
  assert.match(motor, /p\.tetoSai \* volumeDoSono\(\), p\.tetoEntra \* volumeDoSono\(\)/, 'nem numa passagem');
});
caso('desce no timeUpdate (que corre com o ecrã bloqueado), aos passos curtos', () => {
  assert.match(motor, /acompanharOSono\(\);\n\s+\/\/ O áudio começou mesmo/);
  assert.match(motor, /aPassar: !!passagemRef\.current \|\| descidaRef\.current < 1 \|\| sonoRef\.current < 1,/);
});
caso('parado, o volume volta: um play de manhã não toca calado', () => {
  assert.match(motor, /if \(sonoRef\.current < 1\) \{\n\s+sonoRef\.current = volumeDoSono\(\);\n\s+try \{ player\.volume = volumeDeSempre\(\); \}/);
  assert.match(motor, /\}, \[fimDoSono, pararNoFim, descerNoFim\]\);/);
});

console.log('\na folha');
caso('a mesma no leitor e nas Definições, sem os menus de tempos fixos', () => {
  for (const f of ['src/components/FolhasDoLeitor.tsx', 'src/screens/SettingsScreen.tsx']) {
    assert.match(ler(f), /<FolhaDoTemporizador visible=/, f);
    assert.doesNotMatch(ler(f), /'45 minutes'/, f);
  }
});
caso('continua a haver "End of song" e como desligar', () => {
  const folha = ler('src/components/FolhaDoTemporizador.tsx');
  assert.match(folha, /setSleepTimerNoFimDaFaixa\(\)/);
  assert.match(folha, /rotulo="Turn off"[^\n]*setSleepTimer\(0\)/);
  assert.match(folha, /leitor\(\)\.setSleepTimer\(minutos\);/);
});
caso('os textos novos em francês', () => {
  for (const t of ['Start timer', 'On now', 'Fade out', 'Lowers the volume over the last 30 seconds', 'Turn off', 'Search everywhere', '{0} of {1} known']) assert.ok(FR[t], t);
});

console.log(falhas ? `\n  ${falhas} caso(s) falharam.\n` : '\n  Todos os casos passaram.\n');
process.exit(falhas ? 1 : 0);
