import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { dizClean, faixaDeAudioDe, perguntaAoCatalogo, temExplicita } from '../lib/cleanNaBiblioteca';
import { explicitasPermitidas } from '../lib/explicitas';
import type { Track } from '../types';
import { versoesNoCatalogo } from './catalogo';
import { guardarProcura, procuraGuardada } from './procurasNoYouTube';
import { marcaDoRadio, procurarCancoes } from './ytMusic';

/**
 * O Radio sem versões censuradas (29/12, o João: "o radio está a recomendar musicas censuradas").
 *
 * O rádio de um VIDEOCLIPE só traz videoclipes, e esses nunca dizem qual é explícito (medido: 0 marcas
 * em 100); muitos têm o som cortado. O rádio da FAIXA DE ÁUDIO da mesma música traz faixas de áudio,
 * com a marca e na versão explícita (medido: 49 em 50). Por isso parte-se dela.
 *
 * Custa uma pesquisa de canções por música de onde se parte, guardada 30 dias no aparelho.
 */
export async function versaoDeAudio(t: Track, podePedir: boolean): Promise<string | null> {
  // Com as explícitas desligadas, um rádio só de explícitas ficava vazio: fica o da própria.
  if (!explicitasPermitidas()) return null;
  if (marcaDoRadio(t.sourceId)?.audio) return t.sourceId;
  const chave = `audio:${t.sourceId}`;
  const guardada = await procuraGuardada(chave);
  if (guardada) return guardada.faixa?.sourceId ?? null;
  if (!podePedir) return null;
  const artista = displayArtist(t), titulo = tituloDaFaixa(t);
  if (!artista || !titulo) return null;
  const cancoes = await procurarCancoes(`${artista} ${titulo}`).catch(() => []);
  // Vazia é uma recusa ou uma falha, não um "não existe": não se guarda.
  if (!cancoes.length) return null;
  const achada = faixaDeAudioDe({ titulo, artistas: [artista], duracaoSec: t.durationSeconds }, cancoes);
  guardarProcura(chave, achada ? {
    source: 'youtube', sourceId: achada.videoId, title: achada.titulo, artist: achada.artista, album: null,
    artworkUrl: null, durationSeconds: achada.duracaoSec,
  } : null);
  return achada?.videoId ?? null;
}

/** Faixas de áudio sem marca que o catálogo diz terem versão explícita: são a censurada. */
const vistas = new Map<string, boolean>();
const TETO_DE_VISTAS = 3000;

export const eCensurada = (id: string): boolean => vistas.get(id) === true;

/**
 * Confirma no catálogo (Deezer, nada ao YouTube) as faixas de áudio que vieram sem a marca de
 * explícita. `true` se apareceu alguma censurada. Espera até `prazoMs`; o que não chegar a tempo
 * continua por trás e fica sabido para o lote seguinte. Um videoclipe não prova nada: não se vê.
 */
export async function procurarCensuradas(faixas: readonly Track[], prazoMs: number): Promise<boolean> {
  if (!explicitasPermitidas()) return false;
  const porVer = faixas.filter((t) => {
    const m = marcaDoRadio(t.sourceId);
    return !!m?.audio && !m.explicita && !vistas.has(t.sourceId) && !dizClean(t.title);
  });
  if (!porVer.length || prazoMs <= 0) return false;
  let alguma = false;
  const trabalho = Promise.all(porVer.map(async (t) => {
    const alvo = { titulo: t.title, artistas: [displayArtist(t)], duracaoSec: t.durationSeconds };
    const r = await versoesNoCatalogo(perguntaAoCatalogo(alvo)).catch(() => null);
    if (!r) return;
    const censurada = temExplicita(alvo, r) === 'sim';
    vistas.set(t.sourceId, censurada);
    if (vistas.size > TETO_DE_VISTAS) vistas.delete(vistas.keys().next().value!);
    if (censurada) alguma = true;
  }));
  let relogio: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([trabalho, new Promise((r) => { relogio = setTimeout(r, prazoMs); })]);
  clearTimeout(relogio);
  return alguma;
}
