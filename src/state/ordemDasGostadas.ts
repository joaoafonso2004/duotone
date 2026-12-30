import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { guardarOrdemDasGostadas, lerOrdemDasGostadas } from '../api/ordemDasGostadas';
import { idDaConta } from '../lib/idDaConta';
import { porOrdemPropria } from '../lib/ordemPropria';
import { getOrdemDasGostadas } from '../lib/prefs';
import type { Track } from '../types';
import { useConnectivity } from './connectivity';

/**
 * A ordem "Custom" das Liked Songs (30/12), nas duas plataformas. Ver lib/ordemPropria.ts.
 *
 * Vive no aparelho (abre logo, e sem rede) e relê-se ao entrar nas Liked Songs. **O que
 * custa**: um pedido por entrada, no máximo de 2 em 2 min com o Custom escolhido e um por
 * hora sem ele (só para saber se existe). O pedido leva a data da ordem que cá está, e sem
 * mudança volta vazio: 20 entradas por dia são 20 linhas de log e perto de 0 de egress.
 *
 * Arrumar muda já e manda a lista inteira; com várias seguidas só segue a última. Se
 * falhar, volta à última que o servidor confirmou e o erro sobe para quem avisa.
 */
const RELER_MS = 2 * 60_000;
const RELER_SEM_USAR_MS = 60 * 60_000;
const chaveNoAparelho = (dono: string) => `ordem-das-gostadas:v1:${dono}`;

type Guardada = { chaves: string[] | null; em: string | null };
type Estado = Guardada & {
  dono: string | null;
  /** A tabela existe na base: sem ela o "Custom" não aparece. */
  disponivel: boolean;
};

const VAZIA: Guardada = { chaves: null, em: null };
export const useOrdemDasGostadas = create<Estado>(() => ({ ...VAZIA, dono: null, disponivel: false }));

/** A última que o servidor confirmou: é para ela que uma falha volta. */
let confirmada: Guardada = VAZIA;
let lidoEm = 0;
/** Sobe a cada arrumação: uma leitura ou um pedido mais antigo já não manda. */
let pedida = 0;
let fila: Promise<unknown> = Promise.resolve();
let aAbrir: { dono: string; feito: Promise<void> } | null = null;

function lembrar(dono: string): void {
  const { disponivel } = useOrdemDasGostadas.getState();
  void AsyncStorage.setItem(chaveNoAparelho(dono), JSON.stringify({ ...confirmada, disponivel })).catch(() => {});
}

async function abrirDoAparelho(dono: string): Promise<void> {
  if (useOrdemDasGostadas.getState().dono === dono) return;
  if (aAbrir?.dono !== dono) {
    const feito = (async () => {
      let lida: Guardada = VAZIA;
      let disponivel = false;
      try {
        const g = JSON.parse((await AsyncStorage.getItem(chaveNoAparelho(dono))) ?? 'null');
        if (g && typeof g === 'object') {
          disponivel = g.disponivel === true;
          if (Array.isArray(g.chaves) && typeof g.em === 'string') {
            lida = { chaves: g.chaves.filter((c: unknown) => typeof c === 'string'), em: g.em };
          }
        }
      } catch { /* Um ficheiro estragado: lê-se do servidor. */ }
      pedida++;
      confirmada = lida;
      lidoEm = 0;
      useOrdemDasGostadas.setState({ ...lida, dono, disponivel });
    })();
    aAbrir = { dono, feito };
    void feito.finally(() => { if (aAbrir?.feito === feito) aAbrir = null; });
  }
  await aAbrir!.feito;
}

/** A cópia do aparelho, no arranque: a página já abre com o "Custom" no sítio. Sem pedidos. */
export async function abrirOrdemDasGostadas(): Promise<void> {
  const dono = await idDaConta();
  if (dono) await abrirDoAparelho(dono);
}

/** Ao entrar nas Liked Songs. `emUso`: o Custom está escolhido. */
export async function carregarOrdemDasGostadas({ emUso, forcar = false }: { emUso: boolean; forcar?: boolean }): Promise<void> {
  const dono = await idDaConta();
  if (!dono) return;
  await abrirDoAparelho(dono);
  if (useConnectivity.getState().offline) return;
  if (!forcar && Date.now() - lidoEm < (emUso ? RELER_MS : RELER_SEM_USAR_MS)) return;
  // Marca-se antes de esperar: duas entradas seguidas não fazem dois pedidos.
  lidoEm = Date.now();
  const minha = pedida;
  try {
    const r = await lerOrdemDasGostadas(dono, confirmada.em);
    if (useOrdemDasGostadas.getState().dono !== dono) return;
    if (r === 'sem-tabela') useOrdemDasGostadas.setState({ disponivel: false });
    else {
      useOrdemDasGostadas.setState({ disponivel: true });
      // Arrumou-se entretanto aqui: a resposta é de antes.
      if (r && minha === pedida) { confirmada = r; useOrdemDasGostadas.setState(r); }
    }
    lembrar(dono);
  } catch {
    lidoEm = 0;
  }
}

/** Muda já, e guarda. Rejeita (e volta atrás) se a última arrumação não se guardou. */
export async function arrumarGostadas(chaves: string[]): Promise<void> {
  const { dono } = useOrdemDasGostadas.getState();
  if (!dono) throw new Error('Session expired');
  const minha = ++pedida;
  useOrdemDasGostadas.setState({ chaves });
  const trabalho = fila.catch(() => {}).then(async () => {
    // Já há outra a seguir: é essa que vai, com esta mudança lá dentro.
    if (minha !== pedida) return;
    try {
      const em = await guardarOrdemDasGostadas(dono, chaves);
      if (useOrdemDasGostadas.getState().dono !== dono) return;
      confirmada = { chaves, em };
      if (minha === pedida) useOrdemDasGostadas.setState(confirmada);
      lembrar(dono);
    } catch (e) {
      if (minha !== pedida) return;
      useOrdemDasGostadas.setState(confirmada);
      throw e;
    }
  });
  fila = trabalho;
  return trabalho;
}

/** As gostadas pela ordem com que a página as mostra, quando é a "Custom" (o Play da lateral do PC). */
export async function gostadasPelaOrdemPropria(faixas: Track[]): Promise<Track[]> {
  if (await getOrdemDasGostadas() !== 'custom') return faixas;
  const dono = await idDaConta();
  if (!dono) return faixas;
  await abrirDoAparelho(dono);
  const { disponivel, chaves } = useOrdemDasGostadas.getState();
  return disponivel ? porOrdemPropria(faixas, chaves) : faixas;
}
