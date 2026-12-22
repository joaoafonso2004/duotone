import React from 'react';
import { usePlayer } from '../state/player';
import { Button } from './ui.web';

/** O lado do play de metal no cabeçalho de uma página do PC (22/12). */
export const LADO_DO_PLAY = 52;

/**
 * O Shuffle ao lado do play de uma lista: liga e desliga o MODO do leitor, e quem toca é o
 * play. O mesmo em todas as páginas (22/12: num álbum baralhava uma vez só). O modo vem do
 * leitor, que é quem decide se o shuffle é inteligente.
 */
export function BotaoDoShuffle({ disabled }: { disabled?: boolean }) {
  const ligado = usePlayer((s) => s.shuffle);
  const inteligente = usePlayer((s) => s.shuffleInteligente);
  return <Button secondary marcado={ligado} brilho={inteligente} icon="shuffle" disabled={disabled}
    onPress={() => usePlayer.getState().toggleShuffle()}>{inteligente ? 'Smart shuffle' : 'Shuffle'}</Button>;
}
