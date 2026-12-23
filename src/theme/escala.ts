/**
 * Até onde o texto acompanha o "Tamanho do texto" do iOS.
 *
 * Sem limite nenhum, o texto crescia até ao tamanho máximo de acessibilidade
 * (mais de 3x) dentro de caixas de altura FIXA -- a barra dos separadores e
 * os cartões de 120 pt da Pesquisa
 * -- e saía delas ou era cortado. Os limites deixam-no crescer até onde a caixa
 * aguenta. O resto do texto crescia à vontade até 23/12, e cortava-se na mesma.
 * Por confirmar num iPhone com o texto no máximo (25/9).
 */
export const ESCALA_MAXIMA = {
  /** Caixas de altura fixa: a barra dos separadores. */
  fixa: 1.2,
  /** Linhas de lista e cartões: podem crescer um pouco mais. */
  lista: 1.4,
  /** Todo o outro texto do iPhone, por omissão (23/12, `i18n/porOmissao.ts`). */
  texto: 1.4,
} as const;
