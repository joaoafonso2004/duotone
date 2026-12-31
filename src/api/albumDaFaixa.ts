import { albumDaCancao, albumDoVideo, escolherAlbum, type PistaDoAlbum } from '../lib/albumDaFaixa';
import { chaveDeArtista, displayArtist, tituloDaFaixa } from '../lib/artistName';
import { lerCancoes } from '../lib/cancoesDoYtMusic';
import { lerAlbunsDaPesquisa, type AlbumEncontrado } from '../lib/pesquisaPorTipo';
import type { Track } from '../types';
import { nextDoVideo, pesquisarCancoesCru, pesquisarNoYtMusicCru } from './ytMusic';

/** O que já se soube nesta sessão (`null` = não está em nenhum álbum). Uma falha não fica. */
const sabidos = new Map<string, AlbumEncontrado | null>();

/**
 * O álbum desta música (31/12, `lib/albumDaFaixa.ts`), ou `null` se não está em nenhum. Atira
 * quando não se soube (sem rede, uma recusa). Só corre no toque do "Go to album": dois pedidos
 * numa faixa de áudio, três num videoclipe, e uma vez por música em cada sessão.
 */
export async function albumDaFaixa(t: Track): Promise<AlbumEncontrado | null> {
  const sabido = sabidos.get(t.sourceId);
  if (sabido !== undefined) return sabido;
  const artista = displayArtist(t), titulo = tituloDaFaixa(t);
  const pessoas = { artista, mesmoArtista: (a: string, b: string) => chaveDeArtista(a) === chaveDeArtista(b) };

  const doVideo = await nextDoVideo(t.sourceId);
  let pista: PistaDoAlbum | null = albumDoVideo(doVideo, t.sourceId);
  if (!pista) {
    const cancoes = await pesquisarCancoesCru(`${artista} ${titulo}`);
    if (!cancoes) throw new Error('no answer');
    pista = albumDaCancao(lerCancoes(cancoes), { ...pessoas, videoId: t.sourceId, titulo });
  }
  let album: AlbumEncontrado | null = null;
  if (pista) {
    const albuns = await pesquisarNoYtMusicCru(`${artista} ${pista.nome}`, 'albuns');
    if (!albuns) throw new Error('no answer');
    album = escolherAlbum(lerAlbunsDaPesquisa(albuns), pista, pessoas);
  }
  sabidos.set(t.sourceId, album);
  if (sabidos.size > 300) sabidos.delete(sabidos.keys().next().value!);
  return album;
}
