import { create } from 'zustand';
import type { Track } from '../types';

/**
 * O que a sala do Palco mostra (8/12, a Home do PC, `lib/salaDoPalco.ts`).
 *
 * Quem a lê são dois: o desenho (`desktop/SalaDoPalco.web.tsx`, que lê o véu fora do
 * React, a cada fotograma) e o palco da Home (o título muda para a música por baixo do
 * rato). Quem a escreve é a Home: o rato numa capa e o rolar.
 */
export type FocoDaSala = {
  /** A capa por baixo do rato: é dela que a sala tira a cor. */
  capa: string;
  /** A música dessa capa, quando é uma música (o palco mostra-a e o refrão toca-a). */
  faixa: Track | null;
};

export const useSalaDoPalco = create<{
  foco: FocoDaSala | null;
  /** 0 no topo da Home, 1 rolada (ou a pesquisar): a sala escurece para o texto se ler. */
  veu: number;
  /**
   * "Background: Still" (8/12, `pref:salaParada`): a tinta não anda nem segue o
   * rato, e só se redesenha quando a cor ou o véu mudam. A casca lê a preferência ao
   * arrancar e as Definições mudam-na ao vivo.
   */
  parada: boolean;
  /** A capa que pinta a Seda neste momento (ou a foto do artista), para os botões a seguirem. */
  capaDaSala: string | null;
  donoDaCapa: object | null;
}>(() => ({ foco: null, veu: 0, parada: false, capaDaSala: null, donoDaCapa: null }));

export function definirSalaParada(parada: boolean): void {
  if (useSalaDoPalco.getState().parada !== parada) useSalaDoPalco.setState({ parada });
}
