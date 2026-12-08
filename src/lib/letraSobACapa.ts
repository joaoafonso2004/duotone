import { activeLyricIndex, type LyricLine } from './lyricsParser';

/**
 * A linha da letra por baixo da capa do leitor do iPhone (8/12, o João: "gostei da
 * cena de aparecer a lyric debaixo da capa"; a L1 "No chão" de
 * `docs/amigos-e-letra-maquete.html`). Aqui só as contas: que linha se mostra e
 * quando se apaga. O desenho é o `components/LetraSobACapa.tsx`.
 *
 * - Só com letra sincronizada (a mesma das Lyrics), e entra com a primeira linha
 *   cantada.
 * - Apaga-se nos instrumentais de mais de 8 s: quando a seguinte vem a mais disso,
 *   a linha fica 6 s (o tempo de a cantar) e some; volta com a voz. Uma linha
 *   vazia (ou só com ♪) também é instrumental.
 */

/** As escolhas do Customise: desligada, uma linha (a de origem) ou duas. */
export type LetraSobACapa = 'nao' | 'uma' | 'duas';

/** Mais do que isto até à linha seguinte é um instrumental. */
export const INSTRUMENTAL_MS = 8000;
/** Num instrumental, quanto a linha fica antes de se apagar. */
export const LINHA_FICA_MS = 6000;

/** Uma linha sem nada para ler: vazia, ou só com as notas que algumas letras põem. */
export function linhaVazia(texto: string | undefined): boolean {
  return !texto || !texto.replace(/[♪♫♬♩\s.…-]/g, '');
}

export type EstadoDaLetraSobACapa = {
  /** A linha que se canta, ou -1 com a linha apagada. */
  indice: number;
  /** Com duas linhas: a seguinte (a 40 %), ou -1. */
  seguinte: number;
};

export const SEM_LINHA: EstadoDaLetraSobACapa = { indice: -1, seguinte: -1 };

export function estadoDaLetraSobACapa(lines: readonly LyricLine[], positionMs: number, modo: LetraSobACapa): EstadoDaLetraSobACapa {
  if (modo === 'nao' || !lines.length) return SEM_LINHA;
  const i = activeLyricIndex(lines as LyricLine[], positionMs);
  if (i < 0 || linhaVazia(lines[i].text)) return SEM_LINHA;
  const proxima = lines[i + 1];
  const ate = proxima ? proxima.timeMs - lines[i].timeMs : Infinity;
  if (ate > INSTRUMENTAL_MS && positionMs - lines[i].timeMs > LINHA_FICA_MS) return SEM_LINHA;
  // A seguinte só se vier logo (sem instrumental pelo meio) e tiver texto.
  const seguinte = modo === 'duas' && proxima && ate <= INSTRUMENTAL_MS && !linhaVazia(proxima.text) ? i + 1 : -1;
  return { indice: i, seguinte };
}

/**
 * Uma chave curta do estado, para o seletor da store só redesenhar quando a linha
 * muda (a posição chega várias vezes por segundo).
 */
export function chaveDoEstado(e: EstadoDaLetraSobACapa): string {
  return `${e.indice}:${e.seguinte}`;
}

/** A altura de cada linha (17 pt a negrito: abaixo do título do leitor, que tem 22). */
export const ALTURA_DA_LINHA_SOB_A_CAPA = 23;

/** Quantas linhas o lugar guarda (o lugar está sempre lá, com ou sem letra). */
export function linhasGuardadas(modo: LetraSobACapa): 0 | 1 | 2 {
  return modo === 'nao' ? 0 : modo === 'uma' ? 1 : 2;
}
