import { amigosNaLateral, musicaDoAmigo } from './amigosNaLateral';

/**
 * Os amigos na Home A do iPhone (8/12, a H1 "A cara na capa" de
 * `docs/amigos-na-home-g2-maquete.html`; o toque em `docs/amigos-na-home-toque-maquete.html`).
 * Uma linha só, por baixo das fichas, com um amigo de cada vez.
 *
 * - Só quem tem uma música a tocar agora (com a app à frente ou no bolso): o
 *   "Online" sem música não conta. Sem ninguém, a linha não existe.
 * - Pela ordem da lateral do PC (`amigosNaLateral`), até `MAXIMO`.
 */

/** De quanto em quanto tempo passa ao amigo seguinte. */
export const RODA_MS = 5000;
/** Mais do que isto e a linha nunca chega a mostrar todos: ninguém espera um minuto. */
export const MAXIMO = 8;

type Amigo = Parameters<typeof amigosNaLateral>[0][number];

export function amigosAOuvirNaHome<T extends Amigo>(amigos: readonly T[]): T[] {
  return amigosNaLateral(amigos, Infinity).visiveis.filter((a) => !!musicaDoAmigo(a)).slice(0, MAXIMO);
}

/** O amigo seguinte, a dar a volta; com um só (ou nenhum) fica no mesmo. */
export function amigoSeguinte(indice: number, quantos: number): number {
  return quantos > 1 ? (indice + 1) % quantos : 0;
}
