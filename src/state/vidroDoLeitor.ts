import { create } from 'zustand';

/**
 * O vidro dos botões do topo do leitor do iPhone (24/12, o João, com um print: "os botões não estão
 * em vidro"). O leitor acende e apaga-se por opacidade, e o vidro do iOS 26 não se desenha debaixo de
 * um pai transparente: forma-se quando a folha já parou e desfaz-se antes de ela começar a sair.
 * Fora do `PlayerRoot` de propósito: só os dois botões se redesenham.
 */
export const useVidroDoLeitor = create<{ formado: boolean }>(() => ({ formado: false }));

let prazo: ReturnType<typeof setTimeout> | undefined;

export function formarVidroDoLeitor(daquiA: number): void {
  clearTimeout(prazo);
  prazo = setTimeout(() => useVidroDoLeitor.setState({ formado: true }), daquiA);
}

export function desfazerVidroDoLeitor(): void {
  clearTimeout(prazo);
  if (useVidroDoLeitor.getState().formado) useVidroDoLeitor.setState({ formado: false });
}
