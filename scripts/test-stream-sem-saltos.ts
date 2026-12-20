/**
 * Tocar enquanto descarrega sem os defeitos de setembro (20/12, 9.0.1): uma
 * música que saltava sozinha para a seguinte a meio, uma que parava sozinha, e
 * arranques longos. As regras puras (`fimFalsoNoStream`, `paradoSemDados`, a
 * pausa de fora, os pedaços da sessão) e, lido como texto, que o leitor as usa
 * nos sítios certos: o `playToEnd`, o fim sem dados, a pausa de fora, a
 * passagem do AutoMix e o fim do download.
 *
 * Correr: node --experimental-strip-types scripts/test-stream-sem-saltos.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FIM_CEDO_DE_MAIS_S, PERTO_DO_FIM_S, SEM_DADOS_A_FRENTE_S, fimFalsoNoStream, paradoSemDados,
} from '../src/lib/fimDeFaixa.ts';
import { pausaDeFora } from '../src/lib/pausaDeFora.ts';
import { chegou, concluir, criarPedacos, cresceu, numSolto, prontoDesde } from '../src/lib/pedacosNoDisco.ts';

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}: ${(e as Error).stack}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

console.log('Tocar enquanto descarrega, sem saltos nem paragens:');

// --- o fim que não é fim ---------------------------------------------------------
const fim = (o: Partial<Parameters<typeof fimFalsoNoStream>[0]>) =>
  fimFalsoNoStream({ aTransmitir: true, inteiro: false, posicaoSegundos: 90, duracaoSegundos: 213, ...o });

caso('fora do stream, um fim é sempre um fim (um ficheiro, uma duração de catálogo errada)', () => {
  assert.equal(fim({ aTransmitir: false }), false);
  assert.equal(fim({ aTransmitir: false, posicaoSegundos: 10 }), false);
});
caso('a meio, com o download por acabar: não é fim (era a música que saltava sozinha)', () => {
  assert.equal(fim({}), true);
  assert.equal(fim({ posicaoSegundos: 0 }), true);
  assert.equal(fim({ posicaoSegundos: 213 - PERTO_DO_FIM_S - 1.5 }), true);
});
caso('no fim de verdade, mesmo com o download por acabar (o fim chega logo com o início): é fim', () => {
  assert.equal(fim({ posicaoSegundos: 212.5 }), false);
  assert.equal(fim({ posicaoSegundos: 213 - PERTO_DO_FIM_S - 1 }), false);
});
caso('sem duração e com o download por acabar: desconfia-se sempre', () => {
  assert.equal(fim({ duracaoSegundos: 0, posicaoSegundos: 500 }), true);
  assert.equal(fim({ duracaoSegundos: NaN, posicaoSegundos: 500 }), true);
});
caso('com o download inteiro: só um fim muito antes da duração é falso', () => {
  assert.equal(fim({ inteiro: true, posicaoSegundos: 90 }), true);
  assert.equal(fim({ inteiro: true, posicaoSegundos: 213 - FIM_CEDO_DE_MAIS_S + 0.5 }), false);
  assert.equal(fim({ inteiro: true, posicaoSegundos: 212 }), false);
  assert.equal(fim({ inteiro: true, duracaoSegundos: 0, posicaoSegundos: 30 }), false, 'sem duração, o motor que tinha tudo manda');
});
caso('uma posição sem sentido não rebenta nada', () => {
  assert.equal(fim({ posicaoSegundos: NaN }), true);
  assert.equal(fim({ inteiro: true, posicaoSegundos: NaN }), true);
});

// --- parado sem dados -----------------------------------------------------------
const parado = (o: Partial<Parameters<typeof paradoSemDados>[0]>) =>
  paradoSemDados({ aTransmitir: true, inteiro: false, posicaoSegundos: 40, carregadoAteSegundos: 40.3, duracaoSegundos: 213, ...o });

caso('a meio de um stream, sem nada carregado à frente: parou por falta de bytes', () => {
  assert.equal(parado({}), true);
  assert.equal(parado({ carregadoAteSegundos: 40 + SEM_DADOS_A_FRENTE_S - 0.01 }), true);
});
caso('com som carregado à frente é uma pausa de quem ouve, e decide a pausa de fora', () => {
  assert.equal(parado({ carregadoAteSegundos: 60 }), false);
  assert.equal(parado({ carregadoAteSegundos: 40 + SEM_DADOS_A_FRENTE_S }), false);
});
caso('fora do stream, com o download inteiro, sem saber o carregado, ou no fim: nunca', () => {
  assert.equal(parado({ aTransmitir: false }), false);
  assert.equal(parado({ inteiro: true }), false);
  assert.equal(parado({ carregadoAteSegundos: -1 }), false, 'o expo-video sem resposta não é falta de dados');
  assert.equal(parado({ carregadoAteSegundos: NaN }), false);
  assert.equal(parado({ posicaoSegundos: 212, carregadoAteSegundos: 212.1 }), false);
});

caso('a pausa de fora não leva uma paragem por falta de bytes (era a música que parava sozinha)', () => {
  const base = {
    queriaTocar: true, motorAtivoEDestaFaixa: true, aTocar: false, estadoNativo: 'rate=0 status=0 waits=1',
    posicaoS: 40, inicioS: 0, duracaoS: 213, msDesdeOUltimoAvanco: 300, entregaAMeio: false,
  };
  assert.equal(pausaDeFora(base), true, 'sem o sinal, parecia uma pausa no ecrã bloqueado');
  assert.equal(pausaDeFora({ ...base, semDadosAFrente: true }), false);
  assert.equal(pausaDeFora({ ...base, semDadosAFrente: false }), true, 'uma pausa a sério continua a ser pausa');
});

// --- os pedaços da sessão --------------------------------------------------------
caso('a sessão serve o fim antes do meio, e junta-os quando o início lá chega', () => {
  const T = 3_500_000, CAUDA = 65_536;
  const p = criarPedacos(T);
  chegou(p, T - CAUDA, T);
  assert.equal(prontoDesde(p, 0), 0, 'sem início, nada');
  assert.equal(prontoDesde(p, T - 16), T, 'a espreitadela ao fim é servida');
  assert.equal(numSolto(p, T - 16), true);
  assert.equal(prontoDesde(p, T - CAUDA - 1), T - CAUDA - 1, 'antes do fim, espera');
  cresceu(p, 262_144);
  assert.equal(prontoDesde(p, 1000), 262_144);
  assert.equal(prontoDesde(p, 262_144), 262_144, 'o buraco espera');
  cresceu(p, T - CAUDA);
  assert.equal(p.seguidos, T, 'juntaram-se');
  assert.deepEqual(p.soltos, []);
  cresceu(p, 10);
  assert.equal(p.seguidos, T, 'nunca anda para trás');
  concluir(p);
  assert.equal(prontoDesde(p, T - 1), T);
});

// --- o leitor usa-as nos sítios certos -------------------------------------------
const leitor = ler('src/components/YouTubePlayerView.tsx');
const bloco = (inicio: string, tamanho = 2600) => {
  const i = leitor.indexOf(inicio);
  assert.ok(i >= 0, `não encontrei "${inicio}"`);
  return leitor.slice(i, i + tamanho);
};

caso('o `playToEnd` pergunta ao `fimFalsoNoStream` antes de avançar, e passa para o ficheiro no ponto ouvido', () => {
  const b = bloco("useEventListener(player, 'playToEnd'", 4000);
  const guarda = b.indexOf('fimFalsoNoStream(');
  const avanca = b.indexOf("onStateChange('ended')");
  assert.ok(guarda > 0 && avanca > guarda, 'a guarda vem antes do avanço');
  assert.match(b, /fallbackRef\.current\(ouvido\)/, 'retoma onde se ouvia, e não no fim que o motor julgou ver');
  assert.match(b, /if \(emStream\.socorrida\) return;/, 'com a troca a caminho, o fim não avança nada');
});
caso('o fim sem dados perto do fim, num stream por acabar, passa para o ficheiro em vez de avançar', () => {
  const b = bloco('fimPorFaltaDeDados({', 2200);
  const guarda = b.indexOf('emStream && !emStream.inteiro');
  const avanca = b.indexOf('avancarPorFimSilencioso()');
  assert.ok(guarda > 0 && avanca > guarda);
});
caso('a pausa de fora recebe o `semDadosAFrente`, e a paragem sem dados volta a tocar', () => {
  const b = bloco('const verSeFoiDeFora = ', 5000);
  assert.match(b, /carregadoAteS = motor\.bufferedPosition/);
  assert.match(b, /paradoSemDados\(/);
  assert.match(b, /semDadosAFrente,\n/);
  assert.match(b, /motor\.play\(\)/);
});
caso('nenhuma passagem (AutoMix, crossfade) começa com o download desta por acabar', () => {
  const b = bloco('const prepararSeguinte = async () => {', 3500);
  assert.match(b, /const emStream = streamAtual\(\);\n\s*if \(emStream && !emStream\.inteiro\) return;/);
  assert.ok(b.indexOf('emStream && !emStream.inteiro') < b.indexOf('podeCrossfade('), 'antes de decidir a passagem');
});
caso('o fim do download põe a tocar o motor que parou por falta de bytes', () => {
  const b = bloco('estaTransmissao.inteiroEm = Date.now();', 1400);
  assert.match(b, /if \(!m\.playing\) \{[\s\S]*m\.play\(\);/);
});
caso('a troca para o ficheiro aceita o ponto onde retomar', () => {
  assert.match(leitor, /const runDownloadFallback = async \(retomarEm\?: number\): Promise<boolean> =>/);
  assert.match(leitor, /resumeAt = retomarEm \?\? motorActivo\(\)\.currentTime/);
});
caso('o `primeira_nota` de um stream diz o que o motor pediu antes de tocar', () => {
  const b = bloco("dados.depois_do_ficheiro = ", 900);
  assert.match(b, /dados\.alem = d\.alemAntesDoSom/);
  assert.match(b, /dados\.motor_ms = d\.primeiroServidoMs/);
});

// --- o nativo e a ponte -------------------------------------------------------------
caso('a sessão nativa usa a conta pura (a mesma que o CI compara com a do JS), e o módulo expõe o `chegou`', () => {
  const sessao = ler('modules/duotone-stream/ios/DuotoneStreamSession.swift');
  assert.match(sessao, /private var pedacos: PedacosNoDisco/);
  assert.match(sessao, /pedacos\.prontoDesde\(cursor\)/);
  assert.doesNotMatch(sessao, /disponiveis = /, 'nenhuma conta à parte da do Puro/');
  const modulo = ler('modules/duotone-stream/ios/DuotoneStreamModule.swift');
  assert.match(modulo, /Function\("chegou"\) \{ \(sessao: String, inicio: Int, fim: Int\) in/);
  const ponte = ler('modules/duotone-stream/index.ts');
  assert.match(ponte, /typeof nativo\.chegou === 'function'/, 'um binário sem ele degrada');
  const ci = ler('.github/workflows/swift-puro.yml');
  assert.match(ci, /teste-stream\.swift/);
  assert.match(ci, /src\/lib\/pedacosNoDisco\.ts/);
});

console.log(falhas ? `\n  ${falhas} caso(s) a falhar.\n` : '\n  Todos os casos passaram.\n');
process.exit(falhas ? 1 : 0);
