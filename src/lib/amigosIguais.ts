/**
 * Os amigos que não mudaram continuam a ser os mesmos objetos (24/12, o relato de bateria da 9.2.2: a
 * conversa e a navegação redesenhavam-se a cada presença que chegava). A lista refaz-se a cada 30 s e a
 * cada notícia de um amigo; quem não mudou devolve o objeto de antes, e sem nenhuma mudança devolve-se
 * a própria lista: quem a ouve não se redesenha.
 *
 * A última vez de quem está online não conta: muda a cada notícia e só se mostra a quem está offline.
 *
 * Sem imports de runtime: testado em Node (scripts/test-conversa-sem-redesenhos.ts).
 */
type Amigo = { friendId: string; online?: boolean; lastSeenAt?: string | null };

const igual = (a: unknown, b: unknown): boolean =>
  Object.is(a, b) || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));

function mesmoAmigo(a: Amigo, b: Amigo): boolean {
  const ra = a as Record<string, unknown>, rb = b as Record<string, unknown>;
  for (const k of new Set([...Object.keys(ra), ...Object.keys(rb)])) {
    if (k === 'lastSeenAt' && a.online && b.online) continue;
    if (!igual(ra[k], rb[k])) return false;
  }
  return true;
}

export function manterIguais<T extends Amigo>(antes: readonly T[], novos: T[]): T[] {
  const porId = new Map(antes.map((a) => [a.friendId, a]));
  let iguais = antes.length === novos.length;
  const fora = novos.map((n, i) => {
    const a = porId.get(n.friendId);
    const fica = a && mesmoAmigo(a, n) ? a : n;
    if (fica !== antes[i]) iguais = false;
    return fica;
  });
  return iguais ? (antes as T[]) : fora;
}
