import { useConnectivity } from '../state/connectivity';
import { feedbackReady, useRecommendationFeedback } from '../state/recommendationFeedback';
import { filtroDeExplicitas } from '../state/versoesClean';
import { chaveDoTitulo } from '../lib/albunsDoArtista';
import { artistasDoNome, chaveDeArtista, displayArtist, tituloNoLeitor } from '../lib/artistName';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { chavesDaMusica } from '../lib/identidadeDaMusica';
import { pareceMusica } from '../lib/musica';
import { infoDe, INFO_VAZIA } from '../lib/ordemDoArtista';
import { emRecuo } from '../lib/pedidosAoYouTube';
import { JANELA_DAS_OUVIDAS_MS, ouvidaEm } from '../lib/radio';
import { loteDoEstilo, porEstilo } from '../lib/radioDoArtista';
import { trackKey } from '../lib/shuffle';
import { foiSugeridaRecentemente } from '../lib/smartShuffle';
import type { Track } from '../types';
import { paginaDoArtista } from './albunsDoArtista';
import { getLibrary } from './library';
import { eCensurada, procurarCensuradas, versaoDeAudio } from './versaoDeAudio';
import { lerRadioPeloYtMusic, radioJaLido, reproducoesConhecidas } from './ytMusic';

const mistura = (videoId: string) => ({ playlistId: `RDAMVM${videoId}`, videoId, params: null });
const temRadio = (t: Track) => t.source === 'youtube' && /^[\w-]{11}$/.test(t.sourceId);

/** O primeiro nome: "Juice WRLD, Marshmello" é dele, e só com os dois juntos quase não havia músicas (31/12). */
const principal = (t: Track) => artistasDoNome(displayArtist(t))[0] ?? '';

/** Esta música tem um artista que se saiba? Sem ele não há Radio só dele. */
export function artistaDoRadio(t: Track | null | undefined): string | null {
  if (!t || t.source === 'podcast') return null;
  const nome = principal(t);
  return nome && nome !== 'Unknown artist' && chaveDeArtista(nome) ? nome : null;
}

/**
 * Um lote do Radio só deste artista, do estilo de `semente` (30/12, `lib/radioDoArtista.ts`).
 *
 * De onde vêm: o rádio desta música no YouTube Music (as dele que lá estão são as parecidas com ela),
 * a página dele (o catálogo e os anos, guardada no aparelho) e a biblioteca. Se as provadas não encherem
 * o lote, lê-se o rádio da mais parecida. **Custo**: um rádio, mais um ou dois se não chegar; cada um
 * vale 2 h e serve os lotes seguintes. Com o YouTube a recusar, só pergunta quem carregou (`aMao`), uma vez.
 *
 * Nunca traz outro artista. Vazio: não há mais nada dele que não esteja já na fila. Sem nada e com o
 * YouTube a recusar, falha: não se sabe se há, e quem pede volta a tentar (31/12).
 */
export async function fetchRadioDoArtista(
  semente: Track, exclude: readonly Track[], limit: number,
  jaDescobertas: ReadonlySet<string> = new Set(), ouvidas: ReadonlyMap<string, number> = new Map(), aMao = false,
): Promise<Track[]> {
  const nome = artistaDoRadio(semente);
  if (!nome || useConnectivity.getState().offline) return [];
  await feedbackReady();
  const alvo = chaveDeArtista(nome);
  const memo = new Map<Track, string[]>();
  const chavesDe = (t: Track) => { let c = memo.get(t); if (!c) { c = [trackKey(t), ...chavesDaMusica(t)]; memo.set(t, c); } return c; };
  const deles = new Map<Track, boolean>();
  const eDele = (t: Track) => { let e = deles.get(t); if (e === undefined) { e = chaveDeArtista(principal(t)) === alvo; deles.set(t, e); } return e; };

  const semExplicitas = await filtroDeExplicitas();
  let biblioteca: Track[] = [];
  try { biblioteca = (await lerFaixas(getLibrary)).filter(eDele); } catch { /* fica o que vier da rede */ }
  const minhas = new Set(biblioteca.flatMap(chavesDe));

  let restam = aMao ? 3 : 2;
  const lerRadio = async (t: Track): Promise<Track[] | null> => {
    if (!temRadio(t)) return null;
    const podePedir = restam > 0 && !emRecuo();
    // Da faixa de áudio (29/12): o rádio de um videoclipe traz as censuradas.
    const daqui = mistura(await versaoDeAudio(t, podePedir).catch(() => null) ?? t.sourceId);
    const lido = radioJaLido(daqui);
    if (lido) return lido;
    if (emRecuo()) restam = aMao ? Math.min(restam, 1) : 0;
    if (restam <= 0) return null;
    restam--;
    const faixas = await lerRadioPeloYtMusic(daqui).catch(() => []);
    return faixas.length ? faixas : null;
  };

  // A página lê-se do aparelho quase sempre; as duas ao mesmo tempo, que alguém está à espera.
  const [radioDela, pagina] = await Promise.all([
    lerRadio(semente),
    emRecuo() ? null : paginaDoArtista(nome, biblioteca.length ? biblioteca : [semente]).catch(() => null),
  ]);
  const info = pagina?.info ?? INFO_VAZIA;
  const daPagina = new Map<Track, ReturnType<typeof infoDe>>();
  const infoDa = (t: Track) => {
    let i = daPagina.get(t);
    if (i === undefined) { i = infoDe(info, t.sourceId, tituloNoLeitor(t), chaveDoTitulo); daPagina.set(t, i); }
    return i;
  };
  // Só as músicas recusadas. O "menos deste artista" deixava uma por lote, e aqui foi ele que se pediu (31/12).
  const recusadas = new Set(useRecommendationFeedback.getState().items.filter((p) => p.kind === 'track').map((p) => p.key));
  const fora = new Set(exclude.flatMap(chavesDe));
  const serve = (t: Track) => !eCensurada(t.sourceId) && !chavesDe(t).some((k) => fora.has(k))
    && (pareceMusica(t) || chavesDe(t).some((k) => minhas.has(k)));
  const radios: Track[][] = radioDela ? [radioDela] : [[]];
  const ordenar = () => {
    const limpas = (l: readonly Track[]) => semExplicitas(l.filter(eDele)).filter((t) => !recusadas.has(trackKey(t)) && serve(t));
    return porEstilo(semente, {
      // Com a posição de cada uma no rádio inteiro: é ela que diz o quanto se parecem.
      radios: radios.map((r) => { const ficam = new Set(limpas(r).map(trackKey)); return r.map((t) => (ficam.has(trackKey(t)) ? t : semente)); }),
      outras: limpas([...biblioteca, ...(pagina?.musicas ?? [])]),
      identidade: chavesDe, eDele, titulo: (t) => t.title,
      ano: (t) => { const i = infoDa(t); return i?.ano ?? (i?.anoAproximado != null ? Math.round(i.anoAproximado) : null); },
      reproducoes: (t) => infoDa(t)?.reproducoes ?? reproducoesConhecidas(t.sourceId),
    });
  };
  const desde = Date.now() - JANELA_DAS_OUVIDAS_MS;
  const quando = (t: Track) => ouvidaEm(chavesDe(t), ouvidas);
  const recente = (t: Track) => foiSugeridaRecentemente(chavesDe(t), jaDescobertas) || quando(t) > desde;

  // Faltam das provadas: o rádio da mais parecida (ou, sem rádio desta, o da versão oficial dela).
  let ordenadas = ordenar();
  const lidas = new Set([trackKey(semente)]);
  const daSemente = new Set(chavesDe(semente));
  for (let volta = 0; volta < 2; volta++) {
    if (ordenadas.filter((x) => x.provada && !recente(x.faixa)).length >= limit) break;
    const oficial = radioDela ? undefined : pagina?.musicas.find((t) => chavesDe(t).some((k) => daSemente.has(k)));
    const proxima = [...(oficial ? [oficial] : []), ...ordenadas.map((x) => x.faixa)].find((t) => temRadio(t) && !lidas.has(trackKey(t)));
    if (!proxima) break;
    lidas.add(trackKey(proxima));
    const radio = await lerRadio(proxima);
    if (radio) {
      // O da versão oficial é o desta música.
      if (proxima === oficial) radios[0] = radio; else radios.push(radio);
      ordenadas = ordenar();
    }
  }

  const lote = () => loteDoEstilo(ordenadas, recente, quando, limit);
  // As censuradas confirmam-se no catálogo, como no Radio de sempre; o lugar delas vai para a seguinte.
  const ate = Date.now() + (aMao ? 1500 : 4000);
  while (await procurarCensuradas(lote(), ate - Date.now())) ordenadas = ordenar();
  const final = lote();
  if (!final.length && emRecuo()) throw new Error('sem-resposta');
  return final;
}
