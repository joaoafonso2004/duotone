import { supabase } from '../lib/supabase';
import { APP_VERSION } from '../lib/buildInfo';
import { getDeviceId } from '../lib/deviceIdentity';
import { daLinha, LOTE_DO_REGISTO, MAXIMO_DE_FICHEIROS, paraRegistar, type FicheiroLocal } from '../lib/ficheirosLocais';
import type { SessaoDosFicheiros } from '../lib/discoDosFicheirosTipos';

/**
 * A lista dos ficheiros de cada conta (`supabase/ficheiros-locais.sql`, 24/12). Um pedido ao
 * abrir a app e outro só quando o `o_que_mudou` diz que outro aparelho mexeu nela.
 */
export async function lerFicheirosDaConta(conta: string): Promise<FicheiroLocal[]> {
  const { data, error } = await supabase.from('ficheiros_locais')
    .select('id,sha256,titulo,artista,album,duracao_s,bytes,extensao,tem_capa,criado_em,enviado_em')
    .eq('user_id', conta).order('criado_em', { ascending: false }).limit(MAXIMO_DE_FICHEIROS);
  if (error) throw error;
  return (data ?? []).map(daLinha).filter((f): f is FicheiroLocal => !!f);
}

/** Regista os importados (até 100 por pedido). Devolve os ids que a conta já tinha enviados. */
export async function registarFicheiros(novos: readonly FicheiroLocal[]): Promise<{ registados: Set<string>; enviados: Set<string> }> {
  const registados = new Set<string>(), enviados = new Set<string>();
  for (let i = 0; i < novos.length; i += LOTE_DO_REGISTO) {
    const { data, error } = await supabase.rpc('registar_ficheiros', { p_ficheiros: novos.slice(i, i + LOTE_DO_REGISTO).map(paraRegistar) });
    if (error) throw error;
    for (const l of data ?? []) { registados.add(l.id); if (l.enviado) enviados.add(l.id); }
  }
  return { registados, enviados };
}

export async function sessaoDosFicheiros(): Promise<SessaoDosFicheiros | null> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { token, versao: APP_VERSION, aparelho: await getDeviceId() } : null;
}
