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
  return agruparPesquisas(lista).map((g) => g.mostrada);
}

/**
 * As mesmas, com o que cada uma esconde (22/12): desde aí também as parecidas se juntam
 * ("hello kity" e "hello lity" numa só, a mais recente). Tirar uma tira as escondidas, senão a
 * parecida aparecia no lugar dela da vez seguinte.
 */
export function agruparPesquisas(lista: readonly string[]): { mostrada: string; escondidas: string[] }[] {
  const grupos: { chave: string; mostrada: string; escondidas: string[] }[] = [];
  for (const q of lista) {
    const texto = q.trim(), chave = texto.toLowerCase();
    if (!chave) continue;
    const dela = grupos.find((g) => g.chave.startsWith(chave) || eParecida(chave, g.chave));
    if (!dela) grupos.push({ chave, mostrada: texto, escondidas: [] });
    else if (q !== dela.mostrada) dela.escondidas.push(q);
  }
  return grupos.map(({ mostrada, escondidas }) => ({ mostrada, escondidas }));
}

/**
 * A mesma pesquisa com um erro a escrever: uma letra em cada seis pode mudar, com a primeira
 * igual e os mesmos números ("top 10" e "top 20" não são a mesma). Compara-se também com o
 * princípio da mais recente, porque a mais antiga pode ter ficado a meio.
 */
export function eParecida(antiga: string, recente: string): boolean {
  const deixa = Math.floor(antiga.length / 6);
  if (!deixa || antiga[0] !== recente[0]) return false;
  const numeros = (s: string) => (s.match(/\d+/g) ?? []).join(' ');
  return [recente, recente.slice(0, antiga.length)]
    .some((r) => numeros(antiga) === numeros(r) && Math.abs(antiga.length - r.length) <= deixa && trocas(antiga, r) <= deixa);
}

/** Quantas letras é preciso pôr, tirar ou trocar para uma dar a outra. */
function trocas(a: string, b: string): number {
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i];
    for (let j = 1; j <= b.length; j++) nova[j] = Math.min(linha[j]! + 1, nova[j - 1]! + 1, linha[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    linha = nova;
  }
  return linha[b.length]!;
}
