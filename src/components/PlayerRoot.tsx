import { CapaComTransicao } from './CapaComTransicao';
import { ficheiroNoMenu } from '../state/ficheirosLocais';
import { DiscoDaOcultacao, OcultacaoDaCapa, useOcultacao } from './OcultacaoDaCapa';
import { sentidoDaTransicao, type Sentido } from '../lib/transicaoDaCapa';
import { pausouDeForaHaPouco } from '../lib/pausaDeFora';
import { CapaFlutuante3D } from './CapaFlutuante3D';
import { LetraSobACapa } from './LetraSobACapa';
import { CapaComLuas, LegendaDaPassagem, useLegendaDaPassagem } from './DuasLuas';
import { CAPA_FLUTUANTE } from '../lib/capaFlutuante3D';
import { LADO_DO_PLAY, MARGEM_DA_CAPA, RAIO_DA_CAPA, TETO_DA_CAPA } from '../lib/medidasDoLeitor';
import { depoisDoFotograma, logoASeguir } from '../lib/fotogramas';
import { aquecerAoTocar } from '../lib/aquecerAoTocar';
import { BarrasNoVoo } from './BarrasDaFaixa';
import { escolherLinha, SELECAO_MS } from '../state/linhaEscolhida';
import { SEM_MUSICA, useLeitorAdiantado } from '../hooks/useLeitorAdiantado';
import { useMontagemDaCapa, type AnimacaoDaMontagem } from '../hooks/useMontagemDaCapa';
import type { Track } from '../types';
import { candidatasDaCapaGrande, capaDeRecurso, desfoqueLeve } from '../lib/capaGrande';
import { capaGrande, capaGrandePronta, marcarCapaFalhada, ouvirCapasGrandes, preCarregarCapasGrandes } from '../state/capasGrandes';
import { comCatalogo, garantirCatalogo, useComCatalogo } from '../state/catalogoDeFaixas';
import { partilharRelatorioDoArranque } from '../lib/partilharRelatorioDoArranque';
import { ModoCarro } from './ModoCarro';
import { loadCapaIOS, useCapaIOS } from '../state/capaIOS';
import {StateIcon} from './StateIcon';
import { BolaDoLeitor } from './BolaDoLeitor';
import { CoracaoDoLeitor } from './CoracaoDoLeitor';
import { desfazerVidroDoLeitor, formarVidroDoLeitor } from '../state/vidroDoLeitor';
import { Toque } from './Toque';
import { TextoQueCabe } from './TextoQueCabe';
import { IndicadorDeVisibilidade } from './IndicadorDeVisibilidade';
import { BarraDaSessao } from './BarraDaSessao';
import { BarraDeSeguir } from './BarraDeSeguir';
import { useSeguirAmigo } from '../state/seguirAmigo';
import { FolhaDaSessao } from './FolhaDaSessao';
import { useOuvirJuntos } from '../state/ouvirJuntos';
import { useSincroniaDaSessao } from '../hooks/useSincroniaDaSessao';
import { ESCALA } from '../lib/movimento';
import { useOfflineMode } from '../hooks/useOfflineMode';
import { readLikedSongsCache } from '../lib/likedSongsCache';
import { useAuth } from '../state/auth';
import { closePlayerSmoothly, confirmaSwipe } from '../lib/closePlayer';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useRespirarComABatida } from '../hooks/useRespirarComABatida';
import { useOndaDaFaixa } from '../state/formaDaOnda';
import { useCorDoAmbiente } from '../hooks/useCorDoAmbiente';
import { useFotoDoPoster } from '../hooks/useFotoDoPoster';
import { artistasDaFaixa, displayArtist, tituloDaFaixa, tituloNoLeitor } from '../lib/artistName';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from './LinearGradient';
import { NoMetal, useTintaDoMetal } from './DiscoDeMetal';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Animated,
  Easing,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  Keyboard,
  Image as RNImage,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveToLibrary, removeFromLibrary, checkIsSaved } from '../api/library';
import { hapticDoCoracao, hapticImpact, hapticSelection } from '../lib/haptics';
import { setRepeatMode as persistRepeatMode } from '../lib/prefs';
import { savedKey, useSaved } from '../state/saved';
import { garantirGuardadas } from '../lib/guardarFaixa';
import { contextoDaRecomendacaoAtual, usePlayer } from '../state/player';
import { podcastDoEpisodio, proximaVelocidadeDoEpisodio, saltarNaFaixa, saltarNoEpisodio } from '../state/podcasts';
import { rotuloDaVelocidade, SALTO_A_FRENTE_S, SALTO_ATRAS_S } from '../lib/podcasts';
import { usePontoNaBarra } from '../state/refrao';
import { colors, ESCALA_MAXIMA, MINI_PLAYER_HEIGHT, radii, spacing, type } from '../theme';
import { useTheme } from '../state/theme';
import { useShallow } from 'zustand/react/shallow';
import { useAparencia } from '../state/aparencia';
import {
  abrirJaNasLetras, destinoDaOrigem, fonteDosTitulos, NOMES_DOS_BOTOES, olhoDaOrigem, ROTULOS_DOS_BOTOES, rotuloDoTemporizador,
  alturaDoPoster, emCinzento, MAXIMO_DE_BOTOES, veuDoLeitor, type BotaoDoLeitor,
} from '../lib/aparencia';
import { fotoPequena } from '../lib/fotosDoPoster';
import { ancoraDoUltimoToque } from '../lib/ultimoToque';
import { comecarRadioDaMusica } from '../state/radioDaFaixa';
import { FundoEmGradiente } from './FundoEmGradiente';
import { FundoDoPoster } from './FundoDoPoster';
import { lyricsCacheKey, useLyrics } from '../state/lyrics';
import { ROTULO_DO_JAM, rotuloDaOrigem } from '../lib/origemDaFila';
import { trackKey as chaveDaFaixaNaFila } from '../lib/shuffle';
import { dedoDoMini as dedoDoMiniPartilhado, deslizeDoMini, deslizeDoMiniVisto, desvioDaMusica, useDoca } from '../state/doca';
import { useVidro } from './Vidro';
import { pedirFluidez, segurarFluidez } from '../state/fluidez';
import { escondeACapa, posicoesDaDoca } from '../lib/doca';
import { MUSICA_NO_VIDRO } from '../lib/vidroDaBase';
import { contextoParaAnalytics } from '../lib/contextoDaDescoberta';
import { registar } from '../lib/eventos';
import { AddToPlaylistSheet } from './AddToPlaylistSheet';
import { Acende } from './Acende';
import { ProgressBar, TOQUE_DA_BARRA } from './ProgressBar';
import { YouTubePlayerView } from './YouTubePlayerView';
import {ArtworkLyricsCube} from './ArtworkLyricsCube';
import { DuploToqueParaGostar } from './DuploToqueParaGostar';
import { deveGuardar } from '../lib/duploToque';
import { registarAccoesDaFila, useFilaNativa } from '../state/filaNativa';
import { PlayerControlRow } from './PlayerControlRow';
import { accoesDoMenu, PlayerActionsSheet, type PlayerAction } from './PlayerActionsSheet';
import { RecommendationPreferences } from './RecommendationPreferences';
import { FolhaSobreAMusica } from './FolhaSobreAMusica';
import { FolhaDoCorte } from './FolhaDoCorte';
import { menuDaFaixa, MOTIVOS, type IdDaAcao } from '../lib/menuDaFaixa';
import { alternarDownload, downloadNoMenuDe, podeDescarregar, tocaSemRede } from '../lib/descarregarFaixa';
import { MenuFlutuante, type Ancora } from './MenuFlutuante';
import { EqualizerIcon } from './EqualizerIcon';
import { modoDeShuffle, rotuloDoModo } from '../lib/smartShuffle';
import { SimboloDoShuffle } from './SimboloDoShuffle';
import { EqualizadorSheet } from './EqualizadorSheet';
import { SedaDoMini } from './SedaDaApp';
import { ShareFriendSheet } from './ShareFriendSheet';
import { irParaNoIphone, navigationRef } from '../navigation/RootNavigator';
import { BotaoOuvemComigo, FolhaOuvemComigo, useHaQuemOuveComigo } from './OuvemComigo';
import { useSemSalto } from './Revelar';
import { endSession, publishSession, publishSessionNow } from '../lib/sessionSync';
import { useAutoplayRadio } from '../lib/radioSync';
import {
  addAudioInterruptionListeners, addAudioOutputRemovedListener, lerSaidaDeAudio, addRemoteCommandListeners, addSkipListener,
} from '../../modules/duotone-remote-commands';
import { addIntentListener } from '../../modules/duotone-intents';
import { accaoParaComando } from '../lib/comandosDaSiri';
import { executarAtalhoDoIcone } from '../state/atalhosDoIcone';
import { saltarASeguinte } from '../state/saltarASeguinte';
import { tocarOuPausar, usePlayVisto } from '../state/toquesNoPlay';
import { descreverSaida, deveRetomar, saidaDesapareceu, type Saida } from '../lib/interrupcaoDeAudio';
import { registarNaSessaoDeAudio } from '../lib/playbackDiagnostics';
import { apresentarErro } from '../lib/erroDeReproducao';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { limparOrigem, origemValida, type RectanguloDaCapa } from '../state/origemDaCapa';
import { useDuracaoDaLinha } from '../state/duracoes';
import { folhaArrancou, registarAberturaNoToque } from '../state/aberturaNoToque';
import { comecarMedicaoDaAbertura, marcarALojaNaAbertura, marcarNaAbertura } from '../state/medicaoDaAbertura';
import { reafirmarComandosDeFaixa } from '../lib/comandosDeFaixa';
import {
  abertura, arrasto, aterrar, cartaoEsc, cartaoEscVisto, cartaoX, cartaoXVisto, cartaoY, cartaoYVisto,
  dedoX, dedoY, definirAlturaDoEcra,
  ESCADA, folhaEscala, folhaOpacidade, folhaRaio, forcaDaPose, miniEscala, miniOpacidade, miniSubir, reporGesto, suave,
} from '../state/transicaoDoLeitor';
import { PanGestureHandler, State, type PanGestureHandlerStateChangeEvent } from 'react-native-gesture-handler';
import {
  cartaoDoArrasto, deLadoInverso, destinoNoMini, deveFechar, molaIOS, velocidadeDeAterragem, velocidadeDeVolta,
  type Geometria,
  tempoAteAssentar,
} from '../lib/transicaoDoLeitor';
import { useAlturaDosSeparadores } from '../state/doca';
import { avisarErro, avisarFeito, avisarInfo } from '../lib/avisoDeRemocao';
import { AVISO_DO_NAO_INTERESSA, eSugestao, naoInteressa } from '../state/naoInteressa';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { centroDoSimbolo } from '../lib/centroDoSimbolo';
import { ouvirSomAChegar } from '../lib/somAChegar';

const HEADER_H = 44;
/** O cinzento claro do que se lê por cima da capa desfocada (o `textSecondary` perdia-se numa capa clara). */
const COR_SOBRE_A_CAPA = '#D3D5DC';
/** O X fecha a música só depois de o leitor descer (a mola de fechar, 0,42 s). */
const FECHAR_DEPOIS_DE_DESCER_MS = 380;
const APP_NAME = 'Duotone';

/**
 * O ar entre o cabeçalho e a capa.
 *
 * Vive numa constante porque este número está em DOIS sítios que têm de
 * concordar: o `vidFull.y`, que diz onde a moldura flutuante se pousa, e a
 * margem da caixa vazia que lhe reserva o lugar no fluxo. Estavam os dois
 * escritos à mão como `20`, e mexer num sem o outro descolava a capa do buraco
 * que lhe foi guardado.
 */
const AR_ACIMA_DA_CAPA = 20;
/** A vinheta do fundo com a capa 3D. Sai de scripts/gerar-materiais-da-capa.py. */
const VINHETA_DA_CAPA_3D = require('../../assets/capa3d-vinheta.png');

/**
 * O que se reserva por baixo da capa para os controlos, antes de a encolher.
 *
 * Não é decoração: é a conta que impede a capa de empurrar o transporte para
 * fora do ecrã quando o texto está aumentado. Sobe com o ritmo vertical do
 * corpo -- se as folgas lá em baixo crescerem e este número não, em texto
 * grande volta a faltar espaço.
 */
const RESERVA_DOS_CONTROLOS = 368;
/**
 * A mesma conta com a capa "Full" (10/10). Os 360 têm folga: o corpo reparte o
 * que sobra por três espaçadores (~45 pt cada, medido a 13/9). A capa inteira
 * fica com 20 de cada um, e eles continuam acima do mínimo (`styles.folga`).
 * Num 6,1" a capa passa de 345 para 393 pt.
 */
const RESERVA_COM_A_CAPA_INTEIRA = 300;

/**
 * Quanto e que a placa da sombra encolhe em relacao a capa.
 *
 * Dez pontos de cada lado. Chegam para a placa ficar sempre escondida por
 * baixo da capa -- mesmo a meio da rotacao do cubo, onde a pegada do quadrado
 * muda -- e sao pouco face ao raio da sombra, por isso o que transborda quase
 * nao se nota que sai de um quadrado mais pequeno.
 */
const RECUO_DA_SOMBRA = 10;
/** A capa só "respira" a carregar passado isto: o recuo do skip (660 ms) e o cruzamento já acabaram. */
const ESPERA_ANTES_DE_RESPIRAR_MS = 700;

/** O espaçamento entre as letras da marca. Ver o `brandName`. */
const ESPACO_DA_MARCA = 2.6;

/**
 * O −15/+15 de um episódio (e de uma música, com a opção): a seta redonda (o `refresh` do Ionicons) e o número dentro.
 *
 * O círculo do `refresh` não está ao meio do desenho: a seta ocupa o topo, e o centro
 * do círculo fica 38/512 do lado abaixo do centro da caixa (medido na fonte). O número,
 * centrado na caixa, ficava 2,5 pt acima do centro do círculo e tocava na ponta da
 * seta (17/12, feedback com um print: "these icons seem to be out of alignment").
 * Desce até ao centro do círculo e mais 1 pt: a ponta da seta entra 4,2 pt acima do
 * centro, e assim ficam 1,5 pt por cima dos algarismos e 1,2 pt nos cantos de baixo.
 */
const LADO_DO_SALTO = 34;
const DESCIDA_DO_NUMERO_DO_SALTO = LADO_DO_SALTO * (38 / 512) + 1;

/** O −15/+15: o número dentro da seta redonda (a de trás é a mesma, ao espelho). */
function DesenhoDoSalto({ segundos, atras, cor }: { segundos: number; atras?: boolean; cor: string }) {
  return (
    <>
      <Ionicons name="refresh" size={LADO_DO_SALTO} color={cor} style={atras ? { transform: [{ scaleX: -1 }] } : undefined} />
      <Text style={[styles.numeroDoSalto, { color: cor }]}>{segundos}</Text>
    </>
  );
}

/**
 * A cor dos símbolos do leitor, lida só por quem a pinta (28/11, A1 da análise do
 * iPhone): o coração, a letra, o temporizador, o download, os pontos, o shuffle,
 * o anel do play e o repeat. Na cor do destaque, ou brancos (16/11). Antes o
 * PlayerRoot inteiro subscrevia o tema, e cada passo da passagem de cor (10 em
 * 380 ms, a meio do Eclipse) redesenhava-o todo na thread principal.
 */
function NaCorDosControlos({ children }: { children: (cor: string) => React.ReactNode }) {
  const ap = useAparencia(useShallow((s) => ({ controlos: s.controlos })));
  const theme = useTheme((s) => s.theme);
  const corDosControlos = ap.controlos === 'branco' ? colors.text : theme.color;
  return <>{children(corDosControlos)}</>;
}

/** O play segue cada toque sem redesenhar o leitor (`state/toquesNoPlay.ts`): só o botão ouve. */
function NoToqueDoPlay({ aTocar, children }: { aTocar: boolean; children: (aTocar: boolean) => React.ReactNode }) {
  return <>{children(usePlayVisto(aTocar))}</>;
}

/** A cor do destaque, para o coração do mini e as ações do aviso (A1). */
function NaCorDoTema({ children }: { children: (theme: { color: string }) => React.ReactNode }) {
  const tema = useTheme((s) => s.theme);
  return <>{children({ color: tema.color })}</>;
}

/**
 * A sessão do handoff (continuar noutro aparelho), publicada quando a música, o
 * play ou a posição na fila mudam. Numa folha (28/11, A5): lia o `queueIndex`, e
 * no topo do leitor fazia-o redesenhar inteiro.
 */
// Fora da folha: ela muda de sítio entre o leitor com e sem música, e não pode
// esquecer que havia uma faixa (é isso que fecha a sessão).
let tinhaFaixa = false;
function SessaoDoHandoff({ current, isPlaying }: { current: Track | null; isPlaying: boolean }) {
  const queueIndex = usePlayer((s) => s.queueIndex);
  useEffect(() => {
    if (current) {
      tinhaFaixa = true;
      publishSession();
    } else if (tinhaFaixa) {
      // O player foi fechado: já não há nada para continuar noutro lado.
      tinhaFaixa = false;
      void endSession();
    }
  }, [current, isPlaying, queueIndex]);
  return null;
}

/**
 * A fila mudou -> reafirmar os comandos de faixa. Os eventos do player nativo cobrem
 * o resto, que é onde isto falhava (ver src/lib/comandosDeFaixa.ts). Numa folha
 * (28/11, A5): lê o tamanho da fila, que muda com o Radio e a Jam.
 */
function ReafirmarComandos(p: {
  current: Track | null; repeatMode: string; shuffle: boolean; isPlaying: boolean;
  temSessao: boolean; filaDaSessao: unknown; convidadosControlam: boolean | undefined;
}) {
  const tamanho = usePlayer((s) => s.queue.length);
  useEffect(() => {
    reafirmarComandosDeFaixa();
  }, [p.current, tamanho, p.repeatMode, p.shuffle, p.isPlaying, p.temSessao, p.filaDaSessao, p.convidadosControlam]);
  return null;
}

/** O botão do temporizador: lê o tempo que falta sozinho (28/11, A5), a cada segundo. */
function BotaoDoTemporizador() {
  const sonoRestanteS = usePlayer((s) => s.sleepTimerTimeLeft);
  const sonoNoFim = usePlayer((s) => s.pararNoFimDaFaixa);
  const aContar = sonoNoFim || sonoRestanteS > 0;
  return (
    <>
      <NaCorDosControlos>{(corDosControlos) => <Ionicons name={aContar ? 'moon' : 'moon-outline'} size={21} color={aContar ? corDosControlos : colors.text} />}</NaCorDosControlos>
      <Text style={styles.utilityIconLabel} numberOfLines={1}>{rotuloDoTemporizador(sonoRestanteS, sonoNoFim)}</Text>
    </>
  );
}

/**
 * O leitor abre no próprio toque (30/11, ver `abrirNoToqueRef`). Falso volta ao de
 * antes: as molas no efeito do `expanded`, depois do `set` da música nova.
 */
const ABRIR_NO_TOQUE = true;
/** Sem o `playTrack` a abrir até aqui, a abertura do toque volta ao mini. */
const SEGURANCA_DO_TOQUE_MS = 1500;
/** A mola de abrir (resposta em s, amortecimento): a do toque e a do efeito do `expanded`. */
const MOLA_DE_ABRIR = { resposta: 0.5, amortecimento: 0.82 } as const;
/** Se a prévia não chegar ao ecrã até aqui (contado do toque), as molas arrancam na mesma. */
const ESPERA_MAXIMA_DA_PREVIA_MS = 250;
/**
 * O repouso da mola de ABRIR: a menos de meio ponto do sítio (0,0006 de ~850 pt) e
 * quase parada (2/12, vídeo do João: "o tempo que demora a capa a ficar em HD e o
 * fundo"). É no fim dela que a prévia sai e entram a capa grande e o fundo. Com o
 * limiar de origem do React Native (0,001 e 0,001/s) a mola só acabava aos ~838 ms
 * de mola; com este acaba aos ~712, já parada à vista (o salto final é < 0,5 pt).
 *
 * Pela MOLA e não por um relógio: depois de um fotograma preso o motor nativo só
 * avança 64 ms (`MAX_DELTA_TIME` do RCTSpringAnimation), por isso a seguir a um
 * encravamento a folha ainda está no ressalto quando o relógio já diz que parou.
 */
const REPOUSO_DA_ABERTURA = { restDisplacementThreshold: 0.0006, restSpeedThreshold: 0.02 } as const;

export function PlayerRoot() {
  const offline=useOfflineMode();
  const offlineId=useAuth(s=>s.session?.user.id??s.offlineUserId);
  const insets = useSafeAreaInsets();
  // A barra dos separadores MEDIDA na base (auditoria 1.3), não um 49 à mão.
  const TAB_BAR_BASE = useAlturaDosSeparadores();
  const { width: W, height: H, fontScale } = useWindowDimensions();
  // As contas do arrasto, que correm no motor nativo, são em frações da altura.
  useEffect(() => { definirAlturaDoEcra(H); }, [H]);
  // A cor dos símbolos já não se lê aqui (28/11, A1 da análise do iPhone): cada um
  // a lê sozinho (`NaCorDosControlos`, `NaCorDoTema`), e a passagem de cor de cada
  // música (10 passos em 380 ms, a meio do Eclipse) deixou de redesenhar o leitor inteiro.
  const estiloDaCapa = useCapaIOS((s) => s.style);
  const estiloDaCapaCarregado = useCapaIOS((s) => s.loaded);

  useEffect(() => {
    if (Platform.OS === 'ios') void loadCapaIOS();
  }, []);

  const current = usePlayer((s) => s.current);
  // A fila inteira não se lê aqui (28/11, A5 da análise do iPhone): cada vez que o
  // Radio, o Smart Shuffle ou a Jam juntavam músicas, o leitor inteiro redesenhava-se.
  // Basta saber se a que toca é a última; quem precisa do resto lê-o sozinho
  // (`SessaoDoHandoff`, `ReafirmarComandos`).
  const naUltimaDaFila = usePlayer((s) => s.queueIndex >= s.queue.length - 1);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const expanded = usePlayer((s) => s.expanded);
  const filaAberta = useFilaNativa((s) => s.aberta);
  const repeatMode = usePlayer((s) => s.repeatMode);
  const shuffle = usePlayer((s) => s.shuffle);
  const autoplayRadio = usePlayer((s) => s.autoplayRadio);
  const cycleRepeat = usePlayer((s) => s.cycleRepeat);
  const toggleShuffle = usePlayer((s) => s.toggleShuffle);
  const shuffleInteligente = usePlayer((s) => s.shuffleInteligente);
  const showRewindButton = usePlayer((s) => s.showRewindButton);
  const buffering = usePlayer((s) => s.buffering);
  const error = usePlayer((s) => s.error);
  const maquina = usePlayer((s) => s.maquina);
  // A seguir um amigo ("Listen along"): o topo do leitor aberto di-lo, no lugar da marca.
  const seguindoAlguem = useSeguirAmigo((s) => !!s.seguindo);
  // A personalização (10/10, state/aparencia.ts): o topo, o título, a barra, o
  // botão play, os botões de baixo, o flutuar e o fundo.
  const tintaDoMetal = useTintaDoMetal();
  const ap = useAparencia(useShallow((s) => ({
    topo: s.topo, titulo: s.titulo, barra: s.barra, play: s.play, controlos: s.controlos, botoes: s.botoes,
    posterImagem: s.posterImagem, posterMono: s.posterMono,
    flutuar: s.flutuar, fundoLeitor: s.fundoLeitor, brilho: s.brilho, titulos: s.titulos, abrirNasLetras: s.abrirNasLetras,
    letraSobACapa: s.letraSobACapa,
  })));
  // O Liquid Glass (27/11): os botões de baixo numa cápsula de vidro. Só com a opção e o iOS 26.
  const vidro = useVidro();
  // Os símbolos do leitor aberto (16/11): na cor do destaque, ou brancos (a cor
  // da capa fica só no fundo). O mini-player e o aviso de erro seguem o destaque.
  // De onde vem a música, para o "Playing from" (o G1). As que a app meteu
  // (rádio, Smart Shuffle) dizem-no, como no PC (`rotuloDaOrigem`).
  const origemDaFila = usePlayer((s) => s.origemDaFila);
  const sugeridaAgora = usePlayer((s) => !!s.current && s.sugeridas.includes(chaveDaFaixaNaFila(s.current)));
  const doRadioAgora = usePlayer((s) => !!s.current && s.doRadio.includes(chaveDaFaixaNaFila(s.current)));

  const playTrack = usePlayer((s) => s.playTrack);
  const togglePlay = usePlayer((s) => s.togglePlay);
  const next = usePlayer((s) => s.next);
  const prev = usePlayer((s) => s.prev);
  // Um episódio de podcast (9/12): os controlos do transporte mudam (ver PlayerControlRow).
  const eEpisodio = current?.source === 'podcast';
  const velocidadeAgora = usePlayer((s) => s.playbackRate);
  const close = closePlayerSmoothly;
  // O fecho: o SOM desvanece pelo `closeGain` (JavaScript, de 16 em 16 ms);
  // a IMAGEM sai pelo motor nativo, sem ler o `closeGain` (3/10). Lido aqui,
  // redesenhava o leitor inteiro 18 vezes em 300 ms e refazia os nós animados
  // a cada uma -- era o "não está smooth a fechar o mini player".
  const aFechar = usePlayer((s) => s.closing);
  const reducedMotion=useReducedMotion();
  const setExpanded = usePlayer((s) => s.setExpanded);
  // Alguém a ouvir contigo (11/12): o botão entra na fila de baixo, e as outras deslizam.
  const haQuemOuveComigo = useHaQuemOuveComigo();
  useSemSalto(haQuemOuveComigo);
  const seekTo = usePlayer((s) => s.seekTo);
  const setError = usePlayer((s) => s.setError);

  // Rádio: mantém a fila abastecida antes de ela acabar, para não haver
  // silêncio entre a última faixa e a primeira do rádio.
  useAutoplayRadio();

  // Distingue "nunca houve faixa" de "o player foi fechado", para não
  // mandar um delete ao arrancar a app sem nada a tocar.

  // A abertura vive em state/transicaoDoLeitor.ts (2/10): a app de trás recua
  // com ela, e é o RootNavigator que a lê. O arrasto para fechar deixou de ser
  // um `dragY` que só descia a página -- é o cartão do gesto, no mesmo sítio.
  const anim = abertura;
  /**
   * O cartão está a aterrar no mini-player. O leitor já está FECHADO na store
   * (fecha-se no largar): tocar numa música ou no mini a meio é pedir para
   * abrir, e isso tem de ser uma mudança que se veja. Até ao fim da aterragem,
   * o que se desenha continua o do leitor aberto (`aberto`).
   */
  const aterrandoRef = useRef(false);
  const [aterrando, setAterrando] = useState(false);
  /**
   * A aterragem em curso, por número. Uma que foi interrompida (alguém reabriu
   * a meio) não pode acabar depois por cima da abertura: o fim dela fechava o
   * leitor e deixava a app de trás escurecida (4.1.6).
   */
  const aterragemRef = useRef(0);
  /** O dedo está no cartão: nada o põe a mexer por baixo dele. */
  const arrastandoRef = useRef(false);
  /**
   * O raio dos cantos, à parte -- mas no MESMO driver que o resto.
   *
   * Está separado do `anim` só porque tem outra escala: o `anim` vai de -1 a 1
   * para caber o voo de entrada, e o raio só tem duas paragens.
   *
   * O driver não é opcional. Uma vista só tem um nó de propriedades, e assim
   * que UMA delas passa para o driver nativo o React Native leva a vista
   * inteira -- animar outra propriedade da mesma vista a partir do JS deixa de
   * degradar e passa a ATIRAR, no arranque, antes de haver ecrã. Foi o que
   * matou a 1.12.0. O `borderRadius` está na lista do módulo nativo, por isso
   * não há aqui nada a sacrificar.
   */
  const animRaio = useRef(new Animated.Value(0)).current;
  // Partilhado com a cápsula de vidro da música (`state/doca.ts`, 28/11).
  const dragX = deslizeDoMini;
  const widthRef = useRef(W); widthRef.current = W;
  const swiping = useRef(false);
  /*
   * Deslizar o mini-player para a direita fecha o leitor (decisão do João,
   * 3/10). Como o fecho do leitor aberto, o dedo é do Gesture Handler: escreve
   * em `dedoDoMini` no motor nativo e o que se vê é `dragX` mais ele. O
   * JavaScript só decide no fim se fecha. Duas vistas (o mini e a capa
   * pequena), dois eventos: um `Animated.event` só se liga a uma.
   */
  const dedoDoMini = dedoDoMiniPartilhado;
  const eventoDoMini = useMemo(
    () => Animated.event([{ nativeEvent: { translationX: dedoDoMini } }], { useNativeDriver: true }),
    [dedoDoMini],
  );
  const eventoDaCapaNoMini = useMemo(
    () => Animated.event([{ nativeEvent: { translationX: dedoDoMini } }], { useNativeDriver: true }),
    [dedoDoMini],
  );
  // Só para a direita (era o `Math.max(0, dx)`): `state/doca.ts`.
  const dragXVisto = deslizeDoMiniVisto;
  const aoMudarODeslizeDoMini = useCallback((e: PanGestureHandlerStateChangeEvent) => {
    const { state, oldState, translationX, translationY, velocityX } = e.nativeEvent;
    if (state === State.ACTIVE) {
      swiping.current = true; dragX.stopAnimation();
      largarFluidezRef.current?.();
      largarFluidezRef.current = segurarFluidez(700);
      return;
    }
    if (oldState !== State.ACTIVE) return;
    largarFluidezRef.current?.();
    largarFluidezRef.current = null;
    dragX.setValue(Math.max(0, translationX));
    dedoDoMini.setValue(0);
    const voltar = () => Animated.spring(dragX, { toValue: 0, useNativeDriver: true }).start();
    // O `confirmaSwipe` conta a velocidade em pt/ms (a do PanResponder).
    if (state === State.END && confirmaSwipe(translationX, translationY, velocityX / 1000, widthRef.current)) {
      // Sai JÁ, com a velocidade do dedo e no motor nativo, e o vidro da base
      // desce ao mesmo tempo (state/doca.ts). O som desvanece à parte.
      saidaPorDeslizeRef.current = true;
      useDoca.setState({ aFechar: true });
      pedirFluidez(900);
      Animated.spring(dragX, {
        toValue: widthRef.current, velocity: Math.max(0, velocityX), useNativeDriver: true, ...molaIOS(0.32, 1),
      }).start();
      void closePlayerSmoothly().then(() => {
        saidaPorDeslizeRef.current = false;
        useDoca.setState({ aFechar: false });
        // Não fechou (uma Jam que não deixou sair): volta ao sítio.
        if (usePlayer.getState().current) voltar();
      });
    } else voltar();
    setTimeout(() => { swiping.current = false; }, 200);
  }, [dragX, dedoDoMini]);
  // O arrasto volta a 0 quando CHEGA uma música, e não quando ela sai (11/10).
  // Repor ao sair piscava: o motor nativo aplica o 0 antes de o iPhone tirar as
  // vistas do mini do ecrã, e durante um fotograma o mini que acabou de ser
  // deslizado para fora voltava inteiro ao sítio.
  useEffect(()=>{if(!current)return;dragX.setValue(0);dedoDoMini.setValue(0);},[current,dragX,dedoDoMini]);
  /** O fecho começou por um deslize: a saída já vai a caminho. */
  const saidaPorDeslizeRef = useRef(false);
  // Um fecho que NÃO veio do deslize (o "Close player" do VoiceOver, o fim de
  // uma sessão): a linha sai na mesma, no motor nativo, enquanto o som desvanece.
  useEffect(() => {
    if (saidaPorDeslizeRef.current || reducedMotion) return;
    if (aFechar && !usePlayer.getState().expanded) {
      pedirFluidez(700);
      Animated.timing(dragX, { toValue: widthRef.current, duration: 300, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start();
    } else if (!aFechar && usePlayer.getState().current) {
      Animated.spring(dragX, { toValue: 0, useNativeDriver: true }).start();
    }
  }, [aFechar, dragX, reducedMotion]);
  const miniFade=useMemo(()=>dragXVisto.interpolate({inputRange:[0,W],outputRange:[1,0.2],extrapolate:'clamp'}),[dragXVisto,W]);
  /**
   * Os nós animados que dependem da geometria (o voo da capa, o mini-player),
   * guardados entre desenhos (2/10). Eram refeitos a CADA desenho, e um nó novo
   * num estilo é religar o grafo do motor nativo -- o leitor redesenha-se
   * várias vezes ao tocar numa música (faixa, backend, a carregar), justamente
   * a meio da animação. Num ref e não num `useMemo` porque se calculam depois
   * do `if (!current)`, onde um hook não pode estar.
   */
  const nosRef = useRef<{ chave: string; nos: unknown } | null>(null);
  /**
   * A linha tocada e o "aberto" entram nos nós por valores (29/11, A6): faziam parte
   * da chave, e cada toque numa lista (uma origem nova) e cada abrir e fechar
   * desligavam e religavam ~40 nós nativos no mesmo commit em que as molas
   * arrancavam. Agora os nós fazem-se uma vez por geometria.
   * `origemDx`/`origemDy`/`origemEsc`: quanto a linha tocada está para lá do mini
   * (0 sem ela); só contam com a abertura abaixo de 0 (`daOrigem`).
   * `fechadoV`: 1 com o leitor fechado, 0 aberto.
   */
  const origemDx = useRef(new Animated.Value(0)).current;
  const origemDy = useRef(new Animated.Value(0)).current;
  const origemEsc = useRef(new Animated.Value(0)).current;
  const fechadoV = useRef(new Animated.Value(1)).current;
  /**
   * A capa voa da linha em que se tocou (24/12, a gravação do João: saía do canto do
   * mini, a três linhas do dedo). O caminho é o mesmo arco; o que muda é de onde parte:
   * `toque*` é a distância do mini à linha, e gasta-se com a abertura (0 aberta).
   * `semToque`: 1 a partir do mini, 0 a partir de uma linha (que não desce com a doca).
   */
  const toqueDx = useRef(new Animated.Value(0)).current;
  const toqueDy = useRef(new Animated.Value(0)).current;
  const toqueEsc = useRef(new Animated.Value(0)).current;
  const semToque = useRef(new Animated.Value(1)).current;
  /** A linha tocada, do toque ao desenho da prévia. */
  const linhaDoToque = useRef<RectanguloDaCapa | null>(null);
  /** A voar de uma linha (senão não há nada a gastar nem a repor). */
  const daLinha = useRef(false);
  /** O lado da capa da linha escolhida (0 sem ela): as barrinhas dela vão no voo (24/12). */
  const barrasDaLinha = useRef(0);
  const opacidadeDasBarras = useMemo(() => anim.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: 'clamp' }), []);
  /** A abertura acabou, ou fechou-se: da próxima vez a capa volta ao mini. */
  const largarALinha = () => {
    if (!daLinha.current) return;
    daLinha.current = false;
    toqueDx.setValue(0); toqueDy.setValue(0); toqueEsc.setValue(0); semToque.setValue(1);
  };
  /** O centro e o lado da capa grande e do mini, do último desenho (para a origem). */
  const vooRef = useRef<{ full: { x: number; y: number; w: number }; mini: { x: number; y: number; w: number } } | null>(null);

  // Opacidade da capa: "respira" (fade in/out) enquanto a música carrega.
  const pulse = useRef(new Animated.Value(1)).current;
  // A capa GRANDE respira escurecendo (ver o comentário junto do cubo): o
  // mesmo `pulse`, lido ao contrário -- 0,4 de opacidade vira 0,6 de véu preto.
  // Memorizada: uma interpolação nova a cada render é um nó nativo novo, e
  // uma prop nova para a capa memorizada (`CapaDoLeitor`).
  const escurecerCapa = useMemo(() => pulse.interpolate({ inputRange: [0.4, 1], outputRange: [0.6, 0] }), [pulse]);

  const [playlistOpen, setPlaylistOpen] = useState(false);
  // O temporizador nos botões de baixo (15/11): o menu abre junto ao dedo.
  const [menuDoSono, setMenuDoSono] = useState<Ancora | null>(null);
  // O tempo do temporizador não se lê aqui (A5): mudava a cada segundo e redesenhava o
  // leitor inteiro. O botão lê-o sozinho (`BotaoDoTemporizador`), e o ✓ do menu lê-o
  // quando o menu abre.
  const [optionsVisible, setOptionsVisible] = useState(false);
  const ancoraDasOpcoes = useRef<View>(null);
  const [ancora, setAncora] = useState<Ancora | null>(null);
  // Aqui em cima, antes de qualquer `return`: um hook depois de uma saída
  // antecipada muda a ordem dos hooks entre renderizações, e isso já pôs esta
  // app a não arrancar uma vez. O lint apanhou-o -- foi para isto que entrou.
  const depoisDeFechar = useRef<(() => void) | null>(null);


  const abrirOpcoes = () => {
    hapticSelection();
    // Medido no ECRÃ, que é onde o menu se vai colocar. Se a medição falhar
    // não se abre nada: um menu no canto superior esquerdo, longe do botão
    // que se tocou, seria pior do que menu nenhum.
    ancoraDasOpcoes.current?.measureInWindow((x, y, width, height) => {
      setAncora({ x, y, width, height });
      setOptionsVisible(true);
    });
  };
  const [partilhaAberta, setPartilhaAberta] = useState(false);
  const [recomendacoesAbertas, setRecomendacoesAbertas] = useState(false);
  /** O About da música que toca (26/11, item 22): pelas reticências do leitor. */
  const [sobreAberto, setSobreAberto] = useState(false);
  /** O início e o fim da música que toca (1/12, lib/corteDaFaixa.ts): pelas reticências do leitor. */
  const [corteAberto, setCorteAberto] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  /**
   * A capa esta a virar para as letras?
   *
   * A sombra vive numa placa por tras do cubo, e uma placa NAO roda. A meio da
   * volta a perspectiva encolhe a face que se ve -- com a distancia de
   * `size*3` que o cubo usa, a aresta mais afastada chega a ficar ~14% mais
   * baixa -- e a placa, que e um rectangulo parado, espreitava por cima e por
   * baixo dela como uma tira preta. Enquanto o cubo se mexe, a placa apaga-se.
   */
  const [capaARodar, setCapaARodarDeVez] = useState(false);
  // A capa a rodar para as letras a 120 Hz (3/10). Estável: vai para a capa memorizada.
  const setCapaARodar = useCallback((v: boolean) => { if (v) pedirFluidez(1000); setCapaARodarDeVez(v); }, []);
  /** Quem larga os 120 Hz de um gesto em curso (state/fluidez.ts). */
  const largarFluidezRef = useRef<(() => void) | null>(null);
  const sombraAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    // Depressa a sair e devagar a entrar: a sombra tem de desaparecer ANTES de
    // a face encolher o suficiente para a deixar ver, e volta sem se dar por
    // ela quando o cubo assenta.
    Animated.timing(sombraAnim, {
      toValue: capaARodar ? 0 : 1,
      duration: capaARodar ? 90 : 220,
      useNativeDriver: true,
    }).start();
  }, [capaARodar, sombraAnim]);

  const [bodyHeight, setBodyHeight] = useState(0);
  const [bodyContentHeight, setBodyContentHeight] = useState(0);
  // O que a folha nativa da fila (screens/FilaScreen.tsx) pede ao leitor.
  useEffect(() => registarAccoesDaFila({
    abrirSessao: () => setSessaoAberta(true),
    // Como o nome do artista no leitor: baixa o leitor antes de navegar,
    // senão a página abria por trás dele.
    // A fila é uma folha da raiz: o `irPara` fecha-a e abre o artista na
    // pilha do separador onde se está.
    verArtista: (nome) => {
      if (!navigationRef.isReady()) return;
      setExpanded(false);
      irParaNoIphone({ tipo: 'artista', nome });
    },
  }), [setExpanded]);
  const [eqVisible, setEqVisible] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  // Montado aqui porque o PlayerRoot existe enquanto a app existe -- e uma
  // sessao de escuta nao pode depender de um ecra estar aberto.
  useSincroniaDaSessao();
  const [sessaoAberta, setSessaoAberta] = useState(false);
  const temSessao = useOuvirJuntos((s) => !!s.sessao);
  // Num Jam manda a fila partilhada: o topo diz "Jam" e abre o painel dele (24/11;
  // era só o símbolo). O PC continua a calar-se: lá o Jam tem a sua barra.
  const origemNoTopo = temSessao ? ROTULO_DO_JAM : rotuloDaOrigem(origemDaFila, { sugerida: sugeridaAgora, doRadio: doRadioAgora });
  const destinoDoTopo = destinoDaOrigem(origemNoTopo?.alvo ?? null);
  const filaDaSessao = useOuvirJuntos((s) => s.fila);
  const convidadosControlam = useOuvirJuntos((s) => s.sessao?.convidadosControlam);

  const handleTitleLongPress = async () => {
    if (current?.title) {
      await Clipboard.setStringAsync(current.title);
      // O aviso de sempre (vibra e leva a cor do tema): era um segundo toast
      // só do leitor, com um verde escrito à mão (auditoria 2.4 e 6.1).
      avisarFeito('Title copied');
    }
  };

  const visibilityAnim = useRef(new Animated.Value(1)).current;
  // A base de baixo (3/10, state/doca.ts): nas Definições, no Library check e
  // no Importar a música sai com ela.
  const modoDaDoca = useDoca((s) => s.modo);
  // A música do toque, antes de entrar na store (ver `abrirNoToque`): já é o leitor aberto.
  const [previa, setPrevia] = useState<Track | null>(null);
  const shouldHide = escondeACapa({ modo: modoDaDoca, teclado: keyboardVisible, aberto: expanded || !!previa });

  useEffect(() => {
    // Tem de ser nativa. Este valor entra na opacidade de vistas cuja
    // transformacao ja corre no driver nativo, e o React Native passa a vista
    // INTEIRA para nativo quando uma das propriedades la vai -- animar esta a
    // partir do JS a seguir e um erro fatal, nao um degrade.
    Animated.timing(visibilityAnim, {
      toValue: shouldHide ? 0 : 1,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [shouldHide]);


  // Guardar ao ir para segundo plano. inactive (Centro de Controlo) e voltar
  // a active não precisam de reescrever uma sessão que já está publicada.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'background' && usePlayer.getState().current) publishSessionNow();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));

    // Em que ecrãs a música aparece já não se decide aqui: é a base que o sabe
    // (state/doca.ts, alimentada pelo RootNavigator).
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Botões de faixa seguinte/anterior no Lock Screen / Control Center /
  // auscultadores. O expo-video só publica play/pause/seek; o módulo nativo
  // local (modules/duotone-remote-commands) regista next/prev no
  // MPRemoteCommandCenter e reencaminha para a fila do store.
  useEffect(
    () =>
      addRemoteCommandListeners(
        () => usePlayer.getState().next(),
        () => usePlayer.getState().prev()
      ),
    []
  );
  // Os saltos do ecrã bloqueado (20/12): ±15 s, como os do leitor, e não os ±10 s do
  // expo-video. Aparecem num episódio (numa música lá estão o anterior e o seguinte).
  useEffect(() => addSkipListener(SALTO_A_FRENTE_S, saltarNaFaixa), []);

  // Uma chamada, um alarme, um vídeo do Instagram: o iOS tira o áudio e o
  // AVPlayer pára. Isso chegava como uma pausa igual às outras, e a máquina
  // trata as confirmações do motor como FASE e nunca como intenção -- de
  // propósito, senão uma confirmação atrasada ressuscitava a reprodução. O
  // efeito era a música calar-se com a app a mostrar-se a tocar, e ter de se
  // carregar em pausa e outra vez em play para voltar a ouvir.
  //
  // Guarda-se a intenção do instante em que a interrupção COMEÇOU: quando ela
  // acaba já não se sabe, porque a intenção entretanto caiu por nossa mão.
  // Guarda-se também por onde saía o som: o fim compara-a com a de então (ver
  // `deveRetomar`).
  const interrupcao = useRef<{
    tocavaAntes: boolean;
    saidaAntes: Saida | null;
    saidaRemovidaAMeio: boolean;
  } | null>(null);
  useEffect(
    () => {
      // Voltar a tocar, seja por que porta for, fecha o episódio: uma
      // interrupção que nunca teve fim (há chamadas VoIP que não o avisam)
      // não pode decidir nada horas depois.
      const largar = usePlayer.subscribe((s, antes) => {
        if (s.isPlaying && !antes.isPlaying) interrupcao.current = null;
      });
      const deixarDeOuvir = addAudioInterruptionListeners(
        (saida) => {
          const st = usePlayer.getState();
          // Uma pausa de fora mesmo antes (lib/pausaDeFora.ts) pode ter sido
          // desta interrupção, e não da pessoa: conta como "estava a tocar".
          interrupcao.current = { tocavaAntes: st.isPlaying || pausouDeForaHaPouco(), saidaAntes: saida, saidaRemovidaAMeio: false };
          registarNaSessaoDeAudio(
            `interrupted while ${st.isPlaying ? 'playing' : 'paused'} (output ${descreverSaida(saida)})`,
          );
          // O som já está cortado; isto só faz a UI dizer a verdade -- e põe o
          // `wantsPlayRef` a falso, que é o que impede o watchdog de ver uma
          // posição parada e julgar que o stream encravou.
          st.pausePlayback();
        },
        (oSistemaPede, saida) => {
          const i = interrupcao.current;
          interrupcao.current = null;
          const retomar = deveRetomar({
            tocavaAntes: i?.tocavaAntes ?? false,
            oSistemaPede,
            saidaAntes: i?.saidaAntes,
            saidaDepois: saida,
            saidaRemovidaAMeio: i?.saidaRemovidaAMeio,
          });
          const st = usePlayer.getState();
          registarNaSessaoDeAudio(
            `audio returned, system ${oSistemaPede ? 'asks' : 'does not ask'} to resume `
            + `(output ${descreverSaida(saida)}) -> ${retomar && !st.isPlaying ? 'resumed' : 'stays paused'}`,
          );
          // O `isPlaying` na condição não é zelo a mais: se a pessoa carregou
          // em play durante a interrupção, já está a tocar e o toggle
          // pausava-a.
          if (retomar && !st.isPlaying) void st.togglePlay();
        }
      );
      return () => {
        largar();
        deixarDeOuvir();
      };
    },
    []
  );

  // Tirar os auscultadores. O iOS pausa o AVPlayer sozinho, mas a app ficava a
  // achar que estava a tocar: botão em play, Lock Screen desalinhado, e com o
  // crossfade só um dos dois motores parado.
  //
  // Voltar a ligar NÃO retoma -- como no Spotify. É por isso que não há aqui
  // um segundo handler: a ausência dele é a decisão.
  useEffect(
    () =>
      addAudioOutputRemovedListener(() => {
        const st = usePlayer.getState();
        // Ainda no AirPlay: não se tirou nada (22/12, `saidaDesapareceu`). O iOS pode ter
        // parado o motor na mesma, por isso toca-se outra vez se ainda se quer tocar.
        const agora = lerSaidaDeAudio();
        if (!saidaDesapareceu(agora)) {
          registarNaSessaoDeAudio(`output removed, but still on ${descreverSaida(agora)}: keeps playing`);
          setTimeout(() => { const s = usePlayer.getState(); if (s.isPlaying && !interrupcao.current) s._yt?.play(); }, 300);
          return;
        }
        // A meio de uma chamada isto NÃO apaga a intenção: com AirPods o iOS
        // troca de perfil e diz que a saída desapareceu, e a música nunca mais
        // voltava (16/9). Quem decide no fim é a comparação das saídas; o
        // aviso só conta num binário que não as traz.
        if (interrupcao.current) interrupcao.current.saidaRemovidaAMeio = true;
        registarNaSessaoDeAudio(
          `output removed${interrupcao.current ? ' during an interruption' : ''}`,
        );
        if (st.isPlaying) st.pausePlayback();
      }),
    []
  );

  // Os atalhos da Siri. Não passam pelo `togglePlay` de propósito: quem fala
  // não vê o estado antes de falar, e dizer "tocar" com a música já a tocar
  // não pode pausá-la. A decisão está em lib/comandosDaSiri.ts, testada.
  useEffect(
    () =>
      addIntentListener((comando) => {
        const st = usePlayer.getState();
        const accao = accaoParaComando(comando, {
          aTocar: st.isPlaying,
          temFaixa: !!st.current,
        });
        if (accao === 'tocar' || accao === 'pausar') void st.togglePlay();
        else if (accao === 'seguinte') void st.next();
        else if (accao === 'anterior') void st.prev();
        else if (accao === 'saltar-seguinte') saltarASeguinte();
        // A Siri a tocar sem abrir a app (7/12): as mesmas ações das rápidas do ícone.
        else if (accao === 'continuar' || accao === 'mistura-do-dia' || accao === 'baralhar-gostadas') {
          void executarAtalhoDoIcone(accao, (titulo, detalhe) => { avisarInfo(titulo, detalhe); }).catch(() => {});
        }
      }),
    []
  );

  // A fila mudou -> reafirmar: na folha `ReafirmarComandos`, que lê o tamanho dela.
  const reafirmar = <ReafirmarComandos current={current} repeatMode={repeatMode} shuffle={shuffle} isPlaying={isPlaying}
    temSessao={temSessao} filaDaSessao={filaDaSessao} convidadosControlam={convidadosControlam} />;

  // Pulsar suave da capa durante o carregamento; volta a opaco quando toca.
  //
  // Só depois de `ESPERA_ANTES_DE_RESPIRAR_MS` (15/11). Cada skip passa por
  // "a carregar", e quase sempre por menos de meio segundo: a capa começava a
  // escurecer em cima do recuo e do cruzamento e voltava logo a seguir, e esse
  // piscar lia-se como mais um travão. Agora só respira o que demora de facto.
  useEffect(() => {
    if (buffering) {
      let loop: Animated.CompositeAnimation | null = null;
      const espera = setTimeout(() => {
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(pulse, { toValue: 0.4, duration: 750, useNativeDriver: true }),
            Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true }),
          ])
        );
        loop.start();
      }, ESPERA_ANTES_DE_RESPIRAR_MS);
      // O som está a sair (`somAChegar.ts`): a capa que se fecha já não pode estar escurecida.
      const largar = ouvirSomAChegar(() => {
        clearTimeout(espera);
        loop?.stop();
        Animated.timing(pulse, { toValue: 1, duration: 120, useNativeDriver: true }).start();
      });
      return () => { clearTimeout(espera); loop?.stop(); largar(); };
    }
    Animated.timing(pulse, { toValue: 1, duration: 250, useNativeDriver: true }).start();
  }, [buffering, pulse]);

  // Aberto só com faixa: o `playTrack` de uma lista pode abrir antes de a
  // faixa chegar, e sem leitor por cima a app de trás ficava escurecida.
  const temFaixa = !!current;
  /**
   * A primeira música (30/11, o vídeo do João): sem música antes, o leitor monta-se
   * INTEIRO no toque (a capa 3D, o motor, o fundo). O React corre primeiro os efeitos
   * dos filhos todos e só depois os daqui, por isso as molas arrancavam ~200 ms
   * depois, no instante em que o trabalho nativo desses filhos prendia a thread da
   * interface (~130 ms). As molas contam o tempo no nativo: o primeiro fotograma
   * visível já vinha a meio da abertura -- o "freeze" e o salto. Aí, e só aí, as
   * molas de abrir arrancam dois fotogramas depois (`depoisDoFotograma`), já com a
   * thread livre, e a abertura vê-se do princípio. Com música a tocar nada muda.
   */
  const esperaDaAbertura = useRef<(() => void) | null>(null);
  const esperaDaOrigem = useRef<(() => void) | null>(null);
  const tinhaFaixaNaAbertura = useRef(false);
  useEffect(() => () => { esperaDaAbertura.current?.(); esperaDaOrigem.current?.(); }, []);

  /**
   * A abertura no próprio toque (30/11, `state/aberturaNoToque.ts`; a proposta da
   * `docs/abertura-do-leitor-maquete.html`, aprovada pelo João). Nos vídeos dele o
   * leitor começava a abrir ~470 ms depois de o dedo largar e ficava ~100 ms preso no
   * primeiro fotograma: a música nova e o `expanded` chegavam no mesmo `set`, e as
   * molas arrancavam neste efeito, o último a correr depois dos efeitos dos filhos
   * todos (o motor, a capa, a cor...). Agora o `playTrack` chama a `abrirNoToque`
   * antes de qualquer espera: as molas arrancam já (no iOS a mola nativa vai direta
   * à thread da interface), e o leitor desenha a música tocada (`previa`) com a capa
   * PEQUENA da lista, que já está descodificada. A grande, o fundo e o resto trocam
   * quando a mola assenta (`largarPrevia`). Se o `playTrack` não chegar a abrir
   * (falhou, outro toque ganhou), a rede de segurança fecha-o.
   */
  const abertaNoToque = useRef(false);
  /**
   * O leitor fica montado sem música (1/12, o vídeo do João). Fechado pelo X, o
   * leitor desmontava-se todo, e a música seguinte voltava a montá-lo inteiro no
   * toque (o leitor, a capa 3D, o motor): ~650 ms do dedo à capa, com o mini sem capa
   * pelo meio, e o `app_events` com as molas aos 394 ms e o JavaScript preso 340 ms.
   * Agora fica montado com a última música, escondido e parado (`parado`), e a
   * seguinte abre no toque como as outras.
   *
   * A primeira de todas também (27/12): com a app aberta e quieta, monta-se sem música
   * nenhuma (`useLeitorAdiantado`). Não com a folha da Jam aberta, que muda de sítio.
   */
  const ultimaRef = useRef<Track | null>(null);
  if (current) ultimaRef.current = current;
  const adiantado = useLeitorAdiantado(!ultimaRef.current && !sessaoAberta);
  if (adiantado && !ultimaRef.current) ultimaRef.current = SEM_MUSICA;
  /** A abertura no toque foi a de uma música sem outra a tocar: o voo da linha não corre. */
  const entrouNoToque = useRef(false);
  /** A música que tocava no toque: até a nova chegar, o leitor mostra a prévia. */
  const atualNoToque = useRef<string | null>(null);
  const segurancaDoToque = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (segurancaDoToque.current) clearTimeout(segurancaDoToque.current); }, []);
  /**
   * As molas do toque esperam pela prévia no ecrã (1/12, o vídeo do João a 60 fps
   * e as medições da 7.6.0). A folha só se vê quando a prévia chega (o `aberto`), e
   * a mola, arrancada no dedo, corria às escondidas: o primeiro fotograma já vinha a
   * ~60 % do caminho. Agora arranca logo a seguir à prévia, e a folha
   * sobe desde baixo. A rede (`ESPERA_MAXIMA_DA_PREVIA_MS`) arranca-as na mesma.
   */
  const molasNaPrevia = useRef(false);
  const fotogramaDaPrevia = useRef<(() => void) | null>(null);
  const redeDaPrevia = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Com uma linha escolhida, as molas não arrancam antes disto (24/12, `SELECAO_MS`). */
  const molasSoDepoisDe = useRef(0);
  /** A prévia à espera de a linha acender. À parte: a rede arranca as molas sem a deitar fora. */
  const previaDepoisDaLinha = useRef<(() => void) | null>(null);
  /** A mola de abrir já assentou (e a prévia saiu, se a música já estava na store). */
  const molaDeAbrirAssentou = useRef(false);
  const largarEsperasDoToque = () => {
    molasNaPrevia.current = false;
    previaDepoisDaLinha.current?.();
    previaDepoisDaLinha.current = null;
    fotogramaDaPrevia.current?.();
    fotogramaDaPrevia.current = null;
    if (redeDaPrevia.current) { clearTimeout(redeDaPrevia.current); redeDaPrevia.current = null; }
  };
  useEffect(() => () => largarEsperasDoToque(), []);
  /** No fim da mola de abrir: a prévia sai e entra o que pesa (a capa grande). */
  const largarPrevia = () => {
    if (!usePlayer.getState().expanded) return; // a rede de segurança decide
    if (segurancaDoToque.current) { clearTimeout(segurancaDoToque.current); segurancaDoToque.current = null; }
    // No relatório, ao lado do pior fotograma (2/12): a troca para a capa grande não
    // pode cair com a folha ainda a mexer.
    marcarNaAbertura('capa');
    setPrevia((p) => (p ? null : p));
  };
  // As molas de abrir (1) e de fechar (0): o efeito de baixo e a abertura no toque.
  const arrancarMolas = (alvo: 0 | 1) => {
    // Molas do iOS (2/10): abrir com um ressalto mínimo, fechar sem nenhum.
    const mola = alvo ? { ...molaIOS(MOLA_DE_ABRIR.resposta, MOLA_DE_ABRIR.amortecimento), ...REPOUSO_DA_ABERTURA } : molaIOS(0.42, 0.92);
    const ir = (valor: Animated.Value, para: number) =>
      Animated.spring(valor, { toValue: para, useNativeDriver: true, ...mola });
    if (alvo) marcarNaAbertura('molas');
    // O vidro dos botões do topo: com a folha parada à vista, e nunca a sair.
    if (alvo && !arrastandoRef.current) formarVidroDoLeitor(tempoAteAssentar(MOLA_DE_ABRIR.resposta, MOLA_DE_ABRIR.amortecimento));
    else desfazerVidroDoLeitor();
    molaDeAbrirAssentou.current = false;
    // Cada uma por si, NUNCA num `Animated.parallel` (2/10). Fechar pelo X tira a
    // faixa: a capa desmonta, o `animRaio` fica sem quem o use e o React
    // Native PÁRA-lhe a animação (o `__detach` de um valor sem filhos) -- e um
    // `parallel` pára as irmãs com ela. A abertura ficava presa no 1, e a app
    // de trás recuada e escura.
    // Fechar a meio da abertura: a capa vai para o mini, e não para a linha de onde veio.
    if (!alvo && daLinha.current) { ir(toqueDx, 0).start(); ir(toqueDy, 0).start(); ir(toqueEsc, 0).start(); ir(semToque, 1).start(); }
    ir(anim, alvo).start(({ finished }) => {
      if (finished) {
        largarALinha();
        setOrigemDaEntrada((o) => (o ? null : o));
        if (alvo) { molaDeAbrirAssentou.current = true; marcarNaAbertura('fim'); largarPrevia(); }
      }
      // Rede de segurança: sem faixa não há leitor por cima, e uma abertura que
      // ficasse a meio deixava a app de trás escura e recuada.
      else if (!usePlayer.getState().current) { anim.setValue(0); largarALinha(); }
    });
    ir(animRaio, alvo).start();
    // O cartão do gesto volta ao repouso (uma volta ou uma aterragem
    // interrompida a meio) -- à parte, para quem agarrar o cartão não parar a
    // abertura com ele. Nunca com o dedo lá.
    if (alvo && !arrastandoRef.current) {
      Animated.parallel([ir(cartaoX, 0), ir(cartaoY, 0), ir(cartaoEsc, 1), ir(arrasto, 0), ir(aterrar, 0)]).start();
      const ge = gestoRef.current;
      ge.baseDx = 0; ge.baseDy = 0; ge.tx = 0; ge.ty = 0; ge.esc = 1; ge.g = 0;
    }
  };
  const abrirNoToqueRef = useRef<(faixa: Track) => boolean>(() => false);
  abrirNoToqueRef.current = (faixa: Track) => {
    const st = usePlayer.getState();
    // Só com o leitor já montado: a primeira música antes de ele se adiantar, com o dedo no
    // cartão ou com a fila por cima, abre como antes. A recusa vai para a medição
    // (30/11: na 7.5.1 todas as aberturas do João foram pelo caminho antigo, e não
    // se sabia porquê).
    const motivo = !ABRIR_NO_TOQUE ? 'desligado' : Platform.OS !== 'ios' ? 'plataforma'
      : !st.current && !ultimaRef.current ? 'sem-leitor' : st.expanded ? 'ja-aberto'
      : arrastandoRef.current ? 'a-arrastar' : useFilaNativa.getState().aberta ? 'fila-aberta' : null;
    if (motivo) {
      comecarMedicaoDaAbertura('efeito', motivo);
      return false;
    }
    // A pousar no mini (fechou-se a arrastar há menos de ~0,8 s): a aterragem deixa
    // de contar e abre-se daqui, como o efeito do `expanded` sempre fez. Recusar
    // aqui mandava para o caminho antigo quem fecha e toca logo noutra.
    const aAterrar = aterrandoRef.current;
    if (aAterrar) {
      aterragemRef.current++;
      aterrandoRef.current = false;
      setAterrando(false);
    }
    comecarMedicaoDaAbertura('toque', aAterrar ? 'cancelou-a-aterragem' : null);
    esperaDaAbertura.current?.();
    esperaDaAbertura.current = null;
    abertaNoToque.current = true;
    entrouNoToque.current = !st.current;
    atualNoToque.current = st.current ? `${st.current.source}:${st.current.sourceId}` : null;
    pedirFluidez(900);
    fechadoV.setValue(0);
    // As molas arrancam quando a prévia estiver no ecrã (`arrancarNaPrevia`), e não
    // já: até lá a folha não se vê, e a mola corria às escondidas (1/12).
    largarEsperasDoToque();
    const linha = origemValida(H);
    linhaDoToque.current = reducedMotion ? null : linha;
    limparOrigem();
    // A linha acende já e vê-se antes de a folha subir (24/12, state/linhaEscolhida.ts).
    if (linha) escolherLinha(faixa);
    molasSoDepoisDe.current = linha ? Date.now() + SELECAO_MS : 0;
    // O endereço do áudio pede-se já: a espera da seleção não atrasa o som.
    if (!offline) aquecerAoTocar(faixa);
    molasNaPrevia.current = true;
    redeDaPrevia.current = setTimeout(arrancarNaPrevia, ESPERA_MAXIMA_DA_PREVIA_MS);
    const mostrarAPrevia = () => {
      barrasDaLinha.current = linhaDoToque.current?.largura ?? 0;
      setPrevia(faixa);
    };
    // Na tarefa a seguir à da linha: na mesma saíam juntas, e ela não se via.
    if (linha) previaDepoisDaLinha.current = logoASeguir(() => { previaDepoisDaLinha.current = null; mostrarAPrevia(); });
    else mostrarAPrevia();
    // A capa grande começa a chegar já (2/12), e não quando a música entra na store
    // (~0,3 s depois): troca quando a folha pára, e tem de lá estar.
    if (!offline) preCarregarCapasGrandes([comCatalogo(faixa)]);
    if (segurancaDoToque.current) clearTimeout(segurancaDoToque.current);
    segurancaDoToque.current = setTimeout(() => {
      segurancaDoToque.current = null;
      if (usePlayer.getState().expanded) return;
      // O `playTrack` não abriu (falhou, ou outro toque ganhou): volta ao mini.
      largarEsperasDoToque();
      abertaNoToque.current = false;
      entrouNoToque.current = false;
      setPrevia(null);
      arrancarMolas(0);
    }, SEGURANCA_DO_TOQUE_MS);
    return true;
  };
  /**
   * A prévia já está no ecrã: as molas de abrir arrancam, e a música nova entra a
   * seguir (24/12, `esperarQueAFolhaArranque`). Não espera que a folha assente (8/12,
   * o plano da fluidez): o som começa enquanto ela sobe.
   */
  const arrancarNaPrevia = () => {
    if (!molasNaPrevia.current) return;
    if (redeDaPrevia.current) { clearTimeout(redeDaPrevia.current); redeDaPrevia.current = null; }
    // A prévia chegou antes de a linha se ver o bastante: espera só o que falta.
    const falta = molasSoDepoisDe.current - Date.now();
    if (falta > 4) { redeDaPrevia.current = setTimeout(arrancarNaPrevia, falta); return; }
    molasNaPrevia.current = false;
    fotogramaDaPrevia.current?.();
    fotogramaDaPrevia.current = null;
    pedirFluidez(900);
    arrancarMolas(1);
    folhaArrancou();
  };
  // O leitor a abrir fecha o teclado (28/12, o vídeo do João): a tocar numa música de uma
  // conversa a escrever, ele ficava por cima do leitor e tapava os botões. No próprio toque,
  // e no `expanded` para quem abre sem passar por ele (a primeira música, um link).
  useEffect(() => registarAberturaNoToque((faixa) => {
    const abriu = abrirNoToqueRef.current(faixa);
    if (abriu) Keyboard.dismiss();
    return abriu;
  }), []);
  useEffect(() => { if (expanded) Keyboard.dismiss(); }, [expanded]);
  // As marcas da medição (state/medicaoDaAbertura.ts): sem medição em curso, nada.
  useLayoutEffect(() => {
    if (!previa) return;
    marcarNaAbertura('previa');
    // Na tarefa seguinte à da prévia: o commit já seguiu para a thread que desenha (`logoASeguir`).
    if (molasNaPrevia.current && !fotogramaDaPrevia.current) {
      fotogramaDaPrevia.current = logoASeguir(() => { fotogramaDaPrevia.current = null; arrancarNaPrevia(); });
    }
  }, [previa]);
  useLayoutEffect(() => { marcarNaAbertura('faixa'); }, [current?.sourceId]);
  // O som da música nova (2/12): a primeira confirmação do motor de que está a tocar.
  // Pelo `subscribe` e não por um seletor: não redesenha o leitor.
  useEffect(() => usePlayer.subscribe?.((s, antes) => {
    if (s.current !== antes.current) marcarALojaNaAbertura();
    if (s.playbackConfirmed && !antes.playbackConfirmed) marcarNaAbertura('som');
  }), []);

  useEffect(() => {
    const alvo = expanded && temFaixa ? 1 : 0;
    // Abrir e fechar a 120 Hz (3/10, state/fluidez.ts).
    pedirFluidez(900);
    esperaDaAbertura.current?.();
    esperaDaAbertura.current = null;
    const acabouDeMontar = temFaixa && !tinhaFaixaNaAbertura.current;
    tinhaFaixaNaAbertura.current = temFaixa;
    // Abriu no toque (30/11): as molas já correm para o 1 desde o dedo. Arrancá-las
    // outra vez parava-as a meio e perdia a velocidade.
    if (alvo && abertaNoToque.current) {
      abertaNoToque.current = false;
      // A música entrou depois de a mola assentar (2/12): a prévia sai agora, que o
      // fim da mola já passou e não a vai largar.
      if (molaDeAbrirAssentou.current) largarPrevia();
      return;
    }
    abertaNoToque.current = false;
    // A fechar, a prévia sai com ele (senão o "aberto" continuava aceso).
    if (!alvo) setPrevia((p) => (p ? null : p));
    if (aterrandoRef.current) {
      // A aterrar: o leitor já está fechado, e ela acaba sozinha (com a
      // abertura a 0). Uma faixa que muda a meio não a interrompe.
      if (!alvo) return;
      // Pediram para abrir a meio (uma música tocada, o mini): ela deixa de
      // contar, e o cartão volta ao sítio com a mola de abrir.
      aterragemRef.current++;
      aterrandoRef.current = false;
      setAterrando(false);
    }
    // Corre sempre: com tudo já no sítio, as molas acabam logo (`arrancarMolas`).
    const arrancar = () => arrancarMolas(alvo);
    // O leitor acabou de se montar (a primeira música): as molas esperam que a
    // thread da interface o desenhe (ver `esperaDaAbertura`).
    if (acabouDeMontar && alvo) {
      esperaDaAbertura.current = depoisDoFotograma(() => { esperaDaAbertura.current = null; pedirFluidez(900); arrancar(); });
      return;
    }
    arrancar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  // Sem a faixa nas dependências (2/10): mudar de música com o leitor aberto
  // não tem nada a animar aqui, e eram sete molas a arrancar no instante do skip.
  }, [expanded, temFaixa]);

  /**
   * A capa entra a voar da linha que foi tocada.
   *
   * Só quando o player estava ESCONDIDO: trocar de faixa com o mini já no
   * ecrã não pode fazer a capa saltar para fora e voltar -- ela já lá está.
   *
   * Declarado a seguir ao efeito de cima de propósito: os dois correm quando a
   * faixa muda, e o último a correr é que manda no `anim`.
   */
  const [origemDaEntrada, setOrigemDaEntrada] = useState<RectanguloDaCapa | null>(null);
  const tinhaFaixa = useRef(false);
  useEffect(() => {
    esperaDaOrigem.current?.();
    esperaDaOrigem.current = null;
    const temAgora = !!current;
    const entrou = temAgora && !tinhaFaixa.current;
    tinhaFaixa.current = temAgora;
    if (!entrou) { limparOrigem(); return; }
    // Aberta no toque com o leitor parado (1/12): as molas correm desde o dedo, do
    // mini. O voo pô-las-ia a -1 a meio da abertura.
    if (entrouNoToque.current) { entrouNoToque.current = false; limparOrigem(); return; }

    const origem = origemValida(H);
    limparOrigem();
    // Sem medição válida (a lista rolou, a linha desmontou, veio de outro
    // sítio que não uma lista), ou com menos animação pedida ao sistema, o
    // player entra exactamente como sempre entrou.
    if (!origem || reducedMotion) return;

    setOrigemDaEntrada(origem);
    pedirFluidez(900);
    // A distância da linha tocada até ao mini, já nos nós (A6): sem a refazer.
    const g = vooRef.current;
    if (g) {
      origemDx.setValue(origem.x + origem.largura / 2 - g.mini.x);
      origemDy.setValue(origem.y + origem.altura / 2 - g.mini.y);
      origemEsc.setValue((origem.largura - g.mini.w) / g.full.w);
    }
    anim.setValue(-1);
    animRaio.setValue(0);
    // A mola do iOS, como o resto da transição (era a `speed`/`bounciness` do RN).
    // Entrar é sempre a primeira música (o leitor acabou de se montar): as molas
    // esperam que a thread da interface o desenhe (`esperaDaAbertura`, 30/11). O
    // destino lê-se no arranque: pode ter fechado durante a espera.
    const mola = molaIOS(0.55, 0.86);
    esperaDaOrigem.current = depoisDoFotograma(() => {
      esperaDaOrigem.current = null;
      pedirFluidez(900);
      const st = usePlayer.getState();
      const para = st.expanded && st.current ? 1 : 0;
      Animated.spring(animRaio, { toValue: para, useNativeDriver: true, ...mola }).start();
      Animated.spring(anim, { toValue: para, useNativeDriver: true, ...mola })
        .start(({ finished }) => { if (finished) setOrigemDaEntrada(null); });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.sourceId]);

  /**
   * Arrastar para baixo, de QUALQUER ponto da página, para fechar o
   * now-playing. Estava só no cabeçalho, que é uma faixa estreita.
   *
   * O que impede isto de roubar os gestos de quem está por dentro é ser um
   * responder da fase NORMAL e não de captura: a negociação começa no nó mais
   * fundo tocado e sobe, por isso quem estiver lá dentro decide primeiro.
   * Em concreto, e sem precisar de exceções escritas à mão:
   *
   *  - as letras vivem num `ScrollView`, que fica com os arrastos verticais;
   *  - o cubo reclama em captura, mas só gestos horizontais (`acceptsCubeSwipe`);
   *  - a fila e o equalizador são folhas irmãs desta vista, não descendentes,
   *    portanto nunca chegam sequer a ver este gesto.
   *
   * O limiar subiu de 6 para 12 px, com a mesma dominância vertical de 1,5x que
   * o `swipeClose` usa: sobre a página inteira há botões por todo o lado, e 6 px
   * de deriva ao carregar num deles não pode começar a fechar o ecrã.
   */
  /**
   * O gesto de fechar (2/10, docs/transicao-do-leitor.html): a página encolhe
   * para um cartão que segue o dedo, e ao largar aterra no mini-player com a
   * velocidade do dedo. Antes só descia, como uma página plana.
   *
   * O que precisa da geometria lê-a do `geometriaRef` (atualizado em cada
   * desenho): o PanResponder é criado uma vez e não vê os valores novos.
   */
  const geometriaRef = useRef<{ H: number; geo: Geometria }>({
    H: 800,
    geo: { pivo: { x: 200, y: 320 }, capa: { x: 200, y: 300, lado: 380 }, mini: { x: 40, y: 760, lado: 48 } },
  });
  const gestoRef = useRef({ tx: 0, ty: 0, esc: 1, g: 0, baseDx: 0, baseDy: 0 });

  const aterrarNoMini = (vx: number, vy: number) => {
    const { geo } = geometriaRef.current, ge = gestoRef.current;
    // A velocidade do dedo na direção do mini-player: o cartão continua com ela.
    const vn = velocidadeDeAterragem(geo, ge, vx, vy);
    const alvo = destinoNoMini(geo);
    const minha = ++aterragemRef.current;
    aterrandoRef.current = true;
    setAterrando(true);
    // Fechado já, no largar (ver `aterrandoRef`). O efeito do `expanded` vê a
    // aterragem e não mexe na abertura: é ela que a põe a 0 no fim.
    if (usePlayer.getState().expanded) setExpanded(false);
    hapticSelection();
    const mola = molaIOS(0.5, 0.86);
    // Todas com a MESMA mola e a velocidade na mesma proporção do caminho: andam
    // juntas, e a capa nunca descola do cartão. O repouso é o que se vê (meio
    // ponto, 0,2% da escala): com limiares de velocidade minúsculos a cauda da
    // mola durava mais meio segundo, com o mini-player ainda por tocar.
    const ir = (valor: Animated.Value, para: number, de: number, perto: number, devagar: number) => Animated.spring(valor, {
      toValue: para, velocity: vn * (para - de), useNativeDriver: true, ...mola,
      restDisplacementThreshold: perto, restSpeedThreshold: devagar,
    });
    Animated.parallel([
      ir(cartaoX, alvo.tx, ge.tx, 0.5, 8),
      ir(cartaoY, alvo.ty, ge.ty, 0.5, 8),
      ir(cartaoEsc, alvo.esc, ge.esc, 0.002, 0.02),
      ir(aterrar, 1, 0, 0.004, 0.04),
    ]).start(() => {
      // Interrompida (alguém reabriu a meio): quem reabriu já tratou de tudo.
      if (aterragemRef.current !== minha) return;
      // Tudo no mini-player: a abertura a 0 e o cartão em repouso no mesmo
      // instante -- o que se vê é o mesmo.
      anim.setValue(0);
      animRaio.setValue(0);
      largarALinha();
      reporGesto();
      ge.baseDx = 0; ge.baseDy = 0; ge.tx = 0; ge.ty = 0; ge.esc = 1; ge.g = 0;
      aterrandoRef.current = false;
      setAterrando(false);
      setOrigemDaEntrada((o) => (o ? null : o));
    });
  };

  const voltarAoSitio = (vy: number) => {
    formarVidroDoLeitor(tempoAteAssentar(0.42, 0.8));
    const ge = gestoRef.current;
    // u vai de 1 a 0; continuar o dedo é u a crescer primeiro.
    const vu = velocidadeDeVolta(ge, vy);
    const mola = molaIOS(0.42, 0.8);
    const ir = (valor: Animated.Value, para: number, de: number, limiar: number) => Animated.spring(valor, {
      toValue: para, velocity: (de - para) * vu, useNativeDriver: true, ...mola,
      restDisplacementThreshold: limiar, restSpeedThreshold: limiar,
    });
    Animated.parallel([
      ir(cartaoX, 0, ge.tx, 0.25),
      ir(cartaoY, 0, ge.ty, 0.25),
      ir(cartaoEsc, 1, ge.esc, 0.0015),
      ir(arrasto, 0, ge.g, 0.002),
    ]).start(({ finished }) => { if (finished) { ge.baseDx = 0; ge.baseDy = 0; ge.tx = 0; ge.ty = 0; ge.esc = 1; ge.g = 0; } });
  };

  // A página nasce um terço do ecrã abaixo e sobe; no gesto, vai com o cartão.
  // O pivô do crescer é (50%, 40%) -- o mesmo da capa no `vooDaMoldura` --, mas
  // feito com uma translação e não com `transformOrigin`: o RN escala à volta
  // do centro (50%), e 0,1·H·(escala − 1) leva esse centro para os 40%.
  const folhaSubir = useMemo(() => Animated.add(
    Animated.add(
      anim.interpolate({ inputRange: [0, 1], outputRange: [H * 0.314, 0], extrapolate: 'extend' }),
      cartaoYVisto,
    ),
    Animated.multiply(Animated.add(folhaEscala, -1), H * 0.1),
  ), [anim, H]);

  const fecharRef = useRef({ aterrarNoMini, voltarAoSitio });
  fecharRef.current = { aterrarNoMini, voltarAoSitio };

  /**
   * Arrastar para baixo, de QUALQUER ponto da página, para fechar o
   * now-playing. Estava só no cabeçalho, que é uma faixa estreita.
   *
   * O que impede isto de roubar os gestos de quem está por dentro é ser um
   * responder da fase NORMAL e não de captura: a negociação começa no nó mais
   * fundo tocado e sobe, por isso quem estiver lá dentro decide primeiro.
   * Em concreto, e sem precisar de exceções escritas à mão:
   *
   *  - as letras vivem num `ScrollView`, que fica com os arrastos verticais;
   *  - o cubo reclama em captura, mas só gestos horizontais (`acceptsCubeSwipe`);
   *  - a fila e o equalizador são folhas irmãs desta vista, não descendentes,
   *    portanto nunca chegam sequer a ver este gesto.
   *
   * O limiar subiu de 6 para 12 px, com a mesma dominância vertical de 1,5x que
   * o `swipeClose` usa: sobre a página inteira há botões por todo o lado, e 6 px
   * de deriva ao carregar num deles não pode começar a fechar o ecrã.
   */
  /*
   * Desde 3/10 o dedo é do Gesture Handler, na thread da interface: o cartão
   * segue-o mesmo com o JavaScript ocupado (a música nova a montar-se, um
   * download a acabar), que era o "encrava e dá snap". O dedo escreve-se
   * direto em `dedoX`/`dedoY` (`Animated.event` nativo) e o que se desenha é
   * o valor de sempre mais o dele (state/transicaoDoLeitor.ts). O JavaScript só
   * entra no princípio (parar o que estava a andar) e no fim: junta o dedo nos
   * valores de sempre, no mesmo fotograma, e lança as molas de antes.
   * Ativa com 12 pt para baixo e falha com 16 pt para o lado (o cubo, a barra).
   */
  const eventoDoDedo = useMemo(
    () => Animated.event([{ nativeEvent: { translationX: dedoX, translationY: dedoY } }], { useNativeDriver: true }),
    [],
  );
  const aoMudarOGesto = useCallback((e: PanGestureHandlerStateChangeEvent) => {
    const { state, oldState, translationX, translationY, velocityX, velocityY } = e.nativeEvent;
    const ge = gestoRef.current;
    if (state === State.ACTIVE) {
      desfazerVidroDoLeitor();
      // O dedo no cartão a 120 Hz, e a aterragem a seguir (state/fluidez.ts).
      largarFluidezRef.current?.();
      largarFluidezRef.current = segurarFluidez(900);
      // Um cartão apanhado a meio da volta ao sítio continua de onde está.
      arrastandoRef.current = true;
      let tx = 0, ty = 0;
      cartaoX.stopAnimation((v) => { tx = v; });
      cartaoY.stopAnimation((v) => { ty = v; });
      cartaoEsc.stopAnimation();
      arrasto.stopAnimation();
      ge.baseDx = deLadoInverso(tx);
      ge.baseDy = ty > 0 ? ty / 0.62 : 0;
      return;
    }
    if (oldState !== State.ACTIVE) return;
    arrastandoRef.current = false;
    largarFluidezRef.current?.();
    largarFluidezRef.current = null;
    // O dedo passa para os valores de sempre, e volta a 0, no mesmo fotograma.
    const c = cartaoDoArrasto(ge.baseDx + translationX, ge.baseDy + translationY, geometriaRef.current.H);
    ge.g = c.g; ge.esc = c.esc; ge.tx = c.tx; ge.ty = c.ty;
    cartaoX.setValue(c.tx);
    cartaoY.setValue(c.ty);
    cartaoEsc.setValue(c.esc);
    arrasto.setValue(c.g);
    dedoX.setValue(0);
    dedoY.setValue(0);
    // A velocidade do Gesture Handler já vem em pontos por segundo.
    if (state === State.END && deveFechar(ge, velocityY)) fecharRef.current.aterrarNoMini(velocityX, velocityY);
    else fecharRef.current.voltarAoSitio(state === State.END ? velocityY : 0);
  }, []);

  // Estado do botão "guardar" da faixa atual (reinicia a cada nova música).
  const [saved, setSaved] = useState(false);
  const [dbTrackId, setDbTrackId] = useState<string | null>(null);
  useEffect(() => {
    if (!current) {
      setSaved(false);
      setDbTrackId(null);
      return;
    }
    let active=true;
    if(offline){
      if(offlineId)void readLikedSongsCache(offlineId).then(tracks=>{
        if(!active)return;
        const t=tracks.find(t=>t.source===current.source&&t.sourceId===current.sourceId);
        setSaved(!!t);setDbTrackId(t?.id??null);
      });
    }else{
      // Do conjunto local (11/11): é o mesmo que pinta os corações das listas.
      // Perguntar ao servidor a cada música eram até 88 pedidos por hora numa
      // conta (os logs do Supabase com a app pública). O id da BD só faz falta
      // para tirar, e aí pede-se (`saveCurrentToLibrary`).
      // Com o conjunto ainda por ler (20/11): lê-se ele, uma vez, em vez de
      // perguntar ao servidor a cada música. Ninguém o lia no arranque, e um
      // iPhone que só tocasse ficava a fazer um GET ao library_tracks por
      // faixa (62 numa hora, nos logs de 20/11). Quando chega, o efeito de
      // baixo acende o coração.
      const guardadas=useSaved.getState();
      setDbTrackId(null);
      if(guardadas.loaded)setSaved(guardadas.keys.has(savedKey(current)));
      else{setSaved(false);garantirGuardadas();}
    }
    return()=>{active=false;};
  },[current?.source,current?.sourceId,offline,offlineId]);
  // O coração segue também o que se guarda nos OUTROS menus. Os menus
  // passaram a ser os mesmos em todo o lado (lib/menuDaFaixa.ts), e a fila e
  // as listas também guardam a faixa que está a tocar -- sem isto o coração do
  // leitor ficava vazio até à música seguinte.
  useEffect(() => {
    if (!current) return;
    const chave = savedKey(current);
    return useSaved.subscribe((s, p) => {
      const agora = s.keys.has(chave);
      if (agora === p.keys.has(chave)) return;
      setSaved(agora);
      if (!agora) setDbTrackId(null);
    });
  }, [current?.source, current?.sourceId]);

  const [showLyrics, setShowLyrics] = useState(false);
  const [modoCarro, setModoCarro] = useState(false);
  // A capa respira com a batida (7/12, item 10 do plano de melhorias): uma opção do
  // Customise, desligada de origem. Só com o leitor aberto e a capa à frente.
  const respiracao = useRespirarComABatida(expanded && !showLyrics && !filaAberta && !modoCarro);
  // A largura da linha do título, entre o coração e as reticências. O título
  // e o artista desvanecem contra ela (ver TextoQueCabe).
  const [larguraDoTitulo, setLarguraDoTitulo] = useState(0);
  useEffect(() => {
    setShowLyrics(false);
  }, [current?.sourceId]);
  // "Open on lyrics" (10/10, personalização): vira-se para as letras quando o
  // leitor abre, ou quando elas chegam com ele aberto. Voltar à capa à mão fica:
  // nada disto muda até abrir de novo ou mudar a música.
  const letrasDaMusica = useLyrics((s) => (current ? s.entries[lyricsCacheKey(current)] : undefined));
  const virarParaAsLetras = abrirJaNasLetras(ap.abrirNasLetras, expanded, letrasDaMusica);
  useEffect(() => {
    if (virarParaAsLetras) setShowLyrics(true);
  }, [virarParaAsLetras, current?.sourceId]);

  // Capa em ALTA resolução: a YouTube Data API devolve thumbnails pequenas, mas
  // i.ytimg.com tem versões grandes por videoId. Começamos na maxresdefault
  // (1280px), depois a hq720, e a mqdefault fica por baixo enquanto elas não
  // chegam -- nunca a hqdefault, que é 4:3 e trazia barras pretas (30/9).
  // A escolha, e a memória de quem não tem maxres, vivem em state/capasGrandes:
  // é o mesmo sítio que as PRÉ-CARREGA para as próximas faixas, e por isso a
  // capa já está na cache quando se carrega em seguinte (14/9).
  // Derivada da faixa NO render: setState num efeito mostrava primeiro a capa
  // antiga no cubo novo, perdendo a transição e revelando o fundo cinzento.
  //
  // A música como se MOSTRA (20/12, o João: "sim, passa"): pelo catálogo, como o PC
  // desde 1/11 -- a capa quadrada do álbum, o título e o artista. Só o que se desenha:
  // o motor, o coração, os menus e a sessão continuam com a `current` crua.
  const mostrada = useComCatalogo(current);
  const artSource = useSyncExternalStore(ouvirCapasGrandes, () => mostrada ? capaGrande(mostrada) : null);
  useEffect(() => {
    if (mostrada && !offline) preCarregarCapasGrandes([mostrada]);
  }, [mostrada?.source, mostrada?.sourceId, mostrada?.artworkUrl, offline]);
  // A seguinte também: o catálogo dela pede-se já, e a capa chega antes do skip.
  useEffect(() => {
    const seguinte = usePlayer.getState().proximaFaixa();
    if (!seguinte || offline || seguinte.source === 'podcast') return;
    let viva = true;
    void garantirCatalogo([seguinte]).then(() => { if (viva) preCarregarCapasGrandes([comCatalogo(seguinte)]); });
    return () => { viva = false; };
  }, [current?.sourceId, offline]);

  // A música que o leitor mostra (30/11): a prévia do toque enquanto a mola corre.
  // Outra música que não a da prévia (outro toque, uma alternativa) deixa de a
  // mostrar logo. A capa da prévia é a GRANDE quando já está em memória (8/12:
  // pedida quando o dedo pousou, `aquecerCapaAoPousar`), e a da lista enquanto não.
  const chaveDoAtual = current ? `${current.source}:${current.sourceId}` : null;
  const vista: Track | null = previa && (!current
    || chaveDoAtual === `${previa.source}:${previa.sourceId}` || chaveDoAtual === atualNoToque.current) ? previa : current;
  const emPrevia = !!previa && vista === previa;
  // A do toque também pelo catálogo, se ele já a conhece: sem isso a capa trocava
  // quando a música entrava na store.
  const previaMostrada = useComCatalogo(previa);
  const vistaMostrada = vista && vista === current ? mostrada : vista && vista === previa ? previaMostrada : vista;
  // A prévia ANTES de a música nova entrar na store (1/12: só entra quando a folha
  // assenta). O coração e a barra são os da música tocada, e não os da que estava;
  // e o coração não guarda nada, que a `current` ainda é a outra.
  const previaSemAStore = emPrevia && !!previa && chaveDoAtual !== `${previa.source}:${previa.sourceId}`;
  const previaGuardada = useSaved((s) => (previa ? s.keys.has(savedKey(previa)) : false));
  // O coração da música atual lido NO render, do conjunto local (2/12, vídeo do
  // João: cheio na prévia, vazio ~0,35 s quando a música entrava, cheio outra vez).
  // O `saved` só mudava num efeito, num segundo render que esperava pelo trabalho
  // pesado da troca. Sem rede, ou com o conjunto por ler, fica o `saved` de sempre.
  const guardadaNoConjunto = useSaved((s) => (current && s.loaded ? s.keys.has(savedKey(current)) : null));
  const guardadaAgora = !offline && guardadaNoConjunto != null ? guardadaNoConjunto : saved;
  const coracaoAceso = previaSemAStore ? previaGuardada : guardadaAgora;
  // O play da música tocada: na prévia a intenção já é tocar (2/12, o mesmo vídeo:
  // mostrava o ▶ de antes durante a abertura e só depois o ⏸, e a troca ficava presa
  // no trabalho pesado). Assim o botão não muda quando a música entra.
  const aTocarNoBotao = isPlaying || previaSemAStore;
  // A grande da prévia lê-se no render (8/12, o João: "abre sempre com pouca
  // resolução e só passado uns segundos fica HD"). Já descodificada pelo prefetch,
  // trocar é só pôr a imagem na camada; se chegar a meio da abertura entra logo, e
  // não no fim da mola (~0,7 s de miniatura esticada).
  const grandeDaPrevia = useSyncExternalStore(ouvirCapasGrandes, () => (emPrevia && vistaMostrada ? capaGrandePronta(vistaMostrada) : null));
  const artVisto = emPrevia && vistaMostrada ? (grandeDaPrevia ?? capaParaLista(vistaMostrada.artworkUrl) ?? capaDeRecurso(vistaMostrada)) : artSource;
  // O fundo desfoca-se SEMPRE como o da capa grande (2/12, vídeo do João: o fundo
  // só aparecia com a HD). O `desfoqueLeve` usa a miniatura de 320 px nos dois
  // casos, mas o raio dependia da que se lhe dava: 64 com a pequena (na prévia, ou
  // enquanto a grande não chega), 16 com a grande. Era a mesma imagem desfocada de
  // outra maneira, com 450 ms de fade, à vista no fim da abertura e a cada skip.
  const fundo = desfoqueLeve(vistaMostrada ? (candidatasDaCapaGrande(vistaMostrada)[0] ?? artVisto) : artVisto, 64);
  // O Poster (16/11): uma foto do artista para esta música (uma por música; sem
  // fotos, a capa) e a cor dela nas bordas de cima e de baixo. Antes do
  // `if (!current)`: são hooks. A cor lê-se de uma versão pequena, em cache.
  const noPoster = Platform.OS === 'ios' && estiloDaCapa === 'poster';
  const fotoDoPoster = useFotoDoPoster(noPoster && ap.posterImagem === 'artista' ? current : null);
  const imagemDoPoster = fotoDoPoster ?? artVisto;
  const tomDoPoster = useCorDoAmbiente(noPoster ? (fotoDoPoster ? fotoPequena(fotoDoPoster) : fundo?.uri ?? null) : null);

  const onArtError = useCallback(() => {
    // Passa à seguinte sem moldura. A de recurso fica: é a última que há.
    if (mostrada && artSource && artSource !== capaDeRecurso(mostrada)) void marcarCapaFalhada(artSource);
  }, [mostrada, artSource]);

  const onToggleShuffle = () => {
    toggleShuffle();
    hapticSelection();
  };
  const onCycleRepeat = () => {
    const next = repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off';
    cycleRepeat();
    hapticSelection();
    persistRepeatMode(next);
  };

  // Dois toques na capa gostam (7/10): só gostam, nunca tiram (`deveGuardar`).
  // Por um ref, para a capa memorizada receber sempre a mesma função.
  const gostarPelaCapa = useRef<() => void>(() => {});
  /** Quantas vezes se gostou pela capa: o coração do título enche-se também (24/12). */
  const [gostosNaCapa, setGostosNaCapa] = useState(0);
  gostarPelaCapa.current = () => {
    // Na prévia do toque a `current` ainda é a música de antes (1/12): não se guarda essa.
    if (previaSemAStore) return;
    // Vibra no toque; antes, uma por guardar esperava pelo servidor (24/12).
    hapticImpact();
    if (!deveGuardar(guardadaAgora)) return;
    if (!offline) setGostosNaCapa((n) => n + 1);
    void saveCurrentToLibrary();
  };
  const aoGostarPelaCapa = useCallback(() => gostarPelaCapa.current(), []);

  const guardas = useRef({ n: 0, chave: '', fim: Promise.resolve() as Promise<void> });
  const saveCurrentToLibrary = async () => {
    if(offline){avisarInfo("You're offline", 'Connect to the internet to change your Liked Songs.');return;}
    if (!current) return;
    // Um episódio não se guarda (14/12): o catálogo só aceita músicas, e o coração
    // acendia e apagava-se com "Couldn't update library.".
    if (current.source === 'podcast') return;
    const wasSaved = guardadaAgora;
    setSaved(!wasSaved); // otimista
    // O conjunto global também, já: é dele que vem a marca de "já guardada"
    // nas listas e na pesquisa, que ficavam à espera do servidor.
    useSaved.getState().markSaved(current, !wasSaved);
    // Dois toques seguidos (24/12): o segundo espera pelo primeiro no servidor, e só o
    // último, com a mesma música ainda a tocar, mexe no que se mostra no fim.
    const meu = ++guardas.current.n;
    const anterior = guardas.current.fim;
    guardas.current.chave = savedKey(current);
    let acabou = () => {};
    guardas.current.fim = new Promise<void>((r) => { acabou = r; });
    const aindaEEsta = () => {
      const agora = usePlayer.getState().current;
      return guardas.current.n === meu && !!agora && savedKey(agora) === savedKey(current);
    };
    try {
      await anterior;
      if (wasSaved) {
        let idToRemove = dbTrackId;
        if (!idToRemove) {
          const res = await checkIsSaved(current.source, current.sourceId);
          idToRemove = res.trackId;
        }
        if (idToRemove) {
          await removeFromLibrary(idToRemove);
        }
        if (aindaEEsta()) setSaved(false);
      } else {
        const newId = await saveToLibrary(current);
        if (aindaEEsta()) { setDbTrackId(newId); setSaved(true); }
        const contexto=contextoDaRecomendacaoAtual();
        if(contexto)registar('recomendacao_guardada',contextoParaAnalytics(contexto));
      }
    } catch (e: any) {
      // Outro toque nesta música já pediu outra coisa: é dele a última palavra.
      if (guardas.current.n === meu || guardas.current.chave !== savedKey(current)) {
        if (aindaEEsta()) setSaved(wasSaved);
        useSaved.getState().markSaved(current, wasSaved);
      }
      avisarErro(mensagemDeErro(e, "Couldn't update library."));
    } finally {
      acabou();
    }
  };

  // Um aviso some-se sozinho; uma falha fica, porque tem o que fazer dentro.
  // Ver lib/erroDeReproducao.ts.
  const aviso = apresentarErro({
    mensagem: error,
    estado: maquina,
    temSeguinte: !!usePlayer.getState().proximaFaixa(),
  });
  const erroTemporario = aviso?.temporario ?? false;
  useEffect(() => {
    if (!error || !erroTemporario) return;
    const id = setTimeout(() => setError(null), 4500);
    return () => clearTimeout(id);
  }, [error, erroTemporario, setError]);

  // A capa 3D a montar-se com o download, e o botão do relatório quando o
  // arranque fica preso (lib/montagemDaCapa.ts). Antes do `if (!current)`: é um
  // hook. A deteção corre também no Simple; as animações só com a capa 3D à vista.
  // O que se desenha: o leitor aberto continua até ao fim da aterragem, embora
  // a store já o dê por fechado (ver `aterrandoRef`).
  const aberto = expanded || aterrando || !!previa;
  // O "aberto" nos nós, no commit em que muda (A6). Antes do `if (!current)`: é um
  // hook. Na 7.4.1 estava depois, e passar de sem faixa para com faixa (o arranque,
  // ou tocar depois de fechar pelo X) rebentava o leitor ("Rendered more hooks");
  // a barreira dele escondia-o 1,5 s e, à terceira, deixava-o de vez.
  useLayoutEffect(() => { fechadoV.setValue(aberto ? 0 : 1); }, [aberto, fechadoV]);
  // A linha tocada, também no commit da prévia: antes dela, era a capa da música
  // anterior que saltava do mini para a linha.
  useLayoutEffect(() => {
    if (!previa) return;
    const o = linhaDoToque.current, g = vooRef.current;
    linhaDoToque.current = null;
    if (!o || !g) { largarALinha(); return; }
    toqueDx.setValue(o.x + o.largura / 2 - g.mini.x);
    toqueDy.setValue(o.y + o.altura / 2 - g.mini.y);
    toqueEsc.setValue((o.largura - g.mini.w) / g.full.w);
    semToque.setValue(0);
    daLinha.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previa]);
  // O andamento e a tonalidade da passagem do AutoMix (C9): por baixo da capa, 3 s.
  const legendaDaPassagem = useLegendaDaPassagem(aberto);
  const montagem = useMontagemDaCapa(
    // Já na prévia do toque (24/12): a caixa sabe da música nova com a capa ainda plana.
    (previaSemAStore ? previa?.sourceId : current?.sourceId) ?? null,
    Platform.OS === 'ios' && estiloDaCapaCarregado && estiloDaCapa === 'floating' && aberto,
  );
  // Tocar na linha da letra por baixo da capa abre o verso (presa, não).
  const presaRef = useRef(montagem.preso);
  presaRef.current = montagem.preso;
  const abrirAsLetrasPelaLinha = useCallback(() => { if (!presaRef.current) setShowLyrics(true); }, []);

  // O "Recuo subtil" do skip (lib/transicaoDaCapa.ts). O sentido lê-se UMA vez
  // por faixa, no instante em que ela chega: o `saltoDaFaixa` diz se foi um next
  // ou um prev -- e não se subscreve, que redesenhava o leitor por nada.
  const transicaoDaCapa = useRef<{ chave: string; sentido: Sentido } | null>(null);
  const chaveDaCapa = vista ? `${vista.source}:${vista.sourceId}` : null;
  if (chaveDaCapa && transicaoDaCapa.current?.chave !== chaveDaCapa) {
    transicaoDaCapa.current = {
      chave: chaveDaCapa,
      sentido: sentidoDaTransicao(usePlayer.getState().saltoDaFaixa, Date.now()),
    };
  }

  // O que o leitor desenha: a música, a do toque, ou a última, com ele parado
  // (`ultimaRef`, 1/12). Parado, está escondido e sem toques, e o motor não monta.
  const faixaDoLeitor = current ?? previa ?? ultimaRef.current;
  const parado = !current && !previa;

  // Sem faixa não há leitor -- mas pode haver SESSÃO. Entrar numa sessão e
  // ficar à espera que o anfitrião escolha a primeira música é um estado
  // normal, e nesse a barra é a única coisa no ecrã que explica o que se passa.
  // Devolver `null` aqui deixava o convidado a olhar para uma app que parecia
  // não ter reagido ao convite. Com o leitor parado é a mesma barra (`barraSemMusica`).
  const barraSemMusica = (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: spacing.xl,
        right: spacing.xl,
        bottom: TAB_BAR_BASE + insets.bottom + 8,
      }}
    >
      <BarraDaSessao aoAbrir={() => setSessaoAberta(true)} />
    </View>
  );
  if (!faixaDoLeitor) {
    return (
      <>
        {barraSemMusica}
        <FolhaDaSessao visivel={sessaoAberta} aoFechar={() => setSessaoAberta(false)} />
        {reafirmar}
        <SessaoDoHandoff current={current} isPlaying={isPlaying} />
      </>
    );
  }

  // A que se desenha, pelo catálogo (ver `mostrada`).
  const faixaMostrada = (faixaDoLeitor === current ? mostrada : faixaDoLeitor === previa ? previaMostrada : null) ?? faixaDoLeitor;

  // O que toca no motor nativo (o `YouTubePlayerView`): as músicas e os episódios de
  // podcast. Um episódio ficava de fora (9/12 a 13/12) e o motor nem era montado: 0:00
  // para sempre, sem erro nenhum.
  const tocaNoMotor = faixaDoLeitor.source === 'youtube' || faixaDoLeitor.source === 'podcast' || faixaDoLeitor.source === 'local';
  const atQueueEnd =
    repeatMode === 'off' &&
    !shuffle &&
    !autoplayRadio &&
    naUltimaDaFila;
  const TAB_H = TAB_BAR_BASE + insets.bottom;
  // A linha da música está DENTRO da base de vidro (components/Doca.tsx): a
  // faixa dela tem 72 pt por cima dos separadores, e a linha fica a meio.
  const miniBottom = TAB_H + 4;
  const capaFlutuante = Platform.OS === 'ios' && estiloDaCapaCarregado && estiloDaCapa === 'floating';
  // "Full" (10/10, personalização): a capa de uma borda à outra, sem cantos nem sombra.
  const capaInteira = Platform.OS === 'ios' && estiloDaCapaCarregado && estiloDaCapa === 'full';
  // "Poster" (16/11): a capa é o fundo da página (FundoDoPoster). A da frente voa
  // do mini como sempre e apaga-se ao pousar; o quadrado fica para as letras.
  const capaPoster = Platform.OS === 'ios' && estiloDaCapaCarregado && estiloDaCapa === 'poster';

  // Capa: mini (quadrado 48px, no mini-player) <-> expandido (quadrado GRANDE
  // centrado). Antes era 16:9 (herança do vídeo) — agora que é só áudio, a
  // capa é quadrada e grande, para um look limpo tipo app de música.
  // Reservar espaço para os controlos em ecrãs pequenos. Com texto muito
  // aumentado, só o corpo desliza: a capa e o motor continuam montados.
  // A margem lateral da capa. Eram 64 -- 32 de cada lado -- e num iPhone é a
  // LARGURA que manda (W-64 = 329 contra H*0.42 = 358), por isso este número
  // era, na prática, o tamanho da capa. 48 dá-lhe mais dezasseis pontos e
  // aproxima o enquadramento do que se vê nas outras apps de música. Vive em
  // `lib/medidasDoLeitor.ts`, com o teto, o raio e o play: a prévia da
  // Customise desenha-se com os mesmos (D da análise de 28/11).
  const ART_FULL = capaInteira
    // A toda a largura: os 48 pt da margem e o teto de 42% da altura saem, e a
    // reserva dos controlos encolhe o que os três espaçadores do corpo davam a
    // mais (ver RESERVA_COM_A_CAPA_INTEIRA). Num ecrã baixo, ou com o texto
    // aumentado, encolhe como as outras.
    ? Math.min(W, Math.max(96, H - insets.top - insets.bottom - HEADER_H - RESERVA_COM_A_CAPA_INTEIRA * Math.min(fontScale, 1.4)))
    : Math.min(W - MARGEM_DA_CAPA, H * TETO_DA_CAPA,
      Math.max(96, H - insets.top - insets.bottom - HEADER_H - RESERVA_DOS_CONTROLOS * Math.min(fontScale, 1.4)));
  // Com o Liquid Glass, a linha da música vive numa cápsula mais baixa, com
  // margens, e a capa é mais pequena e mais para dentro (28/11, `lib/vidroDaBase.ts`):
  // a capa que voa parte dali.
  const alturaDoMini = vidro ? MUSICA_NO_VIDRO.altura : MINI_PLAYER_HEIGHT;
  const ladoDaCapaNoMini = vidro ? MUSICA_NO_VIDRO.capa : 48;
  const vidMini = {
    x: vidro ? MUSICA_NO_VIDRO.margem + MUSICA_NO_VIDRO.dentro : 16,
    y: keyboardVisible && !aberto
      ? H + 500
      : H - miniBottom - alturaDoMini + (alturaDoMini - ladoDaCapaNoMini) / 2,
    w: ladoDaCapaNoMini,
    h: ladoDaCapaNoMini,
  };
  /**
   * O raio da moldura no mini, em pontos da capa GRANDE. A moldura tem sempre o
   * tamanho da grande e vai ao mini por escala. Com o Liquid Glass (28/11, a
   * screenshot 4 do João), os cantos redondos da capa da cápsula: o raio dela a
   * dividir pela escala. Sem ele, os 8 de sempre, que no mini dão os cantos quase
   * retos -- os redondos eram só para o Liquid Glass, e a 7.3.2 pô-los também sem
   * ele (João, 28/11).
   */
  const raioDaMolduraNoMini = vidro ? MUSICA_NO_VIDRO.raioDaCapa * (ART_FULL / ladoDaCapaNoMini) : radii.sm;
  /** O raio da capa grande, o mesmo que a `CapaDoLeitor` dá ao cubo. */
  const raioDaCapaGrande = capaFlutuante ? CAPA_FLUTUANTE.raio : capaInteira ? 0 : 20;
  const vidFull = {
    x: (W - ART_FULL) / 2,
    y: insets.top + 6 + HEADER_H + AR_ACIMA_DA_CAPA,
    w: ART_FULL,
    h: ART_FULL,
  };

  /**
   * Onde a moldura tem de estar em cada paragem, em escala e deslocação.
   *
   * O centro é o que se desloca: escalar em RN é à volta do centro, por isso
   * basta levar o centro do quadrado grande até ao centro do sítio de destino
   * e encolher. Assim não há uma única propriedade de layout a animar.
   */
  const centro = (r: { x: number; y: number; w: number; h: number }) => ({
    x: r.x + r.w / 2,
    y: r.y + r.h / 2,
  });
  const centroFull = centro(vidFull);
  const centroMini = centro(vidMini);
  const escalaMini = vidMini.w / vidFull.w;
  const deslocacaoMini = { x: centroMini.x - centroFull.x, y: centroMini.y - centroFull.y };
  // A linha tocada mede-se contra isto no efeito da entrada (`origemDx`...).
  vooRef.current = { full: { ...centroFull, w: vidFull.w }, mini: { ...centroMini, w: vidMini.w } };

  /**
   * O voo da moldura, num sitio so.
   *
   * Estava escrito por extenso dentro do `style` da moldura. Passou a ser
   * preciso duas vezes -- a placa da sombra tem de fazer exactamente o mesmo
   * percurso -- e duas copias destas interpolacoes divergiam ao primeiro
   * acerto, com a sombra a descolar da capa a meio da animacao.
   */
  // O pivô do cartão do gesto (e do crescer da página ao abrir): o mesmo
  // `transformOrigin` do painel, 50% / 40%.
  const pivo = { x: W / 2, y: H * 0.4 };
  const kx = centroFull.x - pivo.x, ky = centroFull.y - pivo.y;
  // O gesto lê a geometria daqui (ver `geometriaRef`).
  geometriaRef.current = {
    H,
    geo: {
      pivo,
      capa: { x: centroFull.x, y: centroFull.y, lado: vidFull.w },
      // Onde a música está AGORA: num ecrã sem separadores desceu com a base.
      mini: { x: centroMini.x, y: centroMini.y + posicoesDaDoca(modoDaDoca, true, insets.bottom, TAB_BAR_BASE).musica, lado: vidMini.w },
    },
  };

  // A capa faz um ARCO do mini-player até ao sítio (a variante C): o X
  // adianta-se ao Y. Em amostras, porque o motor nativo só interpola por troços.
  const criarNos = () => {
    const AMOSTRAS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
    const arcoX = (t: number) => 1 - Math.pow(1 - t, 1.7);
    const arcoY = (t: number) => Math.pow(t, 1.35);
    // De -1 a 0 (a linha tocada até ao mini): de 1 a 0, e 0 daí para cima.
    const daOrigem = anim.interpolate({ inputRange: [-1, 0], outputRange: [1, 0], extrapolate: 'clamp' });
    // O voo do mini para cima, e por baixo de 0 a reta até à linha tocada (o valor).
    const falta = (curva: (t: number) => number, vezes = 1) =>
      anim.interpolate({ inputRange: AMOSTRAS, outputRange: AMOSTRAS.map((t) => vezes * (1 - curva(t))), extrapolateLeft: 'clamp' });
    // Mais o que vai do mini à linha do toque, gasto pela mesma curva: o arco parte dela.
    const voo = (doMini: Animated.Value, deMini: number, curva: (t: number) => number, daLinha: Animated.Value) => Animated.add(
      Animated.add(falta(curva, deMini), Animated.multiply(falta(curva), daLinha)),
      Animated.multiply(daOrigem, doMini),
    );
    const vooDaMoldura = [
      {
        translateX: Animated.add(
          Animated.add(
            voo(origemDx, deslocacaoMini.x, arcoX, toqueDx),
            reducedMotion ? 0 : Animated.multiply(dragXVisto, fechadoV)
          ),
          // O cartão do gesto: a capa vai com ele, à volta do mesmo pivô.
          Animated.add(cartaoXVisto, Animated.multiply(Animated.add(cartaoEscVisto, -1), kx)),
        ),
      },
      {
        translateY: Animated.add(
          Animated.add(
            voo(origemDy, deslocacaoMini.y, arcoY, toqueDy),
            // No mini-player, a capa desce com a base (state/doca.ts); aberta, não.
            Animated.multiply(Animated.multiply(desvioDaMusica, semToque), anim.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0], extrapolate: 'clamp' })),
          ),
          Animated.add(cartaoYVisto, Animated.multiply(Animated.add(cartaoEscVisto, -1), ky)),
        ),
      },
      {
        scale: Animated.multiply(
          Animated.add(
            Animated.add(
              anim.interpolate({ inputRange: [0, 1], outputRange: [escalaMini, 1], extrapolateLeft: 'clamp' }),
              Animated.multiply(falta((t) => t), toqueEsc),
            ),
            Animated.multiply(daOrigem, origemEsc),
          ),
          cartaoEscVisto,
        ),
      },
    ];
    /**
     * A capa do mini dentro da moldura, com o leitor aberto (28/11, o vídeo do
     * João: a capa piscava ao pousar, e os cantos chegavam quase retos e só
     * arredondavam no fim). Ela fica sempre montada; aberto, só se vê no fim de
     * uma aterragem (o gesto de fechar). Acende quando a capa grande já perdeu a
     * pose (`forcaDaPose` chega a 0 com o `aterrar` a 0,625), com os cantos que a
     * grande tem nesse instante, e daí os cantos vão até aos do mini -- recortados
     * durante a descida, e não de repente no fim.
     *
     * Acende TODA antes de a grande se apagar por cima (24/12, o vídeo da 9.3.0): as duas
     * a cruzarem-se ao mesmo tempo somavam 75 % a meio, e via-se a lista através da capa.
     *
     * Com a abertura a 0 já é a do mini, inteira: no fim da aterragem a abertura
     * vai a 0 e o `aterrar` volta a 0 antes de o leitor fechado se desenhar, e
     * nesse intervalo a capa grande voltava à frente.
     */
    const noMini = anim.interpolate({ inputRange: [-0.02, 0, 0.02], outputRange: [0, 1, 0], extrapolate: 'clamp' });
    const debaixo = anim.interpolate({ inputRange: [-0.04, -0.02, 0.02, 0.04], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' });
    const capaDoMiniAberto = Animated.add(aterrar.interpolate({ inputRange: [0.6, 0.625], outputRange: [0, 1], extrapolate: 'clamp' }), debaixo)
      .interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
    const raioDaCapaDoMiniAberto = Animated.add(
      aterrar.interpolate({ inputRange: [0.6, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
      noMini,
    ).interpolate({ inputRange: [0, 1], outputRange: [raioDaCapaGrande, raioDaMolduraNoMini], extrapolate: 'clamp' });
    return {
      vooDaMoldura,
      capaDoMiniAberto,
      capaGrandeAberto: Animated.add(suave(aterrar, 0.625, 0.74), noMini)
        .interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' }),
      raioDaCapaDoMiniAberto,
      sombra: capaFlutuante ? 0 : capaInteira || capaPoster ? 0 : Animated.multiply(
        sombraAnim,
        Animated.multiply(visibilityAnim, anim.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 0, 1] })),
      ),
      // Fechado, o mini desvanece com o deslize; aberto, não (`fechadoV`).
      molduraOpacidade: Animated.multiply(visibilityAnim, Animated.add(1, Animated.multiply(fechadoV, Animated.add(miniFade, -1)))),
      // O Poster: a capa da frente voa inteira e apaga-se no último terço do voo,
      // onde o fundo já é ela. A fechar, volta a aparecer e desce para o mini.
      capaDaFrente: capaPoster ? anim.interpolate({
        inputRange: [0, 0.65, 1],
        outputRange: [1, 1, 0],
        extrapolate: 'clamp',
      }) : null,
      moldura: { borderRadius: animRaio.interpolate({ inputRange: [0, 1], outputRange: [raioDaMolduraNoMini, capaInteira ? 0 : 20] }) },
      miniTransform: [
        { translateX: reducedMotion ? 0 : dragXVisto },
        { translateY: Animated.add(miniSubir, desvioDaMusica) },
        { scale: miniEscala },
      ],
      miniOpacidade: Animated.multiply(Animated.multiply(visibilityAnim, miniFade), miniOpacidade),
    };
  };
  // Sem a origem nem o "aberto" (A6, 29/11): esses entram por valores.
  const chaveDosNos = [
    vidFull.x, vidFull.y, vidFull.w, vidMini.x, vidMini.y, vidMini.w, W, H,
    reducedMotion, capaFlutuante, capaInteira, capaPoster, vidro,
  ].join('|');
  if (nosRef.current?.chave !== chaveDosNos) nosRef.current = { chave: chaveDosNos, nos: criarNos() };
  const nos = nosRef.current.nos as ReturnType<typeof criarNos>;
  const vooDaMoldura = nos.vooDaMoldura;


  /**
   * O artista do now-playing leva à página dele.
   *
   * Fecha o now-playing antes de navegar: o overlay é ecrã inteiro e por cima
   * do navegador, por isso navegar sem o minimizar abria a página do artista
   * por trás -- o utilizador carregava e não via acontecer nada.
   *
   * "Unknown artist" não é um artista. Aí o nome continua a aparecer, mas não
   * é um botão: levava a uma página vazia.
   */
  const faixaVista = vistaMostrada ?? faixaMostrada;
  const nomeDoArtista = displayArtist(faixaVista);
  const temArtista = !!nomeDoArtista && nomeDoArtista !== 'Unknown artist';
  // Todos os artistas (1/12): cada um é um toque na linha do artista, separados
  // por vírgulas (era um menu "Artists" a 30/11; o João quer-os à vista).
  const nomesDoArtista = temArtista ? artistasDaFaixa(faixaVista) : [];
  const irParaOArtista = (nome: string) => {
    if (!navigationRef.isReady()) return;
    // Num episódio, o nome por baixo do título é o do podcast: abre a página dele (9/12).
    if (current?.source === 'podcast') {
      const p = podcastDoEpisodio(current.sourceId);
      if (!p) return;
      setExpanded(false);
      irParaNoIphone({ tipo: 'podcast', id: p.id, titulo: p.titulo, autor: p.autor, capa: p.capa, feed: p.feed });
      return;
    }
    setExpanded(false);
    // Com a música (15/12): a página decide quem é por ela (os dois Isak).
    irParaNoIphone({ tipo: 'artista', nome, ...(current ? { musica: current } : {}) });
  };
  const abrirArtista = () => {
    if (!temArtista || !navigationRef.isReady()) return;
    hapticSelection();
    irParaOArtista(nomesDoArtista[0] ?? nomeDoArtista);
  };

  // upNext is now handled inside QueueSheet

  const fecharMenu = () => setOptionsVisible(false);
  /**
   * Fecha o menu e SÓ DEPOIS faz o resto.
   *
   * Abrir uma folha no mesmo toque punha o iOS a apresentar uma coisa
   * enquanto outra saía. O que ficava era uma janela órfã e invisível a
   * apanhar todos os toques: o som continuava e a app deixava de reagir ao
   * dedo até ser reiniciada. Uma de cada vez.
   */
  const fecharEEntao = (fn: () => void) => { depoisDeFechar.current = fn; fecharMenu(); };

  /**
   * O "…" do leitor: primeiro as ações da faixa, que são as de todos os menus
   * -- a mesma ordem e os mesmos nomes da fila, das listas e do PC (ver
   * lib/menuDaFaixa.ts). Aqui não há "Play now" nem "queue": a faixa já está
   * a tocar. Chamava "Like" ao guardar e não tinha artista, download nem
   * recomendações.
   *
   * Depois, num grupo à parte, o que é do LEITOR e não da faixa: o carro, a
   * música do dia, o temporizador.
   */
  const menuDoLeitor = menuDaFaixa({
    plataforma: 'ios',
    onde: 'leitor',
    semRede: offline,
    tocaSemRede: tocaSemRede(faixaDoLeitor),
    guardada: guardadaAgora,
    podeDescarregar: podeDescarregar(faixaDoLeitor),
    download: downloadNoMenuDe(faixaDoLeitor),
    temArtista,
    sugestao: eSugestao(faixaDoLeitor),
    episodio: faixaDoLeitor?.source === 'podcast',
    ficheiro: ficheiroNoMenu(faixaDoLeitor),
  });
  const fazerNaFaixa = (id: IdDaAcao) => {
    const faixa = faixaDoLeitor;
    switch (id) {
      case 'guardar': fecharMenu(); void saveCurrentToLibrary(); return;
      case 'por-em-playlist': fecharEEntao(() => setPlaylistOpen(true)); return;
      case 'ver-artista': fecharEEntao(abrirArtista); return;
      case 'partilhar': fecharEEntao(() => setPartilhaAberta(true)); return;
      case 'sobre': fecharEEntao(() => setSobreAberto(true)); return;
      case 'inicio-e-fim': fecharEEntao(() => setCorteAberto(true)); return;
      case 'descarregar': fecharMenu(); void alternarDownload(faixa); return;
      case 'recomendacoes': fecharEEntao(() => setRecomendacoesAbertas(true)); return;
      case 'nao-interessa':
        fecharMenu();
        if (faixa) void naoInteressa(faixa).then(() => avisarFeito(AVISO_DO_NAO_INTERESSA))
          .catch((e) => avisarErro(mensagemDeErro(e, "Couldn't save this preference.")));
        return;
      default: return;
    }
  };

  const accoesDaFaixa: PlayerAction[] = [
    ...accoesDoMenu(menuDoLeitor, fazerNaFaixa),
    /* Modo carro, a abrir o grupo do leitor: e a unica que se procura com o
       carro ja a andar, e o traco por cima encontra-se sem ler a lista.
       O "Play on another device" (Duotone Connect) saiu a 1/11, a pedido do
       João: quase nunca encontrava o outro aparelho. O comando do outro
       aparelho continua no aviso do "Continue here" (HandoffBanner). */
    { label: 'Car mode', icon: 'car-sport-outline', inicioDeGrupo: true, onPress: () => {
      fecharEEntao(() => setModoCarro(true));
    } },
    /* Fechar de vez (22/12): era um X ao lado da seta de minimizar, e dois botões de
       sair lado a lado confundiam-se. Primeiro o leitor desce para o mini (o fecho de
       sempre), e só depois a música sai, com o mini a desvanecer com ela: fechar logo
       tirava a página de um fotograma para o outro (2/10). Quem voltar a abrir a meio
       fica com a música. */
    { label: 'Close player', icon: 'close', onPress: () => {
      fecharEEntao(() => {
        setExpanded(false);
        setTimeout(() => { if (!usePlayer.getState().expanded) void close(); }, FECHAR_DEPOIS_DE_DESCER_MS);
      });
    } },
  ];

  // A personalização do título e do fundo (10/10, lib/aparencia.ts).
  const tituloAoCentro = ap.titulo === 'centro';
  // Num episódio (14/12, o João: "os dois"), Share no lugar do coração e Notes no
  // do Lyrics: um episódio não entra nas Liked Songs nem tem letra.
  const noEpisodio = faixaVista?.source === 'podcast';
  const enviarDoTitulo = (
    <Toque
      escala={ESCALA.icone}
      onPress={previaSemAStore ? undefined : () => { hapticSelection(); setPartilhaAberta(true); }}
      style={styles.ladoDoTitulo}
      accessibilityRole="button"
      accessibilityLabel="Send to friends"
    >
      <Ionicons name="paper-plane-outline" size={25} color={colors.text} />
    </Toque>
  );
  const coracaoDoTitulo = noEpisodio ? null : (
    <NaCorDosControlos>{(corDosControlos) => (
      <CoracaoDoLeitor
        key={faixaVista ? savedKey(faixaVista) : ''}
        guardada={coracaoAceso}
        aoAlternar={previaSemAStore ? undefined : saveCurrentToLibrary}
        pulsoDeFora={gostosNaCapa}
        tamanho={26}
        cor={colors.text}
        corCheio={corDosControlos}
        estilo={styles.ladoDoTitulo}
      />
    )}</NaCorDosControlos>
  );
  const veu = veuDoLeitor(ap.brilho);
  /** Os botões de baixo, os escolhidos e pela ordem escolhida. */
  const botaoDeBaixo = (b: BotaoDoLeitor) => {
    switch (b) {
      case 'fila': return (
        <Toque
          key={b}
          escala={ESCALA.icone}
          accessibilityRole="button"
          accessibilityLabel="Queue"
          onPress={() => {
            hapticSelection();
            // Uma folha nativa do iOS (3/10, screens/FilaScreen.tsx).
            if (navigationRef.isReady()) navigationRef.navigate('Fila');
          }}
          style={styles.utilityIconBtn}
        >
          <Ionicons name="list-outline" size={24} color={colors.text} />
          <Text style={styles.utilityIconLabel} numberOfLines={1}>Queue</Text>
        </Toque>
      );
      // Quem vê o que está a tocar: amigos, ninguém, ou o Jam.
      case 'visibilidade': return (
        <IndicadorDeVisibilidade
          key={b}
          onAbrirJam={() => setSessaoAberta(true)}
          onAviso={(msg) => { avisarInfo(msg); }}
        />
      );
      case 'eq': return (
        <Toque
          key={b}
          escala={ESCALA.icone}
          accessibilityRole="button"
          accessibilityLabel="EQ"
          onPress={() => {
            hapticSelection();
            setEqVisible(true);
          }}
          style={styles.utilityIconBtn}
        >
          <EqualizerIcon />
          <Text style={styles.utilityIconLabel} numberOfLines={1}>EQ</Text>
        </Toque>
      );
      case 'partilhar': return (
        <Toque key={b} escala={ESCALA.icone} accessibilityRole="button" accessibilityLabel="Send to friends"
          onPress={() => { hapticSelection(); setPartilhaAberta(true); }} style={styles.utilityIconBtn}>
          <Ionicons name="paper-plane-outline" size={22} color={colors.text} />
          <Text style={styles.utilityIconLabel} numberOfLines={1}>{NOMES_DOS_BOTOES.partilhar}</Text>
        </Toque>
      );
      case 'letras': return noEpisodio ? (
        <Toque key={b} escala={ESCALA.icone} accessibilityRole="button" accessibilityLabel="Episode notes"
          onPress={() => { if (previaSemAStore) return; hapticSelection(); setSobreAberto(true); }} style={styles.utilityIconBtn}>
          <Ionicons name="document-text-outline" size={22} color={colors.text} />
          <Text style={styles.utilityIconLabel} numberOfLines={1}>Notes</Text>
        </Toque>
      ) : (
        <Toque key={b} escala={ESCALA.icone} accessibilityRole="button"
          accessibilityLabel={showLyrics ? 'Show artwork' : 'Show lyrics'}
          onPress={() => { hapticSelection(); setShowLyrics(!showLyrics); }} style={styles.utilityIconBtn}>
          <NaCorDosControlos>{(corDosControlos) => (
          <Ionicons name={showLyrics ? 'chatbox-ellipses' : 'chatbox-ellipses-outline'} size={22}
            color={showLyrics ? corDosControlos : colors.text} />
          )}</NaCorDosControlos>
          <Text style={styles.utilityIconLabel} numberOfLines={1}>{NOMES_DOS_BOTOES.letras}</Text>
        </Toque>
      );
      // Os de 15/11 (Customise › Buttons below).
      case 'temporizador': return (
        <Toque key={b} escala={ESCALA.icone} accessibilityRole="button" accessibilityLabel={NOMES_DOS_BOTOES.temporizador}
          onPress={() => { hapticSelection(); setMenuDoSono(ancoraDoUltimoToque({ largura: W, altura: H })); }}
          style={styles.utilityIconBtn}>
          <BotaoDoTemporizador />
        </Toque>
      );
      case 'radio': return (
        <Toque key={b} escala={ESCALA.icone} accessibilityRole="button" accessibilityLabel={NOMES_DOS_BOTOES.radio}
          onPress={() => { hapticSelection(); if (current) void comecarRadioDaMusica(current); }} style={styles.utilityIconBtn}>
          <Ionicons name="radio-outline" size={22} color={colors.text} />
          <Text style={styles.utilityIconLabel} numberOfLines={1}>{ROTULOS_DOS_BOTOES.radio}</Text>
        </Toque>
      );
      case 'playlist': return (
        <Toque key={b} escala={ESCALA.icone} accessibilityRole="button" accessibilityLabel={NOMES_DOS_BOTOES.playlist}
          onPress={() => { hapticSelection(); setPlaylistOpen(true); }} style={styles.utilityIconBtn}>
          <Ionicons name="albums-outline" size={22} color={colors.text} />
          <Text style={styles.utilityIconLabel} numberOfLines={1}>{ROTULOS_DOS_BOTOES.playlist}</Text>
        </Toque>
      );
      case 'descarregar': {
        const estado = downloadNoMenuDe(faixaDoLeitor);
        const pode = podeDescarregar(faixaDoLeitor);
        return (
          <Toque key={b} escala={ESCALA.icone} accessibilityRole="button" disabled={!pode}
            accessibilityLabel={estado === 'descarregada' ? 'Remove download' : estado === 'a-descarregar' ? 'Cancel download' : 'Download'}
            onPress={() => { hapticSelection(); if (current) void alternarDownload(current); }}
            style={[styles.utilityIconBtn, !pode && { opacity: 0.4 }]}>
            <NaCorDosControlos>{(corDosControlos) => (
            <Ionicons name={estado === 'descarregada' ? 'checkmark-circle' : estado === 'a-descarregar' ? 'close-circle-outline' : 'arrow-down-circle-outline'}
              size={22} color={estado === 'descarregada' ? corDosControlos : colors.text} />
            )}</NaCorDosControlos>
            <Text style={styles.utilityIconLabel} numberOfLines={1}>{NOMES_DOS_BOTOES.descarregar}</Text>
          </Toque>
        );
      }
      case 'carro': return (
        <Toque key={b} escala={ESCALA.icone} accessibilityRole="button" accessibilityLabel={NOMES_DOS_BOTOES.carro}
          onPress={() => { hapticSelection(); setModoCarro(true); }} style={styles.utilityIconBtn}>
          <Ionicons name="car-sport-outline" size={22} color={colors.text} />
          <Text style={styles.utilityIconLabel} numberOfLines={1}>{ROTULOS_DOS_BOTOES.carro}</Text>
        </Toque>
      );
    }
  };
  /** O menu do temporizador: as mesmas escolhas das Definições, com o ✓ na de agora. */
  const minutosDoSono = [0, 15, 30, 45, 60];
  const { sleepTimerTimeLeft: sonoRestanteS, pararNoFimDaFaixa: sonoNoFim } = usePlayer.getState();
  const escolhaDoSono = sonoNoFim ? 5 : sonoRestanteS === 0 ? 0
    : sonoRestanteS <= 15 * 60 ? 1 : sonoRestanteS <= 30 * 60 ? 2 : sonoRestanteS <= 45 * 60 ? 3 : 4;
  const accoesDoSono: PlayerAction[] = ['Off', '15 minutes', '30 minutes', '45 minutes', '1 hour', 'End of song'].map((nome, i) => ({
    label: nome,
    icon: 'moon-outline' as const,
    escolhida: i === escolhaDoSono,
    onPress: () => {
      setMenuDoSono(null);
      const p = usePlayer.getState();
      if (i === 5) p.setSleepTimerNoFimDaFaixa();
      else p.setSleepTimer(minutosDoSono[i] ?? 0);
    },
  }));

  return (
    <>
    <View style={[StyleSheet.absoluteFill, parado && styles.parado]} pointerEvents={parado ? 'none' : 'box-none'}
      accessibilityElementsHidden={parado} importantForAccessibility={parado ? 'no-hide-descendants' : 'auto'}>
      {reafirmar}
      <SessaoDoHandoff current={current} isPlaying={isPlaying} />
      {/* ===================== OVERLAY EXPANDIDO ===================== */}
      {/* A página nasce a crescer (0,86 -> 1) e a subir, e no gesto é o
          cartão que encolhe com o dedo. Tudo à volta do mesmo pivô (50%, 40%),
          que é o da capa no `vooDaMoldura`. Ver state/transicaoDoLeitor.ts. */}
      <PanGestureHandler
        enabled={expanded && !aterrando}
        activeOffsetY={12}
        failOffsetX={[-16, 16]}
        onGestureEvent={eventoDoDedo}
        onHandlerStateChange={aoMudarOGesto}
      >
      <Animated.View
        pointerEvents={(expanded || previaSemAStore) && !aterrando ? 'auto' : 'none'}
        // O gesto de voltar do VoiceOver (dois dedos em Z) fecha o leitor (23/12).
        accessibilityElementsHidden={!aberto} importantForAccessibility={aberto ? 'auto' : 'no-hide-descendants'}
        onAccessibilityEscape={() => setExpanded(false)}
        style={[
          styles.full,
          {
            overflow: 'hidden',
            opacity: folhaOpacidade,
            borderRadius: folhaRaio,
            transform: [
              { translateX: cartaoXVisto },
              { translateY: folhaSubir },
              { scale: folhaEscala },
            ],
          },
        ]}
      >
        {/* O fundo do leitor (10/10, personalização): a capa desfocada (o de
            sempre), a cor dela (a mesma imagem tão desfocada que fica só a
            cor), duas cores dela a mexer devagar (FundoEmGradiente), ou preto. */}
        {capaPoster ? (
          <FundoDoPoster
            uri={imagemDoPoster}
            tom={tomDoPoster && ap.posterMono ? emCinzento(tomDoPoster) : tomDoPoster}
            mono={ap.posterMono}
            altura={alturaDoPoster(vidFull.y + vidFull.h, H)}
          />
        ) : <>
        {ap.fundoLeitor === 'preto' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]} />
          : ap.fundoLeitor === 'gradiente' ? <FundoEmGradiente uri={fundo?.uri ?? null} animar={aberto} /> : fundo ? (
          // Desfocado a partir da miniatura pequena (desfoqueLeve): o mesmo
          // fundo, sem desfocar 1280 px no instante do skip. Sem onError: a
          // falha da maxres é a capa da frente que a diz.
          <Image
            source={{ uri: fundo.uri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            blurRadius={ap.fundoLeitor === 'cor' ? fundo.raio * 4 : fundo.raio}
            transition={450}
          />
        ) : null}
        {ap.fundoLeitor === 'preto' ? null : <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: veu.opacidadeDoVeu }]}>
        {capaFlutuante ? (
          // Com a capa 3D, o véu de cima para baixo dá lugar a uma vinheta
          // centrada na capa: mais leve atrás dela, para a cor da capa se ver no
          // fundo, e escura nos cantos. Em baixo continua escuro para os
          // controlos. Ver lib/capaFlutuante3D.ts.
          <>
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Image source={VINHETA_DA_CAPA_3D} style={StyleSheet.absoluteFill} contentFit="fill" />
            </View>
            <LinearGradient
              colors={['rgba(6,6,8,0)', 'rgba(6,6,8,0.75)', colors.bg]}
              locations={[0.55, 0.78, 1]}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
          </>
        ) : (
          <LinearGradient
            colors={['rgba(6,6,8,0.30)', 'rgba(6,6,8,0.72)', colors.bg]}
            locations={[0, 0.55, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        )}
        </View>}
        {ap.fundoLeitor !== 'preto' && veu.escurecer > 0 ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: veu.escurecer }]} />
        ) : null}
        </>}

        {/* cabeçalho — o arrasto para fechar agora é da página toda */}
        <Animated.View
          style={[styles.fullHeader, { marginTop: insets.top + 6 }, { opacity: ESCADA[0].opacidade, transform: [{ translateY: ESCADA[0].subir }] }]}
        >
          {/* A sombra por trás do topo (22/12): numa capa clara o "Playing from" era
              cinzento sobre cinzento. */}
          <LinearGradient pointerEvents="none" colors={['rgba(6,6,8,0.62)', 'rgba(6,6,8,0.34)', 'rgba(6,6,8,0)']} locations={[0, 0.55, 1]}
            style={[styles.sombraDoTopo, { top: -insets.top - 6, height: insets.top + HEADER_H + 52 }]} />
          <BolaDoLeitor icone="chevron-down" label="Minimize player" onPress={() => setExpanded(false)} />
          {/* Marca empilhada: símbolo em cima, nome por baixo, ambos ao
              centro. O ficheiro é quadrado com a marca ao centro (ocupa 84%
              da largura), por isso a caixa também é quadrada -- numa caixa
              larga o `contain` encolhia-a até não se ver. */}
          <View style={styles.headerCenter}>
            {seguindoAlguem ? <BarraDeSeguir compacta /> : ap.topo === 'origem' && origemNoTopo ? (
              // "Playing from" (o G1, 10/10), só em texto e maior (22/12): o símbolo
              // que lhe andava ao lado perdia-se numa capa clara.
              <Toque
                escala={ESCALA.cartao}
                disabled={!destinoDoTopo && !temSessao}
                onPress={() => {
                  if (temSessao) { setSessaoAberta(true); return; }
                  if (destinoDoTopo) { setExpanded(false); irParaNoIphone(destinoDoTopo); }
                }}
                accessibilityRole={destinoDoTopo ? 'link' : temSessao ? 'button' : undefined}
                accessibilityLabel={`${olhoDaOrigem(origemNoTopo.antes)} ${origemNoTopo.nome}`}
                style={styles.origemDoTopo}
              >
                <Text numberOfLines={1} style={styles.textoDoOlho}>{olhoDaOrigem(origemNoTopo.antes)}</Text>
                <Text numberOfLines={1} style={styles.nomeDaOrigem}>{origemNoTopo.nome}</Text>
              </Toque>
            ) : (
              <>
                <Image
                  source={require('../../assets/auth-logo.png')}
                  style={{ width: 22, height: 22 }}
                  contentFit="contain"
                />
                {/* Com o "Playing from" e uma música sem origem: só o símbolo. */}
                {ap.topo === 'marca' ? <Text style={styles.brandName}>
                  {APP_NAME.toUpperCase()}
                </Text> : null}
              </>
            )}
          </View>
          {/* As opções no canto (22/12), e o fechar de vez dentro delas. */}
          <View ref={ancoraDasOpcoes} collapsable={false}>
            <BolaDoLeitor icone="ellipsis-horizontal" label="Song options" onPress={abrirOpcoes} />
          </View>
        </Animated.View>


        {/* O espaço reservado à capa (a moldura flutua por cima nesta
            posição). Teve no canto um auscultador a dizer que havia Jam; saiu
            quando o indicador de visibilidade da fila de baixo passou a dizer
            o mesmo -- com quantas pessoas, e a abrir a mesma folha. Dois sinais
            para uma coisa, e um deles em cima da capa. */}
        <View style={{ height: vidFull.h, marginTop: AR_ACIMA_DA_CAPA, marginBottom: spacing.sm }} />

        {/* O lugar por baixo da capa. Teve dois pontos (a capa e o verso dela);
            saíram a 8/12, a pedido do João: a letra abre pelo botão Lyrics, pela
            linha da letra e pelo gesto de rodar. O lugar fica, vazio e com a mesma
            altura, para nada saltar e para a legenda do AutoMix e o botão do
            relatório terem onde aparecer. */}
        <Animated.View style={[styles.pontosDoCubo, { opacity: ESCADA[1].opacidade, transform: [{ translateY: ESCADA[1].subir }] }]}>
          {legendaDaPassagem ? <LegendaDaPassagem texto={legendaDaPassagem} /> : null}
          {/* Preso a arrancar: no lugar por baixo da capa, o botão que guarda o que
              estava a acontecer (lib/relatorioDoArranque.ts). Só existe
              enquanto está preso. */}
          {montagem.preso ? (
            <Toque hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
              escala={ESCALA.icone}
              onPress={() => { void partilharRelatorioDoArranque(montagem.preso); }}
              style={styles.botaoDoRelatorio}
              accessibilityRole="button"
              accessibilityLabel="Save a report about why this song is stuck"
            >
              <Ionicons name="document-text-outline" size={13} color="rgba(255,255,255,0.8)" />
              <Text style={styles.textoDoRelatorio}>Save report</Text>
            </Toque>
          ) : null}
        </Animated.View>

        {/* A linha da letra por baixo da capa (8/12, a L1 "No chão"): parada, por
            baixo da capa e da sombra dela, e o lugar guardado com ou sem letra (o
            nome não salta). Tocar abre o verso da capa. Nunca no Poster (a letra já
            está por cima da foto); apaga-se com o verso aberto, a fila e o carro. */}
        {Platform.OS === 'ios' && ap.letraSobACapa !== 'nao' && !capaPoster && faixaDoLeitor ? (
          <Animated.View style={{ opacity: ESCADA[1].opacidade, transform: [{ translateY: ESCADA[1].subir }] }}>
            <LetraSobACapa
              track={faixaVista} modo={ap.letraSobACapa} reduzido={reducedMotion}
              escondida={!aberto || showLyrics || filaAberta || modoCarro}
              aoTocar={abrirAsLetrasPelaLinha}
            />
          </Animated.View>
        ) : null}

        <ScrollView
          style={styles.bodyScroll}
          contentContainerStyle={[styles.staticBody, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
          onLayout={(event) => setBodyHeight(event.nativeEvent.layout.height)}
          onContentSizeChange={(_width, height) => setBodyContentHeight(height)}
          scrollEnabled={bodyContentHeight > bodyHeight + 1 && !scrubbing}
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          {/* O corpo reparte a folga por TRÊS espaçadores iguais: por cima do
              título, entre o artista e a barra, e entre o play e o Queue/EQ.
              Com o `space-between` eram duas folgas e nada por cima do título,
              que ficava colado aos pontos do cubo com um vazio por baixo do
              artista (13/9). Os espaçadores descontam o que não se vê -- a
              margem dos pontos e o toque invisível da barra --, para os três
              espaços que se VEEM serem iguais. Medido na preview: 45/44/45 pt. */}
          <View style={[styles.folga, styles.folgaDeCima]} />

          {/* O título à esquerda e grande, com o avião e o coração à direita (22/12); ao
              centro (Customise › Title), entre os dois, sem círculo e com o mesmo alvo --
              é essa simetria que o deixa mesmo ao centro do ecrã. Uma linha só: o que não cabe desvanece, e tocar
              dá-lhe uma volta (TextoQueCabe). O toque longo continua a copiar. */}
          <Animated.View style={[styles.titleRow, { opacity: ESCADA[2].opacidade, transform: [{ translateY: ESCADA[2].subir }] }]}>
            {tituloAoCentro ? coracaoDoTitulo : null}
            <View
              style={[styles.textosDoTitulo, !tituloAoCentro && styles.textosAEsquerda]}
              onLayout={(e) => {
                const w = e.nativeEvent.layout.width;
                setLarguraDoTitulo((antes) => (Math.abs(antes - w) > 0.5 ? w : antes));
              }}
            >
              {/* Sem nada entre parênteses no fim: aqui não se distingue a
                  versão, e as listas continuam a mostrá-la (tituloNoLeitor). */}
              <TextoQueCabe
                rola
                texto={tituloNoLeitor(faixaVista)}
                style={[styles.trackTitle, tituloAoCentro && styles.trackTitleAoCentro, fonteDosTitulos(ap.titulos)]}
                larguraDisponivel={larguraDoTitulo}
                aEsquerda={!tituloAoCentro}
                onLongPress={handleTitleLongPress}
              />
              {/* O nome do artista leva à página dele, como em todo o resto da
                  app. A caixa encolhe à medida do nome para o toque acabar onde
                  ele acaba -- um alvo invisível a ocupar a linha inteira apanha
                  toques que não eram para ele.

                  E fica SEMPRE o artista: aqui aparecia "Downloading… 42%"
                  enquanto a faixa descarregava. Era verdade, e era a pior
                  maneira de o dizer -- quem desistiu da app por isso (13/9)
                  lia que tinha de fazer download de cada música. Que a faixa
                  ainda não está pronta já o diz a capa, a respirar. */}
              {nomesDoArtista.length > 1 ? (
                // Vários artistas (1/12): cada nome leva à página dele, numa linha
                // de texto só (até duas), com as vírgulas entre eles.
                <Text numberOfLines={2}
                  style={[styles.trackArtist, styles.artistaDoTitulo, styles.variosArtistas, !tituloAoCentro && styles.variosAEsquerda]}>
                  {nomesDoArtista.map((n, i) => <React.Fragment key={`${i}:${n}`}>
                    {i > 0 ? ', ' : null}
                    <Text accessibilityRole="link" accessibilityLabel={`View ${n}`}
                      onPress={() => { hapticSelection(); irParaOArtista(n); }}>{n}</Text>
                  </React.Fragment>)}
                </Text>
              ) : (
              <Toque
                escala={ESCALA.cartao}
                onPress={abrirArtista}
                disabled={!temArtista}
                hitSlop={8}
                accessibilityRole={temArtista ? 'link' : undefined}
                accessibilityLabel={temArtista ? `View ${nomeDoArtista}` : undefined}
                style={[styles.artistaDoTitulo, !tituloAoCentro && { alignSelf: 'flex-start' }]}
              >
                <TextoQueCabe
                  texto={nomeDoArtista}
                  style={styles.trackArtist}
                  larguraDisponivel={larguraDoTitulo}
                />
              </Toque>
              )}
            </View>
            {/* À esquerda, o avião e o coração; ao centro o coração está do outro lado. */}
            {enviarDoTitulo}
            {tituloAoCentro ? null : coracaoDoTitulo}
          </Animated.View>

          <View style={[styles.folga, styles.folgaAntesDaBarra]} />

          {/* A barra vive com os controlos, a 20 pt da fila de botões: é do
              transporte que ela fala, e colada ao título deixava-o sem ar. */}
          <Animated.View style={[styles.controls, { opacity: ESCADA[3].opacidade, transform: [{ translateY: ESCADA[3].subir }] }]}>
            <BarraDoLeitor onSeek={seekTo} onScrubbingChange={setScrubbing} grossa={ap.barra === 'grossa'} emOnda={ap.barra === 'onda'}
              previa={previaSemAStore ? previa : null} />
              <PlayerControlRow>
              {/* Um episódio de podcast (9/12, a A de docs/feedback-9-12-maquete.html):
                  a velocidade no lugar do shuffle, −15 s e +15 s (eram +30 até 20/12) no lugar de anterior e
                  seguinte, e sem repeat. */}
              {/* (O PlayerControlRow conta os filhos para as larguras: um por lugar, sem fragmentos.) */}
              {eEpisodio ? (
              <Toque escala={ESCALA.icone} style={styles.transportButton} onPress={proximaVelocidadeDoEpisodio}
                accessibilityRole="button" accessibilityLabel={`Playback speed ${rotuloDaVelocidade(velocidadeAgora)}`}>
                <Text style={styles.velocidadeDoEpisodio}>{rotuloDaVelocidade(velocidadeAgora)}</Text>
              </Toque>
              ) : (
              /* Três estados: apagado, ligado, e inteligente. Neste, a seta que entra ganha a
                  outra cor da capa (22/12, era um ponto ao canto): sem nada, ligar o inteligente
                  não se distinguia do normal e ninguém saberia em que modo está. */
              <Toque
                escala={ESCALA.icone}
                style={styles.transportButton}
                onPress={onToggleShuffle}
                accessibilityRole="button"
                accessibilityLabel={rotuloDoModo(modoDeShuffle(shuffle, shuffleInteligente))}
              >
                {/* Ligado leva a cor dos controlos, desligado fica cinzento: ao lado de um
                    anterior e um seguinte brancos, um shuffle branco não dizia em que estado
                    estava. */}
                <NaCorDosControlos>{(corDosControlos) => (
                  <SimboloDoShuffle tamanho={22} cor={shuffle ? corDosControlos : colors.textTertiary} inteligente={shuffleInteligente} />
                )}</NaCorDosControlos>
              </Toque>
              )}

              {eEpisodio ? (
              <Toque escala={ESCALA.icone} style={styles.transportButton} onPress={() => saltarNoEpisodio(-SALTO_ATRAS_S)}
                accessibilityRole="button" accessibilityLabel={`Back ${SALTO_ATRAS_S} seconds`}>
                <DesenhoDoSalto segundos={SALTO_ATRAS_S} atras cor={colors.text} />
              </Toque>
              ) : (
              <Toque
                escala={ESCALA.icone}
                accessibilityRole="button"
                accessibilityLabel="Previous song"
                // Nunca apagado (3/10): na primeira faixa recomeça-a.
                onPress={prev}
                style={styles.transportButton}
              >
                <Ionicons name="play-skip-back" size={28} color={colors.text} />
              </Toque>
              )}

              <NaCorDosControlos>{(corDosControlos) => (
              <NoToqueDoPlay aTocar={aTocarNoBotao}>{(aTocarNoBotao) => (
              <Toque
                escala={ESCALA.botao}
                accessibilityRole="button"
                accessibilityLabel={aTocarNoBotao ? 'Pause' : 'Play'}
                onPress={tocarOuPausar}
                style={[styles.playBtn, ap.play === 'anel' && [styles.playAnel, { borderColor: corDosControlos }], ap.play === 'icone' && styles.playIcone, ap.play === 'metal' && styles.playMetal]}
              >
                {/* O metal (23/11, de origem): o disco de metal escovado do PC, com o laço de luz. */}
                <NoMetal ligado={ap.play === 'metal'} lado={LADO_DO_PLAY} aTocar={aTocarNoBotao}>
                {/* `trocar`: play e pause sao o mesmo botao, e cruzam-se no
                    sitio. Nao `pulsar`: quem carrega no play ja esta a olhar
                    para ele, nao precisa de aviso. */}
                <StateIcon
                  trocar
                  name={aTocarNoBotao ? 'pause' : 'play'}
                  size={ap.play === 'icone' ? 44 : 27}
                  color={ap.play === 'cheio' ? colors.bg : ap.play === 'metal' ? tintaDoMetal.cor : colors.text}
                  /**
                   * O acerto optico do triangulo, e porque era uma MARGEM que
                   * nao chegava a acontecer.
                   *
                   * O `style` do StateIcon vai parar ao proprio `Ionicons`, que
                   * ja esta centrado numa caixa do tamanho exacto do icone. Uma
                   * `marginLeft` ali faz o filho ficar mais largo do que a
                   * caixa, e o `alignItems: 'center'` reparte esse excesso
                   * pelos dois lados -- so metade do deslocamento chegava ao
                   * ecra. Era por isso que o triangulo continuava a parecer
                   * encostado a esquerda.
                   *
                   * Um `translateX` nao mexe no layout: sai do centro e vai
                   * inteiro. O valor mede-se na letra dos icones
                   * (`lib/centroDoSimbolo.ts`, o centro de MASSA do triangulo).
                   */
                  style={[ap.play === 'metal' && tintaDoMetal.gravado, !aTocarNoBotao && { transform: [{ translateX: (ap.play === 'icone' ? 44 : 27) * centroDoSimbolo('play') }] }]}
                />
                </NoMetal>
              </Toque>
              )}</NoToqueDoPlay>
              )}</NaCorDosControlos>

              {eEpisodio ? (
              <Toque escala={ESCALA.icone} style={styles.transportButton} onPress={() => saltarNoEpisodio(SALTO_A_FRENTE_S)}
                accessibilityRole="button" accessibilityLabel={`Forward ${SALTO_A_FRENTE_S} seconds`}>
                <DesenhoDoSalto segundos={SALTO_A_FRENTE_S} cor={colors.text} />
              </Toque>
              ) : (
              <Toque
                escala={ESCALA.icone}
                accessibilityRole="button"
                accessibilityLabel="Next song"
                onPress={() => { void next(); }}
                // A mesma regra do mini-player (3/10): com o rádio ligado a
                // fila nunca acaba, e o botão ficava apagado na última faixa.
                disabled={atQueueEnd}
                style={[styles.transportButton, atQueueEnd && styles.dimmed]}
              >
                <Ionicons name="play-skip-forward" size={28} color={colors.text} />
              </Toque>
              )}

              {eEpisodio ? <View style={styles.transportButton} /> : (
              <Toque
                escala={ESCALA.icone}
                style={styles.transportButton}
                onPress={onCycleRepeat}
                accessibilityRole="button"
                accessibilityState={{ selected: repeatMode !== 'off' }}
                accessibilityLabel={
                  repeatMode === 'one' ? 'Repeat this song'
                    : repeatMode === 'all' ? 'Repeat queue' : 'Repeat off'
                }
              >
                <NaCorDosControlos>{(corDosControlos) => (
                <StateIcon
                  name="repeat"
                  size={22}
                  // O mesmo do shuffle, e pela mesma razao.
                  color={repeatMode === 'off' ? colors.textTertiary : corDosControlos}
                />
                )}</NaCorDosControlos>
                {repeatMode === 'one' ? (
                  <View style={styles.repeatOneBadge}>
                    <Text style={styles.repeatOneText}>1</Text>
                  </View>
                ) : null}
              </Toque>
              )}
              </PlayerControlRow>
          </Animated.View>

          <View style={styles.folga} />

          {/* Grupo de Rodapé: Botão Recuar & Botões Utilitários (Fila & Equalizador) */}
          <Animated.View style={[styles.bottomGroup, { opacity: ESCADA[4].opacidade, transform: [{ translateY: ESCADA[4].subir }] }]}>
            {/* O "15-second skip" das Definições (20/12, era só o recuo): −15 e +15 numa
                música, com o desenho dos saltos de um episódio, mais apagado. Um episódio
                já os tem no lugar de anterior e seguinte. */}
            {showRewindButton && !eEpisodio ? (
              <View style={styles.saltosDaMusica}>
                <Toque escala={ESCALA.icone} style={styles.transportButton} onPress={() => saltarNaFaixa(-SALTO_ATRAS_S)}
                  accessibilityRole="button" accessibilityLabel={`Back ${SALTO_ATRAS_S} seconds`}>
                  <DesenhoDoSalto segundos={SALTO_ATRAS_S} atras cor={colors.textSecondary} />
                </Toque>
                <Toque escala={ESCALA.icone} style={styles.transportButton} onPress={() => saltarNaFaixa(SALTO_A_FRENTE_S)}
                  accessibilityRole="button" accessibilityLabel={`Forward ${SALTO_A_FRENTE_S} seconds`}>
                  <DesenhoDoSalto segundos={SALTO_A_FRENTE_S} cor={colors.textSecondary} />
                </Toque>
              </View>
            ) : null}

            {/* Os botões de baixo soltos, também com o Liquid Glass (28/11, o João: "um
                retângulo que não gosto nada, eu não pedi"). A cápsula de vidro à volta
                deles saiu. */}
            {/* Quem ouve contigo (11/12, a B): um botão a mais só enquanto alguém ouve, como
                a Jam no Spotify. Com ele, as colunas ficam iguais (a do canto tinha 48 pt). */}
            <PlayerControlRow iguais={haQuemOuveComigo}>
              {ap.botoes.length < MAXIMO_DE_BOTOES || !haQuemOuveComigo ? <View /> : []}
              {ap.botoes.map(botaoDeBaixo)}
              {haQuemOuveComigo ? [<BotaoOuvemComigo key="comigo" estilo={styles.utilityIconBtn} estiloDoRotulo={styles.utilityIconLabel} />] : []}
              {ap.botoes.length < MAXIMO_DE_BOTOES || !haQuemOuveComigo ? <View /> : []}
            </PlayerControlRow>
          </Animated.View>
        </ScrollView>
        {/* A prévia do toque antes de a música entrar na store (1/12, ~350 ms): os
            toques param aqui. Os botões agiriam na música de antes, e sem isto
            passavam para a lista por trás. */}
        {previaSemAStore ? <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => true} /> : null}
      </Animated.View>
      </PanGestureHandler>

      <PanGestureHandler
        enabled={!expanded && !shouldHide}
        activeOffsetX={12}
        failOffsetY={[-12, 12]}
        onGestureEvent={eventoDoMini}
        onHandlerStateChange={aoMudarODeslizeDoMini}
      >
      <Animated.View
        accessibilityElementsHidden={shouldHide || expanded} importantForAccessibility={shouldHide || expanded ? 'no-hide-descendants' : 'auto'}
        pointerEvents={shouldHide || expanded ? 'none' : 'auto'}
        style={[
          styles.mini,
          vidro && styles.miniNoVidro,
          {
            bottom: miniBottom,
            // Ao abrir sobe um pouco a crescer e some; no gesto de fechar volta
            // a aparecer por baixo do cartão (state/transicaoDoLeitor.ts).
            transform: nos.miniTransform,
            opacity: nos.miniOpacidade,
          },
        ]}
      >
          {/* A seda a vir da direita (23/12, `SedaDaApp.tsx`). */}
          <SedaDoMini ativo={!!current && !shouldHide && !aberto} />
          {/* Para o VoiceOver é um elemento só: os botões de dentro são ações do rotor (23/12, auditoria A4). */}
          <Pressable style={() => [styles.miniInner, vidro && styles.miniInnerNoVidro]}
            accessibilityRole="button"
            accessibilityLabel={`${tituloDaFaixa(faixaMostrada)}, ${displayArtist(faixaMostrada)}`}
            accessibilityHint="Opens the player"
            accessibilityActions={[
              { name: 'tocar', label: isPlaying ? 'Pause' : 'Play' },
              eEpisodio ? { name: 'seguinte', label: `Forward ${SALTO_A_FRENTE_S} seconds` } : { name: 'seguinte', label: 'Next song' },
              ...(faixaDoLeitor.source === 'podcast' ? [] : [{ name: 'guardar', label: guardadaAgora ? 'Remove from Liked Songs' : 'Add to Liked Songs' }]),
              { name: 'fechar', label: 'Close player' },
            ]}
            onAccessibilityAction={(e) => {
              const n = e.nativeEvent.actionName;
              if (n === 'tocar') togglePlay();
              else if (n === 'seguinte') { if (eEpisodio) saltarNoEpisodio(SALTO_A_FRENTE_S); else if (!atQueueEnd) void next(); }
              else if (n === 'guardar') { hapticDoCoracao(!guardadaAgora); void saveCurrentToLibrary(); }
              else void closePlayerSmoothly();
            }}
            onPress={() => {if(!swiping.current)setExpanded(true);}}>
            {tocaNoMotor ? (
              // slot — o WebView flutua exatamente por cima desta área
              <View style={[styles.miniVideoSlot, vidro && styles.miniArtNoVidro]} />
            ) : faixaMostrada.artworkUrl ? (
              <Image
                source={{ uri: faixaMostrada.artworkUrl }}
                style={[styles.miniArt, vidro && styles.miniArtNoVidro]}
                contentFit="cover"
              />
            ) : (
              <View style={[styles.miniArt, vidro && styles.miniArtNoVidro, styles.artFallback]}>
                <Ionicons name="musical-notes" size={16} color={colors.textTertiary} />
              </View>
            )}

            <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
              <Text
                numberOfLines={1}
                // O mini tem altura fixa: a letra grande cortava-se em cima e em baixo (23/12, auditoria A6).
                maxFontSizeMultiplier={ESCALA_MAXIMA.fixa}
                style={[type.body, { fontWeight: '600', fontSize: 13.5 }]}
              >
                {tituloDaFaixa(faixaMostrada)}
              </Text>
              {/* O artista, e não "Downloading…": ver a nota no leitor grande. */}
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[type.caption, { fontSize: 11 }]}>
                {displayArtist(faixaMostrada)}
              </Text>
            </View>

            {/* Guardar sem ter de abrir o player todo. Um episódio não se guarda (14/12). */}
            {faixaDoLeitor.source === 'podcast' ? null : (
            <NaCorDoTema>{(theme) => (
              <CoracaoDoLeitor
                key={savedKey(faixaDoLeitor)}
                guardada={guardadaAgora}
                aoAlternar={saveCurrentToLibrary}
                tamanho={19}
                cor={colors.textSecondary}
                corCheio={theme.color}
                estilo={styles.miniBtn}
                hitSlop={8}
              />
            )}</NaCorDoTema>
            )}
            <NoToqueDoPlay aTocar={isPlaying}>{(isPlaying) => (
            <Toque escala={ESCALA.icone} accessibilityRole="button" accessibilityLabel={isPlaying ? 'Pause' : 'Play'} hitSlop={8} onPress={tocarOuPausar} style={styles.miniBtn}>
              <NoMetal ligado={ap.play === 'metal'} lado={32} aTocar={isPlaying}>
                <StateIcon
                  trocar
                  name={isPlaying ? 'pause' : 'play'}
                  size={ap.play === 'metal' ? 16 : 22}
                  color={ap.play === 'metal' ? tintaDoMetal.cor : colors.text}
                  style={ap.play === 'metal' && [tintaDoMetal.gravado, !isPlaying && { transform: [{ translateX: 16 * centroDoSimbolo('play') }] }]}
                />
              </NoMetal>
            </Toque>
            )}</NoToqueDoPlay>
            {/* Num episódio (9/12), o seguinte do mini leitor é o +15 s. */}
            {eEpisodio ? (
              <Toque escala={ESCALA.icone} hitSlop={8} onPress={() => saltarNoEpisodio(SALTO_A_FRENTE_S)}
                accessibilityRole="button" accessibilityLabel={`Forward ${SALTO_A_FRENTE_S} seconds`} style={styles.miniBtn}>
                <Ionicons name="play-forward" size={20} color={colors.text} />
              </Toque>
            ) : (
            <Toque
              escala={ESCALA.icone}
              hitSlop={8}
              onPress={() => { void next(); }}
              // Com o rádio ligado a fila nunca é o fim: o `next()` estende-a.
              disabled={atQueueEnd}
              accessibilityRole="button" accessibilityLabel="Next song"
              style={[styles.miniBtn, atQueueEnd && styles.dimmed]}
            >
              <Ionicons name="play-skip-forward" size={20} color={colors.text} />
            </Toque>
            )}
          </Pressable>

          {/* linha de progresso fina */}
          <View style={[styles.miniTrack, vidro && styles.miniTrackNoVidro]} pointerEvents="none">
            <PreenchimentoDoMini />
          </View>
        </Animated.View>
      </PanGestureHandler>

      {/* Os avisos do Jam, por cima do leitor pequeno. A barra permanente que
          aqui vivia saiu (11/9/2026): quem está e o que vem a seguir vêem-se no
          botão do Jam do leitor grande. Ficou só o que o Jam tem para DIZER --
          ver `soAvisos`. Sem faixa nenhuma a barra continua inteira, lá em
          cima, porque aí é a única porta para o Jam. */}
      {!shouldHide && !aberto ? (
        <Animated.View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: spacing.xl,
            right: spacing.xl,
            // Solta, com folga: um aviso que passa não é uma peça do leitor.
            // Por cima do vidro da base, e desce com ela.
            bottom: miniBottom + (current ? alturaDoMini + 4 : 0) + spacing.sm,
            gap: 6,
            transform: [{ translateY: desvioDaMusica }],
          }}
        >
          {/* "Listening along with X · Leave": seguir alguém é um modo, e vê-se. */}
          <BarraDeSeguir />
          <BarraDaSessao soAvisos aoAbrir={() => setSessaoAberta(true)} />
        </Animated.View>
      ) : null}

      {/* ===================== A SOMBRA DA CAPA =====================
          Numa placa POR TRAS da moldura, e nao na propria moldura.
          ------------------------------------------------------------------
          Duas razoes, as duas do iOS. A primeira: uma sombra numa View com
          fundo transparente nao desenha -- o `CALayer` tira-a do conteudo da
          camada, e a moldura e transparente de propósito quando expandida,
          para o cubo poder rodar e deixar ver a pagina por tras. A segunda: a
          moldura tem `overflow: hidden` no mini, e isso corta a sombra.

          A placa e ENCOLHIDA em relacao a capa (ver `RECUO_DA_SOMBRA`) para
          ficar sempre escondida por baixo dela -- inclusive a meio da rotacao
          do cubo, onde a pegada do quadrado muda. O que se ve e so o que
          transborda: um halo curto em baixo e aos lados.

          Faz o MESMO voo da moldura (o `vooDaMoldura`), e so aparece com o
          leitor aberto: uma sombra debaixo da capa de 48 px do mini-player
          nao se veria e ainda pintava por baixo da barra. */}
      {faixaDoLeitor ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sombraDaCapa,
            {
              position: 'absolute',
              left: vidFull.x + RECUO_DA_SOMBRA,
              top: vidFull.y + RECUO_DA_SOMBRA,
              width: Math.max(0, vidFull.w - RECUO_DA_SOMBRA * 2),
              height: Math.max(0, vidFull.h - RECUO_DA_SOMBRA * 2),
              // Com a capa 3D a sombra é dela (a fatia do fundo). Esta placa é
              // plana e não roda: por trás das letras via-se como um quadrado
              // escuro desfasado da capa inclinada.
              opacity: nos.sombra,
              transform: vooDaMoldura,
            },
          ]}
        />
      ) : null}

      {/* ============ FRAME DE VÍDEO YOUTUBE (flutuante, nunca desmonta) ============ */}
      {faixaDoLeitor ? (
        <PanGestureHandler
          enabled={!aberto && !shouldHide}
          activeOffsetX={12}
          failOffsetY={[-12, 12]}
          onGestureEvent={eventoDaCapaNoMini}
          onHandlerStateChange={aoMudarODeslizeDoMini}
        >
        <Animated.View
          pointerEvents={shouldHide ? 'none' : 'auto'}
          accessibilityElementsHidden={shouldHide || !aberto} importantForAccessibility={shouldHide || !aberto ? 'no-hide-descendants' : 'auto'}
          style={{
            position: 'absolute',
            opacity: nos.molduraOpacidade,
            // A moldura fica SEMPRE com a geometria do player grande, e vai
            // ao mini por escala e deslocação. O left/top/width/height são
            // propriedades de layout: não correm no driver nativo, e cada
            // fotograma tinha de atravessar a ponte para o JS e recalcular
            // layout -- era isso que dava a sensação de meia-cadência ao
            // minimizar. Escala e deslocação correm na UI thread.
            //
            // Ordem importa: translate depois de scale, para o arrasto do dedo
            // continuar a ser em píxeis de ecrã e não em píxeis encolhidos.
            left: vidFull.x,
            top: vidFull.y,
            width: vidFull.w,
            height: vidFull.h,
            borderRadius: nos.moldura.borderRadius,
            transform: vooDaMoldura,
            overflow: aberto ? 'visible' : 'hidden',
            backgroundColor: aberto ? 'transparent' : '#000',
          }}
        >
          {tocaNoMotor && current && <View style={[StyleSheet.absoluteFill,{overflow:'hidden',borderRadius:20,opacity:aberto?0:1}]}><YouTubePlayerView track={current} /></View>}

          {/* Fundo preto opaco para tapar quaisquer controlos, logos ou botões do YouTube (WebView)
              de brilharem por trás quando a capa de álbum diminui de opacidade ao pulsar. */}
          {!aberto && (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]} pointerEvents="none" />
          )}

          {/* Mostramos SEMPRE a thumbnail por cima — o áudio nativo continua a
              tocar por trás. (A app é só áudio; o vídeo é irrelevante.) A capa
              "respira" (opacidade a pulsar) enquanto a música carrega. */}
          {/* A capa do mini fica SEMPRE montada (28/11), e não só com o leitor
              fechado: montava-se no fim da aterragem, e o expo-image entrava com
              o cruzamento de 250 ms sobre o fundo preto -- a capa piscava a preto
              depois de pousar (o vídeo do João). Aberto, só se vê no fim de uma
              aterragem (`capaDoMiniAberto`), recortada com o raio dela. */}
          {(origemDaEntrada?.uri || capaParaLista(artSource)) ? (
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.capaDoMiniNaMoldura, {
              borderRadius: aberto ? nos.raioDaCapaDoMiniAberto : nos.moldura.borderRadius,
              opacity: aberto ? nos.capaDoMiniAberto : 1,
            }]}>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: pulse }]}>
              {/* A MESMA imagem que a lista mostrava, e no mesmo formato: a
                  mini usa a mqdefault como as listas, não a que o player grande
                  carregou. Sem isto a capa aterrava e perdia as barras pretas
                  no momento do pouso -- dava-se pela troca, que é justamente o
                  que a animação existe para esconder. */}
              {/* A Ocultação também no mini (25/11): a mesma passagem, à escala
                  da moldura, que a corta. Não no pouso de uma música vinda de
                  uma lista: aí quem troca a capa é o voo. Nem com o leitor
                  aberto, onde ela não se vê. */}
              <OcultacaoDaCapa
                chave={chaveDaCapa} sentido={transicaoDaCapa.current?.sentido === -1 ? -1 : 1} lado={vidFull.w}
                capa={origemDaEntrada?.uri || capaParaLista(artSource) || null} corDe={faixaMostrada.artworkUrl ?? null}
                ligada={!origemDaEntrada && !aberto}
              >
                <Image
                  source={{ uri: origemDaEntrada?.uri || capaParaLista(artSource) || undefined }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  transition={origemDaEntrada ? 0 : 250}
                  onError={onArtError}
                />
              </OcultacaoDaCapa>
            </Animated.View>
            </Animated.View>
          ) : null}

          {/* A CAPA GRANDE TAMBEM RESPIRA enquanto carrega.
              O `pulse` so estava no mini-player: no leitor aberto -- que e
              onde se esta a olhar quando se espera pela musica -- a capa
              ficava parada e nada dizia que alguma coisa estava a acontecer.
              E o mesmo valor e a mesma animacao, so que aplicada aqui
              tambem. */}
          {/* Respira ESCURECENDO, e não ficando transparente. A 40% de opacidade
              via-se o que estava por trás -- a sombra da capa, com fundo preto, e o
              fundo do cubo --, e isso lia-se como uma moldura à volta da capa
              (13/9). O véu vive DENTRO da face do cubo, que recorta com o raio:
              a capa fica opaca e não há borda que se possa ver. */}
          {/* O cubo NÃO remonta por faixa (24/9): remontava, e cada skip
              construía outra vez as quatro laterais, os mosaicos do grão das
              duas faces e o verso desfocado, e o iPhone rasterizava tudo de
              novo -- no mesmo instante do "Recuo subtil", que engasgava. Só as
              letras levam a `key` da faixa (dentro do cubo). A capa da frente
              também já não (2/10): uma por faixa deixava a face preta entre
              a que saía e a que entrava (ver CapaComTransicao). */}
          {/* A capa do leitor fica MONTADA enquanto há música (25/10), e não
              só aberta: montava-se no instante em que o leitor começava a
              abrir -- o cubo, as quatro laterais rasterizadas, o grão e o verso
              --, e isso prendia a thread da interface nos primeiros fotogramas.
              As molas contam o tempo no nativo, por isso o primeiro fotograma
              visível já vinha adiantado: era o "choppy" ao tocar numa música
              (vídeo do João, 25/10: o fecho suave, a abertura aos saltos).
              Fechada fica invisível, sem toques, sem flutuar, sem o recuo do
              skip e sem letras (`aVista`). */}
          {/* No fim de uma aterragem apaga-se pela capa do mini, que está por baixo
              (`capaGrandeAberto`). */}
          {faixaDoLeitor ? (
            <Animated.View pointerEvents={aberto ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { opacity: aberto ? nos.capaGrandeAberto : 0 },
              // A batida na caixa toda (item 10): no 3D o cubo, no Float por cima da flutuação.
              respiracao ? { transform: [{ scale: respiracao }] } : null]}>
              <CapaDoLeitor
                track={faixaVista} size={vidFull.w} capaFlutuante={capaFlutuante} capaInteira={capaInteira} capaDaFrente={nos.capaDaFrente} montagem={montagem.animacao}
                transicao={transicaoDaCapa.current} artSource={artVisto} showLyrics={showLyrics}
                setShowLyrics={setShowLyrics} setCapaARodar={setCapaARodar} onArtError={onArtError}
                escurecerCapa={escurecerCapa} aoGostar={aoGostarPelaCapa} aFlutuar={ap.flutuar} aVista={aberto && !filaAberta}
              />
            </Animated.View>
          ) : null}

          {previa && barrasDaLinha.current ? (
            <BarrasNoVoo escala={vidFull.w / barrasDaLinha.current} raio={raioDaCapaGrande} opacidade={opacidadeDasBarras} />
          ) : null}

          {/* No modo mini, tocar no vídeo expande */}
          {!aberto ? (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => {if(!swiping.current)setExpanded(true);}}
            />
          ) : null}
        </Animated.View>
        </PanGestureHandler>
      ) : null}

      {/* ===================== TOAST DE ERRO ===================== */}
      {/* Com o leitor aberto, no cimo da capa (23/12, auditoria M2): em baixo tapava o play. */}
      {aviso ? (
        <Acende key={aberto ? 'aberto' : 'mini'}
          style={[styles.toast, aberto ? { top: insets.top + 6 + HEADER_H + 8 } : { bottom: miniBottom + alturaDoMini + 10 }]}
        >
          <Ionicons name="alert-circle" size={16} color={colors.danger} />
          <View style={{ flex: 1, gap: aviso.accoes.length ? 8 : 0 }}>
            <Text style={styles.toastText}>{aviso.mensagem}</Text>
            {/* Uma faixa que falha não pode custar o sítio na fila: daqui
                repete-se ou salta-se, e a fila fica onde estava. */}
            {aviso.accoes.length > 0 && (
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                {aviso.accoes.map((accao) => (
                  <Pressable
                    key={accao}
                    onPress={() => {
                      const st = usePlayer.getState();
                      setError(null);
                      // Parado numa falha (E18): resolver a mesma faixa de novo; pausado, retomar.
                      if (accao === 'repetir') { if (st.maquina.fase === 'falhou') st.tentarDeNovo(); else void st.togglePlay(); }
                      else void st.next();
                    }}
                    hitSlop={6}
                    style={({ pressed }) => [styles.accaoDoErro, pressed && { opacity: 0.6 }]}
                  >
                    <NaCorDoTema>{(theme) => (
                    <Text style={[type.caption, { color: theme.color, fontWeight: '700' }]}>
                      {accao === 'repetir' ? 'Try again' : 'Skip'}
                    </Text>
                    )}</NaCorDoTema>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </Acende>
      ) : null}


      {/* ===================== ADICIONAR A PLAYLIST ===================== */}
      <MenuFlutuante
        visivel={optionsVisible}
        ancora={ancora}
        aoFechar={() => setOptionsVisible(false)}
        aoFechado={() => { const fn = depoisDeFechar.current; depoisDeFechar.current = null; fn?.(); }}
        accoes={accoesDaFaixa}
      />
      <AddToPlaylistSheet
        visible={playlistOpen}
        track={current}
        onClose={() => setPlaylistOpen(false)}
      />
      {/* O temporizador dos botões de baixo (15/11). */}
      <MenuFlutuante
        visivel={menuDoSono !== null}
        ancora={menuDoSono}
        aoFechar={() => setMenuDoSono(null)}
        titulo={NOMES_DOS_BOTOES.temporizador}
        accoes={accoesDoSono}
      />

      {/* ========================== MODO CARRO ========================== */}
      <ModoCarro visivel={modoCarro} aoFechar={() => setModoCarro(false)} />

      {/* ===================== PARTILHAR COM UM AMIGO ===================== */}
      <ShareFriendSheet
        visible={partilhaAberta}
        itemType="track"
        item={current}
        onClose={() => setPartilhaAberta(false)}
      />
      <RecommendationPreferences
        visible={recomendacoesAbertas}
        track={current}
        reason={contextoDaRecomendacaoAtual()?.reason}
        onClose={() => setRecomendacoesAbertas(false)}
      />
      <FolhaSobreAMusica visible={sobreAberto} track={current} onClose={() => setSobreAberto(false)} />
      <FolhaDoCorte visible={corteAberto} track={current} onClose={() => setCorteAberto(false)} />
      <FolhaOuvemComigo aoIr={(d) => { setExpanded(false); irParaNoIphone(d); }} />

      {/* A fila passou a uma folha nativa do iOS (3/10): é o ecrã `Fila` do
          stack, e o que só o leitor sabe fazer chega-lhe pelo
          `registarAccoesDaFila` (state/filaNativa.ts). */}

      {/* ===================== EQUALIZADOR E VELOCIDADE ===================== */}
      <EqualizadorSheet
        visible={eqVisible}
        onClose={() => setEqVisible(false)}
      />
    </View>
    {parado ? barraSemMusica : null}
    <FolhaDaSessao visivel={sessaoAberta} aoFechar={() => setSessaoAberta(false)} />
    </>
  );
}

/**
 * A barra do leitor lê a posição ELA PRÓPRIA. A posição muda a cada evento do
 * motor (até duas vezes por segundo), e lida no `PlayerRoot` redesenhava o
 * leitor inteiro -- capa 3D, letras, controlos --, também com o leitor fechado
 * e com o ecrã bloqueado.
 */
function BarraDoLeitor({ previa = null, emOnda = false, ...props }: Pick<React.ComponentProps<typeof ProgressBar>, 'onSeek' | 'onScrubbingChange' | 'grossa'> & {
  /** A prévia do toque antes de a música entrar na store (1/12): a duração DELA, do zero. */
  previa?: Track | null;
  /** A barra em onda (7/12, item 11): com a onda lida, as barrinhas; antes, a linha. */
  emOnda?: boolean;
}) {
  const positionMs = usePlayer((s) => s.positionMs);
  const daStore = usePlayer((s) => s.durationMs);
  // Até o motor a dizer, a que as listas já sabem (24/12: "0:00" até ao som).
  const conhecida = useDuracaoDaLinha(usePlayer((s) => s.current));
  const daPrevia = useDuracaoDaLinha(previa);
  const durationMs = daStore || (conhecida ?? 0) * 1000;
  const ritmo = usePlayer((s) => s.playbackRate);
  // Desliza só com o leitor ABERTO e a app à frente: fechado, ninguém a vê, e
  // uma animação a correr mantinha o ecrã a redesenhar-se (lib/barraSuave.ts).
  const filaAberta = useFilaNativa((s) => s.aberta);
  const aVista = usePlayer((s) => s.isPlaying && s.expanded) && !filaAberta && AppState.currentState === 'active';
  // Fechar o leitor ou mudar de faixa larga um arrasto preso (6/10).
  const aberto = usePlayer((s) => s.expanded) && !filaAberta;
  const faixa = usePlayer((s) => s.current?.sourceId ?? null);
  // A risca do refrão (25/10): só com a opção ligada, e só pede com o leitor aberto.
  const refraoS = usePontoNaBarra(usePlayer((s) => s.current), aberto);
  const onda = useOndaDaFaixa(faixa, emOnda, aberto);
  const corDoTema = useTheme((s) => s.theme.color);
  if (previa) {
    // A da música antiga (a posição, o refrão) não se mostra por baixo da nova.
    return <ProgressBar positionMs={0} durationMs={(daPrevia ?? 0) * 1000} aTocar={false} ritmo={ritmo} faixa={faixa} aVista={aberto} refraoS={null} {...props} />;
  }
  return <ProgressBar positionMs={positionMs} durationMs={durationMs} aTocar={aVista} ritmo={ritmo} faixa={faixa} aVista={aberto} refraoS={refraoS}
    onda={onda} corDoRefrao={corDoTema} {...props} />;
}

/**
 * A capa (e as letras) do leitor aberto, fora do corpo do `PlayerRoot` (27/9).
 *
 * O `PlayerRoot` redesenha-se a cada mudança do estado da faixa -- a carregar,
 * a tocar, erro, a fila --, várias vezes em cada skip. Com a capa lá dentro, o
 * cubo inteiro (seis faces, o grão, as letras) era reconciliado de cada vez, no
 * mesmo instante do recuo da capa. Memorizada, só se redesenha quando muda o
 * que ela mostra: as props têm de ficar ESTÁVEIS (`useCallback`, `useMemo`).
 */
const CapaDoLeitor = React.memo(function CapaDoLeitor({
  track, size, capaFlutuante, capaInteira, capaDaFrente, montagem, transicao, artSource, showLyrics, setShowLyrics, setCapaARodar,
  onArtError, escurecerCapa, aoGostar, aFlutuar, aVista,
}: {
  track: Track;
  size: number;
  capaFlutuante: boolean;
  /** A capa "Full": sem cantos e sem o fio claro (10/10). */
  capaInteira: boolean;
  /**
   * Só com o Poster (16/11): a opacidade da capa da frente (1 a voar, 0 pousada,
   * por cima do fundo que já é ela). A face fica transparente, e as letras, o
   * duplo toque e o rodar continuam no quadrado. `null` nos outros estilos.
   */
  capaDaFrente: Animated.AnimatedInterpolation<number> | null;
  montagem: AnimacaoDaMontagem;
  transicao: { chave: string; sentido: Sentido } | null;
  artSource: string | null;
  showLyrics: boolean;
  setShowLyrics: (v: boolean) => void;
  setCapaARodar: (v: boolean) => void;
  onArtError: () => void;
  escurecerCapa: Animated.AnimatedInterpolation<number>;
  /** Dois toques na capa (`DuploToqueParaGostar`). Estável: a capa é memorizada. */
  aoGostar: () => void;
  /** A capa 3D a flutuar (10/10, personalização). */
  aFlutuar: boolean;
  /** O leitor aberto. Fechado, a capa fica montada mas parada (25/10). */
  aVista: boolean;
}) {
  // A Ocultação decide-se aqui (26/11), e não dentro da frente: as laterais da
  // capa 3D precisam da mesma passagem no MESMO desenho do skip, para a velha
  // ficar por cima delas com a mesma opacidade nativa. Só com a capa à frente,
  // não com a letra, e nunca no Poster pousado.
  const ocultacao = useOcultacao({
    chave: transicao?.chave ?? null, sentido: transicao?.sentido === -1 ? -1 : 1, lado: size, capa: artSource,
    corDe: track.artworkUrl ?? null, ligada: aVista && !showLyrics && !capaDaFrente,
  });
  // Na capa 3D, a face no ar já diz que está a carregar: o véu só escurece com ela
  // fechada (24/12: a capa passava de escura a acesa num fotograma, quando o som entrava).
  const veu = useMemo(() => (capaFlutuante ? Animated.multiply(escurecerCapa, montagem.veu) : escurecerCapa),
    [capaFlutuante, escurecerCapa, montagem.veu]);
  // Dois toques na capa gostam: um episódio não se gosta (14/12).
  const gosta = track.source !== 'podcast';
  return (
    <CapaFlutuante3D size={size} enabled={capaFlutuante} montagem={montagem} transicao={transicao} forcaDaPose={forcaDaPose} aFlutuar={aFlutuar && aVista} aVista={aVista}>
      {(pose3D) => (
        <CapaComLuas size={size} raio={capaFlutuante ? CAPA_FLUTUANTE.raio : capaInteira ? 0 : 20} pose3D={pose3D} capaDaQueSai={artSource} aVista={aVista} letras={showLyrics}>
        <ArtworkLyricsCube track={track} size={size} artwork={artSource} showLyrics={showLyrics} onChange={setShowLyrics} aoRodar={setCapaARodar} raio={capaFlutuante ? CAPA_FLUTUANTE.raio : capaInteira ? 0 : 20} aVista={aVista}
          frenteTransparente={!!capaDaFrente} velhaDasLaterais={ocultacao.velha} opacidadeDaVelha={capaDaFrente ? null : ocultacao.opacidadeDaVelha}
          sombrasDasLaterais={capaDaFrente ? null : ocultacao.sombras} quadrosDasLaterais={capaDaFrente ? null : ocultacao.quadros}
          front={capaDaFrente ? <>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: capaDaFrente }]}>
              {artSource ? <CapaComTransicao uri={artSource} onError={onArtError} /> : null}
              <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: escurecerCapa }]} />
            </Animated.View>
            {gosta ? <DuploToqueParaGostar aoGostar={aoGostar} /> : null}
          </> : <>{artSource?<DiscoDaOcultacao passagem={ocultacao} capa={artSource}><CapaComTransicao uri={artSource} onError={onArtError} /></DiscoDaOcultacao>:<View style={StyleSheet.absoluteFill} />}<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: veu }]} />{gosta ? <DuploToqueParaGostar aoGostar={aoGostar} /> : null}</>} pose3D={pose3D} />
        </CapaComLuas>
      )}
    </CapaFlutuante3D>
  );
});

/** A linha fina do mini-player, pela mesma razão. */
function PreenchimentoDoMini() {
  // Aos saltos de propósito: numa linha de 2 px avança menos de um píxel por
  // segundo, e uma animação contínua mantinha o ecrã a redesenhar-se sempre
  // que há música -- que é o que o aquecimento de 13/9 ensinou a evitar.
  // Com o leitor por cima ninguém a vê: anda de 1 em 1% (28/12), e acerta ao fechá-lo.
  const fraction = usePlayer((s) => {
    const f = s.durationMs > 0 ? Math.min(1, s.positionMs / s.durationMs) : 0;
    return s.expanded ? Math.round(f * 100) / 100 : f;
  });
  // Na cor do tema (3/10): a da capa com "seguir a cor da capa", o steel sem.
  const cor = useTheme((s) => s.destino.color);
  return <View style={[styles.miniTrackFill, { width: `${fraction * 100}%`, backgroundColor: cor }]} />;
}

const styles = StyleSheet.create({
  // O leitor sem música (1/12): montado, mas não se vê (`ultimaRef`).
  parado: { opacity: 0 },
  bodyScroll: { flex: 1 },
  staticBody: {
    /**
     * O corpo ocupa o que sobra e reparte-o.
     *
     * O `flexGrow` perdeu-se num refactor, e sem ele os espaçadores não têm o
     * que repartir: a capa, o título, os controlos e o Queue/EQ ficavam
     * colados uns aos outros com um terço do ecrã vazio por baixo. Num `ScrollView` é o `contentContainerStyle` que precisa do
     * `flexGrow: 1` -- o `flex: 1` aqui não faz nada, porque o contentor de
     * conteúdo não tem altura própria para dividir.
     */
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
  },
  /**
   * Os três espaços do corpo: por cima do título, entre o artista e a barra, e
   * entre o play e o Queue/EQ. Crescem por igual; o mínimo é o que impede um
   * ecrã pequeno (ou o texto aumentado) de os colar.
   */
  sombraDoTopo: { position: 'absolute', left: 0, right: 0 },
  folga: {
    flexGrow: 1,
    minHeight: spacing.lg,
  },
  // Os pontos do cubo trazem 7 de margem por baixo. Descontam-se, e mais um,
  // para o espaço que se VÊ entre os pontos e o título ser igual aos outros.
  folgaDeCima: {
    marginTop: -8,
  },
  // O espaço que se vê começa na pista, não nos 12 de toque invisível por cima.
  folgaAntesDaBarra: {
    marginBottom: -TOQUE_DA_BARRA,
  },
  bottomGroup: {
    width: '100%',
    alignItems: 'center',
    // Sem `marginTop`: a separação do transporte vem do espaçador de baixo
    // (`folga`). Somar-lhe uma margem era pedir duas vezes o mesmo espaço.
  },
  // 15/11: a largura vem do rótulo (48 no mínimo), numa linha só: em francês
  // "File d'attente" e "Égaliseur" partiam-se em duas, desalinhadas do ícone.
  utilityIconBtn: {
    minWidth: 48,
    paddingHorizontal: 2,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 5,
  },
  utilityIconLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COR_SOBRE_A_CAPA,
  },
  full: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
  topTint: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 320,
  },
  fullHeader: {
    height: HEADER_H,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  headerCenter: {
    // Empilhada: símbolo em cima, nome por baixo. Era um override inline no
    // JSX; ao passar para aqui tem de trazer o `column` atrás, senão a marca
    // volta a deitar-se ao lado do símbolo.
    flexDirection: 'column',
    alignItems: 'center',
    gap: 1,
  },
  brandName: {
    ...type.micro,
    fontSize: 11,
    letterSpacing: ESPACO_DA_MARCA,
    fontWeight: '600',
    /**
     * O acerto que faz a marca ficar mesmo ao centro.
     *
     * O `letterSpacing` acrescenta espaço depois de CADA letra, incluindo a
     * última. A caixa do texto fica com esse espaço à direita sem nada lá
     * dentro, e ao centrá-la as letras assentam meio espaço à esquerda do
     * centro -- o que se vê como o símbolo desviado para a direita, porque
     * esse está bem centrado.
     *
     * Um `padding` igual do lado esquerdo devolve a simetria: as letras
     * passam a ter o mesmo vazio dos dois lados, e o centro da caixa volta a
     * ser o centro do que se lê. Tem de ser o MESMO valor do espaçamento, e é
     * por isso que os dois saem da mesma constante em vez de serem dois
     * números escritos à mão que podem divergir.
     */
    paddingLeft: ESPACO_DA_MARCA,
  },
  /**
   * A área de toque dos botões de transporte -- anterior, seguinte, repetir.
   *
   * A escala visual pode mudar sem reduzir os alvos de toque de 48 pt.
   */
  // Os ±15 s de uma música (20/12), por baixo do transporte.
  saltosDaMusica: { flexDirection: 'row', alignSelf: 'center', gap: spacing.xl, marginBottom: spacing.sm },
  // O −15/+15 (9/12): o número dentro da seta redonda, a 11 pt, no centro do círculo e
  // não da caixa (ver o DESCIDA_DO_NUMERO_DO_SALTO). A cor vem do `DesenhoDoSalto`.
  numeroDoSalto: {
    position: 'absolute', fontSize: 11, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'],
    transform: [{ translateY: DESCIDA_DO_NUMERO_DO_SALTO }],
  },
  velocidadeDoEpisodio: { fontSize: 15, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  transportButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /**
   * Ligeira, e ligeira a serio.
   *
   * O que se quer e a capa parecer pousada, nao recortada: um halo curto por
   * baixo e quase nada aos lados. Dai o deslocamento so na vertical, a
   * opacidade a menos de metade, e um raio largo -- uma sombra apertada
   * desenha um contorno, e um contorno le-se como uma moldura.
   *
   * O `elevation` e para o Android; o resto e o iOS, que e onde isto se ve.
   */
  sombraDaCapa: {
    borderRadius: RAIO_DA_CAPA,
    backgroundColor: '#000',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  artworkWrap: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  bigArtwork: {
    borderRadius: 16, // o raio de antes da escala de 20/12: o leitor não muda sem o João pedir
    backgroundColor: colors.surfaceHigh,
  },
  artFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  fullBody: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: 56,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  // O lugar dos pontos que saíram (8/12): a mesma altura, para nada se mexer.
  pontosDoCubo: {
    flexDirection: 'row',
    justifyContent: 'center',
    height: 6,
    // Sete e não dez: isto é a terceira de quatro margens entre a capa e o
    // título, e somadas davam um vazio que não era decisão de ninguém.
    marginBottom: 7,
  },
  // O botão do relatório, no lugar dos pontos. Absoluto para não mexer no espaço
  // entre a capa e o título quando aparece.
  botaoDoRelatorio: {
    position: 'absolute',
    top: -9,
    height: 24,
    paddingHorizontal: 11,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  textoDoRelatorio: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '600' },
  // O coração e as reticências: o mesmo alvo dos dois lados, sem círculo.
  ladoDoTitulo: {
    width: 44,
    height: 44,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textosDoTitulo: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  artistaDoTitulo: {
    marginTop: 4,
    alignSelf: 'center',
    maxWidth: '100%',
  },
  // Os vários artistas (1/12): ao centro como o título, ou à esquerda com ele.
  variosArtistas: { textAlign: 'center', lineHeight: 22 },
  variosAEsquerda: { alignSelf: 'flex-start', textAlign: 'left' },
  actionsBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderColor: colors.border,
  },
  trackTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.6,
  },
  // Ao centro, entre dois botões e numa linha só, um título grande enchia a caixa e
  // desvanecia quase sempre.
  trackTitleAoCentro: { fontSize: 22, letterSpacing: -0.4 },
  trackArtist: {
    fontSize: 17,
    fontWeight: '500',
    color: COR_SOBRE_A_CAPA,
  },
  controls: {
    width: '100%',
    // Da pista aos tempos e dos tempos à fila de botões. O ar por cima vem do
    // espaçador, que tem mínimo -- já não é preciso uma margem aqui.
    gap: 20,
  },
  repeatOneBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    minWidth: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  repeatOneText: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.bg,
  },
  playBtn: {
    // Um pouco maior do que os 54 que eram: e o alvo principal do ecra e o
    // unico que se carrega sem olhar.
    width: LADO_DO_PLAY,
    height: LADO_DO_PLAY,
    borderRadius: LADO_DO_PLAY / 2,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // O botão play em anel ou só o ícone (10/10, personalização).
  playAnel: { backgroundColor: 'transparent', borderWidth: 2 },
  playIcone: { backgroundColor: 'transparent' },
  // O metal (23/11): quem pinta é o disco (components/DiscoDeMetal.tsx).
  playMetal: { backgroundColor: 'transparent' },
  // "Playing from" no topo (o G1).
  origemDoTopo: { alignItems: 'center', maxWidth: 240 },
  textoDoOlho: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: COR_SOBRE_A_CAPA },
  nomeDaOrigem: { fontSize: 17, lineHeight: 22, fontWeight: '600', color: colors.text, maxWidth: 240 },
  textosAEsquerda: { alignItems: 'flex-start' },
  dimmed: {
    opacity: 0.3,
  },
  sourceNote: {
    ...type.caption,
    fontSize: 11,
    textAlign: 'center',
    marginTop: spacing.lg,
    color: colors.textTertiary,
  },
  upNextCard: {
    marginTop: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: 16, // o raio de antes da escala de 20/12: o leitor não muda sem o João pedir
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
  },
  upNextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
  },
  upNextArt: {
    width: 36,
    height: 36,
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: colors.surfaceHigh,
  },
  // A linha da música na cápsula de vidro dela (o Liquid Glass, `lib/vidroDaBase.ts`):
  // as margens da cápsula, e o arredondado corta a barra de progresso nas pontas.
  miniNoVidro: { left: MUSICA_NO_VIDRO.margem, right: MUSICA_NO_VIDRO.margem, height: MUSICA_NO_VIDRO.altura, borderRadius: MUSICA_NO_VIDRO.altura / 2, borderCurve: 'continuous' },
  miniInnerNoVidro: { paddingLeft: MUSICA_NO_VIDRO.dentro, paddingRight: 8 },
  miniTrackNoVidro: { left: MUSICA_NO_VIDRO.progressoEsquerda, right: MUSICA_NO_VIDRO.progressoDireita, bottom: MUSICA_NO_VIDRO.progressoFundo },
  // A capa do mini no vidro (28/11): mais pequena e de cantos redondos, como a cápsula.
  miniArtNoVidro: { width: MUSICA_NO_VIDRO.capa, height: MUSICA_NO_VIDRO.capa, borderRadius: MUSICA_NO_VIDRO.raioDaCapa },
  // A capa do mini dentro da moldura (28/11): recorta-se a si própria, porque na
  // aterragem a moldura ainda não corta (o leitor está aberto). A mesma curva da
  // moldura, para não mudar nada quando ela passa a cortar.
  capaDoMiniNaMoldura: { overflow: 'hidden', backgroundColor: '#000' },
  // Sem fundo nem moldura (3/10): o vidro é da base (components/Doca.tsx), e a
  // linha está por cima dele. Era um cartão opaco pousado na barra.
  mini: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: MINI_PLAYER_HEIGHT,
    overflow: 'hidden',
  },
  miniInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 10,
  },
  miniVideoSlot: {
    width: 48,
    height: 48,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  miniArt: {
    width: 48,
    height: 48,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  miniBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniTrack: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 0,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  miniTrackFill: {
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.text,
  },
  accaoDoErro: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  toast: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.surfaceHigh,
    borderColor: colors.borderStrong,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  toastText: {
    ...type.caption,
    color: colors.text,
    flex: 1,
  },
});
