import { getDeviceId, getDeviceName, deviceKind } from '../lib/deviceIdentity';
import { idadeDaAmostra, instanteDaAmostra, trimQueueForSync, type RemoteSession } from '../lib/handoff';
import { idDaConta } from '../lib/idDaConta';
import { capaDaqui, capaParaABase } from '../lib/capaLocal';
import { supabase } from '../lib/supabase';
import type { Track } from '../types';

/**
 * Leitura/escrita da tabela `player_sessions` (ver supabase/player-sessions.sql
 * e supabase/handoff-ao-vivo.sql).
 *
 * Este módulo é só transporte: o agrupamento das escritas e o batimento
 * vivem em `lib/sessionSync.ts`, e as regras de frescura/extrapolação em
 * `lib/handoff.ts`.
 */

export interface SessionSnapshot {
  track: Track;
  queue: Track[];
  queueIndex: number;
  positionMs: number;
  /** O instante a que a `positionMs` se refere. Ver `instanteDaAmostra`. */
  positionAt: number;
  isPlaying: boolean;
  /** A velocidade a que a posição anda. Quem lê extrapola com ela. */
  ritmo: number;
}

/**
 * O que a base de dados já sabe fazer. `null` = ainda não se perguntou.
 *
 * Sem a migração `handoff-ao-vivo.sql` não há as colunas novas nem a função
 * de leitura, e o handoff tem de continuar a funcionar como funcionava: um
 * pedido com uma coluna que não existe é recusado INTEIRO, e partir o "continuar
 * aqui" por falta de um ficheiro SQL era pior do que o 0:00.
 */
let colunasNovas: boolean | null = null;

/**
 * A fila que já está na linha do servidor (1/10). O batimento de 90 s levava
 * a fila inteira (~96 faixas, dezenas de KB) a cada vez, também com o ecrã
 * desligado e a mesma música a tocar. Agora só vai quando muda (outra fila ou
 * outra faixa), e de 10 em 10 min por segurança; o resto do batimento é a
 * posição. O upsert só escreve as colunas que leva, por isso a fila que lá
 * está fica.
 */
let filaNoServidor: { conta: string; fila: readonly Track[]; indice: number; em: number } | null = null;
const FILA_DE_SEGURANCA_MS = 10 * 60_000;
let leituraPeloServidor: boolean | null = null;

/**
 * Se esta conta tem OUTROS aparelhos (17/10, logs do Supabase). `null` =
 * ainda não se leu.
 *
 * A sessão só serve a outro aparelho da mesma conta (o "Continue here" e o
 * "Play on…"). Numa conta com um aparelho só, cada escrita -- uma por música,
 * e uma de 140 em 140 s a tocar -- era um pedido que ninguém ia ler. Sabe-se
 * pela leitura das sessões dos outros, que traz as linhas todas, de qualquer
 * idade. A PRIMEIRA escrita de cada arranque sai sempre (e uma por dia), para
 * um aparelho novo encontrar esta conta: ele lê a linha, passa a escrever, o
 * aviso do Realtime faz este reler, e daí em diante os dois escrevem.
 */
let outrosAparelhos: { conta: string; ha: boolean } | null = null;
let ultimaEscritaFeita: { conta: string; em: number } | null = null;
const ESCREVER_PELO_MENOS_MS = 24 * 60 * 60_000;

/** A conta tem outros aparelhos? `null` enquanto não se leu. */
export function haOutrosAparelhos(): boolean | null {
  return outrosAparelhos?.ha ?? null;
}

function lembrarOutros(conta: string, linhas: readonly unknown[]): void {
  outrosAparelhos = { conta, ha: linhas.length > 0 };
}
/** Se existe a leitura leve (supabase/handoff-leve.sql). `null` = ainda não se perguntou. */
let leituraLeve: boolean | null = null;

/**
 * Se a base de dados já tem a migração `handoff-leve.sql`: com ela a
 * `player_sessions` saiu do Realtime e quem avisa é a `player_sessions_avisos`.
 * `null` enquanto não se fez a primeira leitura leve.
 */
export function temAvisosLeves(): boolean | null {
  return leituraLeve;
}

/** Os códigos de "isso não existe": coluna (PGRST204) e função (PGRST202, 42883). */
function naoExiste(error: { code?: string } | null | undefined): boolean {
  return !!error && ['PGRST204', 'PGRST202', '42883', '42703'].includes(error.code ?? '');
}

function rowToSession(row: any, lidaEm: number): RemoteSession {
  const idade = Number(row.idade_ms);
  return {
    deviceId: row.device_id,
    deviceName: row.device_name,
    deviceKind: row.device_kind,
    track: comCapa(row.track, capaDaqui),
    queue: Array.isArray(row.queue) ? row.queue.map((t: Track) => comCapa(t, capaDaqui)) : [],
    queueIndex: row.queue_index ?? 0,
    positionMs: row.position_ms ?? 0,
    isPlaying: !!row.is_playing,
    updatedAt: row.updated_at,
    idadeMs: row.idade_ms != null && Number.isFinite(idade) ? idade : null,
    lidaEm,
    ritmo: Number(row.ritmo) || 1,
  };
}

/** A capa de um ficheiro da pessoa (24/12) é um nome na base, e um endereço em cada aparelho. */
function comCapa<T extends Track | null>(t: T, trocar: (c: string | null | undefined) => string | null): T {
  return t?.source === 'local' ? { ...t, artworkUrl: trocar(t.artworkUrl) } : t;
}

/** Escreve a sessão deste dispositivo. Falha em silêncio: perder um
 * batimento não pode partir a reprodução. */
export async function writeSession(snapshot: SessionSnapshot): Promise<void> {
  try {
    const uid = await idDaConta();
    if (!uid) return;
    const agora = Date.now();
    const sozinha = outrosAparelhos?.conta === uid && !outrosAparelhos.ha;
    if (sozinha && ultimaEscritaFeita?.conta === uid && agora - ultimaEscritaFeita.em < ESCREVER_PELO_MENOS_MS) return;
    ultimaEscritaFeita = { conta: uid, em: agora };

    const [deviceId, deviceName] = await Promise.all([getDeviceId(), getDeviceName()]);
    const trimmed = trimQueueForSync(snapshot.queue, snapshot.queueIndex);

    const filaIgual = !!filaNoServidor && filaNoServidor.conta === uid && filaNoServidor.fila === snapshot.queue
      && filaNoServidor.indice === snapshot.queueIndex && agora - filaNoServidor.em < FILA_DE_SEGURANCA_MS;
    const linha = {
      user_id: uid,
      device_id: deviceId,
      device_name: deviceName,
      device_kind: deviceKind(),
      track: comCapa(snapshot.track, capaParaABase),
      ...(filaIgual ? {} : { queue: trimmed.queue.map((t) => comCapa(t, capaParaABase)), queue_index: trimmed.queueIndex }),
      position_ms: Math.max(0, Math.round(snapshot.positionMs)),
      is_playing: snapshot.isPlaying,
      // O instante da AMOSTRA, não o da escrita, no relógio deste aparelho.
      // Com a migração o servidor substitui-o pelo dele, a partir da idade
      // abaixo; sem ela é o que se usa. Ver instanteDaAmostra em lib/handoff.
      updated_at: new Date(instanteDaAmostra(snapshot.positionAt, agora)).toISOString(),
    };
    const novas = {
      idade_da_amostra_ms: idadeDaAmostra(snapshot.positionAt, agora),
      ritmo: snapshot.ritmo,
    };

    if (colunasNovas !== false) {
      const { error } = await supabase.from('player_sessions')
        .upsert({ ...linha, ...novas }, { onConflict: 'user_id,device_id' });
      if (!error) { colunasNovas = true; if (!filaIgual) filaNoServidor = { conta: uid, fila: snapshot.queue, indice: snapshot.queueIndex, em: agora }; return; }
      // Falhou: a seguinte leva a fila outra vez.
      filaNoServidor = null;
      if (!naoExiste(error)) { ultimaEscritaFeita = null; return; }
      colunasNovas = false;
    }
    const { error } = await supabase.from('player_sessions').upsert(linha, { onConflict: 'user_id,device_id' });
    // Numa conta com um aparelho só, uma escrita falhada só se repetia no dia seguinte.
    if (error) ultimaEscritaFeita = null;
    filaNoServidor = error ? null : filaIgual ? filaNoServidor : { conta: uid, fila: snapshot.queue, indice: snapshot.queueIndex, em: agora };
  } catch {
    // silently fail
    filaNoServidor = null;
    ultimaEscritaFeita = null;
  }
}

/** Apaga a sessão deste dispositivo (terminar sessão / limpar o player). */
export async function deleteOwnSession(): Promise<void> {
  filaNoServidor = null;
  try {
    const uid = await idDaConta();
    if (!uid) return;
    const deviceId = await getDeviceId();
    await supabase
      .from('player_sessions')
      .delete()
      .eq('user_id', uid)
      .eq('device_id', deviceId);
  } catch {
    // silently fail
  }
}

/**
 * As sessões dos OUTROS dispositivos, já sem a deste.
 *
 * Pela função `sessoes_dos_outros_dispositivos`, que devolve a idade de cada
 * uma medida pelo relógio do servidor -- ver `idadeMs` em lib/handoff.ts. Sem
 * a migração, pela tabela, como antes.
 *
 * O filtro do próprio dispositivo é feito aqui e repetido no
 * `pickHandoffSession` — a linha do próprio dispositivo não tem nada que
 * atravessar a rede, e o segundo filtro protege quem chame a lógica pura
 * com dados de outra origem.
 */
export async function fetchOtherSessions(): Promise<RemoteSession[]> {
  return (await lerOutras()) ?? [];
}

/** `null` quando a leitura falhou: não é o mesmo que não haver outros aparelhos (24/12). */
async function lerOutras(): Promise<RemoteSession[] | null> {
  try {
    const uid = await idDaConta();
    if (!uid) return [];

    const deviceId = await getDeviceId();

    if (leituraPeloServidor !== false) {
      const { data, error } = await supabase.rpc('sessoes_dos_outros_dispositivos', { p_device_id: deviceId });
      // A idade vale para o instante da resposta: é esse o `lidaEm`.
      const lidaEm = Date.now();
      if (!error && Array.isArray(data)) {
        leituraPeloServidor = true;
        lembrarOutros(uid, data);
        return data.map((row) => rowToSession(row, lidaEm));
      }
      if (naoExiste(error)) leituraPeloServidor = false;
    }

    const { data, error } = await supabase
      .from('player_sessions')
      .select('device_id, device_name, device_kind, track, queue, queue_index, position_ms, is_playing, updated_at')
      .eq('user_id', uid)
      .neq('device_id', deviceId)
      .order('updated_at', { ascending: false })
      .limit(8);
    const lidaEm = Date.now();

    if (error || !data) return null;
    lembrarOutros(uid, data);
    return data.map((row) => rowToSession(row, lidaEm));
  } catch {
    return null;
  }
}

/**
 * As sessões dos outros aparelhos SEM a fila (27/9). É o que o banner e a
 * lista de aparelhos leem, e leem muitas vezes: a cada aviso do Realtime e de
 * minuto a minuto. A fila (até ~96 faixas por aparelho) só faz falta a quem
 * assume a reprodução, e esse lê-a à parte (`completarSessao`).
 *
 * Sem a migração supabase/handoff-leve.sql é a leitura de sempre, com a fila.
 * `null` se falhou: quem lê fica com o que tinha.
 */
export async function fetchOtherSessionsLeves(): Promise<RemoteSession[] | null> {
  if (leituraLeve !== false) {
    try {
      const uid = await idDaConta();
      if (!uid) return [];
      const deviceId = await getDeviceId();
      const { data, error } = await supabase.rpc('sessoes_dos_outros_dispositivos_leves', { p_device_id: deviceId });
      const lidaEm = Date.now();
      if (!error && Array.isArray(data)) {
        leituraLeve = true;
        lembrarOutros(uid, data);
        return data.map((row) => ({
          ...rowToSession(row, lidaEm),
          filaPorLer: true,
          resumo: { proxima: row.proxima ?? null, depois: Math.max(0, Number(row.depois) || 0) },
        }));
      }
      if (naoExiste(error)) leituraLeve = false;
    } catch {
      // Cai na leitura de sempre.
    }
  }
  return lerOutras();
}

/**
 * A sessão com a fila, para a adotar. Uma leitura leve traz a fila vazia, e
 * sem isto o "Continue here" punha só a faixa atual. Se a leitura falhar,
 * fica a que se tinha: adotar só a faixa é melhor do que não adotar nada.
 */
export async function completarSessao(sessao: RemoteSession): Promise<RemoteSession> {
  if (!sessao.filaPorLer) return sessao;
  const completas = await fetchOtherSessions();
  return completas.find((s) => s.deviceId === sessao.deviceId) ?? sessao;
}
