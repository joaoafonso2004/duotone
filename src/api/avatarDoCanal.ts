import AsyncStorage from '@react-native-async-storage/async-storage';
import { chaveDoTitulo } from '../lib/albunsDoArtista';
import { chaveDeArtista } from '../lib/artistName';
import { avatarNaResposta, eCanalAutomatico, fotoDoCanalProprio } from '../lib/avatarDoCanal';
import type { VideoAchado } from '../lib/fotoDoArtista';
import { contarPedido, emRecuo } from '../lib/pedidosAoYouTube';
import { CLIENT, searchYouTubeFreeWithChannel } from './ytSearchFree';

/**
 * A foto do canal oficial de um artista (19/12, `lib/avatarDoCanal.ts`): UM
 * pedido ao `browse` do canal, e só para quem o catálogo não tem foto e cujo
 * canal as músicas provaram (quem chama decide). Fica guardada no aparelho por
 * canal, 30 dias (e "não tem" 7), no AsyncStorage: no PC é o localStorage, e
 * nada vai ao `yt_cache` do Supabase.
 *
 * No iPhone o `fetch` é nativo. No PC a janela não pode pedir a outro site:
 * vai pelo processo da casca (`yt_canal`, desktop/src/rede.rs), que devolve só
 * o cabeçalho e os metadados. Sem a ponte (uma casca antiga), não há foto e
 * a página fica sem imagem. Com o YouTube a recusar (`emRecuo()`), não se pede.
 *
 * Um canal automático ("- Topic", 22/12) tem a capa do último single no lugar da
 * foto: procura-se então o canal do próprio artista, por até duas músicas dele
 * (uma pesquisa cada, só até acertar). No máximo três pedidos por artista sem foto
 * no catálogo, uma vez por mês (ou por semana, se não houver nenhuma).
 */
const ENDPOINT = 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false';
const PRAZO_MS = 15_000;
/** v2 (22/12): a v1 guardou capas de canais automáticos como se fossem fotos. */
const CHAVE = 'duotone:avatares-dos-canais:v2';
const CHAVE_ANTIGA = 'duotone:avatares-dos-canais:v1';
const DIA_MS = 86_400_000;
const VALIDADE = 30 * DIA_MS;
const VALIDADE_SEM_FOTO = 7 * DIA_MS;
/** Um teto para o que fica no disco: uma foto por artista sem foto no catálogo. */
const ATE = 300;
const FORMA_DO_CANAL = /^UC[A-Za-z0-9_-]{22}$/;

type Conhecido = { url: string | null; em: number;
  /** Os vídeos que a procura do canal próprio trouxe (`lib/fotoDoArtista.ts`): de graça, para a foto de origem. */
  videos?: VideoAchado[] };
const conhecidos = new Map<string, Conhecido>();
const aPedir = new Map<string, Promise<string | null>>();
let lido: Promise<void> | null = null;
let gravar: ReturnType<typeof setTimeout> | undefined;

function lerDoDisco(): Promise<void> {
  if (!lido) {
    lido = AsyncStorage.getItem(CHAVE).then((texto) => {
      if (!texto) return;
      for (const [k, v] of JSON.parse(texto) as [string, Conhecido][]) {
        if (!conhecidos.has(k) && v && typeof v.em === 'number') conhecidos.set(k, v);
      }
    }).catch(() => {});
    void AsyncStorage.removeItem(CHAVE_ANTIGA).catch(() => {});
  }
  return lido;
}

const aindaVale = (c: Conhecido | undefined): c is Conhecido =>
  !!c && Date.now() - c.em < (c.url ? VALIDADE : VALIDADE_SEM_FOTO);

function lembrar(canal: string, url: string | null, videos: VideoAchado[]) {
  conhecidos.delete(canal);
  conhecidos.set(canal, { url, em: Date.now(), ...(videos.length ? { videos } : {}) });
  // O Map guarda pela ordem de entrada: os primeiros são os mais antigos.
  for (const k of conhecidos.keys()) {
    if (conhecidos.size <= ATE) break;
    conhecidos.delete(k);
  }
  clearTimeout(gravar);
  gravar = setTimeout(() => {
    void AsyncStorage.setItem(CHAVE, JSON.stringify([...conhecidos])).catch(() => {});
  }, 1500);
}

async function pedirOCanal(canal: string): Promise<unknown> {
  const ponte = typeof window !== 'undefined' ? window.duotoneDesktop : undefined;
  if (ponte) {
    if (!ponte.lerCanalDoYouTube) return null;
    return ponte.lerCanalDoYouTube({ browseId: canal, clientVersion: CLIENT.clientVersion });
  }
  const controlo = new AbortController();
  const prazo = setTimeout(() => controlo.abort(), PRAZO_MS);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      signal: controlo.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-YouTube-Client-Name': '1',
        'X-YouTube-Client-Version': CLIENT.clientVersion,
      },
      body: JSON.stringify({ context: { client: CLIENT }, browseId: canal }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(prazo);
  }
}

/** Quantos vídeos se guardam de um artista sem canal próprio. */
const VIDEOS_A_GUARDAR = 12;

/** Os vídeos que a procura do canal trouxe. Só depois de o `avatarDoCanal` responder `null`. */
export function videosDoCanal(canal: string | null | undefined): readonly VideoAchado[] {
  return (canal && conhecidos.get(canal)?.videos) || SEM_VIDEOS;
}
const SEM_VIDEOS: readonly VideoAchado[] = [];

/** Quantas músicas dele se experimentam para encontrar o canal que ele fez. */
const MUSICAS_A_PROCURAR = 2;
/** De quem é o canal, para o procurar quando este é automático: o nome e as músicas dele. */
export type DonoDoCanal = { nome: string; titulos: readonly string[] };

async function procurarCanalProprio({ nome, titulos }: DonoDoCanal, videos: VideoAchado[]): Promise<string | null> {
  for (const titulo of titulos.slice(0, MUSICAS_A_PROCURAR)) {
    const achados = await searchYouTubeFreeWithChannel(`${nome} ${titulo}`);
    const foto = fotoDoCanalProprio(achados.map((r) => ({ canal: r.channel, fotoDoCanal: r.fotoDoCanal, titulo: r.track.title })),
      nome, titulo, chaveDeArtista, chaveDoTitulo);
    if (foto) return foto;
    const tidos = new Set(videos.map((v) => v.id));
    for (const r of achados) {
      if (/ - Topic$/.test(r.channel.trim()) || tidos.has(r.track.sourceId) || !r.imagemGrande) continue;
      videos.push({ id: r.track.sourceId, titulo: r.track.title, canal: r.channel, visualizacoes: r.visualizacoes ?? null });
    }
  }
  return null;
}

/** A foto do canal se já se souber: `undefined` ainda não se sabe; `null` não tem. */
export function avatarJaConhecido(canal: string | null | undefined): string | null | undefined {
  if (!canal || !FORMA_DO_CANAL.test(canal)) return null;
  void lerDoDisco();
  const c = conhecidos.get(canal);
  return aindaVale(c) ? c.url : undefined;
}

/**
 * A foto do canal. Um pedido por canal (os de uma mesma página juntam-se), e
 * uma falha (rede, recusa, casca antiga) não fica guardada: responde `null` e
 * a próxima abertura tenta outra vez.
 */
export function avatarDoCanal(canal: string | null | undefined, dono: DonoDoCanal): Promise<string | null> {
  if (!canal || !FORMA_DO_CANAL.test(canal)) return Promise.resolve(null);
  const jaVai = aPedir.get(canal);
  if (jaVai) return jaVai;
  const pedido = (async () => {
    await lerDoDisco();
    const c = conhecidos.get(canal);
    if (aindaVale(c)) return c.url;
    if (emRecuo()) return null;
    const resposta = await contarPedido('canal', () => pedirOCanal(canal));
    // A casca antiga não tem a ponte: não se sabe, e nada fica.
    if (resposta == null) return null;
    const videos: VideoAchado[] = [];
    const url = eCanalAutomatico(resposta) ? await procurarCanalProprio(dono, videos) : avatarNaResposta(resposta);
    lembrar(canal, url, videos.slice(0, VIDEOS_A_GUARDAR));
    return url;
  })().catch(() => null).finally(() => aPedir.delete(canal));
  aPedir.set(canal, pedido);
  return pedido;
}
