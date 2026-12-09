import { Platform } from 'react-native';
import { lerFeed, lerPesquisaDePodcasts, urlDaPesquisaDePodcasts, type FeedLido, type Podcast } from '../lib/podcasts';

/**
 * Os pedidos dos podcasts (9/12, `lib/podcasts.ts`). No iPhone, direto (o React
 * Native não tem CORS). No PC, pela casca (`desktop/src/podcasts.rs`): a página
 * não pode pedir à lista nem aos feeds, e dá só o termo e o id do podcast.
 * Nenhum destes pedidos vai ao sítio das músicas nem ao Supabase.
 */

type PonteDosPodcasts = {
  pesquisarPodcasts?: (termo: string) => Promise<unknown>;
  lerFeedDoPodcast?: (id: string) => Promise<unknown>;
  registarEpisodio?: (id: string, podcast: string, url: string) => Promise<unknown>;
};

function ponte(): PonteDosPodcasts | undefined {
  return typeof window !== 'undefined' ? ((window as any).duotoneDesktop as PonteDosPodcasts | undefined) : undefined;
}

/** O iPhone só fala https (sem exceções no ATS): um `http://` tenta-se em https. */
export function paraHttps(url: string): string {
  return Platform.OS === 'ios' ? url.replace(/^http:\/\//i, 'https://') : url;
}

async function comPrazo(url: string, ms: number, sinal?: AbortSignal): Promise<Response> {
  const controlo = new AbortController();
  const largar = () => controlo.abort();
  sinal?.addEventListener('abort', largar);
  const prazo = setTimeout(largar, ms);
  try {
    const r = await fetch(url, { signal: controlo.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r;
  } finally {
    clearTimeout(prazo);
    sinal?.removeEventListener('abort', largar);
  }
}

/** Os podcasts da lista pública para um termo (só os que têm feed). */
export async function procurarPodcasts(termo: string, sinal?: AbortSignal): Promise<Podcast[]> {
  const q = termo.trim();
  if (!q) return [];
  const p = ponte();
  const resposta = p?.pesquisarPodcasts
    ? await p.pesquisarPodcasts(q)
    : await (await comPrazo(urlDaPesquisaDePodcasts(q), 12_000, sinal)).json();
  return lerPesquisaDePodcasts(resposta);
}

/** O feed de um podcast, lido: os episódios do mais recente para o mais antigo. */
export async function lerFeedDoPodcast(podcast: Pick<Podcast, 'id' | 'feed'>, sinal?: AbortSignal): Promise<FeedLido> {
  const p = ponte();
  const xml = p?.lerFeedDoPodcast
    ? String(await p.lerFeedDoPodcast(podcast.id))
    : await (await comPrazo(paraHttps(podcast.feed), 25_000, sinal)).text();
  return lerFeed(xml, podcast);
}

/** No PC: o mp3 de um episódio registado na casca; devolve o caminho para o `<audio>`. */
export async function registarEpisodioNaCasca(id: string, podcastId: string, url: string): Promise<string> {
  const registar = ponte()?.registarEpisodio;
  if (!registar) throw new Error("Couldn't play this episode.");
  return String(await registar(id, podcastId, url));
}
