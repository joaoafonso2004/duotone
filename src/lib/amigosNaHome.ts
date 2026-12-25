import { amigosNaLateral, musicaDoAmigo } from './amigosNaLateral';

/**
 * Os amigos na Home do iPhone (25/12, a A "Cartão de seda" de `docs/amigos-na-home-v3-maquete.html`;
 * o toque é o de `docs/amigos-na-home-toque-maquete.html`). Um cartão só, por baixo das fichas,
 * com um amigo de cada vez; desliza-se para os lados para trocar.
 *
 * - Só quem tem uma música a tocar agora (com a app à frente ou no bolso): o
 *   "Online" sem música não conta. Sem ninguém, o cartão não existe.
 * - Pela ordem da lateral do PC (`amigosNaLateral`), até `MAXIMO`.
 */

/** De quanto em quanto tempo passa ao amigo seguinte. */
export const RODA_MS = 5000;
/** Mais do que isto e o cartão nunca chega a mostrar todos: ninguém espera um minuto. */
export const MAXIMO = 8;

type Amigo = Parameters<typeof amigosNaLateral>[0][number];

export function amigosAOuvirNaHome<T extends Amigo>(amigos: readonly T[]): T[] {
  return amigosNaLateral(amigos, Infinity).visiveis.filter((a) => !!musicaDoAmigo(a)).slice(0, MAXIMO);
}

/** O amigo seguinte, a dar a volta; com um só (ou nenhum) fica no mesmo. */
export function amigoSeguinte(indice: number, quantos: number): number {
  return quantos > 1 ? (indice + 1) % quantos : 0;
}

/**
 * As páginas do cartão, pelo índice do amigo: a volta não tem fim, e por isso há uma cópia do
 * último antes do primeiro e uma do primeiro depois do último. Ao assentar numa cópia salta-se
 * para a verdadeira, que é igual. Com um só não há para onde deslizar.
 */
export function paginasDosAmigos(quantos: number): number[] {
  if (quantos < 2) return quantos ? [0] : [];
  return [quantos - 1, ...Array.from({ length: quantos }, (_, i) => i), 0];
}
/** A página verdadeira de um amigo. */
export function paginaDoAmigo(indice: number, quantos: number): number {
  return quantos > 1 ? indice + 1 : 0;
}

/**
 * Quanto se vê da seda de cada amigo ao deslizar, em voltas de página (0 a `quantos`, a dar a
 * volta: a cópia e a verdadeira dão o mesmo, e o salto entre elas não se vê). As sedas estão
 * umas por cima das outras, pela ordem dos amigos: entre dois vizinhos só a de cima acende ou
 * apaga, e a de baixo fica inteira. As duas a meio escureciam a passagem.
 */
export function luzDaSeda(indice: number, quantos: number): { inputRange: number[]; outputRange: number[] } {
  const UM_NADA = 0.001;
  const sitio = (indice + 1) % quantos;
  const luz = (r: number) => {
    let d = (((r - sitio) % quantos) + quantos) % quantos;
    if (d > quantos / 2) d -= quantos;
    const longe = Math.abs(d);
    if (longe < 1e-9) return 1;
    if (longe > 1 + 1e-9) return 0;
    const vizinho = (indice + Math.sign(d) + quantos) % quantos;
    return vizinho < indice ? 1 - longe : 1;
  };
  const pontos: number[] = [];
  for (let k = 0; k <= quantos; k++) for (const r of [k - UM_NADA, k, k + UM_NADA]) if (r >= 0 && r <= quantos) pontos.push(r);
  return { inputRange: pontos, outputRange: pontos.map(luz) };
}
