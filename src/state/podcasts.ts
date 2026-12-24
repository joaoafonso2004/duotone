import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { lerFeedDoPodcast, lerImagensDoPodcast } from '../api/podcasts';
import { comImagens, daQualquerTamanho, imagensAPedir } from '../lib/listaDeEpisodios';
import { supabase } from '../lib/supabase';
import {
  estadoDoEpisodio, faixaDoEpisodio, FIM_DO_EPISODIO_S, posicaoDoSalto, quantosNovos, velocidadeSeguinte,
  type Episodio, type FeedLido, type Podcast,
} from '../lib/podcasts';
import type { Track } from '../types';
import { useAuth } from './auth';
import { registarCorteDoEpisodio, registarTocarEpisodio, registarVelocidadeDosEpisodios, usePlayer } from './player';
import { useOuvirJuntos } from './ouvirJuntos';
import { avisarInfo } from '../lib/avisoDeRemocao';
import { aoVoltar } from '../lib/aoVoltar';
import { episodioRecebido, feedRecebido, registarQuemConheceOsEpisodios } from '../lib/episodioPartilhado';

/**
 * Os podcasts de cada conta (9/12, `lib/podcasts.ts`), nas duas plataformas.
 *
 * - Os seguidos (a ficha Podcasts da Library) e onde ficou cada episódio vivem no
 *   aparelho (AsyncStorage) e no Supabase (`supabase/podcasts.sql`), para passarem
 *   do iPhone para o PC. O Supabase lê-se uma vez por arranque, com conta (2 pedidos
 *   pequenos); escreve-se ao seguir, ao abrir um podcast com episódios novos e a
 *   posição do episódio a tocar: no máximo uma por minuto a ouvir, e ao pausar ou
 *   trocar (~60 pedidos por hora de episódio).
 * - Os feeds lidos ficam no aparelho: a página de um podcast abre já com os
 *   episódios, e só volta a ler o feed passada uma hora (a Library, uma vez por
 *   dia por podcast seguido). Os feeds são de quem publica, não do Supabase.
 */

export type PodcastSeguido = Podcast & { vistoEm: number; seguidoEm: number };

export type PosicaoDoEpisodio = {
  episodioId: string;
  podcastId: string;
  podcastTitulo: string;
  titulo: string;
  url: string;
  capa: string | null;
  publicado: number | null;
  duracaoS: number | null;
  posicaoS: number;
  acabado: boolean;
  atualizadoEm: number;
};

/** `imagensEm`: quando se pediram as imagens pequenas dos episódios (13/12). */
export type FeedGuardado = FeedLido & { lidoEm: number; feed: string; imagensEm?: number | null };

export type Estado = {
  seguidos: PodcastSeguido[];
  posicoes: Record<string, PosicaoDoEpisodio>;
  feeds: Record<string, FeedGuardado>;
};

export const usePodcasts = create<Estado>(() => ({ seguidos: [], posicoes: {}, feeds: {} }));

const CHAVE = 'podcasts:v1';
const CHAVE_DOS_FEEDS = 'podcasts:feeds:v1';
/** A velocidade dos episódios (uma só, do aparelho; ver `registarVelocidadeDosEpisodios`). */
const CHAVE_DA_VELOCIDADE = 'podcasts:velocidade:v1';
let velocidade = 1;
/** A página de um podcast relê o feed passada uma hora; a Library, passado um dia. */
export const FEED_DA_PAGINA_MS = 60 * 60_000;
export const FEED_DA_LIBRARY_MS = 24 * 60 * 60_000;
/** No disco ficam os 40 feeds lidos há menos tempo, com os 80 episódios mais recentes. */
const FEEDS_NO_DISCO = 40;
const EPISODIOS_NO_DISCO = 80;
/** A posição a tocar vai ao Supabase no máximo uma vez por minuto. */
const POSICAO_NO_SERVIDOR_MS = 60_000;
const POSICOES_NO_APARELHO = 400;

let conta: string | null = null;
let lido: Promise<void> | null = null;
/** A conta cujo servidor já se leu nesta sessão da app. */
let servidorLidoPara: string | null = null;

// ------------------------------------------------------------ o disco

let gravarPrazo: ReturnType<typeof setTimeout> | null = null;
function gravarDepois(ms = 4000): void {
  if (gravarPrazo) return;
  gravarPrazo = setTimeout(() => { gravarPrazo = null; void gravarJa(); }, ms);
}
async function gravarJa(): Promise<void> {
  const { seguidos, posicoes, feeds } = usePodcasts.getState();
  const recentes = Object.values(posicoes).sort((a, b) => b.atualizadoEm - a.atualizadoEm).slice(0, POSICOES_NO_APARELHO);
  const feedsAGuardar = Object.entries(feeds).sort((a, b) => b[1].lidoEm - a[1].lidoEm).slice(0, FEEDS_NO_DISCO)
    .map(([id, f]) => [id, { ...f, episodios: f.episodios.slice(0, EPISODIOS_NO_DISCO) }]);
  await Promise.all([
    AsyncStorage.setItem(CHAVE, JSON.stringify({ conta, seguidos, posicoes: recentes })),
    AsyncStorage.setItem(CHAVE_DOS_FEEDS, JSON.stringify(Object.fromEntries(feedsAGuardar))),
  ]).catch(() => {});
}

// ------------------------------------------------------------ o servidor

type LinhaSeguido = { podcast_id: string; titulo: string; autor: string | null; capa: string | null; feed_url: string; visto_em: string; seguido_em: string };
type LinhaEpisodio = {
  episodio_id: string; podcast_id: string; podcast_titulo: string | null; titulo: string; url: string; capa: string | null;
  publicado: string | null; duracao_s: number | null; posicao_s: number; acabado: boolean; atualizado_em: string;
};

const ms = (t: string | null | undefined) => (t ? Date.parse(t) || 0 : 0);
const iso = (n: number | null | undefined) => (n ? new Date(n).toISOString() : null);

function linhaDoSeguido(p: PodcastSeguido): LinhaSeguido {
  return {
    podcast_id: p.id, titulo: p.titulo.slice(0, 300) || 'Podcast', autor: p.autor ? p.autor.slice(0, 300) : null,
    capa: p.capa && p.capa.length <= 1000 ? p.capa : null, feed_url: p.feed,
    visto_em: new Date(p.vistoEm).toISOString(), seguido_em: new Date(p.seguidoEm).toISOString(),
  };
}

function linhaDoEpisodio(e: PosicaoDoEpisodio): LinhaEpisodio {
  return {
    episodio_id: e.episodioId, podcast_id: e.podcastId, podcast_titulo: e.podcastTitulo.slice(0, 300) || null,
    titulo: e.titulo.slice(0, 500) || 'Episode', url: e.url, capa: e.capa && e.capa.length <= 1000 ? e.capa : null,
    publicado: iso(e.publicado), duracao_s: e.duracaoS != null ? Math.min(86_400, Math.max(0, Math.round(e.duracaoS))) : null,
    posicao_s: Math.min(86_400, Math.max(0, Math.round(e.posicaoS))), acabado: e.acabado, atualizado_em: new Date(e.atualizadoEm).toISOString(),
  };
}

/** Lê o servidor uma vez por conta: o mais recente de cada episódio ganha. */
async function lerDoServidor(id: string): Promise<void> {
  const [s, e] = await Promise.all([
    supabase.from('podcast_seguidos').select('podcast_id,titulo,autor,capa,feed_url,visto_em,seguido_em').order('seguido_em', { ascending: false }),
    supabase.from('podcast_episodios').select('episodio_id,podcast_id,podcast_titulo,titulo,url,capa,publicado,duracao_s,posicao_s,acabado,atualizado_em')
      .order('atualizado_em', { ascending: false }).limit(200),
  ]);
  if (conta !== id) return;
  const estado = usePodcasts.getState();
  const novo: Partial<Estado> = {};
  if (!s.error && s.data) {
    novo.seguidos = (s.data as LinhaSeguido[]).map((l) => ({
      id: l.podcast_id, titulo: l.titulo, autor: l.autor ?? '', capa: l.capa, feed: l.feed_url,
      vistoEm: ms(l.visto_em), seguidoEm: ms(l.seguido_em),
    }));
  }
  if (!e.error && e.data) {
    const posicoes = { ...estado.posicoes };
    for (const l of e.data as LinhaEpisodio[]) {
      const daqui = posicoes[l.episodio_id];
      if (daqui && daqui.atualizadoEm >= ms(l.atualizado_em)) continue;
      posicoes[l.episodio_id] = {
        episodioId: l.episodio_id, podcastId: l.podcast_id, podcastTitulo: l.podcast_titulo ?? '', titulo: l.titulo, url: l.url,
        capa: l.capa, publicado: ms(l.publicado) || null, duracaoS: l.duracao_s, posicaoS: l.posicao_s, acabado: l.acabado,
        atualizadoEm: ms(l.atualizado_em),
      };
    }
    novo.posicoes = posicoes;
  }
  usePodcasts.setState(novo);
  gravarDepois();
  // O Supabase não atira, devolve o erro: sem isto a conta ficava dada como lida (24/12).
  if (s.error || e.error) throw new Error((s.error ?? e.error)!.message);
}

async function escrever(fazer: () => PromiseLike<{ error: { message: string } | null }>): Promise<void> {
  if (!conta) return;
  const { error } = await fazer();
  if (error) throw new Error(error.message);
}

// ------------------------------------------------------------ a conta

/**
 * A conta do aparelho: outra que não a do disco tira o que era da anterior, e o
 * servidor lê-se uma vez por conta e por arranque.
 */
function trocarDeConta(id: string | null): void {
  if (id !== conta) {
    const tinha = conta;
    conta = id;
    if (tinha !== null || !id) {
      usePodcasts.setState({ seguidos: [], posicoes: {} });
      void gravarJa();
    }
  }
  lerSeFaltar();
}

/** O servidor uma vez por conta; uma leitura falhada volta a tentar-se ao voltar a rede ou à app. */
function lerSeFaltar(): void {
  const id = conta;
  if (!id || servidorLidoPara === id) return;
  servidorLidoPara = id;
  void lerDoServidor(id).catch(() => { if (servidorLidoPara === id) servidorLidoPara = null; });
}

// ------------------------------------------------------------ os feeds

/**
 * Os episódios de um podcast: os guardados já, e o feed relido se forem mais
 * velhos do que `idadeMaxima`. Uma falha com episódios guardados não é um erro.
 */
export async function episodiosDoPodcast(p: Pick<Podcast, 'id' | 'feed'>, idadeMaxima = FEED_DA_PAGINA_MS): Promise<FeedGuardado> {
  const guardado = usePodcasts.getState().feeds[p.id];
  if (guardado && Date.now() - guardado.lidoEm < idadeMaxima) return guardado;
  try {
    const lido = await lerFeedDoPodcast(p);
    // As imagens pequenas que já se conheciam (o feed traz as de 3000 px).
    const pequenas = Object.fromEntries((guardado?.episodios ?? []).filter((e) => daQualquerTamanho(e.capa)).map((e) => [e.id, e.capa!]));
    // Do disco só vêm as dos primeiros: com mais episódios do que esses, pedem-se outra vez.
    const doDisco = guardado?.episodios.length === EPISODIOS_NO_DISCO && lido.episodios.length > EPISODIOS_NO_DISCO;
    const feed: FeedGuardado = {
      ...lido, episodios: comImagens(lido.episodios, pequenas), lidoEm: Date.now(), feed: p.feed, imagensEm: doDisco ? null : guardado?.imagensEm ?? null,
    };
    usePodcasts.setState((s) => ({ feeds: { ...s.feeds, [p.id]: feed } }));
    gravarDepois();
    return feed;
  } catch (e) {
    if (guardado) return guardado;
    throw e;
  }
}

/**
 * As imagens pequenas dos episódios, para a página (13/12): um pedido à lista de
 * podcasts na primeira vez, e outro, curto, quando sai um episódio. Uma falha não se
 * diz: as linhas ficam com a capa do podcast.
 */
export async function imagensDosEpisodios(p: Pick<Podcast, 'id' | 'feed'>): Promise<void> {
  const antes = usePodcasts.getState().feeds[p.id];
  const quantas = antes ? imagensAPedir(antes.episodios, antes.imagensEm) : 0;
  if (!quantas) return;
  const imagens = await lerImagensDoPodcast(p, quantas).catch(() => null);
  if (!imagens) return;
  usePodcasts.setState((s) => {
    const f = s.feeds[p.id];
    return f ? { feeds: { ...s.feeds, [p.id]: { ...f, episodios: comImagens(f.episodios, imagens), imagensEm: Date.now() } } } : {};
  });
  gravarDepois();
}

/** Os seguidos com o feed mais velho do que um dia, um de cada vez (a Library). */
export async function atualizarSeguidos(): Promise<void> {
  for (const p of usePodcasts.getState().seguidos) {
    const f = usePodcasts.getState().feeds[p.id];
    if (f && Date.now() - f.lidoEm < FEED_DA_LIBRARY_MS) continue;
    await episodiosDoPodcast(p, FEED_DA_LIBRARY_MS).catch(() => {});
  }
}

/** Quantos episódios novos tem um podcast seguido (desde a última visita à página). */
export function novosDoSeguido(p: PodcastSeguido, feeds: Estado['feeds']): number {
  return quantosNovos(feeds[p.id]?.episodios ?? [], p.vistoEm);
}

// ------------------------------------------------------------ seguir

/** Quem já seguiu um podcast ou ouviu um episódio: só esses veem podcasts na pesquisa normal (14/12). */
export function usaPodcasts(s: Pick<Estado, 'seguidos' | 'posicoes'>): boolean {
  if (s.seguidos.length) return true;
  for (const _ in s.posicoes) return true;
  return false;
}

export function estaSeguido(id: string): boolean {
  return usePodcasts.getState().seguidos.some((p) => p.id === id);
}

/** Seguir muda no toque; uma falha volta atrás e lança (quem chama avisa). */
export async function alternarSeguir(p: Podcast): Promise<boolean> {
  const antes = usePodcasts.getState().seguidos;
  if (antes.some((x) => x.id === p.id)) {
    usePodcasts.setState({ seguidos: antes.filter((x) => x.id !== p.id) });
    gravarDepois();
    try {
      await escrever(() => supabase.from('podcast_seguidos').delete().eq('podcast_id', p.id));
    } catch (e) {
      usePodcasts.setState({ seguidos: antes });
      throw e;
    }
    return false;
  }
  const agora = Date.now();
  const seguido: PodcastSeguido = { id: p.id, titulo: p.titulo, autor: p.autor, capa: p.capa, feed: p.feed, vistoEm: agora, seguidoEm: agora };
  usePodcasts.setState({ seguidos: [seguido, ...antes] });
  gravarDepois();
  try {
    await escrever(() => supabase.from('podcast_seguidos').upsert({ user_id: conta, ...linhaDoSeguido(seguido) }, { onConflict: 'user_id,podcast_id' }));
  } catch (e) {
    usePodcasts.setState({ seguidos: antes });
    throw e;
  }
  return true;
}

/** Abrir a página de um podcast seguido: os episódios novos deixam de o ser. */
export function marcarVisto(id: string): void {
  const s = usePodcasts.getState();
  const p = s.seguidos.find((x) => x.id === id);
  if (!p || !novosDoSeguido(p, s.feeds)) return;
  const vistoEm = Date.now();
  usePodcasts.setState({ seguidos: s.seguidos.map((x) => (x.id === id ? { ...x, vistoEm } : x)) });
  gravarDepois();
  void escrever(() => supabase.from('podcast_seguidos').update({ visto_em: new Date(vistoEm).toISOString() }).eq('podcast_id', id)).catch(() => {});
}

// ------------------------------------------------------------ tocar

/** De onde retoma cada episódio, fixado ao tocar (o corte não anda com a posição). */
const retomaDe = new Map<string, number>();

/** O mp3 de um episódio: da posição guardada, de um feed lido ou de uma mensagem de um amigo. */
export function episodioConhecido(id: string): { url: string; podcastId: string } | null {
  const s = usePodcasts.getState();
  const p = s.posicoes[id];
  if (p) return { url: p.url, podcastId: p.podcastId };
  for (const [podcastId, f] of Object.entries(s.feeds)) {
    const e = f.episodios.find((x) => x.id === id);
    if (e) return { url: e.url, podcastId };
  }
  const deUmAmigo = episodioRecebido(id);
  return deUmAmigo ? { url: deUmAmigo.url, podcastId: deUmAmigo.podcastId } : null;
}

/** O que o "About this episode" mostra (9/12, feedback: o menu dizia "About this
 * song"). Do que já está no aparelho: a posição guardada, o feed lido e os
 * seguidos. Sem pedidos. */
export type SobreOEpisodio = {
  podcast: Podcast | null;
  publicado: number | null;
  duracaoS: number | null;
  descricao: string | null;
  posicaoS: number;
  acabado: boolean;
};

export function sobreOEpisodio(id: string, s: Estado = usePodcasts.getState()): SobreOEpisodio {
  const pos = s.posicoes[id] ?? null;
  let podcastId = pos?.podcastId ?? episodioRecebido(id)?.podcastId ?? null;
  let episodio: Episodio | null = null;
  for (const [pid, f] of Object.entries(s.feeds)) {
    if (podcastId && pid !== podcastId) continue;
    const e = f.episodios.find((x) => x.id === id);
    if (e) { episodio = e; podcastId = pid; break; }
  }
  return {
    podcast: podcastId ? podcastPorId(podcastId, s, pos?.podcastTitulo) : null,
    publicado: episodio?.publicado ?? pos?.publicado ?? null,
    duracaoS: episodio?.duracaoS ?? pos?.duracaoS ?? null,
    descricao: episodio?.descricao?.trim() || null,
    posicaoS: pos?.posicaoS ?? 0,
    acabado: pos?.acabado ?? false,
  };
}

/** O podcast de um id, dos seguidos ou de um feed lido. */
function podcastPorId(id: string, s: Estado, tituloDeRecurso?: string): Podcast | null {
  const seguido = s.seguidos.find((p) => p.id === id);
  if (seguido) return { id, titulo: seguido.titulo, autor: seguido.autor, capa: seguido.capa, feed: seguido.feed };
  const f = s.feeds[id];
  if (f) return { id, titulo: f.titulo || tituloDeRecurso || '', autor: f.autor, capa: f.capa, feed: f.feed };
  // De um episódio que um amigo mandou (13/12): a página lê o feed ao abrir.
  const feed = feedRecebido(id);
  if (feed) return { id, titulo: tituloDeRecurso || '', autor: '', capa: null, feed };
  return null;
}

/** A página do podcast de um episódio (o nome do podcast no leitor, o About). */
export function podcastDoEpisodio(id: string): Podcast | null {
  return sobreOEpisodio(id).podcast;
}

/** Toca um episódio de onde ficou (um já ouvido, do início). */
export async function tocarEpisodio(e: Episodio, p: Pick<Podcast, 'id' | 'titulo' | 'capa'>, abrir = true): Promise<void> {
  // A Jam toca a mesma música em todos os aparelhos, e um episódio só este o conhece.
  if (useOuvirJuntos.getState().sessao) { avisarInfo("Podcasts can't play in a Jam."); return; }
  const s = usePodcasts.getState();
  const antes = s.posicoes[e.id];
  const estado = estadoDoEpisodio(antes?.posicaoS, antes?.duracaoS ?? e.duracaoS, antes?.acabado);
  const posicaoS = estado.tipo === 'a-meio' ? antes!.posicaoS : 0;
  const registo: PosicaoDoEpisodio = {
    episodioId: e.id, podcastId: p.id, podcastTitulo: p.titulo, titulo: e.titulo, url: e.url, capa: e.capa ?? p.capa,
    publicado: e.publicado, duracaoS: e.duracaoS ?? antes?.duracaoS ?? null, posicaoS, acabado: false, atualizadoEm: Date.now(),
  };
  usePodcasts.setState({ posicoes: { ...s.posicoes, [e.id]: registo } });
  gravarDepois();
  if (posicaoS > 0) retomaDe.set(e.id, Math.max(0, posicaoS - 2));
  else retomaDe.delete(e.id);
  const faixa = faixaDoEpisodio(e, p);
  await usePlayer.getState().playTrack(faixa, [faixa], abrir, false, undefined, { tipo: 'podcast', nome: p.titulo, id: p.id });
}

/**
 * Um episódio de que só se tem a faixa (13/12): o que um amigo mandou, ou o "Play now"
 * de um menu. Passa pelo `tocarEpisodio`, para retomar e guardar onde ficou. `false`
 * se este aparelho não sabe onde está o mp3.
 */
async function tocarAFaixaDoEpisodio(t: Track, abrir: boolean): Promise<boolean> {
  const dados = episodioConhecido(t.sourceId);
  if (!dados) return false;
  const sobre = sobreOEpisodio(t.sourceId);
  await tocarEpisodio(
    { id: t.sourceId, podcastId: dados.podcastId, titulo: t.title, descricao: '', url: dados.url, tipo: null,
      publicado: sobre.publicado, duracaoS: t.durationSeconds ?? sobre.duracaoS, capa: t.artworkUrl },
    { id: dados.podcastId, titulo: t.artist ?? sobre.podcast?.titulo ?? '', capa: t.artworkUrl },
    abrir,
  );
  return true;
}

/** O Continue listening: os começados e não acabados, os mais recentes primeiro. */
export function aContinuar(posicoes: Estado['posicoes'], quantos = 3): PosicaoDoEpisodio[] {
  return Object.values(posicoes)
    .filter((p) => estadoDoEpisodio(p.posicaoS, p.duracaoS, p.acabado).tipo === 'a-meio')
    .sort((a, b) => b.atualizadoEm - a.atualizadoEm)
    .slice(0, quantos);
}

/** Toca um do Continue listening (sem ler o feed). */
export function continuarEpisodio(p: PosicaoDoEpisodio): Promise<void> {
  return tocarEpisodio(
    { id: p.episodioId, podcastId: p.podcastId, titulo: p.titulo, descricao: '', url: p.url, tipo: null, publicado: p.publicado, duracaoS: p.duracaoS, capa: p.capa },
    { id: p.podcastId, titulo: p.podcastTitulo, capa: p.capa },
  );
}

// ------------------------------------------------------------ o leitor de um episódio

/** −15 s ou +15 s no episódio que toca (os botões que tomam o lugar de anterior e seguinte). */
export function saltarNoEpisodio(segundos: number): void {
  if (usePlayer.getState().current?.source !== 'podcast') return;
  saltarNaFaixa(segundos);
}

/**
 * Um salto no que toca, música ou episódio: os ±15 s da opção "15-second skip" (20/12) e
 * os do ecrã bloqueado. Parte de onde a reprodução está AGORA, e não do último
 * `positionMs` (que fica até um segundo para trás).
 */
export function saltarNaFaixa(segundos: number): void {
  const s = usePlayer.getState();
  if (!s.current) return;
  const agora = s.positionMs + (s.isPlaying ? Math.max(0, Date.now() - s.positionAt) * (s.playbackRate || 1) : 0);
  void s.seekTo(posicaoDoSalto(agora, segundos, s.durationMs || (s.current.durationSeconds ?? 0) * 1000));
}

/** O botão da velocidade de um episódio: 1× → 1.2× → 1.5× → 1.8× → 2× → 0.8×. */
export function proximaVelocidadeDoEpisodio(): void {
  const s = usePlayer.getState();
  if (s.current?.source !== 'podcast') return;
  s.setPlaybackRate(velocidadeSeguinte(s.playbackRate));
}

// ------------------------------------------------------------ a posição

let enviadoEm = 0;
let ultimaGuardada = -1;

function enviarPosicao(id: string): void {
  const p = usePodcasts.getState().posicoes[id];
  if (!p || !conta) return;
  enviadoEm = Date.now();
  void escrever(() => supabase.from('podcast_episodios').upsert({ user_id: conta, ...linhaDoEpisodio(p) }, { onConflict: 'user_id,episodio_id' }))
    .then(() => { porEnviar.delete(id); }, () => { porEnviar.add(id); });
}

/** As posições que falharam a enviar (24/12): sem rede, o outro aparelho retomava no sítio antigo. */
const porEnviar = new Set<string>();
function porEmDia(): void {
  lerSeFaltar();
  for (const id of [...porEnviar].slice(0, 10)) enviarPosicao(id);
}

function anotarPosicao(f: Track, positionMs: number, durationMs: number, enviar: boolean): void {
  const s = usePodcasts.getState();
  const p = s.posicoes[f.sourceId];
  if (!p) return;
  const posicaoS = Math.max(0, Math.floor(positionMs / 1000));
  const duracaoS = p.duracaoS ?? (durationMs > 0 ? Math.round(durationMs / 1000) : null);
  const acabado = p.acabado || (!!duracaoS && posicaoS >= duracaoS - FIM_DO_EPISODIO_S);
  if (!enviar && Math.abs(posicaoS - p.posicaoS) < 5 && acabado === p.acabado && duracaoS === p.duracaoS) return;
  usePodcasts.setState({ posicoes: { ...s.posicoes, [f.sourceId]: { ...p, posicaoS, duracaoS, acabado, atualizadoEm: Date.now() } } });
  if (acabado) retomaDe.delete(f.sourceId);
  gravarDepois(15_000);
  if (enviar || acabado !== p.acabado || Date.now() - enviadoEm >= POSICAO_NO_SERVIDOR_MS) enviarPosicao(f.sourceId);
}

/**
 * Tira um episódio do Continue listening (15/12): volta ao início, como antes de o
 * começar, aqui e na conta. Devolve onde estava, para o Undo.
 */
export function recomecarOEpisodio(id: string): PosicaoDoEpisodio | null {
  const s = usePodcasts.getState();
  const p = s.posicoes[id];
  if (!p) return null;
  usePodcasts.setState({ posicoes: { ...s.posicoes, [id]: { ...p, posicaoS: 0, acabado: false, atualizadoEm: Date.now() } } });
  retomaDe.delete(id);
  gravarDepois();
  enviarPosicao(id);
  return p;
}

/** O Undo do de cima: volta a pôr onde estava, se entretanto não se tocou. */
export function reporAPosicao(antes: PosicaoDoEpisodio): void {
  const s = usePodcasts.getState();
  const agora = s.posicoes[antes.episodioId];
  if (!agora || agora.posicaoS !== 0 || agora.acabado) return;
  usePodcasts.setState({ posicoes: { ...s.posicoes, [antes.episodioId]: { ...antes, atualizadoEm: Date.now() } } });
  gravarDepois();
  enviarPosicao(antes.episodioId);
}

/** De onde retoma um episódio a meio: 2 s antes de onde ficou. Por ouvir ou já ouvido, do início. */
function retomaDaPosicao(id: string): number | null {
  const p = usePodcasts.getState().posicoes[id];
  return p && estadoDoEpisodio(p.posicaoS, p.duracaoS, p.acabado).tipo === 'a-meio' ? Math.max(0, p.posicaoS - 2) : null;
}

/**
 * Os episódios postos na fila (13/12) ficam registados como os que se tocam na página:
 * guardam onde ficaram, e depois de fechar a app ainda se sabe onde está o mp3.
 */
function registarOsDaFila(fila: readonly Track[]): void {
  const { posicoes } = usePodcasts.getState();
  const novos: Estado['posicoes'] = {};
  for (const t of fila) {
    if (t.source !== 'podcast' || posicoes[t.sourceId] || novos[t.sourceId]) continue;
    const e = episodioConhecido(t.sourceId);
    if (!e) continue;
    novos[t.sourceId] = {
      episodioId: t.sourceId, podcastId: e.podcastId, podcastTitulo: t.artist ?? '', titulo: t.title, url: e.url, capa: t.artworkUrl,
      publicado: sobreOEpisodio(t.sourceId).publicado, duracaoS: t.durationSeconds ?? null, posicaoS: 0, acabado: false, atualizadoEm: Date.now(),
    };
  }
  if (!Object.keys(novos).length) return;
  usePodcasts.setState({ posicoes: { ...posicoes, ...novos } });
  gravarDepois();
}

/** A vez de um episódio que estava na fila: retoma onde ficou, e um já ouvido recomeça. */
function entrarPelaFila(t: Track): void {
  const s = usePodcasts.getState();
  const p = s.posicoes[t.sourceId];
  if (!p) return;
  const retoma = retomaDaPosicao(t.sourceId);
  if (retoma !== null) { retomaDe.set(t.sourceId, retoma); return; }
  retomaDe.delete(t.sourceId);
  if (p.posicaoS || p.acabado) usePodcasts.setState({ posicoes: { ...s.posicoes, [t.sourceId]: { ...p, posicaoS: 0, acabado: false } } });
}

/**
 * O episódio que já se ouviu desde que está no leitor (14/12). Até o som arrancar o leitor
 * diz 0: trocar antes disso (ou com um restaurado ao abrir a app, parado) gravava esse 0
 * por cima de onde o episódio ia.
 */
let ouviuSe: string | null = null;

function vigiarOLeitor(): void {
  usePlayer.subscribe((s, antes) => {
    if (s.queue !== antes.queue) registarOsDaFila(s.queue);
    const era = antes.current;
    const trocou = era?.sourceId !== s.current?.sourceId;
    // Trocou de faixa: a anterior, se era um episódio, fica onde ficou.
    if (era?.source === 'podcast' && trocou) {
      if (ouviuSe === era.sourceId) anotarPosicao(era, antes.positionMs, antes.durationMs, true);
      retomaDe.delete(era.sourceId);
    }
    // Outra faixa, ou a mesma pedida outra vez (o "Try again"): volta a esperar pelo som.
    if (s.current !== antes.current || (s.positionMs === 0 && antes.positionMs > 0 && !s.playbackConfirmed)) ouviuSe = null;
    // Um restaurado ao abrir a app vem parado, e fica como estava.
    if (trocou && s.current?.source === 'podcast' && s.isPlaying) entrarPelaFila(s.current);
    const c = s.current;
    if (c?.source !== 'podcast') return;
    if (s.playbackConfirmed) ouviuSe = c.sourceId;
    if (ouviuSe !== c.sourceId) return;
    // Pausar envia já (a pausa apaga o `playbackConfirmed` no mesmo passo); a tocar, de
    // 5 em 5 s no aparelho e de minuto a minuto no servidor.
    const pausou = antes.isPlaying && !s.isPlaying;
    if (pausou || (s.playbackConfirmed && Math.floor(s.positionMs / 5000) !== ultimaGuardada)) {
      ultimaGuardada = Math.floor(s.positionMs / 5000);
      anotarPosicao(c, s.positionMs, s.durationMs, pausou);
    }
  });
  // A app a ir para trás: o que se ouviu até aqui não se perde.
  AppState.addEventListener('change', (estado) => {
    if (estado !== 'background') return;
    const s = usePlayer.getState();
    if (s.current?.source === 'podcast' && ouviuSe === s.current.sourceId) anotarPosicao(s.current, s.positionMs, s.durationMs, true);
    void gravarJa();
  });
}

// ------------------------------------------------------------ o arranque

/** Chamar no arranque (as duas plataformas). */
export function instalarPodcasts(): Promise<void> {
  lido ??= (async () => {
    aoVoltar(porEmDia, 2 * 60_000);
    registarCorteDoEpisodio((f) => {
      // O que toca começa onde se fixou; um que ainda está na fila, onde ficou.
      const s = retomaDe.get(f.sourceId) ?? (usePlayer.getState().current?.sourceId === f.sourceId ? null : retomaDaPosicao(f.sourceId));
      return s ? { inicioS: s, fimS: null } : null;
    });
    registarTocarEpisodio(tocarAFaixaDoEpisodio);
    registarQuemConheceOsEpisodios((id) => {
      const e = episodioConhecido(id);
      return e ? { ...e, feed: podcastPorId(e.podcastId, usePodcasts.getState())?.feed || null } : null;
    });
    registarVelocidadeDosEpisodios({
      ler: () => velocidade,
      gravar: (v) => { velocidade = v; void AsyncStorage.setItem(CHAVE_DA_VELOCIDADE, String(v)).catch(() => {}); },
    });
    void AsyncStorage.getItem(CHAVE_DA_VELOCIDADE).then((v) => { const n = Number(v); if (n >= 0.5 && n <= 3) velocidade = n; }).catch(() => {});
    try {
      const [texto, feeds] = await Promise.all([AsyncStorage.getItem(CHAVE), AsyncStorage.getItem(CHAVE_DOS_FEEDS)]);
      const guardado = texto ? JSON.parse(texto) : null;
      conta = typeof guardado?.conta === 'string' ? guardado.conta : null;
      const posicoes: Estado['posicoes'] = {};
      for (const p of Array.isArray(guardado?.posicoes) ? guardado.posicoes : []) if (p?.episodioId && p?.url) posicoes[p.episodioId] = p;
      usePodcasts.setState({
        seguidos: Array.isArray(guardado?.seguidos) ? guardado.seguidos.filter((p: any) => p?.id && p?.feed) : [],
        posicoes,
        feeds: feeds ? JSON.parse(feeds) ?? {} : {},
      });
    } catch {
      // Um disco ilegível começa vazio: o servidor repõe o que é da conta.
    }
    vigiarOLeitor();
    // Sem rede, o iPhone fica sem sessão mas com a conta do aparelho (`offlineUserId`):
    // isso não é sair da conta.
    const daConta = (a: ReturnType<typeof useAuth.getState>) => a.session?.user?.id ?? a.offlineUserId ?? null;
    const primeira = daConta(useAuth.getState());
    if (primeira) trocarDeConta(primeira);
    useAuth.subscribe((s, a) => {
      const id = daConta(s);
      if (s.initialized && (id !== daConta(a) || !!s.session !== !!a.session)) trocarDeConta(id);
    });
  })();
  return lido;
}
