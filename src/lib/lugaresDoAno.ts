/**
 * O lugar de cada pessoa entre os ouvintes dos artistas dela, no "Your 2026" (22/12/2026,
 * pedido do João: "o top 5 … és o top 1% dos ouvintes … em que lugar estás").
 *
 * Os números vêm do `supabase/lugares-do-ano.sql` (só contagens). A percentagem é o lugar
 * sobre TODA a gente que usa a app, e não sobre os ouvintes do artista: quase todos os
 * artistas têm menos de 100 ouvintes na app, e "top 1%" de 14 pessoas não existe. Os
 * ouvintes do artista aparecem ao lado, no "#2 of 14 listeners".
 *
 * Puro: quem lê a rede é o `api/lugaresDoAno.ts`.
 */
import { chaveDeArtista } from './artistName';

export type LugarNoArtista = { lugar: number; ouvintes: number; pessoas: number };

/** Quantos nomes se pedem de uma vez (o servidor não aceita mais). */
export const ARTISTAS_POR_PEDIDO = 12;
/** Com menos artistas com lugar do que isto, a página não aparece. */
export const MINIMO_COM_LUGAR = 3;
/** Quanto tempo o aparelho fica com a resposta. */
export const VALIDADE_DOS_LUGARES_MS = 12 * 60 * 60 * 1000;

/** As linhas do servidor, por chave do artista; o que não faz sentido fica de fora. */
export function lerLugares(linhas: unknown): Map<string, LugarNoArtista> {
  const m = new Map<string, LugarNoArtista>();
  if (!Array.isArray(linhas)) return m;
  for (const l of linhas as Record<string, unknown>[]) {
    const lugar = Number(l?.lugar), ouvintes = Number(l?.ouvintes), pessoas = Number(l?.pessoas);
    if (typeof l?.chave !== 'string' || !l.chave) continue;
    if (![lugar, ouvintes, pessoas].every((n) => Number.isInteger(n) && n > 0)) continue;
    if (lugar > ouvintes || ouvintes > pessoas) continue;
    m.set(l.chave, { lugar, ouvintes, pessoas });
  }
  return m;
}

export const lugarDe = (lugares: ReadonlyMap<string, LugarNoArtista> | undefined, nome: string): LugarNoArtista | null =>
  lugares?.get(chaveDeArtista(nome)) ?? null;

/** "Top N%": sempre para cima (o 4.º de 340 é top 2%), e nunca abaixo de 1. */
export const topoEmPercentagem = (l: LugarNoArtista): number =>
  Math.min(100, Math.max(1, Math.ceil((l.lugar * 100) / l.pessoas)));
