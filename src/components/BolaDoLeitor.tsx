import React, { type ComponentProps } from 'react';
import { useVidroDoLeitor } from '../state/vidroDoLeitor';
import { BolaDeVidro } from './BotoesDeVidro';

/** Um botão do topo do leitor: já em vidro a subir (desenhado), e o verdadeiro com o leitor parado. */
export function BolaDoLeitor(props: Omit<ComponentProps<typeof BolaDeVidro>, 'formaSe' | 'seleciona'>) {
  const formado = useVidroDoLeitor((s) => s.formado);
  return <BolaDeVidro {...props} seleciona={false} formaSe={formado} />;
}
