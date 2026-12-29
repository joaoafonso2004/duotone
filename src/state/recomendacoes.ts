import { manterSeIgual } from '../lib/mesmaLista';
import { artistPreferenceKey,feedbackReady,filterSuggestions,useRecommendationFeedback } from './recommendationFeedback';
import { create } from 'zustand';
import { Platform } from 'react-native';
import { getLibrary } from '../api/library';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { descobertasDoDia, descobertasPorAncora, flowDoDia, registarGeneroDaFaixa, taparBuracosComOYouTube } from '../api/descoberta';
import { nuncaLancadas } from '../api/naoLancado';
import { ineditasDosTeus } from '../api/ineditasDosTeus';
import { favoritasDeAmigos } from '../api/social';
import {
  getForgottenFavorites, getHeavyRotation, getProfileRecentlyPlayed,
} from '../api/plays';
import type { Track } from '../types';
import { semRepetidas } from '../lib/prateleirasSemRepetidas';
import { intercalarPorArtista } from '../lib/intercalarPorArtista';
import { CANDIDATOS, MISTURAS, misturasDaBiblioteca, radiosDeArtista, type Mistura } from '../lib/misturas';
import { agruparPorEstilo, CANDIDATOS_A_ESTILO, misturasDeEstilo } from '../lib/estilos';
import { vizinhosPorArtista } from '../api/catalogo';
import { baralhada } from '../lib/jam';
import { chaveDeArtista } from '../lib/artistName';
import { artistasDeAgora, artistasParaAHome, perfilDoMomento } from '../api/gostoDoMomento';
import { parecidasComAsTuas } from '../api/parecidasComAsTuas';
import { ordemPeloPeso, osQueSeOuvem } from '../lib/gostoDoMomento';
import { aceitesDaHome } from './aceitesDaHome';
import { trackKey } from '../lib/shuffle';
import { useConnectivity } from './connectivity';
import { misturasPorDecada } from '../lib/decadas';
import { misturasPorGenero } from '../lib/generos';
import { anoDaFaixa, encherDoPartilhado, generoDaFaixa } from './catalogoDeFaixas';
import { espacadasPorArtista, misturarPorFamiliaridade } from '../lib/contextoDaDescoberta';
import { diaDe } from '../lib/misturaDoDia';
import { medirTrabalho } from '../lib/trabalhoLocal';
import {
  artistasAprendidos, baralharComSemente, ENCHER_ABAIXO_DE, juntarAoMonte, limparMostradas, marcarMostradas, porMostrar, POR_LOTE, proximoLote, type Mostradas,
} from '../lib/novoParaTi';
import { INICIO_DA_SESSAO, SEMENTE_DA_SESSAO } from '../lib/sessao';
import {
  albunsDeQueGostas, artistaParaMaisComo, outrosMaisComo, artistasParaTi, MINIMO_POR_SECCAO, modoDoAgora, paraComecar, pertoDeQuem, pesosDoGosto,
  type AlbumDeQueGostas, type ArtistaParaTi,
} from '../lib/homeViva';
import { ancorasRecentes, artistasRecentes, intercalar, RECENTES_DAS_ANCORAS } from '../lib/artistasRecentes';
import { escutasNoAparelho } from '../api/listeningStats';
import { gostoDoAparelho } from './gostoDoUtilizador';
import { displayArtist } from '../lib/artistName';
import type { PlayRow } from '../lib/listeningStats';

// Os pesos por género nas descobertas (7/12, D3): o género vem do catálogo, que a descoberta não importa.
registarGeneroDaFaixa(generoDaFaixa);

/**
 * As prateleiras de recomendações, fora do ecrã que as mostra.
 *
 * **Porque saíram de dentro da página.** Estavam num `useState` da `SearchPage`,
 * e essa página desmonta quando se muda de separador: bastava ir aos Artists e
 * voltar para o "Preparing recommendations…" começar do zero. E não é uma
 * espera pequena — a descoberta fala com um catálogo e com o YouTube, faixa a
 * faixa. Perder isso por carregar num separador é perder o trabalho todo.
 *
 * Agora carregam **uma vez, quando a app liga**, e ficam. Voltar à Pesquisa
 * mostra o que já lá está. Refazê-las é uma decisão explícita — o botão de
 * refrescar — e não um acidente da navegação.
 *
 * Falham em silêncio, uma a uma: se uma RPC não existir na base de dados, as
 * outras prateleiras aparecem na mesma.
 *
 * E aparecem **à medida que chegam**, não todas no fim: as três que saem da
 * base de dados são quase imediatas, a descoberta é que demora.
 */

export type EstadoDasRecomendacoes = 'vazio' | 'a-carregar' | 'pronto';

export type Recomendacoes = {
  descobrir: Track[];
  /** O que os teus artistas nunca lançaram. Ver api/naoLancado.ts. */
  nuncaLancado: Track[];
  ouvirDeNovo: Track[];
  /** O que os teus amigos mais ouvem. Ver `lib/favoritasDosAmigos.ts`. */
  amigos: Track[];
  flow: Track[];
  maisTocadas: Track[];
  esquecidas: Track[];
  /**
   * As músicas que nunca se ouviram dos artistas que se andam a ouvir (10/12,
   * `api/ineditasDosTeus.ts`). Só o For you do Discover as mostra: não é uma prateleira
   * da Home, e por isso fica fora da `ORDEM_DAS_PRATELEIRAS`.
   */
  dosTeus: Track[];
  /**
   * As secções novas da Home A (10/12, `lib/homeViva.ts`), sem pedidos novos: saem das
   * descobertas por âncora, do catálogo em cache, do histórico e da biblioteca.
   * "More like <artista>": as novas de um dos artistas do agora.
   */
  maisComo: { artista: string; faixas: Track[] } | null;
  /** Os "More like" dos outros artistas de onde vieram as descobertas (23/12, o separador New). */
  outrosComo: { artista: string; faixas: Track[] }[];
  /** "Start listening": o modo de escuta mais forte das duas últimas semanas, metade conhecidas e metade novas. */
  comecar: Track[];
  /** "Artists you might like": vizinhos dos teus que nunca ouviste. */
  artistasParaTi: ArtistaParaTi[];
  /** "Albums with songs you like": os álbuns com 3 ou mais músicas na biblioteca. */
  albuns: AlbumDeQueGostas<Track>[];
  /** De que artista teu está perto cada vizinho (a chave): o "Close to Future" do Picked for today. */
  pertoDe: Record<string, string>;
  /** O gosto de cada artista (a chave), de 0 a 1 (`pesosDoGosto`): pesa o Picked for today. */
  pesos: Record<string, number>;
  /**
   * Quais ja aterraram -- vazia por ter chegado vazia, e nao por ainda vir a
   * caminho. Sao coisas diferentes e o ecra precisa de as distinguir: uma
   * mostra esqueleto, a outra desaparece. Sem isto, uma prateleira lenta era
   * indistinguivel de uma prateleira sem nada.
   */
  prontas: NomeDaPrateleira[];
  /** As playlists que a app montou. Vazio até a biblioteca e os artistas
   *  chegarem -- e vazio para sempre se não houver música que chegue. */
  misturas: Mistura[];
  /** As misturas já foram calculadas (mesmo que tenham dado zero). */
  misturasProntas: boolean;
  estado: EstadoDasRecomendacoes;
  /** Quando ficaram prontas nesta sessão. */
  carregadoEm: number;
  /**
   * Carrega as prateleiras. Sem `forcar`, não faz nada se já estiverem
   * carregadas ou a carregar — é assim que chamar isto de dois sítios (o
   * arranque da app e a própria página) não duplica o trabalho.
   */
  carregar: (forcar?: boolean) => Promise<void>;
  limpar: () => void;
};

/**
 * Quantas faixas por prateleira.
 *
 * Eram catorze, e no telemóvel viam-se muito menos: a primeira secção corta
 * nas que cabem, e o dedupe entre prateleiras tira faixas às de baixo. Quem
 * está à procura de música ficava com meia dúzia por secção, que é o oposto
 * do que uma página de descoberta devia dar.
 *
 * O tecto real pode não estar aqui. As três que saem da base de dados dão o
 * que se lhes pedir, mas a descoberta depende do catálogo e do YouTube e pode
 * devolver menos do que isto -- e nesse caso subir o número não muda nada.
 */
const POR_PRATELEIRA = 30;

/**
 * A prateleira da descoberta pede MAIS do que as outras.
 *
 * As outras leem da base de dados e devolvem o que se lhes pedir; esta procura
 * cada faixa no YouTube e só aceita as que casam com confiança, por isso o que
 * chega ao ecrã é sempre menos do que o pedido -- o João viu dezasseis (20/9).
 * Pedir quarenta é a folga para a prateleira chegar às trinta.
 */
const DESCOBERTAS_POR_DIA = 40;

/**
 * A ordem em que as prateleiras se veem -- e, por consequencia, quem fica com
 * uma faixa que aparece em duas.
 *
 * TEM de bater certo com a ordem do ecra. Se alguem reordenar as seccoes da
 * pesquisa e esquecer esta linha, o dedupe passa a dar a faixa a uma
 * prateleira que aparece mais abaixo, e o utilizador ve um buraco no sitio
 * onde ela devia estar. Por isso o ecra importa esta constante em vez de ter
 * a ordem escrita outra vez.
 */
export const ORDEM_DAS_PRATELEIRAS = [
  // As dos amigos vao a seguir a descoberta e antes do que ja e teu: sao a
  // unica coisa nesta pagina que nao saiu do teu proprio historico, e por isso
  // ganham uma faixa repetida as de baixo -- que a teriam na mesma.
  'descobrir', 'nuncaLancado', 'amigos', 'ouvirDeNovo', 'flow', 'maisTocadas', 'esquecidas',
] as const;

export type NomeDaPrateleira = typeof ORDEM_DAS_PRATELEIRAS[number];

/** Impede que duas chamadas ao mesmo tempo façam o trabalho a dobrar. */
let emCurso: Promise<void> | null = null;
let geracao = 0;
/** O dia da última carga, e se alguma parte dela falhou (24/12, `precisaDeRefazer`). */
let diaDaCarga = -1;
let cargaIncompleta = false;
let ultimaTentativa = 0;
const ENTRE_TENTATIVAS_MS = 2 * 60_000;

/**
 * A Home carregava uma vez por arranque: uma prateleira que falhasse nesse instante não
 * voltava, e com a app sempre aberta (o PC) as de ontem ficavam dias a fio. Refaz-se ao
 * mudar de dia ou quando falhou alguma parte, e só quando alguém volta a pedir a página.
 */
function precisaDeRefazer(): boolean {
  if (Date.now() - ultimaTentativa < ENTRE_TENTATIVAS_MS || useConnectivity.getState().offline) return false;
  return cargaIncompleta || diaDaCarga !== diaDe();
}
let rawShelves:Partial<Record<'descobrir'|'nuncaLancado'|'amigos'|'ouvirDeNovo'|'flow'|'maisTocadas'|'esquecidas',Track[]>>={};
let rawMixes:Mistura[]=[];

/**
 * O New to you (os Rare finds até 9/12) sai de um MONTE do aparelho (9/12, o João:
 * "está a mesma musica lá desde que apareceu essa aba"; as contas em
 * `lib/novoParaTi.ts`). A prateleira mostra um lote: o mesmo enquanto a app está
 * aberta, e o seguinte a cada abertura (10/12, o João: "sempre que reinicio a app,
 * volta o mesmo ... ao new to you"; era um por dia), a cada dia e a cada refrescar,
 * sem esperar pela rede (8/12, "odeio quando abro a app e não está tudo já pronto"). A rede só volta a encher o monte
 * quando há poucas por mostrar, e não segura nem o lote nem o refrescar.
 * Vive na cópia da Home (`monteDosRaros`).
 */
type MonteDosRaros = {
  faixas: Track[];
  /** As músicas (artista e título da folha) que já entraram no monte: não se voltam a procurar. */
  musicas: string[];
  mostradas: Mostradas;
  /** O lote à vista, e de que dia e de que abertura da app é (`INICIO_DA_SESSAO`). */
  lote: string[];
  diaDoLote: number;
  sessaoDoLote: number;
  /** Quantas vezes se encheu: roda os artistas e a semente das faixas. */
  volta: number;
  /**
   * De que artista é cada faixa por sair (a chave), ou '' se veio de uma música parecida
   * (28/12). Sem isto (`null`), o monte é de antes, e volta a encher-se uma vez.
   */
  deQuem: Record<string, string> | null;
};
const MONTE_VAZIO: MonteDosRaros = { faixas: [], musicas: [], mostradas: {}, lote: [], diaDoLote: -1, sessaoDoLote: -1, volta: 0, deQuem: {} };
let monte: MonteDosRaros = MONTE_VAZIO;
let aEncher: Promise<boolean> | null = null;
/** As músicas lembradas para não se voltar a procurar: chega para muitos meses. */
const MUSICAS_LEMBRADAS = 400;

/** Uma faixa do monte ainda é novidade? (Entretanto pode ter sido guardada ou ocultada.) */
const aindaNova = (t: Track) => !libraryKeys.has(trackKey(t)) && filterSuggestions([t]).length > 0;

/**
 * O lote para mostrar: o desta abertura da app se já houver (e ainda tiver que
 * mostrar), senão o seguinte do monte, marcado como mostrado. `forcar` (o refrescar)
 * passa sempre ao seguinte, e um dia novo com a app aberta (o PC) também.
 */
function loteDoMonte(forcar: boolean): Track[] {
  const hoje = diaDe();
  const agora = Date.now();
  if (!forcar && monte.sessaoDoLote === INICIO_DA_SESSAO && monte.diaDoLote === hoje && monte.lote.length) {
    const porChave = new Map(monte.faixas.map((t) => [trackKey(t), t]));
    const deHoje = monte.lote.map((k) => porChave.get(k)).filter((t): t is Track => !!t && aindaNova(t));
    if (deHoje.length >= Math.min(POR_LOTE / 2, monte.lote.length)) return deHoje;
  }
  // Um de cada artista antes do segundo de qualquer um: um lote era quase todo do mesmo.
  const lote = proximoLote(intercalarPorArtista(monte.faixas, artistPreferenceKey), monte.mostradas, agora, trackKey, aindaNova);
  monte = {
    ...monte,
    lote: lote.map(trackKey),
    diaDoLote: hoje,
    sessaoDoLote: INICIO_DA_SESSAO,
    mostradas: marcarMostradas(limparMostradas(monte.mostradas, agora), lote, agora, trackKey),
  };
  return lote;
}

/**
 * Tira do monte as faixas dos artistas que já não se ouvem (28/12, o João: "eu já n ouço
 * muito o tipo de músicas q aparece na home"): o monte dura semanas, e mostrava o gosto
 * de quando se encheu. Sem histórico que chegue, fica como está.
 */
async function podarOMonte(): Promise<void> {
  const agora = await artistasDeAgora(20).catch(() => null);
  if (!agora) return;
  const ficam = new Set(['', ...osQueSeOuvem(agora).map((a) => chaveDeArtista(a.name)),
    ...artistasAprendidos(aceitesDaHome()).map((a) => a.chave)]);
  const faixas = monte.faixas.filter((t) => ficam.has(monte.deQuem?.[trackKey(t)] ?? chaveDeArtista(displayArtist(t))));
  if (faixas.length === monte.faixas.length) return;
  monte = { ...monte, faixas };
}

/**
 * Enche o monte pela rede, se faltar o que mostrar (ou se o lote à vista ficou curto).
 * Os artistas rodam a cada enchida, e o que já entrou não se volta a procurar.
 * Devolve `true` se trouxe alguma.
 */
function encherOMonte(lib: readonly Track[], atual: number): Promise<boolean> {
  if (aEncher) return aEncher;
  const agora = Date.now();
  if (monte.deQuem && porMostrar(monte.faixas, monte.mostradas, agora, trackKey, aindaNova) >= ENCHER_ABAIXO_DE) return Promise.resolve(false);
  const achadas: string[] = [];
  const deQuem: Record<string, string> = {};
  // Metade por sair dos artistas do momento, metade parecida com as músicas que se ouvem e
  // guardam agora (28/12): as folhas do "por sair" só existem para alguns artistas.
  const jaNoMonte = new Set([...monte.faixas.map(trackKey), ...Object.keys(monte.mostradas), ...(rawShelves.descobrir ?? []).map(trackKey)]);
  const metade = (POR_LOTE + 6) / 2;
  aEncher = Promise.all([
    parecidasComAsTuas(lib, metade, jaNoMonte).catch(() => [] as Track[]),
    nuncaLancadas(metade, lib,
      useRecommendationFeedback.getState().items.filter((p) => p.kind === 'track'),
      { volta: monte.volta, evitarMusicas: new Set(monte.musicas), aoAchar: (t, musica, artista) => { achadas.push(musica); deQuem[trackKey(t)] = artista; } })
      .catch(() => [] as Track[]),
  ])
    .then(([parecidas, porSair]) => {
      if (atual !== geracao) return false;
      for (const t of parecidas) deQuem[trackKey(t)] ??= '';
      const faixas = intercalar([parecidas, porSair]);
      const juntas = juntarAoMonte(monte.faixas, faixas, trackKey);
      const todos: Record<string, string> = { ...monte.deQuem, ...deQuem };
      monte = {
        ...monte,
        faixas: juntas,
        // Sem nada que chegasse da rede, um monte antigo continua por encher.
        deQuem: faixas.length || monte.deQuem
          ? Object.fromEntries(juntas.map(trackKey).filter((k) => todos[k] !== undefined).map((k) => [k, todos[k]!])) : null,
        musicas: [...monte.musicas, ...achadas].slice(-MUSICAS_LEMBRADAS),
        volta: monte.volta + 1,
      };
      return faixas.length > 0;
    })
    .catch(() => false)
    .finally(() => { aEncher = null; });
  return aEncher;
}

/** Mostra o lote no ecrã (pelas regras das outras prateleiras). */
function mostrarLote(lote: Track[]): void {
  rawShelves.nuncaLancado = lote;
  useRecomendacoes.setState(arrumarPrateleiras());
}

/**
 * O refrescar a meio de uma carga (9/12, "o refresh da home também não faz nada"):
 * a carga que corria era devolvida tal e qual, e nada mudava. O New to you passa já
 * ao lote seguinte, que está no aparelho.
 */
function rodarONovoParaTi(): void {
  if (!monte.faixas.length) return;
  const lote = loteDoMonte(true);
  if (lote.length) mostrarLote(lote);
}
/** A leitura da cópia da Home: o `carregar` espera por ela antes de decidir os Rare finds. */
let copiaLida: Promise<void> = Promise.resolve();

/**
 * Uma espera de rede com PRAZO: passado o tempo, segue com o `recurso`.
 *
 * As playlists da Pesquisa esperavam por quatro idas à rede seguidas
 * (descoberta, YouTube, vizinhos, metadados) sem prazo nenhum, e uma que
 * pendurasse deixava "Playlists", "Your styles" e "Radio" em esqueleto para
 * sempre no iPhone (João, 24/9). O pedido que chegar tarde é ignorado.
 */
function comPrazo<T>(p: Promise<T>, ms: number, recurso: T): Promise<T> {
  return new Promise((resolver) => {
    const t = setTimeout(() => resolver(recurso), ms);
    p.then((v) => { clearTimeout(t); resolver(v); }, () => { clearTimeout(t); resolver(recurso); });
  });
}
let libraryKeys=new Set<string>();

// Medida (26/12): refazem-se todas a cada prateleira que chega, e não se sabia quanto custa.
const arrumarPrateleiras = () => medirTrabalho('home.shelves', refazerPrateleiras);
function refazerPrateleiras(): Pick<Recomendacoes, NomeDaPrateleira | 'prontas'> {
  const filtradas = Object.fromEntries(
    ORDEM_DAS_PRATELEIRAS.map((nome) => [nome, filterSuggestions(rawShelves[nome] ?? [])])
  ) as Record<NomeDaPrateleira, Track[]>;
  const unicas = semRepetidas(filtradas, ORDEM_DAS_PRATELEIRAS, trackKey);
  const arrumadas = Object.fromEntries(ORDEM_DAS_PRATELEIRAS.map((nome) => {
    // As que são um conjunto, sem ordem que diga alguma coisa (as favoritas dos
    // amigos e as esquecidas), começam noutro sítio a cada abertura da app (10/12,
    // o João: "parecem sempre as mesmas músicas"). As outras têm uma ordem que é a
    // promessa delas (a mais recente, a mais tocada) e ficam.
    const daSessao = nome === 'amigos' || nome === 'esquecidas'
      ? baralharComSemente(unicas[nome], SEMENTE_DA_SESSAO + nome.length)
      : unicas[nome];
    let faixas=intercalarPorArtista(daSessao, artistPreferenceKey);
    // O Flow é a única prateleira que mistura explicitamente música guardada
    // e descoberta. As restantes já têm uma promessa própria (Rare Finds é
    // sempre novo; Heavy Rotation é sempre familiar) que a mistura não deve
    // desfigurar.
    if(nome==='flow'){
      const conhecidas=faixas.filter((t)=>libraryKeys.has(trackKey(t)));
      const novas=faixas.filter((t)=>!libraryKeys.has(trackKey(t)));
      faixas=misturarPorFamiliaridade(conhecidas,novas,faixas.length,'flow');
    }
    // A que não mudou fica a mesma lista: só se redesenha a prateleira que chegou (28/12).
    return [nome,manterSeIgual(useRecomendacoes.getState()[nome],espacadasPorArtista(faixas,artistPreferenceKey,7))];
  })) as Record<NomeDaPrateleira, Track[]>;
  return {...arrumadas,prontas:ORDEM_DAS_PRATELEIRAS.filter((nome)=>rawShelves[nome]!==undefined)};
}

function arrumarMisturas():Mistura[]{
  return rawMixes.map((mistura)=>{
    const filtradas=filterSuggestions(mistura.faixas);
    const conhecidas=filtradas.filter((t)=>libraryKeys.has(trackKey(t)));
    const novas=filtradas.filter((t)=>!libraryKeys.has(trackKey(t)));
    const tipo=mistura.id.startsWith('radio:')?'radio':'mix';
    const faixas=misturarPorFamiliaridade(conhecidas,novas,filtradas.length,tipo);
    return {...mistura,faixas:espacadasPorArtista(faixas,artistPreferenceKey,7)};
  });
}
/** Uma escuta do aparelho como faixa (o "Start listening" toca as conhecidas). */
function faixaDaEscuta(r: PlayRow): Track | null {
  if (r.source === 'podcast' || !r.sourceId || !r.title) return null;
  return { source: r.source as Track['source'], sourceId: r.sourceId, title: r.title, artist: r.artist, album: null, artworkUrl: r.artworkUrl, durationSeconds: r.durationSeconds };
}

/**
 * As secções novas da Home A que saem das descobertas por âncora (10/12): o gosto de
 * cada artista, o "More like <artista>", o "Start listening" e os álbuns. Zero pedidos:
 * as novas são as que a descoberta já trouxe para as misturas.
 */
async function montarSeccoesDaHome(
  lib: readonly Track[],
  artistas: readonly { name: string; plays: number }[],
  vizinhas: ReadonlyMap<string, Track[]>,
  rows: readonly PlayRow[],
  doAgora: readonly { chave: string; nome: string }[],
): Promise<void> {
  const gosto = await gostoDoAparelho().catch(() => null);
  const pesos = pesosDoGosto(gosto?.agora ?? null, gosto?.sempre ?? null,
    artistas.map((a) => ({ chave: chaveDeArtista(a.name), escutas: a.plays })));
  const novasDe = (chave: string) => filterSuggestions((vizinhas.get(chave) ?? []).filter((t) => !libraryKeys.has(trackKey(t))));
  const quem = artistaParaMaisComo(doAgora, novasDe);
  const maisComo = quem ? { artista: quem.nome, faixas: baralharComSemente(novasDe(quem.chave), SEMENTE_DA_SESSAO).slice(0, 10) } : null;

  const nomes = [...doAgora, ...artistas.map((a) => ({ chave: chaveDeArtista(a.name), nome: a.name }))].filter((a) => vizinhas.has(a.chave));
  const outrosComo = outrosMaisComo(nomes, (chave) => baralharComSemente(novasDe(chave), SEMENTE_DA_SESSAO), trackKey,
    { artista: quem?.chave ?? null, faixas: maisComo?.faixas ?? [] });

  let comecar: Track[] = [];
  const modo = gosto ? modoDoAgora(gosto.modos, gosto.agora) : -1;
  if (gosto && modo >= 0) {
    const chaves = new Set(gosto.modos[modo]!.chaves);
    const porFaixa = new Map<string, Track>();
    for (const r of rows) {
      const nome = r.artistaQueConta === undefined ? r.artist : r.artistaQueConta;
      if (!nome || !chaves.has(chaveDeArtista(nome))) continue;
      const k = `${r.source}:${r.sourceId}`;
      if (porFaixa.has(k)) continue;
      const t = faixaDaEscuta(r);
      if (t) porFaixa.set(k, t);
    }
    const peso = (k: string) => gosto.faixas.get(k) ?? 0;
    const conhecidas = baralharComSemente(
      [...porFaixa.entries()].sort((a, b) => peso(b[0]) - peso(a[0])).slice(0, 16).map(([, t]) => t),
      SEMENTE_DA_SESSAO,
    );
    const novas = baralharComSemente([...chaves].flatMap(novasDe), SEMENTE_DA_SESSAO + 1);
    const juntas = paraComecar(filterSuggestions(conhecidas), novas, trackKey);
    comecar = juntas.length >= MINIMO_POR_SECCAO ? juntas : [];
  }
  const albuns = albunsDeQueGostas(lib, (t) => t.album, (t) => displayArtist(t));
  useRecomendacoes.setState({
    maisComo: maisComo && maisComo.faixas.length >= MINIMO_POR_SECCAO ? maisComo : null,
    outrosComo, comecar, albuns, pesos: Object.fromEntries(pesos),
  });
}

/**
 * Quantas vezes se carregou no refrescar nesta sessão.
 *
 * As misturas escolhem os artistas a partir de um deslocamento que vem do DIA
 * -- para a página não se mexer sozinha entre visitas. O efeito colateral é
 * que refrescar dava sempre as mesmas. Somar as voltas ao deslocamento faz o
 * botão rodar para os artistas seguintes, sem perder a estabilidade dentro do
 * mesmo dia para quem não lhe toca.
 */
let voltasDeRefresco=0;

export const useRecomendacoes = create<Recomendacoes>((set, get) => ({
  descobrir: [],
  nuncaLancado: [],
  amigos: [],
  ouvirDeNovo: [],
  flow: [],
  maisTocadas: [],
  esquecidas: [],
  dosTeus: [],
  maisComo: null,
  outrosComo: [],
  comecar: [],
  artistasParaTi: [],
  albuns: [],
  pertoDe: {},
  pesos: {},
  prontas: [],
  misturas: [],
  misturasProntas: false,
  estado: 'vazio',
  carregadoEm: 0,
  limpar: () => {
    geracao++;
    rawShelves={};
    rawMixes=[];
    libraryKeys=new Set();
    emCurso = null;
    monte = MONTE_VAZIO;
    aEncher = null;
    diaDaCarga = -1;
    cargaIncompleta = false;
    ultimaTentativa = 0;
    // Trocar de conta recomeça também as voltas: são um estado da sessão de
    // quem estava a usar a app, e não da app.
    voltasDeRefresco = 0;
    set({ descobrir: [], nuncaLancado: [], amigos: [], ouvirDeNovo: [], flow: [], maisTocadas: [], esquecidas: [], dosTeus: [],
      maisComo: null, outrosComo: [], comecar: [], artistasParaTi: [], albuns: [], pertoDe: {}, pesos: {},
      prontas: [], misturas: [], misturasProntas: false, estado: 'vazio', carregadoEm: 0 });
  },

  carregar: async (forcar = false) => {
    if (emCurso) {
      if (forcar) { voltasDeRefresco++; rodarONovoParaTi(); }
      return emCurso;
    }
    if (!forcar && get().estado === 'pronto' && !precisaDeRefazer()) return;
    const atual = geracao;
    ultimaTentativa = Date.now();
    cargaIncompleta = false;
    diaDaCarga = diaDe();
    const falhou = () => { if (atual === geracao) cargaIncompleta = true; };

    /**
     * O que já está no ecrã, para o refrescar não repetir.
     *
     * Só a refrescar: numa primeira carga não há nada a excluir, e excluir o
     * que veio da sessão anterior daria uma página diferente a cada arranque
     * -- que é o oposto do que o resto desta store faz.
     */
    const jaVistas = forcar
      ? new Set(ORDEM_DAS_PRATELEIRAS.flatMap((nome) => (get()[nome] ?? []).map(trackKey)))
      : new Set<string>();
    if (forcar) voltasDeRefresco++;

    set({ estado: 'a-carregar' });

    /**
     * Publica uma prateleira assim que ela chega, em vez de esperar pelas
     * outras.
     *
     * **Porque isto mudou.** Estavam as quatro num `Promise.all` e o ecra so
     * mostrava alguma coisa quando a ULTIMA aterrasse. Tres delas sao
     * consultas diretas a base de dados e chegam quase de imediato; a quarta
     * -- a descoberta -- fala com o catalogo e com o YouTube, faixa a faixa,
     * e demora segundos. O resultado era ficar a olhar para um indicador com
     * tres prateleiras ja prontas em memoria, escondidas atras da lenta.
     *
     * Uma prateleira que falha nao leva as outras atras, como antes.
     */
    /**
     * Refaz as SEIS de cada vez que UMA aterra.
     *
     * Podia parecer desperdicio publicar so a que chegou. Nao e: a mesma faixa
     * pode estar em duas prateleiras, e quem fica com ela decide-se pela ordem
     * em que se veem -- nao pela ordem em que chegam, que muda com a rede.
     * Recalcular a partir dos originais e o que torna o resultado sempre o
     * mesmo. Sao seis listas de catorze; o custo nao se mede.
     */
    const republicar = () => set(arrumarPrateleiras());

    const publicar = <T,>(p: Promise<T[]>, campo: (v: T[]) => Partial<Recomendacoes>) =>
      p.then((v) => {
        if(atual!==geracao)return;
        Object.assign(rawShelves, campo(v));
        republicar();
      }).catch(falhou);

    const trabalho = Promise.resolve().then(()=>feedbackReady()).then(() => atual!==geracao?undefined:Promise.all([
      publicar(getProfileRecentlyPlayed(POR_PRATELEIRA), (recentes) => ({
        // `getProfileRecentlyPlayed` devolve ProfilePlayEntry, sem `album`.
        ouvirDeNovo: recentes.map((r: any) => ({ ...r, album: null } as Track)),
      })),
      publicar(getHeavyRotation(POR_PRATELEIRA), (maisTocadas) => ({ maisTocadas })),
      // Os amigos. Falha por si como as outras: sem amigos aceites, ou com a
      // leitura a correr mal, a prateleira nao aparece e as vizinhas nem dao
      // por isso.
      publicar(favoritasDeAmigos(POR_PRATELEIRA), (amigos) => ({ amigos })),
      publicar(getForgottenFavorites(POR_PRATELEIRA), (esquecidas) => ({ esquecidas })),
      // A descoberta e o flow precisam ambos da biblioteca: pede-se uma vez.
      // As misturas saem da biblioteca e de quem se ouve mais -- as duas
      // coisas que a descoberta já vai buscar. Falham por si, como as
      // prateleiras: sem elas a secção não aparece e as vizinhas nem dão por
      // isso.
      // Se as descobertas por âncora falharem, as misturas saem só com a
      // biblioteca em vez de não saírem.
      // Da cache partilhada, como a de baixo: eram duas leituras da
      // biblioteca inteira a cada carga desta página (30/9, egress).
      lerFaixas(getLibrary)
        .then(async (lib) => {
          libraryKeys=new Set(lib.map(trackKey));
          set(arrumarPrateleiras());
          // Pelo ponto unico: numa conta nova entram as sementes do
          // primeiro dia, senao estas tres prateleiras nasciam vazias.
          // Os do momento (28/12, `lib/gostoDoMomento.ts`), e não a soma dos meses todos. A
          // ordem do dia sai do peso de cada um: rodavam por igual, e o 12.º aparecia
          // tantas vezes como o 1.º.
          const artistas = await comPrazo(artistasParaAHome(CANDIDATOS), 15_000, []);
          const deslocamento = Math.floor(Date.now() / 86_400_000) + voltasDeRefresco;
          const doDia = ordemPeloPeso(artistas, deslocamento);
          // As playlists só da biblioteca, JÁ: a página não fica em esqueleto à
          // espera da rede. Quando as descobertas chegarem, são substituídas.
          if (atual === geracao && !useRecomendacoes.getState().misturasProntas) {
            rawMixes = misturasDaBiblioteca(doDia, lib, artistPreferenceKey,
              chaveDeArtista, baralhada, 0, new Map());
            set({ misturas: arrumarMisturas(), misturasProntas: true });
          }
          // As descobertas são para os artistas que a página vai MOSTRAR, pela
          // mesma rotação do dia que o `misturasDaBiblioteca` usa. Eram âncoras
          // sorteadas à parte, e metade das misturas ia ao YouTube (auditoria
          // de 16/9). As rádios escolhem entre estas, porque só aceitam quem
          // tem vizinhos.
          // A Home A (10/12): dois dos artistas do agora vão sempre à frente, para o
          // "More like" e o "Start listening" terem as novas deles; os outros quatro
          // continuam a rodar com o dia. São os mesmos seis pedidos.
          const rows = await escutasNoAparelho().catch(() => null) ?? [];
          const doAgora = ancorasRecentes(artistasRecentes(rows, Date.now(), RECENTES_DAS_ANCORAS), deslocamento, 2);
          const rodados = doDia.map((a) => a.name);
          const naFrente = new Set(doAgora.map((a) => a.chave));
          const pelaOrdemDoDia = [...doAgora.map((a) => a.nome), ...rodados.filter((n) => !naFrente.has(chaveDeArtista(n)))];
          const { vizinhas, ancoras } = await comPrazo(perfilDoMomento().then((perfil) => descobertasPorAncora(lib, pelaOrdemDoDia, MISTURAS, undefined, perfil)),
            30_000, { vizinhas: new Map<string, Track[]>(), ancoras: [] as string[] });
          // A rede, e só para quem precisa: o catálogo é a fonte, o YouTube é
          // o remendo das âncoras que ficaram curtas. Nunca corre para um nome
          // que não passou o crivo, nem para quem já tem vizinhos que cheguem.
          await comPrazo(taparBuracosComOYouTube(ancoras, vizinhas, chaveDeArtista), 20_000, undefined);
          if (atual === geracao) await montarSeccoesDaHome(lib, artistas, vizinhas, rows, doAgora).catch(() => {});
          return [lib, artistas, vizinhas, doDia] as const;
        })
        .then(async ([lib, artistas, vizinhas, doDia]) => {
          if (atual !== geracao) return;
          /**
           * Os ESTILOS, que é a segunda forma de misturar.
           *
           * Até aqui havia um só eixo -- o artista -- e era daí que vinha a
           * sensação de a página ser curta: seis misturas, todas do mesmo tipo.
           * Um estilo junta artistas teus que partilham vizinhos, e é outra
           * pergunta: não "mais deste", mas "mais disto".
           *
           * Os vizinhos vêm do MESMO sítio que a descoberta já usou, e por isso
           * com a cache quente isto não custa uma ida à rede. Falha por si: sem
           * vizinhanças não há grupos, e a secção simplesmente não aparece.
           */
          const vizinhosPorChave = await comPrazo(vizinhosPorArtista(
            artistas.slice(0, CANDIDATOS_A_ESTILO).map((a) => a.name),
          ), 15_000, new Map<string, string[]>());
          if (atual !== geracao) return;
          // "Artists you might like" (10/12): os mesmos vizinhos, sem pedido nenhum.
          const ouvidos = new Set<string>(lib.map((t) => chaveDeArtista(displayArtist(t))));
          for (const r of await escutasNoAparelho().catch(() => null) ?? []) {
            const nome = r.artistaQueConta === undefined ? r.artist : r.artistaQueConta;
            if (nome) ouvidos.add(chaveDeArtista(nome));
          }
          const pesos = useRecomendacoes.getState().pesos;
          const paraTi = artistasParaTi(
            artistas.slice(0, CANDIDATOS_A_ESTILO).map((a) => ({ chave: chaveDeArtista(a.name), nome: a.name, peso: pesos[chaveDeArtista(a.name)] ?? 0.25 })),
            (chave) => vizinhosPorChave.get(chave) ?? [],
            ouvidos,
            chaveDeArtista,
          );
          if (atual !== geracao) return;
          set({ artistasParaTi: paraTi, pertoDe: pertoDeQuem(paraTi) });
          const estilos = agruparPorEstilo(
            artistas.map((a) => ({ nome: a.name, escutas: a.plays })),
            (chave) => vizinhosPorChave.get(chave) ?? [],
            chaveDeArtista,
          );
          /**
           * As DÉCADAS, a terceira forma de misturar -- e a única que não
           * pergunta nada a catálogo de semelhanças nenhum.
           *
           * Uma "2010s mix" não é descoberta: é a MÚSICA DELE daquela era. Sai
           * toda da biblioteca que já está aqui, e a única coisa que falta é o
           * ano -- que vive na tabela partilhada de metadados. Enche-se agora,
           * de uma vez, senão num arranque frio o catálogo conhece meia dúzia
           * de faixas e não há década nenhuma com material.
           *
           * O peso é o das ESCUTAS POR ARTISTA, que é o que já está em mão: a
           * década à frente é aquela onde estão os artistas que ele mais ouve,
           * e não a mais recente. Quem não está no topo pesa zero e desempata
           * pela quantidade, que é a resposta honesta -- "a década de que tens
           * mais música".
           */
          await comPrazo(encherDoPartilhado(lib), 15_000, undefined);
          if (atual !== geracao) return;
          const escutasPorArtista = new Map(
            artistas.map((a) => [chaveDeArtista(a.name), a.plays]),
          );

          rawMixes=[
            // O deslocamento vem do DIA. Do acaso mudaria as playlists de
            // sítio a cada regresso à pesquisa, e uma prateleira que se mexe
            // sozinha é pior do que uma que não muda nunca.
            //
            // As de estilo vão à FRENTE: são a novidade da página, e uma
            // prateleira nova atrás de seis iguais não se descobre. Todas na
            // mesma lista para a navegação as encontrar pelo id, e o ecrã
            // separa-as pelo prefixo `estilo:`.
              ...misturasDeEstilo(estilos, lib, artistPreferenceKey, baralhada, vizinhas),
              // As radios usam o MESMO mapa de vizinhos: nao custam rede
              // nenhuma. O que as separa das misturas e a proporcao -- tres
              // faixas novas por cada tua, o inverso do que a mistura faz.
              ...radiosDeArtista(artistas, lib, artistPreferenceKey, chaveDeArtista, vizinhas, baralhada),
              // Os GÉNEROS e as DÉCADAS saem da mesma linha do catálogo, e a
              // pergunta que fazem é a mesma: arruma a minha biblioteca por
              // uma gaveta que não é o artista. Entram DEPOIS das radios de
              // propósito -- a grelha de atalhos do topo leva as sete
              // primeiras, e essas sete são os estilos e as radios.
              //
              // Um género é uma etiqueta larga ("Rap/Hip Hop", não "Trap") e
              // é por isso que ele e os estilos convivem: os estilos agrupam
              // artistas que partilham vizinhos, o género é uma gaveta. Ver o
              // `lib/generos.ts` e o `lib/decadas.ts`.
              ...misturasPorGenero(lib, generoDaFaixa, trackKey,
                (t) => escutasPorArtista.get(artistPreferenceKey(t)) ?? 0, baralhada),
              ...misturasPorDecada(lib, anoDaFaixa, trackKey,
                (t) => escutasPorArtista.get(artistPreferenceKey(t)) ?? 0, baralhada),
              ...misturasDaBiblioteca(doDia, lib, artistPreferenceKey,
                chaveDeArtista, baralhada, 0, vizinhas),
          ];
          set({
            misturas: arrumarMisturas(),
            misturasProntas: true,
          });
        })
        .catch(() => { falhou(); if (atual === geracao) set({ misturasProntas: true }); }),
      lerFaixas(getLibrary).then((lib) => Promise.all([
        // Uma lista NOVA todos os dias -- ver `descobertasDoDia`. Era
        // refeita a cada arranque, e uma lista que muda todos os dias nunca
        // chega a ser ouvida até ao fim. O `forcar` vem do botão de
        // refrescar: sem ele, refrescar não mexia justamente na prateleira
        // mais visível da página.
        publicar(descobertasDoDia(DESCOBERTAS_POR_DIA, lib, forcar, jaVistas).then((v) => {
          if (!forcar && atual === geracao) avisarDasDescobertas(v);
          return v;
        }), (descobrir) => ({ descobrir })),
        // As que nunca se ouviram dos artistas do agora (10/12): uma lista do dia,
        // guardada no aparelho; só o For you do Discover a lê.
        ineditasDosTeus(lib, forcar, jaVistas)
          .then((dosTeus) => { if (atual === geracao) set({ dosTeus }); })
          .catch(() => {}),
        // O "Daily flow" só se vê na biblioteca do Windows. No telemóvel saiu
        // da pesquisa, e ir buscá-lo na mesma era pagar uma ida à rede -- que
        // fala com o catálogo, não é barata -- por uma prateleira que ninguém
        // chega a ver.
        Platform.OS === 'web'
          ? publicar(flowDoDia(POR_PRATELEIRA, lib), (flow) => ({ flow }))
          : Promise.resolve(),
        // Falha por si, como as outras: sem trackers para estes artistas, ou
        // sem rede, a prateleira não aparece e as vizinhas nem dão por isso.
        // As ocultadas entram também aqui, e não só no `filterSuggestions`:
        // esse tira o upload exato, e aqui sai também outra versão da mesma
        // música -- é o que o "New to you" promete.
        // O lote sai do monte já (ver `monteDosRaros`); a rede só enche o monte, e
        // fora do `trabalho`: nem a página nem o refrescar esperam por ela. Se o
        // lote à vista era curto (o monte vazio do primeiro dia), refaz-se quando
        // ela chega; se não, as novas ficam para o lote seguinte.
        copiaLida.then(podarOMonte).then(() => {
          if (atual !== geracao) return;
          const lote = loteDoMonte(forcar);
          // Um monte vazio (o primeiro dia) deixa o esqueleto à espera da rede.
          if (lote.length) mostrarLote(lote);
          void encherOMonte(lib, atual).then((trouxe) => {
            if (atual !== geracao) return;
            const curto = (rawShelves.nuncaLancado?.length ?? 0) < POR_LOTE;
            if (trouxe && curto) mostrarLote(loteDoMonte(true));
            // Sem nada, a prateleira sai (em vez de um esqueleto que não espera por nada).
            else if (rawShelves.nuncaLancado === undefined) mostrarLote([]);
            // O monte cresceu: a cópia guarda-se no próximo aviso da store.
            else if (trouxe) useRecomendacoes.setState({});
          });
        }).catch(() => {}),
      ])).catch(falhou),
    ])).then(() => {
      if (atual !== geracao) return;
      if (useConnectivity.getState().offline) falhou();
      set({ estado: 'pronto', carregadoEm: Date.now() });
    }).catch(() => {
      // Nem isto devia acontecer (cada parte já falha sozinha), mas ficar
      // preso em "a-carregar" para sempre seria pior do que dizer que não há.
      if (atual === geracao) set({ estado: 'pronto', carregadoEm: Date.now() });
    }).finally(() => {
      if (atual === geracao) emCurso = null;
    });

    emCurso = trabalho;
    return trabalho;
  },
}));

/**
 * Quem quer saber das descobertas do dia que a rede trouxe ao abrir a app (10/12, o
 * Discover: `state/vistasDoDescobrir.ts` vê quantas ainda estão por ver). As da
 * cópia não contam: num dia novo seriam as de ontem.
 */
const aoChegarDescobertas = new Set<(faixas: Track[]) => void>();
export function aoChegaremAsDescobertas(f: (faixas: Track[]) => void): () => void {
  aoChegarDescobertas.add(f);
  return () => { aoChegarDescobertas.delete(f); };
}
function avisarDasDescobertas(faixas: Track[]): void {
  for (const f of aoChegarDescobertas) {
    try { f(faixas); } catch { /* quem ouve não parte a carga */ }
  }
}

/**
 * Descobertas novas só para o Discover (8/12, o João: puxar na primeira carta ou
 * carregar no Discover outra vez "deve fazer refresh e aparecer novas músicas").
 * Só a prateleira das descobertas, e não a página toda como o `carregar(true)`:
 * cada descoberta é uma pesquisa, e as outras prateleiras não mudam com isto.
 * Fica de fora o que já se mostrou (as de agora e as `vistas` do feed). Uma de
 * cada vez; `true` se trouxe alguma.
 */
let aRefrescarDescobertas: Promise<boolean> | null = null;
export function refrescarDescobertas(vistas: Iterable<string>): Promise<boolean> {
  if (aRefrescarDescobertas) return aRefrescarDescobertas;
  const atual = geracao;
  aRefrescarDescobertas = (async () => {
    // Uma carga a meio publicava por cima destas: espera-se por ela.
    if (emCurso) await emCurso.catch(() => {});
    const lib = await lerFaixas(getLibrary);
    const ja = new Set<string>([...vistas, ...useRecomendacoes.getState().descobrir.map(trackKey)]);
    const novas = await descobertasDoDia(DESCOBERTAS_POR_DIA, lib, true, ja);
    if (!novas.length || atual !== geracao) return false;
    rawShelves.descobrir = novas;
    useRecomendacoes.setState(arrumarPrateleiras());
    return true;
  })().catch(() => false).finally(() => { aRefrescarDescobertas = null; });
  return aRefrescarDescobertas;
}

/**
 * O "Find more music" do separador New (23/12): o New to you passa já ao lote seguinte (está no
 * aparelho) e as descobertas do dia trocam por outras, sem as `vistas`. Só no toque: custa o mesmo
 * que puxar para refrescar no Discover (uma descoberta nova, até ~40 pesquisas com cache).
 */
export function maisNovidades(vistas: Iterable<string>): Promise<boolean> {
  rodarONovoParaTi();
  return refrescarDescobertas(vistas);
}

/** Há alguma coisa para mostrar? */
export const temRecomendacoes = (r: Recomendacoes): boolean =>
  r.descobrir.length > 0 || r.nuncaLancado.length > 0 || r.amigos.length > 0 || r.ouvirDeNovo.length > 0
  || r.flow.length > 0 || r.maisTocadas.length > 0 || r.esquecidas.length > 0;

/** Aplica uma alteração sem refazer os pedidos nem alterar a fila manual. */
export function refreshSuggestionPreferences():void {
  useRecomendacoes.setState({...arrumarPrateleiras(),misturas:arrumarMisturas()});
}

/**
 * As prateleiras da Home NO APARELHO (10/11): abrir a app sem rede mostrava a
 * Home sem secções. A última Home pronta fica guardada por conta e entra ao
 * arrancar, sem mexer no estado -- o `carregar` corre na mesma e substitui-a
 * prateleira a prateleira, como sempre.
 *
 * Entra o que a rede AINDA NÃO TROUXE nesta sessão, esteja ela a carregar ou não
 * (8/12, o Rare finds em "Still loading…" com rede). Só entrava com o estado
 * 'vazio', e a Home pede as prateleiras ao montar, antes de esta leitura acabar:
 * com rede, a cópia ia fora quase sempre, e a prateleira mais lenta ficava à
 * vista a carregar. O que já chegou da rede ganha sempre à cópia.
 */
const COPIA_DA_HOME = (userId: string) => `duotone:home:${userId}`;

/**
 * O monte que vem da cópia. Uma cópia de antes do monte (os Rare finds de um dia)
 * semeia-o com essa lista, já como mostrada: são as que o João via todos os dias,
 * e vão para o fim da fila.
 */
/** As secções da Home A guardadas na cópia, só para as que ainda estão vazias; `null` sem nada a pôr. */
function seccoesDaCopia(c: Record<string, unknown>): Partial<Recomendacoes> | null {
  const h = c.homeViva as Partial<Recomendacoes> | undefined;
  if (!h || typeof h !== 'object') return null;
  const agora = useRecomendacoes.getState();
  const saida: Partial<Recomendacoes> = {};
  if (!agora.maisComo && h.maisComo && typeof h.maisComo.artista === 'string' && Array.isArray(h.maisComo.faixas)) saida.maisComo = h.maisComo;
  if (!agora.outrosComo.length && Array.isArray(h.outrosComo)) saida.outrosComo = h.outrosComo.filter((x) => x && typeof x.artista === 'string' && Array.isArray(x.faixas));
  if (!agora.comecar.length && Array.isArray(h.comecar)) saida.comecar = h.comecar;
  if (!agora.artistasParaTi.length && Array.isArray(h.artistasParaTi)) saida.artistasParaTi = h.artistasParaTi;
  if (!agora.albuns.length && Array.isArray(h.albuns)) saida.albuns = h.albuns;
  if (!Object.keys(agora.pertoDe).length && h.pertoDe && typeof h.pertoDe === 'object') saida.pertoDe = h.pertoDe;
  if (!Object.keys(agora.pesos).length && h.pesos && typeof h.pesos === 'object') saida.pesos = h.pesos;
  return Object.keys(saida).length ? saida : null;
}

function monteDaCopia(c: Record<string, unknown>): MonteDosRaros {
  const agora = Date.now();
  const m = c.monteDosRaros as Partial<MonteDosRaros> | undefined;
  const lista = (v: unknown) => (Array.isArray(v) ? v.filter((t) => t && typeof t === 'object' && typeof (t as Track).sourceId === 'string') as Track[] : []);
  if (m && typeof m === 'object' && Array.isArray(m.faixas)) {
    return {
      faixas: lista(m.faixas),
      musicas: Array.isArray(m.musicas) ? m.musicas.filter((x): x is string => typeof x === 'string').slice(-MUSICAS_LEMBRADAS) : [],
      mostradas: limparMostradas(m.mostradas, agora),
      lote: Array.isArray(m.lote) ? m.lote.filter((x): x is string => typeof x === 'string') : [],
      diaDoLote: typeof m.diaDoLote === 'number' ? m.diaDoLote : -1,
      sessaoDoLote: typeof m.sessaoDoLote === 'number' ? m.sessaoDoLote : -1,
      volta: typeof m.volta === 'number' && Number.isFinite(m.volta) ? m.volta : 0,
      deQuem: m.deQuem && typeof m.deQuem === 'object' ? m.deQuem : null,
    };
  }
  const antigos = lista(c.nuncaLancado);
  if (!antigos.length) return MONTE_VAZIO;
  return { ...MONTE_VAZIO, faixas: antigos, mostradas: marcarMostradas({}, antigos, agora, trackKey), volta: 1, deQuem: null };
}

export function iniciarCopiaDaHome(userId: string): () => void {
  let vivo = true;
  const atual = geracao;
  copiaLida = (async () => {
    try {
      const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
      const texto = await AsyncStorage.getItem(COPIA_DA_HOME(userId));
      if (!vivo || !texto || atual !== geracao) return;
      const c = JSON.parse(texto);
      if (!c || typeof c !== 'object') return;
      if (!monte.faixas.length) monte = monteDaCopia(c);
      // O New to you desta abertura (10/12): o lote tira-se já do monte, sem rede, e
      // entra no lugar do da cópia antes de a Home se pintar (trocá-lo depois era um
      // salto à vista). Guarda-se logo, para fechar a app depressa não o repetir.
      let entrou = false;
      if (rawShelves.nuncaLancado === undefined && monte.faixas.length) {
        rawShelves.nuncaLancado = loteDoMonte(false);
        entrou = true;
        guardarDepois(500);
      }
      for (const nome of ORDEM_DAS_PRATELEIRAS) {
        if (rawShelves[nome] === undefined && Array.isArray(c[nome])) { rawShelves[nome] = c[nome]; entrou = true; }
      }
      const misturasDaCopia = !useRecomendacoes.getState().misturasProntas
        && Array.isArray(c.misturas) && c.misturas.length > 0;
      if (misturasDaCopia) rawMixes = c.misturas;
      // As secções novas da Home A (10/12): da cópia, para a Home abrir já com elas.
      const daHome = seccoesDaCopia(c);
      if (!entrou && !misturasDaCopia && !daHome) return;
      useRecomendacoes.setState({
        ...arrumarPrateleiras(),
        ...(misturasDaCopia ? { misturas: arrumarMisturas(), misturasProntas: true } : {}),
        ...(daHome ?? {}),
      });
    } catch { /* uma cópia partida é como não haver cópia */ }
  })();
  let paraGuardar: ReturnType<typeof setTimeout> | undefined;
  function guardarDepois(ms: number) {
    clearTimeout(paraGuardar);
    paraGuardar = setTimeout(() => {
      if (!vivo) return;
      const copia: Record<string, unknown> = { misturas: rawMixes };
      for (const nome of ORDEM_DAS_PRATELEIRAS) if (rawShelves[nome]) copia[nome] = rawShelves[nome];
      const { maisComo, outrosComo, comecar, artistasParaTi: paraTi, albuns, pertoDe, pesos } = useRecomendacoes.getState();
      copia.homeViva = { maisComo, outrosComo, comecar, artistasParaTi: paraTi, albuns, pertoDe, pesos };
      if (monte.faixas.length) copia.monteDosRaros = monte;
      void import('@react-native-async-storage/async-storage')
        .then((m) => m.default.setItem(COPIA_DA_HOME(userId), JSON.stringify(copia)))
        .catch(() => { /* sem espaço: fica a da memória */ });
    }, ms);
  }
  const parar = useRecomendacoes.subscribe((s) => {
    if (s.estado !== 'pronto') return;
    guardarDepois(3000);
  });
  return () => { vivo = false; clearTimeout(paraGuardar); parar(); };
}
