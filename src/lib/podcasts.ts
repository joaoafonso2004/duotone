/**
 * Os podcasts (9/12, feedback de utilizadores: "adding podcast profiles and
 * podcasts"; a A de docs/feedback-9-12-maquete.html, escolhida pelo João).
 *
 * A fonte: a lista pública de podcasts que o Apple Podcasts usa (a Search API do
 * iTunes, gratuita e sem chave) e o feed RSS de cada podcast. O áudio vem num
 * mp3 direto de quem o publica: começa logo, sem extração e sem nenhum pedido
 * ao sítio das músicas.
 *
 * Aqui só as contas, sem imports de runtime (corre em Node puro): ler a resposta
 * da pesquisa, ler o feed, o id de cada episódio, a faixa que o leitor toca e as
 * frases de cada episódio. Quem pede é `api/podcasts.ts`; quem guarda,
 * `state/podcasts.ts`.
 */
import type { Track } from '../types';

export type Podcast = {
  /** O `collectionId` da lista do Apple Podcasts. */
  id: string;
  titulo: string;
  autor: string;
  capa: string | null;
  /** O endereço do feed RSS. */
  feed: string;
  /** Quantos episódios a lista diz que tem (só da pesquisa). */
  episodios?: number | null;
};

export type Episodio = {
  /** 11 caracteres, como um id de vídeo: o motor do PC e o leitor do iPhone chaveiam por ele. */
  id: string;
  podcastId: string;
  titulo: string;
  /** O texto do episódio, sem HTML, cortado. */
  descricao: string;
  /** O mp3 (ou m4a) de quem publica. */
  url: string;
  tipo: string | null;
  /** Quando saiu (ms desde 1970). */
  publicado: number | null;
  duracaoS: number | null;
  capa: string | null;
};

export type FeedLido = {
  titulo: string;
  autor: string;
  capa: string | null;
  descricao: string;
  episodios: Episodio[];
};

/** Um feed pode ter milhares de episódios: ficam os mais recentes. */
export const MAXIMO_DE_EPISODIOS = 300;
const MAXIMO_DA_DESCRICAO = 400;

// ------------------------------------------------------------ a pesquisa

/** O pedido à lista de podcasts (a Search API do iTunes). */
export function urlDaPesquisaDePodcasts(termo: string, limite = 25): string {
  return `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=${limite}&term=${encodeURIComponent(termo.trim())}`;
}

/** Os podcasts da resposta da pesquisa: só os que têm feed. */
export function lerPesquisaDePodcasts(resposta: unknown): Podcast[] {
  const lista = (resposta as any)?.results;
  if (!Array.isArray(lista)) return [];
  const vistos = new Set<string>();
  const fora: Podcast[] = [];
  for (const r of lista) {
    const id = r?.collectionId != null ? String(r.collectionId) : '';
    const feed = typeof r?.feedUrl === 'string' ? r.feedUrl.trim() : '';
    const titulo = String(r?.collectionName ?? r?.trackName ?? '').trim();
    if (!id || !/^https?:\/\//i.test(feed) || !titulo || vistos.has(id)) continue;
    vistos.add(id);
    fora.push({
      id,
      titulo,
      autor: String(r?.artistName ?? '').trim(),
      capa: capaGrande(r?.artworkUrl600 ?? r?.artworkUrl100 ?? null),
      feed,
      episodios: typeof r?.trackCount === 'number' ? r.trackCount : null,
    });
  }
  return fora;
}

/** A capa a 600 px (a lista dá 100 e 600; uma de 100 sobe para 600). */
function capaGrande(url: unknown): string | null {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null;
  return url.replace(/\/\d+x\d+bb\./, '/600x600bb.');
}

// ------------------------------------------------------------ o feed

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodificar(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (todo, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    }
    return ENTIDADES[e.toLowerCase()] ?? todo;
  });
}

/** O texto de um elemento: o CDATA tal como está, o resto com as entidades decodificadas. */
function textoDe(bruto: string): string {
  const partes: string[] = [];
  let resto = bruto;
  for (;;) {
    const i = resto.indexOf('<![CDATA[');
    if (i < 0) { partes.push(decodificar(resto)); break; }
    partes.push(decodificar(resto.slice(0, i)));
    const f = resto.indexOf(']]>', i + 9);
    if (f < 0) { partes.push(resto.slice(i + 9)); break; }
    partes.push(resto.slice(i + 9, f));
    resto = resto.slice(f + 3);
  }
  return partes.join('').trim();
}

/** Sem HTML: as quebras viram espaços, as etiquetas saem, os espaços juntam-se. */
export function semHtml(texto: string): string {
  return decodificar(texto
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/div>/gi, ' ')
    .replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

function escapar(nome: string): string {
  return nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * As expressões de cada etiqueta, feitas uma vez (10/12): um feed lia-se com umas
 * dez `new RegExp` por episódio, e no Hermes compilar custa. Sem `g`, o `exec` não
 * guarda estado entre chamadas, e por isso podem ser partilhadas.
 */
const EXPRESSOES = new Map<string, RegExp>();
function expressao(chave: string, fazer: () => RegExp): RegExp {
  let r = EXPRESSOES.get(chave);
  if (!r) { r = fazer(); EXPRESSOES.set(chave, r); }
  return r;
}

/** O conteúdo do primeiro `<nome>` (com o prefixo, como `itunes:author`), ou `null`. */
function elemento(xml: string, nome: string): string | null {
  const m = expressao(`e:${nome}`, () => new RegExp(`<${escapar(nome)}(?:\\s[^>]*)?>([\\s\\S]*?)</${escapar(nome)}>`, 'i')).exec(xml);
  return m ? textoDe(m[1]) : null;
}

/** Os atributos do primeiro `<nome .../>`. */
function atributos(xml: string, nome: string): Record<string, string> | null {
  const m = expressao(`a:${nome}`, () => new RegExp(`<${escapar(nome)}(\\s[^>]*?)/?>`, 'i')).exec(xml);
  if (!m) return null;
  const fora: Record<string, string> = {};
  for (const a of m[1].matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) fora[a[1].toLowerCase()] = decodificar(a[3] ?? a[4] ?? '');
  return fora;
}

/** `itunes:duration`: "1:02:03", "45:10", "3600" ou "3600.5". */
export function duracaoDoFeed(texto: string | null | undefined): number | null {
  const t = String(texto ?? '').trim();
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) {
    const n = Math.round(Number(t));
    return n > 0 ? n : null;
  }
  const m = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const n = m[3] != null ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
  return n > 0 ? n : null;
}

const MESES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const FUSOS: Record<string, number> = { GMT: 0, UT: 0, UTC: 0, Z: 0, EST: -5, EDT: -4, CST: -6, CDT: -5, MST: -7, MDT: -6, PST: -8, PDT: -7 };

/** O `pubDate` (RFC 822: "Tue, 03 Dec 2026 10:00:00 +0000"), sem depender do `Date.parse` do motor. */
export function dataDoFeed(texto: string | null | undefined): number | null {
  const t = String(texto ?? '').trim();
  if (!t) return null;
  const m = /(\d{1,2})\s+([a-z]{3})[a-z]*\.?\s+(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*([+-]\d{2}:?\d{2}|[a-z]{1,4})?/i.exec(t);
  if (m) {
    const mes = MESES.indexOf(m[2].toLowerCase());
    if (mes >= 0) {
      let ano = Number(m[3]);
      if (ano < 100) ano += ano < 70 ? 2000 : 1900;
      let fusoMin = 0;
      const f = m[7];
      if (f && /^[+-]/.test(f)) {
        const d = f.replace(':', '');
        fusoMin = (d[0] === '-' ? -1 : 1) * (Number(d.slice(1, 3)) * 60 + Number(d.slice(3, 5)));
      } else if (f && FUSOS[f.toUpperCase()] != null) fusoMin = FUSOS[f.toUpperCase()] * 60;
      const ms = Date.UTC(ano, mes, Number(m[1]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0)) - fusoMin * 60_000;
      if (Number.isFinite(ms)) return ms;
    }
  }
  const p = Date.parse(t);
  return Number.isFinite(p) ? p : null;
}

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * O id de um episódio: 11 caracteres do alfabeto dos ids de vídeo, a partir do
 * feed e do `guid` (ou do mp3, sem `guid`). Sempre o mesmo para o mesmo episódio,
 * em qualquer aparelho: a posição de cada um viaja entre o iPhone e o PC por ele.
 */
export function idDoEpisodio(feed: string, chave: string): string {
  const texto = `${feed.trim()}\n${chave.trim()}`;
  // Dois hashes de 32 bits (FNV-1a e outro, de multiplicador ímpar diferente):
  // 8 bytes, que em base64url dão 11 letras (10 de 6 bits e uma de 4).
  let a = 0x811c9dc5;
  let b = 0x5bd1e995;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x2c9277b5) >>> 0;
  }
  const bytes = [a >>> 24, (a >>> 16) & 255, (a >>> 8) & 255, a & 255, b >>> 24, (b >>> 16) & 255, (b >>> 8) & 255, b & 255];
  let fora = '';
  let n = 0;
  let bits = 0;
  for (const byte of bytes) {
    n = ((n << 8) | byte) & 0x3fff;
    bits += 8;
    while (bits >= 6) {
      bits -= 6;
      fora += ALFABETO[(n >>> bits) & 63];
    }
  }
  if (bits > 0) fora += ALFABETO[(n << (6 - bits)) & 63];
  return fora;
}

/** Um áudio que o leitor toca: `audio/*`, ou sem tipo com a extensão de um. */
function eAudio(url: string, tipo: string | null): boolean {
  if (tipo) return /^audio\//i.test(tipo);
  return /\.(mp3|m4a|aac|mp4a)(\?|#|$)/i.test(url);
}

/**
 * Quantos `<item>` se leem de um feed: os do lado dos mais recentes, com folga
 * para os que não têm áudio. O resto nem se abre.
 */
const ITENS_A_LER = MAXIMO_DE_EPISODIOS + 50;
/** Na leitura que não prende o ecrã, quantos episódios entre duas pausas. */
const ITENS_POR_PASSO = 25;

/**
 * Onde começa e acaba cada `<item>`, com `indexOf` e sem expressões regulares
 * (10/12, o João: a página do Joe Rogan ficou presa e a app deixou de responder ao
 * toque, só rolava). O feed dele tem 5,5 MB e 2796 episódios, e lia-se inteiro, com
 * expressões, na thread do JavaScript. `<itemref>` e afins não são itens.
 */
export function limitesDosItens(texto: string): [number, number][] {
  const fora: [number, number][] = [];
  let i = 0;
  for (;;) {
    const ini = texto.indexOf('<item', i);
    if (ini < 0) break;
    const c = texto.charCodeAt(ini + 5);
    if (c !== 62 && c !== 32 && c !== 9 && c !== 10 && c !== 13) { i = ini + 5; continue; }
    const fim = texto.indexOf('</item>', ini);
    if (fim < 0) break;
    fora.push([ini, fim + 7]);
    i = fim + 7;
  }
  return fora;
}

/**
 * Os itens a ler: os primeiros, que num feed são os mais recentes; ou os últimos,
 * num feed do mais antigo para o mais recente (o primeiro é mais velho do que o último).
 */
function itensALer(texto: string, limites: [number, number][]): [number, number][] {
  if (limites.length <= ITENS_A_LER) return limites;
  const data = ([a, b]: [number, number]) => dataDoFeed(elemento(texto.slice(a, b), 'pubDate'));
  const primeira = data(limites[0]);
  const ultima = data(limites[limites.length - 1]);
  return primeira != null && ultima != null && ultima > primeira
    ? limites.slice(limites.length - ITENS_A_LER)
    : limites.slice(0, ITENS_A_LER);
}

/** O feed inteiro: o podcast e os episódios com áudio, do mais recente para o mais antigo. */
export function lerFeed(xml: string, podcast: Pick<Podcast, 'id' | 'feed'>): FeedLido {
  const passos = passosDoFeed(xml, podcast);
  for (;;) {
    const r = passos.next();
    if (r.done) return r.value;
  }
}

const umInstante = () => new Promise<void>((resolver) => setTimeout(resolver, 0));

/**
 * O mesmo que `lerFeed`, com uma pausa a cada `ITENS_POR_PASSO` episódios: entre
 * elas o ecrã responde ao toque, mesmo num telemóvel mais lento.
 */
export async function lerFeedSemPrender(
  xml: string,
  podcast: Pick<Podcast, 'id' | 'feed'>,
  ceder: () => Promise<void> = umInstante,
): Promise<FeedLido> {
  const passos = passosDoFeed(xml, podcast);
  for (;;) {
    const r = passos.next();
    if (r.done) return r.value;
    await ceder();
  }
}

function* passosDoFeed(xml: string, podcast: Pick<Podcast, 'id' | 'feed'>): Generator<void, FeedLido, void> {
  const texto = String(xml ?? '');
  const limites = limitesDosItens(texto);
  const canal = limites.length ? texto.slice(0, limites[0][0]) : texto;
  const capaDoCanal = atributos(canal, 'itunes:image')?.href || elemento(elemento(canal, 'image') ?? '', 'url') || null;
  const episodios: Episodio[] = [];
  const vistos = new Set<string>();
  const aLer = itensALer(texto, limites);
  for (let k = 0; k < aLer.length; k++) {
    if (k > 0 && k % ITENS_POR_PASSO === 0) yield;
    const item = texto.slice(aLer[k][0], aLer[k][1]);
    const enc = atributos(item, 'enclosure');
    const url = (enc?.url ?? '').trim();
    if (!/^https?:\/\//i.test(url)) continue;
    const tipo = enc?.type?.trim() || null;
    if (!eAudio(url, tipo)) continue;
    const guid = elemento(item, 'guid') || url;
    const id = idDoEpisodio(podcast.feed, guid);
    if (vistos.has(id)) continue;
    vistos.add(id);
    const titulo = semHtml(elemento(item, 'title') ?? elemento(item, 'itunes:title') ?? '');
    const descricao = semHtml(elemento(item, 'itunes:summary') ?? elemento(item, 'description') ?? elemento(item, 'content:encoded') ?? '');
    episodios.push({
      id,
      podcastId: podcast.id,
      titulo: titulo || 'Episode',
      descricao: descricao.length > MAXIMO_DA_DESCRICAO ? `${descricao.slice(0, MAXIMO_DA_DESCRICAO - 1).trimEnd()}…` : descricao,
      url,
      tipo,
      publicado: dataDoFeed(elemento(item, 'pubDate')),
      duracaoS: duracaoDoFeed(elemento(item, 'itunes:duration')),
      capa: atributos(item, 'itunes:image')?.href || null,
    });
  }
  episodios.sort((x, y) => (y.publicado ?? 0) - (x.publicado ?? 0));
  return {
    titulo: semHtml(elemento(canal, 'title') ?? ''),
    autor: semHtml(elemento(canal, 'itunes:author') ?? elemento(canal, 'author') ?? ''),
    capa: capaDoCanal && /^https?:\/\//i.test(capaDoCanal) ? capaDoCanal : null,
    descricao: semHtml(elemento(canal, 'description') ?? elemento(canal, 'itunes:summary') ?? '').slice(0, MAXIMO_DA_DESCRICAO),
    episodios: episodios.slice(0, MAXIMO_DE_EPISODIOS),
  };
}

// ------------------------------------------------------------ a faixa

/** O episódio como uma faixa do leitor: o podcast no lugar do artista. */
export function faixaDoEpisodio(e: Pick<Episodio, 'id' | 'titulo' | 'duracaoS' | 'capa'>, p: { titulo: string; capa: string | null }): Track {
  return {
    source: 'podcast',
    sourceId: e.id,
    title: e.titulo,
    artist: p.titulo,
    album: null,
    artworkUrl: e.capa ?? p.capa,
    durationSeconds: e.duracaoS,
  };
}

export function eEpisodio(t: Pick<Track, 'source'> | null | undefined): boolean {
  return t?.source === 'podcast';
}

// ------------------------------------------------------------ as frases

/** "58 min", "1 h 12 min" (a maquete). */
export function duracaoDoEpisodio(s: number | null | undefined): string | null {
  if (!s || s <= 0) return null;
  const min = Math.max(1, Math.round(s / 60));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return resto ? `${h} h ${resto} min` : `${h} h`;
}

/** "Today", "Yesterday", "5 Dec", ou "5 Dec 2025" noutro ano. */
export function dataDoEpisodio(ms: number | null | undefined, agora = Date.now()): string | null {
  if (!ms) return null;
  const d = new Date(ms);
  const hoje = new Date(agora);
  const dia = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
  const dias = Math.round((dia(hoje) - dia(d)) / 86_400_000);
  if (dias === 0) return 'Today';
  if (dias === 1) return 'Yesterday';
  const mes = MESES[d.getMonth()];
  const curto = `${d.getDate()} ${mes[0].toUpperCase()}${mes.slice(1)}`;
  return d.getFullYear() === hoje.getFullYear() ? curto : `${curto} ${d.getFullYear()}`;
}

/** A linha de cima de um episódio: "Today · 58 min". */
export function legendaDoEpisodio(e: Pick<Episodio, 'publicado' | 'duracaoS'>, agora = Date.now()): string {
  return [dataDoEpisodio(e.publicado, agora), duracaoDoEpisodio(e.duracaoS)].filter(Boolean).join(' · ');
}

/** Os últimos segundos contam como ouvido: os créditos e a música do fim. */
export const FIM_DO_EPISODIO_S = 30;

export type EstadoDoEpisodio =
  | { tipo: 'novo' }
  | { tipo: 'a-meio'; falta: string; fracao: number }
  | { tipo: 'ouvido' };

/** Onde ficou: por ouvir, a meio ("43 min left") ou ouvido ("Played"). */
export function estadoDoEpisodio(posicaoS: number | null | undefined, duracaoS: number | null | undefined, acabado = false): EstadoDoEpisodio {
  if (acabado) return { tipo: 'ouvido' };
  const p = posicaoS ?? 0;
  if (p < 5) return { tipo: 'novo' };
  if (!duracaoS || duracaoS <= 0) return { tipo: 'a-meio', falta: 'In progress', fracao: 0 };
  if (p >= duracaoS - FIM_DO_EPISODIO_S) return { tipo: 'ouvido' };
  const min = Math.max(1, Math.round((duracaoS - p) / 60));
  const falta = min < 60 ? `${min} min left` : `${Math.floor(min / 60)} h ${min % 60} min left`;
  return { tipo: 'a-meio', falta, fracao: Math.min(1, p / duracaoS) };
}

/** "1 new episode", "2 new episodes", ou nada. */
export function textoDosNovos(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? '1 new episode' : `${n} new episodes`;
}

/** Quantos episódios saíram depois da última visita à página do podcast. */
export function quantosNovos(episodios: readonly Pick<Episodio, 'publicado'>[], vistoEm: number | null | undefined): number {
  if (!vistoEm) return 0;
  let n = 0;
  for (const e of episodios) if ((e.publicado ?? 0) > vistoEm) n++;
  return n;
}

/** Os saltos do leitor de um episódio (9/12): −15 s e +30 s no lugar de anterior e seguinte. */
export const SALTO_ATRAS_S = 15;
export const SALTO_A_FRENTE_S = 30;

/** Para onde vai um salto: nunca antes do início, nem para lá dos últimos 2 s. */
export function posicaoDoSalto(posicaoMs: number, saltoS: number, duracaoMs: number | null | undefined): number {
  const alvo = Math.max(0, posicaoMs + saltoS * 1000);
  return duracaoMs && duracaoMs > 0 ? Math.min(alvo, Math.max(0, duracaoMs - 2000)) : alvo;
}

/** Menos do que isto à frente da posição, com o motor parado, é falta de dados. */
export const FOLGA_DO_ENGASGO_S = 1;

/**
 * O episódio parou por falta de dados, e não por uma pausa (10/12)?
 *
 * Um episódio arranca sem a espera do buffer (`semEsperarPeloBuffer`, em
 * `lib/trocaDeFonte.ts`): o mp3 de 2 ou 3 horas não toca enquanto o AVPlayer não
 * encher um buffer à medida do ficheiro. Sem a espera, se a rede não acompanhar a
 * meio, o AVPlayer pára (taxa 0) em vez de esperar, e isso parecia uma pausa do
 * ecrã bloqueado (`pausaDeFora`): a app pausava. Com o motor parado, querendo
 * tocar e sem dados à frente da posição, é falta de dados: volta-se a tocar, já
 * com a espera. `bufferS` é o fim do que está carregado (o `bufferedPosition` do
 * expo-video: 0 sem nada à volta da posição, −1 sem item).
 */
export function engasgoDoEpisodio(e: {
  queriaTocar: boolean;
  aTocar: boolean;
  posicaoS: number;
  bufferS: number;
  duracaoS: number | null | undefined;
}): boolean {
  if (!e.queriaTocar || e.aTocar) return false;
  if (!Number.isFinite(e.posicaoS) || !Number.isFinite(e.bufferS) || e.bufferS < 0) return false;
  // No fim não há nada a esperar: é o `playToEnd`.
  if (e.duracaoS && e.duracaoS > 0 && e.posicaoS >= e.duracaoS - 2) return false;
  return e.bufferS - e.posicaoS < FOLGA_DO_ENGASGO_S;
}

/** As velocidades do botão de um episódio, pela ordem em que se percorrem. */
export const VELOCIDADES_DO_EPISODIO = [1, 1.2, 1.5, 1.8, 2, 0.8] as const;

/** A seguinte da lista; uma velocidade fora dela volta ao 1×. */
export function velocidadeSeguinte(v: number): number {
  const i = VELOCIDADES_DO_EPISODIO.findIndex((x) => Math.abs(x - v) < 0.01);
  return i < 0 ? 1 : VELOCIDADES_DO_EPISODIO[(i + 1) % VELOCIDADES_DO_EPISODIO.length];
}

/** "1×", "1.2×", "0.8×". */
export function rotuloDaVelocidade(v: number): string {
  return `${Number(v.toFixed(2))}×`;
}
