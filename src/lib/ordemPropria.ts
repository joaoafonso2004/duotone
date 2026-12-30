/**
 * A ordem "Custom" das Liked Songs (30/12, o João: arrumá-las como quiser).
 *
 * A ordem é uma lista de chaves `fonte:id`, de cima para baixo, uma por conta
 * (`state/ordemDasGostadas.ts`). A lista das gostadas continua a chegar das mais
 * recentes para as mais antigas, e é aqui que se arruma. Puro, sem imports:
 * `scripts/test-ordem-propria.ts`.
 */
type ComChave = { source: string; sourceId: string };

export const chaveDaOrdem = (t: ComChave): string => `${t.source}:${t.sourceId}`;

/**
 * As músicas pela ordem da pessoa. As que não estão nela são novas: vão para o
 * topo, as mais recentes primeiro (como chegaram). Uma chave de uma música que já
 * saiu não conta, e por isso o "Undo" de a tirar devolve-a ao lugar.
 */
export function porOrdemPropria<T extends ComChave>(faixas: readonly T[], chaves: readonly string[] | null): T[] {
  if (!chaves?.length) return [...faixas];
  const lugar = new Map<string, number>();
  chaves.forEach((c, i) => { if (!lugar.has(c)) lugar.set(c, i); });
  const novas: T[] = [];
  const arrumadas: { t: T; i: number }[] = [];
  for (const t of faixas) {
    const i = lugar.get(chaveDaOrdem(t));
    if (i === undefined) novas.push(t);
    else arrumadas.push({ t, i });
  }
  return [...novas, ...arrumadas.sort((a, b) => a.i - b.i).map(({ t }) => t)];
}

/** As chaves com uma música no topo. As outras ficam como estavam. */
export function chavesComNoTopo<T extends ComChave>(porOrdem: readonly T[], faixa: ComChave): string[] {
  const chave = chaveDaOrdem(faixa);
  return [chave, ...porOrdem.map(chaveDaOrdem).filter((c) => c !== chave)];
}
