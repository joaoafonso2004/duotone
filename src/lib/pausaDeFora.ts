/**
 * Pausar e retomar FORA da app no iPhone (18/10): o ecrã bloqueado, o Centro
 * de Controlo, os AirPods, o carro.
 *
 * Esses comandos são do expo-video: ele pausa (ou toca) o AVPlayer e o JS só
 * recebe o `playingChange`. A store trata as confirmações do motor como FASE e
 * nunca como intenção (de propósito: uma confirmação atrasada ressuscitava a
 * reprodução), por isso a app continuava a "querer tocar". O watchdog via a
 * posição parada ~10 s, julgava o stream preso, trocava para o ficheiro (o
 * recuo do Opus para o AAC) e voltava a tocar: "a música voltou sozinha depois
 * de eu a pausar" (João, 5.1.8, ecrã bloqueado).
 *
 * O AVPlayer diz porque parou: `timeControlStatus` 0 é PAUSADO (alguém
 * mandou), 1 é À ESPERA de dados (um stream preso), 2 é a tocar. Vem no texto
 * do `estadoDaVelocidadeNativa` ("rate=… status=0 …"). Num binário sem ele não
 * se decide nada, e fica como antes.
 *
 * Sem imports: `scripts/test-pausa-de-fora.ts`.
 */

/** Quanto se espera antes de decidir: as chamadas e os auscultadores avisam antes, e as pausas de passagem do próprio motor acabam antes. */
export const PAUSA_DE_FORA_MS = 700;
/** Para quem decide uma interrupção logo a seguir (ver `pausouDeForaHaPouco`). */
const JANELA_DA_PAUSA_DE_FORA_MS = PAUSA_DE_FORA_MS + 600;
/** A música tinha mesmo de estar a andar: o último avanço da posição há menos disto. */
export const ANDAVA_HA_MENOS_DE_MS = 3500;

/** Até onde, a partir do início, uma paragem é do arranque e não de uma pessoa. */
export const MARGEM_DO_ARRANQUE_S = 1;
/**
 * O mesmo para uma coluna AirPlay, na música que entra depois de outra acabar (22/12): o som
 * chega lá uns 2 s mais tarde, e o AVPlayer que encrava ao trocar de item pode parar já com a
 * posição a andar. Só vale para a primeira paragem: a segunda é de quem ouve.
 */
export const MARGEM_DO_ARRANQUE_NO_AIRPLAY_S = 3;

/** O `timeControlStatus` do AVPlayer, lido do estado nativo, ou `null` sem ele. */
export function estadoDoMotor(estadoNativo: string): 0 | 1 | 2 | null {
  const m = /\bstatus=(\d)\b/.exec(estadoNativo);
  if (!m) return null;
  const n = Number(m[1]);
  return n === 0 || n === 1 || n === 2 ? n : null;
}

/**
 * Foi a pessoa que pausou fora da app? Só com tudo isto ao mesmo tempo:
 * a app queria tocar, o motor que parou é o ativo e é desta faixa, está
 * PAUSADO (0, não à espera), a música ia a andar até há pouco (não é um
 * arranque nem uma troca de fonte depois de encravar), e longe do fim.
 *
 * O arranque mede-se a partir de onde a música começou (`inicioS`, 8/12): o 0,
 * o início marcado à mão, o fim da intro sem música ou a posição da Jam. Medido a
 * partir do 0, o AVPlayer que encrava logo depois de trocar de item (status 0, o
 * mesmo de uma pausa) numa música que começa nos 12 s parecia uma pausa do ecrã
 * bloqueado, e a app parava ao passar à seguinte (o relato de 8/12, na 8.0.0).
 */
export function pausaDeFora(e: {
  queriaTocar: boolean;
  motorAtivoEDestaFaixa: boolean;
  aTocar: boolean;
  estadoNativo: string;
  posicaoS: number;
  /** Onde a música começou, em segundos (0 sem corte nem posição pedida). */
  inicioS?: number;
  /** `MARGEM_DO_ARRANQUE_S`, ou a do AirPlay. */
  margemS?: number;
  duracaoS: number | null;
  msDesdeOUltimoAvanco: number;
  entregaAMeio: boolean;
  /**
   * O motor parou por falta de bytes num stream (`paradoSemDados`, 20/12): não
   * foi ninguém de fora. Sem isto, a música que tocava enquanto descarregava,
   * com a velocidade mudada, ficava em pausa sozinha.
   */
  semDadosAFrente?: boolean;
}): boolean {
  if (!e.queriaTocar || !e.motorAtivoEDestaFaixa || e.aTocar || e.entregaAMeio) return false;
  if (e.semDadosAFrente) return false;
  if (estadoDoMotor(e.estadoNativo) !== 0) return false;
  if (e.posicaoS <= (e.inicioS ?? 0) + (e.margemS ?? MARGEM_DO_ARRANQUE_S)) return false;
  if (e.duracaoS && e.posicaoS > e.duracaoS - 2) return false;
  return e.msDesdeOUltimoAvanco < ANDAVA_HA_MENOS_DE_MS;
}

/** Quantas vezes se toca outra vez quando o motor pára sozinho logo ao arrancar. */
export const TENTATIVAS_NO_ARRANQUE = 3;
/** Quantas vezes se volta a olhar para um motor que ainda está a carregar. */
export const ESPERAS_NO_ARRANQUE = 10;

/**
 * O motor parou logo ao arrancar (ou ao trocar de fonte a meio): e agora?
 *
 * Até 22/12 tocava-se outra vez UMA vez, sem ver se tinha pegado. A meio de uma
 * música já ninguém apanhava uma segunda paragem: a pausa de fora poupa o arranque,
 * o empurrão do arranque travado só olha abaixo de 1 s, e o watchdog não faz nada
 * depois de o ficheiro ter sido tentado. A app dizia que tocava, em silêncio.
 */
export function paragemNoArranque(e: {
  aTocar: boolean;
  /** `player.status === 'readyToPlay'`: a carregar ainda pode arrancar sozinho. */
  pronto: boolean;
  posicaoS: number;
  inicioS: number;
  margemS?: number;
  tentativas: number;
  esperas: number;
}): 'nada' | 'tocar' | 'esperar' | 'desistir' {
  if (e.aTocar || e.posicaoS > e.inicioS + (e.margemS ?? MARGEM_DO_ARRANQUE_S)) return 'nada';
  // A carregar há muito é falta de rede, e não uma paragem: nunca acaba em pausa.
  if (!e.pronto) return e.esperas < ESPERAS_NO_ARRANQUE ? 'esperar' : 'nada';
  return e.tentativas < TENTATIVAS_NO_ARRANQUE ? 'tocar' : 'desistir';
}

/** Foi a pessoa que carregou em play fora da app (com a app em pausa)? */
export function playDeFora(e: {
  queriaTocar: boolean;
  motorAtivoEDestaFaixa: boolean;
  aTocar: boolean;
  estadoNativo: string;
}): boolean {
  if (e.queriaTocar || !e.motorAtivoEDestaFaixa || !e.aTocar) return false;
  return estadoDoMotor(e.estadoNativo) === 2;
}

let pausaDeForaEm = 0;
/** A pausa de fora acabou de mudar a intenção. */
export function marcarPausaDeFora(agora: number = Date.now()): void {
  pausaDeForaEm = agora;
}
/**
 * Uma interrupção (uma chamada) que chega logo a seguir a uma pausa de fora
 * conta como "estava a tocar": se a pausa foi dela e não da pessoa, a música
 * volta quando a chamada acabar.
 */
export function pausouDeForaHaPouco(agora: number = Date.now()): boolean {
  return agora - pausaDeForaEm < JANELA_DA_PAUSA_DE_FORA_MS;
}
