import { useEffect, useState } from 'react';
import { amostrarCapaNativa } from '../../modules/duotone-remote-commands';
import { corteDasBarras, FAIXAS_DA_LEITURA } from '../lib/barrasDaCapa';
import type { RGB } from '../lib/corDaCapa';

/** O que já se leu nesta sessão, por imagem. */
const lidas = new Map<string, number>();
const LIDAS_ATE = 200;

async function ler(uri: string): Promise<number> {
  const v = await amostrarCapaNativa(uri, 1, FAIXAS_DA_LEITURA).catch(() => null);
  const faixas: RGB[] = [];
  for (let i = 0; v && i + 2 < v.length; i += 3) faixas.push({ r: v[i]!, g: v[i + 1]!, b: v[i + 2]! });
  const corte = corteDasBarras(faixas);
  if (v) {
    lidas.set(uri, corte);
    for (const k of lidas.keys()) { if (lidas.size <= LIDAS_ATE) break; lidas.delete(k); }
  }
  return corte;
}

/**
 * Quanto cortar em cima e em baixo da miniatura de um vídeo para lhe tirar as barras pretas
 * (0 enquanto não se sabe, ou sem o módulo nativo). Lê-se a pequena, que a app já mostra; a
 * grande tem o mesmo enquadramento.
 */
export function useCorteDasBarras(uri: string | null): number {
  const deVideo = uri?.startsWith('https://i.ytimg.com/') ? uri : null;
  const [, setVersao] = useState(0);
  useEffect(() => {
    if (!deVideo || lidas.has(deVideo)) return;
    let viva = true;
    void ler(deVideo).then((c) => { if (viva && c) setVersao((n) => n + 1); });
    return () => { viva = false; };
  }, [deVideo]);
  return deVideo ? lidas.get(deVideo) ?? 0 : 0;
}
