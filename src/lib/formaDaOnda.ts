/**
 * A barra de progresso com a forma do som (7/12, item 11 do PLANO-MELHORIAS-2026-11-25):
 * no lugar da linha, a onda da música em barrinhas, a parte tocada acesa e o refrão
 * na cor do tema. Opção do Customise ("Progress bar" › Waveform), desligada de origem.
 *
 * A onda lê-se uma vez por música, do ficheiro que já está no iPhone (o Swift dá o
 * RMS em dB de cada bocado, `formaDaOnda`), e guarda-se no aparelho
 * (`state/formaDaOnda.ts`, AsyncStorage; nunca no Supabase). Aqui só as contas: as
 * alturas, o formato guardado e que barras são do refrão.
 *
 * Puro, sem imports: `scripts/test-forma-da-onda.ts`.
 */

/** As barrinhas da maquete. */
export const BARRAS = 58;
/** Quantos dB abaixo do bocado mais alto ainda se distinguem; abaixo disso, a barra mínima. */
export const GAMA_DB = 30;
/** A barra mais baixa, em fração da altura: o silêncio ainda se vê. */
export const ALTURA_MINIMA = 0.14;
/** Quanto do refrão se pinta a partir do início dele (só se sabe onde começa). */
export const REFRAO_S = 20;

/**
 * As alturas de 0 a 1 a partir dos dB de cada bocado: o mais alto é 1, e cada um
 * desce na proporção de quantos dB está abaixo dele (a gama de `GAMA_DB`).
 * `null` se não há som nenhum, ou se não são `BARRAS` bocados.
 */
export function alturasDaOnda(db: readonly number[]): number[] | null {
  if (db.length !== BARRAS || !db.every((x) => Number.isFinite(x))) return null;
  const pico = Math.max(...db);
  if (!(pico > -90)) return null;
  return db.map((d) => {
    const h = Math.min(1, Math.max(0, (d - (pico - GAMA_DB)) / GAMA_DB));
    return arredondar(ALTURA_MINIMA + (1 - ALTURA_MINIMA) * h);
  });
}

const NIVEIS = 36;
const arredondar = (h: number) => Math.round(h * (NIVEIS - 1)) / (NIVEIS - 1);

/** Uma letra por barra (0-9, a-z): 58 bytes por música no aparelho. */
export function compactarOnda(alturas: readonly number[]): string {
  return alturas.map((h) => Math.round(Math.min(1, Math.max(0, h)) * (NIVEIS - 1)).toString(36)).join('');
}

export function descompactarOnda(s: unknown): number[] | null {
  if (typeof s !== 'string' || s.length !== BARRAS || !/^[0-9a-z]+$/.test(s)) return null;
  return [...s].map((c) => parseInt(c, 36) / (NIVEIS - 1));
}

/**
 * As barras do refrão: as que caem nos `REFRAO_S` segundos a partir do início dele.
 * Sem refrão (a opção "Chorus on the progress bar" desligada, ou não se sabe), nenhuma.
 */
export function barrasDoRefrao(refraoS: number | null | undefined, duracaoS: number, barras = BARRAS): boolean[] {
  const fora = Array.from({ length: barras }, () => false);
  if (refraoS == null || !(duracaoS > 0) || !(refraoS >= 0) || refraoS >= duracaoS) return fora;
  const porBarra = duracaoS / barras;
  const fim = Math.min(duracaoS, refraoS + REFRAO_S);
  return fora.map((_, k) => k * porBarra < fim && (k + 1) * porBarra > refraoS);
}

/**
 * Uma onda de exemplo para a prévia do Customise (a da maquete: a intro baixa, os
 * versos a meio, dois refrões altos e o fim a descer), sempre a mesma.
 */
export const ONDA_DE_EXEMPLO: readonly number[] = Array.from({ length: BARRAS }, (_, i) => {
  const t = i / (BARRAS - 1);
  const envelope = t < 0.06 ? 0.22 + t * 4 : t < 0.3 ? 0.5 : t < 0.45 ? 0.88 : t < 0.62 ? 0.55 : t < 0.8 ? 0.96 : 0.9 - (t - 0.8) * 3.2;
  const ruido = 0.72 + 0.28 * ((Math.abs(Math.sin(i * 12.9898) * 43758.5453)) % 1);
  return arredondar(Math.min(1, Math.max(ALTURA_MINIMA, envelope * ruido)));
});
