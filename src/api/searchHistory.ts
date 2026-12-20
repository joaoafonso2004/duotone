import { supabase } from '../lib/supabase';
import { idDaConta } from '../lib/idDaConta';
import {
  addSearchHistoryEntry as addLocal,
  clearSearchHistory as clearLocal,
  getSearchHistory as getLocal,
  removeSearchHistoryEntry as removeLocal,
} from '../lib/prefs';
import { semPedacos } from '../lib/pesquisasRecentes';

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
/** Lêem-se mais do que as que se mostram: os pedaços de antes de 20/12 saem (`semPedacos`). */
const LIDAS = 20;

export async function getSearchHistory(): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from('search_history')
      .select('query')
      .order('searched_at', { ascending: false })
      .limit(LIDAS);
    if (error) throw error;
    return semPedacos((data ?? []).map((r: any) => r.query as string)).slice(0, MAX);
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
 * Tira UMA pesquisa (o × de cada etiqueta do "Searched", 20/12): da conta e da
 * cópia local. Um pedido por toque, e só quando se carrega.
 */
export async function removeSearchHistoryEntry(query: string): Promise<void> {
  const q = query.trim();
  if (!q) return;
  removeLocal(q).catch(() => {});
  try {
    const uid = await idDaConta();
    if (uid) await supabase.from('search_history').delete().eq('user_id', uid).eq('query', q);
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
