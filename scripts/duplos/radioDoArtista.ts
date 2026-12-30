/** Duplo de src/api/radioDoArtista.ts -- programável. Ver radio.ts. */
import { controlo } from './controlo.ts';
import type { Track } from '../../src/types.ts';

export const artistaDoRadio = (t: Track | null | undefined): string | null => t?.artist ?? null;

export async function fetchRadioDoArtista(
  semente: Track, excluir: readonly Track[], _limite: number, _descobertas?: ReadonlySet<string>, _ouvidas?: ReadonlyMap<string, number>, aMao = false,
): Promise<Track[]> {
  controlo.doArtistaPedidos.push({ semente, excluir: [...excluir], aMao });
  return [...controlo.doArtista];
}
