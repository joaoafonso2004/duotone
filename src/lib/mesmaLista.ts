/**
 * A lista de antes, se a nova tiver as MESMAS músicas pela mesma ordem (28/12, auditoria).
 * As prateleiras da Home refazem-se todas a cada uma que chega, e saíam sempre listas novas:
 * quem as desenha não tinha como saber que só uma mudou, e redesenhavam-se todas.
 * Compara os objetos e não as chaves: uma música com a capa corrigida é outra.
 */
export function manterSeIgual<T>(antes: readonly T[] | undefined, agora: T[]): T[] {
  if (!antes || antes.length !== agora.length) return agora;
  for (let i = 0; i < agora.length; i++) if (antes[i] !== agora[i]) return agora;
  return antes as T[];
}
