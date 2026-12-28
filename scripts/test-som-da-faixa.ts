/**
 * A linha de cada música no relatório de reprodução (28/12): como entrou, por
 * onde saiu, com que EQ, velocidade e formato, e a sessão de áudio do iOS.
 *
 * Correr: node --experimental-strip-types scripts/test-som-da-faixa.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comoEntrou, linhaDoSom, type SomDaFaixa } from '../src/lib/somDaFaixa.ts';
import { limparHistorico, registarNoSom, relatorio } from '../src/lib/playbackDiagnostics.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}

const base: SomDaFaixa = {
  id: 'abc', entrou: 'depois-do-fim', saida: 'CarAudio', ganhos: [0, 0, 0], eqDaSaida: false,
  velocidade: 1, mantemTom: false, origem: 'cache', opus: false, automix: false, crossfadeS: 6,
  nativo: 'playback/default out=CarAudio 48000Hz 2ch buffer=23ms tap=0',
};

caso('como entrou: a passagem ganha ao fim natural, e um fim antigo não conta', () => {
  const c = { passagem: false, porAutomix: false, fimNaturalEm: null, agora: 100_000, janelaMs: 5000 };
  assert.equal(comoEntrou(c), 'escolhida');
  assert.equal(comoEntrou({ ...c, fimNaturalEm: 98_000 }), 'depois-do-fim');
  assert.equal(comoEntrou({ ...c, fimNaturalEm: 10_000 }), 'escolhida');
  assert.equal(comoEntrou({ ...c, passagem: true, fimNaturalEm: 98_000 }), 'crossfade');
  assert.equal(comoEntrou({ ...c, passagem: true, porAutomix: true }), 'automix');
});
caso('a linha diz a saída, o formato, o EQ, a velocidade, a passagem e a sessão', () => {
  assert.equal(linhaDoSom(base),
    'abc: after the last song ended, no transition | CarAudio | aac from disk | EQ off | speed 1 | crossfade 6s | '
    + 'playback/default out=CarAudio 48000Hz 2ch buffer=23ms tap=0');
  const l = linhaDoSom({ ...base, ganhos: [2, -4.5], eqDaSaida: true, velocidade: 0.9, mantemTom: true, opus: true, automix: true });
  assert.ok(l.includes('opus from disk'));
  assert.ok(l.includes('EQ on (up to -4.5 dB, from the output preset)'));
  assert.ok(l.includes('speed 0.9 keeping pitch'));
  assert.ok(l.includes('AutoMix on'));
});
caso('o HLS é sempre AAC, e um binário antigo diz que não sabe da sessão', () => {
  assert.ok(linhaDoSom({ ...base, origem: 'hls', opus: true }).includes('aac from HLS'));
  assert.ok(linhaDoSom({ ...base, nativo: '' }).endsWith('iOS session n/a'));
});
caso('o relatório tem a secção, com um máximo de linhas', () => {
  limparHistorico();
  const ctx = { versao: '1', build: 'b', plataforma: 'ios', gerado: 'x' };
  assert.ok(!relatorio(ctx).includes('how each song sounded'));
  for (let i = 0; i < 60; i++) registarNoSom(`linha ${i}.`);
  const t = relatorio(ctx);
  assert.ok(t.includes('how each song sounded') && t.includes('linha 59.') && !t.includes('linha 19.') && t.includes('linha 20.'));
  limparHistorico();
  assert.ok(!relatorio(ctx).includes('how each song sounded'));
});
caso('o leitor escreve-a no primeiro som, e o nativo nunca diz o nome do aparelho', () => {
  const v = ler('src/components/YouTubePlayerView.tsx');
  assert.ok(v.includes('if (aTocar) { largarNoArranque(); anotarSom(); }'));
  assert.ok(v.includes("somRef.current = { run: runIdRef.current, entrou, origem: 'cache' };"), 'a que entra por uma passagem');
  const swift = ler('modules/duotone-audio/ios/DuotoneAudioModule.swift');
  const f = swift.slice(swift.indexOf('AsyncFunction("estadoDoSom")'), swift.indexOf('Function("definirTomDaVelocidade")'));
  assert.ok(f.includes('portType.rawValue') && !f.includes('portName'));
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.`); process.exit(1); }
console.log('\nO som de cada música: ok');
