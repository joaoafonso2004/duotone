// A lista e o detalhe do artista usam o mesmo agrupamento, calculado uma vez
// por biblioteca e versão do catálogo. O WeakMap não retém contas antigas.
import type { Track } from '../types';
import { agruparPorArtista, criarLeitorDeArtistas } from '../lib/artistName';
import { medirTrabalho } from '../lib/trabalhoLocal';
import { artistaDoCatalogoDe, comCatalogo, useCatalogoDeFaixas } from './catalogoDeFaixas';

type Grupos = ReturnType<typeof agruparPorArtista<Track>>;
const cache = new WeakMap<Track[], { versao: number; grupos: Grupos }>();

export function gruposDaBiblioteca(faixas: Track[]): Grupos {
  const versao = useCatalogoDeFaixas.getState().versao;
  const anterior = cache.get(faixas);
  if (anterior?.versao === versao) return anterior.grupos;
  const grupos = medirTrabalho('artists.library', () => agruparOsQueContam(faixas));
  cache.set(faixas, { versao, grupos });
  return grupos;
}

/**
 * A biblioteca por artista, só com os artistas que CONTAM (3/12, feedback do João): o
 * canal de quem pôs o vídeo (letras, editoras, compilações) não tem cartão. O leitor
 * (`criarLeitorDeArtistas`) lê a faixa como veio, com o canal, e usa o artista do
 * catálogo como prova; as faixas de cada grupo são as do catálogo, como antes.
 * Usam-no a grelha dos Artists das duas plataformas, a lateral do PC e as sementes
 * dos lançamentos por sair.
 */
export function agruparOsQueContam(faixas: readonly Track[]): Grupos {
  const ler = criarLeitorDeArtistas(faixas, { artistaDoCatalogo: (t) => artistaDoCatalogoDe(t as Track) });
  const cruas = new Map<Track, Track>();
  const vistas = faixas.map((f) => { const c = comCatalogo(f); cruas.set(c, f); return c; });
  return agruparPorArtista(vistas, {
    nomesDe: (c) => { const l = ler(cruas.get(c) ?? c); return l.conta ? l.nomes : []; },
    // Quem só entra como convidado ("(feat. X)") fica com `principais` a zero (7/12).
    convidadosDe: (c) => ler(cruas.get(c) ?? c).convidados,
  });
}

/**
 * Os cartões da grelha dos Artists (7/12, o feedback de um amigo): sem quem só
 * aparece como convidado nas músicas da biblioteca, a não ser que seja favorito.
 * A página de um convidado continua a abrir (pela música, ou pela pesquisa).
 */
export function cartoesDosArtistas<G extends { chave: string; principais?: number }>(grupos: readonly G[], favoritos: ReadonlySet<string>): G[] {
  return grupos.filter((g) => (g.principais ?? 1) > 0 || favoritos.has(g.chave));
}
