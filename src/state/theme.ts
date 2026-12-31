import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { lerCelulasDaCapa } from '../lib/celulasDaCapa';
import { misturar, misturarTemas, temaDaCapa } from '../lib/corDaCapa';
import { paletaDaSala, type PaletaDaSala } from '../lib/salaDoPalco';
import { TECIDO_NEUTRO } from '../lib/seda';

/**
 * O acento da app: ou é o metal do símbolo, ou é a capa que manda.
 *
 * Havia oito cores fixas à escolha. Saíram todas: uma paleta de arco-íris não
 * é identidade nenhuma, e nenhuma delas dizia o que a app é. Ficam dois modos
 * -- o steel, que é a cor do próprio símbolo, e o `cover`, que segue a capa
 * do que está a tocar.
 *
 * A forma do `AccentTheme` não mudou de propósito: são vinte e sete sítios a
 * ler `theme.color`, `theme.soft` e `theme.gradient`, e nenhum deles precisa
 * de saber de onde a cor veio.
 */

export type { ThemeMode, AccentColorName, AccentTheme } from '../lib/modoDoTema';
export { STEEL, modoGuardado } from '../lib/modoDoTema';

import { modoGuardado, STEEL, type AccentTheme, type ThemeMode } from '../lib/modoDoTema';

const CHAVE = 'pref:accentTheme';

/** Duração da passagem de uma cor para a outra. */
const TRANSICAO_MS = 380;
/** Dez passos em 380 ms mantêm a passagem visível sem obrigar todos os
 * consumidores do tema a redesenhar 14 vezes por mudança de faixa. */
const PASSOS = 10;

interface ThemeState {
  mode: ThemeMode;
  theme: AccentTheme;
  /** As três cores do tecido dos botões do iPhone (`lib/seda.ts`); no PC é a da Seda do fundo. */
  tecido: PaletaDaSala;
  /** O que a capa actual deu, ou o steel. É o destino da transição. */
  destino: AccentTheme;
  /**
   * As mesmas duas cores para o que fica POR BAIXO do leitor do iPhone (28/12, o aquecimento).
   * Com ele fechado são iguais às de cima, passo a passo. Aberto, ninguém vê a passagem, e cada
   * música redesenhava dez vezes toda a seda e todos os acentos da app: mudam uma vez só, e
   * depois de o ecrã parar. O que se vê com o leitor aberto lê `theme` e `tecido`.
   */
  porTras: AccentTheme;
  tecidoPorTras: PaletaDaSala;
  /** O `destino` de quem não anima a cor e fica por baixo do leitor (31/12: os separadores, as conversas). */
  destinoPorTras: AccentTheme;
  setMode: (mode: ThemeMode) => Promise<void>;
  loadTheme: () => Promise<void>;
  /** Diz qual é a capa a tocar. Sem efeito nenhum fora do modo `cover`. */
  aplicarCapa: (uri: string | null | undefined, porCima?: LeitorPorCima) => Promise<void>;
}

/** O leitor do iPhone: se tapa a app agora, e quem corre o que espera pelo fim do movimento. */
export type LeitorPorCima = { tapa(): boolean; depois(fn: () => void): unknown };

/**
 * A cor lida de cada capa, guardada por endereço.
 *
 * Ler uma capa custa uma descodificação; voltar atrás na fila ou repetir a
 * mesma música não tem de a pagar outra vez. E como a leitura é
 * determinística, o que está em cache é exactamente o que se voltaria a obter.
 */
const lidas = new Map<string, { tema: AccentTheme; tecido: PaletaDaSala }>();
const NEUTRO = { tema: STEEL, tecido: TECIDO_NEUTRO };

/** Cancela a animação a meio quando chega outra capa antes de esta acabar. */
let animacao: ReturnType<typeof setTimeout> | undefined;
/** Distingue pedidos: uma capa lenta não pode pintar por cima de uma recente. */
let pedido = 0;

export const useTheme = create<ThemeState>((set, get) => ({
  mode: 'steel',
  theme: STEEL,
  tecido: TECIDO_NEUTRO,
  destino: STEEL,
  porTras: STEEL,
  tecidoPorTras: TECIDO_NEUTRO,
  destinoPorTras: STEEL,

  setMode: async (mode) => {
    const alvo = mode === 'cover' ? get().destino : STEEL;
    set({ mode, theme: alvo, destino: alvo, porTras: alvo, destinoPorTras: alvo, ...(mode === 'cover' ? {} : { tecido: TECIDO_NEUTRO }) });
    set({ tecidoPorTras: get().tecido });
    await AsyncStorage.setItem(CHAVE, mode);
  },

  loadTheme: async () => {
    const guardado = await AsyncStorage.getItem(CHAVE);
    set({ mode: modoGuardado(guardado), theme: STEEL, tecido: TECIDO_NEUTRO, destino: STEEL, porTras: STEEL, tecidoPorTras: TECIDO_NEUTRO, destinoPorTras: STEEL });
  },

  aplicarCapa: async (uri, porCima) => {
    if (get().mode !== 'cover') return;

    const meu = ++pedido;
    let cores = uri ? lidas.get(uri) : NEUTRO;
    if (!cores) {
      const celulas = await lerCelulasDaCapa(uri!);
      cores = { tema: temaDaCapa(celulas) ?? STEEL, tecido: paletaDaSala(celulas) ?? TECIDO_NEUTRO };
      lidas.set(uri!, cores);
    }
    const { tema: alvo, tecido } = cores;

    // Enquanto se lia esta capa já mudou a música: quem chegou depois manda.
    if (meu !== pedido || get().mode !== 'cover') return;

    const partida = get().theme, tecidoAntes = get().tecido;
    set({ destino: alvo });
    // O que está por baixo do leitor muda de uma vez, quando nada se mexer. Fechado entretanto,
    // é só a última cor que falta, e a música seguinte cancela esta (`pedido`).
    let deUmaVez = false;
    const atras = (theme: AccentTheme, cor: PaletaDaSala) => {
      if (!deUmaVez && !porCima?.tapa()) return { porTras: theme, tecidoPorTras: cor, destinoPorTras: alvo };
      if (!deUmaVez) {
        deUmaVez = true;
        porCima!.depois(() => {
          if (meu === pedido && get().mode === 'cover') set({ porTras: alvo, tecidoPorTras: tecido, destinoPorTras: alvo });
        });
      }
      return {};
    };
    if (partida.color === alvo.color) {
      set({ theme: alvo, tecido, ...atras(alvo, tecido) });
      return;
    }

    // A transição vive aqui e não em cada ecrã: mexer no tema da loja anima os
    // vinte e sete sítios de uma vez, e nenhum deles tem de saber disso. Um
    // salto de cor a cada faixa era o que fazia isto parecer um erro em vez de
    // uma escolha.
    clearTimeout(animacao);
    let passo = 0;
    const andar = () => {
      if (meu !== pedido) return;
      passo++;
      const [cor, pano] = passo >= PASSOS ? [alvo, tecido] : [
        misturarTemas(partida, alvo, passo / PASSOS),
        tecido.map((c, i) => misturar(tecidoAntes[i]!, c, passo / PASSOS)) as unknown as PaletaDaSala,
      ];
      set({ theme: cor, tecido: pano, ...atras(cor, pano) });
      if (passo < PASSOS) animacao = setTimeout(andar, TRANSICAO_MS / PASSOS);
    };
    animacao = setTimeout(andar, TRANSICAO_MS / PASSOS);
  },
}));
