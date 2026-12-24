import { create } from 'zustand';
import { getLibraryKeys } from '../api/library';
import type { Track } from '../types';
import { ajustarGostada, esquecerBiblioteca } from '../lib/cacheDaBiblioteca';

/**
 * Que faixas é que já estão guardadas, em memória.
 *
 * Existe para as listas poderem marcar "já a tens" sem uma ida ao servidor
 * por linha: pesquisas devolvem 20 resultados e o `checkIsSaved` é um par de
 * queries por faixa. O `getLibraryKeys` traz o conjunto todo num pedido.
 *
 * As chaves são `source:sourceId` e não ids da BD: resultados de pesquisa vêm
 * do YouTube e ainda não existem na tabela `tracks`.
 */

export function savedKey(t: Pick<Track, 'source' | 'sourceId'>): string {
  return `${t.source}:${t.sourceId}`;
}

interface SavedState {
  keys: Set<string>;
  loaded: boolean;
  /** Recarrega do servidor. Barato (um pedido) e idempotente. */
  refresh: () => Promise<void>;
  /** Atualização otimista, para o coração responder no instante do toque em
   * vez de esperar pelo servidor. */
  markSaved: (track: Pick<Track, 'source' | 'sourceId'> & Partial<Track>, saved: boolean) => void;
  isSaved: (track: Pick<Track, 'source' | 'sourceId'>) => boolean;
  /**
   * Esquece tudo -- ao mudar de conta (App.tsx). As guardadas de quem sai não
   * são de quem entra, e o `loaded` também decide o questionário da primeira
   * vez (state/boasVindas.ts): com as dez guardadas da conta anterior, uma conta
   * nova no mesmo aparelho era dada como "já usa a app" e nunca o via.
   */
  limpar: () => void;
}

/**
 * As que se guardaram ou tiraram há pouco (24/12): uma leitura que já ia a caminho não
 * as conhece, e apagava o coração acabado de acender.
 */
const mexidas = new Map<string, { guardada: boolean; em: number }>();
const LEITURA_ATRASADA_MS = 15_000;

function comAsMexidas(keys: Set<string>, desde: number): Set<string> {
  for (const [key, m] of mexidas) {
    if (m.em < desde - LEITURA_ATRASADA_MS) { mexidas.delete(key); continue; }
    if (m.guardada) keys.add(key); else keys.delete(key);
  }
  return keys;
}

export const useSaved = create<SavedState>()((set, get) => ({
  keys: new Set(),
  loaded: false,

  refresh: async () => {
    try {
      const desde = Date.now();
      const keys = comAsMexidas(new Set(await getLibraryKeys()), desde);
      set((s) => s.loaded && keys.size === s.keys.size && Array.from(keys).every((key) => s.keys.has(key))
        ? s : { keys, loaded: true });
    } catch {
      // Sem rede ou sessão expirada: fica o que já se sabia. Marcar tudo como
      // não guardado seria pior — o utilizador via corações a apagar-se.
    }
  },

  markSaved: (track, saved) => {
    // A biblioteca mudou: a lista guardada deixou de ser verdade. Isto é o
    // sítio porque TODOS os caminhos de guardar/tirar passam por aqui -- é a
    // regra que já existia para os corações se acenderem. Com a faixa inteira
    // na mão, muda-se a lista em vez de a reler toda (27/9, `ajustarGostada`).
    if (typeof track.title === 'string') ajustarGostada(track as Track, saved);
    else esquecerBiblioteca();
    const key = savedKey(track);
    mexidas.set(key, { guardada: saved, em: Date.now() });
    set((s) => {
      if (s.keys.has(key) === saved) return s;
      // Set novo, não mutado: o zustand compara por referência.
      const keys = new Set(s.keys);
      if (saved) keys.add(key);
      else keys.delete(key);
      return { keys };
    });
  },

  isSaved: (track) => get().keys.has(savedKey(track)),

  limpar: () => { mexidas.clear(); set({ keys: new Set(), loaded: false }); },
}));
