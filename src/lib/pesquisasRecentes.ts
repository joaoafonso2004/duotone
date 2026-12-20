/**
 * As pesquisas recentes sem os pedaços (20/12, auditoria de design).
 *
 * Até 20/12 o iPhone guardava cada pausa ao escrever ("sacrifi", "sacrificio",
 * "sacrificio n", "sacrificio ni"), e cada uma era um upsert na
 * `search_history`. Agora só se guarda ao confirmar (Enter ou um resultado
 * tocado), e esta função esconde os restos: uma pesquisa que é o princípio de
 * outra mais recente não aparece. A lista chega da mais recente para a mais
 * antiga, e as repetidas (sem olhar a maiúsculas) também saem.
 */
export function semPedacos(lista: readonly string[]): string[] {
  const vistas: string[] = [];
  const saida: string[] = [];
  for (const q of lista) {
    const chave = q.trim().toLowerCase();
    if (!chave || vistas.some((v) => v.startsWith(chave))) continue;
    vistas.push(chave);
    saida.push(q.trim());
  }
  return saida;
}
