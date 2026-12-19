import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { idsDasPlaylistsAcessiveis } from '../api/playlists';
import { getAtalhosDaLateral, setAtalhosDaLateral } from '../lib/prefs';
import { CHAVE_DO_DONO } from '../lib/prefsFusao';
import { useAuth } from './auth';
import {
  chaveDoAtalho, fixar as fixarNaLista, lerAtalhos, mover as moverNaLista, tirar as tirarDaLista, type Atalho,
} from '../lib/atalhosDaLateral';

/**
 * Os atalhos da lateral do PC em memória -- as regras vivem em
 * `lib/atalhosDaLateral.ts`. Cada mudança escreve logo no disco (e daí para a
 * conta, pelo `prefsSync`), pela ordem em que aconteceu.
 */
type Atalhos = {
  lista: Atalho[];
  carregados: boolean;
  carregar: () => Promise<void>;
  /** Devolve `false` quando a lista está cheia. */
  fixar: (a: Atalho) => boolean;
  tirar: (chave: string) => void;
  confirmarPlaylists: (conta: string, idsDaLista: readonly string[], atual: () => boolean) => Promise<void>;
  mover: (chave: string, passo: number) => void;
  alternar: (a: Atalho) => boolean;
  esquecer: () => void;
};

let gravacao: Promise<void> = Promise.resolve();
let geracao = 0;
const gravar = (lista: Atalho[], atual: () => boolean = () => true) => {
  const gravacaoDaGeracao = geracao;
  gravacao = gravacao.then(() => {
    if (gravacaoDaGeracao === geracao && atual()) return setAtalhosDaLateral(lista);
  }).catch(() => {});
};

export const useAtalhosDaLateral = create<Atalhos>((set, get) => ({
  lista: [],
  carregados: false,
  carregar: async () => {
    const atual = geracao;
    const lista = lerAtalhos(await getAtalhosDaLateral());
    if (atual === geracao) set({ lista, carregados: true });
  },
  fixar: (a) => {
    const { lista, cheia } = fixarNaLista(get().lista, a);
    if (cheia) return false;
    set({ lista });
    gravar(lista);
    return true;
  },
  tirar: (chave) => {
    const antes = get().lista;
    const lista = tirarDaLista(antes, chave);
    if (lista.length === antes.length) return;
    set({ lista });
    gravar(lista);
  },
  confirmarPlaylists: async (conta, idsDaLista, atual) => {
    const ids = new Set(idsDaLista);
    const suspeitas = get().lista.filter((a): a is Extract<Atalho, { tipo: 'playlist' }> =>
      a.tipo === 'playlist' && !ids.has(a.id));
    if (!suspeitas.length) return;
    const daGeracao = geracao;
    try {
      if (await AsyncStorage.getItem(CHAVE_DO_DONO) !== conta || daGeracao !== geracao || !atual()) return;
      const acessiveis = await idsDasPlaylistsAcessiveis(suspeitas.map((a) => a.id), conta);
      if (!acessiveis || daGeracao !== geracao || !atual()) return;
      const indisponiveis = new Set<Atalho>(suspeitas.filter((a) => !acessiveis.has(a.id)));
      const antes = get().lista;
      const lista = antes.filter((a) => !indisponiveis.has(a));
      if (lista.length === antes.length) return;
      set({ lista });
      gravar(lista, () => useAuth.getState().session?.user.id === conta);
    } catch { /* uma falha de leitura deixa todos os atalhos onde estão */ }
  },
  mover: (chave, passo) => {
    const lista = moverNaLista(get().lista, chave, passo);
    set({ lista });
    gravar(lista);
  },
  alternar: (a) => {
    const k = chaveDoAtalho(a);
    if (get().lista.some((x) => chaveDoAtalho(x) === k)) { get().tirar(k); return true; }
    return get().fixar(a);
  },
  esquecer: () => {
    geracao++;
    set({ lista: [], carregados: false });
  },
}));
