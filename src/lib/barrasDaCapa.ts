import type { RGB } from './corDaCapa';

/** Em quantas faixas de cima a baixo se lê a imagem para achar as barras. */
export const FAIXAS_DA_LEITURA = 36;
/** Preto de barra: o de uma fotografia escura quase nunca é tão liso nem tão fundo. */
const PRETO = 14;
/** Mais do que isto não são barras (um vídeo a 2,35:1 tem 12 % de cada lado). */
const MAXIMO = 0.17;

/**
 * Quanto cortar em cima e em baixo de uma capa com faixas pretas (22/12, o Discover: "sem as
 * barras pretas"), em parte da altura dela. As faixas são iguais dos dois lados; se só um está
 * preto, é a imagem que é escura, e não se corta nada.
 */
export function corteDasBarras(faixas: readonly RGB[] | null | undefined): number {
  if (!faixas || faixas.length < FAIXAS_DA_LEITURA) return 0;
  const preta = (c: RGB) => Math.max(c.r, c.g, c.b) <= PRETO;
  let cima = 0, baixo = 0;
  while (cima < faixas.length && preta(faixas[cima]!)) cima++;
  while (baixo < faixas.length - cima && preta(faixas[faixas.length - 1 - baixo]!)) baixo++;
  if (!cima || !baixo || Math.abs(cima - baixo) > 1) return 0;
  // A faixa a seguir pode ainda ter um resto da barra.
  const corte = (Math.max(cima, baixo) + 0.7) / faixas.length;
  return corte <= MAXIMO ? corte : 0;
}
