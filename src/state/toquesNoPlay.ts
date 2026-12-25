import { create } from 'zustand';
import { criarToquesNoPlay } from '../lib/toquesSeguidos';
import { useOuvirJuntos } from './ouvirJuntos';
import { usePlayer } from './player';

/**
 * O play/pausa do iPhone (o leitor, o mini e o modo carro) que obedece a cada toque
 * (`lib/toquesSeguidos.ts`). `null` quando não há toque por assentar.
 */
const usePedido = create<{ pedido: boolean | null }>(() => ({ pedido: null }));

const tocar = criarToquesNoPlay({
  ler: () => usePlayer.getState().isPlaying,
  alternar: () => usePlayer.getState().togglePlay(),
  mostrar: (pedido) => usePedido.setState({ pedido }),
  musica: () => {
    const c = usePlayer.getState().current;
    return c ? `${c.source}:${c.sourceId}` : null;
  },
  esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
  agora: () => Date.now(),
});

/** O toque no play. */
export function tocarOuPausar(): void {
  const jam = useOuvirJuntos.getState();
  // Um convidado sem licença não manda na sala: o botão não finge que mandou.
  if (jam.sessao && !jam.possoControlar()) return;
  tocar();
}

/** O que o botão mostra: o último toque, ou o que a app diz. */
export function usePlayVisto(aTocar: boolean): boolean {
  return usePedido((s) => s.pedido) ?? aTocar;
}
