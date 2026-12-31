import { create } from 'zustand';
export const useAudioCache=create<{revision:number}>(()=>({revision:0}));
/**
 * O tamanho e a data de cada faixa em disco, em memória (28/12, auditoria): os Downloads
 * reliam a pasta toda a cada mudança. Uma mudança que diz de que faixas é mede só essas;
 * sem dizer, volta-se a ler a pasta da próxima vez que alguém pergunte.
 */
let fichas: Map<string, FicheiroEmCache> | null = null;
const changed=(mudaram?: string | readonly string[])=>{
  if (mudaram === undefined) fichas = null;
  else for (const id of typeof mudaram === 'string' ? [mudaram] : mudaram) medirDeNovo(id);
  useAudioCache.setState(s=>({revision:s.revision+1}));
  pedirLimpezaDoAudio();
};
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fixMp4Duration } from './mp4Fixer';
import { validarRespostaParcial } from './audioRange';
import { cederSePreciso, deveCeder, largarVez, pedirVez, type Prioridade } from './filaDeDownloads';
import { bytesForaDosPedidos, escolherParaApagar, type FicheiroEmCache } from './limpezaDoCache';
import { AUDIO_INCOMPLETO, publicarAudio } from './publicarDownload';
import { criarMp4AoVivo } from './mp4AoVivo';
import { PREFIXO_OPUS } from './codecDeAudio';
import { converterWebmParaMp4, OPUS_INVALIDO, pareceWebm } from './converterOpus';
import { corrigirMp4NoFicheiro } from './mp4NoFicheiro';
import { lerCorpoDoAudio, PRAZO_SEM_BYTES_MS } from './lerCorpoDoAudio';
import { processamentoVazio, type Processamento } from './processamentoDoAudio';
import { type Renovacao, type RenovarUrl } from './renovacoes';

let File: any;
let Paths: any;

if (Platform.OS !== 'web') {
  try {
    const FileSystem = require('expo-file-system');
    File = FileSystem.File;
    Paths = FileSystem.Paths;
  } catch (e) {
    console.warn('Failed to load expo-file-system on native', e);
  }
}

const PREFIX = 'yt-audio-';

// Incrementar sempre que o mp4Fixer mudar de forma que invalide ficheiros em cache.
// v4: causa raiz encontrada — o m4a do YouTube é fMP4 com a duração total declarada
// TAMBÉM no moov (mvhd/tkhd/mdhd); o AVPlayer soma moov + fragmentos e reporta o DOBRO.
// O fixer agora escreve 0 no moov (fMP4 canónico) e a duração passa a vir só dos
// fragmentos, que somam o valor real. Fim do hack /2.
const CACHE_VERSION = 4;
const CACHE_VERSION_KEY = 'yt_audio_cache_version';

/** Chamado no arranque da app. Se a versão do cache mudou, apaga todos os
 * ficheiros de áudio em cache para que sejam re-descarregados com o novo
 * mp4Fixer aplicado. */
export async function invalidateStaleAudioCache(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const stored = await AsyncStorage.getItem(CACHE_VERSION_KEY);
    if (stored === String(CACHE_VERSION)) return; // já está atualizado
    // Versão diferente (ou primeira execução) — limpar cache
    clearDownloadedAudioCache();
    await AsyncStorage.setItem(CACHE_VERSION_KEY, String(CACHE_VERSION));
  } catch {
    // Se falhar, não é crítico — o pior que acontece é tocar com duração errada
    // até o utilizador limpar o cache manualmente.
  }
}

// Downloader Constants
// 4MB era demasiado ganancioso: sem PO Token o CDN rejeita pedidos grandes
// (visto no 4G do João — a sonda de 2 bytes passava e o pedido de 4MB
// levava 403 no MESMO URL). 1MB passa muito mais vezes; se mesmo assim
// falhar, o ciclo encolhe sozinho até MIN_CHUNK_BYTES.
const CHUNK_BYTES = 1_000_000;
const MIN_CHUNK_BYTES = 131_072; // 128KB — abaixo disto não compensa
const CHUNK_PACING_MS = 0;
/**
 * O primeiro pedido de quem toca enquanto descarrega (`transmitirAudio`). A
 * cabeça do m4a tem poucos KB e o AVPlayer começa com uns segundos de som:
 * esperar por 1 MB inteiro num 4G fraco era esperar segundos a mais.
 */
const PRIMEIRO_BOCADO_A_TOCAR = 262_144;
/**
 * O fim do ficheiro que o stream pede junto com o início (20/12). O AVPlayer
 * espreita o fim de um mp4 antes de tocar (procura o índice dos fragmentos);
 * com o stream a servir só por ordem, esse pedido esperava pelo download
 * inteiro, e o som também. 64 KB cobrem a espreitadela com folga; um pedido
 * maior espera pelo resto, como antes.
 */
export const CAUDA_A_TOCAR = 65_536;
const MAX_ATTEMPTS_PER_CHUNK = 4;
/**
 * Quantos bocados de cada vez (26/11, um comentário no Reddit: "sometimes when I
 * skip, it takes 5+ seconds to load/play the next song"). A música que se está à
 * espera (`reproducao`) e a seguinte (`seguinte`) pedem os bocados 3 a 3
 * depois do primeiro; o resto, um de cada vez como sempre. Um ficheiro de 3-4 MB
 * eram quatro pedidos seguidos, cada um com a espera do servidor; assim são dois
 * tempos de bocado. O primeiro vai sozinho: é ele que confirma o URL (e o renova
 * depois de um 403) antes de se abrirem mais pedidos.
 */
export const BOCADOS_EM_PARALELO = 3;
export function bocadosEmParalelo(prioridade: Prioridade | undefined): number {
  return prioridade === 'reproducao' || prioridade === 'seguinte' ? BOCADOS_EM_PARALELO : 1;
}

/**
 * De quanto em quanto tempo um pedido à espera da rede volta a perguntar se deve
 * parar, SE ninguém avisar antes. Era de 100 em 100 ms: dez acordares por
 * segundo da thread de JS durante cada download, e o Smart Cache adianta até
 * três músicas e a Daily mix doze. Quem muda aquilo de que um `shouldAbort`
 * depende chama `verificarCancelamentos`, e o pedido pára no instante; este
 * relógio fica só como rede de segurança.
 */
const VERIFICAR_CANCELAMENTO_MS = 1_000;
const verificacoesDeCancelamento = new Set<() => void>();

/** Pergunta JÁ a todos os pedidos à espera da rede se devem parar. */
export function verificarCancelamentos(): void {
  for (const verificar of [...verificacoesDeCancelamento]) verificar();
}

const REQUEST_TIMEOUT_MS = 30_000;
/**
 * Quanto se espera pela RESPOSTA do servidor (os cabeçalhos) de um bocado,
 * antes de o dar por morto e tentar outra vez (27/9). O prazo de 30 s cobria
 * o pedido inteiro, e um pedido que nunca respondia prendia a faixa nos 0:00
 * durante 30 s -- o "skips seguidos e fica presa, só reiniciando" do João. O
 * CDN do YouTube responde em menos de um segundo; 8 s sem resposta é um pedido
 * morto. O corpo continua com os 30 s: um bocado de 1 MB em 3G demora.
 */
const PRAZO_DA_RESPOSTA_MS = 8_000;
const MAX_AUDIO_BYTES = 256 * 1024 * 1024;

/**
 * Abortar a rede não chega: a Promise do fetch/corpo pode nunca assentar.
 * A espera também rejeita, para o finally largar a vaga sem esperar 4 minutos.
 * Vale ainda para renewUrl e para quem espera por outro download; nesse caso
 * cancela-se só a espera, nunca o trabalho partilhado de quem ainda o quer.
 */
async function esperarDownload<T>(
  operacao: (signal: AbortSignal) => Promise<T>,
  shouldAbort?: () => boolean,
  prazoMs: number | null = REQUEST_TIMEOUT_MS,
): Promise<T> {
  if (shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
  const controller = new AbortController();
  let interromper!: (erro: Error) => void;
  const interrupcao = new Promise<never>((_, rejeitar) => {
    interromper = (erro) => { rejeitar(erro); controller.abort(); };
  });
  const verificar = () => {
    if (shouldAbort?.()) interromper(new Error(DOWNLOAD_ABORTED));
  };
  const prazo = prazoMs === null ? null : setTimeout(
    () => interromper(new Error('Download sem resposta dentro do prazo')), prazoMs,
  );
  const vigia = shouldAbort ? setInterval(verificar, VERIFICAR_CANCELAMENTO_MS) : null;
  if (shouldAbort) verificacoesDeCancelamento.add(verificar);
  try {
    return await Promise.race([operacao(controller.signal), interrupcao]);
  } finally {
    if (prazo !== null) clearTimeout(prazo);
    if (vigia !== null) clearInterval(vigia);
    verificacoesDeCancelamento.delete(verificar);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Onde vive o áudio descarregado.
 *
 * Paths.document e NÃO Paths.cache. A documentação do expo-file-system é
 * explícita: `cache` é "a place to store files that CAN BE DELETED BY THE
 * SYSTEM when the device runs low on storage", `document` é "safe from being
 * deleted by the system". Como estava, o iOS apagava as músicas descarregadas
 * quando lhe apetecia — era por isso que desapareciam e a app ficava sem nada
 * para tocar offline. Isto são downloads pedidos pelo utilizador, portanto
 * pertencem a document.
 */
function audioDir(): any {
  return Paths.document;
}

/** O ficheiro AAC desta faixa (o de sempre). */
function ficheiroAac(videoId: string): any {
  return new File(audioDir(), `${PREFIX}${videoId}.m4a`);
}

/**
 * O ficheiro Opus desta faixa: os pacotes do itag 251 dentro de um MP4 (ver
 * `lib/converterOpus.ts`). Prefixo próprio para as duas versões nunca se
 * confundirem, e para a de AAC não ter de mudar de nome (`CACHE_VERSION` fica
 * onde está). Entrega 3 do docs/PLANO-AUDIO-IOS-CACHE-OPUS.md.
 */
function ficheiroOpus(videoId: string): any {
  return new File(audioDir(), `${PREFIXO_OPUS}${videoId}.m4a`);
}

/**
 * Áudio descarregado desta faixa (ver audioDir para o porquê da pasta): o que
 * existir, e o AAC quando existem os dois -- é o que se sabe que toca. Sem
 * nenhum, o caminho do AAC (`exists` a false). Uma faixa só tem Opus E AAC se
 * o motor recusou o Opus a meio, e aí quem recua apaga o Opus
 * (`removerOpusDaFaixa`).
 */
export function cachedAudioFile(videoId: string): any {
  if (Platform.OS === 'web') return null;
  const aac = ficheiroAac(videoId);
  if (aac.exists) return aac;
  const opus = ficheiroOpus(videoId);
  return opus.exists ? opus : ficheiroDaPessoa(videoId) ?? aac;
}

/**
 * Os ficheiros que a pessoa importou (24/12, "Your files", `lib/discoDosFicheiros.ts`): estão
 * noutra pasta, que a limpeza da cache não vê, e tocam por aqui como uma música descarregada.
 * Registado, e não importado: a cache não depende deles.
 */
let ficheiroDaPessoa: (id: string) => any | null = () => null;
export function registarFicheirosDaPessoa(achar: (id: string) => any | null): void { ficheiroDaPessoa = achar; }
/** Um deles chegou ou saiu: as listas voltam a perguntar o que está no aparelho. */
export function avisarFicheirosDaPessoa(): void { useAudioCache.setState((s) => ({ revision: s.revision + 1 })); }

/** A faixa está em disco em Opus (e não em AAC)? */
export function temOpusEmDisco(videoId: string): boolean {
  if (Platform.OS === 'web') return false;
  return !ficheiroAac(videoId).exists && ficheiroOpus(videoId).exists;
}

/** O motor recusou o Opus desta faixa: apaga-o, para a próxima tentativa ir ao AAC. */
export function removerOpusDaFaixa(videoId: string): void {
  if (Platform.OS === 'web') return;
  try {
    const f = ficheiroOpus(videoId);
    if (f.exists) f.delete();
  } catch {
    // em uso -- o próximo arranque trata dele pela limpeza
  }
  if (!ficheiroAac(videoId).exists) cachedIdsIndex?.delete(videoId);
  changed(videoId);
}

/** O id de um ficheiro acabado da cache (AAC ou Opus), ou `null` (um `.part`, outro ficheiro). */
function idDoFicheiro(nome: string): string | null {
  if (!nome.endsWith('.m4a')) return null;
  if (nome.startsWith(PREFIX)) return nome.slice(PREFIX.length, -'.m4a'.length);
  if (nome.startsWith(PREFIXO_OPUS)) return nome.slice(PREFIXO_OPUS.length, -'.m4a'.length);
  return null;
}

/** Qualquer ficheiro de áudio da app, acabado ou a meio. */
function eDaCache(nome: string): boolean {
  return nome.startsWith(PREFIX) || nome.startsWith(PREFIXO_OPUS);
}

/** Move para document o que ficou na pasta cache de versões anteriores, para
 * o utilizador não perder o que já tinha descarregado. Corre uma vez. */
const MIGRATED_KEY = 'yt_audio_moved_to_documents';
export async function migrateAudioCacheToDocuments(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (await AsyncStorage.getItem(MIGRATED_KEY)) return;
    for (const entry of Paths.cache.list()) {
      if (!(entry instanceof File) || !entry.name.startsWith(PREFIX)) continue;
      const dest = new File(Paths.document, entry.name);
      try {
        // moveSync e não move: o `move` devolve Promise e, sem await, o
        // erro escapava a este try/catch e o ciclo seguia sem esperar.
        if (!dest.exists) entry.moveSync(dest);
        else entry.delete();
      } catch {
        // ficheiro em uso ou corrompido — fica para trás, será re-descarregado
      }
    }
    await AsyncStorage.setItem(MIGRATED_KEY, '1');
    loadCachedAudioIndex();
  } catch {
    // sem drama — o pior que acontece é re-descarregar
  }
}

// ------------------------------------------------------------
// Índice em memória dos videoIds descarregados — permite badges "disponível
// offline" em listas (FlatList) sem tocar no sistema de ficheiros por linha.
// Carregado uma vez no arranque e mantido em sincronia pelas funções abaixo.
// ------------------------------------------------------------
let cachedIdsIndex: Set<string> | null = null;

export function loadCachedAudioIndex(): void {
  if (Platform.OS === 'web') return;
  try {
    const ids = new Set<string>();
    for (const entry of audioDir().list()) {
      const id = entry instanceof File && entry.size > 0 ? idDoFicheiro(entry.name) : null;
      if (id) ids.add(id);
    }
    cachedIdsIndex = ids;changed();
  } catch {
    cachedIdsIndex = null;
  }
}

/** true se o áudio deste vídeo já está descarregado (síncrono; usa o índice
 * em memória e só cai no filesystem se o índice ainda não foi carregado). */
/**
 * Espaço ocupado pelo áudio descarregado, em bytes.
 *
 * Lê o filesystem de cada vez (ao contrário do `cachedIdsIndex`, que é um
 * índice em memória): é chamado uma vez ao abrir as Definições, não num hot
 * path de listas.
 */
export function getAudioCacheBytes(): number {
  if (Platform.OS === 'web') return 0;
  try {
    let total = 0;
    for (const entry of audioDir().list()) {
      if (entry instanceof File && eDaCache(entry.name)) total += entry.size ?? 0;
    }
    return total;
  } catch {
    return 0;
  }
}

/** Volta a medir os ficheiros de UMA faixa, depois de um entrar ou sair. */
function medirDeNovo(id: string): void {
  if (!fichas) return;
  try {
    const ha = [ficheiroAac(id), ficheiroOpus(id)].filter((f) => f.exists);
    if (!ha.length) { fichas.delete(id); return; }
    fichas.set(id, {
      id,
      bytes: ha.reduce((n, f) => n + (f.size ?? 0), 0),
      modificadoEm: Math.max(...ha.map((f) => f.modificationTime ?? 0)),
    });
  } catch {
    fichas = null;
  }
}

/** O que está descarregado, com tamanho e data. Para o ecrã de Downloads. */
export function listarDescarregados(): FicheiroEmCache[] {
  return fichas ? [...fichas.values()] : lerDescarregadosDoDisco();
}

/** O mesmo, sempre da pasta: a limpeza não apaga pelo que se lembra. */
function lerDescarregadosDoDisco(): FicheiroEmCache[] {
  if (Platform.OS === 'web') return [];
  try {
    // Uma entrada por FAIXA: com AAC e Opus em disco, somam-se os dois.
    const porId = new Map<string, FicheiroEmCache>();
    for (const entry of audioDir().list()) {
      if (!(entry instanceof File)) continue;
      const id = idDoFicheiro(entry.name); // um .part de um download a decorrer fica de fora
      if (!id) continue;
      const bytes = entry.size ?? 0;
      const modificadoEm = (entry as any).modificationTime ?? 0;
      const antes = porId.get(id);
      porId.set(id, antes
        ? { id, bytes: antes.bytes + bytes, modificadoEm: Math.max(antes.modificadoEm, modificadoEm) }
        : { id, bytes, modificadoEm });
    }
    fichas = porId;
    return [...porId.values()];
  } catch {
    return [];
  }
}

/** "1,2 GB" / "340 MB" / "—" quando não há nada. */
export function formatCacheSize(bytes: number): string {
  if (!bytes) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return '<1 MB';
  if (mb < 1024) return `${Math.round(mb)} MB`;
  return `${(mb / 1024).toFixed(1).replace('.', ',')} GB`;
}

export function isAudioCached(videoId: string): boolean {
  if (Platform.OS === 'web') return false;
  if (cachedIdsIndex) return cachedIdsIndex.has(videoId) || !!ficheiroDaPessoa(videoId);
  const file = cachedAudioFile(videoId);
  return file ? file.exists : false;
}

/** Apaga o áudio descarregado de UMA faixa ("Remover download"). */
export function removeDownloadedAudio(videoId: string): void {
  if (Platform.OS === 'web') return;
  for (const f of [ficheiroAac(videoId), ficheiroOpus(videoId)]) {
    if (f.exists) f.delete();
  }
  cachedIdsIndex?.delete(videoId);changed(videoId);
}

/**
 * O mesmo para várias, com um só aviso no fim (28/12: o "Remove all" dos Downloads avisava a
 * app a cada ficheiro). Um que não se deixe apagar não impede os outros; o erro sai no fim.
 */
export function removerVariosDescarregados(ids: readonly string[]): void {
  if (Platform.OS === 'web' || !ids.length) return;
  let falhou: { erro: unknown } | null = null;
  for (const id of ids) {
    try {
      for (const f of [ficheiroAac(id), ficheiroOpus(id)]) if (f.exists) f.delete();
      cachedIdsIndex?.delete(id);
    } catch (erro) {
      falhou ??= { erro };
    }
  }
  changed(ids);
  if (falhou) throw falhou.erro;
}

/** Apaga todo o áudio de YouTube descarregado localmente (Definições > Clear cache). */
export function clearDownloadedAudioCache(): void {
  if (Platform.OS === 'web') return;
  for (const entry of audioDir().list()) {
    if (entry instanceof File && eDaCache(entry.name)) {
      entry.delete();
    }
  }
  cachedIdsIndex = new Set();changed();
}

/**
 * O "Clear" da cache nos Downloads (22/12): sai o que só ficou por se ter ouvido. Os
 * downloads pedidos ficam, e a música aberta num motor ou a descarregar também.
 * Devolve quantas saíram.
 */
export function limparSoACache(pedidos: readonly string[]): number {
  return pruneAudioCacheLRU([], 0, pedidos).length;
}

/** Quanto ocupa só o que ficou por se ter ouvido, sem os downloads pedidos: é o que o limite conta. */
export function bytesSoDaCache(pedidos: Iterable<string>): number {
  if (Platform.OS === 'web') return 0;
  try {
    return bytesForaDosPedidos(lerDescarregadosDoDisco(), pedidos);
  } catch {
    return 0;
  }
}

/** O teto de origem do que fica por se ter ouvido. Os downloads pedidos não contam (31/12). */
export const MAX_CACHE_BYTES = 300 * 1024 * 1024;
/**
 * O teto em vigor: o das Definições (11/11, `lib/limiteDoAudio.ts`), que o
 * App.tsx lê ANTES de ligar a limpeza. `Infinity` é sem limite.
 */
let limiteDoAudio = MAX_CACHE_BYTES;
export function limiteDoAudioGuardado(): number {
  return limiteDoAudio;
}
/** Muda o teto; um mais baixo aplica-se logo, sem esperar pelo próximo download. */
export function definirLimiteDoAudioGuardado(bytes: number): void {
  if (!(bytes > 0) || bytes === limiteDoAudio) return;
  const desceu = bytes < limiteDoAudio;
  limiteDoAudio = bytes;
  changed();
  if (desceu) pedirLimpezaDoAudio(0);
}
/** Dá tempo aos motores nativos para largarem a fonte depois de uma troca. */
const LIBERTAR_AUDIO_MS = 30_000;
const audioEmUso = new Map<string, { usos: number; ate: number }>();
type LimpezaAutomatica = {
  protegidos: () => Iterable<string>;
  /** Os downloads pedidos: nem contam para o limite, nem saem por ele. */
  pedidos: () => Iterable<string>;
  aoRemover: (ids: string[]) => unknown;
};
let limpezaAutomatica: LimpezaAutomatica | null = null;
let limpezaPendente: ReturnType<typeof setTimeout> | null = null;
let limparEm = 0;
let aLimpar = false;

/** Enquanto um motor tem esta faixa aberta, a limpeza não lhe toca. */
export function protegerAudioEmUso(videoId: string): () => void {
  if (Platform.OS === 'web' || !videoId) return () => {};
  const r = audioEmUso.get(videoId) ?? { usos: 0, ate: 0 };
  r.usos++;
  r.ate = 0;
  audioEmUso.set(videoId, r);
  let largou = false;
  return () => {
    if (largou) return;
    largou = true;
    if (--r.usos === 0) {
      r.ate = Date.now() + LIBERTAR_AUDIO_MS;
      pedirLimpezaDoAudio(LIBERTAR_AUDIO_MS);
    }
  };
}

function idsDoAudioEmUso(): string[] {
  const ids: string[] = [];
  for (const [id, r] of audioEmUso) {
    if (r.usos > 0 || r.ate > Date.now()) ids.push(id);
    else audioEmUso.delete(id);
  }
  return ids;
}

/** Uma verificação depois das escritas/trocas; não há polling permanente. */
export function pedirLimpezaDoAudio(atrasoMs = 1000): void {
  if (Platform.OS === 'web' || !limpezaAutomatica || aLimpar) return;
  const quando = Date.now() + atrasoMs;
  if (limpezaPendente !== null && limparEm <= quando) return;
  if (limpezaPendente !== null) clearTimeout(limpezaPendente);
  limparEm = quando;
  limpezaPendente = setTimeout(() => {
    limpezaPendente = null;
    const config = limpezaAutomatica;
    if (!config) return;
    aLimpar = true;
    try {
      limparParciaisEsquecidos();
      const ids = pruneAudioCacheLRU([...config.protegidos()], limiteDoAudio, config.pedidos());
      if (ids.length) Promise.resolve(config.aoRemover(ids)).catch(() => {});
    } catch {
      // Uma falha ao consultar o estado não interrompe a reprodução.
    } finally {
      aLimpar = false;
      // Uma troca pode ainda estar no período de libertação do motor.
      const agora = Date.now();
      for (const r of audioEmUso.values()) {
        if (r.usos === 0 && r.ate > agora) pedirLimpezaDoAudio(r.ate - agora);
      }
    }
  }, atrasoMs);
}

/** Liga-se depois de restaurar a sessão e de ler o registo de downloads. */
export function iniciarLimpezaAutomaticaDoAudio(config: LimpezaAutomatica): () => void {
  if (Platform.OS === 'web') return () => {};
  limpezaAutomatica = config;
  pedirLimpezaDoAudio(0);
  return () => {
    if (limpezaAutomatica !== config) return;
    limpezaAutomatica = null;
    if (limpezaPendente !== null) clearTimeout(limpezaPendente);
    limpezaPendente = null;
  };
}

/**
 * Remove as mais antigas do que ficou por se ter ouvido; nunca apaga áudio em uso, em
 * descarga, nem um download pedido (31/12: contava tudo junto, e um download feito de
 * propósito saía antes de uma música ouvida ontem).
 */
export function pruneAudioCacheLRU(protectedIds: string[] = [], limiteBytes = limiteDoAudio, pedidos: Iterable<string> = []): string[] {
  if (Platform.OS === 'web') return [];
  const removidas: string[] = [];
  const mexidas = new Set<string>();
  try {
    const protegidos = [...protectedIds, ...idsDoAudioEmUso(), ...downloads.keys(), ...emCurso.keys()];
    const daPessoa = new Set(pedidos);
    const ficheiros = lerDescarregadosDoDisco().filter((f) => !daPessoa.has(f.id));
    let total = ficheiros.reduce((n, f) => n + Math.max(0, f.bytes), 0);
    if (total <= limiteBytes) return [];
    // Pedir a ordem completa permite continuar se um ficheiro recusar sair.
    const porIdade = escolherParaApagar(ficheiros, protegidos, 0);
    for (const id of porIdade) {
      if (total <= limiteBytes) break;
      const versoes = [ficheiroAac(id), ficheiroOpus(id)];
      for (const f of versoes) {
        try {
          if (!f.exists) continue;
          const bytes = f.size ?? 0;
          f.delete();
          total -= bytes;
          mexidas.add(id);
        } catch {
          // Um ficheiro em uso não impede tentar outra faixa antiga.
        }
      }
      if (versoes.every((f) => !f.exists)) {
        cachedIdsIndex?.delete(id);
        removidas.push(id);
      }
    }
  } catch {
    // A limpeza nunca pode interromper o leitor.
  }
  if (mexidas.size) changed([...mexidas]);
  return removidas;
}

/** Descobre o tamanho total do ficheiro via Content-Range, quando a API não o deu. */
export async function discoverContentLength(url: string, shouldAbort?: () => boolean): Promise<number> {
  try {
    const res = await esperarDownload(
      (signal) => fetch(url, { headers: { Range: 'bytes=0-1' }, signal }), shouldAbort,
    );
    const range = res.headers.get('content-range'); // "bytes 0-1/4406875"
    const total = range ? Number(range.split('/')[1]) : NaN;
    if (!Number.isSafeInteger(total) || total <= 0 || total > MAX_AUDIO_BYTES) {
      throw new Error('Audio file is too large to download safely.');
    }
    return total;
  } catch (error) {
    if (shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
    throw error;
  }
}

/** Estados em que o URL assinado do CDN morreu de vez: repetir o MESMO URL
 * nunca recupera — só um URL novo (resolver outra vez) resolve. */
function isDeadUrlStatus(status: number): boolean {
  return status === 403 || status === 401 || status === 410;
}

export async function fetchChunkWithRetry(
  url: string,
  start: number,
  end: number,
  renewUrl?: RenovarUrl,
  shouldAbort?: () => boolean,
  expectedTotal?: number,
  registo?: { tentativas: number; ultimoHttp: number | null; urlRenovado: boolean; renovacoes?: Renovacao[] },
  /** Com o módulo nativo: o bocado vai direto para este ficheiro, e `bytes` volta `null`. */
  paraFicheiro?: string,
): Promise<{ bytes: Uint8Array | null; escritos: number; url: string }> {
  let lastStatus = 0;
  let current = url;
  let renewed = false;
  /** A renovação deste bocado, à espera da resposta do CDN (26/12). */
  let renovacao: Renovacao | null = null;
  let acabouDeRenovar = false;
  for (let attempt = 0; attempt < MAX_ATTEMPTS_PER_CHUNK; attempt++) {
    if (shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
    // A espera é para uma rede que falhou. Com um URL acabado de renovar não há por que
    // esperar: eram 0,8 s parados em cada corte, com o link novo já na mão (26/12).
    if (attempt > 0 && !acabouDeRenovar) await esperarDownload(() => sleep(800 * 2 ** (attempt - 1)), shouldAbort); // 800ms, 1.6s, 3.2s
    acabouDeRenovar = false;
    if (registo) registo.tentativas = attempt + 1;
    try{
      const nativo = paraFicheiro ? descarregadorNativo : null;
      const resposta = nativo && paraFicheiro ? await esperarDownload(async (signal) => {
        // O mesmo pedido, pelo URLSession, com os mesmos prazos: sem resposta,
        // sem bytes, e o do pedido inteiro. Cancelar a espera cancela o pedido.
        if (expectedTotal === undefined) throw new Error('Total do audio em falta');
        const id = `bocado-${++proximoBocado}`;
        const largar = () => nativo.cancelar(id);
        signal.addEventListener('abort', largar);
        try {
          const r = await nativo.bocado({
            id, url: current, inicio: start, fim: end, total: expectedTotal, caminho: paraFicheiro,
            prazoRespostaMs: PRAZO_DA_RESPOSTA_MS, prazoSemBytesMs: PRAZO_SEM_BYTES_MS, prazoTotalMs: REQUEST_TIMEOUT_MS,
          });
          if (signal.aborted) throw new Error(DOWNLOAD_ABORTED);
          if (registo) registo.ultimoHttp = r.status;
          return { status: r.status, bytes: null, escritos: r.status === 206 || r.status === 200 ? r.escritos : -1 };
        } finally {
          signal.removeEventListener('abort', largar);
        }
      }, shouldAbort) : await esperarDownload(async (signal) => {
        // Um controlador próprio, ligado ao da espera: se o servidor não
        // responder a tempo, este pedido é CANCELADO (não fica a descarregar
        // por baixo da tentativa seguinte).
        // A ligação ao cancelamento dura o pedido INTEIRO (cabeçalhos e corpo):
        // um skip a meio do corpo tem de o cortar.
        const pedido = new AbortController();
        let semResposta: ReturnType<typeof setTimeout> | undefined;
        const largar = () => { clearTimeout(semResposta); pedido.abort(); };
        signal.addEventListener('abort', largar);
        try {
          const res = await Promise.race([
            fetch(current, { headers: { Range: `bytes=${start}-${end}` }, signal: pedido.signal }),
            new Promise<never>((_, rejeitar) => {
              semResposta = setTimeout(() => { pedido.abort(); rejeitar(new Error('Sem resposta do servidor')); }, PRAZO_DA_RESPOSTA_MS);
            }),
          ]).finally(() => clearTimeout(semResposta));
          if (signal.aborted) throw new Error(DOWNLOAD_ABORTED);
          if (registo) registo.ultimoHttp = res.status;
          if (res.status === 206 || res.status === 200) {
            if (expectedTotal === undefined) throw new Error('Total do audio em falta');
            // O tamanho certo no offset errado também corrompe o ficheiro.
            validarRespostaParcial(res, start, end, expectedTotal);
            const bytes = await lerCorpoDoAudio(res, end - start + 1, pedido, {
              observarAtividade: (avisar) => {
                avisar(AppState.currentState === 'active');
                const sub = AppState.addEventListener('change', (estado) => avisar(estado === 'active'));
                return () => sub.remove();
              },
            });
            return { status: res.status, bytes, escritos: bytes.length };
          }
          return { status: res.status, bytes: null, escritos: -1 };
        } finally {
          signal.removeEventListener('abort', largar);
        }
      }, shouldAbort);
      if (renovacao) renovacao.http = resposta.status;
      if (resposta.escritos >= 0) return { bytes: resposta.bytes, escritos: resposta.escritos, url: current };
      lastStatus = resposta.status;
    }
    catch(e){
      if(shouldAbort?.() || (e instanceof Error && e.message === DOWNLOAD_ABORTED))throw new Error(DOWNLOAD_ABORTED);
      if(attempt===MAX_ATTEMPTS_PER_CHUNK-1)throw e;
      continue;
    }
    // O URL do googlevideo está ligado ao IP que o pediu e tem validade. Em
    // 4G o IP muda (troca de célula, reconexão) e o URL que estava em cache
    // morre — e o retry repetia-o ús 4 vezes, dando sempre 403. Pedimos um
    // URL fresco uma vez; se vier, continuamos do mesmo offset com ele.
    if (isDeadUrlStatus(lastStatus)) {
      if (renewUrl && !renewed) {
        renewed = true;
        // O prazo já existia, mas o cancelamento acabava antes deste await:
        // um skip durante a renovação prendia a vaga até aos 30 segundos.
        const fresh = await esperarDownload(() => renewUrl(), shouldAbort).catch((erro) => {
          if (shouldAbort?.() || (erro instanceof Error && erro.message === DOWNLOAD_ABORTED)) throw new Error(DOWNLOAD_ABORTED);
          return null;
        });
        if (shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
        renovacao = { byte: start, qual: fresh ? renewUrl.qual ?? 'mesma' : 'nenhuma', http: null };
        if (registo) (registo.renovacoes ??= []).push(renovacao);
        if (fresh) {
          current = fresh;
          acabouDeRenovar = true;
          if (registo) registo.urlRenovado = true;
          continue;
        }
      }
      // Um 403 não é transitório. Já tentámos URL novo; insistir mais 3 vezes
      // com backoff só atrasa a música ~6s antes do mesmo fim. Sai já para o
      // caller encolher o pedido ou cair para o embed.
      break;
    }
  }
  // O HTTP vai pendurado no erro: e ele que o `classificar` le primeiro. So com
  // a mensagem, um 403 chegou a ser lido como falta de rede.
  const erro: any = new Error(`Chunk download failed (HTTP ${lastStatus}) at byte ${start}`);
  if (lastStatus > 0) erro.http = lastStatus;
  // Para quem cai no HLS dizer o que já se tentou (sem mexer na mensagem, que se classifica).
  if (registo?.renovacoes?.length) erro.renovacoes = registo.renovacoes;
  throw erro;
}

export interface DownloadOptions {
  /** Consultado durante as esperas e entre chunks — true aborta (faixa trocada,
   * componente desmontado). Sem isto, saltar 5 faixas deixava 5 downloads
   * completos a competir pela rede em segundo plano. */
  shouldAbort?: () => boolean;
  /** Progresso 0..1 (por chunk descarregado). */
  onProgress?: (fraction: number) => void;
  /** Pede um URL novo quando o CDN responde 403/401/410. Sem isto um URL
   * expirado (ou preso a um IP antigo) é irrecuperável: os 4 retries
   * repetem exatamente o mesmo URL morto. Devolve null se não der. */
  renewUrl?: RenovarUrl;
  /** Quem fica a frente na fila. Ver `Prioridade`. */
  prioridade?: Prioridade;
  /**
   * Interno: corre entre dois bocados, com o tamanho do ficheiro. É por aqui
   * que um download que não é da reprodução lhe cede a vaga (`cederSePreciso`).
   */
  entreBocados?: (totalBytes: number) => Promise<void>;
}



/** Um bocado pedido ao módulo nativo: escrito no `caminho`, a partir de `inicio`. */
export type PedidoDeBocadoNativo = {
  id: string; url: string; inicio: number; fim: number; total: number; caminho: string;
  prazoRespostaMs: number; prazoSemBytesMs: number; prazoTotalMs: number;
};

/**
 * O download sem passar pelo JavaScript (auditoria 4.1, 4/10;
 * `modules/duotone-download`). O JS continua a decidir tudo o que já estava
 * testado -- a fila, os retries, a renovação depois de um 403, o encolher dos
 * bocados, o cancelamento --, e só o transporte muda: cada bocado vai do
 * URLSession direto para o `.part`, e a conversão do Opus corre no Swift.
 */
export type DescarregadorNativo = {
  bocado(pedido: PedidoDeBocadoNativo): Promise<{ status: number; escritos: number }>;
  cancelar(id: string): void;
  converterOpus(origem: string, destino: string): Promise<{ bytes: number; segundos: number; ms: number }>;
};

let descarregadorNativo: DescarregadorNativo | null = null;
let proximoBocado = 0;

/** Ligado no `App.tsx` (só no iPhone, e só se o binário traz o módulo). */
export function definirDescarregadorNativo(d: DescarregadorNativo | null): void {
  descarregadorNativo = d;
}

/** Erro lançado quando um download é abortado via shouldAbort — os callers
 * tratam-no como cancelamento silencioso, não como falha. */
export const DOWNLOAD_ABORTED = 'download aborted';

/**
 * Os downloads a decorrer, por faixa.
 *
 * Duas pessoas a pedir o mesmo ficheiro ao mesmo tempo -- o adiantamento da
 * faixa seguinte e o toque do utilizador nessa mesma faixa -- descarregavam-no
 * DUAS vezes, uma atras da outra, porque a fila so deixa passar um de cada vez.
 * Aqui a segunda espera pela primeira.
 */
const emCurso = new Map<string, Promise<string>>();

/** So para testes: esquece o que esta a meio. */
export function limparDownloadsEmCurso(): void {
  emCurso.clear();
  downloads.clear();
}

/**
 * O que se sabe de cada download em curso -- para a capa 3D se montar ao ritmo
 * dos bocados (`useMontagemDaCapa`) e para o relatório de uma faixa presa
 * (`relatorioDoArranque.ts`). Por faixa, seja quem for que o pediu: uma faixa que
 * o Smart Cache já estava a adiantar mostra o progresso desse download.
 *
 * `na-fila` é à espera de vaga (`filaDeDownloads`, uma de cada vez); é aí que
 * uma faixa fica parada quando um download de fundo encrava.
 */
export type EstadoDoDownload = {
  videoId: string;
  prioridade: Prioridade;
  fase: 'na-fila' | 'a-descarregar';
  pedidoEm: number;
  inicioEm: number | null;
  bytes: number;
  total: number | null;
  bocados: number;
  bocadoBytes: number;
  ultimoBocadoEm: number | null;
  /** Tentativas no bocado em curso (volta a 0 a cada bocado que chega). */
  tentativas: number;
  ultimoHttp: number | null;
  urlRenovado: boolean;
  /** O que se tentou depois de cada corte (26/12, lib/renovacoes.ts). */
  renovacoes?: Renovacao[];
  /** Quanto o fim do download prendeu o JavaScript (3/10, lib/processamentoDoAudio.ts). */
  processamento?: ProcessamentoMedido;
  /** Num stream (20/12): se foi pelo download nativo, e o que aconteceu ao fim pedido logo. */
  stream?: { nativo: boolean; cauda: CaudaDoStream };
};

/**
 * O fim do ficheiro pedido com o início, num stream (20/12): `nao` (não se pediu,
 * ou não chegou a tempo de ser dado ao motor antes de o resto lá chegar),
 * `servida` (o motor podia lê-lo logo), `mudou` (servida, e a correção da duração
 * mexeu-lhe depois: o motor leu bytes que não são os do ficheiro final).
 */
export type CaudaDoStream = 'nao' | 'servida' | 'mudou';

export type ProcessamentoMedido = Processamento & { formato: 'aac' | 'opus' };

/** O relógio das medições: o de alta resolução quando existe. */
const relogio = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();

const downloads = new Map<string, EstadoDoDownload>();
const ouvintesDosDownloads = new Set<() => void>();

function avisarDownloads(): void {
  for (const ouvir of [...ouvintesDosDownloads]) ouvir();
}

export function estadoDoDownload(videoId: string): EstadoDoDownload | null {
  const estado = downloads.get(videoId);
  return estado ? { ...estado } : null;
}

export function downloadsEmCurso(): EstadoDoDownload[] {
  return [...downloads.values()].map((estado) => ({ ...estado }));
}

/** Chamado quando um download entra na fila, começa, recebe um bocado ou acaba. */
export function ouvirDownloads(ouvir: () => void): () => void {
  ouvintesDosDownloads.add(ouvir);
  return () => { ouvintesDosDownloads.delete(ouvir); };
}

/**
 * O resumo de um download que chegou a começar, para o evento
 * `download_terminado` (ver `state/medicoes.ts`). Sem o id da faixa: é uma
 * medição, não um histórico.
 */
export type FimDeDownload = {
  resultado: 'ok' | 'falhou' | 'cancelado' | 'nao-publicado';
  modo: 'ficheiro' | 'stream';
  prioridade: Prioridade;
  msNaFila: number;
  msADescarregar: number;
  bocados: number;
  bytes: number;
  urlRenovado: boolean;
  renovacoes: Renovacao[];
  /** Só nos downloads para ficheiro que chegaram ao fim. */
  processamento: ProcessamentoMedido | null;
  /** Só nos streams (20/12). */
  stream: { nativo: boolean; cauda: CaudaDoStream } | null;
};

const ouvintesDoFim = new Set<(fim: FimDeDownload) => void>();

export function ouvirFimDosDownloads(ouvir: (fim: FimDeDownload) => void): () => void {
  ouvintesDoFim.add(ouvir);
  return () => { ouvintesDoFim.delete(ouvir); };
}

function resultadoDoErro(erro: unknown): FimDeDownload['resultado'] {
  return erro instanceof Error && erro.message === DOWNLOAD_ABORTED ? 'cancelado' : 'falhou';
}

function avisarFim(registo: EstadoDoDownload, resultado: FimDeDownload['resultado'], modo: FimDeDownload['modo']): void {
  // Um pedido que nunca saiu da fila não mediu nada.
  if (registo.inicioEm === null) return;
  const agora = Date.now();
  const fim: FimDeDownload = {
    resultado,
    modo,
    prioridade: registo.prioridade,
    msNaFila: Math.max(0, registo.inicioEm - registo.pedidoEm),
    msADescarregar: Math.max(0, agora - registo.inicioEm),
    bocados: registo.bocados,
    bytes: registo.bytes,
    urlRenovado: registo.urlRenovado,
    renovacoes: registo.renovacoes ?? [],
    processamento: registo.processamento ?? null,
    stream: registo.stream ?? null,
  };
  for (const ouvir of [...ouvintesDoFim]) {
    try { ouvir(fim); } catch { /* quem mede não parte o download */ }
  }
}

/** Descarrega áudio progressivo por pedaços para armazenamento local e corrige os metadados de duração. */
export async function downloadProgressiveAudio(
  videoId: string,
  url: string,
  knownLength: number | null,
  durationSeconds: number | null,
  opts: DownloadOptions = {}
): Promise<string> {
  if (Platform.OS === 'web') return '';
  const dest = cachedAudioFile(videoId);
  // O que ja esta em disco nem chega a entrar na fila.
  if (dest.exists) return dest.uri;
  if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);

  // JA ESTA A SER DESCARREGADO? Entao espera-se por ele em vez de pedir vez.
  //
  // Isto e o que tirava o "delay" do botao de seguinte. O Smart Cache comeca a
  // descarregar a faixa seguinte cinco segundos depois de a actual arrancar. Se
  // o utilizador carregar em seguinte a meio disso, a chamada da REPRODUCAO
  // pedia vez ao mesmo tempo -- e como so passa um download de cada vez, ficava
  // atras do adiantamento DA MESMA FAIXA. Esperava que ele acabasse e depois
  // recomecava do zero: o dobro do tempo e o dobro da rede, para o mesmo
  // ficheiro.
  //
  // Agora quem chega a seguir espera pelo que ja anda. Se esse for abandonado,
  // quem ainda quer a faixa tenta por si -- o abandono de um nao pode condenar
  // o outro.
  const jaAnda = emCurso.get(videoId);
  if (jaAnda) {
    try {
      const uri = await esperarDownload(() => jaAnda, opts.shouldAbort, null);
      if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
      return uri;
    } catch (e: any) {
      if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
      const jaHa = cachedAudioFile(videoId);
      if (jaHa.exists) return jaHa.uri;
      if (e?.message !== DOWNLOAD_ABORTED) throw e;
      // Abandonado por quem o comecou. Segue-se para o caminho normal.
    }
  }

  const meu = (async () => {
    const registo: EstadoDoDownload = {
      videoId, prioridade: opts.prioridade ?? 'explicito', fase: 'na-fila', pedidoEm: Date.now(), inicioEm: null,
      bytes: 0, total: knownLength, bocados: 0, bocadoBytes: CHUNK_BYTES, ultimoBocadoEm: null,
      tentativas: 0, ultimoHttp: null, urlRenovado: false,
    };
    downloads.set(videoId, registo);
    avisarDownloads();
    let resultado: FimDeDownload['resultado'] = 'ok';
    try {
      // O sinal retira o pedido da fila; só desistir da Promise deixaria um
      // pedido fantasma a ocupar uma vaga quando chegasse a sua vez.
      const prioridade = opts.prioridade ?? 'explicito';
      let bilhete = await esperarDownload(
        (signal) => pedirVez(prioridade, signal), opts.shouldAbort, null,
      );
      // Entre bocados, a música que a pessoa escolheu passa à frente: este
      // larga a vaga, fica com o que já tem, e continua quando ela acabar.
      const entreBocados = async (totalBytes: number) => {
        if (!deveCeder(prioridade, totalBytes)) return;
        registo.fase = 'na-fila';
        avisarDownloads();
        bilhete = await esperarDownload(
          (signal) => cederSePreciso(bilhete, prioridade, totalBytes, signal), opts.shouldAbort, null,
        );
        registo.fase = 'a-descarregar';
        avisarDownloads();
      };
      try {
        // Entre pedir a vez e chega-la, a faixa pode ter mudado ou outro job pode
        // ter descarregado esta mesma.
        if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
        const jaHa = cachedAudioFile(videoId);
        if (jaHa.exists) return jaHa.uri;
        registo.fase = 'a-descarregar';
        registo.inicioEm = Date.now();
        avisarDownloads();
        return await descarregarAgora(videoId, url, knownLength, durationSeconds, { ...opts, entreBocados }, dest, registo);
      } finally {
        largarVez(bilhete);
      }
    } catch (erro) {
      resultado = resultadoDoErro(erro);
      throw erro;
    } finally {
      if (downloads.get(videoId) === registo) {
        downloads.delete(videoId);
        avisarDownloads();
      }
      avisarFim(registo, resultado, 'ficheiro');
    }
  })();

  emCurso.set(videoId, meu);
  try {
    return await meu;
  } finally {
    // So se apaga a PROPRIA: entre o fim desta e esta linha pode ja ter
    // comecado outra para a mesma faixa, e apagar a dela deixava duas a andar.
    if (emCurso.get(videoId) === meu) emCurso.delete(videoId);
  }
}

/** O tamanho do ficheiro, já conferido contra o teto. */
async function totalDoAudio(
  url: string,
  knownLength: number | null,
  opts: DownloadOptions,
  registo?: EstadoDoDownload,
): Promise<number> {
  const total = knownLength ?? (await discoverContentLength(url, opts.shouldAbort));
  if (!Number.isSafeInteger(total) || total<=0 || total>MAX_AUDIO_BYTES) throw new Error('Audio file is too large to download safely.');
  if (registo) { registo.total = total; avisarDownloads(); }
  if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
  return total;
}

/**
 * Pede o ficheiro aos bocados, por ordem, e entrega cada um a `receber`.
 * Partilhado pelo download de sempre e pelo que toca enquanto descarrega:
 * as renovações, o encolher depois de um 403 e o cancelamento são os mesmos.
 */
async function pedirBocados(
  url: string,
  total: number,
  opts: DownloadOptions,
  registo: EstadoDoDownload | undefined,
  receber: ((bocado: Uint8Array, offset: number) => void) | null,
  primeiroBocado: number = CHUNK_BYTES,
  /** Com o módulo nativo: cada bocado vai direto para este ficheiro (`receber` não é chamado). */
  paraFicheiro?: string,
  /**
   * Quantos bocados de cada vez depois do primeiro (`bocadosEmParalelo`). Só para
   * quem recebe fora de ordem (o ficheiro, ou o buffer pelo offset): o que toca
   * enquanto descarrega pelo JS quer os bocados por ordem e fica em 1.
   */
  emParalelo: number = 1,
  /** O que toca enquanto descarrega pelo download nativo (20/12): ver `ExtrasDosBocados`. */
  extras?: ExtrasDosBocados,
): Promise<void> {
  let currentUrl = url;
  let chunkSize = CHUNK_BYTES;
  let offset = 0;
  let first = true;
  /** Um lote falhou (um 403, a rede): o resto vai um a um, com o encolher e a renovação de sempre. */
  let semParalelo = emParalelo <= 1;
  const avancar = () => {
    opts.onProgress?.(Math.min(1, offset / total));
    if (registo) {
      registo.bytes = offset;
      registo.bocados += 1;
      registo.bocadoBytes = chunkSize;
      registo.ultimoBocadoEm = Date.now();
      registo.tentativas = 0;
      avisarDownloads();
    }
    extras?.aoAvancar?.(offset);
  };

  // O FIM DO FICHEIRO JUNTO COM O PRIMEIRO BOCADO (20/12). Só para um destino
  // em ficheiro: os bytes chegam fora de ordem, e o `receber` quer-nos por ordem.
  // Sem renovação (o primeiro bocado é que renova) e sem registo (as tentativas
  // são as do bocado da frente). Falhar aqui não é falhar o download: o fim
  // vem depois, por ordem, como sempre.
  const caudaBytes = paraFicheiro ? Math.max(0, Math.floor(extras?.cauda ?? 0)) : 0;
  let limite = total;
  let cauda: Promise<boolean> | null = null;
  let acabou = false;
  if (caudaBytes > 0 && total > Math.min(CHUNK_BYTES, primeiroBocado) + caudaBytes) {
    const inicioDaCauda = total - caudaBytes;
    limite = inicioDaCauda;
    cauda = fetchChunkWithRetry(
      url, inicioDaCauda, total - 1, undefined, () => acabou || !!opts.shouldAbort?.(), total, undefined, paraFicheiro,
    ).then((r) => {
      if (r.escritos !== caudaBytes || acabou) return false;
      extras?.aoChegarACauda?.(inicioDaCauda);
      return true;
    }, () => false);
  }

  try {
    for (;;) {
      while (offset < limite) {
        if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
        if (!first) await sleep(CHUNK_PACING_MS);
        if (!first && opts.entreBocados) {
          await opts.entreBocados(total);
          if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
        }
        // Depois do primeiro, com o URL confirmado: um lote de bocados ao mesmo
        // tempo. Sem renovação dentro do lote (vários pedidos a renovar eram várias
        // resoluções de uma vez); um bocado que falhe faz o resto seguir um a um a
        // partir dele, e os que já tinham chegado depois dele voltam a pedir-se.
        if (!first && !semParalelo && chunkSize === CHUNK_BYTES && limite - offset > chunkSize) {
          const lote: { inicio: number; fim: number }[] = [];
          for (let o = offset; lote.length < emParalelo && o < limite; ) {
            const fim = Math.min(o + chunkSize, limite) - 1;
            lote.push({ inicio: o, fim });
            o = fim + 1;
          }
          // Por ordem, à medida que cada um chega (20/12): quem toca enquanto
          // descarrega recebe o primeiro do lote sem esperar pelo mais lento. Antes
          // de seguir um a um, ou de sair, esperam-se TODOS: nenhum fica a escrever
          // no ficheiro por baixo do que vem a seguir.
          const chegados = lote.map((b) =>
            fetchChunkWithRetry(currentUrl, b.inicio, b.fim, undefined, opts.shouldAbort, total, registo, paraFicheiro)
              .then((v) => ({ ok: true as const, v }), () => ({ ok: false as const, v: null })));
          const todos = () => Promise.all(chegados);
          for (let i = 0; i < lote.length; i++) {
            const r = await chegados[i], b = lote[i];
            if (opts.shouldAbort?.()) { await todos(); throw new Error(DOWNLOAD_ABORTED); }
            if (!r.ok || r.v.escritos !== b.fim - b.inicio + 1) { semParalelo = true; break; }
            if (r.v.bytes && receber) receber(r.v.bytes, b.inicio);
            offset = b.fim + 1;
            avancar();
          }
          await todos();
          if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
          continue;
        }
        const pedido = first ? Math.min(chunkSize, primeiroBocado) : chunkSize;
        first = false;
        const end = Math.min(offset + pedido, limite) - 1;
        let part: Uint8Array | null;
        let escritos: number;
        try {
          const got = await fetchChunkWithRetry(currentUrl, offset, end, opts.renewUrl, opts.shouldAbort, total, registo, paraFicheiro);
          part = got.bytes;
          escritos = got.escritos;
          currentUrl = got.url; // se foi renovado, os chunks seguintes usam o novo
        } catch (e) {
          // Um 403 nem sempre quer dizer URL morto: sem PO Token o CDN também
          // rejeita pedidos GRANDES de propósito. Já renovámos o URL sem
          // sucesso, por isso a hipótese seguinte é o tamanho — encolher e
          // repetir o MESMO offset, até ao mínimo, antes de desistir.
          // SÓ quando o servidor RECUSOU (há código HTTP no erro). Encolhia com
          // qualquer erro, e numa rede que não respondia eram 4 tentativas vezes
          // 3 tamanhos -- ~113 s nos 0:00 (27/9, revisão do Codex).
          const recusado = typeof (e as any)?.http === 'number' && (e as any).http >= 400;
          if (e instanceof Error && e.message !== DOWNLOAD_ABORTED && recusado && chunkSize > MIN_CHUNK_BYTES) {
            chunkSize = Math.max(MIN_CHUNK_BYTES, Math.floor(chunkSize / 4));
            continue;
          }
          throw e;
        }
        const expected = end - offset + 1;
        if (escritos !== expected) {
          throw new Error(`Chunk incompleto (${escritos}/${expected} bytes) @${offset}`);
        }
        if (part && receber) receber(part, offset);
        offset = end + 1;
        avancar();
      }
      if (limite >= total) break;
      // A frente chegou ao fim que se pediu logo: se ele chegou bem, está tudo.
      const caudaChegou = cauda ? await cauda : false;
      if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
      limite = total;
      if (caudaChegou) {
        offset = total;
        avancar();
        break;
      }
    }
  } finally {
    // O fim pedido à parte não fica a escrever depois de isto acabar (um erro
    // a meio, um cancelamento): cancela-se já, sem esperar pelo segundo.
    acabou = true;
    if (cauda) verificarCancelamentos();
  }
}

/**
 * O que o stream pelo download nativo pede a mais ao `pedirBocados` (20/12).
 * Os bocados vão direto para o ficheiro, por isso os bytes nunca passam por
 * aqui: diz-se só onde já há bytes.
 */
type ExtrasDosBocados = {
  /** Pede também os últimos `cauda` bytes, junto com o primeiro bocado. */
  cauda?: number;
  /** Já há `seguidos` bytes no ficheiro, sem buracos, a contar do 0 (chamado por ordem). */
  aoAvancar?: (seguidos: number) => void;
  /** O fim pedido à parte chegou: de `inicio` até ao fim do ficheiro. */
  aoChegarACauda?: (inicio: number) => void;
};

async function descarregarAgora(
  videoId: string,
  url: string,
  knownLength: number | null,
  durationSeconds: number | null,
  opts: DownloadOptions,
  dest: any,
  registo?: EstadoDoDownload
): Promise<string> {
  if (descarregadorNativo && Platform.OS !== 'web') {
    return descarregarParaFicheiro(videoId, url, knownLength, durationSeconds, opts, descarregadorNativo, registo);
  }
  const total = await totalDoAudio(url, knownLength, opts, registo);
  const combined = new Uint8Array(total);
  // Cada fase daqui para baixo é síncrona: o tempo dela é o tempo em que a
  // app não respondeu a toques (3/10, lib/processamentoDoAudio.ts).
  const proc = processamentoVazio();
  let t = 0;
  // Escreve diretamente no buffer final — sem parts[] intermédio, que
  // duplicava o pico de RAM (2× o ficheiro; ~220MB num mix de 2h).
  await pedirBocados(url, total, opts, registo, (part, offset) => {
    const antes = relogio();
    combined.set(part, offset);
    proc.juntarMs += relogio() - antes;
  }, CHUNK_BYTES, undefined, bocadosEmParalelo(opts.prioridade));
  if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);

  // Opus (o itag 251 vem em WebM, que o AVPlayer não abre): os mesmos pacotes
  // passam para um MP4 escrito já com a duração só nos fragmentos -- por isso
  // NÃO passa pelo mp4Fixer. Um WebM que não se sabe converter atira
  // (`OPUS_INVALIDO`) e não se publica nada: quem pediu volta ao AAC.
  if (pareceWebm(combined)) {
    t = relogio();
    const { mp4 } = converterWebmParaMp4(combined);
    proc.converterMs = relogio() - t;
    const parcialOpus = new File(audioDir(), nomeDoParcial(videoId));
    t = relogio();
    const uriOpus = publicarAudio({
      parcial: parcialOpus,
      destino: ficheiroOpus(videoId),
      dados: mp4,
      total: mp4.length,
      abortado: opts.shouldAbort,
      erroDeAborto: DOWNLOAD_ABORTED,
    });
    proc.escreverMs = relogio() - t;
    if (registo) registo.processamento = { ...proc, formato: 'opus' };
    cachedIdsIndex?.add(videoId);changed(videoId);
    return uriOpus;
  }

  // Corrige a duração no contentor MP4 (m4a) antes de gravar em disco: zera
  // os cabeçalhos do moov para o AVPlayer deixar de somar moov + fragmentos
  // (ver mp4Fixer.ts). Não precisa da duração real para isso, por isso corre
  // sempre — durationSeconds só é usada para o mehd, quando exista.
  t = relogio();
  fixMp4Duration(combined, durationSeconds);
  proc.corrigirMs = relogio() - t;

  // Escrever primeiro para .part e so promover depois de confirmar o tamanho.
  // Como estava, o create() publicava o nome final ANTES de a escrita acabar:
  // uma interrupcao deixava um ficheiro truncado com o nome bom, e o
  // `if (dest.exists)` la em cima devolvia-o para sempre -- a faixa nunca mais
  // tocava e nao havia mensagem nenhuma a dizer porque.
  const parcial = new File(audioDir(), `${PREFIX}${videoId}-${Date.now()}-${Math.random().toString(36).slice(2)}.part`);
  t = relogio();
  const uri = publicarAudio({
    parcial,
    destino: ficheiroAac(videoId),
    dados: combined,
    total,
    abortado: opts.shouldAbort,
    erroDeAborto: DOWNLOAD_ABORTED,
  });
  proc.escreverMs = relogio() - t;
  if (registo) registo.processamento = { ...proc, formato: 'aac' };
  cachedIdsIndex?.add(videoId);changed(videoId);
  return uri;
}

/**
 * O download pelo módulo nativo (4/10): os bocados vão do URLSession direto
 * para o `.part`, e o que o JavaScript faz no fim é pequeno -- ler os 4 bytes
 * que dizem o formato e, num AAC, corrigir a duração no próprio ficheiro
 * (`corrigirMp4NoFicheiro`, só a cabeça e os cabeçalhos das boxes). Um Opus
 * vira MP4 no Swift. O resultado em disco é o mesmo do caminho de sempre: o
 * da correção prova-o o `test-mp4-no-ficheiro.mjs`, e o da conversão o teste
 * do Swift no CI, contra o JavaScript.
 */
async function descarregarParaFicheiro(
  videoId: string,
  url: string,
  knownLength: number | null,
  durationSeconds: number | null,
  opts: DownloadOptions,
  nativo: DescarregadorNativo,
  registo?: EstadoDoDownload,
): Promise<string> {
  const total = await totalDoAudio(url, knownLength, opts, registo);
  const proc = { ...processamentoVazio(), nativo: true, foraMs: 0 };
  const parcial = new File(audioDir(), nomeDoParcial(videoId));
  let convertido: any = null;
  try {
    parcial.create();
    await pedirBocados(url, total, opts, registo, null, CHUNK_BYTES, parcial.uri, bocadosEmParalelo(opts.prioridade));
    if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
    if (parcial.size !== total) throw new Error(AUDIO_INCOMPLETO);

    // O formato diz-se nos 4 primeiros bytes (a assinatura EBML de um WebM).
    let t = relogio();
    const h = parcial.open('rw');
    let webm = false;
    try {
      h.offset = 0;
      webm = pareceWebm(h.readBytes(4));
      if (!webm) {
        // Corrigir a duração no sítio. Quando não dá para garantir o mesmo
        // resultado, o caminho de sempre: o fixer sobre o ficheiro inteiro.
        const { exato } = corrigirMp4NoFicheiro({
          ler: (pos, n) => { h.offset = pos; return h.readBytes(n); },
          escrever: (pos, b) => { h.offset = pos; h.writeBytes(b); },
        }, total, durationSeconds);
        if (!exato) {
          h.offset = 0;
          const tudo = h.readBytes(total);
          fixMp4Duration(tudo, durationSeconds);
          h.offset = 0;
          h.writeBytes(tudo);
        }
      }
    } finally {
      h.close();
    }
    if (!webm) proc.corrigirMs = relogio() - t;

    if (webm) {
      // Opus: o WebM vira MP4 no Swift, de ficheiro para ficheiro. Um WebM que
      // não se sabe converter atira `OPUS_INVALIDO`, e quem pediu volta ao AAC.
      convertido = new File(audioDir(), nomeDoParcial(videoId));
      let r: { bytes: number; segundos: number; ms: number };
      try {
        r = await nativo.converterOpus(parcial.uri, convertido.uri);
      } catch (erro: any) {
        const msg = String(erro?.message ?? erro);
        if (msg.includes(OPUS_INVALIDO)) throw new Error(`${OPUS_INVALIDO}: ${msg.slice(msg.indexOf(OPUS_INVALIDO) + OPUS_INVALIDO.length + 2)}`);
        throw erro;
      }
      proc.foraMs = r.ms;
      if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
      if (convertido.size !== r.bytes) throw new Error(AUDIO_INCOMPLETO);
      t = relogio();
      const destinoOpus = ficheiroOpus(videoId);
      if (!destinoOpus.exists) convertido.moveSync(destinoOpus);
      proc.escreverMs = relogio() - t;
      if (registo) registo.processamento = { ...proc, formato: 'opus' };
      cachedIdsIndex?.add(videoId); changed(videoId);
      return destinoOpus.uri;
    }

    t = relogio();
    const destino = ficheiroAac(videoId);
    if (!destino.exists) parcial.moveSync(destino);
    proc.escreverMs = relogio() - t;
    if (registo) registo.processamento = { ...proc, formato: 'aac' };
    cachedIdsIndex?.add(videoId); changed(videoId);
    return destino.uri;
  } finally {
    // Depois de um `moveSync` o objeto aponta para o DESTINO (a lição da
    // v1.11.0, `publicarDownload.ts`): apaga-se o que NÃO ficou num caminho
    // publicado -- o WebM depois de convertido, um temporário que perdeu para
    // um ficheiro que já existia, ou tudo depois de uma falha.
    for (const f of [parcial, convertido]) {
      if (!f || publicadoEm(f, videoId)) continue;
      try { if (f.exists) f.delete(); } catch { /* fica para a limpeza do arranque */ }
    }
  }
}

/** O ficheiro passou a ser um dos publicados (o `moveSync` mudou-lhe a `uri`)? */
function publicadoEm(ficheiro: any, videoId: string): boolean {
  return ficheiro.uri === ficheiroAac(videoId).uri || ficheiro.uri === ficheiroOpus(videoId).uri;
}

// ------------------------------------------------------------
// Tocar enquanto descarrega
// ------------------------------------------------------------

/**
 * A ponte para o módulo nativo que serve o ficheiro ao AVPlayer à medida que
 * ele cresce (`modules/duotone-stream`). Entra por parâmetro: os testes dão uma
 * de mentira, e a app a verdadeira.
 */
export type LigacaoAoMotor = {
  /** Abre uma sessão sobre o `.part` e devolve a uri a dar ao motor. */
  abrir(sessao: string, caminho: string, total: number): string;
  /** Já há `disponiveis` bytes no disco, a contar do início. */
  cresceu(sessao: string, disponiveis: number): void;
  /**
   * Um pedaço [inicio, fim) já está no disco, com um buraco antes dele (o fim do
   * ficheiro, 20/12). Opcional: um binário anterior à 9.0.1 não o tem, e aí o
   * fim chega por ordem, como antes.
   */
  chegou?(sessao: string, inicio: number, fim: number): void;
  /** O ficheiro está todo no disco. */
  concluir(sessao: string): void;
  /** Esquece a sessão; os pedidos do motor por responder falham. */
  fechar(sessao: string): void;
};

export type Transmissao =
  | { tipo: 'ficheiro'; uri: string }
  | {
      tipo: 'stream';
      uri: string;
      sessao: string;
      /**
       * O ficheiro já na cache quando o download acabar; `null` se não se
       * publicou (ver `mp4AoVivo`). Rejeita se o download falhar a meio.
       */
      ficheiro: Promise<string | null>;
      /** Larga o lado nativo. Quem toca chama-o quando deixa de tocar isto. */
      fechar: () => void;
    };

function nomeDoParcial(videoId: string): string {
  return `${PREFIX}${videoId}-${Date.now()}-${Math.random().toString(36).slice(2)}.part`;
}

/**
 * Descarrega como o `downloadProgressiveAudio`, mas escreve para o disco à
 * medida que os bocados chegam e entrega o `.part` a crescer ao AVPlayer: o som
 * começa com o primeiro bocado em vez de esperar pelo ficheiro inteiro.
 *
 * Resolve quando os primeiros bytes (a cabeça já corrigida, ver `mp4AoVivo`)
 * estão em disco. Se a faixa já está descarregada, ou se já anda um download
 * dela (o Smart Cache adiantou-a), devolve `ficheiro`, como o caminho antigo.
 * Se o módulo nativo recusar a sessão, o download segue na mesma e devolve o
 * ficheiro no fim: nunca é pior do que dantes.
 *
 * Ocupa a MESMA vaga da fila e aparece no MESMO registo (`estadoDoDownload`),
 * e quem pedir esta faixa entretanto espera por ele (`emCurso`).
 */
export async function transmitirAudio(
  videoId: string,
  url: string,
  knownLength: number | null,
  durationSeconds: number | null,
  ligacao: LigacaoAoMotor,
  opts: DownloadOptions = {},
): Promise<Transmissao> {
  const dest = cachedAudioFile(videoId);
  if (dest.exists) return { tipo: 'ficheiro', uri: dest.uri };
  if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
  if (emCurso.has(videoId)) {
    return { tipo: 'ficheiro', uri: await downloadProgressiveAudio(videoId, url, knownLength, durationSeconds, opts) };
  }

  const sessao = `${videoId.replace(/[^A-Za-z0-9_-]/g, '')}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  let fechada = false;
  const fechar = () => {
    if (fechada) return;
    fechada = true;
    try { ligacao.fechar(sessao); } catch { /* sem módulo, nada a largar */ }
  };

  let entregue = false;
  let entregar!: (t: Transmissao) => void;
  let recusar!: (erro: unknown) => void;
  const arranque = new Promise<Transmissao>((sim, nao) => { entregar = sim; recusar = nao; });

  // O que fica no `emCurso` para quem se juntar (ver mais abaixo).
  let partilhado: Promise<string> | null = null;
  const meu = (async (): Promise<string | null> => {
    const registo: EstadoDoDownload = {
      videoId, prioridade: opts.prioridade ?? 'reproducao', fase: 'na-fila', pedidoEm: Date.now(), inicioEm: null,
      bytes: 0, total: knownLength, bocados: 0, bocadoBytes: CHUNK_BYTES, ultimoBocadoEm: null,
      tentativas: 0, ultimoHttp: null, urlRenovado: false,
    };
    downloads.set(videoId, registo);
    avisarDownloads();
    let resultado: FimDeDownload['resultado'] = 'ok';
    try {
      const bilhete = await esperarDownload(
        (signal) => pedirVez(opts.prioridade ?? 'reproducao', signal), opts.shouldAbort, null,
      );
      try {
        if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
        if (dest.exists) return dest.uri;
        registo.fase = 'a-descarregar';
        registo.inicioEm = Date.now();
        avisarDownloads();
        const publicado = await transmitirAgora(videoId, url, knownLength, durationSeconds, opts, dest, registo, ligacao, sessao, (uri) => {
          if (entregue) return;
          entregue = true;
          entregar({ tipo: 'stream', uri, sessao, ficheiro: meu, fechar });
        });
        if (publicado === null) resultado = 'nao-publicado';
        return publicado;
      } finally {
        largarVez(bilhete);
      }
    } catch (erro) {
      resultado = resultadoDoErro(erro);
      throw erro;
    } finally {
      if (downloads.get(videoId) === registo) {
        downloads.delete(videoId);
        avisarDownloads();
      }
      avisarFim(registo, resultado, 'stream');
      // Sai do `emCurso` ANTES de assentar: quem reage ao fim deste (a rede de
      // segurança do leitor, depois de um download falhado a meio) tem de
      // começar um download novo, e não juntar-se a este que já acabou.
      if (partilhado && emCurso.get(videoId) === partilhado) emCurso.delete(videoId);
    }
  })();

  // Para quem se juntar: um ficheiro que não se publicou é, para eles, um
  // download abandonado -- e aí descarregam-no pelo caminho antigo.
  const juntar = meu.then((uri) => {
    if (uri === null) throw new Error(DOWNLOAD_ABORTED);
    return uri;
  });
  juntar.catch(() => {});
  partilhado = juntar;
  emCurso.set(videoId, juntar);

  meu.then(
    (uri) => {
      if (entregue) return;
      // Acabou sem nunca ter aberto a torneira ao motor.
      entregue = true;
      fechar();
      if (uri) { entregar({ tipo: 'ficheiro', uri }); return; }
      downloadProgressiveAudio(videoId, url, knownLength, durationSeconds, opts)
        .then((u) => entregar({ tipo: 'ficheiro', uri: u }), recusar);
    },
    (erro) => {
      if (entregue) return;
      entregue = true;
      fechar();
      recusar(erro);
    },
  );
  return arranque;
}

async function transmitirAgora(
  videoId: string,
  url: string,
  knownLength: number | null,
  durationSeconds: number | null,
  opts: DownloadOptions,
  dest: any,
  registo: EstadoDoDownload,
  ligacao: LigacaoAoMotor,
  sessao: string,
  aoArrancar: (uri: string) => void,
): Promise<string | null> {
  const total = await totalDoAudio(url, knownLength, opts, registo);
  const parcial = new File(audioDir(), nomeDoParcial(videoId));
  let publicado = false;
  let escrita: any = null;
  try {
    parcial.create();
    const nativo = descarregadorNativo;
    escrita = parcial.open(nativo ? 'rw' : 'w');
    let uriDoMotor: string | null = null;
    try {
      uriDoMotor = ligacao.abrir(sessao, parcial.uri, total);
    } catch {
      // Sem sessão nativa o download continua: no fim há ficheiro na mesma.
    }

    const remendo = criarMp4AoVivo(durationSeconds);
    if (nativo) {
      // PELO DOWNLOAD NATIVO (20/12, 9.0.1). O mesmo da música que se descarrega
      // sem tocar (`descarregarParaFicheiro`): vários bocados de cada vez, direto
      // do URLSession para o `.part`. O stream ia um bocado de cada vez pelo
      // `fetch` do JS, a metade da velocidade (0,4 a 0,8 MB/s contra 1,2 a 1,8
      // nos mesmos dias), e era mais lento a dar som do que esperar pelo
      // ficheiro. A correção da duração continua a ser a do `mp4AoVivo`: os
      // bytes que já estão seguidos no disco passam por ela por ordem, e o que
      // ela solta volta ao mesmo sítio antes de o motor o poder ler.
      const h = escrita;
      registo.stream = { nativo: true, cauda: 'nao' };
      let lidos = 0;
      let libertados = 0;
      /** O fim servido cru ao motor, à espera de que o início chegue a ele. */
      let caudaPorDar: number | null = null;
      let caudaDada: number | null = null;
      /**
       * O corpo é de fragmentos: a primeira box de topo depois da cabeça é um
       * `moof` (`null` enquanto não se sabe). Num m4a do YouTube é sempre; num mp4
       * de outro feitio (um `mdat` logo a seguir, e o `moov` no fim) o fim do
       * ficheiro é a cabeça, e cru estaria errado.
       */
      let deFragmentos: boolean | null = null;
      const verSeEDeFragmentos = () => {
        if (deFragmentos !== null) return;
        let pos = 0;
        for (let boxes = 0; boxes < 64 && pos + 16 <= lidos; boxes++) {
          h.offset = pos;
          const c: Uint8Array = h.readBytes(16);
          if (c.length < 16) return;
          let tamanho = ((c[0] << 24) | (c[1] << 16) | (c[2] << 8) | c[3]) >>> 0;
          const tipo = String.fromCharCode(c[4], c[5], c[6], c[7]);
          if (tamanho === 1) {
            // Tamanho de 64 bits: só se sabe medir com a metade de cima a zero.
            const alto = ((c[8] << 24) | (c[9] << 16) | (c[10] << 8) | c[11]) >>> 0;
            tamanho = alto !== 0 ? -1 : ((c[12] << 24) | (c[13] << 16) | (c[14] << 8) | c[15]) >>> 0;
          }
          if (tipo === 'moof' || tipo === 'mdat') { deFragmentos = tipo === 'moof'; return; }
          if (tamanho < 8) { deFragmentos = false; return; }
          pos += tamanho;
        }
      };
      const darAoMotor = () => {
        if (!uriDoMotor) return;
        try { ligacao.cresceu(sessao, libertados); } catch { /* o motor espera pelo fim */ }
        // O fim só vai depois de a cabeça estar corrigida (o `mp4AoVivo` soltou-a)
        // e de se saber que o corpo é de fragmentos (`verSeEDeFragmentos`).
        if (caudaPorDar !== null && libertados > 0) verSeEDeFragmentos();
        if (caudaPorDar !== null && libertados > 0 && deFragmentos === true && libertados < caudaPorDar && ligacao.chegou) {
          try {
            ligacao.chegou(sessao, caudaPorDar, total);
            caudaDada = caudaPorDar;
            if (registo.stream) registo.stream.cauda = 'servida';
          } catch { /* sem a função: o fim chega por ordem */ }
          caudaPorDar = null;
        } else if (caudaPorDar !== null && libertados >= caudaPorDar) {
          // O início já lá chegou: o fim vai por ordem.
          caudaPorDar = null;
        }
        if (libertados > 0) aoArrancar(uriDoMotor);
      };
      const devolver = (saida: Uint8Array) => {
        if (!saida.length) return;
        const pos = libertados;
        // O que o motor já leu cru e a correção mudou: fica dito no evento.
        if (caudaDada !== null && pos + saida.length > caudaDada && registo.stream?.cauda === 'servida') {
          const de = Math.max(pos, caudaDada);
          h.offset = de;
          const antes: Uint8Array = h.readBytes(pos + saida.length - de);
          for (let i = 0; i < antes.length; i++) {
            if (antes[i] !== saida[de - pos + i]) { registo.stream.cauda = 'mudou'; break; }
          }
        }
        h.offset = pos;
        h.writeBytes(saida);
        libertados += saida.length;
        darAoMotor();
      };
      const seguir = (ate: number) => {
        while (lidos < ate) {
          const n = Math.min(ate - lidos, CHUNK_BYTES);
          h.offset = lidos;
          const bytes: Uint8Array = h.readBytes(n);
          if (bytes.length !== n) throw new Error(AUDIO_INCOMPLETO);
          lidos += n;
          devolver(remendo.receber(bytes));
        }
      };
      await pedirBocados(
        url, total, opts, registo, null, PRIMEIRO_BOCADO_A_TOCAR, parcial.uri, bocadosEmParalelo(opts.prioridade),
        {
          cauda: uriDoMotor && ligacao.chegou ? CAUDA_A_TOCAR : 0,
          aoAvancar: seguir,
          aoChegarACauda: (inicio) => {
            caudaPorDar = inicio;
            darAoMotor();
          },
        },
      );
      seguir(total);
      const { resto, exato } = remendo.acabar();
      devolver(resto);
      h.close();
      escrita = null;
      if (libertados !== total || parcial.size !== total) throw new Error(AUDIO_INCOMPLETO);
      if (uriDoMotor) {
        try { ligacao.concluir(sessao); } catch { /* idem */ }
      }
      if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
      if (!exato) return null;
      if (dest.exists) return dest.uri;
      parcial.moveSync(dest);
      publicado = true;
      cachedIdsIndex?.add(videoId); changed(videoId);
      return dest.uri;
    }

    // Sem o módulo do download (um binário antigo): pelo JS, um bocado de cada
    // vez e por ordem, como até à 9.0.0.
    registo.stream = { nativo: false, cauda: 'nao' };
    let escritos = 0;
    const escrever = (dados: Uint8Array) => {
      if (!dados.length) return;
      escrita.writeBytes(dados);
      escritos += dados.length;
      if (!uriDoMotor) return;
      try { ligacao.cresceu(sessao, escritos); } catch { /* o motor espera pelo fim */ }
      aoArrancar(uriDoMotor);
    };
    await pedirBocados(url, total, opts, registo, (bocado) => escrever(remendo.receber(bocado)), PRIMEIRO_BOCADO_A_TOCAR);
    const { resto, exato } = remendo.acabar();
    escrever(resto);
    escrita.close();
    escrita = null;
    if (escritos !== total || parcial.size !== total) throw new Error(AUDIO_INCOMPLETO);
    if (uriDoMotor) {
      try { ligacao.concluir(sessao); } catch { /* idem */ }
    }
    if (opts.shouldAbort?.()) throw new Error(DOWNLOAD_ABORTED);
    // Não se publica o que não ficou igual ao do caminho antigo. O motor
    // continua a ler o que já abriu: apagar um ficheiro aberto não o tira a
    // quem o tem aberto.
    if (!exato) return null;
    if (dest.exists) return dest.uri;
    parcial.moveSync(dest);
    publicado = true;
    cachedIdsIndex?.add(videoId);changed(videoId);
    return dest.uri;
  } finally {
    if (escrita) {
      try { escrita.close(); } catch { /* já fechada */ }
    }
    // Pela bandeira e não pelo `exists`: depois do moveSync o objeto aponta
    // para o destino (ver publicarDownload.ts).
    if (!publicado) {
      try { if (parcial.exists) parcial.delete(); } catch { /* lixo, não erro */ }
    }
  }
}

/** Um `.part` com mais do que isto é de um download que a app não acabou. */
const PARCIAL_ESQUECIDO_MS = 30 * 60 * 1000;

/**
 * Apaga os `.part` que ficaram de downloads interrompidos (a app fechada a
 * meio de uma música que tocava enquanto descarregava). O caminho antigo
 * escrevia o `.part` e mudava-lhe o nome no mesmo instante; este vive o
 * download inteiro. A idade vem do nome, e um recente nunca se apaga: pode
 * estar a ser escrito.
 */
export function limparParciaisEsquecidos(agora: number = Date.now()): void {
  if (Platform.OS === 'web') return;
  try {
    for (const entry of audioDir().list()) {
      if (!(entry instanceof File) || !entry.name.startsWith(PREFIX) || !entry.name.endsWith('.part')) continue;
      const partes = /^(.+)-(\d{12,})-[a-z0-9]*\.part$/.exec(entry.name.slice(PREFIX.length));
      if (partes && (downloads.has(partes[1]) || emCurso.has(partes[1]))) continue;
      const criado = Number(partes?.[2]);
      if (Number.isFinite(criado) && agora - criado < PARCIAL_ESQUECIDO_MS) continue;
      try { entry.delete(); } catch { /* em uso: fica para a próxima */ }
    }
  } catch {
    // oportunista, como a limpeza da cache
  }
}
