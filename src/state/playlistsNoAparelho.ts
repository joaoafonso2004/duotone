import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { Track } from '../types';
import { getPlaylistTracks, ouvirMusicasNovas, relerPlaylist } from '../api/playlists';
import { lerFaixasDasPlaylists } from '../api/playlistSnapshot';
import { aoVoltar } from '../lib/aoVoltar';
import {
  cancelarDownloadDaLista, descarregarLista, estadoDoDownloadDaLista, podeDescarregar, situacaoDoDownloadDe,
} from '../lib/descarregarFaixa';
import { bytesEstimados } from '../lib/downloadDaLista';
import { useDownloadsFixados } from '../lib/downloadsFixados';
import { downloadsCabem, limiteParaGuardar } from '../lib/limiteDoAudio';
import { setLimiteDoAudio } from '../lib/prefs';
import { definirLimiteDoAudioGuardado, limiteDoAudioGuardado } from '../lib/youtubeCache';
import { useAuth } from './auth';
import { useConnectivity } from './connectivity';
import { usePlaylists } from './playlists';

/**
 * As playlists que se mantêm descarregadas (iPhone, 29/12, a A de
 * `docs/playlists-sempre-descarregadas-maquete.html`): liga-se na folha do "Download", e cada
 * música que lá entre descarrega sozinha, como nas Liked Songs (`state/gostadasNoAparelho.ts`).
 *
 * Quem descarrega é o lote de sempre (uma de cada vez, à espera do Wi-Fi). Aqui só se sabe QUE
 * playlists, e quando ver o que entrou: ao abrir a app, quando a rede volta, quando se junta uma
 * música neste iPhone, e com a página dela aberta. O que sai da playlist não se apaga.
 *
 * Do aparelho e da conta: um iPhone novo não começa a descarregar gigas sozinho.
 *
 * O custo: as próprias vêm da cópia local, com um pedido pequeno a confirmar a revisão. As de
 * outra pessoa leem-se inteiras (~150 KB por 500 músicas), por isso no máximo de 6 em 6 horas:
 * até 4 leituras por dia por playlist, ~0,6 MB.
 */
type Mantida = {
  /** É minha: há cópia local dela. */
  propria: boolean;
  /** Estava nas minhas Playlists ao ligar: se de lá sair (apagada, ou saí dela), deixa-se. */
  naLista: boolean;
  /** Quando se leu pela última vez, só nas de outra pessoa. */
  lidaEm?: number;
};
type Estado = {
  conta: string | null;
  mantidas: Record<string, Mantida>;
  /** As que têm músicas novas que o limite de armazenamento não deixa guardar. */
  semEspaco: Record<string, true>;
};
export const usePlaylistsNoAparelho = create<Estado>(() => ({ conta: null, mantidas: {}, semEspaco: {} }));

export const DE_OUTRA_PESSOA_MS = 6 * 60 * 60_000;
const CHAVE_DO_DISCO = 'duotone:playlists-mantidas:v1:';
export const chaveDoDownloadDaPlaylist = (id: string) => `playlist:${id}`;
export const mantida = (id: string) => !!usePlaylistsNoAparelho.getState().mantidas[id];

const contaAgora = (): string | null => {
  const a = useAuth.getState();
  return a.session?.user.id ?? a.offlineUserId ?? null;
};

let aGravar: Promise<void> = Promise.resolve();
/** Por ordem, e sempre o estado do momento: duas mudanças seguidas não se atropelam. */
function gravar(): Promise<void> {
  aGravar = aGravar.then(async () => {
    const { conta, mantidas } = usePlaylistsNoAparelho.getState();
    if (conta) await AsyncStorage.setItem(CHAVE_DO_DISCO + conta, JSON.stringify(mantidas));
  }).catch(() => {});
  return aGravar;
}

async function lerDaConta(): Promise<void> {
  const conta = contaAgora();
  if (conta === usePlaylistsNoAparelho.getState().conta) return;
  // Saiu ou mudou de conta: as da anterior param já.
  const antigas = Object.keys(usePlaylistsNoAparelho.getState().mantidas);
  usePlaylistsNoAparelho.setState({ conta: null, mantidas: {}, semEspaco: {} });
  for (const id of antigas) void cancelarDownloadDaLista(chaveDoDownloadDaPlaylist(id));
  if (!conta) return;
  await aGravar;
  let mantidas: Record<string, Mantida> = {};
  // Uma leitura que falha não é "nenhuma": a escrita seguinte apagava as que lá estão.
  const cru = await AsyncStorage.getItem(CHAVE_DO_DISCO + conta).catch(() => undefined);
  if (cru === undefined) return;
  try {
    const guardado = JSON.parse(cru ?? '{}');
    if (guardado && typeof guardado === 'object' && !Array.isArray(guardado)) mantidas = guardado;
  } catch { /* ilegível: nenhuma */ }
  if (contaAgora() !== conta || usePlaylistsNoAparelho.getState().conta) return;
  usePlaylistsNoAparelho.setState({ conta, mantidas });
  void verTodas();
}

/** Os bytes de tudo o que se pediu para ficar no iPhone, com estas músicas também. */
function bytesDeTudo(faixas: readonly Track[]): number {
  const duracoes = new Map<string, number | null | undefined>();
  for (const [id, p] of Object.entries(useDownloadsFixados.getState().registo.pedidos)) duracoes.set(id, p.faixa?.durationSeconds);
  for (const t of faixas) duracoes.set(t.sourceId, t.durationSeconds);
  return bytesEstimados([...duracoes.values()]);
}

/** O limite a que é preciso subir para manter estas músicas, ou `null` se o de agora chega. */
export function limiteQuePede(faixas: readonly Track[]): number | null {
  return limiteParaGuardar(bytesDeTudo(faixas.filter(podeDescarregar)), limiteDoAudioGuardado());
}

export function subirOLimite(bytes: number): void {
  definirLimiteDoAudioGuardado(bytes);
  void setLimiteDoAudio(bytes).catch(() => {});
}

function marcarSemEspaco(id: string, sim: boolean): void {
  const { semEspaco } = usePlaylistsNoAparelho.getState();
  if (!!semEspaco[id] === sim) return;
  const novo = { ...semEspaco };
  if (sim) novo[id] = true; else delete novo[id];
  usePlaylistsNoAparelho.setState({ semEspaco: novo });
}

/**
 * Descarrega o que entrou. Só o que nunca se pediu: uma que falhou, ou que o limite deitou
 * fora, já tem quem a retome com conta e medida (`state/retomarDownloads.ts`). E só se couber:
 * passar o limite apagava os downloads mais antigos para dar lugar a estes.
 */
export function juntarAsNovas(id: string, faixas: readonly Track[]): void {
  if (!mantida(id) || useDownloadsFixados.getState().carregado !== 'ok') return;
  const todas = faixas.filter(podeDescarregar);
  const novas = todas.filter((t) => situacaoDoDownloadDe(t) === 'nenhum');
  const cabem = !novas.length || downloadsCabem(bytesDeTudo(todas), limiteDoAudioGuardado());
  marcarSemEspaco(id, !cabem);
  if (!novas.length || !cabem) return;
  const chave = chaveDoDownloadDaPlaylist(id);
  // Com o lote dela a andar, a lista inteira: só as novas tiravam-lhe as que ainda faltam.
  descarregarLista(chave, estadoDoDownloadDaLista(chave).aCorrer ? todas : novas);
}

let aVer = false;
async function verTodas(): Promise<void> {
  if (aVer || useConnectivity.getState().offline) return;
  aVer = true;
  try {
    const { conta, mantidas } = usePlaylistsNoAparelho.getState();
    // A cópia local primeiro: com ela, cada playlist própria não custa mais nenhum pedido.
    if (Object.values(mantidas).some((m) => m.propria)) await lerFaixasDasPlaylists().catch(() => {});
    for (const [id, m] of Object.entries(mantidas)) {
      if (!m.propria && Date.now() - (m.lidaEm ?? 0) < DE_OUTRA_PESSOA_MS) continue;
      try {
        const faixas = await getPlaylistTracks(id);
        const agora = usePlaylistsNoAparelho.getState();
        if (agora.conta !== conta) return;
        if (!agora.mantidas[id]) continue;
        if (!m.propria) {
          usePlaylistsNoAparelho.setState({ mantidas: { ...agora.mantidas, [id]: { ...agora.mantidas[id], lidaEm: Date.now() } } });
          void gravar();
        }
        juntarAsNovas(id, faixas);
      } catch { /* sem rede ou sem licença: fica para a próxima volta */ }
    }
  } finally {
    aVer = false;
  }
}

/** Ligar: guarda, e descarrega o que falta. */
export function manterDescarregada(id: string, faixas: readonly Track[], de: { propria: boolean; naLista: boolean }): void {
  const s = usePlaylistsNoAparelho.getState();
  if (s.conta) {
    usePlaylistsNoAparelho.setState({ mantidas: { ...s.mantidas, [id]: { ...de, ...(de.propria ? {} : { lidaEm: Date.now() }) } } });
    marcarSemEspaco(id, false);
    void gravar();
  }
  if (faixas.some((t) => podeDescarregar(t) && situacaoDoDownloadDe(t) !== 'descarregada')) {
    descarregarLista(chaveDoDownloadDaPlaylist(id), faixas);
  }
}

/** Desligar: pára o lote dela. As músicas que já cá estão ficam. */
export async function deixarDeManter(id: string): Promise<void> {
  const { mantidas } = usePlaylistsNoAparelho.getState();
  if (mantidas[id]) {
    const { [id]: _, ...resto } = mantidas;
    usePlaylistsNoAparelho.setState({ mantidas: resto });
    marcarSemEspaco(id, false);
    await gravar();
  }
  await cancelarDownloadDaLista(chaveDoDownloadDaPlaylist(id));
}

/** Quem tira TODOS os downloads não os quer de volta na próxima abertura. */
export async function deixarDeManterTodas(): Promise<void> {
  for (const id of Object.keys(usePlaylistsNoAparelho.getState().mantidas)) await deixarDeManter(id);
}

let ligada = false;
/** No arranque (App.tsx), depois do registo dos downloads. */
export function ligarPlaylistsNoAparelho(): void {
  if (ligada || Platform.OS === 'web') return;
  ligada = true;
  void lerDaConta();
  useAuth.subscribe(() => { void lerDaConta(); });
  aoVoltar(() => { void verTodas(); }, 10 * 60_000);

  // Uma música junta neste iPhone. Várias seguidas são uma leitura só.
  const esperas = new Map<string, ReturnType<typeof setTimeout>>();
  ouvirMusicasNovas((id) => {
    if (!mantida(id)) return;
    clearTimeout(esperas.get(id));
    esperas.set(id, setTimeout(() => {
      esperas.delete(id);
      if (mantida(id)) void relerPlaylist(id).then((f) => juntarAsNovas(id, f)).catch(() => {});
    }, 2000));
  });

  // Apagada, ou saí dela: só uma leitura completa das minhas Playlists o pode dizer.
  usePlaylists.subscribe((s, p) => {
    if (!s.listaCompleta || s.listaCompleta === p.listaCompleta) return;
    const { conta, mantidas } = usePlaylistsNoAparelho.getState();
    if (s.listaCompleta.conta !== conta) return;
    const ha = new Set(s.listaCompleta.playlists.map((l) => l.id));
    for (const [id, m] of Object.entries(mantidas)) if (m.naLista && !ha.has(id)) void deixarDeManter(id);
  });
}
