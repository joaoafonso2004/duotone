import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { getLibrary } from '../api/library';
import { misturaDoDia, modosGuardados, type ModoDaMistura } from '../api/descoberta';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { guardarEmSegundoPlano } from '../lib/descarregarFaixa';
import { idDaConta } from '../lib/idDaConta';
import { diaDe, MISTURA_CURTA, MUSICAS_DA_MISTURA, REFAZER_A_CURTA_MS } from '../lib/misturaDoDia';
import type { Track } from '../types';
import { filtroDeExplicitas } from './versoesClean';

/**
 * A Daily mix fora do ecrã que a mostra -- ver `lib/misturaDoDia.ts`.
 *
 * **Não é uma prateleira das recomendações, de propósito.** As prateleiras
 * partilham faixas entre si por uma ordem (`ORDEM_DAS_PRATELEIRAS`), e o
 * `flow` está à frente da Heavy Rotation: calculá-lo no iPhone para esta mix
 * tirava à Heavy Rotation as músicas que as duas têm em comum -- que são quase
 * todas. Aqui vive à parte, e ninguém tira nada a ninguém.
 *
 * Carrega no arranque (`useAquecerSeccoes`, nas duas plataformas) e, com a lista na
 * mão, deixa as primeiras descarregadas em segundo plano.
 *
 * **Aparece logo (8/12, plano da fluidez).** O João: "a daily mix demora sempre a
 * mostrar, sempre que se liga a app". Cada arranque esperava pela abertura, pela
 * biblioteca e pelo `yt_cache` (Supabase) antes de mostrar uma lista que é a
 * mesma o dia todo. Agora a última fica no aparelho (AsyncStorage, por conta) e
 * entra no ecrã ao arrancar, mesmo sem rede (`daCopia`). Sendo de hoje, não se
 * pede nada (um pedido a menos ao Supabase por arranque); sendo de outro dia,
 * mostra-se enquanto a de hoje chega, e troca sem anunciar.
 */

/** A v2 (10/12) leva as mixes de cada modo (o Made for you F3): a de hoje refaz-se já. */
const chaveNoAparelho = (conta: string) => `mistura-do-dia:aparelho:v2:${conta}`;

async function lerDoAparelho(conta: string): Promise<{ dia: number; faixas: Track[]; modos: ModoDaMistura[] } | null> {
  try {
    const texto = await AsyncStorage.getItem(chaveNoAparelho(conta));
    if (!texto) return null;
    const v = JSON.parse(texto) as { dia?: unknown; faixas?: unknown };
    if (typeof v?.dia !== 'number' || !Array.isArray(v.faixas) || v.faixas.length === 0) return null;
    return { dia: v.dia, faixas: v.faixas as Track[], modos: modosGuardados(v) };
  } catch {
    return null;
  }
}

function guardarNoAparelho(conta: string, dia: number, faixas: Track[], modos: ModoDaMistura[]): void {
  AsyncStorage.setItem(chaveNoAparelho(conta), JSON.stringify({ dia, faixas, modos })).catch(() => {});
}

type Estado = 'vazio' | 'a-carregar' | 'pronto';

type MisturaDoDia = {
  faixas: Track[];
  /**
   * Uma mix por modo de escuta (10/12, o Made for you F3): vazia com menos de dois
   * modos, e aí o Made for you mostra a Daily mix de sempre.
   */
  modos: ModoDaMistura[];
  estado: Estado;
  /** O dia (`diaDe`) das `faixas`: a de outro dia mostra-se, mas refaz-se. */
  dia: number | null;
  /** A cópia do aparelho, sem rede: no arranque, antes de tudo o resto. */
  daCopia: () => Promise<void>;
  /** Sem `forcar` não faz nada se já estiver pronta ou a carregar. */
  carregar: (forcar?: boolean) => Promise<void>;
  limpar: () => void;
};

let emCurso: Promise<void> | null = null;
let geracao = 0;
/** As primeiras já foram mandadas descarregar neste arranque. */
let guardouEmSegundoPlano = false;
/** Quando se fez a que está à vista: uma curta (a rede falhou a meio) refaz-se passada uma hora. */
let feitaEm = 0;

export const useMisturaDoDia = create<MisturaDoDia>((set, get) => ({
  faixas: [],
  modos: [],
  estado: 'vazio',
  dia: null,

  daCopia: async () => {
    if (get().faixas.length > 0) return;
    const esta = geracao;
    const conta = await idDaConta().catch(() => null);
    const copia = conta ? await lerDoAparelho(conta) : null;
    if (!copia || esta !== geracao || get().faixas.length > 0) return;
    set({ faixas: copia.faixas, modos: copia.modos, dia: copia.dia, estado: copia.dia === diaDe() ? 'pronto' : 'a-carregar' });
  },

  carregar: async (forcar = false) => {
    if (emCurso) return emCurso;
    const curta = get().faixas.length < MISTURA_CURTA && Date.now() - feitaEm > REFAZER_A_CURTA_MS;
    if (!forcar && get().estado === 'pronto' && get().dia === diaDe() && !curta) {
      // A de hoje veio do aparelho: as primeiras descarregam-se como sempre.
      if (!guardouEmSegundoPlano) { guardouEmSegundoPlano = true; void guardarEmSegundoPlano(get().faixas); }
      return;
    }
    const esta = geracao;
    // Com uma lista no ecrã, refazer não se anuncia: era esse anúncio o pisca.
    if (get().faixas.length === 0) set({ estado: 'a-carregar' });

    const trabalho = (async () => {
      try {
        const biblioteca = await lerFaixas(getLibrary).catch(() => [] as Track[]);
        // "Allow explicit content" desligado (1/12): sem as explícitas que se sabem.
        const semExplicitas = await filtroDeExplicitas();
        const dia = diaDe();
        const lidas = await misturaDoDia(MUSICAS_DA_MISTURA, biblioteca, forcar);
        const faixas = semExplicitas(lidas.faixas);
        const modos = lidas.modos.map((m) => ({ ...m, faixas: semExplicitas(m.faixas) })).filter((m) => m.faixas.length > 0);
        if (esta !== geracao) return;
        // Vazia (sem rede, por exemplo) não tira a que está no ecrã.
        // Nem fica como a de hoje (24/12): era assim que um arranque sem rede deixava o
        // dia inteiro sem Daily mix. Volta a tentar-se ao voltar a rede ou à app.
        if (faixas.length === 0) { set({ estado: 'pronto' }); return; }
        feitaEm = Date.now();
        set({ faixas, modos: modos.length >= 2 ? modos : [], estado: 'pronto', dia });
        guardouEmSegundoPlano = true;
        void guardarEmSegundoPlano(faixas);
        const conta = faixas.length ? await idDaConta().catch(() => null) : null;
        if (conta && esta === geracao) guardarNoAparelho(conta, dia, faixas, modos.length >= 2 ? modos : []);
      } catch {
        if (esta === geracao) set({ estado: 'pronto' });
      }
    })();
    emCurso = trabalho;
    try {
      await trabalho;
    } finally {
      if (emCurso === trabalho) emCurso = null;
    }
  },

  limpar: () => {
    geracao++;
    emCurso = null;
    guardouEmSegundoPlano = false;
    feitaEm = 0;
    set({ faixas: [], modos: [], estado: 'vazio', dia: null });
  },
}));
