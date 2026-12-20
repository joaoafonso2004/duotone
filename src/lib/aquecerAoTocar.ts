import type { Track } from '../types';
import { isAudioCached } from './youtubeCache';
import { resolveYouTubeStream } from '../api/ytstream';
import { codecParaTocarJa } from './codecDeAudio';
import { ligacaoParaTransmitir } from '../state/saudeDoStream';
import { getAudioQuality } from './prefs';
import { preCarregarCapasGrandes } from '../state/capasGrandes';
import { comCatalogo } from '../state/catalogoDeFaixas';
import { useConnectivity } from '../state/connectivity';

/**
 * A capa grande do leitor (1280 px) pede-se no instante em que o dedo POUSA, sem
 * a espera do áudio (8/12, o João: "a capa abre sempre com pouca resolução e só
 * passado uns segundos fica HD"). Só começava no toque, e a abertura mostrava a
 * miniatura de 320 px até a mola assentar. Do pousar ao largar vão ~100 ms, o
 * bastante para a grande chegar em Wi-Fi: a abertura usa-a logo
 * (`capaGrandePronta`). Um scroll que começa numa linha custa uma imagem.
 */
export function aquecerCapaAoPousar(track: Track): void {
  if (useConnectivity.getState().offline) return;
  // A que o leitor vai mostrar: a do catálogo, se ele já a conhece (20/12).
  preCarregarCapasGrandes([comCatalogo(track)]);
}

/**
 * Começar a resolver a música quando o dedo POUSA na linha (7/10, iPhone).
 *
 * Tocar numa música só começava a pedir o endereço do áudio ao YouTube depois
 * de o dedo sair, de a store mudar e de o leitor reagir. Isto pede-o mais
 * cedo, pelo MESMO caminho do leitor (`resolveYouTubeStream` com a mesma
 * qualidade): a resolução em curso é partilhada (`resolucoesEmCurso`), por
 * isso o leitor junta-se a esta em vez de começar outra.
 *
 * Só resolve -- não descarrega: um toque que afinal era o começo de um scroll
 * custa um pedido pequeno, e não um ficheiro. E só depois de
 * `ESPERA_AO_POUSAR_MS` com o dedo parado: um scroll cancela o toque antes
 * disso. No PC não existe (`aquecerAoTocar.web.ts`): o leitor de lá é o do
 * YouTube.
 */
export const ESPERA_AO_POUSAR_MS = 90;
/** A mesma música aquecida há menos disto não se aquece outra vez. */
export const REAQUECER_DEPOIS_MS = 60_000;

const aquecidas = new Map<string, number>();

/** A decisão, sem efeitos (testada em `scripts/test-aquecer-ao-tocar.ts`). */
export function deveAquecer(o: { fonte: string; emCache: boolean; aquecidaEm: number | undefined; agora: number }): boolean {
  if (o.fonte !== 'youtube' || o.emCache) return false;
  return o.aquecidaEm === undefined || o.agora - o.aquecidaEm >= REAQUECER_DEPOIS_MS;
}

export function aquecerAoTocar(track: Track): void {
  const agora = Date.now();
  let emCache = false;
  try { emCache = isAudioCached(track.sourceId); } catch { /* sem cache lida, resolve-se */ }
  if (!deveAquecer({ fonte: track.source, emCache, aquecidaEm: aquecidas.get(track.sourceId), agora })) return;
  aquecidas.set(track.sourceId, agora);
  if (aquecidas.size > 50) aquecidas.delete(aquecidas.keys().next().value!);
  void getAudioQuality()
    // O mesmo codec do leitor (AAC quando pode transmitir), para ele se juntar a esta.
    .then((qualidade) => resolveYouTubeStream(track.sourceId, qualidade, false, codecParaTocarJa(track.sourceId, qualidade, !!ligacaoParaTransmitir())))
    // Falhar aqui não é nada: o leitor resolve como sempre, e diz o que correu mal.
    .catch(() => { aquecidas.delete(track.sourceId); });
}
