/**
 * O `Revelar` no PC: o lugar abre e fecha pela altura (`desktop/Revelar.web.tsx`,
 * `dt-revelar` no CSS da casca). O do iPhone é o `Revelar.tsx` ao lado.
 */
export { Revelar } from '../desktop/Revelar.web';

/** No PC o CSS é que anima, à volta do bloco: o `Revelar`. Aqui não há nada a pedir. */
export function useSemSalto(_estado: boolean | string | number): void {}

/** No PC o CSS é que anima: o próximo desenho não precisa de aviso. */
export function animarOProximoDesenho(): void {}

export const REVELAR_MS = 240;
