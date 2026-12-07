/**
 * A capa respira com a batida (7/12, item 10 do PLANO-MELHORIAS-2026-11-25).
 *
 * Correr: node --experimental-strip-types scripts/test-respirar-com-a-batida.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AMPLITUDES, BATIDAS_POR_VOLTA, curvaDoPulso, posicaoAgoraMs, repousoDe, trechosDaBatida, voltaDaBatida,
} from '../src/lib/respirarComABatida.ts';
import { lerAparencia, PADRAO } from '../src/lib/aparencia.ts';
import type { Ritmo } from '../src/lib/ritmo.ts';

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const perto = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

/** Uma janela com a batida a 120 BPM (0,5 s), segura. */
function janela(primeiro: number, fortes: number, extra: Partial<Ritmo> = {}): Ritmo {
  const periodoS = extra.periodoS ?? 0.5;
  return {
    bpm: 60 / periodoS, periodoS, confianca: 3, somS: primeiro, ...extra,
    temposFortesS: Array.from({ length: fortes }, (_, k) => primeiro + k * periodoS * 4),
  };
}

// Desligada de origem, e o que se guarda lê-se.
assert.equal(PADRAO.respirar, 'nao');
assert.equal(lerAparencia({ respirar: 'leve' }).respirar, 'leve');
assert.equal(lerAparencia({ respirar: 'subtil' }).respirar, 'subtil');
assert.equal(lerAparencia({ respirar: 'forte' }).respirar, 'forte');
assert.equal(lerAparencia({ respirar: 'muito' }).respirar, 'nao');

// Sem análise, ou com uma batida que não é segura: nada.
assert.deepEqual(trechosDaBatida(null), []);
assert.deepEqual(trechosDaBatida({ inicio: janela(1, 18, { confianca: 1.1 }), fim: null }), []);

// As duas janelas ligam-se: o mesmo andamento e um número inteiro de batidas entre elas.
{
  // Início: tempos fortes de 1 s a 1 + 17*2 = 35 s. Fim: a partir de 150 s (230 batidas depois).
  const r = { inicio: janela(1, 18, { batidaS: 3 }), fim: janela(150.004, 20, { batidaS: 185 }) };
  const t = trechosDaBatida(r);
  assert.equal(t.length, 3, 'início, meio e fim');
  assert.equal(t[0]!.desde, 3, 'só onde há batida');
  assert.ok(perto(t[0]!.ate, 37));
  assert.equal(t[1]!.t0, 35);
  assert.ok(perto(t[1]!.periodo, (150.004 - 35) / 230), 'o período do meio é o que liga as duas');
  assert.equal(t[1]!.ate, 150.004);
  assert.equal(t[2]!.ate, 185, 'acaba onde acaba a batida');
  // Sem deriva: a batida 230 do meio cai no primeiro tempo forte do fim.
  assert.ok(perto(t[1]!.t0 + 230 * t[1]!.periodo, t[2]!.t0));
}

// Andamentos diferentes, ou uma grelha que não fecha: o meio não respira.
{
  const diferente = trechosDaBatida({ inicio: janela(1, 18), fim: janela(150, 20, { periodoS: 0.47 }) });
  assert.equal(diferente.length, 2);
  const naoFecha = trechosDaBatida({ inicio: janela(1, 18), fim: janela(150.25, 20) });
  assert.equal(naoFecha.length, 2, 'meia batida ao lado: fica sem o meio');
  assert.ok(naoFecha[0]!.ate < naoFecha[1]!.desde);
}

// Numa faixa curta as janelas cruzam-se: sem trechos sobrepostos.
{
  const t = trechosDaBatida({ inicio: janela(0, 10), fim: janela(12, 10) });
  for (let i = 0; i + 1 < t.length; i++) assert.ok(t[i]!.ate <= t[i + 1]!.desde);
}

// A volta: de onde a onde (em batidas), com a velocidade, e a espera até ao trecho seguinte.
{
  const t = trechosDaBatida({ inicio: janela(1, 18, { batidaS: 3 }), fim: null });
  const v = voltaDaBatida(t, 10, 1);
  assert.ok(v && 'de' in v);
  assert.ok(perto(v.de, 18), 'aos 10 s, a batida 18 desde o tempo forte de 1 s');
  assert.ok(perto(v.para, 18 + BATIDAS_POR_VOLTA));
  assert.ok(perto(v.duracaoMs, BATIDAS_POR_VOLTA * 500));
  const rapido = voltaDaBatida(t, 10, 2);
  assert.ok(rapido && 'de' in rapido && perto(rapido.duracaoMs, BATIDAS_POR_VOLTA * 250), 'a 2x, as batidas vêm ao dobro');
  const fim = voltaDaBatida(t, 36, 1);
  assert.ok(fim && 'de' in fim && perto(fim.para, 72), 'a volta pára no fim do trecho (37 s: a batida 72)');
  const antes = voltaDaBatida(t, 0.5, 1);
  assert.ok(antes && 'esperarMs' in antes && perto(antes.esperarMs, 2500), 'antes da batida, espera');
  assert.equal(voltaDaBatida(t, 40, 1), null, 'depois do último trecho, nada');
}

// A posição de agora pela amostra do motor.
assert.equal(posicaoAgoraMs({ positionMs: 1000, positionAt: 0, isPlaying: true, playbackRate: 1 }, 5000), 1000);
assert.equal(posicaoAgoraMs({ positionMs: 1000, positionAt: 4000, isPlaying: true, playbackRate: 1.5 }, 5000), 2500);
assert.equal(posicaoAgoraMs({ positionMs: 1000, positionAt: 4000, isPlaying: false, playbackRate: 1 }, 5000), 1000);

// A curva: o tempo forte maior, subtil abaixo do da maquete, sempre a voltar a 1 antes da batida seguinte.
for (const periodoMs of [333, 500, 857]) {
  for (const intensidade of ['leve', 'subtil', 'forte'] as const) {
    const { inputRange: x, outputRange: y } = curvaDoPulso(periodoMs, intensidade);
    for (let i = 1; i < x.length; i++) assert.ok(x[i]! > x[i - 1]!, 'a entrada sobe sempre');
    assert.equal(x[0], 0);
    assert.equal(x.at(-1), 4);
    assert.ok(perto(Math.max(...y), 1 + AMPLITUDES[intensidade].forte));
    for (let k = 0; k < 4; k++) assert.equal(y[x.indexOf(k)], 1, `na batida ${k} parte de 1`);
    // Cada pulso acaba antes da batida seguinte.
    const fimDoPrimeiro = x.findIndex((v, i) => i > 0 && y[i] === 1);
    assert.ok(x[fimDoPrimeiro]! < 1);
  }
}
assert.ok(AMPLITUDES.subtil.forte < AMPLITUDES.forte.forte && AMPLITUDES.forte.forte === 0.028, 'o mais forte é o da maquete');
// As três da maquete de 7/12, todas no Customise: B 0,5 %, A 0,8 % e a forte 1,4 %.
assert.deepEqual([AMPLITUDES.leve.batida, AMPLITUDES.subtil.batida, AMPLITUDES.forte.batida], [0.005, 0.008, 0.014]);
assert.equal(repousoDe(4.05, 500), 4, 'a subir, volta ao início da batida');
assert.equal(repousoDe(4.5, 500), 5, 'depois do pico, segue até ao fim dela');

// Quem a lê: o leitor (na caixa toda da capa) e o Customise.
{
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.match(leitor, /const respiracao = useRespirarComABatida\(expanded && !showLyrics && !filaAberta && !modoCarro\);/);
  assert.match(leitor, /respiracao \? \{ transform: \[\{ scale: respiracao \}\] \} : null\]\}>\s*<CapaDoLeitor/);
  const hook = ler('src/hooks/useRespirarComABatida.ts');
  assert.match(hook, /const anda = !!escala && aVista && aTocar && ativa && !reduzido;/, 'só aberto, a tocar, com a app ativa e sem Reduzir movimento');
  assert.match(hook, /Animated\.modulo\(fase, 4\)\.interpolate/, 'o compasso no nativo');
  assert.match(hook, /useNativeDriver: true/);
  assert.doesNotMatch(hook, /(pedir|segurar)Fluidez\(/, 'a 60 Hz chega');
  assert.match(hook, /usePlayer\.subscribe\(/, 'o seek acerta a volta');
  assert.match(ler('src/screens/PersonalizarScreen.tsx'), /\{linha\('respirar'\)\}/);
  assert.match(ler('src/screens/PersonalizarScreen.tsx'), /nomes: \['Off', 'Faint', 'Subtle', 'Stronger'\], valores: \['nao', 'leve', 'subtil', 'forte'\]/);
}

console.log('A capa respira: só onde a batida é de confiança, sem deriva, e desligada de origem.');
