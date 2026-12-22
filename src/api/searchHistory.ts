import { supabase } from '../lib/supabase';
import { idDaConta } from '../lib/idDaConta';
import {
  addSearchHistoryEntry as addLocal,
  clearSearchHistory as clearLocal,
  getSearchHistory as getLocal,
  removeSearchHistoryEntry as removeLocal,
} from '../lib/prefs';
import { agruparPesquisas } from '../lib/pesquisasRecentes';

/**
 * Pesquisas recentes ligadas à CONTA (Supabase), com fallback LOCAL.
 *
 * Antes eram só locais (AsyncStorage), por isso perdiam-se ao reinstalar a
 * app. Agora guardam-se por utilizador no Supabase (tabela `search_history`,
 * ver supabase/search-history.sql) e sobrevivem a logout/login, reinstalações
 * e sincronizam entre dispositivos. Se o SQL ainda não foi corrido (a tabela
 * não existe) ou não há rede, cai automaticamente no armazenamento local — a
 * funcionalidade nunca deixa de funcionar.
 */

const MAX = 10;
/** Lêem-se mais do que as que se mostram: os pedaços de antes de 20/12 saem (`agruparPesquisas`). */
const LIDAS = 20;
/** O que cada pesquisa mostrada esconde, da última leitura: tirar uma tira as parecidas. */
let escondidas = new Map<string, string[]>();

export async function getSearchHistory(): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from('search_history')
      .select('query')
      .order('searched_at', { ascending: false })
      .limit(LIDAS);
    if (error) throw error;
    const grupos = agruparPesquisas((data ?? []).map((r: any) => r.query as string));
    escondidas = new Map(grupos.map((g) => [g.mostrada, g.escondidas]));
    return grupos.map((g) => g.mostrada).slice(0, MAX);
  } catch {
    return getLocal();
  }
}

export async function addSearchHistoryEntry(query: string): Promise<string[]> {
  const q = query.trim();
  if (!q) return getSearchHistory();

  // Mantém sempre uma cópia local (backup + funciona sem o SQL corrido).
  addLocal(q).catch(() => {});

  try {
    // Sem ir ao Auth (14/12): cada pesquisa era um pedido a mais, e duas linhas de log.
    const uid = await idDaConta();
    if (uid) {
      await supabase
        .from('search_history')
        .upsert(
          { user_id: uid, query: q, searched_at: new Date().toISOString() },
          { onConflict: 'user_id,query' }
        );
    }
  } catch {
    // sem conta/rede/tabela — a cópia local já ficou guardada
  }
  return getSearchHistory();
}

/**
 * Tira UMA pesquisa (a segurar na etiqueta, 22/12), com as parecidas que ela esconde: da conta
 * e da cópia local. Um pedido por toque, e só quando se carrega.
 */
export async function removeSearchHistoryEntry(query: string): Promise<void> {
  const q = query.trim();
  if (!q) return;
  const todas = [q, ...(escondidas.get(q) ?? [])];
  void (async () => { for (const x of todas) await removeLocal(x); })().catch(() => {});
  try {
    const uid = await idDaConta();
    if (uid) await supabase.from('search_history').delete().eq('user_id', uid).in('query', todas);
  } catch {
    // sem conta/rede/tabela -- já saiu da lista e da cópia local
  }
}

export async function clearSearchHistory(): Promise<void> {
  clearLocal().catch(() => {});
  try {
    // Sem ir ao Auth (14/12): cada pesquisa era um pedido a mais, e duas linhas de log.
    const uid = await idDaConta();
    if (uid) await supabase.from('search_history').delete().eq('user_id', uid);
  } catch {
    // ignorar
  }
}
