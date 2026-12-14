/**
 * O prazo do token contado pelo relógio deste aparelho (14/12, um print do João:
 * "aparece isto às vezes, jwt expired", no Social do PC).
 *
 * O token da sessão dura uma hora, e a resposta que o traz diz quando acaba
 * (`expires_at`) pela hora do SERVIDOR. O supabase-js compara isso com a hora do
 * aparelho e renova 90 s antes. O relógio do PC do João estava 4 minutos
 * atrasado: quando faltavam 90 s cá, lá o token já tinha acabado há dois minutos
 * e meio. Todas as horas havia esse bocado em que todos os pedidos eram
 * recusados, e o Realtime ficava com o mesmo token morto.
 *
 * A duração (`expires_in`) não depende de relógio nenhum. O prazo passa a ser a
 * hora daqui a que o pedido SAIU mais a duração: nunca acaba depois do
 * verdadeiro, e um relógio adiantado também deixa de renovar antes do tempo.
 *
 * Sem imports: `scripts/test-prazo-da-sessao.ts`.
 */

/** As respostas de autenticação que trazem uma sessão (entrar, renovar, criar conta, o código do email). */
export const TRAZ_SESSAO = /\/auth\/v1\/(token|signup|verify)(\?|$)/;

/** O corpo da resposta com o `expires_at` na hora daqui. O que não é uma sessão fica como veio. */
export function comPrazoDaqui(corpo: string, pedidoEm: number): string {
  let dados: any;
  try { dados = JSON.parse(corpo); } catch { return corpo; }
  if (!dados?.access_token || !dados.refresh_token || !(Number(dados.expires_in) > 0)) return corpo;
  return JSON.stringify({ ...dados, expires_at: Math.floor(pedidoEm / 1000) + Number(dados.expires_in) });
}
