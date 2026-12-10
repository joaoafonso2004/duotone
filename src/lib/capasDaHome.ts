/**
 * As cores das capas da Home com vida (10/12): o quadrado do rádio R2 e a risca da
 * mistura M2 (`components/CapasDaHome.tsx`). Escolhidas pelo nome, a mesma cor para o
 * mesmo nome em todas as aberturas, e claras o bastante para o texto escuro por cima.
 */
export const PALETA_DAS_CAPAS = ['#E2B93B', '#7FC8A9', '#E58FB1', '#8FA8F0', '#F29A61', '#B79CED'] as const;

/**
 * A do PC (10/12, a Home com vida no Palco): a mesma sem o lilás, porque o PC não tem
 * roxos (`test-identidade-do-pc.ts`, a identidade de metal sobre quase-preto).
 */
export const PALETA_DO_PC: readonly string[] = PALETA_DAS_CAPAS.filter((c) => c !== '#B79CED');

function daPaleta(nome: string, paleta: readonly string[]): string {
  let h = 2166136261;
  for (let i = 0; i < nome.length; i++) { h ^= nome.charCodeAt(i); h = Math.imul(h, 16777619); }
  return paleta[(h >>> 0) % paleta.length]!;
}

export function corDoNome(nome: string): string {
  return daPaleta(nome, PALETA_DAS_CAPAS);
}

/** A cor de um nome no PC: a mesma conta, na paleta sem roxos. */
export function corDoNomeNoPc(nome: string): string {
  return daPaleta(nome, PALETA_DO_PC);
}
