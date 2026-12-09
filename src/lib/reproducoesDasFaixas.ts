/**
 * Quantas vezes se ouviu cada música, pelo id do vídeo (9/12, feedback de
 * utilizadores: "seeing number of views per song when clicking on an Album or
 * Newest section, also when clicking about this song").
 *
 * O número vem de graça nas respostas que a app já lê, e aqui só se junta:
 * - num álbum, a coluna "29K plays" de cada linha (`lerPlaylistPeloYtMusic`);
 * - nas músicas de um artista, as que o Most played ordena (`albunsDoArtista`);
 * - no rádio e na pesquisa, os que já se liam para ordenar;
 * - na resposta que dá o som, o `viewCount` da faixa (`ytstream.ts`).
 *
 * Quem mostra: as linhas de um álbum e do Newest, e o About das duas
 * plataformas. Sem número, nada se mostra: não se pede nada só para isto.
 *
 * Em memória, com teto (as mais recentes ficam), e guardado no aparelho por
 * `state/reproducoesGuardadas.ts`, para o About de uma música já no telemóvel.
 * Sem imports: corre em Node puro.
 */

export const MAXIMO_DE_REPRODUCOES = 3000;

const conhecidas = new Map<string, number>();
let aoAnotar: (() => void) | null = null;
let versao = 0;
const ouvintes = new Set<() => void>();

const FORMA_DO_ID = /^[\w-]{11}$/;

function aceitar(n: unknown): number | null {
  const v = typeof n === 'string' && /^\d+$/.test(n) ? Number(n) : n;
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
}

function avisar(): void {
  versao++;
  for (const f of ouvintes) f();
}

/** Anota o número de uma música. Um número novo substitui o antigo (é mais recente). */
export function anotarReproducoes(videoId: string, n: number | string | null | undefined): void {
  const v = aceitar(n);
  if (v === null || !FORMA_DO_ID.test(videoId)) return;
  if (conhecidas.get(videoId) === v) return;
  conhecidas.delete(videoId);
  conhecidas.set(videoId, v);
  while (conhecidas.size > MAXIMO_DE_REPRODUCOES) conhecidas.delete(conhecidas.keys().next().value!);
  avisar();
  aoAnotar?.();
}

export function reproducoesDaFaixa(videoId: string | null | undefined): number | null {
  return videoId ? conhecidas.get(videoId) ?? null : null;
}

/** Para o `useSyncExternalStore` de quem mostra (o About chega antes do número). */
export function ouvirReproducoes(fn: () => void): () => void {
  ouvintes.add(fn);
  return () => { ouvintes.delete(fn); };
}
export function versaoDasReproducoes(): number {
  return versao;
}

/** Quem guarda no aparelho liga-se aqui (`state/reproducoesGuardadas.ts`). */
export function definirAoAnotar(fn: (() => void) | null): void {
  aoAnotar = fn;
}

/** O que se guarda: `[id, número]`, das mais antigas para as mais recentes. */
export function reproducoesParaGuardar(): [string, number][] {
  return [...conhecidas];
}

/**
 * O que estava guardado. Não passa por cima do que já se soube nesta sessão
 * (é mais recente), e ignora o que não tiver a forma certa.
 */
export function juntarReproducoesGuardadas(lista: unknown): void {
  if (!Array.isArray(lista)) return;
  const antes = new Map(conhecidas);
  conhecidas.clear();
  for (const par of lista) {
    if (!Array.isArray(par) || typeof par[0] !== 'string' || !FORMA_DO_ID.test(par[0])) continue;
    const v = aceitar(par[1]);
    if (v !== null && !antes.has(par[0])) conhecidas.set(par[0], v);
  }
  for (const [id, v] of antes) { conhecidas.delete(id); conhecidas.set(id, v); }
  while (conhecidas.size > MAXIMO_DE_REPRODUCOES) conhecidas.delete(conhecidas.keys().next().value!);
  avisar();
}

/** Só para testes. */
export function reporReproducoesParaTestes(): void {
  conhecidas.clear();
  aoAnotar = null;
  versao = 0;
}
