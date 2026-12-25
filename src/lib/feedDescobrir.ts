import type { Lancamento } from './novosLancamentos';
import { baralharComSemente } from './novoParaTi';
import type { Track } from '../types';

/**
 * O Discover (8/12, a variante A de `docs/sem-artists-maquete.html`): o separador
 * que ficou no lugar dos Artists. Uma música de cada vez, no ecrã todo, a tocar a
 * partir do refrão (a pré-escuta de `state/refrao.ts`); desliza-se para a seguinte.
 *
 * Aqui só se montam as cartas, sem pedidos: tudo o que entra já está na memória da
 * app (as descobertas e os Rare finds da Home, os lançamentos da prateleira New
 * releases, a música dos amigos que a presença traz). A única ida à rede é a das
 * músicas de um lançamento, e só da carta que está à frente (no ecrã).
 */

export type AbaDoFeed = 'paraTi' | 'novo' | 'amigos';

export const ABAS_DO_FEED: readonly { id: AbaDoFeed; rotulo: string }[] = [
  { id: 'paraTi', rotulo: 'For you' },
  { id: 'novo', rotulo: 'New' },
  { id: 'amigos', rotulo: 'Friends' },
];

/** De onde vem a carta: decide o círculo da pílula do porquê (8/12, como na maquete). */
export type TipoDaCarta = FonteParaTi | 'novo' | 'amigo';

export type CartaDoFeed = {
  chave: string;
  /** Porque é que está ali, numa linha ("New from Yeat", "RATON is playing this"). */
  porque: string;
  tipo?: TipoDaCarta;
  /** Na aba Friends: a cara de quem a está a ouvir (`profiles.avatar_url`), no círculo da pílula. */
  avatar?: string | null;
  /** E o nome dele (as iniciais, sem cara). */
  quem?: string;
  titulo: string;
  artista: string;
  capa: string | null;
  /** A música; `null` num lançamento cujas músicas ainda não se leram. */
  faixa: Track | null;
  /** Num lançamento: o disco, para ler as músicas quando a carta chega à frente. */
  lancamento?: Lancamento;
};

/** Quantas cartas, no máximo, em cada aba: um feed, não a biblioteca inteira. */
export const MAX_CARTAS = 40;

type Nome = { titulo: (t: Track) => string; artista: (t: Track) => string };

function daFaixa(t: Track, porque: string, nome: Nome, tipo: TipoDaCarta): CartaDoFeed {
  return { chave: `${t.source}:${t.sourceId}`, porque, tipo, titulo: nome.titulo(t), artista: nome.artista(t), capa: t.artworkUrl, faixa: t };
}

/** De onde vem uma carta do For you. */
export type FonteParaTi = 'descobrir' | 'amigos' | 'raros' | 'dosTeus';

/**
 * A ordem das fontes em cada oito cartas (8/12, o João: "que eu não seja
 * recomendado apenas um tipo de música do género que eu ouço"). As descobertas já
 * trazem ~30 % de fora dos teus dois géneros de topo (`lib/pesosPorGenero.ts`); as
 * favoritas dos amigos são o gosto de outras pessoas, a maior fonte de variedade que
 * a app tem; os Rare finds são dos teus artistas, por isso entram menos. Uma fonte
 * vazia passa a vez à seguinte.
 *
 * As que nunca ouviste dos artistas que andas a ouvir entram duas vezes em cada oito
 * (10/12, o João: "também devia aparecer músicas que nunca ouvi dos artistas que eu
 * gosto"). São umas dez por dia (`api/ineditasDosTeus.ts`), e acabam a meio do feed.
 */
export const PADRAO_PARA_TI: readonly FonteParaTi[] = ['descobrir', 'dosTeus', 'amigos', 'descobrir', 'raros', 'dosTeus', 'descobrir', 'amigos'];

/** Por esta ordem, quando a fonte da vez não tem mais. */
const FONTES_PARA_TI: readonly FonteParaTi[] = ['descobrir', 'dosTeus', 'amigos', 'raros'];

const PORQUE: Record<FonteParaTi, string> = {
  descobrir: 'Close to artists you play',
  amigos: 'Loved by your friends',
  raros: 'Rare find · new to you',
  dosTeus: 'Not heard yet · from your artists',
};

/** O que ajuda a variar: o género (do catálogo, quando se sabe), o artista, e o que já é teu. */
export type Pistas = {
  generoDe: (t: Track) => string | null;
  artistaDe: (t: Track) => string;
  /** Já está nas Liked Songs: um feed de descoberta não a mostra. */
  guardada: (t: Track) => boolean;
};

/** Sem cartas do mesmo artista a menos disto. */
export const ESPACO_DO_ARTISTA = 6;
/** No máximo isto do mesmo género seguidas (quando o género se sabe). */
export const SEGUIDAS_DO_GENERO = 2;
/** Nenhum género passa desta fração do feed (os que sobram vão para o fim). */
export const TETO_DO_GENERO = 0.5;

/**
 * For you: as três fontes pelo padrão, sem repetir a mesma música nem as que já
 * são tuas, e depois a variedade (`variar`): o mesmo artista nunca a menos de seis
 * cartas, nunca três do mesmo género seguidas, e nenhum género com mais de metade.
 */
export function cartasParaTi(
  fontes: { descobrir: readonly Track[]; amigos: readonly Track[]; raros: readonly Track[]; dosTeus?: readonly Track[] },
  nome: Nome,
  pistas?: Pistas,
): CartaDoFeed[] {
  const vistas = new Set<string>();
  const filas: Record<FonteParaTi, Track[]> = {
    descobrir: [...fontes.descobrir], amigos: [...fontes.amigos], raros: [...fontes.raros], dosTeus: [...(fontes.dosTeus ?? [])],
  };
  const tirar = (f: FonteParaTi): Track | null => {
    const fila = filas[f];
    while (fila.length) {
      const t = fila.shift()!;
      const chave = `${t.source}:${t.sourceId}`;
      if (vistas.has(chave) || pistas?.guardada(t)) continue;
      vistas.add(chave);
      return t;
    }
    return null;
  };
  const saida: { carta: CartaDoFeed; faixa: Track }[] = [];
  const limite = MAX_CARTAS * 2;
  for (let i = 0; saida.length < limite; i++) {
    const vez = PADRAO_PARA_TI[i % PADRAO_PARA_TI.length];
    // A da vez, ou a primeira das outras que ainda tenha.
    const ordem = [vez, ...FONTES_PARA_TI.filter((f) => f !== vez)];
    let achou = false;
    for (const f of ordem) {
      const t = tirar(f);
      if (t) { saida.push({ carta: daFaixa(t, PORQUE[f], nome, f), faixa: t }); achou = true; break; }
    }
    if (!achou) break;
  }
  const cartas = saida.map((x) => x.carta);
  return (pistas ? variar(cartas, pistas) : cartas).slice(0, MAX_CARTAS);
}

/**
 * A variedade, numa passagem gulosa que mexe o menos possível na ordem: em cada
 * lugar fica a primeira carta (das oito seguintes) que não repete um artista das
 * últimas seis nem faz três do mesmo género seguidas. Sem nenhuma que sirva,
 * larga-se primeiro a regra do género e depois a do artista. No fim, o teto: o que
 * passar de metade num género vai para o fim, pela mesma ordem.
 */
export function variar(cartas: readonly CartaDoFeed[], pistas: Pick<Pistas, 'generoDe' | 'artistaDe'>): CartaDoFeed[] {
  const generoDe = (c: CartaDoFeed) => (c.faixa ? pistas.generoDe(c.faixa) : null);
  const artistaDe = (c: CartaDoFeed) => (c.faixa ? pistas.artistaDe(c.faixa) : c.artista);
  const resto = [...cartas];
  const saida: CartaDoFeed[] = [];
  const serve = (c: CartaDoFeed, comGenero: boolean) => {
    const a = artistaDe(c);
    if (a && saida.slice(-ESPACO_DO_ARTISTA).some((x) => artistaDe(x) === a)) return false;
    if (!comGenero) return true;
    const g = generoDe(c);
    if (!g) return true;
    const ultimas = saida.slice(-SEGUIDAS_DO_GENERO);
    return !(ultimas.length === SEGUIDAS_DO_GENERO && ultimas.every((x) => generoDe(x) === g));
  };
  while (resto.length) {
    const janela = resto.slice(0, 8);
    let i = janela.findIndex((c) => serve(c, true));
    if (i < 0) i = janela.findIndex((c) => serve(c, false));
    if (i < 0) i = 0;
    saida.push(resto.splice(i, 1)[0]);
  }
  // O teto de cada género, contado só nas cartas de género conhecido.
  const conhecidas = saida.filter((c) => generoDe(c)).length;
  const teto = Math.max(SEGUIDAS_DO_GENERO, Math.ceil(conhecidas * TETO_DO_GENERO));
  const contas = new Map<string, number>();
  const dentro: CartaDoFeed[] = [];
  const fim: CartaDoFeed[] = [];
  for (const c of saida) {
    const g = generoDe(c);
    if (!g) { dentro.push(c); continue; }
    const n = (contas.get(g) ?? 0) + 1;
    contas.set(g, n);
    (n > teto ? fim : dentro).push(c);
  }
  return [...dentro, ...fim];
}

/**
 * New: os lançamentos dos teus artistas, pela ordem da prateleira (os novos primeiro),
 * sem os singles que já são teus (`jaTens`, 13/12). As músicas de um álbum só se sabem
 * depois de o ler: ver `musicaDoLancamento`.
 */
export function cartasDoNovo(
  itens: readonly { lancamento: Lancamento; novo: boolean }[],
  jaTens: (l: Lancamento) => boolean = () => false,
): CartaDoFeed[] {
  return itens.filter((i) => !jaTens(i.lancamento)).slice(0, MAX_CARTAS).map(({ lancamento: l }) => ({
    chave: `l:${l.id}`,
    porque: `New from ${l.artista}`,
    tipo: 'novo' as const,
    titulo: l.titulo,
    artista: l.artista,
    capa: l.capa,
    faixa: null,
    lancamento: l,
  }));
}

export type MusicaDeAmigo = {
  friendId: string;
  nome: string;
  avatarUrl?: string | null;
  musica: { source: Track['source']; sourceId: string; title: string; artist: string | null; artworkUrl: string | null; durationSeconds: number | null };
};

/** Uma música que um amigo tocou há pouco (`get_social_profile_tracks` pelo último play). */
export type OuvidaDeAmigo = {
  friendId: string;
  nome: string;
  avatarUrl?: string | null;
  /** O último play dele desta música (ms). */
  quando: number;
  faixa: Track;
};

/**
 * Friends: primeiro o que os amigos estão a ouvir agora (a presença), e depois o
 * que tocaram há pouco (8/12, o João: "devia ter as músicas tocadas por eles").
 * As recentes alternam entre amigos (cada um pela ordem dos seus plays, e os
 * amigos pela ordem do último play), para quem ouve mais não encher a aba; só
 * entram as dos amigos de agora (`amigosDeAgora`) e não as que já são tuas.
 */
export function cartasDosAmigos(
  amigos: readonly MusicaDeAmigo[],
  nome: Nome,
  recentes: readonly OuvidaDeAmigo[] = [],
  opcoes?: { amigosDeAgora?: ReadonlySet<string>; guardada?: (t: Track) => boolean },
): CartaDoFeed[] {
  const vistas = new Set<string>();
  const saida: CartaDoFeed[] = [];
  for (const a of amigos) {
    const m = a.musica;
    const chave = `${m.source}:${m.sourceId}`;
    if (!m.sourceId || vistas.has(chave)) continue;
    vistas.add(chave);
    const t: Track = { source: m.source, sourceId: m.sourceId, title: m.title, artist: m.artist, album: null, artworkUrl: m.artworkUrl, durationSeconds: m.durationSeconds };
    saida.push({ ...daFaixa(t, `${a.nome} is playing this`, nome, 'amigo'), avatar: a.avatarUrl ?? null, quem: a.nome });
  }
  // As recentes, por amigo e pela ordem dos plays.
  const porAmigo = new Map<string, OuvidaDeAmigo[]>();
  for (const o of recentes) {
    if (!o.faixa.sourceId || (opcoes?.amigosDeAgora && !opcoes.amigosDeAgora.has(o.friendId))) continue;
    if (opcoes?.guardada?.(o.faixa)) continue;
    const lista = porAmigo.get(o.friendId) ?? [];
    lista.push(o);
    porAmigo.set(o.friendId, lista);
  }
  const filas = [...porAmigo.values()]
    .map((l) => [...l].sort((a, b) => b.quando - a.quando))
    .sort((a, b) => b[0].quando - a[0].quando);
  while (saida.length < MAX_CARTAS && filas.some((f) => f.length)) {
    for (const fila of filas) {
      const o = fila.shift();
      if (!o) continue;
      const chave = `${o.faixa.source}:${o.faixa.sourceId}`;
      if (vistas.has(chave)) continue;
      vistas.add(chave);
      saida.push({ ...daFaixa(o.faixa, `${o.nome} played this`, nome, 'amigo'), avatar: o.avatarUrl ?? null, quem: o.nome });
      if (saida.length >= MAX_CARTAS) break;
    }
  }
  return saida.slice(0, MAX_CARTAS);
}

/**
 * A música de um lançamento para a carta: a primeira do artista dele (num álbum com
 * convidados, a faixa de abertura pode ser de outro), senão a primeira.
 */
export function faixaDaCarta(faixas: readonly Track[], chaveDoArtista: string, chaveDe: (t: Track) => string): Track | null {
  return faixas.find((t) => chaveDe(t) === chaveDoArtista) ?? faixas[0] ?? null;
}

/**
 * A música da carta depois de ler o disco (13/12): a primeira que ainda não é tua. Com
 * todas guardadas (`tua`), a carta não é novidade nenhuma e sai do feed; a `faixa` vem na
 * mesma, para a que já estava à frente não ficar sem música enquanto passa à seguinte.
 */
export function musicaDoLancamento(
  faixas: readonly Track[], chaveDoArtista: string, chaveDe: (t: Track) => string, guardada: (t: Track) => boolean,
): { faixa: Track | null; tua: boolean } {
  const porOuvir = faixas.filter((t) => !guardada(t));
  const tua = faixas.length > 0 && porOuvir.length === 0;
  return { faixa: faixaDaCarta(tua ? faixas : porOuvir, chaveDoArtista, chaveDe), tua };
}

/**
 * Chegou ao fim dos 15 s: passa à seguinte. Só quando a pré-escuta desta carta
 * acabou por si (o prazo passou): parar com o "Play the whole song", com outra
 * música ou a sair do separador não salta nada.
 */
export function acabouPorSi(ate: number | null, agora: number): boolean {
  return ate != null && agora >= ate - 400;
}

/** A partir de que fração do caminho (ou de que velocidade, em pt/s) o dedo troca de cartão. */
export const LIMIAR_DO_GESTO = 0.18;
export const VELOCIDADE_DO_GESTO = 700;

/**
 * O cartão que fica à frente quando o dedo larga (8/12, a variante C de
 * `docs/discover-novo-maquete.html`): para cima, o seguinte; para baixo, o
 * anterior. Basta um empurrão rápido, mas sempre no sentido em que o dedo andou;
 * nas pontas da pilha fica onde está. `caminho` é o que o cartão anda para sair.
 */
export function cartaoDepoisDoGesto(i: number, n: number, dy: number, vy: number, caminho: number): number {
  const longe = Math.abs(dy) > caminho * LIMIAR_DO_GESTO;
  if (dy < 0 && (longe || vy < -VELOCIDADE_DO_GESTO) && i < n - 1) return i + 1;
  if (dy > 0 && (longe || vy > VELOCIDADE_DO_GESTO) && i > 0) return i - 1;
  return i;
}

/**
 * Puxar o primeiro cartão para baixo (8/12, o João): para lá disto (em pt, ou com
 * esta velocidade e metade do caminho), larga-se e o feed refresca.
 */
export const PUXAR_PARA_REFRESCAR = 90;
export function puxouParaRefrescar(i: number, dy: number, vy: number): boolean {
  return i === 0 && (dy > PUXAR_PARA_REFRESCAR || (dy > PUXAR_PARA_REFRESCAR / 2 && vy > VELOCIDADE_DO_GESTO));
}

/**
 * O nome do cartão em duas partes (8/12, a A1 de `docs/discover-moldura-maquete.html`):
 * o "(feat. …)" do fim fica à parte, para se mostrar mais apagado. O nome vai até
 * duas linhas e nunca é cortado a meio (era "Forever Ever (ft. Young Thug &…").
 */
export function partesDoTitulo(titulo: string): { nome: string; convidado: string | null } {
  const m = /^(.+?)\s*([([](?:feat\.?|ft\.?|featuring|with)\s[^)\]]*[)\]])\s*$/i.exec(titulo);
  return m ? { nome: m[1], convidado: m[2] } : { nome: titulo, convidado: null };
}

/**
 * O nome que o cartão mostra (8/12, o João: "os nomes das músicas estão a mudar
 * quando faço scroll"). Um lançamento entrava com o nome do disco e trocava para o
 * da música quando o disco acabava de ser lido. Um single mostra sempre o nome do
 * lançamento (é o da música); um álbum ou um EP espera pela música, com o lugar
 * guardado (`null`), e só fica com o nome do disco se ele não trouxer música.
 */
export function tituloDoCartao(
  carta: Pick<CartaDoFeed, 'titulo' | 'lancamento'>,
  faixa: Track | null,
  lido: boolean,
  tituloDe: (t: Track) => string,
): string | null {
  const l = carta.lancamento;
  if (!l || /^single$/i.test(l.tipo)) return carta.titulo;
  if (faixa) return tituloDe(faixa);
  return lido ? carta.titulo : null;
}

/**
 * Depois de um refresh, as cartas que ainda não se viram vêm primeiro, pela ordem
 * em que estavam; as já vistas passam para o fim (8/12), da vista há mais tempo para
 * a mais recente (a ordem do `Set`, que `marcarVista` mantém: 10/12). As vistas
 * lembram-se entre aberturas da app (`state/vistasDoDescobrir.ts`).
 */
export function naoVistasPrimeiro<C>(
  cartas: readonly C[],
  vistas: ReadonlySet<string>,
  chave: (c: C) => string = (c) => (c as { chave: string }).chave,
): C[] {
  const porVer: C[] = [];
  const ja: C[] = [];
  for (const c of cartas) (vistas.has(chave(c)) ? ja : porVer).push(c);
  if (ja.length > 1) {
    const ordem = new Map<string, number>();
    let i = 0;
    for (const v of vistas) ordem.set(v, i++);
    ja.sort((a, b) => (ordem.get(chave(a)) ?? 0) - (ordem.get(chave(b)) ?? 0));
  }
  return [...porVer, ...ja];
}

/**
 * Onde se estava numa aba (25/12, o João: "se eu for à aba New e voltar à do for you, volta para o
 * topo"). Guarda-se a carta e não o número: uma do New que sai da pilha mudava a conta. Sem
 * ela (um refresh, ou a primeira vez na aba), a primeira.
 */
export function lugarNaAba(cartas: readonly { chave: string }[] | undefined, chave: string | undefined): number {
  return chave && cartas ? Math.max(0, cartas.findIndex((c) => c.chave === chave)) : 0;
}

/**
 * Um refresh sem nada por ver: só então se avisa (25/12). `vistasAntes` são as vistas à
 * hora do refresh. Com o conjunto vivo o aviso saía sempre: a carta nova que chega à
 * frente marca-se como vista antes de se perguntar.
 */
export function nadaDeNovo(cartas: readonly { chave: string }[], vistasAntes: ReadonlySet<string>): boolean {
  return !cartas.length || vistasAntes.has(cartas[0].chave);
}

/**
 * O For you do PC não acaba (10/12, o João sobre o "7 of 40": "não é suposto ter
 * limite, muito menos o user saber"). A esta distância do fim, junta-se outro lote.
 */
export const CARTAS_ANTES_DO_FIM = 3;
/** Com menos do que isto por ver no lote seguinte, vai-se buscar descobertas novas (o pedido do refresh). */
export const POUCAS_POR_VER_NO_FIM = 10;

/**
 * As cartas de um lote novo que entram no fim do feed: nenhuma que esteja entre as
 * últimas do feed (as que se viram há pouco), e nenhuma repetida no próprio lote. O lote
 * traz as que ainda não se viram primeiro (`fonteDaSessao`); quando já se viu tudo, as
 * vistas há mais tempo voltam, e o feed continua. A janela encolhe com o lote, para uma
 * conta com poucas descobertas não ficar sem nada.
 */
export function continuarOFeed(atuais: readonly CartaDoFeed[], lote: readonly CartaDoFeed[]): CartaDoFeed[] {
  const janela = Math.min(MAX_CARTAS, Math.floor(lote.length * 0.6));
  const recentes = new Set(atuais.slice(Math.max(0, atuais.length - janela)).map((c) => c.chave));
  const fora: CartaDoFeed[] = [];
  for (const c of lote) {
    if (recentes.has(c.chave)) continue;
    recentes.add(c.chave);
    fora.push(c);
  }
  return fora;
}

/** A chave de uma carta que é uma faixa (a de `daFaixa`). */
export const chaveDaCartaDaFaixa = (t: Pick<Track, 'source' | 'sourceId'>): string => `${t.source}:${t.sourceId}`;

/**
 * Uma fonte do For you para esta abertura da app (10/12, o João: "sempre que reinicio
 * a app, volta o mesmo feed ao Discover"): baralhada pela semente da abertura, com as
 * que ainda não se viram à frente e as vistas no fim. Sem isto, as mesmas listas do
 * dia davam as mesmas cartas pela mesma ordem a cada arranque, e só as primeiras
 * quarenta (`MAX_CARTAS`) chegavam ao feed.
 */
export function fonteDaSessao<T extends Pick<Track, 'source' | 'sourceId'>>(faixas: readonly T[], vistas: ReadonlySet<string>, semente: number): T[] {
  return naoVistasPrimeiro(baralharComSemente(faixas, semente), vistas, chaveDaCartaDaFaixa);
}

/** Quanto tempo uma carta vista conta como vista (depois volta como nova). */
export const VISTAS_LEMBRADAS_MS = 30 * 24 * 60 * 60 * 1000;
/** Quantas vistas se guardam no aparelho, no máximo (as mais recentes). */
export const MAXIMO_DE_VISTAS = 800;
/**
 * Ao abrir a app, com menos do que isto por ver nas descobertas do dia, o Discover
 * vai buscar outras por trás (cada uma é uma pesquisa, e só quando já se viram).
 */
export const POUCAS_POR_VER_AO_ABRIR = 12;

/** As vistas guardadas (`{ chave: quando }`), sem as velhas, da mais antiga para a mais recente. */
export function lerVistasGuardadas(valor: unknown, agora: number): [string, number][] {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return [];
  const fora: [string, number][] = [];
  for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v <= agora + 60_000 && agora - v < VISTAS_LEMBRADAS_MS) fora.push([k, v]);
  }
  fora.sort((a, b) => a[1] - b[1]);
  return fora.slice(-MAXIMO_DE_VISTAS);
}

/**
 * Onde vai a pré-escuta, em ms da música: começou no refrão (`inicioS`) quando
 * se ouviu (`comecouEm`, o `ate` menos os 15 s). Para o verso da letra da carta.
 */
export function posicaoDoRefraoMs(inicioS: number, comecouEm: number, agora: number): number {
  return Math.round(inicioS * 1000 + Math.max(0, agora - comecouEm));
}

/** A contagem ao lado da barra do refrão ("0:15" até soar, e depois a descer). */
export function textoDaContagem(ate: number | null, agora: number, totalS: number): string {
  const s = ate == null ? totalS : Math.max(0, Math.min(totalS, Math.ceil((ate - agora) / 1000)));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
