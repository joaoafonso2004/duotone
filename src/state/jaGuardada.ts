import { useEffect, useState } from 'react';
import { getLikedSongs } from '../api/library';
import { ultimasFaixas } from '../lib/cacheDaBiblioteca';
import { garantirGuardadas } from '../lib/guardarFaixa';
import { jaTens } from '../lib/jaTens';
import type { Lancamento } from '../lib/novosLancamentos';
import type { Track } from '../types';
import { savedKey, useSaved } from './saved';

/**
 * O que já está nas Liked Songs, para a aba New do Discover (13/12, `lib/jaTens.ts`).
 * Tudo em memória, sem pedidos: as chaves das guardadas e a última lista lida.
 */

/** Esta música, ou a mesma noutro upload. */
export function jaGuardada(t: Track): boolean {
  return useSaved.getState().keys.has(savedKey(t))
    || jaTens(ultimasFaixas(getLikedSongs), { titulo: t.title, artista: t.artist ?? '' });
}

/** Um single cuja música já é tua. De um álbum ou EP só se sabe depois de lhe ler as músicas. */
export function lancamentoJaGuardado(l: Lancamento): boolean {
  return /^single$/i.test(l.tipo) && jaTens(ultimasFaixas(getLikedSongs), { titulo: l.titulo, artista: l.artista });
}

/** Verdadeiro quando as guardadas já se leram (ou não se conseguiram ler, e segue-se sem elas). */
export function useGuardadasLidas(): boolean {
  const [prontas, setProntas] = useState(() => useSaved.getState().loaded);
  useEffect(() => {
    let viva = true;
    void garantirGuardadas().then(() => { if (viva) setProntas(true); });
    return () => { viva = false; };
  }, []);
  return prontas;
}
