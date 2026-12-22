import React, { useLayoutEffect, useRef, useState } from 'react';
import { SimboloDoShuffle } from '../components/SimboloDoShuffle';
import { usePlayer } from '../state/player';
import { Button } from './ui.web';

/** O lado do play de metal no cabeçalho de uma página do PC (22/12). */
export const LADO_DO_PLAY = 52;

/**
 * "Shuffle" e "Smart shuffle" no mesmo sítio (22/12): os dois estão sempre lá, um acende-se
 * enquanto o outro se apaga, e a largura vai com eles (`nome-do-shuffle`, sedaDosBotoes.web.ts).
 */
function NomeDoShuffle({ inteligente }: { inteligente: boolean }) {
  const nomes = [useRef<HTMLSpanElement>(null), useRef<HTMLSpanElement>(null)] as const;
  const [larguras, setLarguras] = useState<readonly [number, number] | null>(null);
  useLayoutEffect(() => {
    const medir = () => {
      const l = nomes.map((n) => Math.ceil(n.current?.getBoundingClientRect().width ?? 0)) as unknown as readonly [number, number];
      if (l[0]) setLarguras((a) => (a && a[0] === l[0] && a[1] === l[1] ? a : l));
    };
    medir();
    // A letra da app pode chegar depois do botão.
    void document.fonts?.ready.then(medir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <span data-dt="nome-do-shuffle" style={{ width: larguras?.[inteligente ? 1 : 0] }}>
    <span ref={nomes[0]} aria-hidden={inteligente} style={{ opacity: inteligente ? 0 : 1 }}>Shuffle</span>
    <span ref={nomes[1]} aria-hidden={!inteligente} style={{ opacity: inteligente ? 1 : 0 }}>Smart shuffle</span>
  </span>;
}

/**
 * O Shuffle ao lado do play de uma lista: liga e desliga o MODO do leitor, e quem toca é o
 * play. O mesmo em todas as páginas (22/12: num álbum baralhava uma vez só). O modo vem do
 * leitor, que é quem decide se o shuffle é inteligente: aí entra o fio na trama do botão, que
 * é a mesma do Shuffle (o João: "nao quero que mude completamente").
 */
export function BotaoDoShuffle({ disabled }: { disabled?: boolean }) {
  const ligado = usePlayer((s) => s.shuffle);
  const inteligente = usePlayer((s) => s.shuffleInteligente);
  return <Button secondary marcado={ligado} fio={inteligente} iconNode={<SimboloDoShuffle tamanho={18} cor="#fff" inteligente={inteligente} />} disabled={disabled}
    onPress={() => usePlayer.getState().toggleShuffle()}><NomeDoShuffle inteligente={inteligente} /></Button>;
}
