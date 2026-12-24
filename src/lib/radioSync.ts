import { useEffect } from 'react';
import { usePlayer } from '../state/player';
import { useConnectivity } from '../state/connectivity';

/**
 * Quando se volta a pedir um lote que falhou (24/12). Pedia-se uma vez por música: com
 * a rede má nesse instante, a fila acabava e a música parava, com o Radio ligado. Só
 * corre enquanto a fila estiver curta e a música a tocar, e recomeça a cada música.
 */
export const ESPERAS_DO_RADIO_MS = [15_000, 45_000, 120_000, 300_000, 600_000] as const;

/**
 * Mantém a fila abastecida enquanto se ouve.
 *
 * Sem isto o rádio só arrancava no `next()`, já com a fila vazia — e como ir
 * buscar as faixas é uma ida à rede, ficava um silêncio entre a última faixa
 * e a primeira do rádio. Assim, mal a fila fica sem nada por tocar, as faixas
 * seguintes já estão lá (e o Smart Cache até as pré-descarrega).
 */
export function useAutoplayRadio(): void {
  const currentId = usePlayer((s) => s.current?.sourceId);
  const queueIndex = usePlayer((s) => s.queueIndex);
  const queueLength = usePlayer((s) => s.queue.length);
  const autoplayRadio = usePlayer((s) => s.autoplayRadio);
  const radioMode = usePlayer((s) => s.radioMode);
  const radioStopped = usePlayer((s) => s.radioStopped);
  const repeatMode = usePlayer((s) => s.repeatMode);
  const aTocar = usePlayer((s) => s.isPlaying);
  // A rede voltou: pede-se já, sem esperar pela próxima música.
  const offline = useConnectivity((s) => s.offline);

  useEffect(() => {
    let vivo = true;
    let espera: ReturnType<typeof setTimeout> | null = null;
    const pedir = async (vez: number) => {
      const chegou = await usePlayer.getState().extendQueueWithRadio();
      if (!vivo || chegou || vez >= ESPERAS_DO_RADIO_MS.length) return;
      const s = usePlayer.getState();
      if (!s.isPlaying || useConnectivity.getState().offline || !s.faltaRadio()) return;
      espera = setTimeout(() => { espera = null; void pedir(vez + 1); }, ESPERAS_DO_RADIO_MS[vez]);
    };
    void pedir(0);
    return () => { vivo = false; if (espera) clearTimeout(espera); };
  }, [currentId, queueIndex, queueLength, autoplayRadio, radioMode, radioStopped, repeatMode, aTocar, offline]);
}
