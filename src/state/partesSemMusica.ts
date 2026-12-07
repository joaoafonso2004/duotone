import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { create } from 'zustand';
import { chaveDoCorte, corteDaLinha, inicioEmMs, type Corte } from '../lib/corteDaFaixa';
import {
  aparar, corteDasPartes, enderecoDoPedido, lerGuardado, partesDaResposta, precisaDePedir, prefixoDoPedido,
  type EntradaSemMusica,
} from '../lib/partesSemMusica';
import { registarNaFila } from '../lib/playbackDiagnostics';
import { getSaltarPartesSemMusica, setSaltarPartesSemMusica } from '../lib/prefs';
import type { Track } from '../types';
import { useConnectivity } from './connectivity';
import { corteAoTocar, registarCorteSemMusica, usePlayer } from './player';

/**
 * "Skip non-music parts" (7/12, `lib/partesSemMusica.ts`): as marcas guardadas, a
 * opção das Definições (ligada de origem) e quem as vai buscar. O leitor lê-as pelo
 * `corteAoTocar` (registado aqui, sem a store do leitor importar este módulo).
 */
type Estado = { ligado: boolean; entradas: Record<string, EntradaSemMusica> };
export const usePartesSemMusica = create<Estado>(() => ({ ligado: true, entradas: {} }));

const CHAVE = 'semMusica:v1';
const ESPERA_DO_PEDIDO_MS = 5000;
/** Depois de uma falha (rede, servidor), não se volta a perguntar pelo mesmo vídeo tão cedo. */
const PAUSA_DEPOIS_DE_FALHAR_MS = 10 * 60 * 1000;

const aPedir = new Set<string>();
const falhou = new Map<string, number>();
let ligadoAoLeitor = false;
let gravar: ReturnType<typeof setTimeout> | null = null;

function eDoYouTube(faixa: Track | null | undefined): faixa is Track {
  return !!faixa && faixa.source === 'youtube' && /^[\w-]{11}$/.test(faixa.sourceId);
}

/**
 * O corte que as marcas dão a esta faixa, ou `null`: com a opção desligada, sem
 * marcas, ou com um início e fim escolhidos à mão (esses ganham sempre, o
 * "Reset" incluído). A Jam e o amigo trata-os o `corteAoTocar`.
 */
export function corteSemMusica(faixa: Track | null | undefined, duracaoS?: number | null): Corte | null {
  if (!eDoYouTube(faixa)) return null;
  const { ligado, entradas } = usePartesSemMusica.getState();
  if (!ligado) return null;
  const entrada = entradas[faixa.sourceId];
  if (!entrada || entrada.p.length === 0) return null;
  if (usePlayer.getState().ajustesPorFaixa[chaveDoCorte(faixa)]) return null;
  const d = duracaoS ?? faixa.durationSeconds ?? null;
  return corteDaLinha(corteDasPartes(entrada.p, d), d);
}

/** O mesmo, para os ecrãs: volta a desenhar quando as marcas chegam. */
export function useCorteSemMusica(faixa: Track | null | undefined, duracaoS?: number | null): Corte | null {
  usePartesSemMusica((s) => s.ligado);
  usePartesSemMusica((s) => (faixa ? s.entradas[faixa.sourceId] : undefined));
  usePlayer((s) => (faixa ? s.ajustesPorFaixa[chaveDoCorte(faixa)] : undefined));
  return corteSemMusica(faixa, duracaoS);
}

function guardarNoDisco(): void {
  if (gravar) clearTimeout(gravar);
  gravar = setTimeout(() => {
    gravar = null;
    void AsyncStorage.setItem(CHAVE, JSON.stringify(usePartesSemMusica.getState().entradas)).catch(() => {});
  }, 2000);
}

/**
 * Vai buscar as marcas de uma faixa, se ainda não as há (ou já são velhas). Um
 * pedido de cada vez por vídeo; sem rede, depois de uma falha recente ou com a
 * opção desligada, nada.
 */
async function verFaixa(faixa: Track): Promise<void> {
  const id = faixa.sourceId;
  const agora = Date.now();
  if (!usePartesSemMusica.getState().ligado || aPedir.has(id)) return;
  if (!precisaDePedir(usePartesSemMusica.getState().entradas[id], agora)) return;
  if ((falhou.get(id) ?? 0) > agora - PAUSA_DEPOIS_DE_FALHAR_MS) return;
  if (useConnectivity.getState().offline) return;
  aPedir.add(id);
  const controlo = new AbortController();
  const prazo = setTimeout(() => controlo.abort(), ESPERA_DO_PEDIDO_MS);
  try {
    const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, id);
    const resposta = await fetch(enderecoDoPedido(prefixoDoPedido(hash)), { signal: controlo.signal });
    // 404: nenhum vídeo com este prefixo tem marcas. É uma resposta, não uma falha.
    if (resposta.status !== 404 && !resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const partes = resposta.status === 404 ? [] : partesDaResposta(await resposta.json(), id);
    const entradas = aparar({ ...usePartesSemMusica.getState().entradas, [id]: { p: partes, t: Date.now() } });
    usePartesSemMusica.setState({ entradas });
    guardarNoDisco();
    if (partes.length > 0) aplicarAQueToca(faixa);
  } catch {
    falhou.set(id, Date.now());
  } finally {
    clearTimeout(prazo);
    aPedir.delete(id);
  }
}

/**
 * As marcas chegaram com a música já a tocar (a primeira, tocada agora, sem tempo
 * para as ir buscar antes): se ainda está na intro, salta-a. Só nos primeiros
 * segundos, para não puxar quem voltou atrás de propósito; a resolver não é
 * preciso, o motor lê o início ao arrancar.
 */
function aplicarAQueToca(faixa: Track): void {
  const p = usePlayer.getState();
  if (!p.current || p.current.source !== faixa.source || p.current.sourceId !== faixa.sourceId) return;
  if (p.activeBackend === 'resolving') return;
  const inicio = inicioEmMs(corteAoTocar(p.current));
  if (inicio <= 0 || p.positionMs > 10_000 || p.positionMs >= inicio - 1000) return;
  registarNaFila(`${faixa.sourceId}: non-music intro, jumped to ${Math.round(inicio / 1000)} s`);
  void p.seekTo(inicio);
}

/** A que toca primeiro, depois a seguinte: quando chegar a vez dela, já se sabe. */
function verAsDeAgora(): void {
  const p = usePlayer.getState();
  if (!usePartesSemMusica.getState().ligado) return;
  const atual = p.current;
  const seguinte = p.proximaFaixa();
  void (async () => {
    if (eDoYouTube(atual)) await verFaixa(atual);
    if (eDoYouTube(seguinte)) await verFaixa(seguinte);
  })();
}

/** No arranque (`App.tsx`): a opção, as marcas guardadas, e ouvir as trocas de música. */
export function ligarPartesSemMusica(): void {
  if (ligadoAoLeitor) return;
  ligadoAoLeitor = true;
  registarCorteSemMusica(corteSemMusica);
  void Promise.all([getSaltarPartesSemMusica(), AsyncStorage.getItem(CHAVE)])
    .then(([ligado, texto]) => {
      const lidas = lerGuardado(texto);
      // O que chegou entretanto (um pedido mais rápido do que o disco) ganha ao lido.
      usePartesSemMusica.setState((s) => ({ ligado, entradas: { ...lidas, ...s.entradas } }));
      verAsDeAgora();
    })
    .catch(() => {});
  usePlayer.subscribe((s, p) => {
    if (s.current !== p.current || s.queue !== p.queue || s.queueIndex !== p.queueIndex) verAsDeAgora();
  });
}

/** Muda a opção: vale já, a partir do próximo arranque de uma música. */
export function saltarPartesSemMusica(ligado: boolean): void {
  usePartesSemMusica.setState({ ligado });
  void setSaltarPartesSemMusica(ligado);
  if (ligado) verAsDeAgora();
}
