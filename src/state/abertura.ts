import { create } from 'zustand';

/**
 * A abertura está à frente do ecrã.
 *
 * O cartaz de sexta-feira e o aviso de versão nova aparecem sozinhos, e são
 * `Modal`: no iPhone ficam por cima de tudo, incluindo a abertura. Um aviso a
 * subir a meio do eclipse estragava as duas coisas -- por isso esperam por isto.
 *
 * Começa `false` de propósito: quem liga a flag é a própria abertura, ao
 * montar. Se um dia ela sair do `App.tsx`, os avisos continuam a aparecer em
 * vez de ficarem presos à espera de uma abertura que já não existe.
 */
export const useAbertura = create<{ aFrente: boolean; luzEm: number | null; atrasoMs: number | null }>(() => ({
  aFrente: false,
  /** Quando a luz começou a andar (ms desde 1970), para o evento do arranque dizer quanto isto durou. */
  luzEm: null,
  /**
   * Quanto o fim da animação chegou atrasado por a app estar ocupada (30/12). O que a abertura demorou a
   * mais do que isto foi a esperar pela sessão: são dois arranjos diferentes, e o tempo total não os separa.
   */
  atrasoMs: null,
}));
