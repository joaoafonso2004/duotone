import type { RGB } from './corDaCapa';

/** Uma capa que é só branco (ou quase): lisa nas 16 células, e clara em todas. */
export function capaVazia(celulas: readonly RGB[] | null | undefined): boolean {
  if (!celulas?.length) return false;
  return (['r', 'g', 'b'] as const).every((k) => {
    const v = celulas.map((c) => c[k]);
    return Math.min(...v) >= 225 && Math.max(...v) - Math.min(...v) <= 14;
  });
}
