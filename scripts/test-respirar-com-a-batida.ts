/**
 * A capa pulsa com os bombos (7/12, refeita a 9/12): o detetor do PC sobre o
 * ficheiro inteiro, a pancada curta do PC, e quem a lê. O som é sintético e passa
 * pela mesma conta do Swift (`energiasPorQuadro`).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  bombosDaFaixa, bombosDasEnergias, curvaDosBombos, DECAIMENTO_S, FIM_DA_PANCADA_S, janelasDaFaixa,
  JANELA_DO_NATIVO_S, PICO, posicaoAgoraMs, voltaDoTempo, VOLTA_S, type Bombo,
} from '../src/lib/respirarComABatida.ts';
import { energiasPorQuadro } from '../src/lib/ritmo.ts';
import { lerAparencia, PADRAO } from '../src/lib/aparencia.ts';

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const TAXA = 44100;

// --- o som de ensaio ---------------------------------------------------------------
/** Um gerador de ruído com semente: o ensaio é sempre o mesmo. */
function ruido(semente: number) {
  let s = semente >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 31 - 1; };
}
type Musica = { segundos: number; bombos: number[]; pratos?: number[]; baixo?: { t: number; dur: number; hz: number }[]; calma?: [number, number] };
function sintetizar(m: Musica): Float32Array {
  const n = Math.round(m.segundos * TAXA);
  const x = new Float32Array(n);
  const somar = (t0: number, dur: number, f: (u: number) => number) => {
    const i0 = Math.round(t0 * TAXA), i1 = Math.min(n, i0 + Math.round(dur * TAXA));
    for (let i = Math.max(0, i0); i < i1; i++) x[i] += f((i - i0) / TAXA);
  };
  // O bombo: um seno de 55 Hz que desce de tom, a esmorecer em ~120 ms.
  for (const t of m.bombos) somar(t, 0.35, (u) => 0.7 * Math.exp(-u / 0.12) * Math.sin(2 * Math.PI * (55 * u + 40 * (1 - Math.exp(-u / 0.03)) * 0.03)));
  // Os pratos: ruído curto e agudo (diferenças de ruído: quase sem graves).
  const r = ruido(7);
  for (const t of m.pratos ?? []) { let ant = 0; somar(t, 0.06, (u) => { const v = r(); const d = v - ant; ant = v; return 0.12 * Math.exp(-u / 0.02) * d; }); }
  // O baixo: notas longas com a entrada suave (20 ms), como um baixo tocado.
  for (const b of m.baixo ?? []) somar(b.t, b.dur, (u) => 0.18 * Math.min(1, u / 0.02) * Math.min(1, (b.dur - u) / 0.02) * Math.sin(2 * Math.PI * b.hz * u));
  // Uma intro calma: um pad baixinho com graves, 40 dB abaixo, a pulsar devagar.
  if (m.calma) somar(m.calma[0], m.calma[1] - m.calma[0], (u) => 0.012 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 2 * u)) * Math.sin(2 * Math.PI * 70 * u));
  return x;
}
const batidas = (desde: number, ate: number, bpm: number) => {
  const out: number[] = [];
  for (let t = desde; t < ate - 1e-9; t += 60 / bpm) out.push(Math.round(t * 1000) / 1000);
  return out;
};
/** Quantos dos esperados foram apanhados (a menos de 25 ms), e quantos a mais. */
function comparar(achados: Bombo[], esperados: number[]) {
  const usados = new Set<number>();
  let certos = 0;
  const atrasos: number[] = [];
  for (const e of esperados) {
    const i = achados.findIndex((a, k) => !usados.has(k) && Math.abs(a.t - e) <= 0.025);
    if (i >= 0) { usados.add(i); certos++; atrasos.push(achados[i]!.t - e); }
  }
  return { certos, aMais: achados.length - usados.size, atrasos };
}
/** Lê a música como o iPhone: em janelas de 45 s com 1 s antes, cada uma com a sua parte. */
function lerComoOiPhone(x: Float32Array) {
  const segundos = x.length / TAXA;
  return janelasDaFaixa(segundos).map((j) => {
    const i0 = Math.round(j.desde * TAXA), i1 = Math.min(x.length, Math.round((j.desde + j.segundos) * TAXA));
    return { e: energiasPorQuadro(x.subarray(i0, i1), TAXA, j.desde), aPartirDeS: j.aPartirDeS, ateS: j.ateS };
  });
}

// 1) O bombo a 120 BPM com pratos nas colcheias: os bombos todos, nada a mais, sem atraso.
{
  const bombos = batidas(1, 31, 120);
  const pratos = batidas(1.25, 31, 120);
  const achados = bombosDaFaixa(lerComoOiPhone(sintetizar({ segundos: 32, bombos, pratos })));
  const c = comparar(achados, bombos);
  assert.equal(c.certos, bombos.length, `os ${bombos.length} bombos (achou ${c.certos})`);
  assert.equal(c.aMais, 0, 'os pratos não são bombos');
  const atrasoMedio = c.atrasos.reduce((a, b) => a + b, 0) / c.atrasos.length;
  assert.ok(Math.abs(atrasoMedio) < 0.015, `no tempo (média ${(atrasoMedio * 1000).toFixed(1)} ms)`);
  for (const a of achados) assert.ok(a.forca >= 0.82 && a.forca <= 1, 'a força do PC');
}

// 2) Com um baixo de notas longas por baixo: os bombos todos; as entradas do baixo podem contar, mais nada.
{
  const bombos = batidas(1, 21, 96);
  const baixo = batidas(1.31, 21, 48).map((t, i) => ({ t, dur: 1.1, hz: [41, 49, 55, 46][i % 4]! }));
  const achados = bombosDaFaixa(lerComoOiPhone(sintetizar({ segundos: 22, bombos, baixo })));
  const c = comparar(achados, bombos);
  assert.equal(c.certos, bombos.length, `os bombos com o baixo (achou ${c.certos} de ${bombos.length})`);
  assert.ok(c.aMais <= baixo.length, `a mais, só as entradas do baixo (${c.aMais})`);
}

// 3) Uma intro calma e depois a batida: nada na intro.
{
  const bombos = batidas(12, 30, 128);
  const achados = bombosDaFaixa(lerComoOiPhone(sintetizar({ segundos: 30, bombos, calma: [0, 30] })));
  assert.equal(achados.filter((a) => a.t < 11.9).length, 0, 'a intro calma não pulsa');
  assert.equal(comparar(achados, bombos).certos, bombos.length);
}

// 4) Uma música mais longa do que uma janela, a 140 BPM: nada se perde nem se repete entre janelas.
{
  const bombos = batidas(0.5, 130, 140);
  const lidas = lerComoOiPhone(sintetizar({ segundos: 131, bombos }));
  assert.equal(lidas.length, 3, 'três janelas de 45 s');
  const achados = bombosDaFaixa(lidas);
  const c = comparar(achados, bombos);
  assert.equal(c.certos, bombos.length, `todos, de janela em janela (${c.certos} de ${bombos.length})`);
  assert.equal(c.aMais, 0, 'sem repetidos na costura');
  for (let i = 1; i < achados.length; i++) assert.ok(achados[i]!.t > achados[i - 1]!.t, 'por ordem');
}

// 5) Os double kicks: dois bombos a 100 ms contam os dois; a cauda do mesmo bombo não.
{
  const bombos = batidas(1, 15, 100).flatMap((t, i) => (i % 4 === 3 ? [t, Math.round((t + 0.1) * 1000) / 1000] : [t]));
  const achados = bombosDaFaixa(lerComoOiPhone(sintetizar({ segundos: 16, bombos })));
  const c = comparar(achados, bombos);
  assert.ok(c.certos >= bombos.length - 1, `os double kicks (${c.certos} de ${bombos.length})`);
  assert.equal(c.aMais, 0);
}

// As janelas: 45 s, cada uma 1 s antes da sua parte, sem buracos.
{
  const j = janelasDaFaixa(200);
  assert.deepEqual(j[0], { desde: 0, segundos: JANELA_DO_NATIVO_S, aPartirDeS: 0, ateS: 44 });
  assert.deepEqual(j[1], { desde: 43, segundos: 45, aPartirDeS: 44, ateS: 88 });
  for (let i = 1; i < j.length; i++) assert.equal(j[i]!.aPartirDeS, j[i - 1]!.ateS, 'sem buracos');
  assert.ok(j.at(-1)!.ateS >= 200);
  assert.equal(janelasDaFaixa(null).length, Math.ceil(900 / 44), 'sem duração, até 15 min (pára numa janela curta)');
  // Uma janela começa sempre com o segundo de aquecimento: o primeiro bombo da parte dela conta.
  const e = energiasPorQuadro(sintetizar({ segundos: 3, bombos: [1.0, 1.5] }).subarray(0), TAXA, 0);
  assert.equal(bombosDasEnergias(e, { aPartirDeS: 1.2 }).length, 1, 'só os da parte');
}

// A pancada: sobe num fotograma, esmorece como a do PC, e entre bombos é zero.
{
  const pico = PICO.forte;
  const { inputRange: x, outputRange: y } = curvaDosBombos([{ t: 1, forca: 1 }, { t: 2, forca: 0.82 }, { t: 2.1, forca: 0.9 }], pico);
  for (let i = 1; i < x.length; i++) assert.ok(x[i]! > x[i - 1]!, 'a entrada sobe sempre');
  assert.equal(y[0], 0);
  assert.equal(y.at(-1), 0, 'acaba parada');
  const em = (t: number) => { const i = x.findIndex((v) => v >= t); return i <= 0 ? y[0]! : y[i - 1]! + ((y[i]! - y[i - 1]!) * (t - x[i - 1]!)) / (x[i]! - x[i - 1]!); };
  assert.equal(em(0.99), 0, 'antes do bombo, parada');
  assert.ok(Math.abs(em(1.016) - pico) < 1e-4, 'o pico num fotograma');
  assert.ok(Math.abs(em(1.016 + 0.06) - pico * Math.exp(-0.06 / DECAIMENTO_S)) < 2e-4, 'a exponencial de 85 ms');
  assert.equal(em(1.016 + FIM_DA_PANCADA_S + 0.01), 0, 'entre bombos, a escala é 1 exata');
  assert.ok(FIM_DA_PANCADA_S < 0.25 && FIM_DA_PANCADA_S > 0.24, 'acaba em ~250 ms');
  // O segundo bombo chega com o primeiro ainda a esmorecer: parte do que resta, e o pico é o maior.
  assert.ok(em(2.1) > 0, 'a 100 ms, o que resta da anterior');
  assert.ok(Math.abs(em(2.116) - 0.9 * pico) < 1e-4);
  assert.ok(em(2.116) <= pico, 'nunca passa do pico');
}
assert.deepEqual(PICO, { leve: 0.01, subtil: 0.016, forte: 0.028 }, 'Faint 1 %, Subtle 1,6 %, Stronger 2,8 % (o teto do PC)');

// O tempo anda linear, à velocidade da música, e acerta-se a cada volta.
assert.deepEqual(voltaDoTempo(12, 1), { de: 12, para: 12 + VOLTA_S, duracaoMs: VOLTA_S * 1000 });
assert.equal(voltaDoTempo(12, 2).duracaoMs, VOLTA_S * 500);
assert.equal(posicaoAgoraMs({ positionMs: 1000, positionAt: 0, isPlaying: true, playbackRate: 1 }, 5000), 1000);
assert.equal(posicaoAgoraMs({ positionMs: 1000, positionAt: 4000, isPlaying: true, playbackRate: 1.5 }, 5000), 2500);
assert.equal(posicaoAgoraMs({ positionMs: 1000, positionAt: 4000, isPlaying: false, playbackRate: 1 }, 5000), 1000);

// Desligada de origem.
assert.equal(PADRAO.respirar, 'nao');
assert.equal(lerAparencia({ respirar: 'forte' }).respirar, 'forte');

// Quem a lê: o leitor (na caixa toda da capa) e o Customise.
{
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.match(leitor, /const respiracao = useRespirarComABatida\(expanded && !showLyrics && !filaAberta && !modoCarro\);/);
  assert.match(leitor, /respiracao \? \{ transform: \[\{ scale: respiracao \}\] \} : null\]\}>\s*<CapaDoLeitor/);
  const hook = ler('src/hooks/useRespirarComABatida.ts');
  assert.match(hook, /const anda = !!escala && aVista && aTocar && ativa && !reduzido;/, 'só aberto, a tocar, com a app ativa e sem Reduzir movimento');
  assert.match(hook, /tempo\.interpolate\(\{ \.\.\.curvaDosBombos\(bombos, PICO\[intensidade\]\), extrapolate: 'clamp' \}\)/, 'os bombos no nativo');
  assert.match(hook, /Animated\.add\(1, Animated\.multiply\(pancada, ligado\)\)/, 'parar volta a 1 sem salto');
  assert.match(hook, /useNativeDriver: true/);
  assert.doesNotMatch(hook, /(pedir|segurar)Fluidez\(/, 'a 60 Hz chega');
  assert.doesNotMatch(hook, /ritmoGuardado|trechosDaBatida/, 'já não é a grelha do AutoMix');
  assert.match(hook, /usePlayer\.subscribe\(/, 'o seek acerta a volta');
  const leitura = ler('src/lib/bombosDaFaixa.ts');
  assert.match(leitura, /energiasDosGravesNativo\(uri, j\.desde, j\.segundos\)/, 'a música toda, em janelas, só os graves');
  assert.match(leitura, /quantoPoupar\(estadoDeEnergia\(\)\) === 'tudo'/, 'quente ou a poupar, não lê');
  assert.doesNotMatch(leitura, /from '@react-native-async-storage|cacheSet\(|from '\.\.\/lib\/supabase|from '\.\/supabase/, 'só em memória, sem pedidos');
  assert.match(ler('modules/duotone-audio/index.ts'), /nativo\.analisarRitmo\(uri, desde, segundos\)/);
  assert.match(ler('src/screens/PersonalizarScreen.tsx'), /\{linha\('respirar'\)\}/);
  assert.match(ler('src/screens/PersonalizarScreen.tsx'), /nomes: \['Off', 'Faint', 'Subtle', 'Stronger'\], valores: \['nao', 'leve', 'subtil', 'forte'\]/);
}

console.log('A capa pulsa nos bombos: o detetor do PC na música toda, a pancada de 85 ms, e parada entre eles.');
