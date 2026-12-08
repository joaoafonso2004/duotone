import type { Track } from '../types';

/** No PC o leitor é o do YouTube: não há resolução para adiantar (ver o `.ts`). */
export const ESPERA_AO_POUSAR_MS = 90;
export function aquecerAoTocar(_track: Track): void {}
/** No PC a capa do leitor é a da lista (ver o `.ts`). */
export function aquecerCapaAoPousar(_track: Track): void {}
