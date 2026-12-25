import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { idDaConta } from '../lib/idDaConta';
import { lerLeaderboard, VALIDADE_DA_LEADERBOARD_MS, type Leaderboard, type PeriodoDaLeaderboard, type VistaDaLeaderboard } from '../lib/leaderboard';

type Guardada = { em: number; cru: unknown };
export type EscolhaNaLeaderboard = { amigos: boolean; todos: boolean };

const memoria = new Map<string, Guardada>();
const chaveDe = (conta: string, vista: VistaDaLeaderboard, periodo: PeriodoDaLeaderboard) => `leaderboard:${conta}:${vista}:${periodo}`;

/** A última lista que este aparelho recebeu, mesmo velha: a página abre com ela. */
export async function leaderboardGuardada(vista: VistaDaLeaderboard, periodo: PeriodoDaLeaderboard): Promise<Leaderboard | null> {
  const conta = await idDaConta().catch(() => null);
  if (!conta) return null;
  const onde = chaveDe(conta, vista, periodo);
  if (!memoria.has(onde)) {
    try {
      const g = JSON.parse((await AsyncStorage.getItem(onde)) ?? 'null') as Guardada | null;
      if (g && typeof g.em === 'number' && !memoria.has(onde)) memoria.set(onde, g);
    } catch { /* uma cópia estragada é como não haver */ }
  }
  const g = memoria.get(onde);
  return g ? lerLeaderboard(vista, g.cru) : null;
}

/**
 * Uma lista (`supabase/leaderboard.sql`). Atira se o servidor não responder.
 *
 * Custo (25/12/2026): uma linha de log e 1 a 5 KB por pedido, e nenhum enquanto a cópia
 * tiver menos de 10 minutos. Só se pergunta ao entrar no Social ou na página, sem
 * intervalos: quem abre o Social dez vezes num dia faz no máximo dez pedidos.
 */
export async function lerDaLeaderboard(vista: VistaDaLeaderboard, periodo: PeriodoDaLeaderboard, forcar = false): Promise<Leaderboard> {
  const conta = await idDaConta();
  if (!conta) throw new Error('Your session has expired.');
  const guardada = await leaderboardGuardada(vista, periodo);
  const onde = chaveDe(conta, vista, periodo);
  const idade = Date.now() - (memoria.get(onde)?.em ?? 0);
  if (guardada && !forcar && idade >= 0 && idade < VALIDADE_DA_LEADERBOARD_MS) return guardada;
  const { data, error } = await supabase.rpc('leaderboard', { p_vista: vista, p_periodo: periodo });
  if (error) throw error;
  const lida = lerLeaderboard(vista, data);
  if (!lida) throw new Error('Unexpected answer.');
  const nova: Guardada = { em: Date.now(), cru: data };
  memoria.set(onde, nova);
  void AsyncStorage.setItem(onde, JSON.stringify(nova)).catch(() => {});
  return lida;
}

/** A escolha da pessoa: aparecer aos amigos e a toda a gente. Sem nada, só a lê. `null` sem o SQL corrido. */
export async function escolhaNaLeaderboard(mudar?: Partial<EscolhaNaLeaderboard>): Promise<EscolhaNaLeaderboard | null> {
  const { data, error } = await supabase.rpc('escolha_na_leaderboard', { p_amigos: mudar?.amigos ?? null, p_todos: mudar?.todos ?? null });
  if (error) { if (mudar) throw error; return null; }
  // Quem aparece mudou: as listas guardadas já não valem.
  if (mudar) for (const g of memoria.values()) g.em = 0;
  const r = data as Partial<EscolhaNaLeaderboard> | null;
  return r && typeof r.amigos === 'boolean' && typeof r.todos === 'boolean' ? { amigos: r.amigos, todos: r.todos } : null;
}
