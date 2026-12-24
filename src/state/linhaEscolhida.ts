import { create } from 'zustand';
import type { Track } from '../types';

/**
 * A linha em que se tocou, à vista antes de o leitor abrir (24/12, o João: "quero que por
 * uns milissegundos mostre a seleção da música na lista antes de abrir").
 *
 * O título na cor e as barrinhas só chegavam com a música na store, já com a folha por
 * cima: nunca se viam. Acende-as o `PlayerRoot`, no toque e só quando a abertura parte
 * de uma linha; um cartão da Home abre como antes. Maquete:
 * `docs/selecao-antes-de-abrir-maquete.html`.
 */

/** Do toque ao arranque da folha, no mínimo. Era 180 na maquete, 80 na 9.3.0; o João: "quero 50 ms de espera". */
export const SELECAO_MS = 50;
/** A linha a acender (tem de caber na espera, com folga). */
export const ACENDER_MS = 25;
/** Até aqui a música nova já está na store, e é ela que mantém a linha marcada. */
const LARGAR_MS = 1500;

export const useLinhaEscolhida = create<{ chave: string | null }>(() => ({ chave: null }));

let relogio: ReturnType<typeof setTimeout> | null = null;

export function escolherLinha(faixa: Pick<Track, 'source' | 'sourceId'>): void {
  if (relogio) clearTimeout(relogio);
  relogio = setTimeout(() => { relogio = null; useLinhaEscolhida.setState({ chave: null }); }, LARGAR_MS);
  useLinhaEscolhida.setState({ chave: `${faixa.source}:${faixa.sourceId}` });
}

/**
 * O que a escolha diz a uma linha: 1 é ela; -1 é a que tocava, que se apaga já; 0 às
 * outras todas, que assim não redesenham.
 */
export function papelDaLinha(escolhida: string | null, minha: string, aTocar: boolean): 1 | 0 | -1 {
  if (!escolhida) return 0;
  return escolhida === minha ? 1 : aTocar ? -1 : 0;
}
