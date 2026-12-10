import AsyncStorage from '@react-native-async-storage/async-storage';
import { useConnectivity } from '../state/connectivity';
import { feedbackReady, filterSuggestions } from '../state/recommendationFeedback';
import { escutasNoAparelho } from './listeningStats';
import { topDoArtista, vizinhancaConfirmada, type FaixaDoCatalogo } from './catalogo';
import { procurarNoYouTube } from './descoberta';
import { idDaConta } from '../lib/idDaConta';
import { chavesDaMusica, chavesDeTodas, chavesDoCatalogo } from '../lib/identidadeDaMusica';
import { trackKey } from '../lib/shuffle';
import { tituloNoLeitor } from '../lib/artistName';
import { diaDe } from '../lib/misturaDoDia';
import { aEvitar, lerHistorico, registarDia } from '../lib/descobertasMostradas';
import { emRecuo } from '../lib/pedidosAoYouTube';
import { artistasRecentes, ineditasDoArtista, intercalar } from '../lib/artistasRecentes';
import type { Track } from '../types';

/**
 * "Not heard yet" no For you do Discover (10/12): músicas que nunca se ouviram dos
 * artistas que se andam a ouvir. Ver `lib/artistasRecentes.ts` para o porquê.
 *
 * Uma lista por dia, guardada no aparelho por conta (sem o `yt_cache`, que é uma
 * tabela do Supabase). O que custa, uma vez por dia: até 4 artistas no catálogo (a
 * vizinhança e o top já têm cache de 30 dias) e até `PROCURAS` pesquisas, duas de cada
 * vez, que ficam guardadas no aparelho (`procurasNoYouTube`). As mostradas nos últimos
 * dias vão para o fim, e as que entretanto se ouviram saem.
 */

/** Quantas por dia. */
export const INEDITAS_POR_DIA = 10;
/** De quantos artistas recentes. */
const ARTISTAS = 4;
/** No máximo isto de cada um (e o For you afasta-as, `ESPACO_DO_ARTISTA`). */
const POR_ARTISTA = 3;
/** Quão fundo se lê o top do artista: o top 15 das descobertas já está todo ouvido. */
const TOP_DAS_INEDITAS = 50;
/** Teto de pesquisas por dia (as que não se confirmam também contam). */
const PROCURAS = 14;
/** Dias em que uma mostrada vai para o fim. */
const DIAS_DAS_MOSTRADAS = 7;

const CHAVE = (conta: string) => `duotone:ineditas:${conta}`;

type Guardado = { dia: number; faixas: Track[]; mostradas: unknown };

async function lerGuardado(conta: string): Promise<Guardado | null> {
  try {
    const texto = await AsyncStorage.getItem(CHAVE(conta));
    const g = texto ? JSON.parse(texto) : null;
    if (!g || typeof g !== 'object' || typeof g.dia !== 'number' || !Array.isArray(g.faixas)) return null;
    return { dia: g.dia, faixas: g.faixas.filter((t: Track) => t && typeof t.sourceId === 'string'), mostradas: g.mostradas };
  } catch {
    return null;
  }
}

export async function ineditasDosTeus(
  biblioteca: readonly Track[],
  forcar = false,
  /** O que já está no ecrã (o refrescar). */
  jaSugeridas: ReadonlySet<string> = new Set(),
  limite = INEDITAS_POR_DIA,
): Promise<Track[]> {
  const conta = await idDaConta();
  if (!conta) return [];
  const dia = diaDe();
  const guardado = await lerGuardado(conta);
  if (!forcar && guardado?.dia === dia && guardado.faixas.length) return filterSuggestions(guardado.faixas);
  if (useConnectivity.getState().offline || emRecuo()) return guardado ? filterSuggestions(guardado.faixas) : [];
  await feedbackReady();
  const rows = await escutasNoAparelho();
  if (!rows?.length) return [];

  const recentes = artistasRecentes(rows, Date.now(), ARTISTAS);
  if (!recentes.length) return [];
  // Tudo o que alguma vez se ouviu e o que já se tem, pela música (qualquer versão).
  const comoFaixa = (r: { source: string; sourceId: string; title: string; artist: string | null }) =>
    ({ source: r.source, sourceId: r.sourceId, title: r.title, artist: r.artist }) as Track;
  const ouvidas = new Set<string>([
    ...chavesDeTodas(rows.map(comoFaixa)), ...chavesDeTodas(biblioteca), ...jaSugeridas,
  ]);
  for (const r of rows) ouvidas.add(`${r.source}:${r.sourceId}`);
  const historico = lerHistorico(guardado?.mostradas);
  const mostradas = aEvitar(historico, dia, DIAS_DAS_MOSTRADAS);
  // A refrescar, as de hoje também vão para o fim.
  if (forcar && guardado?.dia === dia) {
    for (const t of guardado.faixas) for (const k of chavesDoCatalogo({ titulo: t.title, artista: t.artist ?? '' })) mostradas.add(k);
  }

  // Uma ida ao catálogo de cada vez: são poucos artistas, e não há pressa.
  const porArtista: FaixaDoCatalogo[][] = [];
  for (const a of recentes) {
    const provas = a.amostra.map((f) => tituloNoLeitor({ source: f.source, title: f.title, artist: f.artist })).filter(Boolean);
    const viz = await vizinhancaConfirmada(a.nome, provas).catch(() => null);
    if (!viz) continue;
    const top = await topDoArtista(viz.artista.id, TOP_DAS_INEDITAS).catch(() => [] as FaixaDoCatalogo[]);
    const novas = ineditasDoArtista(top, chavesDoCatalogo, ouvidas, mostradas, POR_ARTISTA);
    if (novas.length) porArtista.push(novas);
  }
  const desejadas = intercalar(porArtista).slice(0, PROCURAS);

  const saida: Track[] = [];
  const vistas = new Set<string>();
  for (let i = 0; i < desejadas.length && saida.length < limite; i += 2) {
    if (emRecuo()) break;
    const achadas = await Promise.all(desejadas.slice(i, i + 2).map((f) => procurarNoYouTube(f).catch(() => null)));
    for (const t of achadas) {
      if (!t || saida.length >= limite) continue;
      const k = trackKey(t);
      // O upload que se achou pode ser uma versão que já se ouviu.
      if (vistas.has(k) || ouvidas.has(k) || chavesDaMusica(t).some((c) => ouvidas.has(c))) continue;
      vistas.add(k);
      saida.push(t);
    }
  }
  const faixas = filterSuggestions(saida);
  // Uma lista vazia não se guarda: amanhã (ou na próxima abertura) tenta-se outra vez.
  if (faixas.length) {
    const chaves = faixas.flatMap((t) => [trackKey(t), ...chavesDoCatalogo({ titulo: t.title, artista: t.artist ?? '' })]);
    const novo: Guardado = { dia, faixas, mostradas: registarDia(historico, dia, chaves) };
    await AsyncStorage.setItem(CHAVE(conta), JSON.stringify(novo)).catch(() => {});
  }
  return faixas;
}
