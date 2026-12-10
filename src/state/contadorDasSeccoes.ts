import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { aoRegistar } from '../lib/eventos';
import type { SecaoDaHome } from '../lib/aparencia';
import { esquecer, ordemAprendida, somar, type Contador, type Contadores } from '../lib/ordemDaHome';
import { SEMENTE_DA_SESSAO } from '../lib/sessao';

/**
 * O contador das secções da Home (10/12, a Home A; o plano, parte 4.4): quantas vezes
 * cada secção se viu, se tocou, se guardou dela e se saltou, no aparelho e por conta.
 * Aprende com os mesmos `recomendacao_*` que já se registavam (pela superfície), que não
 * vão ao servidor: zero pedidos. A ordem que sai daqui decide-se uma vez por abertura.
 */

const CHAVE = (conta: string) => `contador-das-seccoes:v1:${conta}`;

/** De que secção é cada superfície das recomendações (`lib/contextoDaDescoberta.ts`). */
export const SECCAO_DA_SUPERFICIE: Readonly<Record<string, SecaoDaHome>> = {
  rare_finds: 'raros',
  friends_favourites: 'amigos',
  listen_again: 'ouvirDeNovo',
  heavy_rotation: 'maisTocadas',
  forgotten_favourites: 'esquecidas',
  style_mix: 'estilos',
  artist_mix: 'estilos',
  genre_mix: 'estilos',
  decade_mix: 'decadas',
  artist_radio: 'radios',
  picked_for_today: 'escolhidas',
  more_like: 'maisComo',
  start_listening: 'comecar',
};

/** A forma de cada secção: duas da mesma forma nunca ficam seguidas. */
export const FORMA_DA_SECCAO: Readonly<Record<SecaoDaHome, string>> = {
  voltar: 'grelha', misturaDoDia: 'mistura', lancamentos: 'albuns', descobrir: 'linhas', raros: 'soltas',
  escolhidas: 'soltas', maisComo: 'soltas', amigos: 'soltas',
  radios: 'radio', comecar: 'linhas', albuns: 'albuns', estilos: 'mistura', decadas: 'mistura',
  artistas: 'circulos', ouvirDeNovo: 'largas', maisTocadas: 'largas', esquecidas: 'largas',
};

const CAMPO_DO_EVENTO: Readonly<Record<string, keyof Contador>> = {
  recomendacao_tocada: 'tocadas',
  recomendacao_guardada: 'guardadas',
  recomendacao_saltada: 'saltadas',
};

type Estado = { contadores: Contadores; carregado: boolean };
export const useContadorDasSeccoes = create<Estado>(() => ({ contadores: { em: Date.now(), porSeccao: {} }, carregado: false }));

let conta: string | null = null;
let paraGuardar: ReturnType<typeof setTimeout> | undefined;
/** As que já contaram como vistas nesta abertura: uma vez por abertura cada. */
const vistasNestaAbertura = new Set<string>();
/** A ordem desta abertura, depois de decidida: não muda enquanto a app está aberta. */
let ordemDaAbertura: SecaoDaHome[] | null = null;

function guardarDepois(): void {
  clearTimeout(paraGuardar);
  paraGuardar = setTimeout(() => {
    if (!conta) return;
    AsyncStorage.setItem(CHAVE(conta), JSON.stringify(useContadorDasSeccoes.getState().contadores)).catch(() => {});
  }, 2000);
}

/** Soma um acontecimento a uma secção (os álbuns e os artistas, que abrem páginas, contam o toque aqui). */
export function contar(seccao: SecaoDaHome, campo: keyof Contador): void {
  if (!conta) return;
  useContadorDasSeccoes.setState((s) => ({ contadores: somar(s.contadores, seccao, campo, Date.now()) }));
  guardarDepois();
}

/** Uma secção chegou ao ecrã com o que mostrar. */
export function marcarVista(seccao: SecaoDaHome): void {
  if (vistasNestaAbertura.has(seccao)) return;
  vistasNestaAbertura.add(seccao);
  contar(seccao, 'mostradas');
}

/**
 * As `secoes` (pela ordem de origem) na ordem desta abertura. Antes de os contadores se
 * lerem, a de origem; depois, a aprendida, decidida uma vez e guardada até a app fechar
 * (uma secção que chega ou se esconde entra pela posição que já tinha, sem baralhar).
 */
export function ordenarParaEstaAbertura(secoes: readonly SecaoDaHome[]): SecaoDaHome[] {
  const { carregado, contadores } = useContadorDasSeccoes.getState();
  if (!carregado) return [...secoes];
  if (!ordemDaAbertura || secoes.some((s) => !ordemDaAbertura!.includes(s))) {
    const novas = secoes.filter((s) => !ordemDaAbertura?.includes(s));
    ordemDaAbertura = ordemDaAbertura
      ? [...ordemDaAbertura, ...novas]
      : ordemAprendida(secoes, esquecer(contadores, Date.now()), SEMENTE_DA_SESSAO, (s) => FORMA_DA_SECCAO[s] ?? s);
  }
  const lugar = new Map(ordemDaAbertura.map((s, i) => [s, i]));
  return [...secoes].sort((a, b) => (lugar.get(a) ?? 0) - (lugar.get(b) ?? 0));
}

/** Liga o contador à conta: lê o guardado e ouve os eventos. Devolve o `parar`. */
export function iniciarContadorDasSeccoes(userId: string): () => void {
  conta = userId;
  let vivo = true;
  AsyncStorage.getItem(CHAVE(userId))
    .then((txt) => {
      if (!vivo) return;
      const lido = txt ? JSON.parse(txt) as Partial<Contadores> : null;
      const ok = lido && typeof lido.em === 'number' && lido.porSeccao && typeof lido.porSeccao === 'object';
      useContadorDasSeccoes.setState((s) => ({
        // O que se contou enquanto se lia soma-se ao lido.
        contadores: ok ? juntar(lido as Contadores, s.contadores) : s.contadores,
        carregado: true,
      }));
    })
    .catch(() => { if (vivo) useContadorDasSeccoes.setState({ carregado: true }); });
  const parar = aoRegistar((nome, dados) => {
    const campo = CAMPO_DO_EVENTO[nome];
    const seccao = typeof dados.superficie === 'string' ? SECCAO_DA_SUPERFICIE[dados.superficie] : undefined;
    if (campo && seccao) contar(seccao, campo);
  });
  return () => {
    vivo = false;
    parar();
    clearTimeout(paraGuardar);
    conta = null;
    ordemDaAbertura = null;
    vistasNestaAbertura.clear();
    useContadorDasSeccoes.setState({ contadores: { em: Date.now(), porSeccao: {} }, carregado: false });
  };
}

function juntar(a: Contadores, b: Contadores): Contadores {
  const agora = Date.now();
  const x = esquecer(a, agora);
  const y = esquecer(b, agora);
  const porSeccao = { ...x.porSeccao };
  for (const [s, v] of Object.entries(y.porSeccao)) {
    const w = porSeccao[s];
    porSeccao[s] = w ? { mostradas: w.mostradas + v.mostradas, tocadas: w.tocadas + v.tocadas, guardadas: w.guardadas + v.guardadas, saltadas: w.saltadas + v.saltadas } : v;
  }
  return { em: agora, porSeccao };
}
