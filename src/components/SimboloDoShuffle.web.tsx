import React from 'react';
import { SETA_DO_SHUFFLE, SETA_NOVA_DO_SHUFFLE } from '../lib/seda';

/** A cor da seta nova: a do tecido dos botões (`sedaDosBotoes.web.ts` põe-na no documento). */
export const useCorDaSetaNova = (): string => 'var(--seda-nova)';

/** O símbolo do shuffle, com a seta nova na outra cor da capa. Ver `SimboloDoShuffle.tsx`. */
export function SimboloDoShuffle({ tamanho, cor, inteligente = false, corNova }: {
  tamanho: number; cor: string; inteligente?: boolean; corNova?: string;
}) {
  const linha = { fill: 'none', strokeWidth: 32, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <svg viewBox="0 0 512 512" width={tamanho} height={tamanho} aria-hidden="true" style={{ color: cor, display: 'block', flex: 'none', pointerEvents: 'none' }}>
      <path d={SETA_DO_SHUFFLE} {...linha} style={{ stroke: 'currentColor', transition: 'stroke .25s' }} />
      <path d={SETA_NOVA_DO_SHUFFLE} {...linha} style={{ stroke: inteligente ? corNova ?? 'var(--seda-nova)' : 'currentColor', transition: 'stroke .5s' }} />
    </svg>
  );
}
