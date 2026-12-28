import { abrirAlbum } from '../navigation/abrirAlbum';
import {
  alturaDaCapaDoArtista, BolaDeVidro, BotaoDeTocar, CabecalhoDaSeccao, CapaDoArtista, CapaDoArtistaEmPano, DiscosDoArtista, FundoDaCorDoArtista,
  GrelhaDeMusicas, LancamentoEmDestaque, ParecidosDoArtista, SobreOArtista, type Disco,
} from '../components/SeccoesDoArtista';
import { MarcaDoPano, PanoDoArtista, TEM_PANO_NA_PAGINA, useLugaresDaPagina } from '../components/PanoDaPagina';
import { discoSemAbrir, guardarDiscoComoPlaylist } from '../state/acoesDoDisco';
import { alternarAlbumGuardado, useAlbunsGuardados } from '../state/albunsGuardados';
import { FRASES_DOS_ALBUNS } from '../lib/albunsGuardados';
import { menuDoLancamento, type AcaoDoLancamento } from '../lib/menuDoLancamento';
import { useConnectivity } from '../state/connectivity';
import { MusicasDoArtistaSheet } from '../components/MusicasDoArtistaSheet';
import { LinhaEmCascata, useSegurarAPagina, useVoltarDaPagina } from '../components/PaginaDoQuadrado';
import { useVizinhancaDoArtista } from '../hooks/useVizinhancaDoArtista';
import { chaveDaIdentidade, useIdentidadeDoArtista } from '../hooks/useIdentidadeDoArtista';
import { useFotoDoHeroiDoArtista } from '../hooks/useFotoDoHeroiDoArtista';
import { gruposDaBiblioteca } from '../state/gruposDaBiblioteca';
import { anoDoCatalogoDe } from '../state/catalogoDeFaixas';
import { useCatalogoAssente } from '../hooks/useCatalogoAssente';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BotaoDeSeda, BotaoDeShuffle } from '../components/Seda';
import React, { useCallback, useId, useState, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View, Animated, useWindowDimensions } from 'react-native';
import { tocarMixDoArtista } from '../state/mixDoArtista';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getLibrary } from '../api/library';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { fotoOficialDoArtista, fotoOficialJaConhecida, lembrarFotoDoCanal } from '../api/catalogo';
import { ApagaSe, PainelDaFoto } from '../components/FotoDoArtista';
import { useEditorDaFoto, useImagensDosVideos } from '../hooks/useFotoDoArtistaNaPagina';
import { ENQUADRAMENTO_DE_VIDEO, imagemDoVideo, videoDaImagem } from '../lib/fotoDoArtista';
import { useFotoDeOrigem, useFotoEscolhida, useLembrarDeOrigem } from '../state/fotosDosArtistas';
import { paginaDoArtista, type AlbumDaPagina, type PaginaDoArtista } from '../api/albunsDoArtista';
import { useArtistasFavoritos } from '../state/artistasFavoritos';
import { pesquisarMusica, type DetalheDaPesquisa } from '../api/search';
import { EmptyState } from '../components/EmptyState';
import { FalhaAoCarregar } from '../components/FalhaAoCarregar';
import { readLikedSongsCache } from '../lib/likedSongsCache';
import { SkeletonDeFaixas, SkeletonDePrateleira } from '../components/Skeleton';
import { CabecalhoDaPlaylist } from '../components/CabecalhoDaPlaylist';
import { LADO_DE_CIMA } from '../components/BotoesDeVidro';
import { PlayDeMetal } from '../components/PlayDeMetal';
import { Screen, useCabecalhoQueEncolhe } from '../components/Screen';
import { useCorDoAmbiente } from '../hooks/useCorDoAmbiente';
import { useAvatarDoCanal } from '../hooks/useAvatarDoCanal';
import { ShareFriendSheet } from '../components/ShareFriendSheet';
import { TrackActionsSheet } from '../components/TrackActionsSheet';
import { TrackRow } from '../components/TrackRow';
import { YtPlaylistRecommendationSheet } from '../components/YtPlaylistRecommendationSheet';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useSaved } from '../state/saved';
import { usePlayer } from '../state/player';
import { MINI_PLAYER_HEIGHT, spacing } from '../theme';
import { marcarArtistaAberto } from '../state/novosLancamentos';
import { hapticSelection } from '../lib/haptics';
import { chaveDeArtista, displayArtist, eDoArtista, tituloDaFaixa } from '../lib/artistName';
import { comAnoDoCatalogo, detalheDaLinha, infoDaPesquisa, infoDe, modosComDados, OPCOES_DA_ORDEM, ordenarMusicasDoArtista } from '../lib/ordemDoArtista';
import { SeletorDeTexto } from '../components/SeletorDeTexto';
import { discografia, fasDoArtista, legendaDoDisco, metaDoAlbum, musicasAVista, musicasDoArtista, MUSICAS_NA_GRELHA, parecidosAVista } from '../lib/musicasDoArtista';
import { chaveDoTitulo } from '../lib/albunsDoArtista';
import { getOrdemDoArtista, setOrdemDoArtista, type OrdemDoArtista } from '../lib/prefs';
import { useAuth } from '../state/auth';
import type { Track } from '../types';
import { discoDoRecente } from '../state/discoDoRecente';
import { useAlturaDosSeparadores } from '../state/doca';
import { dadosDoVoo } from '../state/vooDoQuadrado';
import { avisarErro, avisarFeito } from '../lib/avisoDeRemocao';
import { mensagemDeErro } from '../lib/mensagemDeErro';

import { FRASES_DOS_ESTADOS } from '../lib/frasesDosEstados';
type Props = NativeStackScreenProps<RootStackParamList, 'LibraryGroup'>;
const SEM_FAIXAS: Track[] = [];
/** A pesquisa pelo nome espera isto antes de se pedir: a página guardada no aparelho chega primeiro. */
const ESPERA_DO_RECURSO_MS = 350;

/** Detalhe de um álbum ou artista (vista sobre as faixas guardadas). */
export function LibraryGroupScreen({ route, navigation }: Props) {
  // Voltar encolhe até ao círculo de onde abriu, se abriu por um (24/11).
  const voltar = useVoltarDaPagina();
  const { type, name, musica } = route.params;
  const insets = useSafeAreaInsets();
  // A barra dos separadores MEDIDA (auditoria 1.3), não um 49 à mão.
  const separadores = useAlturaDosSeparadores();
  // Tocar numa música: com "Start Radio from a song" é o Radio (ver `tocarMusica`).
  const tocarMusica = usePlayer((s) => s.tocarMusica);

  const [doNome, setTracks] = useState<Track[]>([]);
  const [lendo, setLoading] = useState(true);
  // Aberto a partir de uma música (15/12, os dois Isak): quem é decide-se pelo artista
  // DELA (`useIdentidadeDoArtista`). `pelaMusica`: um homónimo, ou alguém fora da
  // biblioteca; nada se decide pelo nome (a foto, os parecidos, a pesquisa).
  const identidade = useIdentidadeDoArtista(name, type === 'artist' ? musica : undefined, doNome, !lendo);
  const tracks = identidade.faixas;
  const loading = lendo || !identidade.pronta;
  const pelaMusica = type === 'artist' && identidade.pelaMusica;
  const leitura = useRef(0);
  /** A biblioteca não se leu, e não há cópia: a página diz que falhou. */
  const [falhou, setFalhou] = useState(false);
  const [actionTrack, setActionTrack] = useState<Track | null>(null);
  const { width } = useWindowDimensions();

  // A página de um artista (23/10, docs/artista-ios-maquete.html, escolhida
  // pelo João): a foto com o nome e as ações por cima, a cor dela a descer pela
  // página, as Top Songs numa grelha que se folheia de lado, o último
  // lançamento em destaque, a discografia, os parecidos e o About. Todas as
  // músicas estão no "›" das Top Songs, numa folha (`MusicasDoArtistaSheet`).
  const [verTodas, setVerTodas] = useState(false);
  useEffect(() => { setVerTodas(false); }, [type, name]);
  const [ytTracks, setYtTracks] = useState<Track[]>([]);
  // As visualizações e a idade de cada vídeo da pesquisa (15/10): a ordem de
  // um artista sem página musical.
  const [detalhesDaPesquisa, setDetalhesDaPesquisa] = useState<Record<string, DetalheDaPesquisa>>({});
  const [ytAlbums, setYtAlbums] = useState<any[]>([]);
  // A pesquisa arranca ao abrir: começa "a carregar" (27/11), senão o primeiro
  // desenho dava-a por respondida.
  const [pesquisaFalhou, setPesquisaFalhou] = useState(false);
  /** O "Try again": a pesquisa e a página do canal pedem-se outra vez. */
  const [tentativa, setTentativa] = useState(0);
  const [loadingYtTracks, setLoadingYtTracks] = useState(type === 'artist');
  /** A página do canal já respondeu (com discos, sem eles, ou falhou). */
  const [canalRespondeu, setCanalRespondeu] = useState(false);

  // Recommendations sheet states
  const [selectedYtPlaylistId, setSelectedYtPlaylistId] = useState<string | null>(null);
  const [selectedYtPlaylistTitle, setSelectedYtPlaylistTitle] = useState<string | null>(null);
  const [selectedYtPlaylistArtwork, setSelectedYtPlaylistArtwork] = useState<string | null>(null);

  // A página já lida (27/11): ao voltar a ela relê-se por baixo do que está à
  // vista. O "a carregar" de cada regresso trocava tudo pelo esqueleto e voltava
  // a pedir o canal.
  const lidaPara = useRef<string | null>(null);
  const load = useCallback(async () => {
    const pedido = ++leitura.current;
    try {
      // Marca as faixas do YouTube deste artista que já estão na biblioteca.
      useSaved.getState().refresh();
      // Da cache partilhada: cada página de artista relia a biblioteca
      // inteira (30/9, egress).
      const all = await lerFaixas(getLibrary);
      if (pedido !== leitura.current) return;
      if (type === 'album') {
        setTracks(all.filter((t) => t.album === name));
      } else {
        // Pela CHAVE canónica e não pelo nome mostrado — tem de ser o mesmo
        // agrupamento da página de Artistas, senão o cartão dizia cinco
        // faixas e esta página abria com duas.
        const alvo = chaveDeArtista(name);
        setTracks(gruposDaBiblioteca(all).find((g) => g.chave === alvo)?.faixas ?? []);
      }
      setFalhou(false);
    } catch {
      if (pedido !== leitura.current) return;
      // Sem rede (23/12, auditoria A7 e M5): as Liked Songs guardadas no iPhone; sem elas,
      // diz-se que falhou, em vez de "nenhuma música tua".
      const conta = useAuth.getState().session?.user.id ?? useAuth.getState().offlineUserId;
      const daCopia = (conta ? await readLikedSongsCache(conta) : [])
        .filter((t) => (type === 'album' ? t.album === name : eDoArtista(t, chaveDeArtista(name))));
      if (pedido !== leitura.current) return;
      if (daCopia.length) setTracks(daCopia);
      setFalhou(!daCopia.length);
    } finally {
      if (pedido === leitura.current) { setLoading(false); lidaPara.current = `${type}:${name}`; }
    }
  }, [type, name]);

  useFocusEffect(
    useCallback(() => {
      if (lidaPara.current !== `${type}:${name}`) setLoading(true);
      // A cache resolve numa microtask. Ceder um frame impede a biblioteca
      // inteira de bloquear a primeira imagem da navegação.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const frame = requestAnimationFrame(() => { timer = setTimeout(() => void load(), 0); });
      return () => { cancelAnimationFrame(frame); clearTimeout(timer); ++leitura.current; };
    }, [load])
  );

  const [pagina, setPagina] = useState<PaginaDoArtista | null>(null);
  /** A pesquisa pelo nome é só o recurso: com as músicas do canal não se pede (26/12). */
  const temDoCanal = !!pagina?.musicas.length;
  useEffect(() => {
    if (type !== 'artist' || !name) return;
    if (temDoCanal) { setLoadingYtTracks(false); return; }
    let alive = true;
    const controlo = new AbortController();
    setLoadingYtTracks(true);
    setPesquisaFalhou(false);
    setYtTracks([]);
    setDetalhesDaPesquisa({});
    // Como no PC: só entra o que é deste artista, e pela pesquisa sem quota.
    // Era a `searchYouTube` crua, que trazia os homónimos (28/9).
    const alvo = chaveDeArtista(name);
    // Um instante de espera: uma página guardada no aparelho chega antes dele.
    const timer = setTimeout(() => void pesquisarMusica(`${name} music`, controlo.signal)
      .then(({ faixas, detalhes }) => {
        if (!alive) return;
        setYtTracks(faixas.filter((t) => eDoArtista(t, alvo)));
        setDetalhesDaPesquisa(detalhes ?? {});
      })
      .catch(() => { if (alive) setPesquisaFalhou(true); })
      .finally(() => { if (alive) setLoadingYtTracks(false); }), ESPERA_DO_RECURSO_MS);
    return () => { alive = false; clearTimeout(timer); controlo.abort(); };
  }, [type, name, tentativa, temDoCanal]);
  // Os álbuns, o mais recente e as músicas vêm do canal do artista no YouTube
  // Music, escolhido pelas músicas dele na biblioteca (28/9 e 29/9,
  // `paginaDoArtista`): pelo nome vinham os de um homónimo. Por isso espera que
  // a biblioteca seja lida.
  useEffect(() => { setPagina(null); setCanalRespondeu(false); }, [type, name]);
  const provas = identidade.provas.slice(0, 3).map((t) => t.sourceId).join(',');
  useEffect(() => {
    if (type !== 'artist' || !name || loading) return;
    let alive = true;
    // A página, os discos e o "respondeu" no mesmo desenho (27/11). Uma releitura
    // (a biblioteca mudou) não volta a esperar: fica o que estava até chegar a nova.
    // Guardada no aparelho (26/12) aparece logo; a releitura só a troca se houver músicas ou discos novos.
    const mostrar = (res: PaginaDoArtista) => { setPagina(res); setYtAlbums(res.albuns); };
    void paginaDoArtista(name, identidade.provas, (nova) => { if (alive) mostrar(nova); }).then((res) => res, () => null).then((res) => {
      if (!alive) return;
      if (res) mostrar(res);
      setCanalRespondeu(true);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `provas` resume as faixas que contam
  }, [type, name, loading, provas, tentativa]);
  // A FOTO do artista vem do catálogo (27/9, `fotoDoArtista`). Era a capa da
  // primeira música dele na biblioteca, e quem não tinha nenhuma via uma nota.
  // `undefined`: ainda a caminho; `null`: o catálogo não a tem. A que já se
  // sabe (no aparelho) desenha-se logo.
  const [fotoPeloNome, setFoto] = useState<string | null | undefined>(() => (type === 'artist' && !musica ? fotoOficialJaConhecida(name) : undefined));
  // Aberto por uma música: a do nome só depois de se saber que é o da biblioteca (podia ser a do outro).
  const semFotoPeloNome = type === 'artist' && !!musica && (!identidade.pronta || identidade.pelaMusica);
  useEffect(() => {
    if (type !== 'artist' || !name || semFotoPeloNome) return;
    let vivo = true;
    const ja = fotoOficialJaConhecida(name);
    setFoto(ja);
    if (ja !== undefined) return;
    void fotoOficialDoArtista(name).then((url) => { if (vivo) setFoto(url); });
    return () => { vivo = false; };
  }, [type, name, semFotoPeloNome]);
  // A de um homónimo vem pelo ID do catálogo.
  const foto = !semFotoPeloNome ? fotoPeloNome
    : !identidade.pronta ? undefined
    : identidade.doCatalogo === undefined ? undefined : identidade.doCatalogo?.foto ?? null;
  // A pesquisa pelo nome traz o da biblioteca: num homónimo não entra.
  const ytPeloNome = pelaMusica ? SEM_FAIXAS : ytTracks;
  // As do canal primeiro; sem canal (ou sem lista), a pesquisa pelo nome.
  const doCanal = pagina?.musicas.length ? pagina.musicas : null;
  // "Most played" ou "Newest" (10/10, lib/ordemDoArtista.ts): as reproduções e
  // o ano vêm da página do canal, sem pedidos a mais. Nas duas abas de músicas.
  const [ordem, setOrdem] = useState<OrdemDoArtista>('ouvidas');
  useEffect(() => { void getOrdemDoArtista().then(setOrdem).catch(() => {}); }, []);
  // A vibração é do `SeletorDeTexto` (na página e na folha): aqui não se repete.
  const escolherOrdem = (o: OrdemDoArtista) => { setOrdem(o); void setOrdemDoArtista(o).catch(() => {}); };
  // Sem lista no canal, as visualizações e a idade dos vídeos da pesquisa
  // (15/10): sem elas os dois botões davam a mesma lista.
  const infoDaBusca = useMemo(() => (doCanal ? null : infoDaPesquisa(ytPeloNome.map((t) => ({
    videoId: t.sourceId, titulo: tituloDaFaixa(t), ...detalhesDaPesquisa[t.sourceId],
  })), chaveDoTitulo)), [doCanal, ytPeloNome, detalhesDaPesquisa]);
  // Sem ano na página do canal, o do catálogo (3/12, `comAnoDoCatalogo`).
  const versaoDoCatalogo = useCatalogoAssente();
  const infoDaFaixa = useCallback((t: Track) => comAnoDoCatalogo((pagina ? infoDe(pagina.info, t.sourceId, tituloDaFaixa(t), chaveDoTitulo) : null)
    ?? (infoDaBusca ? infoDe(infoDaBusca, t.sourceId, tituloDaFaixa(t), chaveDoTitulo) : null), anoDoCatalogoDe(t)),
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a versão do catálogo muda o ano que o `anoDoCatalogoDe` lê
  [pagina, infoDaBusca, versaoDoCatalogo]);
  const ordenar = useCallback((lista: Track[]) => (type === 'artist' ? ordenarMusicasDoArtista(lista, ordem, infoDaFaixa) : lista),
    [type, ordem, infoDaFaixa]);
  const otherTracks = useMemo(() => {
    const ids = new Set(tracks.map(t => `${t.source}:${t.sourceId}`));
    return ordenar((doCanal ?? ytPeloNome).filter(t => !ids.has(`${t.source}:${t.sourceId}`)));
  }, [doCanal, ytPeloNome, tracks, ordenar]);
  const tracksDaAba = useMemo(() => ordenar(tracks), [tracks, ordenar]);
  // As do canal chegam com os álbuns; a pesquisa pelo nome é o recurso.
  const aCarregarOutras = type === 'artist' && !doCanal && (!canalRespondeu || loadingYtTracks);
  // Uma lista só (16/11, como no PC): as tuas e as outras dele juntas, pela
  // ordem escolhida (o coração da linha marca as tuas). As outras só quando a
  // fonte certa responder: a pesquisa pelo nome chega antes do canal, e
  // mostrá-la para a trocar a seguir mudava a lista debaixo do dedo.
  // A mesma música do single e do álbum entra uma vez (30/11, `tituloDe`).
  // Uma ordem só, para a lista toda (3/12, como no PC): as tuas em cima (1/12) partiam o
  // "Most played" e o "Newest" em dois. O coração marca as tuas; as sem número no fim.
  const musicas = useMemo(
    () => ordenar(musicasDoArtista(tracks, aCarregarOutras ? [] : otherTracks, (t) => tituloDaFaixa(t))),
    [tracks, otherTracks, aCarregarOutras, ordenar]);
  // O botão só aparece quando muda alguma coisa na lista (ou ainda a chegar).
  const mostrarOrdem = type === 'artist' && (aCarregarOutras
    || modosComDados(musicas, infoDaFaixa).length > 0);
  const favoritos = useArtistasFavoritos((s) => s.chaves);
  const alternarFavorito = useArtistasFavoritos((s) => s.alternar);
  useEffect(() => { void useArtistasFavoritos.getState().carregar(); }, []);
  const favorito = favoritos.has(chaveDeArtista(name));
  // Abrir o artista tira-lhe o ponto de "lançamento novo" nos Artists (10/10).
  useEffect(() => { if (type === 'artist') marcarArtistaAberto(chaveDeArtista(name)); }, [type, name]);

  // Um disco guardado no "Jump back in" só com o nome (antes de 28/12) abria aqui, vazio:
  // procura-se qual era e abre-se a página dele (`state/discoDoRecente.ts`).
  const semMusicas = type === 'album' && !loading && !falhou && tracks.length === 0;
  const [discoProcurado, setDiscoProcurado] = useState(false);
  useEffect(() => {
    if (!semMusicas) return;
    let vivo = true;
    void discoDoRecente(name).then((d) => {
      if (!vivo) return;
      if (d) navigation.replace('Album', { id: d.id, titulo: d.titulo, capa: d.capa, artista: d.artista, ano: d.ano, tipo: d.tipo });
      else setDiscoProcurado(true);
    });
    return () => { vivo = false; };
  }, [semMusicas, name, navigation]);

  const bottomPad = separadores + insets.bottom + MINI_PLAYER_HEIGHT + 32;
  // O álbum da biblioteca tem a capa e o nome grande no corpo, como uma playlist (23/12, auditoria M4).
  const cab = useCabecalhoQueEncolhe(type === 'album');
  const [fimDoNome, setFimDoNome] = useState(260);
  const [topoDoPainel, setTopoDoPainel] = useState(0);
  // O topo em tecido (23/12, `PanoDaPagina`), se o binário e este iPhone o conseguirem desenhar.
  const grupoDoPano = useId();
  const [panoFalhou, setPanoFalhou] = useState(false);
  const [comVoo] = useState(() => !!dadosDoVoo(route.params.voo)?.capa);
  const comPano = type === 'artist' && TEM_PANO_NA_PAGINA && !panoFalhou;
  const lugares = useLugaresDaPagina();
  const emFoco = useIsFocused();
  // O nome pequeno entra quando o grande acaba de passar por baixo da barra; a de pano é opaca.
  const passaONome = comPano ? fimDoNome - lugares.medidas.fim : fimDoNome;
  // De onde vem a lista: o "Jump back in" da Home volta aqui (lib/recentes.ts).
  const origemDaPagina = useMemo(() => ({ tipo: type === 'artist' ? 'artista' : 'album', nome: name } as const), [type, name]);
  // Cada aba é uma lista nova, que começa no topo: o cabeçalho volta a abrir.
  const rolagem = cab.rolagem;
  useEffect(() => { rolagem.setValue(0); }, [type, name, rolagem]);

  /**
   * A fila de acções do artista é a MESMA da playlist, e de propósito.
   *
   * O modo do shuffle vem do leitor e não desta página -- um só sítio decide se
   * ele é inteligente, e o botão daqui mostra-o e respeita-o. O "Play" toca com
   * o modo que estiver escolhido, em vez de o mudar por baixo de quem carregou:
   * era isso que fazia um "Play" desligar o shuffle para sempre.
   */
  const tocarLista = usePlayer((s) => s.tocarLista);
  // O Play toca as músicas da página toda (as tuas e as dele), e não só as
  // cinco que se veem.
  const faixasDaAba = musicas;
  // A lista aparece UMA vez, inteira e pela ordem certa (27/11). O João, com um
  // vídeo: "tudo se altera várias vezes". Abria com as tuas e o título "Songs",
  // passava a "Top Songs", reordenava pelas visualizações da pesquisa e outra
  // vez pelas reproduções do canal, que trazia as outras dele. Agora o esqueleto
  // fica até a fonte certa responder.
  const waiting = loading || aCarregarOutras;
  const shuffleLigado = usePlayer((s) => s.shuffle);
  const shuffleInteligente = usePlayer((s) => s.shuffleInteligente);
  const alternarShuffle = usePlayer((s) => s.toggleShuffle);
  // O Mix é uma ação permanente. O canal e as músicas chegam ao carregar;
  // artistas sem uma rádio publicada usam as suas músicas como contexto.
  const [aAbrirMix, setAAbrirMix] = useState(false);
  const tocarMix = async () => {
    if (aAbrirMix) return;
    hapticSelection();
    setAAbrirMix(true);
    const ok = await tocarMixDoArtista(name, { mix: pagina?.mix, faixas: tracks, musicas: pagina?.musicas }).catch(() => false);
    setAAbrirMix(false);
    if (!ok) avisarErro("Couldn't load the mix.", 'Check your connection and try again.');
  };
  // A imagem do topo entra uma vez, num fundido (23/10 e 21/12, o João: "repara
  // quantas imagens do artista aparecem"), e é sempre uma foto dele (22/12, o
  // João: "prefiro isso do que usar uma foto de uma musica"): a do catálogo, ou a
  // do canal do artista, escolhido pelas músicas dele
  // (`hooks/useFotoDoHeroiDoArtista.ts`, a escolha do PC). Sem nenhuma, a silhueta.
  // À espera, só a imagem que se tocou para abrir, se já for uma foto dele: o
  // cartão dos Artists pode trazer a capa de uma música.
  const capa = route.params.capa ?? null;
  const capaTocada = capa && (capa === foto || /\/images\/artist\//.test(capa)) ? capa : null;
  const avatar = useAvatarDoCanal(foto === null && pagina?.provada ? pagina.canal : null, { nome: name, titulos: pagina?.musicas.map((t) => t.title) ?? [] });
  // Fica como a foto dele (a grelha, a Home e o About). A de um homónimo não:
  // ficava como a do da biblioteca (15/12).
  useEffect(() => { if (avatar && !pelaMusica) lembrarFotoDoCanal(name, avatar); }, [name, avatar, pelaMusica]);
  const conta = useAuth((s) => s.session?.user.id ?? s.offlineUserId);
  // Sem foto nenhuma, a imagem de um vídeo dele (22/12, `lib/fotoDoArtista.ts`), das
  // pesquisas que a página já fez. Num homónimo não fica lembrada: o nome é do outro.
  const tentarOutraVez = () => { hapticSelection(); setCanalRespondeu(false); setTentativa((n) => n + 1); void load(); };
  const deOrigem = useFotoDeOrigem(name);
  const imagens = useImagensDosVideos({ ativo: type === 'artist' && foto === null && !avatar, nome: name, canal: pagina?.provada && avatar === null ? pagina.canal ?? null : null,
    pesquisa: ytTracks, detalhes: detalhesDaPesquisa, minhas: tracks, dele: pagina?.musicas });
  const { fotoDoHeroi, decidida } = useFotoDoHeroiDoArtista(`${conta ?? ''}|${chaveDaIdentidade(name, musica)}`, {
    catalogo: foto,
    aProcurarCanal: type === 'artist' && (!identidade.pronta || !canalRespondeu),
    canalProvado: !!pagina?.provada,
    avatar,
    deVideo: imagens.origem ? imagemDoVideo(imagens.origem) : null,
    aProcurarVideos: loadingYtTracks,
    deOrigem: pelaMusica || !identidade.pronta ? null : deOrigem,
  });
  useLembrarDeOrigem(name, type === 'artist' && !pelaMusica && fotoDoHeroi?.deVideo ? videoDaImagem(fotoDoHeroi.url) : null);
  // A que se escolheu à mão ganha a todas (a A de docs/foto-do-artista-maquete.html).
  const escolhida = useFotoEscolhida(type === 'artist' && !pelaMusica ? name : '');
  const semEscolha = fotoDoHeroi?.url ?? (decidida ? null : capaTocada);
  const editor = useEditorDaFoto({
    nome: name, minha: escolhida, original: fotoDoHeroi && !fotoDoHeroi.deVideo ? fotoDoHeroi.url : null,
    atual: escolhida ? { url: escolhida.url, e: escolhida } : semEscolha ? { url: semEscolha, e: videoDaImagem(semEscolha) ? ENQUADRAMENTO_DE_VIDEO : null } : null,
  });
  // Quem tem uma foto a sério não precisa do botão. Espera-se pela decisão: não aparece e some.
  const podeEscolherFoto = type === 'artist' && !loading && !pelaMusica && (!!escolhida || (decidida && (!fotoDoHeroi || !!fotoDoHeroi.deVideo)));
  const rolo = useRef<any>(null);
  const escolherFoto = () => { rolo.current?.scrollTo?.({ y: 0, animated: true }); editor.abrir(); };
  // A arrastar a foto, o gesto de voltar não leva a página atrás do dedo.
  useSegurarAPagina(editor.aEditar, navigation);
  const capaDoArtista = escolhida?.url ?? semEscolha;
  // A cor do artista também na barra de cima, opaca (29/11): a mesma do fundo da página.
  const corDoArtista = useCorDoAmbiente(type === 'artist' ? capaDoArtista : null);
  // Os fãs e os parecidos (o catálogo, com as tuas como prova de quem ele é), e
  // a discografia partida em álbuns e em singles e EPs.
  // Num homónimo, pelo ID do catálogo: os do nome são os parecidos do outro.
  const vizinhancaPeloNome = useVizinhancaDoArtista(name, tracks, type === 'artist' && !loading && !pelaMusica);
  const doCatalogo = identidade.doCatalogo;
  const vizinhanca = useMemo(() => (pelaMusica
    ? { fas: doCatalogo?.fas ?? null, parecidos: parecidosAVista(doCatalogo?.semelhantes ?? [], name, chaveDeArtista) }
    : vizinhancaPeloNome), [pelaMusica, doCatalogo, name, vizinhancaPeloNome]);
  const discos = useMemo(() => discografia(ytAlbums as AlbumDaPagina[]), [ytAlbums]);
  // O álbum aberto (15/11): o artista, o ano e o tipo, para o coração da folha o guardar.
  const [albumAberto, setAlbumAberto] = useState<{ artista: string | null; ano: string | null; tipo: string | null } | undefined>(undefined);
  // Um disco abre numa página (26/11, item 15 do plano de melhorias), e não na folha.
  const abrirDisco = (d: { id: string; title: string; artworkUrl: string | null; tipo?: string; ano?: string | null }) => {
    abrirAlbum(navigation, {
      id: d.id, titulo: d.title, capa: d.artworkUrl,
      artista: type === 'artist' ? name : null, ano: d.ano ?? null, tipo: d.tipo ?? null,
    });
  };
  const albunsGuardados = useAlbunsGuardados((s) => s.ids);
  // O toque longo num disco (8/11): o menu dele, com as linhas do clique direito
  // do PC (`menuDoLancamento`). Sem "View artist": já se está na página dele.
  const [discoComMenu, setDiscoComMenu] = useState<Disco | null>(null);
  // "Share with a friend…" num disco (16/11): o tipo 'album' da shared_items (supabase/partilhar-albuns.sql).
  const [discoAPartilhar, setDiscoAPartilhar] = useState<Disco | null>(null);
  const offline = useConnectivity((s) => s.offline);
  const fazerNoDisco = (d: Disco, acao: AcaoDoLancamento) => {
    setDiscoComMenu(null);
    if (acao === 'abrir') abrirDisco(d);
    else if (acao === 'guardar') void guardarDiscoComoPlaylist(d);
    else if (acao === 'guardar-album') {
      void alternarAlbumGuardado(d, type === 'artist' ? name : null)
        .then((feito) => avisarFeito(feito === 'guardado' ? FRASES_DOS_ALBUNS.feitoGuardar : FRASES_DOS_ALBUNS.feitoTirar, d.title))
        .catch((e) => avisarErro(mensagemDeErro(e, "Couldn't update your library.")));
    }
    else if (acao === 'partilhar') setDiscoAPartilhar(d);
    else if (acao === 'tocar' || acao === 'baralhar' || acao === 'fila') void discoSemAbrir(d, acao);
  };
  // À espera da lista, o Play toca o que já há (as tuas).
  const tocarTudo = () => { if (!loading && faixasDaAba.length) void tocarLista(faixasDaAba, shuffleLigado, shuffleInteligente, { tipo: 'artista', nome: name }); };
  const detalheDe = useCallback((t: Track) => detalheDaLinha(ordem, infoDaFaixa(t)) ?? undefined, [ordem, infoDaFaixa]);
  const tocarDaPagina = useCallback((t: Track) => tocarMusica(t, musicas, true, undefined, origemDaPagina),
    [tocarMusica, musicas, origemDaPagina]);
  const linhaDaGrelha = useCallback((t: Track) => <TrackRow track={t} showSavedBadge acompanharATocar mostrarDuracao={false}
    contextLabel={detalheDe(t)} onPress={() => tocarDaPagina(t)} onAction={() => setActionTrack(t)} />, [detalheDe, tocarDaPagina]);

  // Ao rolar, a barra de cima ganha o nome (o `Screen`) e um Play pequeno, que
  // só se pode tocar depois de o nome grande passar por baixo dela.
  const [passouONome, setPassouONome] = useState(false);
  const verSeOPassou = (e: { nativeEvent: { contentOffset: { y: number } } }) => setPassouONome(e.nativeEvent.contentOffset.y > passaONome);
  const playPequeno = useMemo(() => rolagem.interpolate({
    inputRange: [passaONome - 6, passaONome + 10], outputRange: [0, 1], extrapolate: 'clamp',
  }), [rolagem, passaONome]);

  // Play, Shuffle e Mix juntos à esquerda (21/12, a C de docs/mix-artista-maquete.html,
  // o João: "o botão de mix parece que não pertence aqui"). O Mix sozinho à esquerda,
  // de metal, lia-se como um terceiro botão principal; é um corte de seda (22/12), como o
  // Shuffle, e o metal fica só no Play.
  const accoes = <>
    {faixasDaAba.length || waiting ? <>
      {/* Não se apagam à espera da lista: acendiam quando ela chegava. */}
      <BotaoDeTocar label={`Play ${name}`} desligado={loading} onPress={tocarTudo} />
      <BotaoDeShuffle ligado={shuffleLigado} inteligente={shuffleInteligente} desligado={loading}
        onPress={() => { hapticSelection(); alternarShuffle(); }} />
    </> : null}
    <BotaoDeSeda icone="radio-outline" rotulo="Mix" label={`${name} Mix`} ocupado={aAbrirMix} onPress={() => void tocarMix()} />
    <View style={{ flex: 1 }} />
  </>;
  const barraDoArtista = <ApagaSe apagado={editor.aEditar} style={styles.barra}>
    <BolaDeVidro lado={LADO_DE_CIMA} tamanho={20} icone="chevron-back" label="Back" onPress={voltar} />
    <View style={{ flex: 1 }} pointerEvents="none" />
    {faixasDaAba.length ? <Animated.View style={{ opacity: playPequeno }} pointerEvents={passouONome ? 'auto' : 'none'}
      accessibilityElementsHidden={!passouONome} importantForAccessibility={passouONome ? 'auto' : 'no-hide-descendants'}>
      <BotaoDeTocar label={`Play ${name}`} lado={36} desligado={loading} onPress={tocarTudo} />
    </Animated.View> : null}
    {/* Favoritar dentro da página (29/9): só se podia na lista dos artistas. */}
    <BolaDeVidro lado={LADO_DE_CIMA} tamanho={18} icone={favorito ? 'heart' : 'heart-outline'} ativo={favorito}
      label={favorito ? `Unfavourite ${name}` : `Favourite ${name}`}
      onPress={() => { hapticSelection(); alternarFavorito(chaveDeArtista(name)); }} />
  </ApagaSe>;

  const fas = fasDoArtista(vizinhanca.fas);
  // A página do canal respondeu, e não há discos nenhuns.
  // Só quando a lista aparece: o "Songs" e a lista sem grelha entram com ela.
  const semDiscografia = canalRespondeu && !aCarregarOutras && !pagina?.maisRecente && !discos.albuns.length && !discos.singles.length;
  // Quantas são tuas, só quando se sabe e são (o "0 songs" parecia uma página avariada).
  const tuas = !loading && tracks.length > 0 ? `${tracks.length} in your library` : null;
  const numerosDoArtista = [
    ...(tracks.length ? [{ valor: tracks.length, rotulo: 'in your library' }] : []),
    ...(!aCarregarOutras && musicas.length ? [{ valor: musicas.length, rotulo: musicas.length === 1 ? 'song' : 'songs' }] : []),
    ...(discos.albuns.length ? [{ valor: discos.albuns.length, rotulo: discos.albuns.length === 1 ? 'album' : 'albums' }] : []),
  ];

  const folhas = <>
    <TrackActionsSheet
      visible={!!actionTrack}
      track={actionTrack}
      origem={origemDaPagina}
      onClose={() => setActionTrack(null)}
      aoMudarBiblioteca={load}
    />

    {/* O menu de um disco: o mesmo cabeçalho (capa e nome) do menu de uma playlist.
        Sem rede, as linhas que a pedem não aparecem (a folha não tem linhas apagadas). */}
    <TrackActionsSheet
      visible={!!discoComMenu}
      track={null}
      onClose={() => setDiscoComMenu(null)}
      cabecalho={discoComMenu ? { titulo: discoComMenu.title, subtitulo: legendaDoDisco(discoComMenu), capas: discoComMenu.artworkUrl ? [discoComMenu.artworkUrl] : [] } : null}
      actions={discoComMenu ? menuDoLancamento(discoComMenu, { semRede: offline, temArtista: false, guardado: albunsGuardados.has(discoComMenu.id), partilhar: true })
        .filter((a) => !a.motivo)
        .map((a) => ({ icon: a.icone as any, label: a.rotulo, onPress: () => fazerNoDisco(discoComMenu, a.id) })) : []}
    />

    <ShareFriendSheet
      visible={!!discoAPartilhar}
      itemType="album"
      item={discoAPartilhar ? {
        id: discoAPartilhar.id, titulo: discoAPartilhar.title, artista: type === 'artist' ? name : null,
        capa: discoAPartilhar.artworkUrl, tipo: discoAPartilhar.tipo ?? null, ano: discoAPartilhar.ano ?? null,
      } : null}
      onClose={() => setDiscoAPartilhar(null)}
    />

    <YtPlaylistRecommendationSheet
      visible={!!selectedYtPlaylistId}
      playlistId={selectedYtPlaylistId}
      playlistTitle={selectedYtPlaylistTitle}
      playlistArtwork={selectedYtPlaylistArtwork}
      album={albumAberto}
      onClose={() => {
        setSelectedYtPlaylistId(null);
        setSelectedYtPlaylistTitle(null);
        setSelectedYtPlaylistArtwork(null);
      }}
    />
  </>;

  if (type === 'artist') {
    const topo = { nome: name, foto: editor.foto, editor, aoEscolherFoto: podeEscolherFoto ? escolherFoto : undefined, fas, tuas, accoes, aoMedirNome: setFimDoNome };
    return (
      // O nome grande da capa dá lugar ao pequeno na barra de cima (3/10).
      <Screen encolhe={cab} tituloCompacto={{ texto: name, aparecerEm: passaONome }} corDaBarra={corDoArtista} fimDoPano={comPano ? lugares.medidas.fim : null} onBack={voltar} topLeft={barraDoArtista}>
        <Animated.ScrollView ref={rolo} scrollEnabled={!editor.aEditar} onScroll={cab.onScroll} scrollEventThrottle={cab.scrollEventThrottle} showsVerticalScrollIndicator={false}
          onScrollEndDrag={verSeOPassou} onMomentumScrollEnd={verSeOPassou}
          // A página começa na foto, por baixo da barra (que flutua sobre ela).
          contentContainerStyle={{ paddingBottom: bottomPad }}>
          {comPano ? <><MarcaDoPano grupo={grupoDoPano} /><CapaDoArtistaEmPano {...topo} lugares={lugares} comVoo={comVoo} /></> : <>
            <FundoDaCorDoArtista foto={capaDoArtista} altura={alturaDaCapaDoArtista(width)} />
            <CapaDoArtista {...topo} aEsperar={!decidida && !escolhida}
              subirNome={editor.aEditar && topoDoPainel ? Math.max(0, fimDoNome - topoDoPainel) : 0} />
          </>}

          {/* As secções entram em cascata quando a foto pousa (3/12, o resto do item 3 do plano de 25/11). */}
          <LinhaEmCascata indice={0}>
            {/* "Songs" e a ordem na mesma linha (3/12, G4, variante A de docs/artista-ordem-ios-maquete.html):
                "Top Songs" com Newest escolhido dizia uma coisa e mostrava outra. É a mesma ordem da folha. */}
            <CabecalhoDaSeccao titulo="Songs" aoCarregar={!waiting && musicas.length ? () => { hapticSelection(); setVerTodas(true); } : undefined}
              direita={mostrarOrdem ? <SeletorDeTexto tamanho="pequeno" rotulo="Sort" opcoes={OPCOES_DA_ORDEM} valor={ordem} aoEscolher={escolherOrdem} /> : undefined} />
          </LinhaEmCascata>
          <LinhaEmCascata indice={1}>
            {waiting ? <SkeletonDeFaixas linhas={4} />
              : !musicas.length && (pesquisaFalhou || falhou) ? <FalhaAoCarregar titulo="Couldn't load this artist" frase="Check your connection and try again." aoTentar={tentarOutraVez} />
              : !musicas.length ? <EmptyState icon="musical-notes-outline" title={FRASES_DOS_ESTADOS.artistaSemMusicas.titulo} subtitle={FRASES_DOS_ESTADOS.artistaSemMusicas.corpo} />
              // Sem discografia (um artista sem página no catálogo de música), a
              // página acabava nas Top Songs (23/10, Dave Blunts): as músicas
              // vão todas, numa lista, em vez de doze numa grelha.
              : semDiscografia ? musicas.map((t) => <React.Fragment key={`${t.source}:${t.sourceId}`}>{linhaDaGrelha(t)}</React.Fragment>)
              : <GrelhaDeMusicas musicas={musicasAVista(musicas, false, MUSICAS_NA_GRELHA)} renderLinha={linhaDaGrelha} voltaAoInicio={ordem} />}
          </LinhaEmCascata>

          {pagina?.maisRecente ? <LinhaEmCascata indice={2}><LancamentoEmDestaque album={pagina.maisRecente} aoAbrir={abrirDisco} aoSegurar={setDiscoComMenu} /></LinhaEmCascata> : null}
          {!canalRespondeu ? <LinhaEmCascata indice={3}><SkeletonDePrateleira /></LinhaEmCascata> : <>
            <LinhaEmCascata indice={3}><DiscosDoArtista titulo="Albums" discos={discos.albuns} aoAbrir={abrirDisco} aoSegurar={setDiscoComMenu} /></LinhaEmCascata>
            <LinhaEmCascata indice={4}><DiscosDoArtista titulo="Singles & EPs" discos={discos.singles} aoAbrir={abrirDisco} aoSegurar={setDiscoComMenu} lado={136} /></LinhaEmCascata>
          </>}
          <LinhaEmCascata indice={5}><ParecidosDoArtista nomes={vizinhanca.parecidos} aoAbrir={(n, f) => navigation.push('LibraryGroup', { type: 'artist', name: n, capa: f })} /></LinhaEmCascata>
          {fas ? <LinhaEmCascata indice={6}><SobreOArtista foto={capaDoArtista} fas={fas} numeros={numerosDoArtista} /></LinhaEmCascata> : null}
        </Animated.ScrollView>
        {comPano ? <PanoDoArtista grupo={grupoDoPano} lugares={lugares} foto={editor.foto} decidida={decidida || !!escolhida || editor.aEditar} ativo={emFoco} aoFalhar={() => setPanoFalhou(true)} /> : null}

        {podeEscolherFoto || editor.aEditar ? <PainelDaFoto editor={editor} aoMedirTopo={setTopoDoPainel} acima={bottomPad - 12} original={escolhida && fotoDoHeroi && !fotoDoHeroi.deVideo ? fotoDoHeroi.url : null}
          sugestoes={imagens.sugestoes.length ? imagens.sugestoes : editor.escolhido && !editor.fotoDaConta ? [editor.escolhido] : []} /> : null}
        {folhas}
        <MusicasDoArtistaSheet
          visible={verTodas}
          onClose={() => setVerTodas(false)}
          musicas={musicas}
          ordem={ordem}
          mostrarOrdem={mostrarOrdem}
          aoMudarOrdem={escolherOrdem}
          detalhe={detalheDe}
          aoTocar={tocarDaPagina}
          origem={origemDaPagina}
          aoTocarTudo={(baralhar) => void tocarLista(musicas, baralhar || shuffleLigado, shuffleInteligente, { tipo: 'artista', nome: name })}
          aoMudarBiblioteca={load}
        />
      </Screen>
    );
  }

  // O álbum da biblioteca: a cabeça das playlists (23/12, auditoria M4; era um "Play all" sem capa), e a lista das tuas.
  const capaDoAlbum = tracks.find((t) => t.artworkUrl)?.artworkUrl ?? route.params.capa ?? null;
  return (
    <Screen encolhe={cab} tituloCompacto={{ texto: name, aparecerEm: fimDoNome }} onBack={voltar}>
      <Animated.FlatList data={waiting ? [] : tracksDaAba}
        onScroll={cab.onScroll} scrollEventThrottle={cab.scrollEventThrottle} scrollIndicatorInsets={{ top: cab.espaco }} keyExtractor={(item) => `${item.source}:${item.sourceId}`}
        ListHeaderComponent={<CabecalhoDaPlaylist nome={name} artworks={capaDoAlbum ? [capaDoAlbum] : []} faixas={tracks.length} duracaoSegundos={null}
          meta={metaDoAlbum(tracks.length, loading)} aoMedirNome={setFimDoNome}
          accoes={<>
            <PlayDeMetal lado={60} label={`Play ${name}`} desligado={!tracksDaAba.length}
              onPress={() => void tocarLista(tracksDaAba, shuffleLigado, shuffleInteligente, origemDaPagina)} />
            <BotaoDeShuffle ligado={shuffleLigado} inteligente={shuffleInteligente} onPress={() => { hapticSelection(); alternarShuffle(); }} />
          </>} />}
        initialNumToRender={12} windowSize={7}
        contentContainerStyle={{ paddingTop: cab.espaco, paddingBottom: bottomPad }}
        ListEmptyComponent={waiting || (semMusicas && !discoProcurado) ? <SkeletonDeFaixas linhas={6} />
          : falhou ? <FalhaAoCarregar titulo="Couldn't load this album" aoTentar={tentarOutraVez} />
          : <EmptyState icon="albums-outline" title="Nothing here" subtitle="None of this album's songs are in your library." />}
        renderItem={({ item, index }) => <LinhaEmCascata indice={index}><TrackRow track={item} acompanharATocar
          onPress={() => tocarMusica(item, tracksDaAba, true, undefined, origemDaPagina)} onAction={() => setActionTrack(item)} /></LinhaEmCascata>}
      />
      {folhas}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // A barra de cima do artista: voltar à esquerda; o Play pequeno (ao rolar) e o coração à direita.
  barra: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
