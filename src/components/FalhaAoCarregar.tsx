import React from 'react';
import { EmptyState } from './EmptyState';

/**
 * Não se conseguiu ler (23/12, auditoria M5): diz que foi a ligação, que nada se
 * perdeu, e deixa tentar outra vez. Uma falha mostrada como um vazio fazia a pessoa
 * acreditar que não tinha nada.
 */
export function FalhaAoCarregar({ titulo, frase = 'Check your connection. Nothing was removed.', aoTentar }: {
  titulo: string; frase?: string; aoTentar: () => void;
}) {
  return <EmptyState icon="alert-circle-outline" title={titulo} subtitle={frase} acoes={[{ rotulo: 'Try again', aoTocar: aoTentar }]} />;
}
