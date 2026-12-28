import { escutasNoAparelho } from './listeningStats';
import { getLikedSongs } from './library';
import { artistasParaRecomendacoes, type TopArtist } from './plays';
import { lerPerfilDeRecomendacoes, type PerfilDeRecomendacoes } from './perfilDeRecomendacoes';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { chaveDeArtista, displayArtist } from '../lib/artistName';
import { ESCUTAS_PARA_O_PERFIL } from '../lib/artistasDasEscutas';
import { artistasDoMomento, type ArtistaDoMomento } from '../lib/gostoDoMomento';
import { trackKey } from '../lib/shuffle';
import type { PlayRow } from '../lib/listeningStats';
import type { Track } from '../types';

/**
 * O gosto do momento da conta (28/12; as contas e o porquê em `lib/gostoDoMomento.ts`): o
 * histórico que já está no aparelho e as Liked Songs que a app já tem em memória. Sem
 * pedidos novos. Uma conta sem histórico que chegue fica com o perfil de antes (o do
 * servidor, o do Spotify e as escolhas do primeiro dia).
 */
let memo: { rows: readonly PlayRow[]; gostadas: readonly Track[]; todos: ArtistaDoMomento[] } | null = null;
const TETO = 40;

async function todos(): Promise<ArtistaDoMomento[] | null> {
  const rows = await escutasNoAparelho().catch(() => null);
  if (!rows || rows.length < ESCUTAS_PARA_O_PERFIL) return null;
  const gostadas = await lerFaixas(getLikedSongs).catch(() => [] as Track[]);
  if (memo && memo.rows === rows && memo.gostadas === gostadas) return memo.todos;
  const escutas = rows.flatMap((r) => {
    const em = Date.parse(r.playedAt);
    const nome = r.artistaQueConta === undefined ? r.artist : r.artistaQueConta;
    if (!Number.isFinite(em) || !nome || nome.toLowerCase() === 'unknown artist') return [];
    return [{ em, chave: chaveDeArtista(nome), nome, capa: r.artworkUrl ?? null }];
  });
  // O artista de uma gostada é o que o histórico já decidiu para ela (o canal de quem pôs
  // o vídeo não conta como artista); sem escutas dela, o que se mostra.
  const sabido = new Map(rows.map((r) => [`${r.source}:${r.sourceId}`, r.artistaQueConta]));
  const lista = artistasDoMomento(escutas, gostadas.map((t) => {
    const decidido = sabido.get(trackKey(t));
    const nome = decidido === undefined ? displayArtist(t) : decidido ?? '';
    return { chave: nome === 'Unknown artist' ? '' : chaveDeArtista(nome), nome, capa: t.artworkUrl ?? null };
  }), TETO);
  memo = { rows, gostadas, todos: lista };
  return lista;
}

/** Os artistas do momento, ou `null` sem histórico que chegue. */
export async function artistasDeAgora(limite: number): Promise<ArtistaDoMomento[] | null> {
  const lista = await todos();
  return lista?.length ? lista.slice(0, limite) : null;
}

/** O mesmo, com o perfil de antes de recurso: o que a Home pede. */
export async function artistasParaAHome(limite: number): Promise<TopArtist[]> {
  return await artistasDeAgora(limite) ?? artistasParaRecomendacoes(limite);
}

/** O perfil das descobertas da Home e do Discover. */
export async function perfilDoMomento(): Promise<PerfilDeRecomendacoes> {
  const lista = await artistasDeAgora(20);
  if (!lista) return lerPerfilDeRecomendacoes();
  return { escutas: new Map(lista.map((a) => [chaveDeArtista(a.name), a.plays])), externos: new Map() };
}
