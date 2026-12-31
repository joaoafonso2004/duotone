import type { ImageRef } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { lerImagem } from '../components/PanoDaPagina';
import { capaGrande, capaGrandePronta, ouvirCapasGrandes, preCarregarCapasGrandes } from '../state/capasGrandes';
import { comCatalogo, garantirCatalogo } from '../state/catalogoDeFaixas';
import { useConnectivity } from '../state/connectivity';
import { depoisDoMovimento } from '../state/fluidez';
import { usePlayer } from '../state/player';
import type { Track } from '../types';

/** Quanto se espera, com a música nova já à vista, até preparar as duas do lado. */
const PREPARAR_DEPOIS_MS = 900;

/**
 * As capas da capa em acrílico do iPhone: a de agora, e a da música seguinte e a da anterior já lidas
 * (31/12, o João: "dar skip ou retroceder também causa lag"). A nova só se começava a ler depois do
 * toque, e entrava atrás do título; com ela pronta, o desenho em que a música muda já a leva.
 *
 * As vizinhas leem-se com tudo parado, e só com o leitor aberto e o acrílico ligado. A mesma imagem é
 * sempre o mesmo objeto, da vizinha até ser a de agora: é por ele que o nativo sabe que já a tem.
 */
export function useCapasDoVidro(ligado: boolean, uri: string | null, chave: string): { atual: ImageRef | null; vizinhas: ImageRef[] } {
  const lidas = useRef(new Map<string, ImageRef>()).current;
  const [, redesenhar] = useState(0);
  const agora = useRef(uri);
  agora.current = uri;

  useEffect(() => {
    if (!ligado) { lidas.clear(); return; }
    if (!uri || lidas.has(uri)) return;
    let vivo = true;
    void lerImagem(uri).then((ref) => {
      if (!vivo || !ref || lidas.has(uri)) return;
      lidas.set(uri, ref);
      redesenhar((n) => n + 1);
    });
    return () => { vivo = false; };
  }, [ligado, uri, lidas]);

  const shuffle = usePlayer((s) => s.shuffle), repetir = usePlayer((s) => s.repeatMode);
  useEffect(() => {
    if (!ligado) return;
    let vivo = true, largar = () => {}, espera: { cancel(): void } | null = null;
    const preparar = () => {
      if (useConnectivity.getState().offline) return;
      const p = usePlayer.getState();
      const faixas = [p.proximaFaixa(), p.faixaAnterior()].filter((t): t is Track => !!t && t.source !== 'podcast');
      void garantirCatalogo(faixas).then(() => {
        if (!vivo) return;
        const mostradas = faixas.map((t) => comCatalogo(t));
        preCarregarCapasGrandes(mostradas);
        const aLer = new Set<string>();
        // A grande quando já cá está. Uma que só existe em pequena lê-se nessa.
        const ler = () => {
          const uris = mostradas.map((t) => capaGrandePronta(t) ?? capaGrande(t)).filter((u): u is string => !!u);
          for (const velha of [...lidas.keys()]) if (velha !== agora.current && !uris.includes(velha)) lidas.delete(velha);
          for (const u of uris) {
            if (lidas.has(u) || aLer.has(u)) continue;
            aLer.add(u);
            void lerImagem(u).then((ref) => {
              if (!vivo || !ref || lidas.has(u)) return;
              lidas.set(u, ref);
              redesenhar((n) => n + 1);
            });
          }
        };
        ler();
        largar = ouvirCapasGrandes(ler);
      }).catch(() => {});
    };
    const t = setTimeout(() => { espera = depoisDoMovimento(preparar); }, PREPARAR_DEPOIS_MS);
    return () => { vivo = false; clearTimeout(t); espera?.cancel(); largar(); };
  }, [ligado, chave, shuffle, repetir, lidas]);

  if (!ligado) return NENHUMA;
  const vizinhas: ImageRef[] = [];
  for (const [u, ref] of lidas) if (u !== uri) vizinhas.push(ref);
  return { atual: (uri && lidas.get(uri)) || null, vizinhas };
}
const NENHUMA: { atual: null; vizinhas: ImageRef[] } = { atual: null, vizinhas: [] };
