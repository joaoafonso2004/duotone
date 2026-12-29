import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { APP_VERSION } from '../lib/buildInfo';
import {
  API_DO_LISTENBRAINZ, juntarAFila, lerFila, POR_LOTE, pedidoDeAgora, pedidoDeEscutas, podeScrobblar, semAsEnviadas, valeTentarDeNovo,
  type EscutaPorEnviar, type MusicaParaScrobble,
} from '../lib/scrobbling';
import { guardarSegredo, lerSegredo } from '../lib/segredos';
import { usePrivacidade } from './privacidade';
import type { Track } from '../types';

/**
 * O scrobbling no ListenBrainz (16/11, lib/scrobbling.ts): o token e o nome de
 * quem está ligado, e os pedidos. Nada passa pelo Supabase. O leitor chama o
 * `scrobbler` (ligado no App.tsx, como o `guardarEscutaPorEnviar`).
 */
const CHAVE_DO_TOKEN = 'duotone.listenbrainz.token';
const CHAVE_DO_UTILIZADOR = 'duotone:listenbrainz-utilizador:v1';
const CHAVE_DA_FILA = 'duotone:scrobbles-por-enviar:v1';
/** De que conta do Duotone é a ligação (23/12). */
const CHAVE_DA_CONTA = 'duotone:listenbrainz-conta:v1';

type Estado = { carregado: boolean; utilizador: string | null };
export const useScrobbling = create<Estado>(() => ({ carregado: false, utilizador: null }));

let token: string | null = null;
let conta: string | null = null;

export async function carregarScrobbling(): Promise<void> {
  if (useScrobbling.getState().carregado) return;
  const [t, u] = await Promise.all([lerSegredo(CHAVE_DO_TOKEN), AsyncStorage.getItem(CHAVE_DO_UTILIZADOR).catch(() => null)]);
  token = t;
  useScrobbling.setState({ carregado: true, utilizador: t ? u : null });
  if (t) void enviarPorEnviar();
}

/** Confirma o token no ListenBrainz e guarda-o. Devolve o nome, ou um erro que se pode mostrar. */
export async function ligarListenBrainz(novo: string): Promise<{ utilizador: string } | { erro: 'recusado' | 'rede' }> {
  const t = novo.trim();
  try {
    const r = await fetch(`${API_DO_LISTENBRAINZ}/1/validate-token`, { headers: { Authorization: `Token ${t}` } });
    const corpo = await r.json().catch(() => null) as { valid?: boolean; user_name?: string } | null;
    if (!r.ok || !corpo?.valid || !corpo.user_name) return { erro: r.status >= 500 ? 'rede' : 'recusado' };
    token = t;
    await guardarSegredo(CHAVE_DO_TOKEN, t);
    await AsyncStorage.setItem(CHAVE_DO_UTILIZADOR, corpo.user_name).catch(() => {});
    if (conta) await AsyncStorage.setItem(CHAVE_DA_CONTA, conta).catch(() => {});
    useScrobbling.setState({ carregado: true, utilizador: corpo.user_name });
    return { utilizador: corpo.user_name };
  } catch {
    return { erro: 'rede' };
  }
}

export async function desligarListenBrainz(): Promise<void> {
  token = null;
  useScrobbling.setState({ utilizador: null });
  await guardarSegredo(CHAVE_DO_TOKEN, null);
  await AsyncStorage.multiRemove([CHAVE_DO_UTILIZADOR, CHAVE_DA_FILA, CHAVE_DA_CONTA]).catch(() => {});
}

/**
 * A ligação é da conta que a fez (23/12, auditoria do iPhone, A8): o token ficava no
 * aparelho, e quem entrasse a seguir mandava as escutas para o perfil de outra
 * pessoa. O "Sign out" desliga-a (App.tsx); isto apanha as saídas que não passam por
 * ele, como uma sessão que expirou. Sem dono guardado (ligada antes desta versão),
 * fica da conta que está.
 */
export async function conferirContaDoListenBrainz(userId: string): Promise<void> {
  conta = userId;
  await carregarScrobbling();
  if (!token) return;
  const dona = await AsyncStorage.getItem(CHAVE_DA_CONTA).catch(() => null);
  if (conta !== userId) return;
  if (dona && dona !== userId) await desligarListenBrainz();
  else if (!dona) await AsyncStorage.setItem(CHAVE_DA_CONTA, userId).catch(() => {});
}

function paraScrobble(t: Track): MusicaParaScrobble {
  return {
    titulo: tituloDaFaixa(t),
    artista: displayArtist(t),
    album: t.album ?? null,
    duracaoMs: t.durationSeconds ? t.durationSeconds * 1000 : null,
    videoId: t.source === 'youtube' ? t.sourceId : null,
  };
}

/** Manda ao ListenBrainz. Devolve o estado HTTP, ou null sem rede. */
async function mandar(corpo: unknown): Promise<number | null> {
  if (!token) return 401;
  try {
    const r = await fetch(`${API_DO_LISTENBRAINZ}/1/submit-listens`, {
      method: 'POST',
      headers: { Authorization: `Token ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    return r.status;
  } catch {
    return null;
  }
}

async function lerAFila(): Promise<EscutaPorEnviar[]> {
  try { const raw = await AsyncStorage.getItem(CHAVE_DA_FILA); return lerFila(raw ? JSON.parse(raw) : []); } catch { return []; }
}
async function gravarAFila(f: readonly EscutaPorEnviar[]): Promise<void> {
  if (f.length) await AsyncStorage.setItem(CHAVE_DA_FILA, JSON.stringify(f)).catch(() => {});
  else await AsyncStorage.removeItem(CHAVE_DA_FILA).catch(() => {});
}

/**
 * Ler, mudar e gravar a fila, uma mudança de cada vez (28/12, auditoria): duas ao mesmo
 * tempo liam a mesma fila, e a segunda a gravar apagava o que a primeira tinha posto.
 */
let aMexer: Promise<unknown> = Promise.resolve();
function mudarAFila(f: (fila: EscutaPorEnviar[]) => EscutaPorEnviar[]): Promise<EscutaPorEnviar[]> {
  const vez = aMexer.then(async () => {
    const nova = f(await lerAFila());
    // Desligou-se entretanto: a fila já se apagou, e não volta.
    if (token) await gravarAFila(nova);
    return nova;
  });
  aMexer = vez.catch(() => {});
  return vez;
}

let aEnviar = false;
/** As que ficaram por enviar, em lotes. Pára no primeiro que falhe. */
async function enviarPorEnviar(): Promise<void> {
  if (aEnviar || !token) return;
  aEnviar = true;
  try {
    let fila = await mudarAFila((f) => f);
    while (fila.length && token) {
      const lote = fila.slice(0, POR_LOTE);
      const estado = await mandar(pedidoDeEscutas(lote, APP_VERSION));
      if (estado == null || valeTentarDeNovo(estado)) break;
      // Recusadas (um erro do pedido) não se tentam outra vez: ficavam ali para sempre.
      fila = await mudarAFila((f) => semAsEnviadas(f, lote));
    }
  } finally {
    aEnviar = false;
  }
}

/** O que o leitor chama (`definirScrobbler`, ligado no App.tsx). */
export const scrobblerDoListenBrainz = {
  /** Uma música começou: "a tocar agora". Sem fila: passado, já não interessa. */
  agora(t: Track): void {
    if (!token) return;
    if (usePrivacidade.getState().privada) return;
    const m = paraScrobble(t);
    if (!podeScrobblar(m)) return;
    void mandar(pedidoDeAgora(m, APP_VERSION));
  },
  /** A escuta contou (a metade, ou quatro minutos): vai com a hora a que começou. */
  contou(t: Track, comecouEm: Date): void {
    if (!token) return;
    if (usePrivacidade.getState().privada) return;
    const m = paraScrobble(t);
    if (!podeScrobblar(m)) return;
    const escuta: EscutaPorEnviar = { ...m, em: comecouEm.getTime() / 1000 };
    void (async () => {
      const estado = await mandar(pedidoDeEscutas([escuta], APP_VERSION));
      if (estado != null && estado < 300) { void enviarPorEnviar(); return; }
      if (valeTentarDeNovo(estado)) await mudarAFila((f) => juntarAFila(f, escuta));
    })();
  },
};
