/** Descarregar as músicas que vêm a seguir, e a cópia de uma com idade. Saiu do `YouTubePlayerView.tsx` a 30/12. */
import { procurarCopia } from '../api/copiaDaFaixa';
import { analisarFimDaFaixa } from '../lib/caudaAnalisada';
import type { Prioridade } from '../lib/filaDeDownloads';
import { rememberLoudnessDb } from '../lib/loudnessCache';
import { applyPlaybackAlternative, rememberPlaybackAlternative } from '../lib/playbackAlternatives';
import { classificar, registarNaFila, rotulo as rotuloDaFalha, sinalDoErro, type TipoFalha } from '../lib/playbackDiagnostics';
import { getAudioQuality } from '../lib/prefs';
import { resolverEDescarregar } from '../lib/resolverEDescarregar';
import { analisarRitmoDaFaixa } from '../lib/ritmoGuardado';
import { cachedAudioFile, DOWNLOAD_ABORTED } from '../lib/youtubeCache';
import type { Track } from '../types';
import { temAutomixNativo } from '../../modules/duotone-audio';
import { useConnectivity } from './connectivity';
import { usePlayer } from './player';

/**
 * As cópias postas no lugar de um vídeo com idade (2/12). Uma destas que
 * também falhe salta, sem procurar a cópia da cópia: insistir acabava num
 * remix ou noutra gravação (a mesma regra do PC, `recoverUnavailableVideo`).
 */
const copiasPostas = new Set<string>();

/**
 * Procura a cópia de uma faixa com idade (ver `api/copiaDaFaixa.ts`). Só a
 * idade: um "removido" pode ser o limite de pedidos do YouTube disfarçado
 * ("This content isn't available"), e aí uma pesquisa por faixa só o piorava.
 */
export async function copiaParaAIdade(faixa: Track, tipo: TipoFalha): Promise<Track | null> {
  if (tipo !== 'restrito-idade' || copiasPostas.has(faixa.sourceId)) return null;
  if (useConnectivity.getState().offline) return null;
  const copia = await procurarCopia(faixa).catch(() => null);
  if (copia) copiasPostas.add(copia.sourceId);
  registarNaFila(copia
    ? `${faixa.sourceId}: ${rotuloDaFalha(tipo)}, another copy found (${copia.sourceId})`
    : `${faixa.sourceId}: ${rotuloDaFalha(tipo)}, no safe copy found`);
  return copia;
}

/** Resolve e descarrega uma faixa por conta. Nunca rejeita: falhar aqui é só
 * não ganhar tempo, e a reprodução tenta por si quando chegar a vez dela. */
export async function adiantarFaixa(
  daFila: Track,
  prioridade: Extract<Prioridade, 'seguinte' | 'adiantar'>,
  abandonada: () => boolean,
  eCopia = false,
): Promise<void> {
  // A cópia aprendida (2/12) é a que vai tocar (`playTrack`), por isso é essa
  // que se adianta.
  const faixa = eCopia ? daFila : await applyPlaybackAlternative(daFila).catch(() => daFila);
  try {
    if (faixa !== daFila && cachedAudioFile(faixa.sourceId).exists) return;
    const quality = await getAudioQuality();
    const { uri: uriLocal, stream } = await resolverEDescarregar(
      faixa.sourceId, quality, faixa.durationSeconds, { prioridade, shouldAbort: abandonada },
      // A loudness fica conhecida antes de tocar, por isso a normalização já
      // se aplica no primeiro segundo dela.
      (s) => rememberLoudnessDb(faixa.sourceId, s?.loudnessDb),
    );
    const duracao = faixa.durationSeconds || stream.durationSeconds || null;
    // Com o ficheiro em disco e tempo de sobra até esta faixa tocar, fica-se a
    // saber onde a MÚSICA dela acaba -- que raramente é onde o ficheiro acaba.
    // É o que impede o crossfade de cruzar a seguinte com o silêncio do fim.
    if (!abandonada() && uriLocal) void analisarFimDaFaixa(faixa.sourceId, uriLocal, duracao);
    // O AutoMix (25/10): o ritmo do início e do fim, uma vez, com tempo de
    // sobra até ela tocar. Guardado no aparelho; quente ou a poupar, não corre.
    if (!abandonada() && uriLocal && usePlayer.getState().automix && temAutomixNativo) {
      void analisarRitmoDaFaixa(faixa.sourceId, uriLocal);
    }
  } catch (err: any) {
    if (err?.message === DOWNLOAD_ABORTED) return;
    console.warn('[Smart Cache] Falha ao adiantar música:', err);
    // Uma que vem aí com idade: a cópia procura-se JÁ, com a app viva e com
    // tempo. Na vez dela, com o ecrã bloqueado, a app podia já não acordar
    // (2/12: a fila ficou parada 10 min). Fica aprendida, e a vez dela toca
    // a cópia já em disco.
    if (eCopia || abandonada()) return;
    const tipo: TipoFalha = err?.tipoConsolidado ?? classificar(sinalDoErro(err));
    const copia = await copiaParaAIdade(faixa, tipo);
    if (!copia || abandonada()) return;
    await rememberPlaybackAlternative(faixa.sourceId, copia.sourceId).catch(() => {});
    await adiantarFaixa(copia, prioridade, abandonada, true);
  }
}
