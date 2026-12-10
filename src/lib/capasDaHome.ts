/**
 * As cores das capas da Home com vida (10/12): o quadrado do rádio R2 e a risca da
 * mistura M2 (`components/CapasDaHome.tsx`). Escolhidas pelo nome, a mesma cor para o
 * mesmo nome em todas as aberturas, e claras o bastante para o texto escuro por cima.
 */
export const PALETA_DAS_CAPAS = ['#E2B93B', '#7FC8A9', '#E58FB1', '#8FA8F0', '#F29A61', '#B79CED'] as const;

export function corDoNome(nome: string): string {
  let h = 2166136261;
  for (let i = 0; i < nome.length; i++) { h ^= nome.charCodeAt(i); h = Math.imul(h, 16777619); }
  return PALETA_DAS_CAPAS[(h >>> 0) % PALETA_DAS_CAPAS.length];
}
