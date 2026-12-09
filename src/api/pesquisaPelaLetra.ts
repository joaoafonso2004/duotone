import { fetchLyrics } from './lyrics';
import { procurarCancoes } from './ytMusic';
import { lyricsIdentity } from '../lib/lyricsMatch';
import { versoQueBate, type VersoQueBate } from '../lib/pesquisaPelaLetra';
import type { Track } from '../types';

/**
 * A pesquisa pela letra (9/12, `lib/pesquisaPelaLetra.ts`): as canções do
 * YouTube Music para uma pergunta que parece um verso. É um pedido, o mesmo da
 * importação (`procurarCancoes`), e só com 4 palavras ou mais.
 */
export async function cancoesPelaLetra(pergunta: string, sinal?: AbortSignal): Promise<Track[]> {
  const cancoes = await procurarCancoes(pergunta, sinal);
  return cancoes.map((c) => ({
    source: 'youtube' as const,
    sourceId: c.videoId,
    title: c.titulo,
    artist: c.artista,
    album: c.album,
    artworkUrl: `https://i.ytimg.com/vi/${c.videoId}/hqdefault.jpg`,
    durationSeconds: c.duracaoSec,
  }));
}

/**
 * A linha da letra que bate com o que se escreveu. Só o lrclib, como as letras
 * do Discover: sem o `videoId`, o `fetchLyrics` não vai ao YouTube Music. Uma
 * por canção mostrada (no máximo 3 por pesquisa), guardada na sessão; uma falha
 * não fica.
 */
const versos = new Map<string, VersoQueBate | null>();
const VERSOS_ATE = 60;

export async function versoDaCancao(t: Track, pergunta: string): Promise<VersoQueBate | null> {
  const chave = `${t.sourceId}|${pergunta.trim().toLowerCase()}`;
  if (versos.has(chave)) return versos.get(chave) ?? null;
  const id = lyricsIdentity(t);
  try {
    const d = await fetchLyrics(id.title, id.artist, t.durationSeconds ?? undefined);
    const linhas = !d || d.instrumental ? [] : d.parsedLines.length ? d.parsedLines.map((l) => l.text) : String(d.plainLyrics ?? '').split('\n');
    const verso = versoQueBate(linhas, pergunta);
    versos.set(chave, verso);
    while (versos.size > VERSOS_ATE) versos.delete(versos.keys().next().value!);
    return verso;
  } catch {
    return null;
  }
}
