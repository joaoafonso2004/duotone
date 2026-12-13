import type { Track } from '../types';

/**
 * Um episódio de podcast mandado a um amigo ou a um grupo (13/12, o relato de um
 * amigo do João: o "+" da conversa dizia "Couldn't share this item"). É o tipo
 * 'track' da `shared_items`, com `source: 'podcast'` e, no mesmo `track_data`, o que
 * falta a quem recebe para o tocar sem ter lido o feed: o id do podcast, o mp3 e o
 * feed (`supabase/partilhar-episodios.sql`).
 *
 * Vai sempre também escrito por extenso em `message` ("Podcast episode: …"):
 *  - uma app de antes disto, que não conhece episódios, mostra esse texto em vez de
 *    uma mensagem vazia;
 *  - sem o SQL corrido, o servidor recusa o cartão e segue só o texto.
 * Quem conhece o cartão tira-o do texto (`semOTextoDoEpisodio`).
 *
 * Puro: `scripts/test-partilhar-episodios.ts`.
 */
export type DadosDoEpisodio = { podcastId: string; url: string; feed: string | null };

const ENDERECO = /^https?:\/\/[^\s]+$/i;
const enderecoOuNada = (v: unknown): string | null =>
  typeof v === 'string' && v.length <= 2000 && ENDERECO.test(v) ? v : null;

/** O que um episódio traz a mais do que uma música, ou `null` se não se pode tocar. */
export function dadosDoEpisodio(valor: unknown): DadosDoEpisodio | null {
  if (!valor || typeof valor !== 'object') return null;
  const v = valor as Record<string, unknown>;
  if (v.source !== 'podcast' || typeof v.sourceId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(v.sourceId)) return null;
  const url = enderecoOuNada(v.url);
  if (!url || typeof v.podcastId !== 'string' || !/^[0-9]{1,15}$/.test(v.podcastId)) return null;
  return { podcastId: v.podcastId, url, feed: enderecoOuNada(v.feed) };
}

// ------------------------------------------------------------ quem os conhece

/** Os episódios que chegaram em mensagens: o `episodioConhecido` procura aqui no fim. */
const recebidos = new Map<string, DadosDoEpisodio>();
const MAXIMO_DE_RECEBIDOS = 300;

export function lembrarEpisodioRecebido(id: string, dados: DadosDoEpisodio): void {
  recebidos.delete(id);
  recebidos.set(id, dados);
  if (recebidos.size > MAXIMO_DE_RECEBIDOS) recebidos.delete(recebidos.keys().next().value as string);
}
export function episodioRecebido(id: string): DadosDoEpisodio | null {
  return recebidos.get(id) ?? null;
}
/** O feed de um podcast que só se conhece por uma mensagem (para abrir a página dele). */
export function feedRecebido(podcastId: string): string | null {
  for (const d of recebidos.values()) if (d.podcastId === podcastId && d.feed) return d.feed;
  return null;
}

/** Registado por `state/podcasts.ts`: a API não importa o estado. */
let quemConhece: (id: string) => DadosDoEpisodio | null = () => null;
export function registarQuemConheceOsEpisodios(fn: typeof quemConhece): void { quemConhece = fn; }

// ------------------------------------------------------------ mandar e ler

/** O `track_data` de um episódio, ou `null` se este aparelho não sabe onde está o mp3. */
export function episodioParaMandar(t: Track): Record<string, unknown> | null {
  const d = quemConhece(t.sourceId) ?? episodioRecebido(t.sourceId);
  if (!d) return null;
  const dados = {
    source: 'podcast', sourceId: t.sourceId, title: t.title.trim().slice(0, 500) || 'Episode',
    artist: t.artist?.slice(0, 500) ?? null,
    artworkUrl: t.artworkUrl && t.artworkUrl.length <= 2048 ? t.artworkUrl : null,
    durationSeconds: t.durationSeconds ?? null,
    podcastId: d.podcastId, url: d.url, feed: d.feed,
  };
  return dadosDoEpisodio(dados) ? dados : null;
}

/** "Podcast episode: JRE MMA Show #190 · The Joe Rogan Experience". */
export function textoDoEpisodio(t: Pick<Track, 'title' | 'artist'>): string {
  return `Podcast episode: ${t.title.trim()}${t.artist?.trim() ? ` · ${t.artist.trim()}` : ''}`;
}

/** A mensagem que vai: o episódio por extenso, e por baixo o que a pessoa escreveu. */
export function mensagemComOEpisodio(t: Pick<Track, 'title' | 'artist'>, mensagem?: string | null): string {
  const escrito = mensagem?.trim();
  return escrito ? `${textoDoEpisodio(t)}\n${escrito}` : textoDoEpisodio(t);
}

/** O que se mostra por cima do cartão: só o que a pessoa escreveu. */
export function semOTextoDoEpisodio(mensagem: string | null, t: Track | null): string | null {
  if (!mensagem || t?.source !== 'podcast') return mensagem;
  const texto = textoDoEpisodio(t);
  if (mensagem === texto) return null;
  return mensagem.startsWith(`${texto}\n`) ? mensagem.slice(texto.length + 1).trim() || null : mensagem;
}
