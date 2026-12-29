import { create } from 'zustand';
import { getEscolhasDoTemporizador, setEscolhasDoTemporizador } from '../lib/prefs';
import { MINUTOS_DE_ORIGEM, minutosCertos } from '../lib/temporizador';

/**
 * As escolhas do temporizador (28/12): os últimos minutos e o "Fade out". São deste aparelho.
 * O que está a contar vive na store do leitor (`sleepTimerEndsAt`, `pararNoFimDaFaixa`).
 */
export const useTemporizador = create<{ minutos: number; descer: boolean }>(() => ({ minutos: MINUTOS_DE_ORIGEM, descer: true }));

let lido = false;
/** Lê do disco, uma vez: o motor chama-a ao montar (a gaveta também liga o temporizador, sem abrir a folha). */
export function lerTemporizador(): void {
  if (lido) return;
  lido = true;
  void getEscolhasDoTemporizador().then((g) => {
    useTemporizador.setState({ minutos: minutosCertos(g.minutos), descer: g.descer !== false });
  }).catch(() => {});
}

export function escolherTemporizador(novo: Partial<{ minutos: number; descer: boolean }>): void {
  lido = true;
  useTemporizador.setState(novo);
  void setEscolhasDoTemporizador(useTemporizador.getState()).catch(() => {});
}
