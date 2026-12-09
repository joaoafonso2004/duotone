import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { chaveDaCartaDaFaixa, lerVistasGuardadas, MAXIMO_DE_VISTAS, POUCAS_POR_VER_AO_ABRIR } from '../lib/feedDescobrir';
import type { Track } from '../types';
import { aoChegaremAsDescobertas, refrescarDescobertas } from './recomendacoes';

/**
 * As cartas do Discover que já estiveram à frente, lembradas entre aberturas da app
 * (10/12, o João: "sempre que reinicio a app, volta o mesmo feed ao Discover ... Isto
 * é gravíssimo"). Eram só da sessão: ao reabrir, o feed recomeçava nas mesmas.
 *
 * - No aparelho e por conta (`duotone:descobrir:vistas:<id>`), 30 dias, até 800.
 * - A ordem do `Set` é a de quando se viram (a mais antiga primeiro): as vistas vão
 *   para o fim do feed por essa ordem (`naoVistasPrimeiro`).
 * - Ao abrir a app, se das descobertas do dia já quase não há por ver, vêm outras
 *   por trás, uma vez (`refrescarDescobertas`, o mesmo do puxar para refrescar).
 *   Custo: uma descoberta nova (as pesquisas dela) só depois de as do dia se terem
 *   visto; quem não abre o Discover não gasta nada.
 */
const vistas = new Set<string>();
const quando = new Map<string, number>();

export const useVistasDoDescobrir = create<{ lidas: boolean }>(() => ({ lidas: false }));

/** O conjunto das vistas (o mesmo objeto sempre: os ecrãs guardam-no). */
export function vistasDoDescobrir(): Set<string> {
  return vistas;
}

const CHAVE = (id: string) => `duotone:descobrir:vistas:${id}`;
let guardar: (() => void) | null = null;
let paraGuardar: ReturnType<typeof setTimeout> | undefined;

function por(chave: string, em: number): void {
  vistas.delete(chave);
  vistas.add(chave);
  quando.set(chave, em);
}

/** Uma carta que esteve à frente: passa a ser a vista mais recente. */
export function marcarVista(chave: string): void {
  por(chave, Date.now());
  while (vistas.size > MAXIMO_DE_VISTAS) {
    const velha = vistas.values().next().value as string;
    vistas.delete(velha);
    quando.delete(velha);
  }
  clearTimeout(paraGuardar);
  paraGuardar = setTimeout(() => guardar?.(), 2000);
}

export function iniciarVistasDoDescobrir(userId: string): () => void {
  let vivo = true;
  vistas.clear();
  quando.clear();
  useVistasDoDescobrir.setState({ lidas: false });
  guardar = () => {
    const tudo: Record<string, number> = {};
    for (const k of vistas) tudo[k] = quando.get(k) ?? Date.now();
    void AsyncStorage.setItem(CHAVE(userId), JSON.stringify(tudo)).catch(() => {});
  };
  void AsyncStorage.getItem(CHAVE(userId)).then((texto) => {
    if (!vivo) return;
    let guardadas: [string, number][] = [];
    try { guardadas = lerVistasGuardadas(texto ? JSON.parse(texto) : null, Date.now()); } catch { /* partida: como vazia */ }
    // As que se viram enquanto se lia ficam como as mais recentes.
    const entretanto = [...vistas].map((k): [string, number] => [k, quando.get(k) ?? Date.now()]);
    vistas.clear();
    quando.clear();
    for (const [k, em] of [...guardadas, ...entretanto]) por(k, em);
  }).catch(() => {}).finally(() => {
    if (vivo) useVistasDoDescobrir.setState({ lidas: true });
  });

  // Uma vez por abertura, com as descobertas que a rede trouxe e as vistas já lidas.
  let decidido = false;
  let pararDeEsperar: (() => void) | null = null;
  const decidir = (faixas: Track[]) => {
    if (!vivo || decidido) return;
    decidido = true;
    const porVer = faixas.filter((t) => !vistas.has(chaveDaCartaDaFaixa(t))).length;
    // Só se já se viu alguma: uma lista curta e toda por ver não se troca.
    if (porVer < POUCAS_POR_VER_AO_ABRIR && porVer < faixas.length) void refrescarDescobertas(vistas);
  };
  const largar = aoChegaremAsDescobertas((faixas) => {
    if (!vivo || decidido) return;
    if (useVistasDoDescobrir.getState().lidas) { decidir(faixas); return; }
    pararDeEsperar?.();
    pararDeEsperar = useVistasDoDescobrir.subscribe((s) => {
      if (!s.lidas) return;
      pararDeEsperar?.();
      pararDeEsperar = null;
      decidir(faixas);
    });
  });

  return () => {
    vivo = false;
    largar();
    pararDeEsperar?.();
    clearTimeout(paraGuardar);
    guardar?.();
    guardar = null;
    vistas.clear();
    quando.clear();
    useVistasDoDescobrir.setState({ lidas: false });
  };
}
