import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { idDaConta } from '../lib/idDaConta';
import { chaveDeArtista } from '../lib/artistName';
import { ARTISTAS_POR_PEDIDO, lerLugares, VALIDADE_DOS_LUGARES_MS, type LugarNoArtista } from '../lib/lugaresDoAno';

type Guardado = { em: number; pedidas: string[]; linhas: unknown };

/**
 * O lugar da pessoa em cada artista, no ano (`supabase/lugares-do-ano.sql`).
 *
 * Custo (22/12/2026): uma linha de log e ~400 bytes por pedido, e a resposta fica 12
 * horas no aparelho; só se pergunta ao abrir a story ou com o disco do ano à vista
 * (dezembro e janeiro), ou seja, no máximo dois pedidos por pessoa e por dia.
 * Sem rede, ou sem o SQL corrido, vale a última resposta; sem nenhuma, um mapa vazio
 * (a página não aparece).
 */
export async function lugaresDoAno(ano: number, nomes: readonly string[]): Promise<Map<string, LugarNoArtista>> {
  const pedidos = nomes.slice(0, ARTISTAS_POR_PEDIDO);
  const chaves = pedidos.map(chaveDeArtista).filter(Boolean);
  const conta = await idDaConta().catch(() => null);
  if (!conta || !chaves.length) return new Map();
  const onde = `lugares-do-ano:${conta}:${ano}`;
  let guardado: Guardado | null = null;
  try {
    const g = JSON.parse((await AsyncStorage.getItem(onde)) ?? 'null') as Guardado | null;
    if (g && Array.isArray(g.pedidas) && typeof g.em === 'number') guardado = g;
  } catch { /* uma cópia estragada é como não haver */ }
  const idade = guardado ? Date.now() - guardado.em : Infinity;
  if (guardado && idade >= 0 && idade < VALIDADE_DOS_LUGARES_MS && chaves.slice(0, 5).every((k) => guardado!.pedidas.includes(k))) {
    return lerLugares(guardado.linhas);
  }
  const { data, error } = await supabase.rpc('lugares_do_ano', { p_ano: ano, p_artistas: pedidos });
  if (error || !Array.isArray(data)) return lerLugares(guardado?.linhas);
  void AsyncStorage.setItem(onde, JSON.stringify({ em: Date.now(), pedidas: chaves, linhas: data } satisfies Guardado)).catch(() => {});
  return lerLugares(data);
}
