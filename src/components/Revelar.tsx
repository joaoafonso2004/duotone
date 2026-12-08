import React, { useLayoutEffect, useRef } from 'react';
import { LayoutAnimation } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { pedirFluidez } from '../state/fluidez';

/** Quanto leva a abrir ou a fechar o lugar (o mesmo dos grupos das Definições). */
export const REVELAR_MS = 300;

/**
 * O que nasce acende, o que morre apaga, e o que está à volta desliza para o lugar
 * novo (o `LayoutAnimation` do iOS anima o commit seguinte inteiro, sozinho; ao
 * apagar, é o iOS que guarda a vista com o que tinha).
 */
const ABRIR_E_FECHAR = {
  duration: REVELAR_MS,
  create: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
  update: { type: LayoutAnimation.Types.easeOut },
  delete: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
};

/** Pede que o próximo desenho chegue a deslizar, e não aos saltos (a 120 Hz). */
export function animarOProximoDesenho(): void {
  pedirFluidez(REVELAR_MS + 150);
  LayoutAnimation.configureNext(ABRIR_E_FECHAR);
}

/**
 * O que aparece e some com o ecrã aberto (8/12, o João: "quando aparece uma caixa ou
 * uma linha ou qualquer coisa, deve ser de maneira smooth e não um snap"): uma
 * prateleira da Home que chega com a rede, a faixa sem rede, a barra do Listen
 * along. Antes nascia num fotograma e o que estava por baixo saltava; agora acende
 * e o resto desce com ela, e ao sumir apaga e o resto sobe. O par do PC é o
 * `desktop/Revelar.web.tsx` (o lugar abre e fecha pela altura).
 *
 * Chama-se antes do `return null` de quem se esconde, com o que decide se aparece
 * (ou, num ecrã com vários blocos, uma chave do que se desenha: as prateleiras da
 * Home). No desenho em que isso muda, pede a animação para o commit desse desenho
 * (o `configureNext` tem de vir antes dele, e um efeito já chega tarde). Só anima
 * quando muda com o ecrã montado: o que já lá está ao abrir aparece no sítio. Com
 * Reduce Motion, muda sem animação.
 */
export function useSemSalto(estado: boolean | string | number): void {
  const reduzido = useReducedMotion();
  const antes = useRef(estado);
  if (antes.current !== estado && !reduzido) animarOProximoDesenho();
  // O valor que chegou ao ecrã: um desenho repetido antes do commit pede outra vez, e é o mesmo pedido.
  useLayoutEffect(() => { antes.current = estado; }, [estado]);
}

/** O mesmo, à volta de um bloco: `{() => ...}` só se desenha aberto. */
export function Revelar({ aberto, children }: { aberto: boolean; children: () => React.ReactNode }) {
  useSemSalto(aberto);
  return aberto ? <>{children()}</> : null;
}
