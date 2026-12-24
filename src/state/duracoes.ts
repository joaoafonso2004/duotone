import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { Track } from '../types';
import { usePlayer } from './player';

/**
 * As durações que faltavam nas listas do iPhone (22/12): uma música guardada sem a duração
 * mostrava um buraco no lugar dela. O leitor fica a sabê-la ao tocar, e aqui guarda-se, só no
 * aparelho: não custa um pedido nem uma escrita na base.
 */
const CHAVE = 'duotone:duracoesAprendidas';
/** Quantas se guardam: as mais antigas saem primeiro. */
const MAXIMO = 600;
type Mapa = Record<string, number>;

const useDuracoes = create<{ mapa: Mapa }>(() => ({ mapa: {} }));
let lida = false;

/** Com a duração aprendida, se ainda não a tínhamos. Devolve o mesmo mapa quando nada muda. */
export function aprender(mapa: Mapa, id: string, segundos: number): Mapa {
  if (!Number.isFinite(segundos) || segundos < 5 || mapa[id] === segundos) return mapa;
  const entradas = Object.entries(mapa).filter(([k]) => k !== id);
  return Object.fromEntries([...entradas.slice(-(MAXIMO - 1)), [id, segundos]]);
}

/** Liga-se uma vez, à primeira lista: lê o que está guardado e passa a ouvir o leitor. */
export function ligarDuracoes(): void {
  if (lida) return;
  lida = true;
  void AsyncStorage.getItem(CHAVE).then((texto) => {
    const guardado: unknown = texto ? JSON.parse(texto) : null;
    if (guardado && typeof guardado === 'object') useDuracoes.setState((s) => ({ mapa: { ...(guardado as Mapa), ...s.mapa } }));
  }).catch(() => {});
  usePlayer.subscribe((s, antes) => {
    // Só numa música sem duração, e nunca no instante da troca, em que a duração ainda é a da anterior.
    if (s.durationMs === antes.durationMs || !s.current || s.current !== antes.current || s.current.durationSeconds) return;
    const { mapa } = useDuracoes.getState();
    const novo = aprender(mapa, s.current.sourceId, Math.round(s.durationMs / 1000));
    if (novo === mapa) return;
    useDuracoes.setState({ mapa: novo });
    void AsyncStorage.setItem(CHAVE, JSON.stringify(novo)).catch(() => {});
  });
}

/** A duração a mostrar numa linha (e no leitor, antes do som): a da música, ou a que já se ouviu. */
export function useDuracaoDaLinha(track: Track | null): number | null {
  const aprendida = useDuracoes((s) => (!track || track.durationSeconds ? undefined : s.mapa[track.sourceId]));
  return track?.durationSeconds || aprendida || null;
}
