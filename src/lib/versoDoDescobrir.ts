import { activeLyricIndex, type LyricLine } from './lyricsParser';
import { INSTRUMENTAL_MS, LINHA_FICA_MS, linhaVazia } from './letraSobACapa';

/**
 * O verso da carta do Discover (9/12, o João de um vídeo: "não gosto de como as
 * lyrics aparecem, está stuttery, e tem uma sombra horrível que forma uma caixa").
 * Era um bloco que se trocava inteiro a cada linha (sumia num fotograma e o novo
 * subia a 40 %), com um degradê de cor sólida por cima que não batia com o fundo
 * desfocado do cartão. Agora as linhas da pré-escuta desenham-se todas de uma vez,
 * numa coluna que desliza para a que soa, e cada linha acende ou apaga sozinha.
 * Nada por cima: a que não cabe inteira fica apagada, e nada se vê cortado.
 * Aqui só as contas; o desenho é o `Verso` do `DescobrirScreen.tsx`.
 */

/** Uma linha do verso: o índice na letra, quando começa (ms da música) e o texto. */
export type LinhaDoVerso = { i: number; t: number; texto: string };

/** Quantas linhas se desenham a partir da do refrão (15 s raramente passam de 10). */
export const LINHAS_DO_VERSO = 18;

/** A luz das seguintes à que soa, por distância; da quarta em diante, nenhuma. */
export const LUZ_DAS_QUE_VEM = [0.34, 0.2, 0.1] as const;

/**
 * As linhas de uma pré-escuta, a partir da que soa no ponto do refrão e sem as
 * vazias. Ficam as mesmas enquanto ela dura. A linha do ponto não conta se for o
 * fim de um verso antes de um instrumental (a mesma regra da letra sob a capa).
 */
export function linhasDoVerso(linhas: readonly LyricLine[] | null, inicioS: number | null): LinhaDoVerso[] {
  if (!linhas?.length || inicioS == null) return [];
  const inicioMs = inicioS * 1000;
  let desde = activeLyricIndex(linhas as LyricLine[], inicioMs);
  if (desde >= 0) {
    const seguinte = linhas[desde + 1];
    const pausa = seguinte ? seguinte.timeMs - linhas[desde].timeMs : Infinity;
    if (pausa > INSTRUMENTAL_MS && inicioMs - linhas[desde].timeMs > LINHA_FICA_MS) desde++;
  }
  const verso: LinhaDoVerso[] = [];
  for (let i = Math.max(0, desde); i < linhas.length && verso.length < LINHAS_DO_VERSO; i++) {
    if (!linhaVazia(linhas[i].text)) verso.push({ i, t: linhas[i].timeMs, texto: linhas[i].text });
  }
  return verso;
}

/**
 * A linha do verso que soa (a última que já começou, que fica acesa nas pausas), ou
 * -1 antes da primeira; e quanto falta para a seguinte, para um prazo só até lá.
 */
export function linhaQueSoa(verso: readonly LinhaDoVerso[], posicaoMs: number): { ativa: number; proximaEmMs: number | null } {
  let ativa = -1;
  for (let k = 0; k < verso.length; k++) {
    if (verso[k].t > posicaoMs) return { ativa, proximaEmMs: verso[k].t - posicaoMs };
    ativa = k;
  }
  return { ativa, proximaEmMs: null };
}

/**
 * A luz de uma linha: a que soa inteira, as seguintes cada vez mais apagadas, e a
 * zero as que já soaram (sobem e saem) e as que não cabem inteiras por baixo.
 */
export function luzDoVerso(k: number, ativa: number, cabe: boolean): number {
  if (ativa < 0 || k < ativa) return 0;
  if (k === ativa) return 1;
  return cabe ? (LUZ_DAS_QUE_VEM[k - ativa - 1] ?? 0) : 0;
}
