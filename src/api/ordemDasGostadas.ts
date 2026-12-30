import { supabase } from '../lib/supabase';

/**
 * A tabela `ordem_das_gostadas` (supabase/ordem-das-gostadas.sql): uma linha por conta.
 * Quem decide quando se lê é o `state/ordemDasGostadas.ts`.
 */
export type OrdemNoServidor = { chaves: string[]; em: string };

/** Sem a tabela na base (o SQL por correr), o "Custom" não aparece. */
const semTabela = (e: { code?: string }) => e.code === '42P01' || e.code === 'PGRST205';

/** `null`: igual à que se tem (`jaTenho`), ou nunca se arrumou. Com a mesma data não vem lista nenhuma. */
export async function lerOrdemDasGostadas(dono: string, jaTenho: string | null): Promise<OrdemNoServidor | null | 'sem-tabela'> {
  let pedido = supabase.from('ordem_das_gostadas').select('chaves, updated_at').eq('user_id', dono);
  if (jaTenho) pedido = pedido.neq('updated_at', jaTenho);
  const { data, error } = await pedido.maybeSingle();
  if (error) {
    if (semTabela(error)) return 'sem-tabela';
    throw error;
  }
  return data ? { chaves: (data.chaves ?? []) as string[], em: data.updated_at as string } : null;
}

/** Guarda a ordem toda e devolve a data que o servidor lhe pôs. */
export async function guardarOrdemDasGostadas(dono: string, chaves: string[]): Promise<string> {
  const { data, error } = await supabase
    .from('ordem_das_gostadas')
    .upsert({ user_id: dono, chaves }, { onConflict: 'user_id' })
    .select('updated_at')
    .single();
  if (error) throw error;
  return data.updated_at as string;
}
