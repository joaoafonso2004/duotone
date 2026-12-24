import { createContext } from 'react';

/**
 * Falso enquanto quem está à volta se apaga ou ainda não acendeu (23/12): um vidro do
 * iOS 26 debaixo de um pai transparente não se desenha, e pode nem voltar quando ele
 * acende. O `Vidro` lê isto e desfaz-se ou forma-se sozinho.
 */
export const VidroAVista = createContext(true);
