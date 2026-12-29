/** Duplo de src/api/radio.ts -- programável. Ver descoberta.ts. */
import { controlo } from './controlo.ts';
import type { Track } from '../../src/types.ts';

/** O recurso do Smart Shuffle: o que o teste programou em `controlo.radioDaMusica`. */
export async function radioDasMusicas(sementes: readonly Track[]): Promise<{ track: Track; semente: Track }[]> {
  controlo.chamadas.radioDaMusica++;
  return controlo.radioDaMusica.map((track) => ({ track, semente: sementes[0] }));
}

export function fetchRadioTracks(
  sementes?: Track[], _excluir?: Track[], _limite?: number, jaDescobertas?: ReadonlySet<string>, modo: 'automatic' | 'session' = 'automatic',
  ouvidas?: ReadonlyMap<string, number>, pedido?: { aMao?: boolean; leituras?: { restam: number } },
): Promise<Track[]> {
  controlo.chamadas.radio++;
  controlo.radioJaDescobertas = jaDescobertas ?? null;
  controlo.radioOuvidas = ouvidas ?? null;
  controlo.radioPedidos.push(pedido ?? null);
  controlo.radioContextos.push([...(sementes ?? [])]); controlo.radioModos.push(modo);
  controlo.radioExclusoes.push([...(_excluir ?? [])]);
  return controlo.radioPendentes.shift() ?? Promise.resolve([...controlo.radio]);
}
