import { useConnectivity } from '../state/connectivity';
import { feedbackReady, filterSuggestions } from '../state/recommendationFeedback';
import { filtroDeExplicitas } from '../state/versoesClean';
import { escutasNoAparelho } from './listeningStats';
import { getLikedSongs } from './library';
import { lerRadioPeloYtMusic } from './ytMusic';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { cederParaInterface } from '../lib/trabalhoLocal';
import { chaveDeArtista, displayArtist } from '../lib/artistName';
import { chavesDaMusica, chavesDeTodas } from '../lib/identidadeDaMusica';
import { juntarParecidas, musicasDeOndePartir } from '../lib/gostoDoMomento';
import { diaDe } from '../lib/misturaDoDia';
import { pareceMusica } from '../lib/musica';
import { emRecuo } from '../lib/pedidosAoYouTube';
import { trackKey } from '../lib/shuffle';
import type { PlayRow } from '../lib/listeningStats';
import type { Track } from '../types';

/**
 * Músicas parecidas com as que se ouvem e se guardam agora (28/12, o João: "as
 * recomendações pouco ou nada seguem aquilo que ouço"). Metade do que ele guardou em
 * dezembro são uploads "slowed", remixes e artistas pequenos: não há artista que o
 * catálogo conheça, e por isso nada disso chegava à Home. O rádio de UMA música do
 * YouTube Music parte da música, e esses servem tão bem como os outros.
 *
 * Custo: `MUSICAS_POR_DIA` pedidos por dia ao YouTube (os mesmos no dia todo, com
 * memória de 2 h). Nas descobertas do dia tomam o lugar de cerca de vinte pesquisas.
 */
const MUSICAS_POR_DIA = 4;
const temRadio = (t: Track) => t.source === 'youtube' && /^[\w-]{11}$/.test(t.sourceId);
/** Instrumentais para vender, que o rádio de um remix traz. */
const BATIDA_PARA_VENDER = /\btype beat\b|\[free\]|\(free\)/i;

const comoFaixa = (r: PlayRow): Track => ({
  source: r.source as Track['source'], sourceId: r.sourceId, title: r.title, artist: r.artist,
  album: null, artworkUrl: r.artworkUrl, durationSeconds: r.durationSeconds,
});

/** Tudo o que alguma vez se ouviu, pela música; uma vez por histórico e aos bocados. */
const ouvidasPorHistorico = new WeakMap<readonly PlayRow[], Promise<Set<string>>>();
function ouvidasAlgumaVez(rows: readonly PlayRow[]): Promise<Set<string>> {
  let p = ouvidasPorHistorico.get(rows);
  if (!p) {
    p = (async () => {
      const porFaixa = new Map<string, Track>();
      for (const r of rows) {
        const k = `${r.source}:${r.sourceId}`;
        if (!porFaixa.has(k)) porFaixa.set(k, comoFaixa(r));
      }
      const saida = new Set<string>(porFaixa.keys());
      const faixas = [...porFaixa.values()];
      for (let i = 0; i < faixas.length; i += 200) {
        for (const k of chavesDeTodas(faixas.slice(i, i + 200))) saida.add(k);
        if (i + 200 < faixas.length) await cederParaInterface();
      }
      return saida;
    })();
    ouvidasPorHistorico.set(rows, p);
  }
  return p;
}

export async function parecidasComAsTuas(
  biblioteca: readonly Track[],
  limite: number,
  evitar: ReadonlySet<string> = new Set(),
): Promise<Track[]> {
  if (limite <= 0 || useConnectivity.getState().offline || emRecuo()) return [];
  const rows = await escutasNoAparelho().catch(() => null) ?? [];
  const gostadas = await lerFaixas(getLikedSongs).catch(() => [] as Track[]);
  const deQuem = (t: Track) => chaveDeArtista(displayArtist(t));
  const partida = musicasDeOndePartir(
    rows.flatMap((r) => {
      const em = Date.parse(r.playedAt);
      const faixa = comoFaixa(r);
      return Number.isFinite(em) && temRadio(faixa) ? [{ em, faixa }] : [];
    }),
    gostadas.filter(temRadio), trackKey, deQuem, diaDe(), MUSICAS_POR_DIA,
  );
  if (!partida.length) return [];
  await feedbackReady();

  const listas: Track[][] = [];
  for (let i = 0; i < partida.length && !emRecuo(); i += 2) {
    listas.push(...await Promise.all(partida.slice(i, i + 2).map((t) =>
      lerRadioPeloYtMusic({ playlistId: `RDAMVM${t.sourceId}`, videoId: t.sourceId, params: null }).catch(() => [] as Track[]))));
  }
  if (!listas.some((l) => l.length)) return [];
  const [ouvidas, semExplicitas] = await Promise.all([ouvidasAlgumaVez(rows), filtroDeExplicitas()]);
  const tidas = new Set(biblioteca.map(trackKey));
  for (const k of chavesDeTodas(gostadas)) tidas.add(k);
  const chavesDe = (t: Track) => [trackKey(t), ...chavesDaMusica(t)];
  const serve = (t: Track) => pareceMusica(t) && !BATIDA_PARA_VENDER.test(t.title)
    && !chavesDe(t).some((k) => tidas.has(k) || ouvidas.has(k) || evitar.has(k));
  return juntarParecidas(listas.map((l) => filterSuggestions(semExplicitas(l))), serve, chavesDe, deQuem, limite);
}
