import { useDestinos } from '../navigation/destinos';
import { useNotificationOverlay } from '../hooks/useNotificationOverlay';
import { ListaAnimada } from '../components/ListaAnimada';
import { menuDaPlaylist } from '../lib/menuDaPlaylist';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { ordenarFaixas } from '../lib/ordenacao';
import { albumDaFaixa, garantirCatalogo, useCatalogoDeFaixas } from '../state/catalogoDeFaixas';
import { avisarRemocao, avisarErro, avisarFeito, avisarInfo, contarMusicas } from '../lib/avisoDeRemocao';
import { useOfflineMode } from '../hooks/useOfflineMode';
import { faixasDaPlaylistSemRede } from '../api/playlistSnapshot';
import {
  cancelarDownloadDaLista, descarregarLista, podeDescarregar, situacaoDoDownloadDe, tirarDownloadsDaLista,
  tocaSemRede, usarDadosMoveisNaLista, useDownloadDaLista, useRevisaoDosDownloads,
} from '../lib/descarregarFaixa';
import {
  contarDaLista, downloadDaLista, TEXTO_DO_LOTE_PARADO, textoDoDescarregado, textoDoProgresso, textoDoTamanho,
} from '../lib/downloadDaLista';
import {
  chaveDoDownloadDaPlaylist, deixarDeManter, juntarAsNovas, limiteQuePede, manterDescarregada, subirOLimite, usePlaylistsNoAparelho,
} from '../state/playlistsNoAparelho';
import { FolhaDoDownload, type EscolhaDoDownload } from '../components/FolhaDoDownload';
import { useAudioCache } from '../lib/youtubeCache';
import { tocaveisSemRede } from '../lib/playlistsSemRede';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import React, { useCallback, useId, useState, useEffect, useMemo, useRef } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLibrary } from '../api/library';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { estaMarcada, mexer, mudancasDaEscolha, type Mexidas } from '../lib/escolhaDeFaixas';
import {
  addTracksToPlaylist,
  deletePlaylist,
  getPlaylistTracks,
  getPlaylistDetails,
  listPlaylists,
  mergePlaylists,
  removeTrackFromPlaylist,
  reporNaPlaylist,
  reporVariasNaPlaylist,
  tirarDaPlaylist as tirarLinhaDaPlaylist,
  tirarVariasDaPlaylist,
  renamePlaylist,
  setPlaylistOrder,
  copiasGuardadas,
  savePlaylistCopy,
  lerPessoasDaPlaylist,
  quemPosNaPlaylist,
  relerPlaylist,
  sairDaPlaylist,
} from '../api/playlists';
import { usePlaylistAoVivo } from '../hooks/usePlaylistAoVivo';
import { usePessoasComCaras } from '../hooks/usePessoasComCaras';
import { usePuxarParaAtualizar } from '../components/PuxarParaAtualizar';
import { eColaborativa, papelNaPlaylist, podeMexerNasFaixas, quemPos, type PessoaDaPlaylist } from '../lib/playlistColaborativa';
import { CarasDaPlaylist, PessoasDaPlaylist } from '../components/PessoasDaPlaylist';
import { usePlaylists } from '../state/playlists';
import { mudarCapaDaPlaylist, situacaoDaCapa, tirarCapaDaPlaylist } from '../state/capasDasPlaylists';
import { capaEscolhida } from '../lib/capasDasPlaylists';
import { estadoDoGuardar, mensagemDeFalhaAoGuardar } from '../lib/guardarPlaylist';
import { BottomSheet } from '../components/BottomSheet';
import { MarcaDoPano, PanoDaPlaylist, TEM_PANO_NA_PAGINA, useLugaresDaPagina } from '../components/PanoDaPagina';
import { ENROLADO } from '../lib/panoDoPerfil';
import { useSemSalto } from '../components/Revelar';
import { CabecalhoDaPlaylist } from '../components/CabecalhoDaPlaylist';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { EmptyState } from '../components/EmptyState';

import { SkeletonDeFaixas } from '../components/Skeleton';
import { PillButton } from '../components/PillButton';
import { Input } from '../components/Input';
import { Screen, useCabecalhoQueEncolhe } from '../components/Screen';
import { TrackActionsSheet } from '../components/TrackActionsSheet';
import { TrackRow } from '../components/TrackRow';
import { ShareFriendSheet } from '../components/ShareFriendSheet';
import { hapticNotification, hapticSelection } from '../lib/haptics';
import { correspondeAPesquisa } from '../lib/searchText';
import { useTheme } from '../state/theme';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { usePlayer } from '../state/player';
import { useAuth } from '../state/auth';
import { BotaoDeShuffle } from '../components/Seda';
import { colors, MINI_PLAYER_HEIGHT, spacing, type, radii } from '../theme';
import { andamentoDaFaixa, ordenarPorAndamento } from '../lib/andamentoDaFaixa';
import { lerRitmos, ritmoGuardado } from '../lib/ritmoGuardado';
import { getOrdemDaPlaylist, setOrdemDaPlaylist, type OrdemDaPlaylist } from '../lib/prefs';
import type { Playlist, PlaylistTrack, Track } from '../types';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { ArtworkCollage } from '../components/ArtworkCollage';
import { AddToPlaylistSheet } from '../components/AddToPlaylistSheet';
import { BarraDasEscolhidas } from '../components/BarraDasEscolhidas';
import { LinhaArrastavel } from '../components/LinhaArrastavel';
import { DeslizarParaTirar } from '../components/DeslizarParaTirar';
import { BolaDeVidro, LADO_DE_CIMA } from '../components/BotoesDeVidro';
import { PlayDeMetal } from '../components/PlayDeMetal';
import { SimboloCentrado } from '../components/SimboloCentrado';
import { LinhaEmCascata, useVoltarDaPagina } from '../components/PaginaDoQuadrado';
import { dadosDoVoo } from '../state/vooDoQuadrado';
import { useArrastarLista } from '../hooks/useArrastarLista';
import {
  comecarRascunho, desfazerTirada, haAlgoParaGravar, moverNoRascunho, planoDeGravacao, tirarDoRascunho,
  type Rascunho,
} from '../lib/edicaoDaPlaylist';
import { useAlturaDosSeparadores } from '../state/doca';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { useConnectivity } from '../state/connectivity';
import { DentroDeUmModal, useModalDoRNAberto } from '../components/dentroDeUmModal';

import { useProcurarEmTudo } from '../hooks/useProcurarEmTudo';
import { FRASES_DOS_ESTADOS } from '../lib/frasesDosEstados';
import { atualizarDaOrigem, esquecerOrigem } from '../state/origemDasPlaylists';
import { acoesDaLinha, fraseDoMover } from '../lib/menuDaFaixa';
import { medirRolagem } from '../state/medicaoDaRolagem';

const medirAPlaylist = () => medirRolagem('Playlist');

type Props = NativeStackScreenProps<RootStackParamList, 'PlaylistDetail'>;

const SEM_ANDAMENTOS: ReadonlyMap<string, number> = new Map();

export function PlaylistDetailScreen({ route, navigation }: Props) {
  // Os vazios dizem para onde ir (25/11, item 14 do plano de melhorias).
  const { irPara } = useDestinos();
  const procurarEmTudo = useProcurarEmTudo();
  // Voltar encolhe até ao quadrado de onde abriu, se abriu por um (24/11).
  const voltar = useVoltarDaPagina();
  // A barra de cima flutua sobre a capa e mostra o nome pequeno quando o
  // grande passa por baixo dela (3/10, o modo herói do Screen).
  const cab = useCabecalhoQueEncolhe(true);
  const [fimDoNome, setFimDoNome] = useState(260);
  const { id } = route.params;
  // A conta do aparelho: sem rede a sessão pode não se renovar (16/10).
  const userId=useAuth(s=>s.session?.user.id??s.offlineUserId??undefined);
  // Sem rede (16/10, auditoria 29): abre com a última cópia, toca o que está
  // no iPhone, e o que muda a playlist ou precisa do servidor espera.
  const offline=useOfflineMode();
  const revisaoDoAudio=useAudioCache(s=>s.revision);
  useRevisaoDosDownloads();
  const [details,setDetails]=useState<{id:string;name:string;ownerId:string}|null>(null);
  // Playlists colaborativas (7/10): quem lá está, e quem pôs cada música.
  const [pessoas,setPessoas]=useState<PessoaDaPlaylist[]>([]);
  const [quemPosMapa,setQuemPosMapa]=useState<Map<string,string>>(()=>new Map());
  const [pessoasAbertas,setPessoasAbertas]=useState(!!route.params.pessoas);
  const [sairAberto,setSairAberto]=useState(false);
  const papel=details?.id===id?papelNaPlaylist({donoId:details.ownerId,eu:userId,pessoas}):'leitor';
  // Pôr, tirar e reordenar: o dono e quem colabora. O nome e apagar só o dono.
  const canEdit=podeMexerNasFaixas(papel)&&!offline;
  const souDono=papel==='dono';
  // O que se MOSTRA: as fotografias atuais (o servidor dá a coluna antiga).
  const pessoasVistas=usePessoasComCaras(pessoas);
  const [loadError,setLoadError]=useState('');
  const detailRequest=useRef(0);
  const insets = useSafeAreaInsets();
  // A barra dos separadores MEDIDA (auditoria 1.3), não um 49 à mão.
  const separadores = useAlturaDosSeparadores();
  // Tocar numa música: com "Start Radio from a song" é o Radio (ver `tocarMusica`).
  const tocarMusica = usePlayer((s) => s.tocarMusica);
  const tocarLista = usePlayer((s) => s.tocarLista);
  const inteligente = usePlayer((s) => s.shuffleInteligente);
  const ligado = usePlayer((s) => s.shuffle);
  const alternarShuffle = usePlayer((s) => s.toggleShuffle);

  const [name, setName] = useState(route.params.name);
  const [tracks, setTracks] = useState<PlaylistTrack[]>([]);
  const [loading, setLoading] = useState(true);
  /**
   * A edição (28/9): o nome, a ordem e o que sai, num rascunho até ao Save.
   * `null` = não se está a editar. Ver lib/edicaoDaPlaylist.ts.
   */
  const [rascunho, setRascunho] = useState<Rascunho<PlaylistTrack> | null>(null);
  const editMode = rascunho !== null;
  // Vindo do "Edit playlist" do toque longo nas Playlists: abre já a editar.
  const pedidoDeEdicao = useRef(!!route.params.editar);
  // A pesquisa vive numa lupa na barra de cima (28/9): sempre à mão numa
  // playlist longa, sem empurrar a capa para baixo.
  const [procurarAberto, setProcurarAberto] = useState(false);
  const [busy, setBusy] = useState(false);

  const [optionsOpen, setOptionsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [shareFriendOpen, setShareFriendOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeItems, setMergeItems] = useState<Playlist[]>([]);
  // A1 (28/11, análise do iPhone): com o leitor aberto por cima, esta página não
  // se vê, por isso fica no destino da cor (um redesenho por música) em vez de
  // redesenhar nos 10 passos da passagem, a meio do Eclipse.
  const theme = useTheme((s) => (usePlayer.getState().expanded ? s.destino : s.theme));

  // States for Add Tracks Modal
  const [addTracksOpen, setAddTracksOpen] = useState(false);
  useModalDoRNAberto(addTracksOpen);
  const notificationDismiss = useNotificationOverlay(addTracksOpen,() => setAddTracksOpen(false));
  const [libraryTracks, setLibraryTracks] = useState<Track[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [libraryFailed, setLibraryFailed] = useState(false);
  /** Só o que se tocou na folha, nunca "as marcadas" (lib/escolhaDeFaixas.ts). */
  const [mexidas, setMexidas] = useState<Mexidas>(new Map());
  const [addSearchQuery, setAddSearchQuery] = useState('');
  const [playlistSearchQuery, setPlaylistSearchQuery] = useState('');

  // States for Sorting
  const [sortOpen, setSortOpen] = useState(false);
  const [sortMode, setSortModeLocal] = useState<OrdemDaPlaylist>('default');
  // A ordem guardada chega depois do primeiro render -- vem do disco. Até lá
  // mostra-se a de origem, que é a da playlist e não uma invenção.
  useEffect(() => { void getOrdemDaPlaylist().then(setSortModeLocal); }, []);
  const setSortMode = (v: OrdemDaPlaylist) => {
    setSortModeLocal(v);
    void setOrdemDaPlaylist(v);
  };
  const [playCounts, setPlayCounts] = useState<Record<string, { count: number; lastPlayed: number }>>({});

  // State for specific track actions (...)
  const [actionTrack, setActionTrack] = useState<Track | null>(null);

  // Load play counts on mount for sorting
  useEffect(() => {
    AsyncStorage.getItem('playCounts:v1').then((raw: string | null) => {
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            setPlayCounts(parsed);
          }
        } catch {
          // ignore
        }
      }
    });
  }, []);

  // Load library tracks when add modal opens
  const lerBibliotecaParaJuntar = useCallback(() => {
    setLoadingLibrary(true);
    setLibraryFailed(false);
    lerFaixas(getLibrary)
      .then(setLibraryTracks)
      .catch(() => setLibraryFailed(true))
      .finally(() => setLoadingLibrary(false));
  }, []);
  // Só ao abrir (23/12): dependia também das faixas, e uma mudança feita por outra
  // pessoa na playlist apagava o que se estava a escolher.
  useEffect(() => {
    if (!addTracksOpen) return;
    setMexidas(new Map());
    setAddSearchQuery('');
    lerBibliotecaParaJuntar();
  }, [addTracksOpen, lerBibliotecaParaJuntar]);

  const naPlaylist = useMemo(() => new Set(tracks.map((t) => t.sourceId)), [tracks]);
  const toggleSelectTrack = (sourceId: string) => {
    setMexidas((antes) => mexer(antes, naPlaylist, sourceId));
    hapticSelection();
  };

  const saveSelectedTracks = async () => {
    setBusy(true);
    try {
      const { juntar: toAdd, tirar: toRemove } = mudancasDaEscolha(mexidas, libraryTracks, tracks);

      if (toAdd.length > 0) {
        await addTracksToPlaylist(id, toAdd);
      }
      for (const pt of toRemove) {
        await removeTrackFromPlaylist(id, pt.id);
      }

      hapticNotification();
      load();
      setAddTracksOpen(false);
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't update playlist songs."));
    } finally {
      setBusy(false);
    }
  };

  const filteredLibrary = useMemo(() => {
    return libraryTracks.filter((t) => correspondeAPesquisa(addSearchQuery, t.title, displayArtist(t)));
  }, [libraryTracks, addSearchQuery]);

  // Por álbum, os álbuns vêm do catálogo: pedem-se só quando se escolhe esta ordem.
  const versaoDoCatalogo = useCatalogoDeFaixas((s) => (sortMode === 'album' ? s.versao : 0));
  useEffect(() => { if (sortMode === 'album' && tracks.length) void garantirCatalogo(tracks).catch(() => {}); }, [sortMode, tracks]);
  // Por andamento (28/12): o que o AutoMix já mediu neste iPhone, lido uma vez ao escolher a
  // ordem (ou ao abrir a folha, que diz quantas se conhecem). Uma música medida entretanto só
  // entra da próxima vez: a lista não se rearruma sozinha enquanto se ouve.
  const [andamentos, setAndamentos] = useState<ReadonlyMap<string, number>>(SEM_ANDAMENTOS);
  const precisaDoAndamento = sortMode === 'tempo' || sortOpen;
  useEffect(() => {
    if (!precisaDoAndamento || !tracks.length) return;
    let vivo = true;
    void lerRitmos().then(() => {
      if (!vivo) return;
      const m = new Map<string, number>();
      for (const t of tracks) {
        const bpm = andamentoDaFaixa(ritmoGuardado(t.sourceId)).bpm;
        if (bpm) m.set(t.id, bpm);
      }
      setAndamentos(m);
    });
    return () => { vivo = false; };
  }, [precisaDoAndamento, tracks]);
  const sortedTracks = useMemo(() => {
    void versaoDoCatalogo;
    const getPlayKey = (t: Track) => `${t.source}:${t.sourceId}`;
    switch (sortMode) {
      case 'title':
        return ordenarFaixas(tracks, 'title', { titulo: (t) => tituloDaFaixa(t) });
      case 'recent':
        return [...tracks].sort((a, b) => b.position - a.position);
      case 'played_recent':
        return [...tracks].sort((a, b) => {
          const aTime = playCounts[getPlayKey(a)]?.lastPlayed ?? 0;
          const bTime = playCounts[getPlayKey(b)]?.lastPlayed ?? 0;
          return bTime - aTime;
        });
      case 'played_most':
        return [...tracks].sort((a, b) => {
          const aCount = playCounts[getPlayKey(a)]?.count ?? 0;
          const bCount = playCounts[getPlayKey(b)]?.count ?? 0;
          return bCount - aCount;
        });
      case 'duration':
        return [...tracks].sort((a, b) => (a.durationSeconds ?? 0) - (b.durationSeconds ?? 0));
      case 'album':
        // Por álbum (7/12): cada álbum junto, pela ordem da playlist; sem álbum, no fim.
        return ordenarFaixas([...tracks].sort((a, b) => a.position - b.position), 'album', { artista: (t) => displayArtist(t), album: albumDaFaixa });
      case 'tempo':
        return ordenarPorAndamento([...tracks].sort((a, b) => a.position - b.position), (t) => andamentos.get(t.id));
      default:
        return [...tracks].sort((a, b) => a.position - b.position);
    }
  }, [tracks, sortMode, playCounts, versaoDoCatalogo, andamentos]);

  const visibleTracks = useMemo(
    () => sortedTracks.filter((t) => correspondeAPesquisa(playlistSearchQuery, t.title, displayArtist(t))),
    [sortedTracks, playlistSearchQuery],
  );

  // Estável (27/9): a linha recebe a faixa, e o `React.memo` do TrackRow deixa
  // de se desfazer a cada render. Quem acende a que toca é a própria linha.
  // De onde vem a lista: o "Jump back in" da Home volta aqui (lib/recentes.ts).
  const origem = useMemo(() => ({ tipo: 'playlist' as const, nome: name, id }), [name, id]);
  // Sem rede, a fila é só o que está no iPhone, pela ordem (16/10).
  const filaTocavel = useMemo(
    () => tocaveisSemRede(visibleTracks, offline, tocaSemRede),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a revisão diz que o disco mudou
    [visibleTracks, offline, revisaoDoAudio],
  );
  // A fila de quem toca numa música: a playlist inteira, mesmo com a lupa a cortar a lista
  // (28/12, o João: a música achada acabava e a app parava, sem nada a seguir).
  const filaDaPlaylist = useMemo(
    () => tocaveisSemRede(sortedTracks, offline, tocaSemRede),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a revisão diz que o disco mudou
    [sortedTracks, offline, revisaoDoAudio],
  );
  /** As músicas marcadas (24/12, "Select songs" no •••). `null` = não se está a escolher. */
  const [escolhidas, setEscolhidas] = useState<ReadonlySet<string> | null>(null);
  const [juntarEscolhidas, setJuntarEscolhidas] = useState(false);
  const aEscolher = escolhidas !== null;
  const acabarDeEscolher = useCallback(() => setEscolhidas(null), []);
  // Sem rede não há nada a fazer com elas.
  useEffect(() => { if (offline) { setEscolhidas(null); setJuntarEscolhidas(false); } }, [offline]);
  /** Só as que ainda cá estão, pela ordem à vista: alguém pode ter tirado uma entretanto. */
  const faixasEscolhidas = useMemo(
    () => (escolhidas ? sortedTracks.filter((t) => escolhidas.has(t.id)) : []), [escolhidas, sortedTracks]);

  const aoTocarNaLinha = useCallback((item: Track) => {
    if (aEscolher) {
      const alvo = item.id;
      if (alvo) setEscolhidas((antes) => {
        const novas = new Set(antes);
        if (!novas.delete(alvo)) novas.add(alvo);
        return novas;
      });
      return;
    }
    // A que não está no iPhone não toca: diz porquê.
    if (offline && !tocaSemRede(item)) {
      hapticSelection();
      avisarInfo('Not on this iPhone', 'This song needs an internet connection.');
      return;
    }
    tocarMusica(item, filaDaPlaylist, true, undefined, origem);
  }, [aEscolher, tocarMusica, filaDaPlaylist, origem, offline]);

  const desenharLinha = useCallback(({ item, index }: { item: PlaylistTrack; index: number }) => {
    // Sem rede, a que não está no iPhone fica no lugar dela, apagada
    // como no Up next, e tocar-lhe diz porquê (16/10, variante A de
    // docs/playlists-sem-rede.html).
    const fora = offline && !tocaSemRede(item);
    const bpm = sortMode === 'tempo' ? andamentos.get(item.id) : undefined;
    const linha = (
      <TrackRow
        track={item}
        contextLabel={bpm ? `${bpm} BPM` : undefined}
        acompanharATocar={!aEscolher}
        selectMode={aEscolher}
        selected={!!escolhidas?.has(item.id)}
        onPress={aoTocarNaLinha}
        onAction={setActionTrack}
        quemPos={quemPos(quemPosMapa.get(item.id), pessoasVistas)}
      />
    );
    // A cascata quando a capa pousa (25/11): só se a página abriu pelo quadrado.
    return <LinhaEmCascata indice={index}>{fora ? <View style={{ opacity: 0.4 }}>{linha}</View> : linha}</LinhaEmCascata>;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as linhas apagadas dependem do que está no disco
  }, [offline, revisaoDoAudio, aEscolher, escolhidas, aoTocarNaLinha, quemPosMapa, pessoasVistas, sortMode, andamentos]);

  /**
   * O "Remove from this playlist" do menu: tira logo, sem pergunta, e o aviso
   * deixa desfazer (3/10) -- a música volta à mesma posição e à mesma data.
   */
  const tirarDaPlaylist = useCallback((track: Track) => {
    const indice = tracks.findIndex((t) => t.source === track.source && t.sourceId === track.sourceId);
    const linha = tracks[indice];
    if (!linha) return;
    setTracks((atual) => atual.filter((t) => t.id !== linha.id));
    void tirarLinhaDaPlaylist(id, linha.id).then((tirada) => {
      avisarRemocao({
        texto: 'Removed from playlist',
        detalhe: tituloDaFaixa(linha),
        desfazer: tirada ? async () => {
          await reporNaPlaylist(tirada);
          setTracks((atual) => atual.some((t) => t.id === linha.id)
            ? atual : [...atual.slice(0, indice), linha, ...atual.slice(indice)]);
        } : undefined,
      });
    }).catch((e: any) => {
      // Não saiu: volta à lista.
      setTracks((atual) => atual.some((t) => t.id === linha.id)
        ? atual : [...atual.slice(0, indice), linha, ...atual.slice(indice)]);
      avisarErro(mensagemDeErro(e, "Couldn't remove the song."));
    });
  }, [tracks, id]);

  /** As escolhidas, de uma vez: saem no toque, e o "Undo" põe-nas nos mesmos lugares. */
  const tirarEscolhidas = async () => {
    const linhas = faixasEscolhidas;
    if (!linhas.length) return;
    const saem = new Set(linhas.map((t) => t.id));
    const repor = () => setTracks((atual) => {
      const la = new Set(atual.map((t) => t.id));
      return [...atual, ...linhas.filter((t) => !la.has(t.id))].sort((a, b) => a.position - b.position);
    });
    setEscolhidas(null);
    setTracks((atual) => atual.filter((t) => !saem.has(t.id)));
    try {
      const tiradas = await tirarVariasDaPlaylist(id, [...saem]);
      // A grelha das Playlists mostra a contagem e as capas.
      void usePlaylists.getState().carregar(true);
      avisarRemocao({
        texto: `Removed ${contarMusicas(linhas.length)}`,
        detalhe: name,
        desfazer: async () => {
          await reporVariasNaPlaylist(tiradas);
          repor();
          void usePlaylists.getState().carregar(true);
        },
      });
    } catch (e: any) {
      // Não saíram (ou nem todas): voltam, e a releitura diz quais ficaram.
      repor();
      void load({ silencioso: true });
      avisarErro(mensagemDeErro(e, "Couldn't remove songs."));
    }
  };

  // `silencioso` (7/10): reler por baixo do que está à vista -- um aviso de
  // que alguém mexeu, ou o puxar para atualizar. Sem esqueleto, e uma falha
  // deixa a lista onde estava.
  const load = useCallback(async (opcoes?: { silencioso?: boolean }) => {
    let silencioso=!!opcoes?.silencioso;
    const token=++detailRequest.current;
    // Uma playlist PRÓPRIA abre com a cópia que está no iPhone (8/12, o plano da
    // fluidez): o Spotify mostra a lista no primeiro fotograma, e aqui era um
    // esqueleto à espera de três pedidos ao Supabase. É a cópia que serve sem rede
    // (em memória depois da primeira leitura); com rede, relê-se logo por baixo
    // dela, pela revisão (`getPlaylistTracks`, um pedido pequeno se nada mudou).
    let daCopia=false;
    if(!silencioso&&userId){
      const faixas=await faixasDaPlaylistSemRede(userId,id);
      if(token!==detailRequest.current)return;
      if(faixas){
        const daLista=usePlaylists.getState().items.find(p=>p.id===id);
        setDetails((d)=>d?.id===id?d:{id,name:daLista?.name??route.params.name,ownerId:userId});
        setName(daLista?.name??route.params.name);setTracks(faixas);setLoadError('');setLoading(false);
        if(offline){setPessoas([]);setQuemPosMapa(new Map());return;}
        silencioso=true;daCopia=true;
      }
    }
    if(!silencioso){setLoading(true);setLoadError('');}
    if(offline){
      // A cópia das playlists próprias (api/playlistSnapshot.ts), com a idade
      // que tiver. A de um amigo não está lá: essa precisa da rede.
      const faixas=userId?await faixasDaPlaylistSemRede(userId,id):null;
      if(token!==detailRequest.current)return;
      if(faixas){
        const daLista=usePlaylists.getState().items.find(p=>p.id===id);
        setDetails({id,name:daLista?.name??route.params.name,ownerId:userId!});
        setName(daLista?.name??route.params.name);setTracks(faixas);setPessoas([]);setQuemPosMapa(new Map());setLoadError('');
      }else if(!silencioso){setDetails(null);setTracks([]);setLoadError('This playlist needs an internet connection.');}
      if(!silencioso)setLoading(false);
      return;
    }
    try {
      const [info,rows,quem]=await Promise.all([getPlaylistDetails(id),silencioso&&!daCopia?relerPlaylist(id):getPlaylistTracks(id),lerPessoasDaPlaylist(id).catch(()=>[] as PessoaDaPlaylist[])]);
      if(token!==detailRequest.current)return;
      setDetails(info);setName(info.name);setTracks(rows);setPessoas(quem);
      // As caras de quem pôs só numa playlist com colaboradores: uma ida a mais, e só aí.
      if(eColaborativa(quem))void quemPosNaPlaylist(id).then(m=>{if(token===detailRequest.current)setQuemPosMapa(m);});
      else setQuemPosMapa(new Map());
    } catch(e:any) {
      if(token!==detailRequest.current||silencioso)return;
      setDetails(null);setTracks([]);setLoadError(mensagemDeErro(e, "Couldn't load this playlist."));
    } finally {
      if(token===detailRequest.current&&!silencioso)setLoading(false);
    }
  }, [id, offline, userId]);

  // Uma playlist importada de um link atualiza-se sozinha ao abrir, no máximo
  // uma vez por dia (9/11, `state/origemDasPlaylists.ts`). As outras: nada.
  useEffect(() => { void atualizarDaOrigem(id, name, () => void load({ silencioso: true })); }, [id]);

  // Alguém mexeu (7/10): relê-se por baixo. A editar não -- o rascunho é teu, e
  // o Save ou o Cancel releem a seguir.
  const aEditar=useRef(false);
  const releituraPendente=useRef(false);
  usePlaylistAoVivo(id,eColaborativa(pessoas),userId,()=>{
    if(aEditar.current){releituraPendente.current=true;return;}
    void load({silencioso:true});
  });

  /**
   * Guardar a playlist de outra pessoa (a que chegou pelo chat, 14/9): fica uma
   * cópia tua. Ver lib/guardarPlaylist.ts -- a mesma regra do PC.
   */
  const [copias,setCopias]=useState<Set<string>|null>(null);
  const [aGuardar,setAGuardar]=useState(false);
  const donoCarregado=details?.id===id?details.ownerId:null;
  useEffect(()=>{
    if(!donoCarregado||!userId||donoCarregado===userId){setCopias(null);return;}
    let vivo=true;
    void copiasGuardadas().then(c=>{if(vivo)setCopias(c);}).catch(()=>{if(vivo)setCopias(new Set());});
    return()=>{vivo=false;};
  },[id,donoCarregado,userId]);
  // Quem colabora já a tem nas Playlists: guardar uma cópia não faz sentido.
  const estadoGuardar=papel==='colaborador'?'escondido':estadoDoGuardar({id,donoId:donoCarregado,eu:userId,copias});
  const guardar=async()=>{
    if(aGuardar)return;
    setAGuardar(true);
    try{
      // Guardar outra vez devolve a cópia que já existe: é assim que o "Open
      // copy" sabe para onde ir.
      const copia=await savePlaylistCopy(id);
      const jaTinha=estadoGuardar==='abrir-copia';
      setCopias(c=>new Set([...(c??[]),id]));
      void usePlaylists.getState().carregar(true);
      if(jaTinha)navigation.push('PlaylistDetail',{id:copia,name:`${name} (Shared)`});
      else hapticNotification();
    }catch(e:any){avisarErro(mensagemDeFalhaAoGuardar(e));}
    finally{setAGuardar(false);}
  };

  // Também quando a rede vai ou volta (o `load` muda com ela): com a lista à
  // vista, relê-se por baixo dela, sem a trocar pelo "a carregar".
  const temFaixas=useRef(false);
  temFaixas.current=tracks.length>0;
  useFocusEffect(
    useCallback(() => {
      if (!editMode) load(temFaixas.current ? { silencioso: true } : undefined);
      return()=>{detailRequest.current++;};
    }, [load, editMode])
  );

  // ---- Editar (28/9): o nome e a ordem num só sítio, com o gesto da fila ----

  const abrirEdicao = () => {
    if (!canEdit) return;
    hapticSelection();
    // A ordem que se edita é a da playlist: com outra ordenação à vista, o que
    // se arrasta não seria o que se grava.
    setSortMode('default');
    setPlaylistSearchQuery('');
    setProcurarAberto(false);
    setEscolhidas(null);
    setRascunho(comecarRascunho(name, tracks));
  };

  // Vindo do toque longo nas Playlists: abre na edição quando a playlist chega.
  useEffect(() => {
    if (!pedidoDeEdicao.current || loading || details?.id !== id) return;
    pedidoDeEdicao.current = false;
    if (canEdit) abrirEdicao();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, details, id, canEdit]);

  aEditar.current = rascunho !== null;
  const depoisDeEditar = () => {
    if (!releituraPendente.current) return;
    releituraPendente.current = false;
    void load({ silencioso: true });
  };
  const cancelarEdicao = () => { hapticSelection(); setRascunho(null); depoisDeEditar(); };

  const recarregarPessoas = useCallback(() => {
    void lerPessoasDaPlaylist(id).then((quem) => {
      setPessoas(quem);
      void usePlaylists.getState().carregar(true);
      if (eColaborativa(quem)) void quemPosNaPlaylist(id).then(setQuemPosMapa);
    }).catch(() => {});
  }, [id]);
  /** Saí: a playlist deixa de ser minha de ver. */
  const depoisDeSair = useCallback(() => {
    usePlaylists.getState().aplicar((items) => items.filter((p) => p.id !== id));
    void usePlaylists.getState().carregar(true);
    navigation.goBack();
    avisarFeito('You left the playlist', name);
  }, [id, name, navigation]);
  const sair = async () => {
    setBusy(true);
    try { await sairDaPlaylist(id); setSairAberto(false); depoisDeSair(); }
    catch (e: any) { avisarErro(mensagemDeErro(e, "Couldn't leave this playlist.")); }
    finally { setBusy(false); }
  };

  const planoDaEdicao = rascunho ? planoDeGravacao(rascunho, name, tracks, (t) => t.id) : null;
  const podeGravar = !!planoDaEdicao && haAlgoParaGravar(planoDaEdicao) && !busy;

  /** Grava só o que mudou: o nome, as que saem e a ordem das que ficam. */
  const gravarEdicao = async () => {
    if (!rascunho || !planoDaEdicao) return;
    if (!haAlgoParaGravar(planoDaEdicao)) { setRascunho(null); return; }
    const plano = planoDaEdicao;
    setBusy(true);
    try {
      if (plano.nome) { await renamePlaylist(id, plano.nome); setName(plano.nome); }
      for (const idDaLinha of plano.tirar) await removeTrackFromPlaylist(id, idDaLinha);
      if (plano.ordem) await setPlaylistOrder(id, plano.ordem);
      hapticNotification();
      setTracks(rascunho.faixas);
      setRascunho(null);
      depoisDeEditar();
      // A grelha das Playlists mostra o nome, a contagem e as capas.
      void usePlaylists.getState().carregar(true);
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't save the playlist."));
      setRascunho(null);
      void load();
    } finally {
      setBusy(false);
    }
  };

  // O arrasto é o da fila (hooks/useArrastarLista): a pega ≡, o toque longo e
  // o deslize nas bordas. As chaves são as linhas da playlist, que são únicas.
  const chavesDaEdicao = useMemo(() => (rascunho ? rascunho.faixas.map((t) => t.id) : []), [rascunho]);
  const arrasto = useArrastarLista({
    chaves: chavesDaEdicao,
    aoReordenar: (de, para) => setRascunho((r) => (r ? moverNoRascunho(r, de, para) : r)),
  });
  const semAcao = useCallback(() => {}, []);

  const doDelete = async () => {
    setBusy(true);
    try {
      await deletePlaylist(id);
      void esquecerOrigem(id);
      setDeleteOpen(false);
      navigation.goBack();
      // Apagar não tem volta: já se confirmou, e o aviso só informa (3/10).
      avisarRemocao({ texto: 'Playlist deleted', detalhe: name });
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't delete."));
    } finally {
      setBusy(false);
    }
  };

  const abrirMerge = async () => {
    setOptionsOpen(false);
    setMergeOpen(true);
    try { setMergeItems((await listPlaylists()).filter((playlist) => playlist.id !== id)); }
    catch (e: any) { setMergeOpen(false); avisarErro(mensagemDeErro(e, "Couldn't load your playlists.")); }
  };

  const fazerMerge = async (source: Playlist) => {
    setBusy(true);
    try {
      const resultado = await mergePlaylists(id, source.id);
      setMergeOpen(false);
      await load();
      hapticNotification();
      avisarFeito('Playlists merged', `${resultado.adicionadas} added · ${resultado.repetidas} already there. “${source.name}” was not changed.`);
    } catch (e: any) {
      avisarErro(mensagemDeErro(e, "Couldn't merge the playlists."));
    } finally { setBusy(false); }
  };

  const bottomPad = separadores + insets.bottom + MINI_PLAYER_HEIGHT + (aEscolher ? 80 : 32);
  // Puxar para atualizar (7/10): numa playlist colaborativa o que os outros
  // puseram vem já, sem sair e voltar.
  const puxar = usePuxarParaAtualizar(() => load({ silencioso: true }), cab.espaco);

  /** A capa escolhida (26/11), ou as quatro primeiras capas, para o mosaico -- como na grelha. */
  const daLista = usePlaylists((s) => s.items.find((p) => p.id === id));
  const capaPropria = capaEscolhida(daLista);
  /**
   * A página antes de a playlist chegar (27/11). O João: "a meio da animação de
   * abrir a playlist aparece o skeleton loading mal" -- a capa voava para uma
   * página só com linhas falsas no topo, e a capa, o nome e os botões só se
   * montavam quando o servidor respondia. A lista das Playlists (as minhas e
   * aquelas em que colaboro) já diz o nome, as capas e quantas tem; a de um amigo,
   * aberta pelo quadrado (a capa que voa, opção do Customise), traz as capas no
   * voo. Com isso a página abre inteira, e só as músicas esperam, em esqueleto, no
   * sítio delas. Sem nada disto (um link numa conversa), o esqueleto de sempre.
   * As próprias já nem isso: abrem com a cópia do iPhone (o `load`, 8/12).
   */
  const [capasDoVoo] = useState(() => dadosDoVoo(route.params.voo)?.capa?.capas ?? null);
  const previa = loading && tracks.length === 0 && (daLista ? daLista.trackCount > 0 : !!capasDoVoo);
  const capasDaPlaylist = React.useMemo(() => {
    if (capaPropria) return [capaPropria];
    if (previa) return [...(daLista?.artworks ?? capasDoVoo ?? [])];
    return tracks.map((t) => t.artworkUrl).filter((u): u is string => !!u).slice(0, 4);
  }, [tracks, capaPropria, previa, daLista?.artworks, capasDoVoo]);
  // O topo em seda, com a capa impressa (23/12, o João: "que a capa seja coberta pela seda"; `PanoDaPagina`).
  // A pesquisar e a editar enrola-se até à barra.
  const grupoDoPano = useId();
  const [panoFalhou, setPanoFalhou] = useState(false);
  const [panoAberto, setPanoAberto] = useState(false);
  const [topoEncolhido, setTopoEncolhido] = useState(false);
  const rolado = useRef(0);
  const guardarRolado = useCallback((e: { nativeEvent: { contentOffset: { y: number } } }) => { rolado.current = e.nativeEvent.contentOffset.y; }, []);
  const lugares = useLugaresDaPagina();
  const emFoco = useIsFocused();
  const comPano = TEM_PANO_NA_PAGINA && !panoFalhou && !loadError && (tracks.length > 0 || previa);
  useSemSalto(topoEncolhido);
  // A capa por trás da seda só serve à que voa do quadrado, para pousar. Sem voo não se mostra: via-se
  // antes de a seda descer (23/12, o João: "não quero que apareça"). Chega impressa na seda.
  const noPano = comPano ? {
    // O campo da pesquisa tem 48 e uma margem de cada lado.
    espaco: topoEncolhido ? lugares.medidas.fim + 76 : lugares.nomeY, capa: lugares.capa, tapada: panoAberto || procurarAberto || !capasDoVoo,
  } : null;
  const espacoDaLista = comPano ? 0 : cab.espaco;
  const topoDaBarra = comPano ? lugares.medidas.fim : cab.espaco;
  // Os botões de quem a pode mexer já na prévia: a lista diz se é minha ou se
  // colaboro, e a barra não muda quando a playlist chega.
  const podeMexerAVista = previa ? !!daLista && !offline : canEdit;
  /**
   * A soma das durações, e só quando se sabem TODAS.
   *
   * Uma soma feita com metade das faixas sem duração daria um número errado
   * com ar de exacto -- e o cabeçalho prefere não dizer nada a mentir.
   */
  const duracaoTotal = React.useMemo(() => {
    if (tracks.length === 0) return null;
    let total = 0;
    for (const t of tracks) {
      if (!t.durationSeconds || t.durationSeconds <= 0) return null;
      total += t.durationSeconds;
    }
    return total;
  }, [tracks]);

  /**
   * A playlist inteira para ouvir sem rede (15/11, pedido no Reddit: 403
   * musicas, uma a uma). O "⋯" pede-a, e a linha por baixo do cabecalho diz
   * quantas ja estao no iPhone. Conta-se a cada desenho: e um `in` e um
   * `isAudioCached` por musica, e o `useRevisaoDosDownloads` de cima ja faz
   * desenhar quando um download acaba.
   */
  const chaveDoDownload = chaveDoDownloadDaPlaylist(id);
  const loteDaLista = useDownloadDaLista(chaveDoDownload);
  const [tirarDownloadsAberto, setTirarDownloadsAberto] = useState(false);
  // As que se mantêm descarregadas (29/12, state/playlistsNoAparelho.ts).
  const mantida = usePlaylistsNoAparelho((s) => !!s.mantidas[id]);
  const semEspaco = usePlaylistsNoAparelho((s) => !!s.semEspaco[id]);
  const [folhaDoDownload, setFolhaDoDownload] = useState(false);
  // Com a página aberta, o que entra vê-se logo aqui (também o que outra pessoa junta).
  const asDaqui = details?.id === id && !offline;
  useEffect(() => { if (mantida && asDaqui) juntarAsNovas(id, tracks); }, [mantida, asDaqui, id, tracks]);
  const descarregaveis = useMemo(() => tracks.filter(podeDescarregar), [tracks]);
  const contaDoDownload = contarDaLista(descarregaveis.map(situacaoDoDownloadDe));
  const downloadDaPlaylist = loteDaLista.aCorrer ? 'a-descarregar' as const : downloadDaLista(contaDoDownload);
  const linhaDoDownload = loteDaLista.aCorrer
    ? textoDoProgresso(contaDoDownload, loteDaLista.espera)
    : loteDaLista.parouPorFalhas
      ? TEXTO_DO_LOTE_PARADO
      : semEspaco && !offline ? `Storage limit reached · ${contaDoDownload.descarregadas} of ${contaDoDownload.total}`
        : downloadDaPlaylist !== 'nenhum' && !offline ? textoDoDescarregado(contaDoDownload, mantida) : null;
  const faltam = descarregaveis.filter((t) => situacaoDoDownloadDe(t) !== 'descarregada');
  const manter = (limite: number | null) => {
    if (limite !== null) subirOLimite(limite);
    manterDescarregada(id, tracks, {
      // Pela lista também: sem rede, a página não sabe de quem é.
      propria: souDono || (!!daLista && !daLista.souColaborador), naLista: !!daLista || papel !== 'leitor',
    });
  };
  const pedirDownloadDaLista = async (e: EscolhaDoDownload) => {
    if (e.manter) manter(e.limite);
    else {
      if (mantida) await deixarDeManter(id);
      descarregarLista(chaveDoDownload, tracks);
    }
    if (faltam.length && useConnectivity.getState().dadosMoveis) {
      avisarInfo('Waiting for Wi-Fi', `${faltam.length} songs, ${textoDoTamanho(faltam.map((t) => t.durationSeconds))}. Tap "Use mobile data" to start now.`);
    }
  };

  const pararDeManter = async () => {
    await deixarDeManter(id);
    avisarFeito('No longer kept downloaded', 'The songs already here stay');
  };

  /**
   * O topo da pagina passa a ANDAR COM A LISTA.
   *
   * Estava fixo por cima dela: a capa, o play, a barra de ferramentas e a
   * pesquisa ocupavam quase o ecra todo e sobrava uma janela de quatro
   * musicas, que rolava dentro desse resto. Numa playlist de 1927 faixas isso
   * e uma frincha.
   *
   * Entra como ELEMENTO e nao como funcao. `ListHeaderComponent={() => ...}`
   * cria um tipo de componente novo a cada render, o que faz o FlatList
   * REMONTAR o cabecalho -- e um `TextInput` la dentro perderia o foco a cada
   * tecla. Com um elemento, o React reconcilia e nada remonta.
   *
   * A caixa de pesquisa fica de fora, encostada ao topo: procurar dentro de
   * uma playlist longa e o caso em que MENOS se quer ter de rolar ate acima
   * para chegar ao campo.
   */
  const cabecalhoDaLista = (tracks.length > 0 || previa) && !editMode ? (
        <>
          {comPano ? <MarcaDoPano grupo={grupoDoPano} /> : null}
          <CabecalhoDaPlaylist
            noPano={noPano}
            aoMedirNome={setFimDoNome}
            nome={name}
            artworks={capasDaPlaylist}
            faixas={previa ? daLista?.trackCount ?? 0 : tracks.length}
            duracaoSegundos={duracaoTotal}
            // A de um amigo, na prévia: ainda não se sabe quantas tem, e a linha guarda o lugar.
            meta={previa && !daLista ? '\u00a0' : undefined}
            previa={previa}
          />
          {/* Estas duas contam as músicas: só quando elas chegam. */}
          {offline && !previa ? (
            <View style={styles.semRede}>
              <Ionicons name="cloud-offline-outline" size={15} color={colors.textSecondary} />
              <Text style={type.caption}>{`Offline · ${filaTocavel.length} of ${visibleTracks.length} on this iPhone`}</Text>
            </View>
          ) : null}
          {linhaDoDownload && !previa ? (
            <View style={styles.semRede}>
              <Ionicons
                name={loteDaLista.aCorrer ? 'arrow-down-circle-outline' : loteDaLista.parouPorFalhas || semEspaco ? 'alert-circle-outline' : 'checkmark-circle'}
                size={15}
                color={downloadDaPlaylist === 'completo' && !loteDaLista.aCorrer ? theme.color : colors.textSecondary}
              />
              <Text style={type.caption}>{linhaDoDownload}</Text>
              {loteDaLista.aCorrer && loteDaLista.espera === 'wifi' ? (
                <Pressable hitSlop={13} onPress={() => usarDadosMoveisNaLista(chaveDoDownload)}>
                  <Text style={[type.caption, { color: theme.color, fontWeight: '600' }]}>Use mobile data</Text>
                </Pressable>
              ) : semEspaco && !loteDaLista.aCorrer && !loteDaLista.parouPorFalhas ? (
                <Pressable hitSlop={13} onPress={() => setFolhaDoDownload(true)}>
                  <Text style={[type.caption, { color: theme.color, fontWeight: '600' }]}>Raise limit</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {eColaborativa(pessoas) ? (
            <View style={{ alignItems: 'center', paddingHorizontal: spacing.lg, marginTop: -spacing.sm, marginBottom: spacing.sm }}>
              <CarasDaPlaylist pessoas={pessoasVistas} onPress={() => setPessoasAbertas(true)} />
            </View>
          ) : null}
          <View style={styles.actionRow}>
            {/* O play de metal (24/11), como todos os da app. Sem rótulo: um
                triângulo num disco não precisa de dizer "Play". */}
            {/* Na prévia não se apaga: as músicas estão a chegar, e um play a
                acender quando chegam via-se como um refrescar. */}
            <PlayDeMetal lado={60} label={`Play ${name}`} desligado={!previa && filaTocavel.length === 0}
              onPress={() => { if (!previa) void tocarLista(filaTocavel, ligado, inteligente, origem); }} />

            <BotaoDeShuffle ligado={ligado} inteligente={inteligente} onPress={() => { hapticSelection(); alternarShuffle(); }} />
          </View>

          {/* A barra de ações (20/12, auditoria de design): os ícones todos a 20 e os
              rótulos numa só cor. Eram 22, 20, 19, 18 e 16, com o Add songs e o
              Save na cor da playlist e o resto a cinzento: o Edit subia 3 pt e a
              barra tinha uma hierarquia que ninguém escolheu. */}
          <View style={styles.playlistToolbar}>
            {podeMexerAVista&&<Pressable hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }}
              style={styles.toolbarItem}
              disabled={previa}
              onPress={() => {
                hapticSelection();
                setAddTracksOpen(true);
              }}
            >
              <Ionicons name="add" size={TAMANHO_DA_BARRA} color={colors.text} />
              <Text style={styles.toolbarLabel}>Add songs</Text>
            </Pressable>}

            {estadoGuardar!=='escondido'&&!offline&&<Pressable hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }}
              style={styles.toolbarItem}
              disabled={aGuardar}
              accessibilityRole="button"
              accessibilityLabel={estadoGuardar==='abrir-copia'?'Open your copy of this playlist':'Save this playlist to your playlists'}
              onPress={() => {
                hapticSelection();
                void guardar();
              }}
            >
              <Ionicons name={estadoGuardar==='abrir-copia'?'checkmark-circle':'add-circle-outline'} size={TAMANHO_DA_BARRA} color={colors.text} />
              <Text style={styles.toolbarLabel}>
                {estadoGuardar==='abrir-copia'?'Open copy':aGuardar?'Saving…':'Save'}
              </Text>
            </Pressable>}

            {/* Partilhar é o que mais se faz a uma playlist, e estava escondido no
                More (28/9). O More passou para o ••• da barra de cima. Abre logo o
                "Send to friends" (24/11): o QR e o link vivem lá dentro, e o menu
                com as duas maneiras de partilhar ficou com uma só. */}
            {!offline&&<Pressable hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }}
              style={styles.toolbarItem}
              accessibilityRole="button"
              accessibilityLabel="Send to friends"
              onPress={() => {
                hapticSelection();
                setShareFriendOpen(true);
              }}
            >
              <Ionicons name="paper-plane-outline" size={TAMANHO_DA_BARRA} color={colors.text} />
              <Text style={styles.toolbarLabel}>Send</Text>
            </Pressable>}

            <Pressable hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }}
              style={styles.toolbarItem}
              onPress={() => {
                hapticSelection();
                setSortOpen(true);
              }}
            >
              <Ionicons name="swap-vertical" size={TAMANHO_DA_BARRA} color={colors.text} />
              <Text style={styles.toolbarLabel}>Sort</Text>
            </Pressable>

            {podeMexerAVista&&<Pressable hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }}
              style={styles.toolbarItem}
              accessibilityRole="button"
              disabled={previa}
              onPress={abrirEdicao}
            >
              <Ionicons name="pencil" size={TAMANHO_DA_BARRA} color={colors.text} />
              <Text style={styles.toolbarLabel}>Edit</Text>
            </Pressable>}
          </View>
        </>
  ) : null;

  /** A quem são os menus da playlist: as capas, o nome e quantas tem. */
  const cabecalhoDoMenu = {
    titulo: name,
    subtitulo: `${tracks.length} ${tracks.length === 1 ? 'song' : 'songs'}`,
    capas: capasDaPlaylist,
  };

  const alternarPesquisa = () => {
    hapticSelection();
    if (procurarAberto) { setProcurarAberto(false); setPlaylistSearchQuery(''); setTopoEncolhido(false); }
    // O lugar do tecido fecha-se com ele; a meio da lista não, que a empurrava.
    else { setProcurarAberto(true); setTopoEncolhido(rolado.current < lugares.nomeY - lugares.medidas.fim); }
  };

  /** O nome, editável, em cima da lista da edição. Elemento e não função: ver `cabecalhoDaLista`. */
  const cabecalhoDaEdicao = rascunho ? (
    <>
      <View style={styles.cartaoDoNome}>
        <ArtworkCollage artworks={capasDaPlaylist} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={styles.rotuloDoNome}>NAME</Text>
          <TextInput
            value={rascunho.nome}
            // O nome é do dono; quem colabora mexe na ordem e no que sai.
            editable={souDono}
            onChangeText={(nome) => setRascunho((r) => (r ? { ...r, nome } : r))}
            placeholder="Playlist name"
            placeholderTextColor={colors.textTertiary}
            style={styles.campoDoNome}
            returnKeyType="done"
            accessibilityLabel="Playlist name"
          />
        </View>
      </View>
      <Text style={styles.dicaDaEdicao}>Drag ≡ to reorder · Swipe left to remove</Text>
    </>
  ) : null;

  return (
    <Screen
      encolhe={cab}
      tituloCompacto={!editMode && (tracks.length > 0 || previa) ? { texto: name, aparecerEm: comPano ? fimDoNome - lugares.medidas.fim : fimDoNome } : undefined}
      fimDoPano={comPano ? lugares.medidas.fim : null}
      fundoSempre={editMode}
      fixo={procurarAberto && !editMode && tracks.length > 0 ? (
        <View style={styles.playlistSearchBox}>
          <Input
            icon="search"
            placeholder="Search this playlist"
            value={playlistSearchQuery}
            onChangeText={setPlaylistSearchQuery}
            onClear={() => setPlaylistSearchQuery('')}
            autoFocus
          />
        </View>
      ) : undefined}
      /* O nome saiu do cabecalho generico e passou para o `CabecalhoDaPlaylist`,
         que e onde ele pode ser grande e ter a capa por cima. Aqui em cima fica
         a moldura: voltar, a lupa e o ••• (28/9) -- e, a editar, Cancel e Save. */
      topLeft={
        editMode ? (
          <View style={styles.molduraDeCima}>
            <Pressable hitSlop={13} onPress={cancelarEdicao} disabled={busy} accessibilityRole="button">
              <Text style={[type.body, { color: comPano ? colors.text : colors.textSecondary }]}>Cancel</Text>
            </Pressable>
            <Text style={[type.body, { fontWeight: '600' }]}>Edit playlist</Text>
            <Pressable
              hitSlop={13}
              onPress={() => void gravarEdicao()}
              disabled={!podeGravar}
              accessibilityRole="button"
              accessibilityState={{ disabled: !podeGravar }}
            >
              {busy ? <ActivityIndicator size="small" color={theme.color} /> : (
                <Text style={[type.body, { fontWeight: '600', color: podeGravar ? (comPano ? colors.text : theme.color) : colors.textTertiary }]}>Save</Text>
              )}
            </Pressable>
          </View>
        ) : (
          <View style={styles.molduraDeCima}>
            <BolaDeVidro claro={!comPano} seleciona={false} lado={LADO_DE_CIMA} tamanho={20} icone="chevron-back" label="Back" onPress={voltar} />
            <View style={styles.acoesDeCima}>
              {tracks.length > 0 || previa ? (
                <BolaDeVidro claro={!comPano} seleciona={false} lado={LADO_DE_CIMA} tamanho={18} icone={procurarAberto ? 'close' : 'search'}
                  label={procurarAberto ? 'Close search' : 'Search this playlist'} onPress={alternarPesquisa} />
              ) : null}
              {/* Sem rede, tudo o que está no ••• precisa do servidor. */}
              {!offline && <BolaDeVidro claro={!comPano} seleciona={false} lado={LADO_DE_CIMA} tamanho={20} icone="ellipsis-horizontal"
                label="More options" onPress={() => { hapticSelection(); setOptionsOpen(true); }} />}
            </View>
          </View>
        )
      }
    >

      {/* O estado de erro das outras listas (20/10): o texto do erro estava a
          vermelho, cru, e o "Try again" era só uma palavra. */}
      {loadError ? <View style={{paddingTop:cab.espaco}}><EmptyState icon="cloud-offline-outline" title="Couldn't load this playlist" subtitle={loadError}><PillButton label="Try again" onPress={()=>void load()} /></EmptyState></View> : loading && !previa && tracks.length === 0 ? (
        <View style={{ marginTop: cab.espaco + 8 }}><SkeletonDeFaixas /></View>
      ) : previa ? (
        // A prévia numa vista simples, e não na Legend List (27/11, depois da 7.2.7: o
        // vídeo do João, "a imagem fica abaixo e depois vai pra cima"), no sítio exato
        // da lista (o mesmo `paddingTop`). Os 44 pt a mais eram a estimativa do espaço
        // de cima (`useCabecalhoQueEncolhe(true)`, corrigida depois da 7.2.8).
        <Animated.ScrollView
          onScroll={cab.onScroll}
          scrollEventThrottle={cab.scrollEventThrottle}
          scrollIndicatorInsets={{ top: topoDaBarra }}
          contentContainerStyle={{ paddingTop: espacoDaLista, paddingBottom: bottomPad }}
        >
          {cabecalhoDaLista}
          <SkeletonDeFaixas />
        </Animated.ScrollView>
      ) : rascunho ? (
        // A edição (28/9): arrasta-se pela pega ou com meio segundo de dedo
        // parado, como na fila, e desliza-se para tirar. Nada vai ao servidor
        // antes do Save. A moldura mede-se no ecrã para o deslize nas bordas.
        <View ref={arrasto.molduraRef} collapsable={false} style={{ flex: 1 }}>
          <FlatList
            // O mesmo fundo das linhas (que têm de o ter, por tapar o vermelho do deslize):
            // o cabeçalho deixava ver o da app e havia um corte por baixo da dica (23/12, B2).
            style={{ backgroundColor: colors.bg }}
            ref={arrasto.listaRef}
            data={rascunho.faixas}
            keyExtractor={(t) => t.id}
            keyboardShouldPersistTaps="handled"
            scrollEnabled={arrasto.arrastar === null}
            scrollEventThrottle={16}
            onScroll={arrasto.aoRolar}
            onContentSizeChange={arrasto.aoMudarTamanho}
            ListHeaderComponent={cabecalhoDaEdicao}
            contentContainerStyle={{ paddingTop: comPano ? topoDaBarra + 12 : cab.espaco, paddingBottom: bottomPad }}
            renderItem={({ item, index }) => (
              <LinhaArrastavel {...arrasto.propsDaLinha(index)} podeArrastar
                // O VoiceOver (A5, 31/10): mover e tirar no rotor, como a pega e o deslize.
                acessibilidade={{
                  rotulo: `${tituloDaFaixa(item)}, ${displayArtist(item)}`,
                  acoes: acoesDaLinha({ indice: index, total: rascunho?.faixas.length ?? 0, tocar: false, podeMover: true, tirar: 'playlist', guardada: null, menu: false }),
                  aoAcao: (nome) => {
                    if (nome === 'subir' || nome === 'descer') {
                      const para = index + (nome === 'subir' ? -1 : 1);
                      setRascunho((r) => (r ? moverNoRascunho(r, index, para) : r));
                      AccessibilityInfo.announceForAccessibility(fraseDoMover(tituloDaFaixa(item), para + 1));
                    } else if (nome === 'tirar') {
                      hapticSelection();
                      setRascunho((r) => (r ? tirarDoRascunho(r, index) : r));
                    }
                  },
                }}>
                {(envolverPega) => (
                  <DeslizarParaTirar
                    ativo={arrasto.arrastar === null}
                    aoTirar={() => {
                      hapticSelection();
                      setRascunho((r) => (r ? tirarDoRascunho(r, index) : r));
                    }}
                  >
                    <View
                      style={styles.linhaDeEdicao}
                      onLayout={index === 0 ? (e) => arrasto.medirLinha(e.nativeEvent.layout.height) : undefined}
                    >
                      <View style={{ flex: 1 }}>
                        {/* O toque longo que pega na linha é da própria
                            LinhaArrastavel (Gesture Handler, 3/10). */}
                        <TrackRow
                          track={item}
                          onPress={semAcao}
                        />
                      </View>
                      {(() => {
                        const pega = (
                          <View accessibilityLabel={`Reorder ${tituloDaFaixa(item)}`} style={styles.pega}>
                            <Ionicons
                              name="reorder-three-outline"
                              size={22}
                              color={arrasto.arrastar === index ? colors.text : colors.textTertiary}
                            />
                          </View>
                        );
                        return envolverPega ? envolverPega(pega) : pega;
                      })()}
                    </View>
                  </DeslizarParaTirar>
                )}
              </LinhaArrastavel>
            )}
          />
        </View>
      ) : tracks.length === 0 ? (
        <View style={{ flex: 1, paddingTop: cab.espaco }}>
        <EmptyState
          icon="musical-notes-outline"
          title={FRASES_DOS_ESTADOS.playlistVazia.titulo}
          subtitle={canEdit ? FRASES_DOS_ESTADOS.playlistVazia.corpo : FRASES_DOS_ESTADOS.playlistVazia.semPoder}
          acoes={canEdit ? [{ rotulo: 'Find songs to add', aoTocar: () => irPara({ tipo: 'inicio' }) }] : undefined}
        />
        </View>
      ) : playlistSearchQuery.trim() && visibleTracks.length === 0 ? (
        <View style={{ flex: 1, paddingTop: cab.espaco }}>
        <EmptyState icon="search-outline" title={FRASES_DOS_ESTADOS.semCorrespondencias.titulo} subtitle={FRASES_DOS_ESTADOS.semCorrespondencias.corpo(playlistSearchQuery, 'songs')} acoes={procurarEmTudo(playlistSearchQuery)} />
        </View>
      ) : (
        // A Legend List (16/11): mede o cabeçalho (o herói, que depende da
        // largura do ecrã) e parte da altura das linhas para as que ainda não
        // viu -- o que o `getItemLayout` não sabia fazer sem mentir.
        <ListaAnimada
          onScroll={cab.onScroll}
          onScrollBeginDrag={medirAPlaylist}
          onScrollEndDrag={guardarRolado}
          onMomentumScrollEnd={guardarRolado}
          scrollEventThrottle={cab.scrollEventThrottle}
          scrollIndicatorInsets={{ top: topoDaBarra }}
          data={visibleTracks}
          // As linhas à vista só se refazem quando isto muda (`ListaAnimada`).
          extraData={desenharLinha}
          keyExtractor={(t) => t.id}
          estimatedItemSize={64}
          ListHeaderComponent={cabecalhoDaLista}
          refreshControl={puxar}
          contentContainerStyle={{ paddingTop: espacoDaLista, paddingBottom: bottomPad }}
          renderItem={desenharLinha}
        />
      )}

      {comPano ? <PanoDaPlaylist grupo={grupoDoPano} lugares={lugares} capas={capasDaPlaylist} ativo={emFoco} puxado={editMode || procurarAberto ? ENROLADO : 0}
        aAtualizar={!!puxar?.props.refreshing} aoAbrir={() => setPanoAberto(true)} aoFalhar={() => setPanoFalhou(true)} /> : null}

      {/* O aviso de que há músicas para sair, e o Undo (28/9). Nada sai antes do Save. */}
      {rascunho && rascunho.tiradas.length > 0 ? (
        <View style={[styles.desfazer, { bottom: separadores + insets.bottom + MINI_PLAYER_HEIGHT + 12 }]}>
          <Text style={[type.body, { flex: 1 }]}>
            {rascunho.tiradas.length === 1 ? '1 song will be removed' : `${rascunho.tiradas.length} songs will be removed`}
          </Text>
          <Pressable
            hitSlop={13}
            accessibilityRole="button"
            onPress={() => { hapticSelection(); setRascunho((r) => (r ? desfazerTirada(r) : r)); }}
          >
            <Text style={[type.body, { fontWeight: '600', color: theme.color }]}>Undo</Text>
          </Pressable>
        </View>
      ) : null}


      {/* O ••• de cima: o mesmo menu do toque longo nas Playlists, menos o tocar.
          O Rename saiu (28/9): o nome edita-se no Edit, com a ordem. */}
      <TrackActionsSheet
        visible={optionsOpen}
        track={null}
        cabecalho={cabecalhoDoMenu}
        onClose={() => setOptionsOpen(false)}
        // O mesmo menu do PC e do cartão (5/10, lib/menuDaPlaylist.ts).
        actions={menuDaPlaylist({
          plataforma: 'ios', onde: 'pagina', temFaixas: tracks.length > 0, minha: souDono, colaboro: papel === 'colaborador',
          download: descarregaveis.length ? downloadDaPlaylist : undefined, mantida,
          // Só com a playlist na lista (a minha): é dela que vem o caminho da capa.
          capa: daLista ? situacaoDaCapa(daLista) : false,
        })
          .map((a) => ({ icon: a.icone as any, label: a.rotulo, destructive: a.destrutiva, onPress: () => {
            if (a.id === 'juntar') { void abrirMerge(); return; }
            setOptionsOpen(false);
            if (a.id === 'descarregar') setFolhaDoDownload(true);
            // Mantida, cancelar é deixar de a manter: senão voltava sozinha na próxima abertura.
            else if (a.id === 'cancelar-download') void (mantida ? pararDeManter() : cancelarDownloadDaLista(chaveDoDownload));
            // Toda descarregada, só falta caber: sem espaço, a folha diz a que limite subir.
            else if (a.id === 'manter') {
              if (limiteQuePede(tracks) !== null) setFolhaDoDownload(true);
              else { manter(null); avisarFeito('Kept downloaded', 'New songs download by themselves, over Wi-Fi'); }
            } else if (a.id === 'deixar-de-manter') void pararDeManter();
            else if (a.id === 'tirar-downloads') setTirarDownloadsAberto(true);
            else if (a.id === 'escolher') setEscolhidas(new Set());
            if (a.id === 'partilhar') setShareFriendOpen(true);
            else if (a.id === 'editar') abrirEdicao();
            else if (a.id === 'apagar') setDeleteOpen(true);
            else if (a.id === 'colaboradores') setPessoasAbertas(true);
            else if (a.id === 'sair') setSairAberto(true);
            else if (a.id === 'capa') void mudarCapaDaPlaylist(id);
            else if (a.id === 'tirar-capa') void tirarCapaDaPlaylist(id);
          } }))}
      />

      <BarraDasEscolhidas aberta={aEscolher && !editMode} quantas={faixasEscolhidas.length}
        fundo={separadores + insets.bottom + MINI_PLAYER_HEIGHT + 8}
        aoJuntar={() => setJuntarEscolhidas(true)}
        aoTirar={canEdit ? () => { void tirarEscolhidas(); } : undefined}
        aoFechar={acabarDeEscolher} />
      <AddToPlaylistSheet visible={juntarEscolhidas} tracks={faixasEscolhidas}
        onDone={acabarDeEscolher} onClose={() => setJuntarEscolhidas(false)} />

      <PessoasDaPlaylist
        visible={pessoasAbertas && details?.id === id}
        onClose={() => setPessoasAbertas(false)}
        playlistId={id}
        papel={papel}
        pessoas={pessoasVistas}
        aoMudar={recarregarPessoas}
        aoSair={depoisDeSair}
      />

      <FolhaDoDownload visible={folhaDoDownload} onClose={() => setFolhaDoDownload(false)} nome={name} faixas={tracks} faltam={faltam.length}
        detalhe={`${contarMusicas((faltam.length ? faltam : descarregaveis).length)}, ${textoDoTamanho((faltam.length ? faltam : descarregaveis).map((t) => t.durationSeconds))}`}
        aoDescarregar={(e) => { void pedirDownloadDaLista(e); }} />

      <ConfirmSheet
        visible={tirarDownloadsAberto}
        title="Remove download?"
        message={`The songs stay in "${name}", but they won't play without internet. A song downloaded from another playlist also leaves this iPhone.`}
        confirmLabel="Remove"
        destructive
        onClose={() => setTirarDownloadsAberto(false)}
        onConfirm={() => {
          setTirarDownloadsAberto(false);
          // Pára também de a manter: tirá-la e ela voltar sozinha não era tirar.
          void deixarDeManter(id)
            .then(() => tirarDownloadsDaLista(tracks))
            .then(() => avisarFeito('Download removed', name))
            .catch((e) => avisarErro(mensagemDeErro(e, "Couldn't remove the download.")));
        }}
      />

      <ConfirmSheet
        visible={sairAberto}
        title="Leave playlist"
        message={`You will stop seeing "${name}". The owner can add you again.`}
        confirmLabel="Leave playlist"
        destructive
        loading={busy}
        onClose={() => setSairAberto(false)}
        onConfirm={sair}
      />

      <BottomSheet visible={mergeOpen} onClose={() => !busy && setMergeOpen(false)} titulo={`Merge into ${name}`}>
        <Text style={[type.caption, { marginBottom: spacing.md }]}>Only missing songs are copied. The other playlist stays unchanged.</Text>
        {!mergeItems.length ? <Text style={type.caption}>You need another playlist to merge.</Text> : mergeItems.map((playlist) => (
          <Pressable key={playlist.id} disabled={busy} onPress={() => void fazerMerge(playlist)}
            style={({ pressed }) => [styles.menuOption, pressed && { backgroundColor: colors.surfacePressed }]}>
            <Ionicons name="albums-outline" size={20} color={theme.color} />
            <View style={{ flex: 1, marginLeft: 8 }}><Text numberOfLines={1} style={[type.body, { fontWeight: '600' }]}>{playlist.name}</Text><Text style={type.caption}>{`${playlist.trackCount} ${playlist.trackCount === 1 ? 'song' : 'songs'}`}</Text></View>
            {busy ? <ActivityIndicator size="small" color={theme.color} /> : <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />}
          </Pressable>
        ))}
      </BottomSheet>

      <ShareFriendSheet
        visible={shareFriendOpen}
        itemType="playlist"
        item={{ id }}
        onClose={() => setShareFriendOpen(false)}
      />



      <ConfirmSheet
        visible={deleteOpen}
        title="Delete playlist"
        message={`"${name}" will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete playlist"
        destructive
        loading={busy}
        onClose={() => setDeleteOpen(false)}
        onConfirm={doDelete}
      />

      {/* Sort options bottom sheet */}
      <BottomSheet visible={sortOpen} onClose={() => setSortOpen(false)} titulo="Sort songs">
        {(
          [
            { label: 'Default order', value: 'default', icon: 'list-outline' },
            { label: 'Title', value: 'title', icon: 'text-outline' },
            { label: 'Album', value: 'album', icon: 'disc-outline' },
            { label: 'Recently added', value: 'recent', icon: 'time-outline' },
            { label: 'Recently played', value: 'played_recent', icon: 'play-outline' },
            { label: 'Most played', value: 'played_most', icon: 'stats-chart-outline' },
            { label: 'Duration', value: 'duration', icon: 'hourglass-outline' },
            { label: 'Tempo', value: 'tempo', icon: 'pulse-outline' },
          ] as const
        ).map((opt) => {
          const isActive = sortMode === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => {
                hapticSelection();
                setSortMode(opt.value);
                setSortOpen(false);
              }}
              style={({ pressed }) => [
                styles.menuOption,
                pressed && { backgroundColor: colors.surfacePressed },
                isActive && { backgroundColor: theme.soft },
              ]}
            >
              <Ionicons
                name={opt.icon}
                size={20}
                color={isActive ? theme.color : colors.text}
              />
              <Text
                style={[
                  type.body,
                  { fontWeight: '600', marginLeft: 8, flex: 1 },
                  isActive && { color: theme.color },
                ]}
              >
                {opt.label}
              </Text>
              {/* Só se ordena o que o AutoMix já mediu: diz-se quantas são, antes de escolher. */}
              {opt.value === 'tempo' && tracks.length && andamentos.size < tracks.length ? (
                <Text style={[type.caption, { marginRight: spacing.xs }]}>{`${andamentos.size} of ${tracks.length} known`}</Text>
              ) : null}
              {isActive && (
                <Ionicons name="checkmark" size={18} color={theme.color} />
              )}
            </Pressable>
          );
        })}
      </BottomSheet>

      {/* O menu de todas as listas, com o "Remove from this playlist" no fim.
          Numa playlist que não é tua fica à vista a dizer que só o dono pode. */}
      <TrackActionsSheet
        visible={!!actionTrack}
        track={actionTrack}
        origem={origem}
        onClose={() => setActionTrack(null)}
        playlist={{ podeEditar: canEdit, aoTirar: tirarDaPlaylist }}
      />

      {/* Add Tracks modal */}
      <Modal onDismiss={notificationDismiss} visible={addTracksOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAddTracksOpen(false)}><DentroDeUmModal.Provider value>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          // Uma folha (23/12, auditoria B7), e não o ecrã inteiro: começa abaixo do topo.
          keyboardVerticalOffset={insets.top}
          style={{ flex: 1, backgroundColor: colors.bg }}
        >
          <View style={[styles.modalContainer, { paddingTop: spacing.sm }]}>
            <View style={styles.modalHeader}>
              <Pressable onPress={() => setAddTracksOpen(false)} hitSlop={13}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Text style={styles.modalTitle} numberOfLines={1}>
                Add to {name}
              </Text>
              <Pressable onPress={saveSelectedTracks} disabled={busy} hitSlop={13}>
                {busy ? (
                  <ActivityIndicator size="small" color={theme.color} />
                ) : (
                  <Text style={[styles.modalDoneText, { color: theme.color }]}>Done</Text>
                )}
              </Pressable>
            </View>

            <View style={styles.modalSearchBox}>
              <Input
                icon="search"
                placeholder="Search liked songs"
                value={addSearchQuery}
                onChangeText={setAddSearchQuery}
                onClear={() => setAddSearchQuery('')}
              />
            </View>

            {loadingLibrary ? (
              <View style={{ marginTop: 8 }}><SkeletonDeFaixas linhas={6} /></View>
            ) : libraryFailed ? (
              <EmptyState icon="cloud-offline-outline" title="Couldn't load your songs" subtitle="This playlist stays as it is."
                acoes={[{ rotulo: 'Try again', aoTocar: lerBibliotecaParaJuntar }]} />
            ) : filteredLibrary.length === 0 ? (
              <EmptyState
                icon="musical-notes-outline"
                title={addSearchQuery.trim() ? FRASES_DOS_ESTADOS.semCorrespondencias.titulo : FRASES_DOS_ESTADOS.semGostadas.titulo}
                subtitle={addSearchQuery.trim() ? FRASES_DOS_ESTADOS.semCorrespondencias.corpo(addSearchQuery, 'songs') : FRASES_DOS_ESTADOS.semGostadas.corpo}
              />
            ) : (
              <FlatList
                data={filteredLibrary}
                keyExtractor={(item) => item.sourceId}
                initialNumToRender={12}
                maxToRenderPerBatch={10}
                updateCellsBatchingPeriod={50}
                windowSize={7}
                removeClippedSubviews
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
                renderItem={({ item }) => {
                  const isSelected = estaMarcada(mexidas, naPlaylist, item.sourceId);
                  return (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isSelected }}
                      onPress={() => toggleSelectTrack(item.sourceId)}
                      style={({ pressed }) => [
                        styles.modalItemRow,
                        pressed && { backgroundColor: colors.surfacePressed },
                      ]}
                    >
                      <Ionicons
                        name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                        size={22}
                        color={isSelected ? theme.color : colors.textTertiary}
                      />
                      {item.artworkUrl ? (
                        <Image
                          source={{ uri: capaParaLista(item.artworkUrl)! }}
                          style={styles.modalItemArt}
                          contentFit="cover"
                        />
                      ) : (
                        <View style={[styles.modalItemArt, { alignItems: 'center', justifyContent: 'center' }]}>
                          <Ionicons name="musical-notes" size={18} color={colors.textTertiary} />
                        </View>
                      )}
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text numberOfLines={1} style={[type.body, { fontWeight: '600' }]}>
                          {tituloDaFaixa(item)}
                        </Text>
                        <Text numberOfLines={1} style={type.caption}>
                          {displayArtist(item)}
                        </Text>
                      </View>
                    </Pressable>
                  );
                }}
              />
            )}
          </View>
        </KeyboardAvoidingView>
      </DentroDeUmModal.Provider></Modal>
    </Screen>
  );
}

/** Os ícones da barra de ações, todos do mesmo tamanho (20/12). */
const TAMANHO_DA_BARRA = 20;

const styles = StyleSheet.create({
  semRede: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: -spacing.sm, marginBottom: spacing.md },
  /** Voltar (e o Done, a editar) por cima do cabecalho da playlist. */
  molduraDeCima: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // Os botões têm 36, mas a linha é a de 40 que o `ESPACO_DO_HEROI` prevê (Screen.tsx).
    minHeight: 40,
  },
  /**
   * Um botao manda, os outros acompanham.
   *
   * Eram duas pilulas do mesmo tamanho, lado a lado, cada uma com icone e
   * texto -- e nada dizia qual era a principal. Numa playlist ha uma accao
   * obvia, que e por a tocar; o resto sao variantes dela. Agora o play e um
   * circulo cheio com o gradiente do tema e o shuffle e um icone ao lado,
   * que e a hierarquia que qualquer app de musica usa.
   *
   * Ao centro e nao a esquerda: o cabecalho por cima e centrado, e um botao
   * encostado a margem partia esse eixo.
   */
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.lg,
  },
  playlistToolbar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    marginHorizontal: spacing.xl,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  playlistSearchBox: {
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.md,
  },
  toolbarItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    flex: 1,
  },
  toolbarLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
    letterSpacing: 0.3,
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    marginVertical: 2,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    height: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  modalCancelText: {
    ...type.body,
    color: colors.textSecondary,
  },
  modalTitle: {
    ...type.headline,
    flex: 1,
    textAlign: 'center',
    marginHorizontal: spacing.md,
  },
  modalDoneText: {
    ...type.body,
    fontWeight: '600',
  },
  modalSearchBox: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  modalItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  modalItemArt: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    backgroundColor: colors.surfaceHigh,
  },
  playButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: 'hidden',
  },
  buttonGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonTextPlay: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.bg,
  },
  buttonTextShuffle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  /** A barra de cima fora da edição: a lupa e o •••, de vidro (22/12). */
  acoesDeCima: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  // A edição (28/9): o nome em cima, num cartão como o da maqueta.
  cartaoDoNome: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.xl,
    marginTop: spacing.xs,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  rotuloDoNome: {
    ...type.micro,
    color: colors.textTertiary,
    letterSpacing: 0.8,
  },
  campoDoNome: {
    ...type.title,
    color: colors.text,
    paddingVertical: 2,
  },
  dicaDaEdicao: {
    ...type.caption,
    color: colors.textTertiary,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  // As linhas da edição são as da fila: a faixa, e a pega à direita.
  linhaDeEdicao: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    paddingRight: spacing.lg,
  },
  // Um alvo de dedo e nao so um desenho, como a pega da fila.
  pega: {
    width: 36,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desfazer: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surfaceHigh,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
});
