/**
 * Pausar e retomar fora da app no iPhone (18/10): ecrã bloqueado, Centro de
 * Controlo, AirPods, carro. A pausa de fora passa a ser a intenção da pessoa
 * (antes o watchdog julgava o stream preso e a música voltava sozinha); um
 * stream à espera de dados, um arranque, uma troca de fonte e o fim da faixa
 * não contam. Ver lib/pausaDeFora.ts.
 *
 * Correr: node --experimental-strip-types scripts/test-pausa-de-fora.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ANDAVA_HA_MENOS_DE_MS, ESPERAS_NO_ARRANQUE, estadoDoMotor, marcarPausaDeFora, paragemNoArranque, pausaDeFora, pausouDeForaHaPouco, playDeFora,
  MARGEM_DO_ARRANQUE_NO_AIRPLAY_S, TENTATIVAS_NO_ARRANQUE,
} from '../src/lib/pausaDeFora.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
// Os finais de linha do Windows (o CI faz checkout com CRLF): tudo em LF.
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

// O relatório do João (5.1.8): pausou no ecrã bloqueado a meio de uma música.
const PAUSADO = 'rate=0.000 default=1.000 status=0 waits=1';
const A_ESPERA = 'rate=1.000 default=1.000 status=1 waiting=AVPlayerWaitingToMinimizeStallsReason waits=1';
const A_TOCAR = 'rate=1.000 default=1.000 status=2 waits=1';
const base = {
  queriaTocar: true, motorAtivoEDestaFaixa: true, aTocar: false, estadoNativo: PAUSADO,
  posicaoS: 120, duracaoS: 240, msDesdeOUltimoAvanco: 900, entregaAMeio: false,
};

console.log('\no estado do AVPlayer');
caso('lê o timeControlStatus do texto nativo', () => {
  assert.equal(estadoDoMotor(PAUSADO), 0);
  assert.equal(estadoDoMotor(A_ESPERA), 1);
  assert.equal(estadoDoMotor(A_TOCAR), 2);
  assert.equal(estadoDoMotor('native=n/a'), null, 'um binário sem ele: não se decide nada');
  assert.equal(estadoDoMotor('native=error'), null);
});

console.log('\na pausa de fora');
caso('a meio de uma música que andava, pausado: foi a pessoa', () => assert.equal(pausaDeFora(base), true));
caso('à espera de dados (stream preso) não é pausa: o watchdog continua a tratar dele', () =>
  assert.equal(pausaDeFora({ ...base, estadoNativo: A_ESPERA }), false));
caso('sem o estado nativo, como antes', () => assert.equal(pausaDeFora({ ...base, estadoNativo: 'native=n/a' }), false));
caso('a app já não queria tocar (uma chamada, os auscultadores, o botão da app)', () =>
  assert.equal(pausaDeFora({ ...base, queriaTocar: false }), false));
caso('o motor que parou já não é o ativo (a troca do crossfade)', () =>
  assert.equal(pausaDeFora({ ...base, motorAtivoEDestaFaixa: false }), false));
caso('voltou a tocar entretanto', () => assert.equal(pausaDeFora({ ...base, aTocar: true }), false));
caso('no arranque (posição ~0) não é pausa de ninguém', () => assert.equal(pausaDeFora({ ...base, posicaoS: 0.4 }), false));
// O relato de 8/12 (8.0.0, ecrã bloqueado): a seguinte começava nos 12 s (o início
// marcado à mão ou o fim da intro sem música), o AVPlayer encravava logo depois de
// trocar de item (status 0) e a app julgava-o uma pausa do ecrã bloqueado.
caso('no arranque de uma música que começa fora do 0 também não é pausa de ninguém', () => {
  assert.equal(pausaDeFora({ ...base, posicaoS: 12.3, inicioS: 12 }), false);
  assert.equal(pausaDeFora({ ...base, posicaoS: 12.9, inicioS: 12 }), false);
});
// O relato de 21/12 (9.1.1, no carro): a tocar enquanto descarregava, o stream acabou
// aos 19,9 s, a app passou para o ficheiro nesse ponto e o AVPlayer parou logo a seguir
// ao play (status 0). A troca conta como um arranque a partir dos 19,9 s.
caso('logo depois de trocar de fonte a meio, no ponto onde ia, não é pausa de ninguém', () => {
  assert.equal(pausaDeFora({ ...base, posicaoS: 20.2, inicioS: 19.9, msDesdeOUltimoAvanco: 300 }), false);
  assert.equal(pausaDeFora({ ...base, posicaoS: 20.2, inicioS: 0, msDesdeOUltimoAvanco: 300 }), true, 'sem isso, era o que acontecia');
});
caso('uma pausa a sério depois de a música começar fora do 0 continua a contar', () =>
  assert.equal(pausaDeFora({ ...base, posicaoS: 40, inicioS: 12 }), true));
caso('no fim da música é o fim, não uma pausa', () => assert.equal(pausaDeFora({ ...base, posicaoS: 239 }), false));
caso('a posição já estava parada (uma troca de fonte depois de encravar)', () =>
  assert.equal(pausaDeFora({ ...base, msDesdeOUltimoAvanco: ANDAVA_HA_MENOS_DE_MS + 1 }), false));
caso('com a passagem a entregar a faixa seguinte', () => assert.equal(pausaDeFora({ ...base, entregaAMeio: true }), false));

// 22/12, um utilizador com HomePods mini: parava no fim de cada música.
caso('no AirPlay, uma paragem nos primeiros 3 s da música seguinte é do arranque', () => {
  assert.equal(pausaDeFora({ ...base, posicaoS: 2.1, margemS: MARGEM_DO_ARRANQUE_NO_AIRPLAY_S }), false);
  assert.equal(pausaDeFora({ ...base, posicaoS: 2.1 }), true, 'fora do AirPlay continua a ser uma pausa');
  assert.equal(pausaDeFora({ ...base, posicaoS: 40, margemS: MARGEM_DO_ARRANQUE_NO_AIRPLAY_S }), true, 'e no resto da música também');
  assert.equal(paragemNoArranque({ aTocar: false, pronto: true, posicaoS: 2.1, inicioS: 0, tentativas: 0, esperas: 0, margemS: MARGEM_DO_ARRANQUE_NO_AIRPLAY_S }), 'tocar');
});

console.log('\no motor que pára logo ao arrancar');
const parado = { aTocar: false, pronto: true, posicaoS: 20.2, inicioS: 19.9, tentativas: 0, esperas: 0 };
caso('parado e pronto: toca outra vez, até ao limite, e depois desiste', () => {
  for (let n = 0; n < TENTATIVAS_NO_ARRANQUE; n++) assert.equal(paragemNoArranque({ ...parado, tentativas: n }), 'tocar');
  assert.equal(paragemNoArranque({ ...parado, tentativas: TENTATIVAS_NO_ARRANQUE }), 'desistir');
});
caso('a tocar, ou já para lá do arranque: nada', () => {
  assert.equal(paragemNoArranque({ ...parado, aTocar: true }), 'nada');
  assert.equal(paragemNoArranque({ ...parado, posicaoS: 21 }), 'nada');
});
caso('ainda a carregar: espera, mas não para sempre', () => {
  assert.equal(paragemNoArranque({ ...parado, pronto: false }), 'esperar');
  assert.equal(paragemNoArranque({ ...parado, pronto: false, esperas: ESPERAS_NO_ARRANQUE }), 'nada', 'a rede fraca nunca acaba em pausa');
});

console.log('\no play de fora');
caso('a app em pausa e o motor a tocar: foi a pessoa (no ecrã bloqueado)', () =>
  assert.equal(playDeFora({ queriaTocar: false, motorAtivoEDestaFaixa: true, aTocar: true, estadoNativo: A_TOCAR }), true));
caso('a app já queria tocar: é o nosso próprio play', () =>
  assert.equal(playDeFora({ queriaTocar: true, motorAtivoEDestaFaixa: true, aTocar: true, estadoNativo: A_TOCAR }), false));
caso('o motor em espera a preparar a seguinte não conta', () =>
  assert.equal(playDeFora({ queriaTocar: false, motorAtivoEDestaFaixa: false, aTocar: true, estadoNativo: A_TOCAR }), false));
caso('à espera de dados não é tocar', () =>
  assert.equal(playDeFora({ queriaTocar: false, motorAtivoEDestaFaixa: true, aTocar: true, estadoNativo: A_ESPERA }), false));

console.log('\numa chamada logo a seguir');
caso('uma interrupção mesmo depois de uma pausa de fora conta como "estava a tocar"', () => {
  marcarPausaDeFora(1_000);
  assert.equal(pausouDeForaHaPouco(1_500), true);
  assert.equal(pausouDeForaHaPouco(10_000), false);
});

console.log('\nligado');
caso('o motor do iPhone decide no playingChange, depois de esperar', () => {
  const y = ler('src/components/YouTubePlayerView.tsx');
  assert.match(y, /if \(!isPlaying\) recuperarSeParouAoArrancar\(\);\n\s+verSeFoiDeFora\(player, isPlaying\);/);
  assert.match(y, /const msDesdeOUltimoAvanco = Date\.now\(\) - lastProgressRef\.current\.at;/, 'medido no instante do evento');
  assert.match(y, /marcarPausaDeFora\(\);\n\s+st\.pausePlayback\(\);/, 'a pausa de fora passa a ser a intenção');
  assert.match(y, /void st\.togglePlay\(\);/, 'e o play de fora também');
  assert.match(y, /\}, aTocarAgora \? 400 : PAUSA_DE_FORA_MS\);/);
  // Onde a música começou (8/12): os dois vigias do arranque medem a partir dali.
  assert.match(y, /const inicioDoArranqueS = resumeMs != null && \(mesmaNaSala \|\| resumeMs > 1500\) \? resumeMs \/ 1000 : 0;/);
  assert.match(y, /arranqueRef\.current = autoplay \? \{ run: runId, em: Date\.now\(\), tentativas: 0, esperas: 0, aVer: false, inicioS: inicioDoArranqueS \} : null;/);
  assert.match(y, /posicaoS, inicioS, duracaoS: duracaoDaFaixa \?\? duracao, margemS,/, 'a pausa de fora');
  assert.match(y, /if \(arranqueRef\.current && vemDeUmFim && ehAirPlay\(useSaidaDeAudio\.getState\(\)\.saida\)\)/, 'a folga do AirPlay só depois de um fim natural');
  assert.match(y, /a\.margemS = undefined;/, 'e só para a primeira paragem: a segunda é de quem ouve');
  assert.match(y, /inicioS: a\.inicioS, tentativas: a\.tentativas, esperas: a\.esperas, margemS: a\.margemS,/, 'e o tocar outra vez de quem parou ao arrancar');
  assert.match(y, /aplicarVelocidadeNativa\);\n\s+\} catch \{\n[^\n]*\n\s+return;\n\s+\}\n\s+verOArranque\(a, 1000\);/, 'e confirma que pegou');
  assert.match(y, /if \(a\.inicioS > 1 && !sala\.sessao && downloadTriedRef\.current\) usePlayer\.getState\(\)\.pausePlayback\(\);/, 'sem pegar, o botão diz a verdade');
  assert.match(y, /\?\? a\.inicioS \* 1000\) \/ 1000;/, 'que volta ao início dela, e não ao 0');
  // As trocas de fonte a meio (21/12): as três voltas da recuperação armam os vigias do
  // arranque no ponto onde a fonte nova começa, antes do play.
  assert.match(y, /const vigiarComoArranque = \(inicioS: number\) => \{\n\s+arranqueRef\.current = \{ run: runIdRef\.current, em: Date\.now\(\), tentativas: 0, esperas: 0, aVer: false, troca: true, inicioS: Math\.max\(0, inicioS\) \};/);
  for (const n of [1, 2]) {
    assert.match(y, new RegExp(`vigiarComoArranque\\(resumeAt > 1 \\? resumeAt : 0\\);\\n\\s+registarNaVelocidade\\(\`play from recovery path #${n} `), `a volta #${n}`);
  }
  assert.match(y, /vigiarComoArranque\(retomarEm > 1 \? retomarEm : 0\);\n\s+registarNaVelocidade\(`play from recovery path #3 /, 'a volta #3 (o HLS)');
  assert.equal((y.match(/play from recovery path #\d/g) ?? []).length, 3, 'uma volta nova também tem de armar os vigias');
  // O corte de uma troca a meio é o mais curto que dá (22/12): nem a espera do
  // arranque, nem a subida de 1 s de quem retoma de uma pausa.
  assert.match(y, /verOArranque\(a, a\.troca \? VER_A_TROCA_MS : VER_O_ARRANQUE_MS\);/);
  assert.equal((y.match(/motorActivo\(\)\.play\(\);\n\s+fadeIn\(FADE_DA_TROCA_MS\);/g) ?? []).length, 3, 'nas três voltas');
  const r = ler('src/components/PlayerRoot.tsx');
  assert.match(r, /tocavaAntes: st\.isPlaying \|\| pausouDeForaHaPouco\(\)/, 'a chamada a seguir ainda retoma');
});

console.log(falhas ? `\n  ${falhas} caso(s) a falhar.\n` : '\n  Todos os casos passaram.\n');
process.exit(falhas ? 1 : 0);
