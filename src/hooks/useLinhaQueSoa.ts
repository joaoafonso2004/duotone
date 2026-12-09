import { useEffect, useState } from 'react';
import { posicaoDoRefraoMs } from '../lib/feedDescobrir';
import { PRE_ESCUTA_S } from '../lib/refrao';
import { type LinhaDoVerso, linhaQueSoa } from '../lib/versoDoDescobrir';

/**
 * A linha do verso do Discover que soa na pré-escuta (as duas plataformas, 9/12), com
 * um prazo só até à seguinte. O relógio de 4 vezes por segundo chegava até 250 ms tarde
 * e redesenhava a carta à toa. `inicioS` é o ponto do refrão; `ate`, o fim dos 15 s.
 */
export function useLinhaQueSoa(verso: readonly LinhaDoVerso[], inicioS: number | null, ate: number | null): number {
  const [, tique] = useState(0);
  let ativa = -1;
  let falta: number | null = null;
  if (verso.length && inicioS != null && ate != null) {
    const r = linhaQueSoa(verso, posicaoDoRefraoMs(inicioS, ate - PRE_ESCUTA_S * 1000, Date.now()));
    ativa = r.ativa;
    falta = r.proximaEmMs;
  }
  useEffect(() => {
    if (falta == null) return;
    const espera = setTimeout(() => tique((n) => n + 1), falta + 8);
    return () => clearTimeout(espera);
  });
  return ativa;
}
