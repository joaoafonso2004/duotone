import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused, useScrollToTop } from '@react-navigation/native';
import { Image } from 'expo-image';
import { LinearGradient } from '../components/LinearGradient';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator, Animated, AppState, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View,
  type AccessibilityActionEvent, type GestureResponderEvent, type LayoutChangeEvent,
} from 'react-native';
import { PanGestureHandler, State, type PanGestureHandlerStateChangeEvent } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveToLibrary } from '../api/library';
import { fetchLyrics } from '../api/lyrics';
import { AddToPlaylistSheet } from '../components/AddToPlaylistSheet';
import { CoracaoAnimado } from '../components/CoracaoAnimado';
import { FundoDaPilulaDeMetal, raioDaBarra, useTintaDoMetal } from '../components/DiscoDeMetal';
import { LARGURA_DO_BISEL } from '../lib/metal';
import { EmptyState } from '../components/EmptyState';
import { FriendAvatar } from '../components/FriendAvatar';
import { useCoresDoTecido } from '../components/PanoDaPagina';
import { PanoDoCartao, TEM_PANO_NO_CARTAO, useVideoDoCartao } from '../components/PanoDoCartao';
import { aquecerPreEscuta } from '../components/PreEscutaDoRefrao';
import { useSemSalto } from '../components/Revelar';
import { BotaoDeSeda, useTintaDaSeda } from '../components/Seda';
import { ShareFriendSheet } from '../components/ShareFriendSheet';
import { useCoracaoAoCarregar } from '../hooks/useCoracaoAoCarregar';
import { useCorteDasBarras } from '../hooks/useCorteDasBarras';
import { useLinhaQueSoa } from '../hooks/useLinhaQueSoa';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { musicaDoAmigo } from '../lib/amigosNaLateral';
import { artistaPrincipal, chaveDeArtista, displayArtist, tituloDaFaixa } from '../lib/artistName';
import { avisarErro, avisarFeito, avisarInfo } from '../lib/avisoDeRemocao';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { capaQuadradaGrande } from '../lib/capaGrande';
import { contextoDaPrateleira } from '../lib/contextoDaDescoberta';
import { deveGuardar, duploToque, JANELA_DO_DUPLO_TOQUE_MS } from '../lib/duploToque';
import {
  ABAS_DO_FEED, acabouPorSi, cartaoDepoisDoGesto, cartasDoNovo, cartasDosAmigos, cartasParaTi, fonteDaSessao, lugarNaAba, musicaDoLancamento, nadaDeNovo, naoVistasPrimeiro,
  partesDoTitulo, PUXAR_PARA_REFRESCAR, puxouParaRefrescar, tituloDoCartao,
  type AbaDoFeed, type CartaDoFeed, type MusicaDeAmigo,
} from '../lib/feedDescobrir';
import { SEMENTE_DA_SESSAO } from '../lib/sessao';
import { alternarGuardada } from '../lib/guardarFaixa';
import { detente, hapticDoCoracao, hapticImpact, hapticSelection } from '../lib/haptics';
import { lyricsIdentity } from '../lib/lyricsMatch';
import type { LyricLine } from '../lib/lyricsParser';
import { linhasDoVerso, luzDoVerso } from '../lib/versoDoDescobrir';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { PRE_ESCUTA_S } from '../lib/refrao';
import { useDestinos } from '../navigation/destinos';
import { generoDaFaixa } from '../state/catalogoDeFaixas';
import { capaGrande, ouvirCapasGrandes, preCarregarCapasGrandes } from '../state/capasGrandes';
import { useAparencia } from '../state/aparencia';
import { useAlturaDosSeparadores } from '../state/doca';
import { pedirFluidez, segurarFluidez } from '../state/fluidez';
import { jaGuardada, lancamentoJaGuardado, useGuardadasLidas } from '../state/jaGuardada';
import { chaveDoArtistaPrincipal, faixasDoLancamento } from '../state/lancamentosNoRadio';
import { useNovosLancamentos } from '../state/novosLancamentos';
import { lerOuvidasDosAmigos, useOuvidasDosAmigos } from '../state/ouvidasDosAmigos';
import { usePlayer } from '../state/player';
import { marcarVista, useVistasDoDescobrir, vistasDoDescobrir } from '../state/vistasDoDescobrir';
import { refrescarDescobertas, useRecomendacoes } from '../state/recomendacoes';
import { ouvirRefrao, pararRefrao, prepararRefrao, temRefrao, useRefrao } from '../state/refrao';
import { savedKey, useSaved } from '../state/saved';
import { useSocial } from '../state/social';
import { useTheme } from '../state/theme';
import { colors, ESCALA_MAXIMA, MINI_PLAYER_HEIGHT, spacing } from '../theme';
import type { Track } from '../types';
import { SimboloCentrado } from '../components/SimboloCentrado';

const NOMES = { titulo: (t: Track) => tituloDaFaixa(t), artista: (t: Track) => displayArtist(t) };

// As medidas da maquete (`docs/iphone-depois-maquete.html`, 22/12): a capa enche o cartão, e
// por baixo ficam o Play song à largura toda e os quatro botões de seda.
/** O cartão a 16 pt das bordas, com os cantos contínuos de 28. */
const MARGEM_DO_CARTAO = 16;
const RAIO_DO_CARTAO = 28;
/** Por dentro do cartão, uma margem só: o nome, a letra e os botões começam nela. */
const PAD = 22;
/** O cartão de trás: 16 pt mais abaixo, a 93 % e a meia luz (o "brightness(.5)" da maquete). */
const ESPREITA = 16;
const ESCALA_DE_TRAS = 0.93;
const ESCURO_DE_TRAS = 0.5;
/** Onde a capa já se dissolveu de todo, contado do topo do nome: por baixo é só a superfície. */
const SOLIDO_AOS = 74;
/** O que fica por baixo da capa: o motivo (23), o Play song (20 + 54), os botões (10 + 48) e a margem. */
const ABAIXO_DA_FOTO = 164;
/** Num cartão mais baixo do que isto a letra não entra: tapava a capa toda. */
const ALTO_COM_LETRA = 500;
/** A superfície do cartão (o "#22262a" da maquete), para onde a capa se dissolve. */
const SUPERFICIE = '#22262A';
/** O texto do Play, com o branco do Customise: quase preto. */
const NO_BRANCO = colors.bg;
/** Quanto a pilha deixa puxar para lá do primeiro e do último (em cartões). */
const ELASTICO = 0.16;
/** Os pedidos da carta seguinte vão um instante depois dos da frente (`aquecerPreEscuta`). */
const AQUECER_DEPOIS_MS = 600;
/** Com menos do que isto por ver, o refresh do For you vai buscar descobertas novas. */
const POUCAS_POR_VER = 10;
/** Quanto a pilha desce a refrescar (o lugar da roda). */
const DESCIDA_DO_REFRESCO = 56;

/** A app à frente: a pré-escuta é de quem está a olhar (sem segundo plano). */
function useAppAtiva(): boolean {
  const [ativa, setAtiva] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const s = AppState.addEventListener('change', (e) => setAtiva(e === 'active'));
    return () => s.remove();
  }, []);
  return ativa;
}

/**
 * Quanto tempo o Discover tem de ficar à frente antes de tocar (8/12, o João: "Se
 * eu estiver a fazer scroll entre abas, e tiver uma música a tocar, e passar no
 * discover, a música atual é interrompida"). Passar por ele a deslizar entre
 * separadores não mexe na música; parar nele, sim.
 */
export const ASSENTAR_MS = 900;

/** Verdadeiro só depois de `ligado` ficar verdadeiro `ms` seguidos; falso logo que deixa de estar. */
function useAssente(ligado: boolean, ms: number): boolean {
  const [assente, setAssente] = useState(false);
  useEffect(() => {
    if (!ligado) { setAssente(false); return; }
    const t = setTimeout(() => setAssente(true), ms);
    return () => clearTimeout(t);
  }, [ligado, ms]);
  return ligado && assente;
}

/**
 * As letras das cartas: só as sincronizadas do lrclib. Sem o `videoId`, o
 * `fetchLyrics` não vai ao YouTube Music: nenhum pedido ao YouTube por carta.
 * Uma por carta à frente, guardadas na sessão; uma falha não fica.
 */
const letrasDasCartas = new Map<string, LyricLine[] | null>();
const LETRAS_ATE = 60;

async function letraDaCarta(t: Track): Promise<LyricLine[] | null> {
  const k = savedKey(t);
  if (letrasDasCartas.has(k)) return letrasDasCartas.get(k) ?? null;
  const id = lyricsIdentity(t);
  try {
    const d = await fetchLyrics(id.title, id.artist, t.durationSeconds ?? undefined);
    const linhas = d?.timingAvailable && !d.instrumental && d.parsedLines.length ? d.parsedLines : null;
    letrasDasCartas.set(k, linhas);
    for (const chave of letrasDasCartas.keys()) {
      if (letrasDasCartas.size <= LETRAS_ATE) break;
      letrasDasCartas.delete(chave);
    }
    return linhas;
  } catch {
    return null;
  }
}

/** A capa pequena de uma carta (a das listas, já em cache): o fundo desfocado e o que se vê até a grande chegar. */
function capaPequena(c: CartaDoFeed | null, f: Track | null): string | null {
  if (c?.capa) return capaParaLista(c.capa);
  return f?.source === 'youtube' ? `https://i.ytimg.com/vi/${f.sourceId}/mqdefault.jpg` : null;
}

type Medidas = { largura: number; altura: number; foto: number; topo: number; caminho: number };

/**
 * O Discover (8/12): o separador que ficou no lugar dos Artists (os artistas
 * passaram para a Library). Uma música de cada vez, a tocar a partir do refrão.
 * Cada carta diz porque está ali, e montam-se em `lib/feedDescobrir.ts`, sem pedidos.
 *
 * **O cartão** (8/12; refeito a 22/12, `docs/iphone-depois-maquete.html`): a capa enche-o e
 * dissolve-se onde começa o nome, e o seguinte espreita por trás. Deslizar para cima atira o da
 * frente para fora e traz o de trás; para baixo, o anterior volta por cima. O
 * Play song enche-se durante os 15 s, e no fim passa sozinho. Um toque na
 * capa cala ou volta a tocar; dois guardam nas Liked Songs (só guardam).
 *
 * Quem toca é a pré-escuta do refrão (`state/refrao.ts`, a de 25/10): a música que
 * estava a tocar fica mais baixa por baixo, e "Play song" passa a carta para o
 * leitor (a pré-escuta pára sozinha quando a música muda). Só soa com o separador
 * parado à frente e a app aberta. A carta seguinte vem preparada
 * (`prepararRefrao`), para o som entrar logo ao deslizar.
 */
export function DescobrirScreen() {
  const insets = useSafeAreaInsets();
  const { width: larguraDoEcra } = useWindowDimensions();
  const separadores = useAlturaDosSeparadores();
  const comMini = usePlayer((s) => !!s.current);
  const tocarMusica = usePlayer((s) => s.tocarMusica);
  const addToQueue = usePlayer((s) => s.addToQueue);
  const { irPara } = useDestinos();
  const reduzido = useReducedMotion();
  // Com o leitor aberto por cima, o feed não se vê: cala-se como ao sair do separador.
  const leitorAberto = usePlayer((s) => s.expanded);
  const focado = useIsFocused() && !leitorAberto;
  const ativa = useAppAtiva();
  // O som (e os pedidos que o preparam) só com o separador parado à frente: a
  // deslizar entre separadores, o Discover passa sem tocar. Calar é logo.
  const assente = useAssente(focado && ativa, ASSENTAR_MS);

  const [aba, setAba] = useState<AbaDoFeed>('paraTi');
  const [altura, setAltura] = useState(0);
  const [indice, setIndice] = useState(0);
  /** Tocou na capa para calar: não volta a soar até mudar de carta. */
  const [calada, setCalada] = useState(false);
  const [paraPlaylist, setParaPlaylist] = useState<Track | null>(null);
  const [aPartilhar, setAPartilhar] = useState<Track | null>(null);
  /** O cartão é tecido (24/12), a não ser que o binário ou o iPhone não o desenhe. */
  const [emPano, setEmPano] = useState(TEM_PANO_NO_CARTAO);

  const descobrir = useRecomendacoes((s) => s.descobrir);
  const raros = useRecomendacoes((s) => s.nuncaLancado);
  const dosAmigos = useRecomendacoes((s) => s.amigos);
  const dosTeus = useRecomendacoes((s) => s.dosTeus);
  const lancamentos = useNovosLancamentos((s) => s.itens);
  const amigos = useSocial((s) => s.friends);
  const ouvidas = useOuvidasDosAmigos((s) => s.ouvidas);
  const ouvidasLidas = useOuvidasDosAmigos((s) => s.lidasEm > 0);
  const aLerOuvidas = useOuvidasDosAmigos((s) => s.aLer);
  const aceites = useMemo(() => amigos.filter((a) => a.status === 'accepted'), [amigos]);
  // As cartas de uma aba ficam como estavam enquanto se está nela: uma lista que
  // mudasse por baixo (a presença dos amigos, as descobertas a chegar) trocava a
  // carta que está à frente. Tocar na aba onde já se está volta a montá-la.
  const fixas = useRef(new Map<AbaDoFeed, CartaDoFeed[]>()).current;
  /** As cartas que já estiveram à frente nesta sessão: ao montar uma aba, as outras vêm primeiro (8/12). */
  // As vistas lembram-se entre aberturas da app (10/12, `state/vistasDoDescobrir.ts`):
  // sem isso, reabrir dava o mesmo feed. As cartas só ficam fixas com elas já lidas.
  const vistas = vistasDoDescobrir();
  const vistasLidas = useVistasDoDescobrir((s) => s.lidas);
  const guardadasLidas = useGuardadasLidas();
  const [revisao, setRevisao] = useState(0);
  const todas = useMemo(() => {
    void revisao;
    const ja = fixas.get(aba);
    if (ja?.length) return ja;
    let novas: CartaDoFeed[];
    if (aba === 'paraTi') {
      const guardadas = useSaved.getState().keys;
      novas = cartasParaTi({
        descobrir: fonteDaSessao(descobrir, vistas, SEMENTE_DA_SESSAO),
        amigos: fonteDaSessao(dosAmigos, vistas, SEMENTE_DA_SESSAO + 1),
        raros: fonteDaSessao(raros, vistas, SEMENTE_DA_SESSAO + 2),
        dosTeus: fonteDaSessao(dosTeus, vistas, SEMENTE_DA_SESSAO + 3),
      }, NOMES, {
        generoDe: generoDaFaixa,
        artistaDe: (t) => chaveDeArtista(artistaPrincipal(displayArtist(t))),
        guardada: (t) => guardadas.has(savedKey(t)),
      });
    }
    else if (aba === 'novo') novas = cartasDoNovo(lancamentos, lancamentoJaGuardado);
    else {
      const aOuvir: MusicaDeAmigo[] = [];
      for (const a of aceites) {
        const m = musicaDoAmigo(a);
        if (m) aOuvir.push({ friendId: a.friendId, nome: a.name || a.username, avatarUrl: a.avatarUrl, musica: m });
      }
      const guardadas = useSaved.getState().keys;
      novas = cartasDosAmigos(aOuvir, NOMES, ouvidas, {
        amigosDeAgora: new Set(aceites.map((a) => a.friendId)),
        guardada: (t) => guardadas.has(savedKey(t)),
      });
      // Só fica fixa com as recentes já lidas: senão a primeira carta (quem está a
      // ouvir agora) prendia a aba sem as outras.
      if (!ouvidasLidas) return naoVistasPrimeiro(novas, vistas);
    }
    novas = naoVistasPrimeiro(novas, vistas);
    // Fixas só a partir de quando se olha para elas: montado por trás (o separador ao
    // lado), o feed ainda apanha as descobertas que a abertura foi buscar.
    // As do New esperam também pelas guardadas, para saber o que já é teu.
    if (novas.length && vistasLidas && focado && (aba !== 'novo' || guardadasLidas)) fixas.set(aba, novas);
    return novas;
  }, [aba, descobrir, raros, dosAmigos, dosTeus, lancamentos, aceites, ouvidas, ouvidasLidas, revisao, fixas, vistas, vistasLidas, guardadasLidas, focado]);
  // As do New que já são tuas (13/12): só se sabe depois de ler o disco, e a carta sai
  // antes de chegar à frente (`saltarCarta`). As que ficam para trás não mexem.
  const [saltadas, setSaltadas] = useState<ReadonlySet<string>>(() => new Set());
  const cartas = useMemo(() => (saltadas.size ? todas.filter((c) => !saltadas.has(c.chave)) : todas), [todas, saltadas]);
  const n = cartas.length;

  // As recentes dos amigos: só com a aba Friends à frente (e parada), guardadas 15 min.
  useEffect(() => {
    if (aba !== 'amigos' || !assente) return;
    void lerOuvidasDosAmigos(aceites.map((a) => ({ friendId: a.friendId, nome: a.name || a.username, avatarUrl: a.avatarUrl })));
  }, [aba, assente, aceites]);

  // As músicas de um lançamento: da carta à frente e das duas seguintes, uma ida ao
  // YouTube Music por disco (guardada na sessão, `faixasDoLancamento`).
  const [resolvidas, setResolvidas] = useState<Map<string, Track | null>>(new Map());
  const aLer = useRef(new Set<string>()).current;
  const carta = cartas[indice] ?? null;
  const cartaSeguinte = cartas[indice + 1] ?? null;
  const faixaDe = useCallback((c: CartaDoFeed | null): Track | null => (c ? c.faixa ?? resolvidas.get(c.chave) ?? null : null), [resolvidas]);
  const faixa = faixaDe(carta);
  const faixaSeguinte = faixaDe(cartaSeguinte);
  const saltarCarta = useRef<(chave: string) => void>(() => {});
  const lerLancamento = useCallback((c: CartaDoFeed | null) => {
    const l = c?.lancamento;
    if (!l || resolvidas.has(c.chave) || aLer.has(c.chave)) return;
    const chave = c.chave;
    aLer.add(chave);
    void faixasDoLancamento(l).then((fs) => {
      const { faixa: escolhida, tua } = musicaDoLancamento(fs, l.chave, chaveDoArtistaPrincipal, jaGuardada);
      setResolvidas((m) => new Map(m).set(chave, escolhida));
      if (tua) saltarCarta.current(chave);
    }).catch(() => {}).finally(() => aLer.delete(chave));
  }, [resolvidas, aLer]);
  // Leem-se logo que a da frente assenta (8/12, o João: "os nomes das músicas estão a
  // mudar quando faço scroll", e "demoram demasiado a carregar"): um disco só se lia
  // com a carta à frente, e ela entrava com o nome do disco, trocava para o da música
  // e só então pedia o refrão. Agora chega à frente já lida.
  const depoisDaSeguinte = cartas[indice + 2] ?? null;
  useEffect(() => {
    if (!assente) return;
    for (const c of [carta, cartaSeguinte, depoisDaSeguinte]) if (c?.lancamento && !resolvidas.has(c.chave)) lerLancamento(c);
  }, [carta, cartaSeguinte, depoisDaSeguinte, assente, resolvidas, lerLancamento]);
  // A que está à frente com o separador à vista conta como vista.
  useEffect(() => { if (carta && focado) marcarVista(carta.chave); }, [carta, focado]);

  // As capas grandes (8/12, o João: "não está em HD"): a da frente e a seguinte, as
  // mesmas do leitor (1280 px, `state/capasGrandes`). Até chegarem, a pequena.
  useEffect(() => {
    if (!focado) return;
    const doVideo = (c: CartaDoFeed | null, f: Track | null) => (f?.source === 'youtube' && !capaQuadradaGrande(c?.capa) ? [f] : []);
    preCarregarCapasGrandes([...doVideo(carta, faixa), ...doVideo(cartaSeguinte, faixaSeguinte)]);
  }, [focado, carta, faixa, cartaSeguinte, faixaSeguinte]);

  // A pré-escuta da carta à frente: só com o separador parado à frente e a app aberta,
  // e com o leitor parado (10/12, de um utilizador: "when a song is played and I scroll
  // both songs play at the same time"). Com uma música a tocar (o Play song, ou a de
  // antes), o feed passa calado e a música fica sozinha; tocar na capa ouve o refrão,
  // como o auscultador das listas. Parar a música volta a deixar o feed soar.
  const doFeed = useRef<string | null>(null);
  const musicaATocar = usePlayer((s) => s.isPlaying);
  useEffect(() => {
    if (!assente || calada || musicaATocar || !faixa || !temRefrao(faixa)) return;
    if (useRefrao.getState().faixa?.sourceId === faixa.sourceId) return;
    doFeed.current = faixa.sourceId;
    ouvirRefrao(faixa);
  }, [assente, calada, musicaATocar, faixa]);
  // E logo ao largar o dedo (10/12, o mesmo vídeo: "e a começar o som quando dou
  // swipe"): a carta para onde se vai começa a soar enquanto chega, e não só depois de
  // a passagem acabar e o ecrã se redesenhar. A seguinte já vem preparada, por isso o
  // som entra com ela. O efeito de cima não a toca outra vez: já é a mesma faixa.
  const somAoLargar = useRef<(alvo: number) => void>(() => {});
  somAoLargar.current = (alvo) => {
    const f = faixaDe(cartas[alvo] ?? null);
    if (!assente || usePlayer.getState().isPlaying || !f || !temRefrao(f)) return;
    if (useRefrao.getState().faixa?.sourceId === f.sourceId) return;
    doFeed.current = f.sourceId;
    ouvirRefrao(f);
  };
  // Sair do separador (ou esconder a app) cala a do feed; a de outro sítio fica.
  useEffect(() => {
    if (focado && ativa) return;
    const f = useRefrao.getState().faixa;
    if (f && f.sourceId === doFeed.current) pararRefrao();
  }, [focado, ativa]);
  useEffect(() => () => {
    const f = useRefrao.getState().faixa;
    if (f && f.sourceId === doFeed.current) pararRefrao();
    prepararRefrao(null);
  }, []);

  // A seguinte preparada (8/12, "as músicas demoram um pouco demasiado a carregar"):
  // o ponto do refrão e o leitor já parado nele, calado. Só depois de a da frente
  // soar (sem lhe roubar a rede ao arrancar), ou quando a da frente não tem refrão.
  // Entre uma carta e a seguinte a preparada fica: é ela que vai tocar (no fim dos
  // 15 s a da frente pára antes de a seguinte chegar). Só se larga ao sair.
  const somAFrente = useRefrao((s) => !!faixa && s.faixa?.sourceId === faixa.sourceId && s.ate != null);
  const podePreparar = assente && (somAFrente || calada || !faixa || !temRefrao(faixa));
  useEffect(() => {
    if (!focado || !ativa) { prepararRefrao(null); return; }
    if (!podePreparar) return;
    if (cartaSeguinte?.lancamento && !faixaSeguinte) { lerLancamento(cartaSeguinte); return; }
    prepararRefrao(faixaSeguinte);
  }, [focado, ativa, podePreparar, cartaSeguinte, faixaSeguinte, lerLancamento]);
  // Antes de o leitor da seguinte abrir, já os pedidos dela (o refrão e o endereço),
  // um instante depois dos da frente: passar antes de a da frente soar já não
  // começa do zero (8/12).
  useEffect(() => {
    if (!assente || !ativa || !faixaSeguinte) return;
    const t = setTimeout(() => aquecerPreEscuta(faixaSeguinte), AQUECER_DEPOIS_MS);
    return () => clearTimeout(t);
  }, [assente, ativa, faixaSeguinte]);

  // As medidas do cartão: por baixo das abas, e acima do mini leitor com o de trás a espreitar.
  const embaixo = separadores + insets.bottom + (comMini ? MINI_PLAYER_HEIGHT : 0) + spacing.lg;
  const emCima = insets.top + 52;
  const medidas = useMemo<Medidas>(() => {
    const topo = emCima - 2;
    const largura = larguraDoEcra - 2 * MARGEM_DO_CARTAO;
    const alto = Math.max(300, altura - topo - embaixo - ESPREITA);
    // A capa enche o cartão até ao artista, onde já está toda dissolvida (22/12).
    const foto = Math.round(Math.max(largura * 0.6, alto - ABAIXO_DA_FOTO));
    // O que o cartão da frente anda para sair pelo topo, já rodado: o caminho do dedo.
    return { largura, altura: alto, foto, topo, caminho: topo + alto + 40 };
  }, [emCima, larguraDoEcra, altura, embaixo]);

  // A pilha. `base` é o cartão à frente e `arrasto` o dedo; cada cartão desenha-se
  // só pela distância a que está da frente (`pos - k`), e por isso trocar o da
  // frente no fim de um gesto não mexe em nada no ecrã: as duas mudam no mesmo
  // instante, no driver nativo, e o React só monta e desmonta as pontas.
  const base = useRef(new Animated.Value(0)).current;
  const arrasto = useRef(new Animated.Value(0)).current;
  const pos = useMemo(() => {
    const solta = Animated.add(base, arrasto.interpolate({ inputRange: [0, medidas.caminho], outputRange: [0, -1] }));
    const fim = Math.max(0, n - 1);
    return fim > 0
      ? solta.interpolate({ inputRange: [-1, 0, fim, fim + 1], outputRange: [-ELASTICO, 0, fim, fim + ELASTICO], extrapolate: 'clamp' })
      : solta.interpolate({ inputRange: [-1, 0, 1], outputRange: [-ELASTICO, 0, ELASTICO], extrapolate: 'clamp' });
  }, [base, arrasto, medidas.caminho, n]);
  // A luz à volta da carta da frente segue o dedo (10/12, o João, com um vídeo: "a app
  // demora a transicionar a cor de fundo ... quando dou swipe down"). Era uma imagem só,
  // que trocava no fim da passagem e ainda tinha de se desfocar e desvanecer (450 ms).
  // Agora há uma camada já desfocada por carta à volta da frente, e cada uma acende
  // com a posição da pilha, no driver nativo: a cor muda com o dedo e chega com a carta.
  const camadasDoFundo = useMemo(() => {
    const ks: number[] = [];
    for (let k = Math.max(0, indice - 1); k <= Math.min(n - 1, indice + 1); k++) ks.push(k);
    return ks.flatMap((k, i) => {
      const c = cartas[k] ?? null;
      const uri = capaPequena(c, faixaDe(c));
      if (!c || !uri) return [];
      // A de baixo fica acesa; cada uma por cima acende entre a anterior e ela, e
      // tapa-a (duas a desvanecer ao mesmo tempo davam um escuro a meio).
      const opacity = i === 0 ? 1 : pos.interpolate({ inputRange: [k - 1, k], outputRange: [0, 1], extrapolate: 'clamp' });
      return [{ chave: c.chave, uri, opacity }];
    });
  }, [indice, n, cartas, faixaDe, pos]);
  const aoArrastar = useMemo(() => Animated.event([{ nativeEvent: { translationY: arrasto } }], { useNativeDriver: true }), [arrasto]);
  // Puxar o primeiro para baixo refresca (8/12): a pilha desce com o dedo, com
  // resistência, e destapa a roda; a refrescar, fica em baixo (`segura`) até as
  // cartas novas chegarem.
  const segura = useRef(new Animated.Value(0)).current;
  const refresco = useMemo(() => {
    const noTopo = base.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' });
    const puxado = Animated.multiply(
      arrasto.interpolate({ inputRange: [0, PUXAR_PARA_REFRESCAR, PUXAR_PARA_REFRESCAR * 3], outputRange: [0, 1, 1.4], extrapolate: 'clamp' }),
      noTopo,
    );
    const descida = Animated.add(puxado, segura).interpolate({ inputRange: [0, 1.4], outputRange: [0, 1.4], extrapolate: 'clamp' });
    return {
      pilha: { transform: [{ translateY: descida.interpolate({ inputRange: [0, 1.4], outputRange: [0, 1.4 * DESCIDA_DO_REFRESCO] }) }] },
      roda: { opacity: descida.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0.35, 1], extrapolate: 'clamp' }) },
      volta: { transform: [{ rotate: descida.interpolate({ inputRange: [0, 1.4], outputRange: ['0deg', '320deg'] }) }] },
    };
  }, [base, arrasto, segura]);
  const indiceRef = useRef(indice);
  indiceRef.current = indice;
  const aMudar = useRef(false);
  /** Cada passagem tem o seu número: o fim de uma que se interrompeu já não mexe na pilha. */
  const geracao = useRef(0);
  const [aMexer, setAMexer] = useState(false);
  const largarFluidez = useRef<(() => void) | null>(null);

  /** Leva a pilha ao cartão `alvo`, a partir de onde o dedo largou (`dy`). */
  const mudarPara = useCallback((alvo: number, dy = 0) => {
    const de = indiceRef.current;
    if (aMudar.current || alvo < 0 || alvo >= n) return;
    aMudar.current = true;
    const g = ++geracao.current;
    setAMexer(true);
    const para = (de - alvo) * medidas.caminho;
    arrasto.setValue(dy);
    const falta = Math.abs(para - dy) / medidas.caminho;
    const ms = reduzido && alvo !== de ? 1 : Math.round(Math.max(160, Math.min(460, falta * 470)));
    pedirFluidez(ms + 150);
    Animated.timing(arrasto, { toValue: para, duration: ms, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start(() => {
      if (g !== geracao.current) return;
      if (alvo !== de) {
        base.setValue(alvo);
        arrasto.setValue(0);
        setIndice(alvo);
        setCalada(false);
      }
      aMudar.current = false;
      setAMexer(false);
    });
    // Depois de a passagem seguir para o driver nativo: o som não a atrasa.
    if (alvo !== de) somAoLargar.current(alvo);
  }, [arrasto, base, medidas.caminho, n, reduzido]);

  // Uma carta do New que afinal já é toda tua (13/12): por ver, sai da pilha; já à frente,
  // passa-se à seguinte (na última, à anterior) como num gesto. A meio de uma passagem
  // espera-se que ela acabe.
  saltarCarta.current = (chave) => {
    if (aMudar.current) { setTimeout(() => saltarCarta.current(chave), 500); return; }
    const p = cartas.findIndex((c) => c.chave === chave);
    if (p > indiceRef.current || (p === 0 && n === 1)) setSaltadas((s) => new Set(s).add(chave));
    else if (p === indiceRef.current) mudarPara(p + 1 < n ? p + 1 : p - 1);
  };

  const aoMudarDeEstado = (e: PanGestureHandlerStateChangeEvent) => {
    const { state, translationY, velocityY } = e.nativeEvent;
    if (state === State.ACTIVE) {
      largarFluidez.current?.();
      largarFluidez.current = segurarFluidez(600);
      return;
    }
    if (state !== State.END && state !== State.CANCELLED) return;
    largarFluidez.current?.();
    largarFluidez.current = null;
    const de = indiceRef.current;
    if (state === State.END && puxouParaRefrescar(de, translationY, velocityY)) {
      mudarPara(de, translationY);
      void refrescar();
      return;
    }
    const alvo = state === State.END ? cartaoDepoisDoGesto(de, n, translationY, velocityY, medidas.caminho) : de;
    if (alvo !== de) hapticSelection();
    mudarPara(alvo, translationY);
  };

  // Pôr uma carta à frente sem animação: trocar de aba, ou voltar à primeira num refresh.
  const porAFrente = useCallback((i: number) => {
    geracao.current++;
    arrasto.stopAnimation();
    aMudar.current = false;
    setAMexer(false);
    base.setValue(i);
    arrasto.setValue(0);
    setIndice(i);
    setCalada(false);
  }, [arrasto, base]);
  /** A carta onde se ficou em cada aba (25/12). */
  const ondeEstava = useRef(new Map<AbaDoFeed, string>()).current;
  // O refresh (8/12, o João: "arrastar na primeira música ou clicar no botão do
  // Discover de novo enquanto já no Discover deve fazer refresh e aparecer novas
  // músicas"). As cartas que já estiveram à frente passam para o fim. O For you vai
  // buscar descobertas novas quando já restam poucas por ver (cada uma é uma
  // pesquisa); o Friends volta a ler o que os amigos tocaram; o New só baralha as
  // vistas para o fim. A roda fica à vista pelo menos um instante.
  const [aRefrescar, setARefrescar] = useState(false);
  const aRefrescarRef = useRef(false);
  const abaRef = useRef(aba);
  abaRef.current = aba;
  /** As vistas à hora do refresh: a carta nova que chega à frente marca-se logo como vista. */
  const vistasNoRefresh = useRef<ReadonlySet<string> | null>(null);
  const refrescar = async () => {
    if (aRefrescarRef.current) return;
    aRefrescarRef.current = true;
    setARefrescar(true);
    hapticImpact();
    Animated.timing(segura, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    const qual = aba;
    if (carta) marcarVista(carta.chave);
    const porVer = (fixas.get(qual) ?? cartas).filter((c) => !vistas.has(c.chave)).length;
    const rede = qual === 'paraTi' && porVer < POUCAS_POR_VER
      ? refrescarDescobertas(vistas)
      : qual === 'amigos'
        ? lerOuvidasDosAmigos(aceites.map((a) => ({ friendId: a.friendId, nome: a.name || a.username, avatarUrl: a.avatarUrl })), true)
        : Promise.resolve();
    await Promise.all([rede.catch(() => {}), new Promise((r) => setTimeout(r, 450))]);
    aRefrescarRef.current = false;
    setARefrescar(false);
    Animated.timing(segura, { toValue: 0, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    if (abaRef.current !== qual) return;
    const f = useRefrao.getState().faixa;
    if (f && f.sourceId === doFeed.current) pararRefrao();
    fixas.delete(qual);
    vistasNoRefresh.current = new Set(vistas);
    porAFrente(0);
    setRevisao((r) => r + 1);
  };
  useEffect(() => {
    const antes = vistasNoRefresh.current;
    if (!antes) return;
    vistasNoRefresh.current = null;
    if (nadaDeNovo(cartas, antes)) avisarInfo('No new songs right now');
  }, [cartas]);
  const topoDaPilha = useRef({ scrollToTop: () => {} });
  topoDaPilha.current.scrollToTop = () => { void refrescar(); };
  useScrollToTop(topoDaPilha);

  // No fim dos 15 s, a seguinte (só quando acabou por si: ver `acabouPorSi`).
  const seguinte = useRef(() => {});
  seguinte.current = () => mudarPara(indice + 1);
  useEffect(() => {
    let antes = useRefrao.getState();
    return useRefrao.subscribe((s) => {
      const era = antes;
      antes = s;
      if (!era.faixa || s.faixa || era.faixa.sourceId !== doFeed.current) return;
      if (acabouPorSi(era.ate, Date.now())) seguinte.current();
    });
  }, []);

  const escolherAba = (a: AbaDoFeed) => {
    if (a === aba) { void refrescar(); return; }
    hapticSelection();
    const f = useRefrao.getState().faixa;
    if (f && f.sourceId === doFeed.current) pararRefrao();
    if (carta) ondeEstava.set(aba, carta.chave);
    setAba(a);
    porAFrente(lugarNaAba(fixas.get(a)?.filter((c) => !saltadas.has(c.chave)), ondeEstava.get(a)));
    setRevisao((r) => r + 1);
  };

  /** Dois toques na capa: só guarda, nunca tira (como no leitor, `DuploToqueParaGostar`). */
  const gostar = (f: Track) => {
    if (!deveGuardar(useSaved.getState().keys.has(savedKey(f)))) { hapticImpact(); return; }
    hapticSelection();
    useSaved.getState().markSaved(f, true);
    void saveToLibrary(f).catch((e) => {
      useSaved.getState().markSaved(f, false);
      avisarErro(mensagemDeErro(e, "Couldn't update your library."));
    });
  };

  const vazio = aba === 'paraTi'
    ? { icon: 'compass-outline' as const, title: 'Nothing new yet', subtitle: 'Play a few songs and new music for you shows up here.' }
    : aba === 'novo'
      ? { icon: 'disc-outline' as const, title: 'No new releases yet', subtitle: 'New songs from the artists you play show up here.' }
      : aceites.length === 0
        ? { icon: 'people-outline' as const, title: 'No friends yet', subtitle: 'Add friends to see what they play.', acoes: [{ rotulo: 'Find friends', aoTocar: () => irPara({ tipo: 'social' }) }] }
        : { icon: 'people-outline' as const, title: 'Nothing from your friends yet', subtitle: 'Songs your friends play show up here.' };
  // A ler as recentes dos amigos pela primeira vez: nada, em vez de um vazio que não é verdade.
  const aCarregar = aba === 'amigos' && n === 0 && !ouvidasLidas && (aLerOuvidas || aceites.length > 0);

  // Montados: o anterior (por cima, fora do ecrã, para voltar), o da frente, o de
  // trás e o seguinte a esse (transparente, a aparecer quando o de trás avança).
  const janela: number[] = [];
  for (let k = Math.max(0, indice - 1); k <= Math.min(n - 1, indice + 2); k++) janela.push(k);

  return (
    <View style={styles.raiz} onLayout={(e: LayoutChangeEvent) => setAltura(Math.round(e.nativeEvent.layout.height))}>
      {/* A luz do cartão da frente à volta dele: a capa desfocada, que acende com o dedo. */}
      {camadasDoFundo.map((l) => (
        <Animated.View key={l.chave} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: l.opacity }]}>
          <Image source={{ uri: l.uri }} contentFit="cover" blurRadius={50} transition={200} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ))}
      <View style={[StyleSheet.absoluteFill, styles.veuDoFundo]} />

      {n === 0 ? (
        <View style={{ flex: 1, paddingTop: emCima, justifyContent: 'center' }}>
          {aCarregar ? <ActivityIndicator color={colors.textTertiary} /> : <EmptyState {...vazio} />}
        </View>
      ) : altura > 0 ? (
        // O dedo só é da pilha na vertical: na horizontal falha logo, e o pager dos separadores fica com ele.
        <>
        {/* A roda do refresh, por trás da pilha: só se vê quando ela desce. */}
        <Animated.View pointerEvents="none" style={[styles.roda, { top: medidas.topo + (DESCIDA_DO_REFRESCO - 32) / 2 }, refresco.roda]}>
          {aRefrescar ? <ActivityIndicator color={colors.text} />
            : <Animated.View style={refresco.volta}><Ionicons name="refresh" size={20} color={colors.text} /></Animated.View>}
        </Animated.View>
        <PanGestureHandler enabled={!aMexer} activeOffsetY={[-10, 10]} failOffsetX={[-14, 14]}
          onGestureEvent={aoArrastar} onHandlerStateChange={aoMudarDeEstado}>
          <Animated.View style={[StyleSheet.absoluteFill, refresco.pilha]}>
            {janela.map((k) => {
              const c = cartas[k];
              return (
                <Cartao
                  key={c.chave}
                  carta={c}
                  faixa={faixaDe(c)}
                  lido={!c.lancamento || resolvidas.has(c.chave)}
                  k={k}
                  pos={pos}
                  medidas={medidas}
                  lerLetra={focado && (k === indice || k === indice + 1)}
                  naFrenteDaPilha={k === indice}
                  calada={calada && k === indice}
                  escondido={k > indice + 1}
                  emPano={emPano}
                  aoFalharOPano={() => setEmPano(false)}
                  aVista={focado && ativa}
                  aMexer={aMexer}
                  reduzido={reduzido}
                  aoTocarNaCapa={() => {
                    const f = faixaDe(c);
                    if (!f || k !== indiceRef.current) return;
                    hapticSelection();
                    const soa = useRefrao.getState().faixa?.sourceId === f.sourceId;
                    if (soa) { setCalada(true); pararRefrao(); } else { setCalada(false); doFeed.current = f.sourceId; ouvirRefrao(f); }
                  }}
                  aoGostar={gostar}
                  aoTocarInteira={() => {
                    const f = faixaDe(c);
                    if (!f) return;
                    // O clique vem do detente do botão de metal (fase 7, 20/12).
                    void tocarMusica(f, [f], false, contextoDaPrateleira(c.lancamento ? 'nuncaLancado' : 'descobrir'));
                  }}
                  aoArtista={() => { const f = faixaDe(c); irPara({ tipo: 'artista', nome: c.artista, ...(f ? { musica: f } : {}) }); }}
                  aoGuardar={(f) => alternarGuardada(f).catch((e) => avisarErro(mensagemDeErro(e, "Couldn't update your library.")))}
                  aoPlaylist={setParaPlaylist}
                  aoFila={(f) => { hapticSelection(); addToQueue(f); avisarFeito('Added to queue', tituloDaFaixa(f)); }}
                  aoPartilhar={setAPartilhar}
                  aoSeguinte={() => mudarPara(k + 1)}
                  aoAnterior={() => mudarPara(k - 1)}
                />
              );
            })}
          </Animated.View>
        </PanGestureHandler>
        </>
      ) : null}

      {/* As abas por cima do feed, como no topo de um vídeo. */}
      <Abas aba={aba} aoEscolher={escolherAba} topo={insets.top + spacing.sm} reduzido={reduzido} />

      <AddToPlaylistSheet visible={!!paraPlaylist} track={paraPlaylist} onClose={() => setParaPlaylist(null)} />
      <ShareFriendSheet visible={!!aPartilhar} itemType="track" item={aPartilhar} onClose={() => setAPartilhar(null)} />
    </View>
  );
}

/**
 * A letra de uma carta: a da frente e a de trás, para chegar à frente já sabida (e
 * o cartão não mudar de arrumação à frente de quem olha). `lida` diz que já se
 * perguntou: sem letra, o nome vai para o meio do espaço que ela ocupava.
 */
function useLetraDaCarta(faixa: Track | null, ler: boolean): { linhas: LyricLine[] | null; lida: boolean } {
  const k = faixa ? savedKey(faixa) : null;
  const [, setVersao] = useState(0);
  useEffect(() => {
    if (!ler || !faixa || !k || letrasDasCartas.has(k)) return;
    let viva = true;
    void letraDaCarta(faixa).then(() => { if (viva) setVersao((v) => v + 1); });
    return () => { viva = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, ler]);
  return { linhas: k ? letrasDasCartas.get(k) ?? null : null, lida: !faixa || (!!k && letrasDasCartas.has(k)) };
}

/**
 * O verso da carta (8/12, A1; refeito a 9/12, `lib/versoDoDescobrir.ts`): as linhas
 * da pré-escuta numa coluna, desenhadas logo que se sabe o ponto do refrão (caladas,
 * e já medidas quando o som entra). A que soa acende a branco e a coluna desliza até
 * ela; as seguintes ficam cada vez mais apagadas. A que sai apaga-se antes de a coluna
 * subir (não se vê cortada em cima), e a que não cabe inteira em baixo fica apagada:
 * nada por cima da letra, que o cartão tem a capa desfocada por trás e um degradê de
 * cor sólida fazia uma caixa. Tudo no driver nativo. Só com letra sincronizada.
 */
function Verso({ linhas, inicioS, ate }: { linhas: LyricLine[] | null; inicioS: number | null; ate: number | null }) {
  const novas = useMemo(() => linhasDoVerso(linhas, inicioS), [linhas, inicioS]);
  // Quando a pré-escuta acaba, as linhas ficam para se apagarem (nada some de um fotograma para o outro).
  const guardadas = useRef(novas);
  if (novas.length) guardadas.current = novas;
  const verso = novas.length ? novas : guardadas.current;
  const ativa = useLinhaQueSoa(novas, inicioS, ate);
  const [alto, setAlto] = useState(0);
  const medidas = useRef(new Map<number, { y: number; h: number }>()).current;
  const [, setMedido] = useState(0);
  const medir = (i: number, e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    const m = medidas.get(i);
    if (m && m.y === y && m.h === height) return;
    medidas.set(i, { y, h: height });
    setMedido((n) => n + 1);
  };
  const daAtiva = ativa >= 0 ? medidas.get(verso[ativa].i) : undefined;
  const yAtiva = daAtiva?.y;
  const sobe = useRef(new Animated.Value(0)).current;
  const aVista = useRef(false);
  useEffect(() => {
    if (ativa < 0) { aVista.current = false; return; }
    if (yAtiva == null) return;
    sobe.stopAnimation();
    if (!aVista.current) {
      // A primeira entra do nada: vem um pouco de baixo enquanto acende.
      sobe.setValue(-yAtiva + 10);
      pedirFluidez(480);
      Animated.timing(sobe, { toValue: -yAtiva, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    } else {
      pedirFluidez(ATRASO_DA_SUBIDA + 560);
      Animated.timing(sobe, { toValue: -yAtiva, duration: 480, delay: ATRASO_DA_SUBIDA, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
    }
    aVista.current = true;
  }, [ativa, yAtiva, sobe]);
  return (
    <View style={styles.verso} onLayout={(e: LayoutChangeEvent) => setAlto(e.nativeEvent.layout.height)}>
      <Animated.View style={[styles.colunaDoVerso, { transform: [{ translateY: sobe }] }]}>
        {verso.map((l, k) => {
          const m = medidas.get(l.i);
          const cabe = !!m && yAtiva != null && alto > 0 && m.y + m.h - yAtiva <= alto + 0.5;
          return <LinhaDoVersoAcesa key={l.i} texto={l.texto} luz={luzDoVerso(k, novas.length ? ativa : -1, cabe)} aoMedir={(e) => medir(l.i, e)} />;
        })}
      </Animated.View>
    </View>
  );
}

/** Quanto a coluna espera antes de subir: a linha que sai já vai apagada quando passa a borda de cima. */
const ATRASO_DA_SUBIDA = 60;

/** Uma linha do verso: a luz chega por opacidade, no nativo (a que sai apaga-se mais depressa). */
function LinhaDoVersoAcesa({ texto, luz, aoMedir }: { texto: string; luz: number; aoMedir: (e: LayoutChangeEvent) => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.stopAnimation();
    Animated.timing(v, { toValue: luz, duration: luz === 0 ? 200 : 360, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [luz, v]);
  return <Animated.Text onLayout={aoMedir} accessibilityElementsHidden={luz === 0} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.textoDoVerso, { opacity: v }]}>{texto}</Animated.Text>;
}

/**
 * As abas For you · New · Friends. Sem risca (9/12, a T1 de
 * docs/discover-metal-e-abas-maquete.html): a risca ficava 14 pt acima da aresta do
 * cartão, duas linhas paralelas a disputar o topo. A escolhida fica branca e inteira,
 * as outras apagadas e um pouco menores, e a troca é um crescer e encolher. Desenham-se
 * a 18 pt e as outras encolhem para 16 (escalar texto para cima deixava-o baço). Um
 * valor só, o índice da escolhida, no driver nativo; cada palavra lê a distância a ele.
 * Centradas e com o mesmo espaço entre elas (8/12, "está tudo torto").
 */
function Abas({ aba, aoEscolher, topo, reduzido }: { aba: AbaDoFeed; aoEscolher: (a: AbaDoFeed) => void; topo: number; reduzido: boolean }) {
  const indice = Math.max(0, ABAS_DO_FEED.findIndex((a) => a.id === aba));
  const onde = useRef(new Animated.Value(indice)).current;
  useEffect(() => {
    if (reduzido) { onde.setValue(indice); return; }
    pedirFluidez(420);
    Animated.timing(onde, { toValue: indice, duration: 300, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [indice, reduzido, onde]);
  const estilos = useMemo(() => ABAS_DO_FEED.map((_, i) => {
    const perto = { inputRange: [i - 1, i, i + 1], extrapolate: 'clamp' as const };
    return {
      opacity: onde.interpolate({ ...perto, outputRange: [OPACIDADE_DA_ABA, 1, OPACIDADE_DA_ABA] }),
      transform: [{ scale: onde.interpolate({ ...perto, outputRange: [ESCALA_DA_ABA, 1, ESCALA_DA_ABA] }) }],
    };
  }), [onde]);
  return (
    <View pointerEvents="box-none" style={[styles.abas, { paddingTop: topo }]}>
      <View style={styles.filaDasAbas}>
        {ABAS_DO_FEED.map((a, i) => (
          <Pressable key={a.id} hitSlop={13} accessibilityRole="tab" accessibilityState={{ selected: a.id === aba }}
            onPress={() => aoEscolher(a.id)}>
            <Animated.Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.aba, estilos[i]]}>{a.rotulo}</Animated.Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
/** As abas que não estão escolhidas: apagadas, e de 18 pt para 16. */
const OPACIDADE_DA_ABA = 0.4;
const ESCALA_DA_ABA = 15 / 17;
const PARAGENS_DO_METAL = [0, 0.48, 1] as const;
/** O fio de luz à frente do metal polido: o brilho à volta, com o fio de 2 pt ao meio. */
const LARGURA_DO_FIO = 28;
/** A altura do "Play song". */
const ALTURA_DO_PLAY = 54;
/** Só ao fim disto se mostra que está a carregar: a preparada entra logo, e a roda piscava. */
const ANTES_DA_RODA_MS = 220;

/**
 * O símbolo do Play song, que dá lugar à roda enquanto a música carrega (22/12, o João: "no
 * discover não tem indicação de quando a música está a carregar"; no PC a roda já lá estava).
 * Um apaga-se e a outra acende-se no mesmo sítio: o botão não muda de tamanho.
 */
function PlayOuRoda({ aCarregar, cor, gravado }: { aCarregar: boolean; cor: string; gravado?: React.ComponentProps<typeof SimboloCentrado>['style'] }) {
  const v = useRef(new Animated.Value(0)).current;
  const [montada, setMontada] = useState(false);
  useEffect(() => {
    if (aCarregar) setMontada(true);
    Animated.timing(v, { toValue: aCarregar ? 1 : 0, duration: 200, delay: aCarregar ? ANTES_DA_RODA_MS : 0, useNativeDriver: true })
      .start(({ finished }) => { if (finished && !aCarregar) setMontada(false); });
  }, [aCarregar, v]);
  return (
    <View pointerEvents="none">
      <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
        <SimboloCentrado encostado name="play" size={17} color={cor} style={gravado} />
      </Animated.View>
      {montada ? <Animated.View style={[StyleSheet.absoluteFill, styles.rodaDoPlay, { opacity: v }]}><ActivityIndicator size="small" color={cor} /></Animated.View> : null}
    </View>
  );
}

function Cartao({
  carta, faixa, lido, k, pos, medidas, lerLetra, naFrenteDaPilha, calada, escondido, emPano, aoFalharOPano, aVista, aMexer, reduzido,
  aoTocarNaCapa, aoGostar, aoTocarInteira, aoArtista, aoGuardar, aoPlaylist, aoFila, aoPartilhar, aoSeguinte, aoAnterior,
}: {
  carta: CartaDoFeed; faixa: Track | null;
  /** O disco de um lançamento já foi lido (com ou sem música); as outras cartas, sempre. */
  lido: boolean;
  k: number; pos: Animated.AnimatedInterpolation<number>; medidas: Medidas;
  /** A da frente e a de trás perguntam já pela letra (a de trás chega à frente arrumada). */
  lerLetra: boolean;
  naFrenteDaPilha: boolean;
  /** Calou-se a pré-escuta com um toque na capa. */
  calada: boolean;
  /** O segundo atrás, ainda transparente: fica com a pequena até ser o de trás (sem pedir a grande cedo). */
  escondido: boolean;
  emPano: boolean; aoFalharOPano: () => void;
  /** O separador à frente e a app aberta: fora disso o tecido não desenha. */
  aVista: boolean;
  /** A pilha a meio de uma passagem. */
  aMexer: boolean;
  reduzido: boolean;
  aoTocarNaCapa: () => void; aoGostar: (t: Track) => void; aoTocarInteira: () => void; aoArtista: () => void;
  aoGuardar: (t: Track) => Promise<unknown>; aoPlaylist: (t: Track) => void; aoFila: (t: Track) => void; aoPartilhar: (t: Track) => void;
  aoSeguinte: () => void; aoAnterior: () => void;
}) {
  const { largura, altura, foto, topo, caminho } = medidas;
  // A capa grande (8/12, o João: "não está em HD... deves ter usado a fonte errada"):
  // era a miniatura de 320 px das listas, esticada. Um disco do YouTube Music é
  // quadrado e pede-se a 1080; um vídeo, a do leitor (1280 px, a pequena enquanto
  // não chega).
  const quadrada = capaQuadradaGrande(carta.capa);
  const grande = useSyncExternalStore(ouvirCapasGrandes, () => (!quadrada && faixa?.source === 'youtube' ? capaGrande(faixa) : null));
  const pequena = capaPequena(carta, faixa);
  const capa = quadrada ?? grande ?? pequena;
  // Um vídeo com faixas pretas em cima e em baixo corta-se até à imagem (22/12): ela fica
  // mais alta do que a janela, com as faixas de fora dos dois lados.
  const corte = useCorteDasBarras(quadrada ? null : pequena);
  const altoDaImagem = foto / (1 - 2 * corte);
  useSemSalto(corte);
  const guardada = useSaved((s) => (faixa ? s.keys.has(savedKey(faixa)) : false));
  // O Save muda no toque, com o coração de guardar da app (8/12, o João: "não tem a
  // animação do coração a preencher e demora a mudar o estado do botão"): enche ao
  // carregar e a guarda corre ao largar. Dois toques na capa também o enchem.
  const coracaoDoSave = useCoracaoAoCarregar(guardada, () => (faixa ? aoGuardar(faixa) : undefined));
  const [pulsoDoDuplo, setPulsoDoDuplo] = useState(0);
  const minha = useRefrao((s) => !!faixa && s.faixa?.sourceId === faixa.sourceId);
  const ate = useRefrao((s) => (faixa && s.faixa?.sourceId === faixa.sourceId ? s.ate : null));
  const inicioS = useRefrao((s) => (faixa && s.faixa?.sourceId === faixa.sourceId ? s.inicioS : null));
  // A carregar: o disco a ler-se, a pré-escuta pedida e ainda sem som, ou a música inteira.
  const inteiraACarregar = usePlayer((s) => !!faixa && s.buffering && s.current?.sourceId === faixa.sourceId);
  const aCarregar = naFrenteDaPilha && (!lido || (minha && ate == null) || inteiraACarregar);
  const letra = useLetraDaCarta(faixa, lerLetra);
  // A letra tem duas linhas por cima do Play song; sem ela o nome desce, e num ecrã baixo a
  // capa fica com o espaço (22/12).
  const semLetra = (letra.lida && !letra.linhas) || altura < ALTO_COM_LETRA;
  useSemSalto(semLetra);

  // O cartão em pano (24/12, `PanoDoCartao`): a capa é o tecido, e o nome e os botões ficam no
  // avesso, com as cores dela. Com o videoclipe a passar, a capa fica pequena ao lado do nome.
  const pano = emPano && !!capa;
  const uriDasCores = useMemo(() => (emPano && pequena ? [pequena] : []), [emPano, pequena]);
  const coresDaCapa = useCoresDoTecido(uriDasCores);
  const paletaDosBotoes = pano ? coresDaCapa : undefined;
  const [corpoEm, setCorpoEm] = useState<number | null>(null);
  const { video, aVerVideo, aoVer } = useVideoDoCartao(faixa, pano && aVista && !escondido, naFrenteDaPilha, calada);
  // Preparado atrás (25/12), a capa pequena e o nome já chegam no sítio: só à frente é que a troca desliza.
  const trocasAVista = useRef({ antes: aVerVideo, vezes: 0 }).current;
  if (trocasAVista.antes !== aVerVideo) {
    trocasAVista.antes = aVerVideo;
    if (naFrenteDaPilha) trocasAVista.vezes++;
  }
  useSemSalto(trocasAVista.vezes);

  // Onde está na pilha: 0 à frente, -1 atrás, 1 já saiu por cima (ou o anterior, à espera).
  const estilo = useMemo(() => {
    const rel = Animated.subtract(pos, k);
    const atras = ESPREITA + ((1 - ESCALA_DE_TRAS) * altura) / 2;
    return {
      cartao: {
        opacity: rel.interpolate({ inputRange: [-2, -1.4, -1, 1], outputRange: [0, 0, 1, 1], extrapolate: 'clamp' }),
        transform: [
          { translateY: rel.interpolate({ inputRange: [-2, -1, 0, 1], outputRange: [atras, atras, 0, -caminho], extrapolate: 'clamp' }) },
          { rotate: rel.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-5deg'], extrapolate: 'clamp' }) },
          { scale: rel.interpolate({ inputRange: [-1, 0], outputRange: [ESCALA_DE_TRAS, 1], extrapolate: 'clamp' }) },
        ],
      },
      // O nome do de trás acende com a seda a subir: antes disso estava em cima da capa.
      nome: rel.interpolate({ inputRange: [-1, -0.7, -0.25], outputRange: [0, 0, 1], extrapolate: 'clamp' }),
      escuro: rel.interpolate({ inputRange: [-1, 0], outputRange: [ESCURO_DE_TRAS, 0], extrapolate: 'clamp' }),
    };
  }, [pos, k, altura, caminho]);

  // Os 15 s vivem no Play (8/12, A1): o botão enche-se da esquerda para a direita, por
  // um prazo absoluto (o `ate` da pré-escuta), no driver nativo. Saiu a luz que dava a
  // volta ao cartão: partia-se nos cantos redondos.
  const enche = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    enche.stopAnimation();
    if (ate == null) { enche.setValue(0); return; }
    const total = PRE_ESCUTA_S * 1000;
    const falta = Math.max(0, ate - Date.now());
    enche.setValue(1 - falta / total);
    Animated.timing(enche, { toValue: 1, duration: falta, easing: Easing.linear, useNativeDriver: true }).start();
    // A 120 Hz enquanto enche (9/12, o João, do metal: "parece que faz flickering").
    // A 60 Hz, o fio de luz do metal anda aos saltos de um fotograma.
    const largar = segurarFluidez(100);
    const t = setTimeout(largar, falta);
    return () => { clearTimeout(t); largar(); };
  }, [ate, enche]);
  // O metal (M1): o fio de luz anda com o mesmo valor, à largura do botão.
  const metal = useAparencia((s) => s.play) === 'metal';
  const tintaDoMetal = useTintaDoMetal();
  const [toquesNoPlay, setToquesNoPlay] = useState(0);
  const larguraDoPlay = useRef(new Animated.Value(0)).current;
  const fio = useMemo(() => ({
    opacity: enche.interpolate({ inputRange: [0, 0.02, 0.97, 1], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
    transform: [{ translateX: Animated.add(Animated.multiply(enche, larguraDoPlay), -LARGURA_DO_FIO / 2) }],
  }), [enche, larguraDoPlay]);

  // Um toque cala ou volta a tocar; dois guardam, com o coração onde se tocou. O
  // toque sozinho espera a janela do duplo (300 ms, a do iOS) para saber qual é.
  const ultimoToque = useRef(0);
  const umToque = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (umToque.current) clearTimeout(umToque.current); }, []);
  const coracao = useRef(new Animated.Value(0)).current;
  const [ondeCoracao, setOndeCoracao] = useState<{ x: number; y: number } | null>(null);
  const tocarNaCapa = (e: GestureResponderEvent) => {
    const agora = Date.now();
    if (!duploToque(ultimoToque.current, agora)) {
      ultimoToque.current = agora;
      if (umToque.current) clearTimeout(umToque.current);
      umToque.current = setTimeout(() => { umToque.current = null; aoTocarNaCapa(); }, JANELA_DO_DUPLO_TOQUE_MS);
      return;
    }
    ultimoToque.current = 0;
    if (umToque.current) { clearTimeout(umToque.current); umToque.current = null; }
    if (!faixa) return;
    setOndeCoracao({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY });
    if (!guardada) setPulsoDoDuplo((p) => p + 1);
    aoGostar(faixa);
    pedirFluidez(1050);
    coracao.stopAnimation();
    coracao.setValue(0);
    Animated.timing(coracao, { toValue: 1, duration: reduzido ? 700 : 950, easing: Easing.linear, useNativeDriver: true }).start();
  };
  const estiloDoCoracao = reduzido
    ? { opacity: coracao.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 0] }) }
    : {
      opacity: coracao.interpolate({ inputRange: [0, 0.12, 0.55, 1], outputRange: [0, 1, 1, 0] }),
      transform: [
        { translateY: coracao.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 0, -36] }) },
        { scale: coracao.interpolate({ inputRange: [0, 0.32, 0.55, 1], outputRange: [0.2, 1.15, 1, 0.9] }) },
      ],
    };
  const aoAcessibilidade = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'activate') aoTocarNaCapa();
    else if (e.nativeEvent.actionName === 'seguinte') aoSeguinte();
    else if (e.nativeEvent.actionName === 'anterior') aoAnterior();
  };

  const tintaDoCoracao = useTintaDaSeda(coracaoDoSave.mostrada);
  // Os quatro são cortes de seda do mesmo tamanho, por baixo do Play song (22/12).
  const deSeda = (nome: keyof typeof Ionicons.glyphMap, rotulo: string, aoTocar: ((t: Track) => void)) => (
    <BotaoDeSeda icone={nome} label={rotulo} desligado={!faixa} tamanho={22} paleta={paletaDosBotoes} onPress={() => { if (faixa) aoTocar(faixa); }} style={styles.quarto} />
  );

  const tipo = carta.tipo ?? 'descobrir';
  const titulo = tituloDoCartao(carta, faixa, lido, tituloDaFaixa);
  const partes = titulo != null ? partesDoTitulo(titulo) : null;
  return (
    <Animated.View pointerEvents={naFrenteDaPilha ? 'box-none' : 'none'}
      accessibilityElementsHidden={!naFrenteDaPilha} importantForAccessibility={naFrenteDaPilha ? 'auto' : 'no-hide-descendants'}
      style={[styles.cartao, { left: MARGEM_DO_CARTAO, top: topo, width: largura, height: altura, zIndex: 1000 - k }, estilo.cartao]}>
      <View style={styles.dentroDoCartao}>
        {pano ? (
          <PanoDoCartao capa={escondido ? pequena ?? capa : capa} cores={coresDaCapa} corte={corte} corpoEm={corpoEm}
            largura={largura} altura={altura} topo={topo} caminho={caminho} aMexer={aMexer} ativo={aVista && !escondido}
            video={video} aoVerVideo={aoVer} aoFalhar={aoFalharOPano} />
        ) : null}
        <View style={[styles.foto, pano && styles.semFundo, { height: pano && corpoEm != null ? corpoEm : foto }]}>
          {pano ? null : capa ? <Image source={{ uri: escondido ? pequena ?? capa : capa }} contentFit="cover" transition={150}
            style={[styles.imagem, { height: altoDaImagem, top: (foto - altoDaImagem) / 2 }]} />
            : <View style={[StyleSheet.absoluteFill, styles.semCapa]}><Ionicons name="musical-notes" size={48} color={colors.textTertiary} /></View>}
          <Pressable onPress={tocarNaCapa} accessibilityRole="button"
            accessibilityLabel={minha ? 'Stop chorus preview' : 'Play chorus preview'}
            accessibilityActions={[{ name: 'activate' }, { name: 'seguinte', label: 'Next song' }, { name: 'anterior', label: 'Previous song' }]}
            onAccessibilityAction={aoAcessibilidade}
            style={StyleSheet.absoluteFill}>
            {ondeCoracao ? (
              <Animated.View pointerEvents="none" style={[styles.coracao, { left: ondeCoracao.x - 55, top: ondeCoracao.y - 55 }, estiloDoCoracao]}>
                <Ionicons name="heart" size={110} color="#fff" style={styles.sombraDoCoracao} />
              </Animated.View>
            ) : null}
          </Pressable>
        </View>

        <View pointerEvents="box-none" style={styles.corpo} onLayout={emPano ? (e: LayoutChangeEvent) => setCorpoEm(Math.round(e.nativeEvent.layout.y)) : undefined}>
          {/* A capa dissolve-se aqui, à altura do nome: sobe e desce com ele quando a letra entra. */}
          {pano ? null : <LinearGradient pointerEvents="none" colors={['rgba(34,38,42,0)', 'rgba(34,38,42,0.72)', SUPERFICIE]} locations={[0, 0.68, 1]} style={styles.dissolver} />}
          {pano ? null : <View pointerEvents="none" style={styles.solido} />}
          <Animated.View pointerEvents="box-none" style={[styles.linhaDoNome, pano && { opacity: estilo.nome }]}>
            {aVerVideo && pequena ? <Image source={{ uri: pequena }} contentFit="cover" style={styles.capaPequena} /> : null}
            <View pointerEvents="box-none" style={styles.nomes}>
              {partes != null
                ? (
                  <Text numberOfLines={2} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.titulo, pano && styles.naSeda]}>
                    {partes.nome}{partes.convidado ? <Text style={styles.convidado}>{` ${partes.convidado}`}</Text> : null}
                  </Text>
                )
                : <View style={styles.tituloALer}><View style={[styles.barraDoTitulo, { width: Math.round(largura * 0.5) }]} /></View>}
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} onPress={aoArtista} style={[styles.artista, pano && styles.naSeda]}>{carta.artista}</Text>
              {/* De onde vem, na linha dela; a de um amigo leva a cara dele. */}
              <View pointerEvents="none" style={styles.porque}>
                {tipo === 'amigo' ? <FriendAvatar avatarUrl={carta.avatar} name={carta.quem ?? carta.porque} size={18} /> : null}
                <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.textoDoPorque, pano && styles.porqueNaSeda]}>{carta.porque}</Text>
              </View>
            </View>
          </Animated.View>
          {semLetra ? null : <Verso linhas={letra.linhas} inicioS={inicioS} ate={ate} />}

          <Pressable onPress={faixa ? () => { setToquesNoPlay((n) => n + 1); aoTocarInteira(); } : undefined} disabled={!faixa} accessibilityRole="button" accessibilityLabel="Play the whole song" accessibilityState={{ disabled: !faixa, busy: aCarregar }} {...detente}
            onLayout={(e: LayoutChangeEvent) => larguraDoPlay.setValue(e.nativeEvent.layout.width - 2 * LARGURA_DO_BISEL)}
            style={({ pressed }) => [styles.inteira, metal && styles.inteiraDeMetal, (!faixa || pressed) && { opacity: !faixa ? 0.4 : 0.85 }]}>
            {metal ? (
              // O metal do play (22/12, `lib/metal.ts`) com o que já tocou polido (a M1 de 9/12):
              // uma camada de luz por cima dos riscos, que se continuam a ver, e à frente vai um
              // fio. A luz é o estado: aos 15 s o botão está todo aceso. O degradê é vertical, por
              // isso escalar na horizontal não o deforma; e o fio brilha por um degradê, sem
              // sombra (uma sombra a andar redesenha-se). Tudo dentro do bisel, que o corta pela curva.
              <FundoDaPilulaDeMetal altura={ALTURA_DO_PLAY} toques={toquesNoPlay} barra>
                <Animated.View pointerEvents="none" style={[styles.encheDoPlay, styles.encheDeMetal, { transform: [{ scaleX: enche }] }]}>
                  <LinearGradient colors={tintaDoMetal.polido} locations={PARAGENS_DO_METAL} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
                </Animated.View>
                <Animated.View pointerEvents="none" style={[styles.fio, fio]}>
                  <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
                  <LinearGradient colors={['rgba(255,255,255,0)', '#fff', '#fff', 'rgba(255,255,255,0)']} locations={[0, 0.3, 0.7, 1]} style={styles.fioDentro} />
                </Animated.View>
              </FundoDaPilulaDeMetal>
            ) : (
              <Animated.View pointerEvents="none" style={[styles.encheDoPlay, { transform: [{ scaleX: enche }] }]} />
            )}
            <PlayOuRoda aCarregar={aCarregar} cor={metal ? tintaDoMetal.cor : NO_BRANCO} gravado={metal && tintaDoMetal.gravado} />
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.textoDaInteira, metal && [{ color: tintaDoMetal.cor }, tintaDoMetal.gravado]]}>Play song</Text>
          </Pressable>
          <View style={styles.botoes}>
            <BotaoDeSeda label="Save" ligado={coracaoDoSave.mostrada} desligado={!faixa} paleta={paletaDosBotoes} style={styles.quarto}
              aoCarregar={() => { hapticDoCoracao(!coracaoDoSave.mostrada); coracaoDoSave.onPressIn(); }} onPress={coracaoDoSave.onPress} aoLargar={coracaoDoSave.onPressOut}
              desenho={<CoracaoAnimado guardada={coracaoDoSave.mostrada} pulso={coracaoDoSave.pulso + pulsoDoDuplo} tamanho={22} cor={colors.text} corCheio={tintaDoCoracao} />} />
            {deSeda('add', 'Add to playlist', aoPlaylist)}
            {deSeda('list', 'Add to queue', aoFila)}
            {deSeda('paper-plane-outline', 'Send to friends', aoPartilhar)}
          </View>
        </View>

        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.orla]} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.escuro, { opacity: estilo.escuro }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colors.bg },
  veuDoFundo: { backgroundColor: 'rgba(6,6,8,0.74)' },
  abas: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  filaDasAbas: { flexDirection: 'row', gap: 34 },
  aba: { fontSize: 17, lineHeight: 21, fontWeight: '600', letterSpacing: -0.2, color: '#fff', paddingTop: 6, paddingBottom: 10 },
  cartao: {
    position: 'absolute', borderRadius: RAIO_DO_CARTAO, borderCurve: 'continuous', backgroundColor: SUPERFICIE,
    shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 30, shadowOffset: { width: 0, height: 24 },
  },
  // Sem a luz à volta, os cantos podem ser os contínuos do iOS.
  dentroDoCartao: { flex: 1, borderRadius: RAIO_DO_CARTAO, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: SUPERFICIE },
  orla: { borderRadius: RAIO_DO_CARTAO, borderCurve: 'continuous', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  escuro: { backgroundColor: '#000' },
  foto: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  imagem: { position: 'absolute', left: 0, right: 0 },
  semCapa: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh },
  coracao: { position: 'absolute', width: 110, height: 110, alignItems: 'center', justifyContent: 'center' },
  sombraDoCoracao: { textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 14, textShadowOffset: { width: 0, height: 4 } },
  corpo: { position: 'absolute', left: PAD, right: PAD, bottom: PAD },
  dissolver: { position: 'absolute', left: -PAD, right: -PAD, top: SOLIDO_AOS - 250, height: 250 },
  // Um ponto por cima do fim do degradê, para não se ver a junção.
  solido: { position: 'absolute', left: -PAD, right: -PAD, top: SOLIDO_AOS - 1, bottom: -PAD, backgroundColor: SUPERFICIE },
  semFundo: { backgroundColor: 'transparent' },
  linhaDoNome: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  nomes: { flex: 1 },
  capaPequena: { width: 64, height: 64, marginTop: 5, borderRadius: 12, borderCurve: 'continuous', backgroundColor: colors.surfaceHigh },
  naSeda: { textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 10, textShadowOffset: { width: 0, height: 1 } },
  porqueNaSeda: { color: '#DADCE3', textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  titulo: { fontSize: 32, lineHeight: 39, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  convidado: { color: 'rgba(255,255,255,0.55)', fontWeight: '600' },
  /** O lugar do nome enquanto o disco de um álbum se lê: a mesma altura, sem nome trocado. */
  tituloALer: { height: 39, justifyContent: 'center' },
  barraDoTitulo: { height: 18, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.12)' },
  roda: {
    position: 'absolute', alignSelf: 'center', width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)',
  },
  artista: { alignSelf: 'flex-start', fontSize: 17, lineHeight: 22, fontWeight: '500', color: '#E0E2E8' },
  porque: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  textoDoPorque: { flexShrink: 1, fontSize: 15, lineHeight: 20, fontWeight: '500', color: '#C0C3CC' },
  // Duas linhas da letra, entre o motivo e o Play song.
  verso: { height: 72, marginTop: 14, overflow: 'hidden' },
  textoDoVerso: { fontSize: 22, lineHeight: 30, fontWeight: '600', color: '#fff', marginBottom: 10 },
  colunaDoVerso: { position: 'absolute', left: 0, right: 0, top: 0 },
  botoes: { flexDirection: 'row', gap: 8, marginTop: 10 },
  quarto: { flex: 1, width: undefined },
  inteira: {
    marginTop: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: ALTURA_DO_PLAY, paddingHorizontal: 17,
    borderRadius: raioDaBarra(ALTURA_DO_PLAY), borderCurve: 'continuous', backgroundColor: '#fff', overflow: 'hidden',
  },
  rodaDoPlay: { alignItems: 'center', justifyContent: 'center' },
  encheDoPlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(6,6,8,0.11)', transformOrigin: 'left' },
  inteiraDeMetal: { backgroundColor: '#0c0d10' },
  encheDeMetal: { backgroundColor: 'transparent' },
  fio: { position: 'absolute', left: 0, top: 0, bottom: 0, width: LARGURA_DO_FIO },
  fioDentro: { position: 'absolute', left: LARGURA_DO_FIO / 2 - 1, top: 6, bottom: 6, width: 2, borderRadius: 1 },
  textoDaInteira: { flexShrink: 1, fontSize: 17, lineHeight: 22, fontWeight: '600', color: NO_BRANCO },
});
