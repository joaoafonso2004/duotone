import type { View } from 'react-native';
import type { FormaDoQuadrado, Retangulo } from '../lib/vooDoQuadrado';

/** Que capa a página que abre tem no topo (ficou dos voos; quem chama ainda o diz). */
export type DestinoDaCapa = 'centro' | 'larga' | 'titulo';

/**
 * A medida de uma vista, já (25/11): a nova arquitetura dá o `getBoundingClientRect`
 * síncrono, em coordenadas da janela. O `measureInWindow` é uma ida e volta ao
 * nativo. `undefined` = este binário não o tem: medir à moda antiga.
 */
export function medirJa(no: View | null): Retangulo | null | undefined {
  const medir = (no as unknown as { getBoundingClientRect?: () => { x: number; y: number; width: number; height: number } } | null)?.getBoundingClientRect;
  if (!no || typeof medir !== 'function') return undefined;
  try {
    const r = medir.call(no);
    return r.width > 0 && r.height > 0 ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
  } catch {
    return undefined;
  }
}

/** Mede uma vista no ecrã; `null` se já não estiver montada ou não tiver tamanho. */
export function medirNoEcra(no: View | null): Promise<Retangulo | null> {
  const ja = medirJa(no);
  if (ja !== undefined) return Promise.resolve(ja);
  return new Promise((resolve) => {
    if (!no) { resolve(null); return; }
    try {
      no.measureInWindow((x, y, width, height) => resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
    } catch { resolve(null); }
  });
}

/**
 * Tocar num cartão que abre uma página (uma playlist, uma pasta, uma mistura, um
 * artista, um álbum): navega JÁ, no próprio toque, e a página entra com o deslizar
 * nativo do iOS, como no Spotify (8/12, o plano da fluidez).
 *
 * Até 8/12 a capa voava do cartão para o topo da página e a navegação só começava
 * quando a cor tapava o ecrã (`lib/vooDoQuadrado.ts` conta porque saiu). O cartão
 * e as capas continuam nos argumentos porque quem chama já os tem; não se medem.
 */
export function entrarPeloQuadrado(_no: View | null, opcoes: {
  forma?: FormaDoQuadrado;
  raio?: number;
  capas?: readonly (string | null | undefined)[];
  destino: DestinoDaCapa;
  navegar: () => void;
}): void {
  opcoes.navegar();
}
