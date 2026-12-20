/**
 * Começar com uns segundos à frente (20/12, um amigo do João: "start a song or podcast
 * after loading the first couple of seconds"). Os `app_events` do iPhone diziam que o
 * stream tocava DEPOIS de a música inteira chegar: o AVPlayer, com a espera do buffer,
 * não sabe prever um resource loader. O módulo de áudio põe-no a tocar com 3 s à frente.
 * Lê o Swift como texto (só o CI o compila).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
const caso = (nome: string, fn: () => void) => {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
};

const swift = ler('modules/duotone-audio/ios/DuotoneAudioModule.swift');
const corpo = swift.slice(swift.indexOf('private func tocarSeJaChega('), swift.indexOf('private func tocarSeJaChega(') + 1600);

caso('cada motor ouve o estado e o que o item carrega, e larga as duas vigias', () => {
  assert.match(swift, /motor\.naEspera = p\.observe\(\\\.timeControlStatus, options: \[\.new\]\)[\s\S]{0,160}self\?\.tocarSeJaChega\(jogador\)/);
  assert.match(swift, /self\.vigiarOBuffer\(item, de: motor\)\n\s+self\.aplicarNoItem\(item, de: motor\)/);
  assert.match(swift, /motor\.noBuffer = item\?\.observe\(\\\.loadedTimeRanges/);
  assert.match(swift, /naEspera\?\.invalidate\(\)\n\s+naEspera = nil\n\s+noBuffer\?\.invalidate\(\)\n\s+noBuffer = nil/);
});

caso('só mexe num leitor à espera da previsão, com a espera ligada e o item pronto', () => {
  assert.match(corpo, /p\.timeControlStatus == \.waitingToPlayAtSpecifiedRate/);
  // Quem desligou a espera de propósito (a velocidade, o AutoMix) não passa por aqui.
  assert.match(corpo, /p\.automaticallyWaitsToMinimizeStalling,/);
  assert.match(corpo, /razao == \.toMinimizeStalls \|\| razao == \.evaluatingBufferingRate/);
  assert.match(corpo, /p\.rate > 0/);
  assert.match(corpo, /item\.status == \.readyToPlay/);
});

caso('toca com 3 s à frente (ou o que falta da música), à taxa pedida', () => {
  assert.match(swift, /private static let segundosParaComecar = 3\.0/);
  assert.match(corpo, /guard aFrente >= min\(DuotoneAudioModule\.segundosParaComecar, falta - 0\.25\) else \{ return \}/);
  assert.match(corpo, /p\.playImmediately\(atRate: p\.rate\)/);
  // A espera NÃO se desliga aqui: um engasgo a meio volta a esperar sozinho.
  assert.doesNotMatch(corpo, /automaticallyWaitsToMinimizeStalling = false/);
});

caso('o primeira_nota de um stream diz se o som veio depois do ficheiro inteiro', () => {
  const vista = ler('src/components/YouTubePlayerView.tsx');
  assert.match(vista, /estaTransmissao\.inteiroEm = Date\.now\(\);/);
  assert.match(vista, /dados\.depois_do_ficheiro = tr\.inteiroEm != null && tr\.inteiroEm <= soou;/);
  assert.match(vista, /registarEvento\('primeira_nota', dados\);/);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('tudo bem');
