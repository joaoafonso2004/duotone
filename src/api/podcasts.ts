import { Platform } from 'react-native';
import { lerImagensDosEpisodios, MAXIMO_DE_IMAGENS, urlDasImagens } from '../lib/listaDeEpisodios';
import { lerFeedSemPrender, lerPesquisaDePodcasts, urlDaPesquisaDePodcasts, type FeedLido, type Podcast } from '../lib/podcasts';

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

/** Um feed grande (o do Joe Rogan tem 5,5 MB) pode parar a meio: o corpo também tem prazo. */
function corpoComPrazo(r: Response, ms: number): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const prazo = setTimeout(() => rejeitar(new Error("Couldn't load this podcast.")), ms);
    r.text().then((t) => { clearTimeout(prazo); resolver(t); }, (e) => { clearTimeout(prazo); rejeitar(e); });
  });
}

/**
 * O feed de um podcast, lido: os episódios do mais recente para o mais antigo. Só
 * os mais recentes se abrem, e aos poucos (`lerFeedSemPrender`): ler os 2796 do
 * Joe Rogan de uma vez prendia a app (10/12).
 */
export async function lerFeedDoPodcast(podcast: Pick<Podcast, 'id' | 'feed'>, sinal?: AbortSignal): Promise<FeedLido> {
  const p = ponte();
  const xml = p?.lerFeedDoPodcast
    ? String(await p.lerFeedDoPodcast(podcast.id))
    : await corpoComPrazo(await comPrazo(paraHttps(podcast.feed), 25_000, sinal), 45_000);
  return lerFeedSemPrender(xml, podcast);
}

/**
 * As imagens pequenas dos episódios, pelo id de cada um (13/12). A lista deixa ler a
 * resposta de qualquer página (`Access-Control-Allow-Origin: *`), por isso no PC vai
 * direto, sem a casca. Um pedido por podcast, e só com imagens em falta (`imagensAPedir`).
 */
export async function lerImagensDoPodcast(podcast: Pick<Podcast, 'id' | 'feed'>, quantas = MAXIMO_DE_IMAGENS): Promise<Record<string, string>> {
  const r = await comPrazo(urlDasImagens(podcast.id, quantas), 12_000);
  return lerImagensDosEpisodios(await r.json(), podcast.feed);
}

/** No PC: o mp3 de um episódio registado na casca; devolve o caminho para o `<audio>`. */
export async function registarEpisodioNaCasca(id: string, podcastId: string, url: string): Promise<string> {
  const registar = ponte()?.registarEpisodio;
  if (!registar) throw new Error("Couldn't play this episode.");
  return String(await registar(id, podcastId, url));
}
