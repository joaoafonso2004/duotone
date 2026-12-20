/**
 * O que fazer quando a posição da faixa deixa de avançar.
 *
 * Há duas paragens diferentes e a distância ao fim é que as separa:
 *
 *  - **Longe do fim** o stream progressivo não arrancou ou morreu a meio
 *    (típico de músicas longas em 4G). Vale a pena trocar para o ficheiro
 *    descarregado, que arranca de certeza.
 *  - **No último par de segundos** não há nada a recuperar: o áudio acabou. Há
 *    streams do YouTube que declaram no contentor mais duração do que têm de
 *    dados, e o AVPlayer fica à espera do resto sem nunca emitir o
 *    `AVPlayerItemDidPlayToEndTime`. Sem isto a música ficava presa a 3:06 de
 *    3:07 e a fila não avançava.
 *
 * E há uma terceira paragem, que durante muito tempo não estava aqui: a que
 * **nunca arranca**. Nem posição a avançar, nem download a avançar, nada. Essa
 * não tem recuperação nenhuma -- o que tem de haver é um LIMITE, para a app
 * poder dizer que falhou em vez de ficar em 0:00 a fingir que carrega.
 *
 * Função pura -- ver scripts/test-fim-de-faixa.ts.
 */

export type AcaoDoWatchdog = 'nada' | 'descarregar' | 'desistir';

/** A que distância do fim se considera que a faixa já lá está. */
export const PERTO_DO_FIM_S = 2;

/** Parado a meio. Mais folga: aqui ainda pode ser buffering a sério. */
export const PRESO_A_MEIO_MS = 6000;

/** Abaixo disto considera-se que a faixa nunca chegou a arrancar. */
export const ARRANCOU_S = 0.5;

/**
 * Quanto tempo sem NADA a mexer antes de dar a tentativa por perdida.
 *
 * Generoso: 4G lento a descarregar um ficheiro grande é lento, mas mexe -- e
 * enquanto mexer isto não dispara. Só conta o tempo em que nem a posição nem
 * o download avançam.
 */
export const DESISTIR_MS = 45000;

export function acaoDoWatchdog(estado: {
  /** A app tenciona tocar? Em pausa não se faz nada. */
  querTocar: boolean;
  /** Há quanto tempo a posição não muda. */
  paradoMs: number;
  posicaoSegundos: number;
  /** 0 quando desconhecida — aí não se arrisca o salto. */
  duracaoSegundos: number;
  /** Já se tentou o ficheiro descarregado nesta faixa. */
  jaDescarregou: boolean;
  /**
   * Há quanto tempo o download não avança um único byte. `null` quando não há
   * download nenhum em curso -- e aí, com a posição parada em zero, não há
   * mesmo nada a acontecer.
   */
  downloadParadoMs?: number | null;
}): AcaoDoWatchdog {
  if (!estado.querTocar) return 'nada';

  const perto =
    estado.duracaoSegundos > 0 &&
    estado.posicaoSegundos >= estado.duracaoSegundos - PERTO_DO_FIM_S;

  // Perto do fim não se faz nada AQUI. Este caminho só sabe que a posição
  // parou, e uma pausa parada é indistinguível de um encravamento parado --
  // avançar por relógio saltava uma faixa que o utilizador tinha pausado nos
  // últimos segundos. Quem trata do fim é o `fimPorFaltaDeDados`, que tem o
  // sinal que separa os dois casos.
  if (perto) return 'nada';

  // A DESISTÊNCIA VEM PRIMEIRO, e o `jaDescarregou` não a pode bloquear.
  //
  // Isto estava ao contrário, e o erro é subtil: eu punha o `jaDescarregou`
  // à frente e só considerava desistir DEPOIS. Mas há um caminho em que ele
  // nunca é verdadeiro -- quando o que encrava é a RESOLUÇÃO do stream, antes
  // de o download sequer começar. Aí a função devolvia `descarregar` para
  // sempre, quem chamava tentava trocar para um ficheiro que ainda não existe,
  // falhava, e voltava tudo ao início. Um ciclo silencioso: 0:00 eterno, sem
  // erro, sem recuperação, e só reiniciar a app resolvia.
  //
  // É precisamente o caso de trocar de música depressa, que é quando há
  // resoluções a mais em curso ao mesmo tempo.
  //
  // A ordem certa é esta: nunca arrancou e nada anda há muito tempo -> desiste,
  // venha o encrave de onde vier. Como o prazo aqui (45 s) é muito maior do que
  // o de trocar para o ficheiro (6 s), a tentativa barata continua a acontecer
  // primeiro -- só deixa de ser a única saída.
  const nuncaArrancou = estado.posicaoSegundos <= ARRANCOU_S;
  const downloadParado =
    estado.downloadParadoMs == null || estado.downloadParadoMs > DESISTIR_MS;
  if (nuncaArrancou && estado.paradoMs > DESISTIR_MS && downloadParado) return 'desistir';

  if (!estado.jaDescarregou) {
    return estado.paradoMs > PRESO_A_MEIO_MS ? 'descarregar' : 'nada';
  }

  return 'nada';
}

/** Quão perto do fim é preciso estar para o buffer vazio valer como fim. */
export const SEM_DADOS_PERTO_DO_FIM_S = 2;

/**
 * O caminho que funciona com o ecrã bloqueado.
 *
 * O `setInterval` acima é suspenso pelo iOS quando o ecrã apaga, por isso não
 * chega para resolver isto de vez. O `statusChange` do expo-video, esse, vem de
 * KVO no AVPlayer e continua a chegar.
 *
 * E é ele que distingue os dois casos que em JS pareciam iguais
 * (ver VideoPlayerObserver.swift, onTimeControlStatusChanged):
 *
 *   - pausa            -> timeControlStatus `.paused`                 -> readyToPlay
 *   - encravamento     -> `.waitingToPlayAtSpecifiedRate`             -> loading
 *
 * Exige-se também que o motor tenha mesmo parado (`aTocar` falso): um aviso de
 * buffer a meio da reprodução normal não conta.
 */
export function fimPorFaltaDeDados(estado: {
  querTocar: boolean;
  /** `player.status === 'loading'`. */
  aCarregar: boolean;
  /** `player.playing` — durante a reprodução normal é verdadeiro. */
  aTocar: boolean;
  posicaoSegundos: number;
  duracaoSegundos: number;
}): boolean {
  if (!estado.querTocar || !estado.aCarregar || estado.aTocar) return false;
  if (estado.duracaoSegundos <= 0) return false;
  return estado.posicaoSegundos >= estado.duracaoSegundos - SEM_DADOS_PERTO_DO_FIM_S;
}

/**
 * Que duração dar aos dois detetores acima.
 *
 * Em todo o resto da app o `player.duration` fica DE FORA, e por boa razão: há
 * m4a do YouTube que declaram o dobro, e com um deles a barra mentia e a
 * passagem do crossfade começava a meio da música.
 *
 * Aqui entra -- mas em ÚLTIMO recurso, só quando a app não sabe a duração de
 * mais lado nenhum. O que torna isto seguro é o sentido do erro. A pergunta que
 * se faz a seguir é "já passei do fim menos dois segundos?", e uma duração
 * grande de mais nunca chega a ser atingida: perde-se a deteção, que é
 * exatamente o que já acontecia sem duração nenhuma. Mau seria uma duração
 * PEQUENA de mais -- essa saltava uma faixa a meio -- e não é essa a forma
 * deste defeito.
 *
 * Sem isto, uma faixa que chega à fila sem duração ficava presa no último
 * segundo PARA SEMPRE. É o caso das sugestões do shuffle inteligente quando o
 * InnerTube não manda o `lengthText`: o contentor declara mais dados do que
 * tem, o AVPlayer espera pelo resto e nunca emite o `playToEnd`, e as duas
 * redes de segurança estavam ambas caladas por não haver duração.
 *
 * Aceita lixo de propósito: antes de o item carregar, o AVPlayer devolve `NaN`
 * ou `Infinity` na duração.
 */
export function duracaoParaDetetarOFim(
  conhecida: number | null | undefined,
  doMotor: number | null | undefined,
): number {
  if (typeof conhecida === 'number' && Number.isFinite(conhecida) && conhecida > 0) {
    return conhecida;
  }
  if (typeof doMotor === 'number' && Number.isFinite(doMotor) && doMotor > 0) {
    return doMotor;
  }
  return 0;
}

/**
 * Um fim que não é fim: a música estava a tocar ENQUANTO DESCARREGAVA (o stream,
 * `transmitirAudio`) e o motor diz que acabou (20/12, 9.0.1).
 *
 * Foi por aqui que, em setembro, uma música saltava sozinha para a seguinte a
 * meio, sem ninguém lhe tocar: o `playToEnd` avançava a fila sem perguntar de
 * onde vinha o som. Com o download por acabar, o motor só pode ter chegado ao
 * fim do que já tinha, e não ao da música -- a não ser que esteja mesmo no fim
 * (o fim do ficheiro chega logo com o início, e um salto para lá toca-o). Com o
 * download inteiro, o motor tinha tudo: um fim muito antes da duração conhecida
 * também não se aceita. Nos dois casos quem chama passa a faixa para o ficheiro,
 * no mesmo ponto, e é ESSE que diz quando acaba: depois da troca já não se está
 * no stream, e um fim a sério (uma duração de catálogo errada) avança na mesma.
 *
 * Sem duração conhecida e com o download por acabar, desconfia-se sempre: o
 * pior que acontece é esperar pelo ficheiro para tocar o último segundo.
 */
export const FIM_CEDO_DE_MAIS_S = 10;

export function fimFalsoNoStream(e: {
  /** A faixa toca do stream (`transmissaoRef`), e ainda não passou para o ficheiro. */
  aTransmitir: boolean;
  /** O download do stream já acabou. */
  inteiro: boolean;
  posicaoSegundos: number;
  /** 0 quando desconhecida. */
  duracaoSegundos: number;
}): boolean {
  if (!e.aTransmitir) return false;
  const sabe = Number.isFinite(e.duracaoSegundos) && e.duracaoSegundos > 0;
  const posicao = Number.isFinite(e.posicaoSegundos) ? e.posicaoSegundos : 0;
  if (!e.inteiro) return !sabe || posicao < e.duracaoSegundos - PERTO_DO_FIM_S - 1;
  return sabe && posicao < e.duracaoSegundos - FIM_CEDO_DE_MAIS_S;
}

/**
 * O motor parou sozinho por falta de dados, a meio de um stream (20/12, 9.0.1).
 *
 * Com a velocidade mudada (e na entrada do AutoMix) a espera do buffer está
 * desligada (`semEsperar`, no módulo de áudio): sem bytes à frente, o AVPlayer
 * não fica "à espera", PÁRA -- e para o JS isso era igual a uma pausa no ecrã
 * bloqueado (`pausaDeFora`), que punha a app em pausa. Era a música que parava
 * sozinha. Distingue-se pelo que está carregado à frente: numa pausa de quem
 * ouve há som à frente; aqui o carregado acaba onde a posição está.
 *
 * Só num stream com o download por acabar: com o ficheiro inteiro não há falta
 * de dados possível. `carregadoAteSegundos` é o `bufferedPosition` do
 * expo-video (-1, ou outra coisa sem sentido, quando não se sabe: aí não se
 * adivinha, e a pausa de fora decide como sempre).
 */
export const SEM_DADOS_A_FRENTE_S = 1.5;

export function paradoSemDados(e: {
  aTransmitir: boolean;
  inteiro: boolean;
  posicaoSegundos: number;
  carregadoAteSegundos: number;
  duracaoSegundos: number;
}): boolean {
  if (!e.aTransmitir || e.inteiro) return false;
  if (!Number.isFinite(e.carregadoAteSegundos) || e.carregadoAteSegundos < 0) return false;
  if (!Number.isFinite(e.posicaoSegundos)) return false;
  if (e.duracaoSegundos > 0 && e.posicaoSegundos >= e.duracaoSegundos - PERTO_DO_FIM_S) return false;
  return e.carregadoAteSegundos - e.posicaoSegundos < SEM_DADOS_A_FRENTE_S;
}
