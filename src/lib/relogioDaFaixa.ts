/**
 * O tempo de uma faixa como se escreve ao lado da barra: "4:32", e a partir de uma
 * hora "2:16:03" (13/12: um episódio de podcast aparecia como "136:03").
 * Puro: `scripts/test-podcasts.ts`.
 */
export function relogioDaFaixa(segundos: number): string {
  const total = Number.isFinite(segundos) ? Math.max(0, Math.floor(segundos)) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
