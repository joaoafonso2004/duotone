/**
 * O botão das outras prateleiras da Home do PC (30/10, passo 6 de
 * `docs/PLANO-ELEVAR-PC.md`). Puro, para o teste a correr em Node. Os cartões de
 * entrada (o Continue e a Daily mix) saíram a 8/12: o Palco mostra o que toca em
 * grande, e a Daily mix é o primeiro cartão do "Made for you today".
 */

/**
 * As prateleiras que a Home guarda atrás de um botão (as menos usadas), e o
 * texto do botão: os quatro primeiros nomes que têm conteúdo e um "+N". Sem
 * nenhuma com conteúdo, não há botão (devolve null).
 */
export function resumoDasOutras(prateleiras: readonly { nome: string; quantas: number }[]): { nomes: string[]; texto: string } | null {
  const nomes = prateleiras.filter((p) => p.quantas > 0).map((p) => p.nome);
  if (!nomes.length) return null;
  const visiveis = nomes.slice(0, 4);
  const resto = nomes.length - visiveis.length;
  return { nomes, texto: `${visiveis.join(' · ')}${resto > 0 ? `  +${resto}` : ''}` };
}
