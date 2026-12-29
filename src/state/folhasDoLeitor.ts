import { create } from 'zustand';
import type { Ancora } from '../components/MenuFlutuante';

/**
 * Que folha do leitor está aberta (28/12, auditoria). Eram oito `useState` do `PlayerRoot`, e
 * abrir o "…" ou uma folha voltava a desenhar o leitor inteiro (a capa 3D, a letra, os
 * controlos) no mesmo instante em que ela começava a subir. Aqui só acorda quem as desenha
 * (`components/FolhasDoLeitor.tsx`). Uma de cada vez, como já eram.
 */
export type FolhaDoLeitor = 'playlist' | 'sono' | 'partilhar' | 'recomendacoes' | 'sobre' | 'corte' | 'eq';

type Estado = { menu: boolean; ancora: Ancora | null; aberta: FolhaDoLeitor | null };
export const useFolhasDoLeitor = create<Estado>(() => ({ menu: false, ancora: null, aberta: null }));

/** O que corre depois de o menu sair de vez. */
let depoisDoMenu: (() => void) | null = null;

export function abrirMenuDoLeitor(ancora: Ancora): void {
  useFolhasDoLeitor.setState({ menu: true, ancora });
}
export function fecharMenuDoLeitor(): void {
  useFolhasDoLeitor.setState({ menu: false });
}
/**
 * Fecha o menu e SÓ DEPOIS faz o resto.
 *
 * Abrir uma folha no mesmo toque punha o iOS a apresentar uma coisa
 * enquanto outra saía. O que ficava era uma janela órfã e invisível a
 * apanhar todos os toques: o som continuava e a app deixava de reagir ao
 * dedo até ser reiniciada. Uma de cada vez.
 */
export function fecharOMenuEEntao(fn: () => void): void {
  depoisDoMenu = fn;
  fecharMenuDoLeitor();
}
export function menuDoLeitorFechado(): void {
  const fn = depoisDoMenu;
  depoisDoMenu = null;
  fn?.();
}

export function abrirFolhaDoLeitor(folha: FolhaDoLeitor): void {
  useFolhasDoLeitor.setState({ aberta: folha });
}
/** Só fecha a que diz: uma que sai atrasada não leva a que entrou a seguir. */
export function fecharFolhaDoLeitor(folha: FolhaDoLeitor): void {
  if (useFolhasDoLeitor.getState().aberta === folha) useFolhasDoLeitor.setState({ aberta: null });
}
/** O leitor desmontou (a música saiu): nada fica aberto à espera da próxima. */
export function esquecerAsFolhasDoLeitor(): void {
  depoisDoMenu = null;
  useFolhasDoLeitor.setState({ menu: false, ancora: null, aberta: null });
}
