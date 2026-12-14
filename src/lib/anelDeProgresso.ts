/**
 * As rotações das duas metades para uma fração de 0 a 1, ou `null` na que não se vê. As
 * bordas de cima e da direita, sem rodar, vão dos −45° aos 135°: a 45° enchem a metade
 * direita, e a meia volta que se vê acaba sempre na fração.
 */
export function rotacoesDoAnel(fracao: number): { direita: number | null; esquerda: number | null } {
  const f = Number.isFinite(fracao) ? Math.min(1, Math.max(0, fracao)) : 0;
  if (f <= 0) return { direita: null, esquerda: null };
  const ate = Math.round(f * 360) - 135;
  return f <= 0.5 ? { direita: ate, esquerda: null } : { direita: 45, esquerda: ate };
}
