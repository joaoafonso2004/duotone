import type { Track } from '../types';

/**
 * O que se abriu a partir da pesquisa (20/12, `docs/pesquisa-maquete.html`, a
 * P1): o "You opened" de antes de escrever, com a capa de cada coisa. Uma capa
 * reconhece-se mais depressa do que um texto, e "aquele artista que procurei
 * ontem" deixa de pedir que se escreva outra vez o nome.
 *
 * Só do aparelho (AsyncStorage, por conta: `state/abertosDaPesquisa.ts`). Aqui
 * ficam as regras, puras: juntar sem repetir e ler o que vem do disco sem
 * confiar nele.
 */
export type AbertoDaPesquisa =
  | { tipo: 'artista'; chave: string; nome: string; capa: string | null; canal: string }
  | { tipo: 'album' | 'playlist'; chave: string; nome: string; capa: string | null; id: string }
  | { tipo: 'musica'; chave: string; nome: string; capa: string | null; faixa: Track };

/** Quantos ficam: uma fila de capas que se rola, não uma lista para gerir. */
export const MAXIMO_DE_ABERTOS = 12;

/** O mais recente à frente; o mesmo, aberto outra vez, sobe em vez de repetir. */
export function juntarAberto(
  lista: readonly AbertoDaPesquisa[],
  novo: AbertoDaPesquisa,
  maximo = MAXIMO_DE_ABERTOS,
): AbertoDaPesquisa[] {
  return [novo, ...lista.filter((a) => !(a.tipo === novo.tipo && a.chave === novo.chave))].slice(0, maximo);
}

/** Uma música aberta da pesquisa (tocada). */
export function abertoDaMusica(faixa: Track): AbertoDaPesquisa {
  return { tipo: 'musica', chave: `${faixa.source}:${faixa.sourceId}`, nome: faixa.title, capa: faixa.artworkUrl ?? null, faixa };
}

/** O que se escreve por baixo da capa. */
export function rotuloDoAberto(a: AbertoDaPesquisa): 'Artist' | 'Album' | 'Playlist' | 'Song' {
  return a.tipo === 'artista' ? 'Artist' : a.tipo === 'album' ? 'Album' : a.tipo === 'playlist' ? 'Playlist' : 'Song';
}

const texto = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/** O que está no disco, sem confiar nele: o que não tem forma sai. */
export function lerAbertos(bruto: string | null): AbertoDaPesquisa[] {
  if (!bruto) return [];
  let dados: unknown;
  try { dados = JSON.parse(bruto); } catch { return []; }
  if (!Array.isArray(dados)) return [];
  const saida: AbertoDaPesquisa[] = [];
  for (const d of dados) {
    if (!d || typeof d !== 'object') continue;
    const a = d as Record<string, unknown>;
    if (!texto(a.chave) || !texto(a.nome)) continue;
    const capa = texto(a.capa) ? a.capa : null;
    if (a.tipo === 'artista' && texto(a.canal)) saida.push({ tipo: 'artista', chave: a.chave, nome: a.nome, capa, canal: a.canal });
    else if ((a.tipo === 'album' || a.tipo === 'playlist') && texto(a.id)) saida.push({ tipo: a.tipo, chave: a.chave, nome: a.nome, capa, id: a.id });
    else if (a.tipo === 'musica' && a.faixa && typeof a.faixa === 'object') {
      const f = a.faixa as Record<string, unknown>;
      if (texto(f.source) && texto(f.sourceId) && texto(f.title)) saida.push({ tipo: 'musica', chave: a.chave, nome: a.nome, capa, faixa: f as unknown as Track });
    }
    if (saida.length >= MAXIMO_DE_ABERTOS) break;
  }
  return saida;
}
