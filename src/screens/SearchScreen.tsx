import { abrirAlbum } from '../navigation/abrirAlbum';
import { levantar } from '../components/levantarAoSegurar';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { ENTRADA } from '../lib/movimento';
import { pedirFluidez } from '../state/fluidez';
import { useRecommendationFeedback } from '../state/recommendationFeedback';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AbasDeTexto } from '../components/AbasDeTexto';
import { ArtistaNaPesquisa } from '../components/ArtistaNaPesquisa';
import { MelhorResultado } from '../components/MelhorResultado';
import { BolaDeVidro, SOMBRA_NO_VIDRO } from '../components/BotoesDeVidro';
import { FILTROS_DE_VERSAO, filtrosComResultados, versaoPassa, type FiltroDeVersao } from '../lib/filtroDeVersao';
import {
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  KeyboardAvoidingView,
  Platform,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMusicSearch } from '../hooks/useMusicSearch';
import { useDestaqueDaPesquisa } from '../hooks/useDestaqueDaPesquisa';
import { usePesquisaPorTipo, type SeparadorDaPesquisa } from '../hooks/usePesquisaPorTipo';
import { tocarMixDoArtista } from '../state/mixDoArtista';
import { legendaDoAlbumEncontrado, separadorPedidoPelaPergunta, type ArtistaEncontrado } from '../lib/pesquisaPorTipo';

/** Um álbum ou uma playlist na pesquisa por tipo: os dois abrem a mesma folha. */
type ItemEmCapa = { id: string; titulo: string; legenda: string; capa: string | null };
import { lembrarCanalDoArtista } from '../api/albunsDoArtista';
import { YtPlaylistRecommendationSheet } from '../components/YtPlaylistRecommendationSheet';
import { maisNovidades, ORDEM_DAS_PRATELEIRAS, temRecomendacoes, useRecomendacoes, type NomeDaPrateleira } from '../state/recomendacoes';
import { useRecentes } from '../state/recentes';
import { entrarPeloQuadrado } from '../state/vooDoQuadrado';
import { capasDaFila, chaveDoRecente, comCapasDaPlaylist, recentesParaMostrar, type Recente } from '../lib/recentes';
import { usePlaylists } from '../state/playlists';
import { BotaoDeSeda, CorteDeSeda } from '../components/Seda';
import { semGritar } from '../lib/semGritar';
import type { PaletaDaSala } from '../lib/salaDoPalco';
import { ArrastoDaGaveta, BotaoDaGaveta } from '../components/BordaDaGaveta';
import { Animated, useWindowDimensions } from 'react-native';
import { useNavigation, useRoute, useScrollToTop } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useDestinos } from '../navigation/destinos';
import { destinoDoRecente } from '../lib/destinos';
import { chaveDeArtista, displayArtist, tituloDaFaixa } from '../lib/artistName';
import { CapaDaMistura, CapaDoRadio, CirculoDoArtista, TituloMaisComo } from '../components/CapasDaHome';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { useSaved } from '../state/saved';
import { EmptyState } from '../components/EmptyState';
import { SkeletonDeFaixas, SkeletonDePrateleira } from '../components/Skeleton';
import { FeitoParaHoje, LADO_DE_HOJE } from '../components/FeitoParaHoje';
import { FichasDaHome, type FichaDaHome } from '../components/FichasDaHome';
import { AmigosNaHome } from '../components/AmigosNaHome';
import { BotaoDoRefrao } from '../components/BotaoDoRefrao';
import { NovosLancamentos } from '../components/NovosLancamentos';
import { legendaDoLancamento } from '../lib/novosLancamentos';
import { EscolherArtistas } from '../components/EscolherArtistas';
import { PillButton } from '../components/PillButton';
import { MenuFlutuante, type Ancora } from '../components/MenuFlutuante';
import { ShareFriendSheet } from '../components/ShareFriendSheet';
import { FolhaDoReconhecimento } from '../components/FolhaDoReconhecimento';
import { podeReconhecer } from '../state/reconhecerMusica';
import { addTracksToPlaylist, createPlaylist } from '../api/playlists';
import type { Playlist } from '../types';
import type { Mistura } from '../lib/misturas';
import { Input } from '../components/Input';
import { MarcaDaSeda, SEDA_NA_PESQUISA, SedaDaHome } from '../components/SedaDaApp';
import { CampoDeVidro } from '../components/CampoDeVidro';
import { useVidro } from '../components/Vidro';
import { Screen, useCabecalhoQueEncolhe } from '../components/Screen';
import { BotaoDasMensagens } from '../components/BotaoDasMensagens';
import { TrackActionsSheet } from '../components/TrackActionsSheet';
import { PodcastEmDestaque, ResultadosDePodcasts } from '../components/ResultadosDePodcasts';
import { usePodcastEmDestaque } from '../hooks/usePodcast';
import { PelaLetra } from '../components/PelaLetra';
import { TrackRow } from '../components/TrackRow';
import { addSearchHistoryEntry, clearSearchHistory, getSearchHistory, removeSearchHistoryEntry } from '../api/searchHistory';
import { AntesDeEscrever } from '../components/AntesDeEscrever';
import { abertoDaMusica, type AbertoDaPesquisa } from '../lib/abertosDaPesquisa';
import { carregarAbertosDaPesquisa, lembrarAberto } from '../state/abertosDaPesquisa';
import { hapticImpact, hapticNotification, hapticSelection } from '../lib/haptics';
import { usePlayer } from '../state/player';
import { colors, ESCALA_MAXIMA, HOME, MINI_PLAYER_HEIGHT, radii, spacing, type } from '../theme';
import type { Track } from '../types';
import type { OrigemDaFila } from '../lib/origemDaFila';
import {
  contextoDaPrateleira, contextoParaAnalytics, notaDaPrateleira, type DiscoveryContext, type RecommendationShelf,
} from '../lib/contextoDaDescoberta';
import { escolherParaHoje, MINIMO_POR_SECCAO, semRepetirNoNovo, type Candidata } from '../lib/homeViva';
import { porqueDoAmigo } from '../lib/seccoesDaHome';
import { chaveDaCartaDaFaixa, naoVistasPrimeiro } from '../lib/feedDescobrir';
import { vistasDoDescobrir } from '../state/vistasDoDescobrir';
import { SEMENTE_DA_SESSAO } from '../lib/sessao';
import { trackKey } from '../lib/shuffle';
import { registar } from '../lib/eventos';
import { useAlturaDosSeparadores } from '../state/doca';
import { avisarErro, avisarInfo, avisarRemocao } from '../lib/avisoDeRemocao';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { estadoDaPesquisa, FRASES_DA_PESQUISA } from '../lib/estadoDaPesquisa';
import { usePuxarParaAtualizar } from '../components/PuxarParaAtualizar';
import { useSocial } from '../state/social';
import { useShallow } from 'zustand/react/shallow';
import { eOrdemDeOrigem, secoesVisiveis, type SecaoDaHome } from '../lib/aparencia';
import { contar, marcarVista, ordenarParaEstaAbertura, useContadorDasSeccoes } from '../state/contadorDasSeccoes';
import { useAparencia } from '../state/aparencia';
import { useSemSalto } from '../components/Revelar';
import { medirRolagem } from '../state/medicaoDaRolagem';

const medirACasa = () => medirRolagem('Home');

/** Quantas linhas por página na primeira secção. */
const LINHAS_NA_LISTA = 3;


/** Os círculos do "Artists you might like" (a maquete: círculos de 120). */
const CIRCULO_DO_ARTISTA = 120;
/** Largura dos cartões largos das secções de baixo. */
const CARTAO_LARGO = 260;

/** O que se procura, em abas por baixo do campo. */
const SEPARADORES_DA_PESQUISA: readonly { id: SeparadorDaPesquisa; rotulo: string }[] = [
  { id: 'musicas', rotulo: 'Songs' }, { id: 'artistas', rotulo: 'Artists' }, { id: 'albuns', rotulo: 'Albums' },
  { id: 'playlists', rotulo: 'Playlists' }, { id: 'podcasts', rotulo: 'Podcasts' },
];

/** Os artistas de uma mistura, pela ordem em que aparecem, sem o `fora` (o do rádio). */
function artistasDaMistura(faixas: readonly Track[], fora: string): string[] {
  const vistos = new Set([chaveDeArtista(fora)]);
  const nomes: string[] = [];
  for (const t of faixas) {
    const n = displayArtist(t);
    const k = chaveDeArtista(n);
    if (!k || vistos.has(k) || n === 'Unknown artist') continue;
    vistos.add(k);
    nomes.push(n);
    if (nomes.length >= 3) break;
  }
  return nomes;
}

/** O nome da versão no menu e na linha: "All" sozinho não dizia de quê. */
const nomeDaVersao = (v: FiltroDeVersao): string => (v === 'todas' ? 'All versions' : FILTROS_DE_VERSAO.find((f) => f.id === v)!.nome);

/** Parte uma lista em páginas de `n`. A última pode vir mais curta. */
function paginasDe<T>(lista: readonly T[], n: number): T[][] {
  const saida: T[][] = [];
  for (let i = 0; i < lista.length; i += n) saida.push(lista.slice(i, i + n));
  return saida;
}

/**
 * Fora da lista de baixo (9/12, o João: "Nao quero o made for you today no topo, quero
 * o made for you no lugar do rare finds e o que vai ficar no topo vai ser: New to you
 * em que tem musicas novas e que vai trocando"): o New to you no topo, o Jump back in,
 * e o Made for you (a Daily mix, o Discover daily e os lançamentos) onde estavam os
 * Rare finds. O resto fica pela ordem do Customise.
 */
const NA_PRIMEIRA_LINHA = new Set<SecaoDaHome>(['raros', 'voltar', 'misturaDoDia', 'descobrir', 'lancamentos']);
/** A ficha Mixes: as misturas (a Daily mix e o Discover daily vão na primeira linha). */
const DAS_MISTURAS = new Set<SecaoDaHome>(['estilos', 'radios', 'decadas']);
/**
 * O que a ficha New mostra por baixo do New to you (23/12; tinha só os lançamentos). Tudo do que a
 * app já descobriu hoje, sem pedidos novos, e sem repetir músicas entre prateleiras.
 */
const DO_NOVO = ['descobrir', 'maisComo', 'como1', 'ineditas', 'como2', 'como3', 'amigos'] as const;
const LINHAS_NO_NOVO = 5;
/** Quem é o lote do New to you que está à vista: a primeira faixa dele chega. */
const loteDoNovoParaTi = (faixas: readonly Track[]): string => (faixas[0] ? `lote:${faixas[0].source}:${faixas[0].sourceId}` : 'lote:');
/** O mais que o puxar para atualizar fica à vista: o resto das prateleiras chega depois. */
const PUXAR_ATE_MS = 1200;
/** Os atalhos do Jump back in na Home A: quatro, duas linhas. */
const ATALHOS_NA_HOME = 4;
const ALTURA_DO_ATALHO = 56;
/** O tecido do atalho das Liked Songs, que não tem capa: o rosa da maquete (22/12). */
const SEDA_DAS_GUARDADAS: PaletaDaSala = [{ r: 196, g: 84, b: 148 }, { r: 96, g: 52, b: 112 }, { r: 170, g: 120, b: 190 }];

export function SearchScreen() {
  // Tocar no separador onde ja se esta volta ao topo (3/10, como no iOS).
  const topoDaPagina = useRef<any>(null);
  const topoDosResultados = useRef<any>(null);
  useScrollToTop(topoDaPagina);
  useScrollToTop(topoDosResultados);
  // O título encolhe ao rolar a lista que estiver à vista (3/10).
  const cab = useCabecalhoQueEncolhe();
  /**
   * A página é mais estreita do que o ecrã, e a diferença é o ponto.
   *
   * Com `pagingEnabled` cada página ocupava o ecrã inteiro e não sobrava nada
   * para se ver da seguinte -- e três linhas sem nada à direita lêem-se como
   * "só há três músicas". O que diz que há mais não é o "See all": é a capa
   * seguinte a assomar na margem.
   *
   * Por isso o encaixe passa a ser à mão: `snapToInterval` na largura da
   * página mais o intervalo, em vez do `pagingEnabled`, que só sabe encaixar
   * na largura do `ScrollView`.
   */
  /**
   * Quanto da pagina seguinte assoma na margem.
   *
   * Eram 44, e 44 corta a capa seguinte ao meio -- uma capa cortada le-se como
   * um erro de desenho, nao como "ha mais para o lado". O numero certo sai da
   * propria `TrackRow`: 24 de `paddingHorizontal` mais 52 de capa dao 76, e os
   * 80 aqui deixam a capa inteira com uma folga de quatro para nao encostar a
   * borda.
   *
   * E nao pode passar de 88: o titulo comeca 12 depois da capa (76 + 12), e a
   * partir dai comecava a espreitar TEXTO cortado, que e o que se queria
   * evitar. Uma capa inteira diz "ha mais"; meia palavra diz "isto esta mal".
   */
  const espreitadela = 80;
  const larguraDaPagina = useWindowDimensions().width - espreitadela;

  // --- guardar e partilhar uma mistura -------------------------------------
  //
  // Uma mistura não é uma playlist: existe em memória e não tem linha nenhuma
  // na base de dados. É isso que decide o desenho -- o `ShareFriendSheet`
  // precisa de uma playlist com id, por isso PARTILHAR TEM DE GUARDAR ANTES.
  // Não é um atalho: é o que "partilhar" quer dizer quando a coisa ainda não
  // existe do outro lado.
  const molduras = useRef<Record<string, View | null>>({});
  const [misturaAberta, setMisturaAberta] = useState<Mistura | null>(null);
  const [ancoraDaMistura, setAncoraDaMistura] = useState<Ancora | null>(null);
  const [aGuardarMistura, setAGuardarMistura] = useState(false);
  const [playlistAPartilhar, setPlaylistAPartilhar] = useState<Playlist | null>(null);
  /** Uma janela de cada vez -- ver `MenuFlutuante` e o `aoFechado`. */
  const depoisDoMenu = useRef<(() => void) | null>(null);

  const guardarMistura = async (m: Mistura): Promise<Playlist | null> => {
    setAGuardarMistura(true);
    try {
      const nova = await createPlaylist(m.nome);
      await addTracksToPlaylist(nova.id, m.faixas);
      hapticNotification();
      return { ...nova, trackCount: m.faixas.length };
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't save this playlist."));
      return null;
    } finally {
      setAGuardarMistura(false);
    }
  };

  const abrirMistura = (m: Mistura) => {
    hapticSelection();
    molduras.current[m.id]?.measureInWindow((x: number, y: number, width: number, height: number) => {
      setAncoraDaMistura({ x, y, width, height });
      setMisturaAberta(m);
    });
  };
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  // A Home é a raiz da pilha do seu separador (5/10): uma prateleira, uma
  // playlist ou um artista entram por cima, com a barra por baixo. O que é
  // de outro separador (as Liked Songs, o Social) vai pelo `irPara`.
  const { irPara } = useDestinos();
  const insets = useSafeAreaInsets();
  // A barra dos separadores MEDIDA (auditoria 1.3), não um 49 à mão.
  const alturaDosSeparadores = useAlturaDosSeparadores();
  // Tocar numa música: com "Start Radio from a song" é o Radio (ver `tocarMusica`).
  const tocarMusica = usePlayer((s) => s.tocarMusica);
  const refreshSaved = useSaved((s) => s.refresh);
  const savedKeys = useSaved((s) => s.keys);

  const [query, setQuery] = useState('');
  /** O "From search “…”" do topo do leitor, como no PC (24/11). */
  const origemDaPesquisa: OrigemDaFila = { tipo: 'pesquisa', nome: query.trim() };
  // Só a descoberta: as "Songs of the day" saíram da Home do iPhone (3/10, a
  // pedido do João). No PC continuam a ter página própria.
  const vista = 'discover' as const;
  /** A folha dos tres artistas, para uma conta nova ter por onde comecar. */
  const [escolherAberto, setEscolherAberto] = useState(false);
  const [actionTrack, setActionTrack] = useState<Track | null>(null);
  const [actionContext,setActionContext]=useState<DiscoveryContext|null>(null);
  /** De onde é a música do menu, para o "Play now" a dizer no topo do leitor (24/11). */
  const [actionOrigem,setActionOrigem]=useState<OrigemDaFila|null>(null);
  const [history, setHistory] = useState<string[]>([]);
  
  // Search focus state
  const [isFocused, setIsFocused] = useState(false);
  // A Home A (8/12): a pesquisa é uma lupa no topo, e o campo só aparece depois de
  // lhe tocar; até lá, por baixo do título ficam as fichas (All, Your 2026, Mixes, New).
  const [pesquisaAberta, setPesquisaAberta] = useState(false);
  /** O campo da pesquisa, na linha do título (20/12): a lupa dá-lhe o foco. */
  const campo = useRef<TextInput>(null);
  const [ficha, setFicha] = useState<FichaDaHome>('tudo');
  // "What's playing?" (7/12, state/reconhecerMusica.ts): o ouvido ao lado da pesquisa.
  const [aReconhecer, setAReconhecer] = useState(false);
  // Quem chega com o que procurar (28/12, o "Search everywhere" das Liked Songs): um objeto
  // novo por pedido, por isso o mesmo texto pedido duas vezes também abre a pesquisa.
  const pedida = (useRoute().params as { pesquisa?: { texto: string } } | undefined)?.pesquisa;
  useEffect(() => { if (pedida) { setQuery(pedida.texto); setPesquisaAberta(true); } }, [pedida]);

  const hasFeedback=useRecommendationFeedback(s=>s.items.length>0);
  const recs = useRecomendacoes();
  const { descobrir, nuncaLancado, amigos: dosAmigos, ouvirDeNovo: listenAgain, misturas, misturasProntas,
    maisTocadas: heavyRotation, esquecidas: forgottenFavorites, prontas,
    dosTeus, maisComo, outrosComo, comecar, artistasParaTi: paraTi, albuns, pertoDe, pesos } = recs;
  /** Ja aterrou? Vazia por ter chegado vazia e vazia por vir a caminho sao
   *  coisas diferentes: uma esconde-se, a outra mostra esqueleto. */
  /**
   * As misturas vêm todas numa lista, e separam-se aqui pelo prefixo do id.
   *
   * Numa lista só porque a navegação as encontra pelo id -- o ecrã do "See all"
   * recebe `{tipo:'mistura', id}` e vai buscá-la à store. Duas listas
   * obrigavam a duas fontes na rota, para uma diferença que só existe no
   * título da prateleira.
   */
  /**
   * Os sete atalhos da grelha do topo, mais o "Liked songs" que vai a frente.
   *
   * Sete e nao oito porque o coracao ocupa o primeiro lugar: a grelha e de
   * duas colunas, e um numero impar deixava um buraco na ultima linha.
   */
  const atalhos = React.useMemo(() => misturas.slice(0, 7), [misturas]);
  // O "Jump back in" (3/10): os recentes primeiro, e os atalhos de sempre a
  // encher o que falta (lib/recentes.ts).
  const recentes = useRecentes((s) => s.lista);
  // As playlists com as capas delas, as da grelha (28/11, `comCapasDaPlaylist`): a
  // capa escolhida aparece, e a que voa pousa na mesma imagem da página.
  const playlists = usePlaylists((s) => s.items);
  const paraVoltar = React.useMemo(() => recentesParaMostrar(recentes, [
    { chave: chaveDoRecente({ tipo: 'guardadas', nome: 'Liked Songs' }), tipo: 'guardadas', nome: 'Liked Songs', capas: [], quando: 0 },
    ...atalhos.map((m): Recente => ({
      chave: chaveDoRecente({ tipo: 'mistura', nome: m.nome, id: m.id }), tipo: 'mistura', nome: m.nome, id: m.id,
      capas: capasDaFila(m.faixas), quando: 0,
    })),
  ]).map((r) => comCapasDaPlaylist(r, playlists)), [recentes, atalhos, playlists]);
  const secoesDaHome = useAparencia(useShallow((s) => secoesVisiveis(s)));
  // A Home A (8/12, `docs/home-direta-maquete.html`): a Daily mix, o Discover daily e
  // os lançamentos sobem para a primeira linha ("Made for you today", capas grandes),
  // o Jump back in vem a seguir com quatro, e o resto fica pela ordem do Customise.
  // As fichas filtram: Mixes (as misturas) e New (os lançamentos e os Rare finds).
  const oQueHoje = useMemo(() => ({
    misturaDoDia: secoesDaHome.includes('misturaDoDia') && ficha !== 'novo',
    descobrir: secoesDaHome.includes('descobrir') && ficha !== 'novo',
    lancamentos: secoesDaHome.includes('lancamentos') && ficha === 'tudo',
  }), [secoesDaHome, ficha]);
  // A ordem do meio aprende com cada pessoa (10/12, a Home A; `state/contadorDasSeccoes.ts`):
  // as secções que se tocam sobem, decidida uma vez por abertura. Só no All, e só para
  // quem não mexeu na ordem do Customise (aí manda a dela).
  const ordemGuardada = useAparencia(useShallow((s) => s.secoesDaHome));
  const contadoresLidos = useContadorDasSeccoes((s) => s.carregado);
  const secoesAbaixo = useMemo(() => {
    const base = secoesDaHome.filter((s) => (
      ficha === 'tudo' ? !NA_PRIMEIRA_LINHA.has(s) : ficha === 'misturas' && DAS_MISTURAS.has(s)
    ));
    return ficha === 'tudo' && eOrdemDeOrigem(ordemGuardada) ? ordenarParaEstaAbertura(base) : base;
    // `contadoresLidos`: a ordem aprendida entra quando os contadores se leem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secoesDaHome, ficha, ordemGuardada, contadoresLidos]);
  /**
   * Onde começa cada secção do meio, para contar as que se viram (as que chegaram ao
   * ecrã com alguma coisa): o "mostrada sem toque" do contador.
   */
  const alturaDoEcra = useWindowDimensions().height;
  const topoDasSeccoes = useRef(new Map<SecaoDaHome, number>()).current;
  const contarAsVistas = useCallback((y: number) => {
    for (const [secao, topo] of topoDasSeccoes) if (topo < y + alturaDoEcra) marcarVista(secao);
  }, [topoDasSeccoes, alturaDoEcra]);
  // O mesmo `destinoDoRecente` do "Jump back in" do PC (lib/destinos.ts).
  // Entrar pelo quadrado (24/11): o que abre uma página da pilha abre a partir da
  // capa do atalho; as Liked Songs são um separador e mudam como sempre.
  const quadradosDaHome = React.useRef(new Map<string, View | null>()).current;
  const voltarA = useCallback((r: Recente) => {
    const destino = destinoDoRecente(r);
    if (!destino) return;
    const naPilha = r.tipo === 'playlist' || r.tipo === 'artista' || r.tipo === 'mistura' || r.tipo === 'prateleira' || r.tipo === 'album';
    if (!naPilha) { irPara(destino); return; }
    entrarPeloQuadrado(quadradosDaHome.get(r.chave) ?? null, {
      capas: r.tipo === 'artista' ? r.capas.slice(0, 1) : r.capas.length >= 4 ? r.capas.slice(0, 4) : r.capas.slice(0, 1),
      destino: r.tipo === 'playlist' || destino.tipo === 'disco' ? 'centro' : r.tipo === 'artista' ? 'larga' : 'titulo',
      navegar: (voo) => irPara(destino, voo ? { voo } : undefined),
    });
  }, [irPara, quadradosDaHome]);

  const misturasDeEstilo = React.useMemo(
    () => misturas.filter((m) => m.id.startsWith('estilo:')),
    [misturas],
  );
  const radios = React.useMemo(
    () => misturas.filter((m) => m.id.startsWith('radio:')),
    [misturas],
  );
  const generos = React.useMemo(
    () => misturas.filter((m) => m.id.startsWith('genero:')),
    [misturas],
  );
  const decadas = React.useMemo(
    () => misturas.filter((m) => m.id.startsWith('decada:')),
    [misturas],
  );
  const misturasDeArtista = React.useMemo(
    () => misturas.filter((m) => !m.id.startsWith('estilo:') && !m.id.startsWith('radio:')
      && !m.id.startsWith('decada:') && !m.id.startsWith('genero:')),
    [misturas],
  );
  /** "Your mixes": os estilos, os géneros e as playlists de artista, intercalados. */
  const asMisturas = React.useMemo(() => {
    const listas = [misturasDeEstilo, generos, misturasDeArtista];
    const saida: Mistura[] = [];
    for (let i = 0; saida.length < misturasDeEstilo.length + generos.length + misturasDeArtista.length; i++) {
      for (const l of listas) if (l[i]) saida.push(l[i]);
    }
    return saida;
  }, [misturasDeEstilo, generos, misturasDeArtista]);
  /**
   * "Picked for today" (10/12, a Home A; `lib/homeViva.ts`): músicas soltas de três
   * fontes que já chegaram (as que nunca se ouviram dos teus, as dos amigos e as
   * descobertas), cada uma com o seu porquê, pesadas pelo gosto e sorteadas a cada
   * abertura. As que entram aqui saem dos amigos, para não aparecerem duas vezes.
   */
  const escolhidas = useMemo(() => {
    const deQuem = (t: Track) => chaveDeArtista(displayArtist(t));
    const candidatas: Candidata<Track>[] = [
      ...dosTeus.map((t) => ({ faixa: t, chave: trackKey(t), artista: deQuem(t), porque: 'Unheard', fonte: 'inedita' as const })),
      ...dosAmigos.map((t) => {
        const quem = (t as { nomes?: string[] }).nomes?.[0];
        return { faixa: t, chave: trackKey(t), artista: deQuem(t), porque: quem ? `Loved by ${quem}` : 'Loved by your friends', fonte: 'amigo' as const };
      }),
      ...descobrir.map((t) => {
        const perto = pertoDe[deQuem(t)];
        return { faixa: t, chave: trackKey(t), artista: deQuem(t), porque: perto ? `Close to ${perto}` : 'Fresh find', fonte: 'descoberta' as const };
      }),
    ];
    const gosto = (k: string) => pesos[k] ?? (pertoDe[k] ? 0.8 * (pesos[chaveDeArtista(pertoDe[k]!)] ?? 0) : 0);
    const r = escolherParaHoje(candidatas, gosto, SEMENTE_DA_SESSAO);
    return r.length >= MINIMO_POR_SECCAO ? r : [];
  }, [dosTeus, dosAmigos, descobrir, pertoDe, pesos]);
  const faixasEscolhidas = useMemo(() => escolhidas.map((c) => c.faixa), [escolhidas]);
  const porqueDaEscolha = useMemo(() => new Map(escolhidas.map((c) => [c.chave, c.porque])), [escolhidas]);
  const amigosAMostrar = useMemo(() => dosAmigos.filter((t) => !porqueDaEscolha.has(trackKey(t))), [dosAmigos, porqueDaEscolha]);
  // A ficha New (23/12): o que ainda não se viu no Discover primeiro, e nada em duas prateleiras.
  const novidades = useMemo(() => semRepetirNoNovo(DO_NOVO, {
    descobrir: naoVistasPrimeiro(descobrir, vistasDoDescobrir(), chaveDaCartaDaFaixa),
    maisComo: maisComo?.faixas ?? [], como1: outrosComo[0]?.faixas ?? [], ineditas: dosTeus,
    como2: outrosComo[1]?.faixas ?? [], como3: outrosComo[2]?.faixas ?? [], amigos: dosAmigos,
  }, trackKey), [descobrir, maisComo, outrosComo, dosTeus, dosAmigos]);
  const [aProcurarMais, setAProcurarMais] = useState(false);
  const procurarMais = () => {
    if (aProcurarMais) return;
    hapticSelection();
    setAProcurarMais(true);
    void maisNovidades(vistasDoDescobrir()).then((trouxe) => {
      setAProcurarMais(false);
      if (trouxe) topoDaPagina.current?.scrollTo?.({ y: 0, animated: true });
      else avisarInfo('Nothing newer right now.', 'New songs arrive every day.');
    });
  };
  // O rádio do artista do "More like" sai: seria a mesma vizinhança duas vezes.
  const radiosAMostrar = useMemo(() => (maisComo
    ? radios.filter((m) => m.id !== `radio:${chaveDeArtista(maisComo.artista)}`) : radios), [radios, maisComo]);

  const jaChegou = (nome: NomeDaPrateleira) => prontas.includes(nome);
  const loadingRecs = recs.estado === 'a-carregar';
  // As prateleiras que chegam com a rede, as que saem vazias e o esqueleto que dá
  // lugar às capas mudam a deslizar, e não aos saltos (8/12, o João: "smooth e não
  // um snap"; components/Revelar.tsx). A chave é o que se desenha: muda, e esse
  // desenho anima (o que nasce acende, o que sai apaga, o resto desliza).
  const desenhoDasPrateleiras = [
    recs.estado,
    ...([['descobrir', descobrir], ['nuncaLancado', nuncaLancado], ['amigos', dosAmigos], ['ouvirDeNovo', listenAgain],
      ['maisTocadas', heavyRotation], ['esquecidas', forgottenFavorites]] as const)
      .map(([nome, lista]) => `${jaChegou(nome) ? 1 : 0}${lista.length > 0 ? 1 : 0}`),
    misturasProntas ? 1 : 0,
    [misturasDeEstilo, radios, generos, decadas, misturasDeArtista].map((l) => (l.length > 0 ? 1 : 0)).join(''),
    // A ordem do meio (10/12): entra a aprendida quando os contadores se leem, a deslizar.
    secoesAbaixo.join(','),
    // As secções da Home A (10/12): chegam com as descobertas e acendem no sítio.
    [faixasEscolhidas, maisComo?.faixas ?? [], comecar, albuns, paraTi].map((l) => (l.length > 0 ? 1 : 0)).join(''),
    // O lote do New to you (9/12): troca a cada dia e a cada refrescar, e o que sai
    // apaga enquanto o que entra acende, no mesmo sítio (a fila tem a chave do lote).
    loteDoNovoParaTi(nuncaLancado),
    // A ficha New (23/12).
    ficha === 'novo' ? DO_NOVO.map((k) => (novidades[k][0] ? trackKey(novidades[k][0]!) : '')).join() : '',
  ].join('|');
  useSemSalto(desenhoDasPrateleiras);
  // O filtro por versão (26/9), o mesmo do PC (lib/filtroDeVersao.ts).
  const [versao, setVersao] = useState<FiltroDeVersao>('todas');
  useEffect(() => { setVersao('todas'); }, [query]);
  /** O menu "All versions" (22/12): era uma segunda fila de abas, que parecia navegação. */
  const linhaDaVersao = useRef<View>(null);
  const [ancoraDaVersao, setAncoraDaVersao] = useState<Ancora | null>(null);
  const abrirVersoes = () => {
    hapticSelection();
    Keyboard.dismiss();
    linhaDaVersao.current?.measureInWindow((x: number, y: number, width: number, height: number) => setAncoraDaVersao({ x, y, width, height }));
  };
  // As recentes guardam o que se CONFIRMOU (20/12, auditoria): o Enter ou um
  // resultado tocado. Antes guardava-se cada pausa ao escrever ("sacrifi",
  // "sacrificio n"...), e cada uma era um upsert na search_history.
  const { results, naBiblioteca, procurarNaBiblioteca, pelaLetra, loading, errorMsg, pesquisarAgora } = useMusicSearch(query, () => {});
  const gravarPesquisa = useCallback(() => {
    const q = query.trim();
    if (q.length >= 2) void addSearchHistoryEntry(q).then(setHistory).catch(() => {});
  }, [query]);
  // O que é teu aparece sem esperar pela rede, e uma falha tem "Try again"
  // (20/10, lib/estadoDaPesquisa.ts): o esqueleto e o erro vinham antes da
  // lista e escondiam as músicas da biblioteca.
  const estado = estadoDaPesquisa({
    pergunta: query, aCarregar: loading, erro: errorMsg, online: results.length, naBiblioteca: naBiblioteca.length,
  });
  // O melhor resultado (22/12), em cima e maior: o primeiro da biblioteca, que não espera pela
  // rede e por isso não troca quando ela chega; sem nenhum, o primeiro dos encontrados.
  const encontradas = useMemo(() => results.filter((r) => versaoPassa(r.title, versao)), [results, versao]);
  const versoes = useMemo(() => filtrosComResultados(results.map((r) => r.title)), [results]);
  useEffect(() => { void recs.carregar(); }, [recs.carregar]);
  // A pesquisa por tipo (29/9, `lib/pesquisaPorTipo.ts`), a mesma do PC: só
  // com texto, e só pede o separador que está à vista.
  const [tipo, setTipo] = useState<SeparadorDaPesquisa>('musicas');
  const tipoAtivo: SeparadorDaPesquisa = query.trim().length < 2 ? 'musicas' : tipo;
  const porTipo = usePesquisaPorTipo(query, tipoAtivo);
  // "drake playlist" abre as Playlists sozinho; "drake album", os Albums.
  useEffect(() => { const pedido = separadorPedidoPelaPergunta(query); if (pedido) setTipo(pedido); }, [query]);
  // O artista abre pelo CANAL escolhido, sem adivinhar pelo nome (homónimos).
  const abrirArtista = (a: ArtistaEncontrado) => {
    Keyboard.dismiss();
    lembrarAberto({ tipo: 'artista', chave: a.canal, nome: a.nome, capa: a.foto, canal: a.canal });
    lembrarCanalDoArtista(a.nome, a.canal);
    navigation.navigate('LibraryGroup', { type: 'artist', name: a.nome });
  };
  // O artista em destaque (29/9): "drake" ou "drake playlist" põem o Drake no topo das Songs e
  // das Playlists, com o Mix dele. Desde 25/12 (`docs/pesquisa-artista-maquete.html`, a B) as
  // músicas dele vêm logo por baixo, e o melhor resultado só quando se procura uma música.
  const { destaque, musicas: musicasDele, tuas: tuasDele, outrasTuas: restoDaBiblioteca, outros } = useDestaqueDaPesquisa({
    query, ativo: tipoAtivo === 'musicas' || tipoAtivo === 'playlists', naBiblioteca, procurarNaBiblioteca, results, encontradas, aCarregar: loading,
  });
  useSemSalto(destaque ? `${destaque.artista.canal}:${destaque.aFrente}` : '');
  const melhor = destaque?.aFrente ? null : naBiblioteca[0] ?? encontradas[0] ?? null;
  const outrasTuas = melhor ? restoDaBiblioteca.slice(1) : restoDaBiblioteca;
  const maisResultados = useMemo(() => (melhor ? outros.filter((t) => trackKey(t) !== trackKey(melhor)) : outros), [outros, melhor]);
  const [aAbrirMix, setAAbrirMix] = useState(false);
  const tocarMixDoDestaque = async (a: ArtistaEncontrado) => {
    if (aAbrirMix) return;
    Keyboard.dismiss();
    hapticSelection();
    setAAbrirMix(true);
    const ok = await tocarMixDoArtista(a.nome, { canal: a.canal }).catch(() => false);
    setAAbrirMix(false);
    if (!ok) avisarErro("Couldn't load the mix.", 'Check your connection and try again.');
  };
  const cartaoDoDestaque = destaque ? (
    <ArtistaNaPesquisa key={destaque.artista.canal} artista={destaque.artista} aoAbrir={() => { gravarPesquisa(); abrirArtista(destaque.artista); }}
      aoTocarMix={() => { gravarPesquisa(); void tocarMixDoDestaque(destaque.artista); }} aAbrirMix={aAbrirMix} />
  ) : null;
  // E o podcast em destaque (14/12), por baixo do artista: só para quem já usa podcasts.
  const podcast = usePodcastEmDestaque(query, tipoAtivo === 'musicas');
  useSemSalto(podcast?.id ?? '');

  const vistos=useRef(new Set<string>());
  useEffect(()=>{
    if(vista!=='discover')return;
    for(const nome of ORDEM_DAS_PRATELEIRAS){
      const data=recs[nome];
      if(!recs.prontas.includes(nome)||!data.length)continue;
      const contexto=contextoDaPrateleira(nome,savedKeys.has(`${data[0].source}:${data[0].sourceId}`));
      const chave=`${nome}:${recs.carregadoEm}:${data.length}`;
      if(vistos.current.has(chave))continue;
      vistos.current.add(chave);
      registar('recomendacao_mostrada',{...contextoParaAnalytics(contexto),quantidade:data.length});
    }
  },[vista,recs,recs.carregadoEm,recs.prontas,recs.descobrir,recs.nuncaLancado,recs.amigos,recs.ouvirDeNovo,recs.flow,recs.maisTocadas,recs.esquecidas,savedKeys]);

  useEffect(() => {
    getSearchHistory().then(setHistory);
    void carregarAbertosDaPesquisa();
    // Conjunto das faixas já guardadas, para marcar os resultados. Um pedido
    // para a lista toda, em vez de um checkIsSaved por linha.
    refreshSaved();
  }, [refreshSaved]);

  const doClearHistory = () => {
    setHistory([]);
    hapticImpact();
    clearSearchHistory();
  };
  /** Segurar numa das "Recent searches" (22/12): sai já, e a conta acompanha. */
  const tirarPesquisa = (q: string) => {
    hapticImpact();
    setHistory((h) => h.filter((x) => x !== q));
    void removeSearchHistoryEntry(q);
    avisarRemocao({
      texto: 'Removed from your searches', detalhe: q,
      desfazer: () => addSearchHistoryEntry(q).then(setHistory),
    });
  };
  /** Uma capa do "You opened": abre o mesmo sítio, e sobe para a frente. */
  const abrirOAberto = (a: AbertoDaPesquisa) => {
    if (a.tipo === 'artista') { abrirArtista({ nome: a.nome, canal: a.canal, legenda: '', foto: a.capa }); return; }
    Keyboard.dismiss();
    lembrarAberto(a);
    if (a.tipo === 'musica') { tocarMusica(a.faixa, undefined, true); return; }
    abrirAlbum(navigation, { id: a.id, titulo: a.nome, capa: a.capa });
  };

  /** Tocar uma música da pesquisa. `lista` só no que é da biblioteca: aí a fila são as outras dela. */
  const tocarDaPesquisa = (t: Track, lista?: Track[]) => {
    Keyboard.dismiss();
    gravarPesquisa();
    lembrarAberto(abertoDaMusica(t));
    tocarMusica(t, lista, true, undefined, origemDaPesquisa);
  };
  const abrirMenuDaPesquisa = (t: Track) => { setActionTrack(t); setActionOrigem(origemDaPesquisa); };

  const bottomPad = alturaDosSeparadores + insets.bottom + MINI_PLAYER_HEIGHT + 32;

  /**
   * Uma prateleira de MISTURAS -- estilos, radios ou playlists.
   *
   * Eram tres blocos de JSX quase identicos, com o mosaico de quatro celulas
   * escrito por extenso em cada um. O que muda entre eles e o titulo e a
   * lista; tudo o resto tem de ser igual, e a maneira de garantir isso e
   * haver um so sitio onde esta escrito.
   */
  const renderPrateleiraDeMisturas = (titulo: string, lista: Mistura[], forma: 'mistura' | 'radio' = 'mistura') => {
    if (lista.length === 0) return null;
    return (
      <View style={styles.recsSection}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { flex: 1 }]}>{titulo}</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalScroll}
        >
          {lista.map((m) => {
            // As capas da Home com vida (10/12): o rádio R2 (as caras no quadrado de cor)
            // e a mistura M2 (uma capa e a risca com o nome). Eram todas um mosaico.
            const artista = forma === 'radio' ? m.nome.replace(/ radio$/i, '') : '';
            const nomes = artistasDaMistura(m.faixas, artista);
            const capa = m.faixas.find((t) => t.artworkUrl)?.artworkUrl ?? null;
            return (
              <Pressable
                key={m.id}
                ref={(r) => { molduras.current[m.id] = r; }}
                collapsable={false}
                onPress={() => entrarPeloQuadrado(quadradosDaHome.get(`mistura:${m.id}`) ?? null, {
                  capas: forma === 'radio' ? m.faixas.slice(0, 4).map((t) => t.artworkUrl) : [capa], raio: radii.sm, destino: 'titulo',
                  navegar: (voo) => navigation.navigate('Prateleira', { titulo: m.nome, fonte: { tipo: 'mistura', id: m.id }, ...(voo ? { voo } : {}) }),
                })}
                onLongPress={() => abrirMistura(m)}
                delayLongPress={350}
                style={({ pressed }) => [{ width: LADO_DE_HOJE }, pressed && { opacity: 0.8 }]}
              >
                <View ref={(v) => { quadradosDaHome.set(`mistura:${m.id}`, v); }} collapsable={false}>
                  {forma === 'radio'
                    ? <CapaDoRadio artista={artista} vizinhos={nomes.slice(0, 2)} lado={LADO_DE_HOJE} />
                    : <CapaDaMistura capa={capa} nome={m.nome} lado={LADO_DE_HOJE} />}
                </View>
                <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.cardTitle}>{m.nome}</Text>
                <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.cardArtist}>
                  {(forma === 'radio' ? [artista, ...nomes.slice(0, 2)] : nomes.slice(0, 3)).join(', ') || `${m.faixas.length} songs`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  /** "Albums with songs you like" (10/12): os da biblioteca com 3 ou mais; abrem a página do álbum. */
  const renderAlbunsDeQueGostas = () => {
    if (albuns.length < 2) return null;
    return (
      <View style={styles.recsSection}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { flex: 1 }]}>Albums with songs you like</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalScroll}>
          {albuns.map((a) => {
            const capa = a.faixas.find((t) => t.artworkUrl)?.artworkUrl;
            return (
              <Pressable
                key={`${a.artista}:${a.album}`}
                accessibilityRole="button"
                accessibilityLabel={`${a.album}, ${a.artista}`}
                onPress={() => { contar('albuns', 'tocadas'); irPara({ tipo: 'album', nome: a.album }); }}
                style={({ pressed }) => [{ width: LADO_DE_HOJE }, pressed && { opacity: 0.8 }]}
              >
                <View style={[styles.capaDoAlbum, { width: LADO_DE_HOJE, height: LADO_DE_HOJE }]}>
                  {capa ? <Image source={{ uri: capaParaLista(capa)! }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
                    : <Ionicons name="disc-outline" size={28} color={colors.textTertiary} />}
                </View>
                <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.cardTitle}>{a.album}</Text>
                <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.cardArtist}>
                  {`${a.artista} · ${a.faixas.length} songs you like`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  /** "Artists you might like" (10/12): círculos; abrem a página do artista. */
  const renderArtistasParaTi = () => {
    if (paraTi.length < MINIMO_POR_SECCAO) return null;
    return (
      <View style={styles.recsSection}>
        <View style={[styles.sectionHeader, { alignItems: 'flex-start' }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.sectionTitle}>Artists you might like</Text>
            <Text numberOfLines={1} style={styles.sectionNota}>Close to who you play</Text>
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalScroll}>
          {paraTi.map((a) => (
            <Pressable
              key={a.chave}
              accessibilityRole="button"
              accessibilityLabel={a.nome}
              onPress={() => { contar('artistas', 'tocadas'); irPara({ tipo: 'artista', nome: a.nome }); }}
              style={({ pressed }) => [{ width: CIRCULO_DO_ARTISTA, alignItems: 'center' }, pressed && { opacity: 0.8 }]}
            >
              <CirculoDoArtista nome={a.nome} lado={CIRCULO_DO_ARTISTA} />
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[styles.cardTitle, { textAlign: 'center' }]}>{a.nome}</Text>
              {a.perto[0] ? (
                <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[styles.cardArtist, { textAlign: 'center' }]}>{`Close to ${a.perto[0]}`}</Text>
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
      </View>
    );
  };

  // Render horizontal recommendation lists
  const renderRecommendationSection = (
    nome: RecommendationShelf, title: string, data: Track[], chegou: boolean,
    { largura = 120, lista = false, linhas = LINHAS_NA_LISTA, largas = false, selo, porque, cabecalho }:
      { largura?: number; lista?: boolean; linhas?: number; largas?: boolean; selo?: string;
        /** S1 (10/12): uma linha por cima do título a dizer porque está ali ("Loved by Rita"). */
        porque?: (t: Track) => string | null;
        /** Um título desenhado (o "More like" com a cara do artista) em vez do texto. */
        cabecalho?: React.ReactNode } = {},
  ) => {
    // Só as prateleiras da store têm "See all": as secções da Home A são listas curtas.
    const daStore = (ORDEM_DAS_PRATELEIRAS as readonly string[]).includes(nome);
    // Chegou e veio vazia: a seccao desaparece, sem deixar um titulo orfao. Com
    // a carga acabada e nada a chegar (falhou, e não havia cópia), também: um
    // esqueleto que já não espera por nada ficava em "Still loading…" (8/12).
    if ((chegou || recs.estado === 'pronto') && data.length === 0) return null;
    // A primeira seccao e uma LISTA e as outras carrosseis, de proposito: seis
    // prateleiras da mesma forma leem-se como um rolo so, e a mudanca de forma
    // e o que diz "isto aqui e outra coisa" sem precisar de o escrever.
    const emLista = lista && chegou;
    const contextoDe=(track:Track)=>contextoDaPrateleira(nome,savedKeys.has(`${track.source}:${track.sourceId}`));
    // De onde vem (24/11): o topo do leitor ficava só com o símbolo. A mesma do "See all".
    const origem:OrigemDaFila={tipo:'prateleira',nome:title,id:nome};
    const abrirAcoes=(track:Track)=>{setActionTrack(track);setActionContext(contextoDe(track));setActionOrigem(origem);};
    return (
      <View style={styles.recsSection}>
        <View style={[styles.sectionHeader, { alignItems: 'flex-start' }]}>
          {/* O motivo vai aqui, uma vez, e não por baixo de cada cartão: era a
              mesma frase em todos, cortada a meio. Ver `notaDaPrateleira`. */}
          <View style={{ flex: 1, minWidth: 0 }}>
            {cabecalho ?? (
              <>
                <Text style={styles.sectionTitle}>{title}</Text>
                <Text numberOfLines={1} style={styles.sectionNota}>{notaDaPrateleira(nome)}</Text>
              </>
            )}
          </View>
          {daStore && chegou && data.length > (emLista ? linhas : 0) && (
            <Pressable
              hitSlop={13}
              onPress={() => navigation.navigate('Prateleira', {
                titulo: title, fonte: { tipo: 'prateleira', nome: nome as NomeDaPrateleira },
              })}
            >
              {/* Na linha do título, e não ao meio das duas linhas do
                  cabeçalho. */}
              <Text style={[styles.verTudo, { paddingTop: 3 }]}>See all</Text>
            </Pressable>
          )}
        </View>
        {emLista ? (
          // Páginas de três linhas, e desliza-se para a direita. Uma lista
          // vertical cortada em três dava três músicas e um "See all"; assim
          // cabem trinta no espaço de três, sem sair do ecrã.
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={larguraDaPagina}
            snapToAlignment="start"
            disableIntervalMomentum
          >
            {paginasDe(data, linhas).map((pagina, n) => (
              <View key={n} style={{ width: larguraDaPagina }}>
                {pagina.map((track) => (
                  <TrackRow
                    key={`${track.source}:${track.sourceId}`}
                    track={track}
                    mostrarDuracao={false}
                    refrao
                    onPress={() => tocarMusica(track, data, true, contextoDe(track), origem)}
                    onAction={() => abrirAcoes(track)}
                  />
                ))}
              </View>
            ))}
          </ScrollView>
        ) : !chegou ? (
          // Com a FORMA do que vem. Um esqueleto de carrossel a dar lugar a
          // uma lista é um salto, e um esqueleto existe justamente para não
          // haver salto nenhum.
          lista ? <SkeletonDeFaixas linhas={linhas} />
                : <SkeletonDePrateleira largura={largas ? CARTAO_LARGO : largura} cartoes={largas ? 2 : 4} />
        ) : largas ? (
          // Capa à esquerda, texto à direita. Depois das playlists a página já
          // deu duas formas -- páginas de linhas e mosaicos grandes -- e uma
          // terceira volta aos quadradinhos seria voltar atrás. Isto lê-se
          // como a fila de reprodução, que é uma forma que já existe na app.
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalScroll}>
            {data.map((track) => (
              <Pressable
                key={`${track.source}:${track.sourceId}`}
                onPress={() => tocarMusica(track, data, true, contextoDe(track), origem)}
                onLongPress={(e) => {
                  hapticSelection();
                  // Segurar e levantar (25/11): o cartão sobe para o menu.
                  levantar(e.currentTarget, (
                    <View style={styles.cartaoLargo}>
                      {track.artworkUrl ? <Image source={{ uri: capaParaLista(track.artworkUrl)! }} style={styles.capaLarga} contentFit="cover" /> : <View style={[styles.capaLarga, styles.artFallback]} />}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={styles.cardTitle}>{tituloDaFaixa(track)}</Text>
                        <Text numberOfLines={1} style={styles.cardArtist}>{displayArtist(track)}</Text>
                      </View>
                    </View>
                  ), { semFundo: true });
                  abrirAcoes(track);
                }}
                delayLongPress={350}
                style={({ pressed }) => [styles.cartaoLargo, pressed && { opacity: 0.8 }]}
              >
                {track.artworkUrl ? (
                  <Image source={{ uri: capaParaLista(track.artworkUrl)! }} style={styles.capaLarga} contentFit="cover" transition={200} />
                ) : (
                  <View style={[styles.capaLarga, styles.artFallback]}>
                    <Ionicons name="musical-note" size={20} color={colors.textTertiary} />
                  </View>
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.cardTitle}>{tituloDaFaixa(track)}</Text>
                  <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.cardArtist}>{displayArtist(track)}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        ) : (
        <ScrollView
          // O New to you troca de lote inteiro: uma fila nova (volta ao princípio), e a
          // velha apaga por cima dela (`desenhoDasPrateleiras`).
          key={nome === 'nuncaLancado' ? loteDoNovoParaTi(data) : undefined}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalScroll}
        >
          {data.map((track) => (
            <Pressable
              key={`${track.source}:${track.sourceId}`}
              onPress={() => tocarMusica(track, data, true, contextoDe(track), origem)}
              onLongPress={(e) => {
                hapticSelection();
                // Segurar e levantar (25/11): o cartão sobe para o menu.
                levantar(e.currentTarget, (
                  <View style={[styles.recCard, { width: largura }]}>
                    {track.artworkUrl ? <Image source={{ uri: capaParaLista(track.artworkUrl)! }} style={[styles.cardArt, { width: largura, height: largura }]} contentFit="cover" />
                      : <View style={[styles.cardArt, { width: largura, height: largura }, styles.artFallback]} />}
                    <Text numberOfLines={1} style={styles.cardTitle}>{tituloDaFaixa(track)}</Text>
                    <Text numberOfLines={1} style={styles.cardArtist}>{displayArtist(track)}</Text>
                  </View>
                ), { semFundo: true });
                abrirAcoes(track);
              }}
              delayLongPress={350}
              style={({ pressed }) => [styles.recCard, { width: largura }, pressed && { opacity: 0.8 }]}
            >
              <View>
                {track.artworkUrl ? (
                  <Image
                    // A mqdefault: a hqdefault traz o vídeo 16:9 com duas faixas
                    // pretas, que num quadrado se viam por baixo da capa.
                    source={{ uri: capaParaLista(track.artworkUrl)! }}
                    style={[styles.cardArt, { width: largura, height: largura }]}
                    contentFit="cover"
                    transition={200}
                  />
                ) : (
                  <View style={[styles.cardArt, { width: largura, height: largura }, styles.artFallback]}>
                    <Ionicons name="musical-note" size={24} color={colors.textTertiary} />
                  </View>
                )}
                {selo ? (
                  <View style={styles.selo} pointerEvents="none">
                    <Text style={styles.seloTexto}>{selo}</Text>
                  </View>
                ) : null}
                <BotaoDoRefrao track={track} forma="capa" />
              </View>
              {porque ? (
                <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.cardPorque}>{porque(track) ?? ' '}</Text>
              ) : null}
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.cardTitle}>
                {tituloDaFaixa(track)}
              </Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.cardArtist}>
                {displayArtist(track)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        )}
      </View>
    );
  };



  // A lista à vista muda (descoberta, resultados, histórico...): a nova começa
  // no topo, por isso o cabeçalho volta a abrir (3/10).
  const listaAVista = tipoAtivo !== 'musicas' ? `tipo:${tipoAtivo}`
    : query.trim().length >= 2 ? 'resultados'
    : isFocused ? 'historico' : vista;
  const rolagem = cab.rolagem;
  // Enquanto se pesquisa, o cabeçalho fica compacto (28/11, E1 da análise do
  // iPhone): o histórico a dar lugar aos resultados também muda a lista à vista,
  // e voltar a 0 reabria o cabeçalho, transparente, por cima de resultados que
  // começam à altura do compacto (`topoDaPesquisa`): as linhas passavam por cima
  // do título e da hora.
  // Entrar e sair da pesquisa é da mola de baixo (o `modoPesquisa`): aqui só se
  // mexe quando a lista muda dentro do mesmo modo.
  const estavaAPesquisar = useRef(false);
  useEffect(() => {
    const aPesquisar = isFocused || query.trim().length >= 2;
    const mudouDeModo = aPesquisar !== estavaAPesquisar.current;
    estavaAPesquisar.current = aPesquisar;
    if (mudouDeModo) return;
    rolagem.setValue(aPesquisar && cab.distancia > 0 ? cab.distancia : 0);
    // Só quando a lista à vista muda (o resto lê-se desta mesma renderização).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listaAVista, rolagem]);
  // Puxar a Home refaz as prateleiras (o mesmo que o botão de refrescar) e
  // relê quem está online. O spinner não espera pelas descobertas (9/12, o João: o
  // refresh "demora demasiado tempo"): cada uma é uma pesquisa, e entram quando
  // chegam. O New to you troca já, do monte do aparelho.
  const puxar = usePuxarParaAtualizar(
    () => Promise.race([
      Promise.all([recs.carregar(true), useSocial.getState().refresh()]),
      new Promise<void>((r) => setTimeout(r, PUXAR_ATE_MS)),
    ]),
    cab.espaco,
  );

  // A Home por secções (10/10, personalização): a ordem e as escondidas vêm da
  // store (`secoesVisiveis`), e cada secção desenha-se aqui pelo nome. Sem
  // porteiro global: cada prateleira mostra o SEU esqueleto e entra quando
  // chega. O que havia escondia as três rápidas -- consultas diretas à base de
  // dados -- atrás da descoberta, que fala com o YouTube faixa a faixa.
  const blocoDaHome = (secao: SecaoDaHome): React.ReactNode => {
    switch (secao) {
      // O "Jump back in" (3/10, variante A de docs/barra-home-folhas.html): os
      // últimos sítios de onde se ouviu, para voltar onde se estava
      // (lib/recentes.ts). Os atalhos de sempre -- Liked Songs e as misturas --
      // só enchem o que falta: uma conta nova ainda não ouviu nada.
      case 'voltar': return paraVoltar.length >= 2 && (
        <View style={{ marginTop: HOME.entreSeccoes }}>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Jump back in</Text>
          </View>
          <View style={[styles.atalhos, { marginTop: HOME.tituloAoConteudo }]}>
            {/* Quatro na Home A (8/12): desce para depois da primeira linha e encolhe. */}
            {paraVoltar.slice(0, ATALHOS_NA_HOME).map((r) => (
              // Cada um é um corte de seda da cor da capa dele (22/12).
              <CorteDeSeda
                key={r.chave}
                nome={r.chave}
                altura={ALTURA_DO_ATALHO}
                capa={r.tipo === 'guardadas' ? null : capaParaLista(r.capas[0] ?? null)}
                paleta={r.tipo === 'guardadas' ? SEDA_DAS_GUARDADAS : undefined}
                label={r.nome}
                onPress={() => voltarA(r)}
                style={styles.atalho}
              >
                {r.tipo === 'guardadas' ? (
                  // Sem capa: o coração por cima do tecido.
                  <View style={[styles.atalhoCapa, styles.atalhoCoracao]}>
                    <Ionicons name="heart" size={22} color={colors.text} />
                  </View>
                ) : r.tipo === 'artista' && !r.capas[0] ? (
                  <View style={[styles.atalhoCapa, styles.atalhoCoracao]}>
                    <Ionicons name="person" size={22} color={colors.text} />
                  </View>
                ) : (
                  // A fotografia de um artista enche o quadrado como as capas (era um círculo).
                  <View ref={(v) => { quadradosDaHome.set(r.chave, v); }} collapsable={false} style={styles.atalhoCapa}>
                    {(r.tipo !== 'artista' && r.capas.length >= 4 ? r.capas.slice(0, 4) : r.capas.slice(0, 1)).map((c, i, todas) => (
                      <Image
                        key={i}
                        source={{ uri: capaParaLista(c)! }}
                        style={todas.length === 1 ? { width: '100%', height: '100%' } : { width: '50%', height: '50%' }}
                        contentFit="cover"
                        transition={200}
                      />
                    ))}
                  </View>
                )}
                <Text numberOfLines={2} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.atalhoNome}>{r.tipo === 'playlist' ? semGritar(r.nome) : r.nome}</Text>
              </CorteDeSeda>
            ))}
          </View>
        </View>
      );
      // A Daily mix: desde 8/12 (a Home A) é uma capa da primeira linha
      // (`FeitoParaHoje`), e o "Your 2026" vive no próprio perfil (`DiscoDoAno`, 22/12).
      case 'misturaDoDia': return null;
      // Os novos lançamentos dos teus artistas (10/10): mudam todos os dias. Um
      // álbum abre a mesma folha dos álbuns da página do artista.
      // Um álbum abre numa página (26/11, item 15 do plano de melhorias), e não numa folha.
      case 'lancamentos': return <NovosLancamentos aoAbrir={(l) => abrirAlbum(navigation, { id: l.id, titulo: l.titulo, capa: l.capa })} />;
      // Só descoberta: música que ele não tem, escolhida pelo que ele ouve. Muda
      // TODOS OS DIAS (`descobertasDoDia`); o que se viu nos últimos 28 dias não volta.
      case 'descobrir': return renderRecommendationSection('descobrir', 'Discover daily', descobrir, jaChegou('descobrir'), { lista: true });
      // O "Discover daily" vai para FORA (artistas vizinhos, só música que
      // saiu); esta vai para dentro: o que os artistas dele nunca lançaram (ver
      // api/naoLancado.ts). "New to you" é uma promessa que ele cumpre: nada
      // guardado, ouvido há pouco ou ocultado, em versão nenhuma.
      // O New to you (os Rare finds até 9/12): um lote de um monte do aparelho, outro
      // a cada dia e a cada refrescar (`state/recomendacoes.ts`, `lib/novoParaTi.ts`).
      case 'raros': return renderRecommendationSection('nuncaLancado', 'New to you', nuncaLancado, jaChegou('nuncaLancado'), { largura: LADO_DE_HOJE });
      // As playlists que a app monta: três prateleiras da MESMA forma, e a
      // diferença está toda no título (Your styles: artistas teus que partilham
      // vizinhos; Radio: três faixas novas por cada tua; Playlists: a tua
      // biblioteca com descobertas pelo meio). Ver `lib/estilos.ts` e `radiosDeArtista`.
      // "Your mixes" (10/12, a Home A): os estilos, os géneros e as playlists de artista
      // numa secção só, com a capa M2. Eram três prateleiras do mesmo mosaico.
      case 'estilos': return (!misturasProntas || asMisturas.length > 0) && (misturasProntas
        ? renderPrateleiraDeMisturas('Your mixes', asMisturas)
        : (
          <View style={styles.recsSection}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { flex: 1 }]}>Your mixes</Text>
            </View>
            <SkeletonDePrateleira largura={LADO_DE_HOJE} cartoes={2} />
          </View>
        ));
      case 'radios': return renderPrateleiraDeMisturas('Radio', radiosAMostrar, 'radio');
      // As secções novas da Home A (10/12, `lib/homeViva.ts`; dados em `state/recomendacoes.ts`).
      case 'escolhidas': return renderRecommendationSection('escolhidas', 'Picked for today', faixasEscolhidas,
        jaChegou('descobrir') && jaChegou('amigos'), { largura: LADO_DE_HOJE, porque: (t) => porqueDaEscolha.get(trackKey(t)) ?? null });
      case 'maisComo': return maisComo ? renderRecommendationSection('maisComo', `More like ${maisComo.artista}`, maisComo.faixas, true, {
        largura: LADO_DE_HOJE, cabecalho: <TituloMaisComo artista={maisComo.artista} />,
      }) : null;
      case 'comecar': return comecar.length > 0
        ? renderRecommendationSection('comecar', 'Start listening', comecar, true, { lista: true }) : null;
      case 'albuns': return renderAlbunsDeQueGostas();
      case 'artistas': return renderArtistasParaTi();
      // Géneros e décadas arrumam a biblioteca por uma gaveta que não é o
      // artista, sem perguntar nada a catálogo nenhum (`lib/generos.ts`, `lib/decadas.ts`).
      case 'decadas': return renderPrateleiraDeMisturas('Decades', decadas);
      // Os amigos: a única prateleira daqui que não sai do teu próprio histórico.
      // Em capas grandes com quem a ouve (S1, 10/12), e não em linhas pequenas.
      case 'amigos': return renderRecommendationSection('amigos', "Your friends' favourites", amigosAMostrar, jaChegou('amigos'), {
        largura: LADO_DE_HOJE, porque: porqueDoAmigo,
      });
      case 'ouvirDeNovo': return renderRecommendationSection('ouvirDeNovo', 'Listen again', listenAgain, jaChegou('ouvirDeNovo'), { largas: true });
      case 'maisTocadas': return renderRecommendationSection('maisTocadas', 'Heavy rotation', heavyRotation, jaChegou('maisTocadas'), { largas: true });
      case 'esquecidas': return renderRecommendationSection('esquecidas', 'Forgotten favourites', forgottenFavorites, jaChegou('esquecidas'), { largas: true });
    }
  };

  /** A ficha New por baixo do New to you (23/12). O que se escondeu no Customise também não aparece aqui. */
  const oNovo = (): React.ReactNode => {
    const ha = (s: SecaoDaHome) => secoesDaHome.includes(s);
    const como = (artista: string | undefined, faixas: Track[]) => (artista && faixas.length ? renderRecommendationSection('maisComo', `More like ${artista}`, faixas, true, {
      largura: LADO_DE_HOJE, cabecalho: <TituloMaisComo artista={artista} />,
    }) : null);
    const comos = ha('maisComo');
    return (
      <>
        {ha('descobrir') ? renderRecommendationSection('descobrir', 'Fresh finds', novidades.descobrir, jaChegou('descobrir'), { lista: true, linhas: LINHAS_NO_NOVO }) : null}
        {comos ? como(maisComo?.artista, novidades.maisComo) : null}
        {ha('lancamentos') ? blocoDaHome('lancamentos') : null}
        {comos ? como(outrosComo[0]?.artista, novidades.como1) : null}
        {ha('escolhidas') && novidades.ineditas.length > 0
          ? renderRecommendationSection('ineditas', 'Not heard yet', novidades.ineditas, true, { largura: LADO_DE_HOJE }) : null}
        {ha('artistas') ? blocoDaHome('artistas') : null}
        {comos ? como(outrosComo[1]?.artista, novidades.como2) : null}
        {ha('amigos') && novidades.amigos.length > 0 ? renderRecommendationSection('amigos', "Your friends' favourites", novidades.amigos, true, {
          largura: LADO_DE_HOJE, porque: porqueDoAmigo,
        }) : null}
        {comos ? como(outrosComo[2]?.artista, novidades.como3) : null}
        {ha('radios') ? blocoDaHome('radios') : null}
        {temRecomendacoes(recs) ? (
          <View style={styles.maisNovidades}>
            <BotaoDeSeda icone="sparkles-outline" rotulo="Find more music" ocupado={aProcurarMais} onPress={procurarMais} />
          </View>
        ) : null}
      </>
    );
  };

  // A pesquisa abre a crescer do campo (26/11, item 16 do plano, `#m16` da maquete):
  // o cabeçalho compacta-se (o título sobe para a barra e o campo com ele), a Home
  // recua (0,94) e apaga-se por baixo, e o que se pesquisa abre por cima, já
  // encostado ao campo. Enquanto se pesquisa o cabeçalho fica compacto, como na
  // pesquisa do iOS, e as listas da pesquisa não o mexem. O Cancel faz o contrário.
  const modoPesquisa = isFocused || query.trim().length >= 2;
  const reduzido = useReducedMotion();
  const recuo = useRef(new Animated.Value(0)).current;
  const grupoDaSeda = useId();
  // Com o Liquid Glass o campo é vidro, e a seda do topo fica por trás dele (26/12).
  const deVidro = useVidro();
  const sedaNaPesquisa = { naPesquisa: deVidro ? SEDA_NA_PESQUISA : 0, aPesquisar: modoPesquisa };
  /** Onde a Home estava rolada: é para lá que o cabeçalho volta no Cancel. */
  const rolagemDaCasa = useRef(0);
  const guardarRolagemDaCasa = useCallback((e: { nativeEvent: { contentOffset: { y: number } } }) => {
    rolagemDaCasa.current = Math.max(0, e.nativeEvent.contentOffset.y);
    contarAsVistas(rolagemDaCasa.current);
  }, [contarAsVistas]);
  const primeiraVez = useRef(true);
  useEffect(() => {
    if (primeiraVez.current) { primeiraVez.current = false; return; }
    const d = cab.distancia, casa = rolagemDaCasa.current;
    // Com a Home rolada para lá da distância o cabeçalho já estava compacto: fica.
    const mexeCabecalho = d > 0 && casa < d;
    const alvo = modoPesquisa ? d : casa;
    if (reduzido) {
      recuo.setValue(modoPesquisa ? 1 : 0);
      if (mexeCabecalho) cab.rolagem.setValue(alvo);
      return;
    }
    pedirFluidez(700);
    Animated.spring(recuo, { toValue: modoPesquisa ? 1 : 0, ...ENTRADA, useNativeDriver: true }).start();
    if (mexeCabecalho) Animated.spring(cab.rolagem, { toValue: alvo, ...ENTRADA, useNativeDriver: true }).start();
    // Só quando se entra ou sai da pesquisa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modoPesquisa]);
  /** O topo do que se pesquisa: logo por baixo do cabeçalho compacto. */
  const topoDaPesquisa = Math.max(0, cab.espaco - cab.distancia);
  /** Onde o conteúdo começa: com ar por baixo da linha das abas (22/12), em vez de colado a ela. */
  const topoDoConteudo = topoDaPesquisa + spacing.lg;
  const estiloDaCasa = useMemo(() => ({
    opacity: recuo.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [
      { translateY: recuo.interpolate({ inputRange: [0, 1], outputRange: [0, 30] }) },
      { scale: recuo.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] }) },
    ],
  }), [recuo]);

  // O campo no lugar do título (20/12, `docs/pesquisa-maquete.html`, a P1): a lupa
  // abre-o a entrar de onde estava, e o "Home" apaga-se enquanto o cabeçalho
  // compacta, em vez de saltar de 32 pt à esquerda para 17 pt ao centro.
  const emPesquisa = pesquisaAberta || isFocused || query.length > 0;
  const troca = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduzido) { troca.setValue(emPesquisa ? 1 : 0); return; }
    pedirFluidez(700);
    Animated.spring(troca, { toValue: emPesquisa ? 1 : 0, ...ENTRADA, useNativeDriver: true }).start();
  }, [emPesquisa, reduzido, troca]);
  // As fichas da Home saem e o seletor do que se procura entra: o resto desliza.
  useSemSalto(`${emPesquisa}:${query.trim().length >= 2}`);
  const fecharPesquisa = () => {
    hapticSelection(); Keyboard.dismiss(); campo.current?.blur();
    setQuery(''); setIsFocused(false); setPesquisaAberta(false);
  };

  // O refrescar vive no cabecalho, como no PC -- um icone, nao uma linha de
  // texto encostada a direita por cima de tudo. E so aparece quando ha
  // recomendacoes: antes disso nao ha nada para refrescar, e o botao chegava
  // ao ecra antes daquilo que ele refresca.
  return (
    // Arrastar para a direita em qualquer parte da Home abre a gaveta (15/11).
    <ArrastoDaGaveta>
    <Screen title="Home"
      // A gaveta (6.0.4): o botão para quem não conhece o gesto da borda.
      antes={Platform.OS === 'ios' ? <BotaoDaGaveta /> : undefined}
      encolhe={cab}
      // O campo de pesquisa vive no cabeçalho (3/10): fica preso por baixo da
      // barra compacta e não perde o foco quando a lista por baixo muda.
      noLugarDoTitulo={
        <View style={styles.linhaDaPesquisa}>
          <View style={{ flex: 1 }}>
            <CampoDeVidro aVista={emPesquisa}>
            <Input
              ref={campo}
              icon="search"
              noVidro={deVidro ? SOMBRA_NO_VIDRO : undefined}
              containerStyle={styles.campo}
              placeholder="Songs, artists, playlists…"
              value={query}
              onChangeText={setQuery}
              onClear={() => setQuery('')}
              onFocus={() => setIsFocused(true)}
              onBlur={() => { setIsFocused(false); if (!query.trim()) setPesquisaAberta(false); }}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={() => { pesquisarAgora(); gravarPesquisa(); Keyboard.dismiss(); }}
              // O ouvido (7/12) vive dentro do campo (20/12): reconhecer a música que
              // toca à volta também é procurar. Sai quando se escreve (entra o ✕).
              right={!query && podeReconhecer() ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Find the song playing around you"
                  hitSlop={8}
                  onPress={() => { hapticSelection(); Keyboard.dismiss(); setAReconhecer(true); }}
                  style={({ pressed }) => [styles.ouvidoNoCampo, pressed && { opacity: 0.5 }]}
                >
                  <Ionicons name="ear-outline" size={20} color={deVidro ? colors.text : colors.textSecondary} />
                </Pressable>
              ) : undefined}
            />
            </CampoDeVidro>
          </View>
          {/* "Cancel", como em qualquer pesquisa do iOS (16/10): fecha o teclado,
              limpa e volta à Home. O ✕ da caixa continua a só apagar o texto. */}
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel search" hitSlop={13} onPress={fecharPesquisa}>
            <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.cancelar}>Cancel</Text>
          </Pressable>
        </View>
      }
      trocaDoTitulo={troca}
      fundoDaBarra={<SedaDaHome barra grupo={`${grupoDaSeda}barra`} rolagem={cab.rolagem} recuo={recuo} {...sedaNaPesquisa} />}
      tituloTrocado={emPesquisa}
      // Por baixo do título: as fichas da Home; a pesquisar, o que se procura.
      fixo={!emPesquisa ? (
        <View style={styles.controls}>
          <FichasDaHome valor={ficha} aoEscolher={(f) => { setFicha(f); topoDaPagina.current?.scrollTo?.({ y: 0, animated: false }); }} />
        </View>
      ) : query.trim().length >= 2 ? (
        // O que se procura: as abas da Home e da Library (22/12), a única fila delas aqui. Sem margem
        // por baixo: a linha delas é a da barra, e com margem viam-se duas.
        <AbasDeTexto abas={SEPARADORES_DA_PESQUISA} valor={tipo} aoEscolher={setTipo} />
      ) : <View style={{ height: 10 }} />}
      // Só as mensagens (29/11, E17 da análise do iPhone, o João): o ↻ que estava ao
      // lado fazia o mesmo que puxar a Home para baixo (`puxar`, as recomendações e o Social).
      // A Home A (8/12): a lupa abre o campo. O ouvido (7/12) passou para dentro dele (20/12).
      right={
        <View style={styles.direitaDaHome}>
          <BolaDeVidro claro seleciona={false} icone="search-outline" label="Search"
            onPress={() => { hapticSelection(); setPesquisaAberta(true); campo.current?.focus(); }} />
          <BotaoDasMensagens onPress={() => irPara({ tipo: 'social' })} />
        </View>
      }>
      {/* A seda por trás do topo (23/12, `SedaDaApp.tsx`): sai com a Home quando se pesquisa, menos com o campo em vidro. */}
      <SedaDaHome grupo={grupoDaSeda} rolagem={cab.rolagem} recuo={recuo} {...sedaNaPesquisa} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        {/* A Home fica montada por baixo enquanto se pesquisa (26/11, item 16): recua e
            apaga-se, e volta do mesmo sítio no Cancel (e com a mesma rolagem). */}
        <Animated.View
          pointerEvents={modoPesquisa ? 'none' : 'box-none'}
          accessibilityElementsHidden={modoPesquisa}
          importantForAccessibility={modoPesquisa ? 'no-hide-descendants' : 'auto'}
          style={[StyleSheet.absoluteFill, { transformOrigin: 'top' }, estiloDaCasa]}
        >
          {/* Default state - Show Recommendations */}
            <Animated.ScrollView
              ref={topoDaPagina}
              refreshControl={puxar}
              onScroll={modoPesquisa ? undefined : cab.onScroll}
              onScrollBeginDrag={medirACasa}
              onScrollEndDrag={guardarRolagemDaCasa}
              onMomentumScrollEnd={guardarRolagemDaCasa}
              scrollEventThrottle={cab.scrollEventThrottle}
              scrollIndicatorInsets={{ top: cab.espaco }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={{ paddingTop: cab.espaco, paddingBottom: bottomPad }}
              showsVerticalScrollIndicator={false}
            >
              <MarcaDaSeda grupo={grupoDaSeda} />
              <MarcaDaSeda grupo={`${grupoDaSeda}barra`} />
              {/* A cabeca de tudo, e so quando ha alguem: quem esta online
                  agora, e o que esta a ouvir. Sem ninguem, o componente nao devolve nada e a pagina
                  comeca onde sempre comecou -- e por isso que isto pode viver
                  no sitio mais caro do ecra sem custar nada nos dias em que
                  nao ha ninguem online. */}
              {/* Os amigos a ouvir (8/12, a H1 "A cara na capa"): uma linha com um
                  amigo de cada vez, só no All e só quando alguém está a ouvir. */}
              {ficha === 'tudo' ? <AmigosNaHome aVista={!modoPesquisa} /> : null}
              {(ficha === 'tudo' || ficha === 'novo') && secoesDaHome.includes('raros') ? blocoDaHome('raros') : null}
              {ficha === 'tudo' && secoesDaHome.includes('voltar') ? blocoDaHome('voltar') : null}
              {ficha === 'tudo' || ficha === 'misturas' ? <FeitoParaHoje mostrar={oQueHoje} /> : null}
              {ficha === 'novo' ? oNovo() : null}
              {/* A grelha de atalhos, a cabeca da pagina.
                  ------------------------------------------------------------
                  Sao os mesmos mixes que estao nas prateleiras la em baixo, e a
                  repeticao e deliberada: la o mosaico e grande e serve para
                  olhar, aqui e pequeno e serve para chegar la num toque, sem
                  rolar. E o "Liked songs" a abrir, porque e o unico destino que
                  se abre sempre e nunca muda de nome.

                  So aparece com mixes: uma grelha com um quadrado sozinho nao e
                  uma grelha, e no primeiro dia de uma conta nova nao ha mixes
                  nenhuns. */}
              {secoesAbaixo.map((secao) => (
                <View
                  key={secao}
                  onLayout={(e) => {
                    const { y, height } = e.nativeEvent.layout;
                    if (height <= 0) { topoDasSeccoes.delete(secao); return; }
                    topoDasSeccoes.set(secao, y);
                    if (y < rolagemDaCasa.current + alturaDoEcra) marcarVista(secao);
                  }}
                >
                  {blocoDaHome(secao)}
                </View>
              ))}
              {/* O vazio deixa de ser so uma frase.
                  ------------------------------------------------------------
                  Dizia "comeca a ouvir musica" a quem acabou de instalar a
                  app -- verdade, e inutil: a pagina que devia mostrar musica
                  estava a mandar a pessoa ir descobri-la sozinha. Escolher
                  tres artistas da a esta pagina por onde comecar, e o botao
                  desaparece assim que houver recomendacoes. */}
              {!loadingRecs && !temRecomendacoes(recs) && (
                <View style={{ alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingTop: spacing.xl }}>
                  <Text style={styles.emptyRecsText}>
                    {hasFeedback
                      ? 'No suggestions match your current preferences. You can review them in Settings → Recommendations, or search for music above.'
                      : 'Nothing to go on yet. Tell the app three artists you like and it starts from there.'}
                  </Text>
                  {!hasFeedback && (
                    <PillButton label="Pick 3 artists" onPress={() => setEscolherAberto(true)} />
                  )}
                </View>
              )}
            </Animated.ScrollView>
        </Animated.View>
        {!modoPesquisa ? null : query.trim().length < 2 ? (
          // Antes de escrever (20/12): Recent searches, Sent to you e You opened.
          <AntesDeEscrever topo={topoDaPesquisa} fundo={bottomPad} historico={history}
            aoEscolherPesquisa={(q) => { setQuery(q); Keyboard.dismiss(); }}
            aoTirarPesquisa={tirarPesquisa} aoLimpar={doClearHistory} aoAbrir={abrirOAberto}
            aoTocarEnviada={(t, de) => { Keyboard.dismiss(); tocarMusica(t, undefined, true, undefined, { tipo: 'conversa', nome: de }); }} />
        ) : tipoAtivo === 'podcasts' ? (
          // A ficha Podcasts (9/12, components/ResultadosDePodcasts.tsx): só ela pergunta à lista de podcasts.
          <ResultadosDePodcasts termo={query} topo={topoDoConteudo} fundo={bottomPad} />
        ) : tipoAtivo !== 'musicas' ? (
          porTipo.loading ? <View style={{ paddingTop: topoDoConteudo }}><SkeletonDeFaixas /></View> : (
            <Animated.FlatList
                  scrollIndicatorInsets={{ top: topoDaPesquisa }}
              data={(tipoAtivo === 'artistas' ? porTipo.artistas
                : tipoAtivo === 'albuns' ? porTipo.albuns.map((a) => ({ id: a.id, titulo: a.titulo, legenda: legendaDoAlbumEncontrado(a), capa: a.capa }))
                : porTipo.playlists) as (ArtistaEncontrado | ItemEmCapa)[]}
              keyExtractor={(x) => ('canal' in x ? x.canal : x.id)}
              contentContainerStyle={{ paddingTop: topoDoConteudo, paddingBottom: bottomPad, flexGrow: 1 }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              ListHeaderComponent={tipoAtivo === 'playlists' ? cartaoDoDestaque : null}
              ListEmptyComponent={
                <EmptyState
                  icon={porTipo.falhou ? 'cloud-offline-outline' : tipoAtivo === 'artistas' ? 'person-outline' : tipoAtivo === 'albuns' ? 'albums-outline' : 'list-outline'}
                  title={porTipo.falhou ? FRASES_DA_PESQUISA.falhou : tipoAtivo === 'artistas' ? FRASES_DA_PESQUISA.porTipo.artistas : tipoAtivo === 'albuns' ? FRASES_DA_PESQUISA.porTipo.albuns : FRASES_DA_PESQUISA.porTipo.playlists}
                  subtitle={porTipo.falhou ? FRASES_DA_PESQUISA.semMotivo : FRASES_DA_PESQUISA.semResultadosCorpo}
                >
                  {porTipo.falhou ? <PillButton label={FRASES_DA_PESQUISA.tentarDeNovo} onPress={porTipo.repetir} /> : null}
                </EmptyState>
              }
              renderItem={({ item }) => ('canal' in item ? (
                <LinhaDoResultado redonda capa={item.foto} titulo={item.nome} legenda={item.legenda}
                  onPress={() => abrirArtista(item)} />
              ) : (
                <LinhaDoResultado capa={item.capa} titulo={item.titulo} legenda={item.legenda}
                  onPress={() => {
                    Keyboard.dismiss();
                    lembrarAberto({ tipo: tipoAtivo === 'playlists' ? 'playlist' : 'album', chave: item.id, nome: item.titulo, capa: item.capa, id: item.id });
                    abrirAlbum(navigation, { id: item.id, titulo: item.titulo, capa: item.capa });
                  }} />
              ))}
            />
          )
        ) : estado.tipo === 'a-carregar' ? (
          <View style={{ paddingTop: topoDoConteudo }}><SkeletonDeFaixas /></View>
        ) : estado.tipo === 'falhou' ? (
          <Pressable accessible={false} style={{ flex: 1, paddingTop: topoDoConteudo }} onPress={Keyboard.dismiss}>
            <EmptyState
              icon="cloud-offline-outline"
              title={FRASES_DA_PESQUISA.falhou}
              subtitle={errorMsg ?? FRASES_DA_PESQUISA.semMotivo}
            >
              <PillButton label={FRASES_DA_PESQUISA.tentarDeNovo} onPress={pesquisarAgora} />
            </EmptyState>
          </Pressable>
        ) : estado.tipo !== 'resultados' ? (
          <Pressable accessible={false} style={{ flex: 1, paddingTop: topoDoConteudo }} onPress={Keyboard.dismiss}>
            <EmptyState
              icon="search-outline"
              title={estado.tipo === 'sem-resultados' ? FRASES_DA_PESQUISA.semResultados : 'Start typing to search'}
              subtitle={estado.tipo === 'sem-resultados' ? FRASES_DA_PESQUISA.semResultadosCorpo : 'Search for any song.'}
            />
          </Pressable>
        ) : (
          <Animated.FlatList
            ref={topoDosResultados}
            scrollIndicatorInsets={{ top: topoDaPesquisa }}
            data={maisResultados}
            // A janela das outras listas (23/12, auditoria M17): a de origem, de 21 ecrãs, montava as 45 linhas todas.
            initialNumToRender={10} windowSize={7}
            keyExtractor={(t) => `${t.source}:${t.sourceId}`}
            contentContainerStyle={{ paddingTop: topoDoConteudo, paddingBottom: bottomPad }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            /* O que já é teu vem PRIMEIRO, e sem esperar pela rede. A procura
               ao YouTube continua por baixo, e é a mesma de sempre. */
            ListHeaderComponent={
              <View>
                {destaque?.aFrente ? cartaoDoDestaque : null}
                {/* As músicas dele: as tuas com o coração, e as outras com o "+". */}
                {destaque && musicasDele.length > 0 ? (
                  <View style={{ marginBottom: spacing.lg }}>
                    <View style={styles.cabecaDosResultados}>
                      <Text accessibilityRole="header" style={[styles.tituloDosResultados, { flex: 1, paddingHorizontal: 0 }]}>Songs</Text>
                      <Pressable onPress={() => { gravarPesquisa(); abrirArtista(destaque.artista); }} hitSlop={13} accessibilityRole="button"
                        accessibilityLabel={`Open ${destaque.artista.nome}`} style={({ pressed }) => pressed && { opacity: 0.6 }}>
                        <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.versaoTexto}>See all</Text>
                      </Pressable>
                    </View>
                    {musicasDele.map((t) => (
                      <TrackRow
                        key={`dele:${trackKey(t)}`}
                        track={t}
                        guardar
                        acompanharATocar
                        onPress={() => tocarDaPesquisa(t, tuasDele.includes(t) ? tuasDele : undefined)}
                        onAction={abrirMenuDaPesquisa}
                      />
                    ))}
                  </View>
                ) : null}
                {melhor ? <MelhorResultado key={trackKey(melhor)} track={melhor} aoTocar={(t) => tocarDaPesquisa(t, naBiblioteca.length ? naBiblioteca : undefined)} aoMenu={abrirMenuDaPesquisa} /> : null}
                {destaque && !destaque.aFrente ? cartaoDoDestaque : null}
                {podcast ? <PodcastEmDestaque podcast={podcast} /> : null}
                {outrasTuas.length > 0 ? (
                  <View style={{ marginBottom: spacing.lg }}>
                    <Text accessibilityRole="header" style={styles.tituloDosResultados}>In your library</Text>
                    {outrasTuas.map((t) => (
                      <TrackRow
                        key={`local:${t.source}:${t.sourceId}`}
                        track={t}
                        acompanharATocar
                        onPress={() => tocarDaPesquisa(t, naBiblioteca)}
                        onAction={abrirMenuDaPesquisa}
                      />
                    ))}
                  </View>
                ) : null}
                {/* "From the lyrics" (9/12): as canções cuja letra tem o que se escreveu. */}
                <PelaLetra itens={pelaLetra} aoTocar={(t) => tocarDaPesquisa(t)} aoMenu={abrirMenuDaPesquisa} />
                {maisResultados.length > 0 || versao !== 'todas' ? (
                  <View style={styles.cabecaDosResultados}>
                    <Text accessibilityRole="header" style={[styles.tituloDosResultados, { flex: 1, paddingHorizontal: 0 }]}>More results</Text>
                    {/* A versão (All, Original, Remix…) num menu (22/12), só com mais do que uma. */}
                    {versoes.length > 2 ? (
                      <Pressable ref={linhaDaVersao} onPress={abrirVersoes} hitSlop={13} accessibilityRole="button"
                        accessibilityLabel={`Version: ${nomeDaVersao(versao)}`} style={({ pressed }) => [styles.versao, pressed && { opacity: 0.6 }]}>
                        <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.versaoTexto}>{nomeDaVersao(versao)}</Text>
                        <Ionicons name="chevron-down" size={15} color={colors.textSecondary} />
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>
            }
            renderItem={({ item }) => (
              // O coração no que já é teu e o "+" no resto (22/12); o menu abre-se a segurar.
              <TrackRow
                track={item}
                guardar
                acompanharATocar
                // Só a faixa escolhida, nunca os resultados: ver o mesmo sítio no
                // BibliotecaPages.web.tsx. O rádio continua daqui.
                onPress={(t) => tocarDaPesquisa(t)}
                onAction={abrirMenuDaPesquisa}
              />
            )}
            /* A parte online, por baixo do que é teu: ainda a chegar, ou a
               falha com "Try again" -- nunca no lugar das tuas músicas. */
            ListFooterComponent={estado.tipo === 'resultados' && estado.rodape === 'a-carregar' ? (
              <SkeletonDeFaixas linhas={3} />
            ) : estado.tipo === 'resultados' && estado.rodape === 'falhou' ? (
              <View style={styles.falhaOnline} accessibilityRole="alert">
                <Ionicons name="cloud-offline-outline" size={18} color={colors.textSecondary} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[type.body, { fontWeight: '600' }]}>{FRASES_DA_PESQUISA.falhouOnline}</Text>
                  <Text style={type.caption}>{errorMsg ?? FRASES_DA_PESQUISA.semMotivo}</Text>
                </View>
                <PillButton small variant="ghost" label={FRASES_DA_PESQUISA.tentarDeNovo} onPress={pesquisarAgora} />
              </View>
            ) : null}
          />
        )}
      </KeyboardAvoidingView>

      <EscolherArtistas
        visivel={escolherAberto}
        aoFechar={() => setEscolherAberto(false)}
        // Forcar: a store tem as prateleiras como "prontas" (vazias), e sem
        // isto ficava a olhar para o vazio depois de ele deixar de existir.
        aoGuardar={() => { void recs.carregar(true); }}
      />
      <TrackActionsSheet
        visible={!!actionTrack}
        track={actionTrack}
        discoveryContext={actionContext}
        origem={actionOrigem}
        onClose={() => {setActionTrack(null);setActionContext(null);setActionOrigem(null);}}
      />

      <MenuFlutuante
        visivel={!!misturaAberta}
        ancora={ancoraDaMistura}
        aoFechar={() => setMisturaAberta(null)}
        aoFechado={() => { const fn = depoisDoMenu.current; depoisDoMenu.current = null; fn?.(); }}
        accoes={[
          { label: aGuardarMistura ? 'Saving…' : 'Save to your library', icon: 'bookmark-outline',
            disabled: aGuardarMistura,
            onPress: () => {
              const m = misturaAberta;
              depoisDoMenu.current = () => { if (m) void guardarMistura(m); };
              setMisturaAberta(null);
            } },
          // Guarda antes, e a etiqueta di-lo. Partilhar uma coisa que só
          // existe neste telemóvel não é possível, e esconder isso atrás de um
          // "Share" seco deixava uma playlist nova na biblioteca sem o
          // utilizador perceber de onde veio.
          { label: 'Save and share', icon: 'paper-plane-outline',
            disabled: aGuardarMistura,
            onPress: () => {
              const m = misturaAberta;
              depoisDoMenu.current = () => {
                if (!m) return;
                void guardarMistura(m).then((pl) => { if (pl) setPlaylistAPartilhar(pl); });
              };
              setMisturaAberta(null);
            } },
        ]}
      />
      <MenuFlutuante
        visivel={!!ancoraDaVersao}
        ancora={ancoraDaVersao}
        aoFechar={() => setAncoraDaVersao(null)}
        accoes={FILTROS_DE_VERSAO.filter((f) => versoes.includes(f.id)).map((f) => ({
          label: nomeDaVersao(f.id), icon: 'checkmark', escolhida: f.id === versao,
          onPress: () => { setVersao(f.id); setAncoraDaVersao(null); },
        }))}
      />
      <ShareFriendSheet
        visible={!!playlistAPartilhar}
        itemType="playlist"
        item={playlistAPartilhar}
        onClose={() => setPlaylistAPartilhar(null)}
      />
      <FolhaDoReconhecimento
        visible={aReconhecer}
        onClose={() => setAReconhecer(false)}
        aoPesquisar={(texto) => { setQuery(texto); }}
      />

    </Screen>
    </ArrastoDaGaveta>
  );
}

/** Uma linha de artista (foto redonda) ou de álbum (capa quadrada) na pesquisa por tipo. */
function LinhaDoResultado({ capa, titulo, legenda, redonda, onPress }: {
  capa: string | null; titulo: string; legenda: string; redonda?: boolean; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={legenda ? `${titulo}, ${legenda}` : titulo}
      style={({ pressed }) => [styles.linhaPorTipo, pressed && { backgroundColor: colors.surface }]}>
      {capa ? (
        <Image source={{ uri: capa }} style={[styles.capaPorTipo, redonda && { borderRadius: 26 }]} contentFit="cover" />
      ) : (
        <View style={[styles.capaPorTipo, redonda && { borderRadius: 26 }, { alignItems: 'center', justifyContent: 'center' }]}>
          <Ionicons name={redonda ? 'person' : 'albums-outline'} size={22} color={colors.textSecondary} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[type.body, { fontWeight: '600' }]}>{titulo}</Text>
        {legenda ? <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[type.caption, { color: colors.textSecondary }]}>{legenda}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  linhaPorTipo: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingHorizontal: spacing.xl, paddingVertical: spacing.sm, minHeight: 68,
  },
  capaPorTipo: { width: 52, height: 52, borderRadius: radii.sm, borderCurve: 'continuous', backgroundColor: colors.surface },
  linhaDaPesquisa: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // Um vidro claro em vez da caixa azulada (22/12): deixa passar a cor do fundo.
  campo: { backgroundColor: 'rgba(255,255,255,0.09)', borderColor: 'rgba(255,255,255,0.1)' },
  cancelar: { fontSize: 17, lineHeight: 23, fontWeight: '500', color: colors.text },
  tituloDosResultados: { fontSize: 17, lineHeight: 23, fontWeight: '800', letterSpacing: -0.2, color: colors.text, paddingHorizontal: spacing.xl, marginBottom: 2 },
  cabecaDosResultados: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xl },
  versao: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  versaoTexto: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.textSecondary },
  // O ouvido dentro do campo (20/12), no lugar do ✕ enquanto não se escreve.
  ouvidoNoCampo: { width: 32, height: 32, marginRight: -6, alignItems: 'center', justifyContent: 'center' },
  // Os três botões de cima em vidro (22/12): a gaveta à esquerda, estes dois à direita.
  direitaDaHome: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Sem margem por baixo: a primeira secção já traz o espaço de todas (22/12; eram 44 aqui e 12 no "Made for you").
  controls: { paddingHorizontal: spacing.xl },
  /**
   * A grelha de atalhos: duas colunas de rectangulos baixos.
   *
   * Rectangulo e nao quadrado, e e essa a diferenca entre isto e as
   * prateleiras: aqui a capa e pequena e o nome vive AO LADO dela, o que faz
   * caber oito destinos na altura que uma prateleira gasta com quatro.
   */
  atalhos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  atalho: { flexGrow: 1, flexBasis: '46%', minWidth: 0, gap: 11 },
  atalhoCapa: { width: ALTURA_DO_ATALHO, height: ALTURA_DO_ATALHO, flexDirection: 'row', flexWrap: 'wrap' },
  // Sem `wrap`: a capa partilha o `flexWrap` da colagem de quatro, e com ele
  // o coração (e a foto do artista) encostava ao topo -- visto nas
  // screenshots de 4/10.
  atalhoCoracao: {
    flexWrap: 'nowrap',
    alignItems: 'center',
    justifyContent: 'center',
  },
  atalhoNome: {
    flex: 1, fontSize: 15, lineHeight: 19, fontWeight: '600', color: colors.text, paddingRight: spacing.sm,
    textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5,
  },
  recsSection: {
    marginTop: HOME.entreSeccoes,
    gap: HOME.tituloAoConteudo,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  // 22 pt (3/10, auditoria 1.2): a hierarquia saltava do título de 32 para
  // 16, e as prateleiras liam-se como listas.
  sectionTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.2,
    color: colors.text,
  },
  maisNovidades: { alignItems: 'center', marginTop: HOME.entreSeccoes, paddingHorizontal: spacing.xl },
  horizontalScroll: {
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  recCard: {
    width: 120,
    gap: 4,
  },
  cardArt: {
    width: 120,
    height: 120,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  artFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Os tamanhos do "Made for you" (22/12): as prateleiras tinham o nome a 13 e o artista a 11.
  cardTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text, marginTop: 4 },
  cardArtist: { fontSize: 13, lineHeight: 17, color: colors.textSecondary, marginTop: -3 },
  cardPorque: { fontSize: 12, lineHeight: 16, color: colors.textTertiary, marginTop: 4, marginBottom: -6 },
  capaDoAlbum: {
    borderRadius: radii.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  sectionNota: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: 1 },
  selo: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(10, 10, 14, 0.78)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  seloTexto: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.text,
  },
  cartaoLargo: {
    width: CARTAO_LARGO,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingRight: spacing.sm,
  },
  capaLarga: {
    width: 52,
    height: 52,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  verTudo: {
    ...type.caption,
    fontSize: 15, lineHeight: 20,
    color: colors.textSecondary,
  },
  /** A parte online falhou, por baixo das músicas da biblioteca (20/10). */
  falhaOnline: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    marginHorizontal: spacing.xl, marginTop: spacing.lg, padding: spacing.md,
    borderRadius: radii.md, borderCurve: 'continuous', backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border,
  },
  emptyRecsText: {
    ...type.caption,
    textAlign: 'center',
    padding: spacing.xl,
    marginTop: 24,
  },
});
