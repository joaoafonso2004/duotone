import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused, useScrollToTop } from '@react-navigation/native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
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
import { COR_DO_ICONE_NO_METAL, CORES_DO_METAL } from '../components/DiscoDeMetal';
import { EmptyState } from '../components/EmptyState';
import { FriendAvatar } from '../components/FriendAvatar';
import { aquecerPreEscuta } from '../components/PreEscutaDoRefrao';
import { useSemSalto } from '../components/Revelar';
import { ShareFriendSheet } from '../components/ShareFriendSheet';
import { useCoracaoAoCarregar } from '../hooks/useCoracaoAoCarregar';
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
  ABAS_DO_FEED, acabouPorSi, cartaoDepoisDoGesto, cartasDoNovo, cartasDosAmigos, cartasParaTi, fonteDaSessao, musicaDoLancamento, naoVistasPrimeiro,
  partesDoTitulo, posicaoDoRefraoMs, PUXAR_PARA_REFRESCAR, puxouParaRefrescar, textoDaContagem, tituloDoCartao,
  type AbaDoFeed, type CartaDoFeed, type MusicaDeAmigo, type TipoDaCarta,
} from '../lib/feedDescobrir';
import { SEMENTE_DA_SESSAO } from '../lib/sessao';
import { alternarGuardada } from '../lib/guardarFaixa';
import { detente, hapticImpact, hapticSelection } from '../lib/haptics';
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

const NOMES = { titulo: (t: Track) => tituloDaFaixa(t), artista: (t: Track) => displayArtist(t) };

// As medidas da maquete (`docs/discover-moldura-maquete.html`, a A1 · Menos peças,
// que o João escolheu a 8/12): um cartão com superfície e a capa emoldurada.
/** O cartão a 16 pt das bordas, com os cantos contínuos de 32. */
const MARGEM_DO_CARTAO = 16;
const RAIO_DO_CARTAO = 32;
/** Por dentro do cartão, uma margem só: a capa, o nome, a letra e os botões começam nela. */
const PAD = 20;
const RAIO_DA_CAPA = 20;
/** O cartão de trás: 16 pt mais abaixo, a 93 % e a meia luz (o "brightness(.5)" da maquete). */
const ESPREITA = 16;
const ESCALA_DE_TRAS = 0.93;
const ESCURO_DE_TRAS = 0.5;
/**
 * O mínimo por baixo da capa: o nome em duas linhas (22 + 62), o artista com de
 * onde vem (26), uma linha da letra (18 + 27), os botões (16 + 52) e a margem de
 * baixo. Num ecrã baixo é a capa que encolhe (e fica ao centro).
 */
const ABAIXO_DA_CAPA = 22 + 62 + 26 + 18 + 27 + 16 + 52 + PAD;
/** A superfície do cartão (o "#16161b" da maquete): a letra apaga-se para ela. */
const SUPERFICIE = '#16161B';
/** O texto do Play, que é branco: quase preto. */
const NO_BRANCO = colors.bg;
/** Os quatro ícones soltos (Save, Playlist, Queue, Share): 42 de toque cada. */
const LARGURA_DO_ICONE = 42;
/** O Play com o texto e a contagem lá dentro precisa disto; abaixo, só o texto. */
const PLAY_COM_CONTAGEM = 175;
/** A linha que se canta e até quatro das seguintes, apagadas (o espaço que sobra é da letra). */
/** Quanto a pilha deixa puxar para lá do primeiro e do último (em cartões). */
const ELASTICO = 0.16;
/** Os pedidos da carta seguinte vão um instante depois dos da frente (`aquecerPreEscuta`). */
const AQUECER_DEPOIS_MS = 600;
/** Com menos do que isto por ver, o refresh do For you vai buscar descobertas novas. */
const POUCAS_POR_VER = 10;
/** Quanto a pilha desce a refrescar (o lugar da roda). */
const DESCIDA_DO_REFRESCO = 56;

const ICONE_DO_PORQUE: Record<TipoDaCarta, keyof typeof Ionicons.glyphMap> = {
  descobrir: 'sparkles', amigos: 'people', raros: 'diamond', dosTeus: 'headset', novo: 'disc', amigo: 'person',
};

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

/** O relógio da carta à frente, por prazos absolutos (4 vezes por segundo, e só enquanto soa). */
function useRelogio(ativo: boolean): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!ativo) return;
    let espera: ReturnType<typeof setTimeout>;
    const passo = () => {
      const n = Date.now();
      setAgora(n);
      espera = setTimeout(passo, 250 - (n % 250));
    };
    passo();
    return () => clearTimeout(espera);
  }, [ativo]);
  return agora;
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

type Medidas = { largura: number; altura: number; capa: number; topo: number; caminho: number };

/**
 * O Discover (8/12): o separador que ficou no lugar dos Artists (os artistas
 * passaram para a Library). Uma música de cada vez, a tocar a partir do refrão.
 * Cada carta diz porque está ali, e montam-se em `lib/feedDescobrir.ts`, sem pedidos.
 *
 * **O cartão** (8/12, a variante C de `docs/discover-novo-maquete.html`, a que o
 * João escolheu): cada música é um cartão com a capa da largura dele e tudo o que é
 * dela lá dentro, e o seguinte espreita por trás. Deslizar para cima atira o da
 * frente para fora e traz o de trás; para baixo, o anterior volta por cima. Uma
 * luz dá a volta ao cartão durante os 15 s, e no fim passa sozinho. Um toque na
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
  const cor = useTheme((s) => (usePlayer.getState().expanded ? s.destino : s.theme).color);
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
    // A capa é quadrada, com a largura de dentro do cartão (8/12: presa a 96 % da
    // largura, num Pro Max o cartão esticava e sobrava espaço por baixo do texto).
    const capa = Math.round(Math.max(140, Math.min(largura - 2 * PAD, alto - PAD - ABAIXO_DA_CAPA)));
    // O que o cartão da frente anda para sair pelo topo, já rodado: o caminho do dedo.
    return { largura, altura: alto, capa, topo, caminho: topo + alto + 40 };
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

  // Voltar ao primeiro sem animação: trocar de aba, ou tocar no separador onde já se está.
  const aoPrimeiro = useCallback(() => {
    geracao.current++;
    arrasto.stopAnimation();
    aMudar.current = false;
    setAMexer(false);
    base.setValue(0);
    arrasto.setValue(0);
    setIndice(0);
    setCalada(false);
  }, [arrasto, base]);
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
  const avisarSeNadaNovo = useRef(false);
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
    avisarSeNadaNovo.current = true;
    aoPrimeiro();
    setRevisao((r) => r + 1);
  };
  useEffect(() => {
    if (!avisarSeNadaNovo.current) return;
    avisarSeNadaNovo.current = false;
    if (!cartas.length || vistas.has(cartas[0]!.chave)) avisarInfo('No new songs right now');
  }, [cartas, vistas]);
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
    setAba(a);
    aoPrimeiro();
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
      <LinearGradient colors={[colors.bg, 'rgba(6,6,8,0)']} locations={[0, 0.3]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(6,6,8,0)', colors.bg]} locations={[0.55, 0.95]} style={StyleSheet.absoluteFill} />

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
                  aFrente={k === indice && focado}
                  lerLetra={focado && (k === indice || k === indice + 1)}
                  naFrenteDaPilha={k === indice}
                  escondido={k > indice + 1}
                  cor={cor}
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

/** "0:12" dentro do Play: só a carta que soa tem relógio. */
function Contagem({ ate, aPreparar, metal }: { ate: number | null; aPreparar: boolean; metal: boolean }) {
  const agora = useRelogio(ate != null);
  const cor = metal ? COR_DA_CONTAGEM_NO_METAL : 'rgba(6,6,8,0.5)';
  if (aPreparar) return <ActivityIndicator size="small" color={cor} style={styles.contagem} />;
  return <Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.contagem, metal && { color: cor }]}>{textoDaContagem(ate, agora, PRE_ESCUTA_S)}</Text>;
}
const COR_DA_CONTAGEM_NO_METAL = 'rgba(20,20,24,0.58)';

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
          <Pressable key={a.id} hitSlop={8} accessibilityRole="tab" accessibilityState={{ selected: a.id === aba }}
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
/** O metal polido do Play song (M1): as cores do metal, mais claras. */
const METAL_POLIDO = ['#f1f2f5', '#c9ccd2', '#8d9099'] as const;
const PARAGENS_DO_METAL = [0, 0.48, 1] as const;
/** O fio de luz à frente do metal polido: o brilho à volta, com o fio de 2 pt ao meio. */
const LARGURA_DO_FIO = 28;
/**
 * As arestas do metal: uma linha de luz em cima e uma de sombra em baixo, que se apagam
 * onde a pílula começa a curvar. Uma borda com uma cor por lado (como estava) muda de
 * cor na diagonal nos cantos redondos, e via-se o corte.
 */
const ARESTA_DE_CIMA = ['rgba(255,255,255,0)', 'rgba(255,255,255,0.4)', 'rgba(255,255,255,0.4)', 'rgba(255,255,255,0)'] as const;
const ARESTA_DE_BAIXO = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0)'] as const;
const PARAGENS_DA_ARESTA = [0, 0.16, 0.84, 1] as const;

function Cartao({
  carta, faixa, lido, k, pos, medidas, aFrente, lerLetra, naFrenteDaPilha, escondido, cor, reduzido,
  aoTocarNaCapa, aoGostar, aoTocarInteira, aoArtista, aoGuardar, aoPlaylist, aoFila, aoPartilhar, aoSeguinte, aoAnterior,
}: {
  carta: CartaDoFeed; faixa: Track | null;
  /** O disco de um lançamento já foi lido (com ou sem música); as outras cartas, sempre. */
  lido: boolean;
  k: number; pos: Animated.AnimatedInterpolation<number>; medidas: Medidas;
  aFrente: boolean;
  /** A da frente e a de trás perguntam já pela letra (a de trás chega à frente arrumada). */
  lerLetra: boolean;
  naFrenteDaPilha: boolean;
  /** O segundo atrás, ainda transparente: fica com a pequena até ser o de trás (sem pedir a grande cedo). */
  escondido: boolean;
  cor: string; reduzido: boolean;
  aoTocarNaCapa: () => void; aoGostar: (t: Track) => void; aoTocarInteira: () => void; aoArtista: () => void;
  aoGuardar: (t: Track) => Promise<unknown>; aoPlaylist: (t: Track) => void; aoFila: (t: Track) => void; aoPartilhar: (t: Track) => void;
  aoSeguinte: () => void; aoAnterior: () => void;
}) {
  const { largura, altura, capa: lado, topo, caminho } = medidas;
  // A capa grande (8/12, o João: "não está em HD... deves ter usado a fonte errada"):
  // era a miniatura de 320 px das listas, esticada. Um disco do YouTube Music é
  // quadrado e pede-se a 1080; um vídeo, a do leitor (1280 px, a pequena enquanto
  // não chega). O fundo desfocado do cartão fica com a pequena.
  const quadrada = capaQuadradaGrande(carta.capa);
  const grande = useSyncExternalStore(ouvirCapasGrandes, () => (!quadrada && faixa?.source === 'youtube' ? capaGrande(faixa) : null));
  const pequena = capaPequena(carta, faixa);
  const capa = quadrada ?? grande ?? pequena;
  const guardada = useSaved((s) => (faixa ? s.keys.has(savedKey(faixa)) : false));
  // O Save muda no toque, com o coração de guardar da app (8/12, o João: "não tem a
  // animação do coração a preencher e demora a mudar o estado do botão"): enche ao
  // carregar e a guarda corre ao largar. Dois toques na capa também o enchem.
  const coracaoDoSave = useCoracaoAoCarregar(guardada, () => (faixa ? aoGuardar(faixa) : undefined));
  const [pulsoDoDuplo, setPulsoDoDuplo] = useState(0);
  const minha = useRefrao((s) => !!faixa && s.faixa?.sourceId === faixa.sourceId);
  const ate = useRefrao((s) => (faixa && s.faixa?.sourceId === faixa.sourceId ? s.ate : null));
  const inicioS = useRefrao((s) => (faixa && s.faixa?.sourceId === faixa.sourceId ? s.inicioS : null));
  const letra = useLetraDaCarta(faixa, lerLetra);
  // Sem letra, o nome e o artista vão para o meio do espaço entre a capa e os
  // botões, em vez de deixarem um buraco por baixo deles (8/12, "demasiado espaço livre").
  const semLetra = letra.lida && !letra.linhas;
  useSemSalto(semLetra);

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

  // Os quatro são ícones soltos, sem rótulo nem círculo (8/12, A1): um só tipo de
  // botão, e o Play é o único cheio.
  const icone = (nome: keyof typeof Ionicons.glyphMap, rotulo: string, aoTocar: (() => void) | undefined) => (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} disabled={!aoTocar} hitSlop={4} onPress={aoTocar}
      style={({ pressed }) => [styles.icone, (pressed || !aoTocar) && { opacity: !aoTocar ? 0.35 : 0.6 }]}>
      <Ionicons name={nome} size={25} color={colors.text} />
    </Pressable>
  );

  const tipo = carta.tipo ?? 'descobrir';
  const titulo = tituloDoCartao(carta, faixa, lido, tituloDaFaixa);
  // A contagem dentro do Play só cabe num ecrã largo (num de 393 o Play fica com
  // ~145 pt); sem ela, o botão a encher-se já diz quanto falta.
  const comContagem = largura - 2 * PAD - 4 * LARGURA_DO_ICONE - 8 >= PLAY_COM_CONTAGEM;
  const partes = titulo != null ? partesDoTitulo(titulo) : null;
  return (
    <Animated.View pointerEvents={naFrenteDaPilha ? 'box-none' : 'none'}
      accessibilityElementsHidden={!naFrenteDaPilha} importantForAccessibility={naFrenteDaPilha ? 'auto' : 'no-hide-descendants'}
      style={[styles.cartao, { left: MARGEM_DO_CARTAO, top: topo, width: largura, height: altura, zIndex: 1000 - k }, estilo.cartao]}>
      <View style={styles.dentroDoCartao}>
        {/* A superfície do cartão: a capa pequena desfocada, quase toda tapada (só um tom em cima). */}
        {pequena ? <Image source={{ uri: pequena }} contentFit="cover" blurRadius={40} style={StyleSheet.absoluteFill} /> : null}
        <LinearGradient pointerEvents="none" colors={['rgba(22,22,27,0.82)', 'rgba(22,22,27,0.97)']} locations={[0, 0.55]} style={StyleSheet.absoluteFill} />

        {/* A capa emoldurada: quadrada, a PAD das bordas, sem se dissolver. */}
        <View style={[styles.capa, { width: lado, height: lado }]}>
          {capa ? <Image source={{ uri: escondido ? pequena ?? capa : capa }} contentFit="cover" transition={150} style={StyleSheet.absoluteFill} />
            : <View style={[StyleSheet.absoluteFill, styles.semCapa]}><Ionicons name="musical-notes" size={48} color={colors.textTertiary} /></View>}
          <Pressable onPress={tocarNaCapa} accessibilityRole="button"
            accessibilityLabel={minha ? 'Stop chorus preview' : 'Play chorus preview'}
            accessibilityActions={[{ name: 'activate' }, { name: 'seguinte', label: 'Next track' }, { name: 'anterior', label: 'Previous track' }]}
            onAccessibilityAction={aoAcessibilidade}
            style={StyleSheet.absoluteFill}>
            {ondeCoracao ? (
              <Animated.View pointerEvents="none" style={[styles.coracao, { left: ondeCoracao.x - 55, top: ondeCoracao.y - 55 }, estiloDoCoracao]}>
                <Ionicons name="heart" size={110} color="#fff" style={styles.sombraDoCoracao} />
              </Animated.View>
            ) : null}
          </Pressable>
          <View pointerEvents="none" style={styles.orlaDaCapa} />
        </View>

        <View pointerEvents="box-none" style={[styles.corpo, semLetra && styles.corpoSemLetra]}>
          {partes != null
            ? (
              <Text numberOfLines={2} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.titulo}>
                {partes.nome}{partes.convidado ? <Text style={styles.convidado}>{` ${partes.convidado}`}</Text> : null}
              </Text>
            )
            : <View style={styles.tituloALer}><View style={[styles.barraDoTitulo, { width: Math.round(largura * 0.5) }]} /></View>}
          {/* O artista e, na mesma linha, de onde vem (era uma pílula em cima da capa). */}
          <View style={styles.sub}>
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} onPress={aoArtista} style={styles.artista}>{carta.artista}</Text>
            <View style={styles.ponto} />
            <View pointerEvents="none" style={styles.porque}>
              {tipo === 'amigo'
                ? <FriendAvatar avatarUrl={carta.avatar} name={carta.quem ?? carta.porque} size={18} />
                : <View style={[styles.circuloDoPorque, { backgroundColor: cor }]}><Ionicons name={ICONE_DO_PORQUE[tipo]} size={10} color={colors.bg} /></View>}
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.textoDoPorque}>{carta.porque}</Text>
            </View>
          </View>
          {semLetra ? null : <Verso linhas={letra.linhas} inicioS={inicioS} ate={ate} />}
        </View>

        <View style={styles.botoes}>
          <Pressable accessibilityRole="button" accessibilityLabel="Save" accessibilityState={{ selected: coracaoDoSave.mostrada }}
            disabled={!faixa} hitSlop={4}
            onPressIn={() => { if (!faixa) return; hapticSelection(); coracaoDoSave.onPressIn(); }}
            onPress={coracaoDoSave.onPress} onPressOut={coracaoDoSave.onPressOut}
            style={[styles.icone, !faixa && { opacity: 0.35 }]}>
            <CoracaoAnimado guardada={coracaoDoSave.mostrada} pulso={coracaoDoSave.pulso + pulsoDoDuplo} tamanho={25} cor={colors.text} corCheio={cor} />
          </Pressable>
          {icone('add-circle-outline', 'Add to playlist', faixa ? () => aoPlaylist(faixa) : undefined)}
          {icone('list', 'Add to queue', faixa ? () => aoFila(faixa) : undefined)}
          {icone('paper-plane-outline', 'Share', faixa ? () => aoPartilhar(faixa) : undefined)}
          <Pressable onPress={faixa ? aoTocarInteira : undefined} disabled={!faixa} accessibilityRole="button" accessibilityLabel="Play the whole song" {...detente}
            onLayout={(e: LayoutChangeEvent) => larguraDoPlay.setValue(e.nativeEvent.layout.width)}
            style={({ pressed }) => [styles.inteira, metal && styles.inteiraDeMetal, (!faixa || pressed) && { opacity: !faixa ? 0.4 : 0.85 }]}>
            {metal ? (
              // O metal polido (9/12, a M1 de docs/discover-metal-e-abas-maquete.html): o
              // metal do play por baixo; o que já tocou fica polido, mais claro, e à frente
              // vai um fio de luz. A luz é o estado: aos 15 s o botão está todo aceso. O
              // gradiente é vertical, por isso escalar na horizontal não o deforma; e o fio
              // brilha por um degradê, sem sombra (uma sombra a andar redesenha-se).
              <>
                <LinearGradient pointerEvents="none" colors={CORES_DO_METAL} locations={PARAGENS_DO_METAL} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
                <Animated.View pointerEvents="none" style={[styles.encheDoPlay, styles.encheDeMetal, { transform: [{ scaleX: enche }] }]}>
                  <LinearGradient colors={METAL_POLIDO} locations={PARAGENS_DO_METAL} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
                </Animated.View>
                {/* Sem recortes (9/12, o João, de um print: "olha os recortes mal feitos"): o
                    brilho, a aura do fio e as arestas vão de ponta a ponta e é a pílula que
                    os corta, pela curva dela; nada acaba a direito lá dentro. */}
                <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.34)', 'rgba(255,255,255,0)']} style={styles.brilhoDoMetal} />
                <Animated.View pointerEvents="none" style={[styles.fio, fio]}>
                  <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.5)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
                  <LinearGradient colors={['rgba(255,255,255,0)', '#fff', '#fff', 'rgba(255,255,255,0)']} locations={[0, 0.3, 0.7, 1]} style={styles.fioDentro} />
                </Animated.View>
                <LinearGradient pointerEvents="none" colors={ARESTA_DE_CIMA} locations={PARAGENS_DA_ARESTA} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.arestaDeCima} />
                <LinearGradient pointerEvents="none" colors={ARESTA_DE_BAIXO} locations={PARAGENS_DA_ARESTA} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.arestaDeBaixo} />
              </>
            ) : (
              <Animated.View pointerEvents="none" style={[styles.encheDoPlay, { transform: [{ scaleX: enche }] }]} />
            )}
            <Ionicons name="play" size={16} color={metal ? COR_DO_ICONE_NO_METAL : NO_BRANCO} />
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.textoDaInteira, metal && { color: COR_DO_ICONE_NO_METAL }]}>Play song</Text>
            {comContagem ? <Contagem ate={ate} aPreparar={aFrente && minha && ate == null} metal={metal} /> : null}
          </Pressable>
        </View>

        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.orla]} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.escuro, { opacity: estilo.escuro }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colors.bg },
  veuDoFundo: { backgroundColor: 'rgba(6,6,8,0.6)' },
  abas: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  filaDasAbas: { flexDirection: 'row', gap: 30 },
  aba: { fontSize: 17, lineHeight: 21, fontWeight: '600', letterSpacing: -0.2, color: '#fff', paddingTop: 6, paddingBottom: 10 },
  cartao: {
    position: 'absolute', borderRadius: RAIO_DO_CARTAO, borderCurve: 'continuous', backgroundColor: SUPERFICIE,
    shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 30, shadowOffset: { width: 0, height: 24 },
  },
  // Sem a luz à volta, os cantos podem ser os contínuos do iOS.
  dentroDoCartao: { flex: 1, borderRadius: RAIO_DO_CARTAO, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: SUPERFICIE, padding: PAD },
  orla: { borderRadius: RAIO_DO_CARTAO, borderCurve: 'continuous', borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)' },
  escuro: { backgroundColor: '#000' },
  capa: { alignSelf: 'center', borderRadius: RAIO_DA_CAPA, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  orlaDaCapa: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: RAIO_DA_CAPA, borderCurve: 'continuous', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  semCapa: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh },
  coracao: { position: 'absolute', width: 110, height: 110, alignItems: 'center', justifyContent: 'center' },
  sombraDoCoracao: { textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 14, textShadowOffset: { width: 0, height: 4 } },
  corpo: { flex: 1, marginTop: 22, minHeight: 0 },
  corpoSemLetra: { justifyContent: 'center', marginTop: 0 },
  titulo: { fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  convidado: { color: 'rgba(255,255,255,0.55)', fontWeight: '600' },
  /** O lugar do nome enquanto o disco de um álbum se lê: a mesma altura, sem nome trocado. */
  tituloALer: { height: 31, justifyContent: 'center' },
  barraDoTitulo: { height: 18, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.12)' },
  roda: {
    position: 'absolute', alignSelf: 'center', width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)',
  },
  sub: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, minWidth: 0 },
  artista: { flexShrink: 1, fontSize: 17, lineHeight: 22, fontWeight: '500', color: 'rgba(255,255,255,0.62)' },
  ponto: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: 'rgba(255,255,255,0.4)' },
  porque: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  circuloDoPorque: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  textoDoPorque: { flexShrink: 1, fontSize: 15, lineHeight: 20, fontWeight: '500', color: 'rgba(255,255,255,0.5)' },
  verso: { flex: 1, marginTop: 18, overflow: 'hidden' },
  textoDoVerso: { fontSize: 22, lineHeight: 30, fontWeight: '600', color: '#fff', marginBottom: 10 },
  colunaDoVerso: { position: 'absolute', left: 0, right: 0, top: 0 },
  botoes: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  icone: { width: LARGURA_DO_ICONE, height: 52, alignItems: 'center', justifyContent: 'center' },
  inteira: {
    flex: 1, minWidth: 0, marginLeft: 8, flexDirection: 'row', alignItems: 'center', gap: 8, height: 52, paddingHorizontal: 14,
    borderRadius: 26, borderCurve: 'continuous', backgroundColor: '#fff', overflow: 'hidden',
  },
  encheDoPlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(6,6,8,0.11)', transformOrigin: 'left' },
  inteiraDeMetal: { backgroundColor: CORES_DO_METAL[1] },
  encheDeMetal: { backgroundColor: 'transparent' },
  brilhoDoMetal: { position: 'absolute', left: 0, right: 0, top: 0, height: '50%' },
  fio: { position: 'absolute', left: 0, top: 0, bottom: 0, width: LARGURA_DO_FIO },
  fioDentro: { position: 'absolute', left: LARGURA_DO_FIO / 2 - 1, top: 6, bottom: 6, width: 2, borderRadius: 1 },
  arestaDeCima: { position: 'absolute', left: 0, right: 0, top: 0, height: StyleSheet.hairlineWidth * 3 },
  arestaDeBaixo: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth * 3 },
  textoDaInteira: { flexShrink: 1, fontSize: 17, fontWeight: '600', color: NO_BRANCO },
  contagem: { marginLeft: 'auto', minWidth: 30, fontSize: 13, fontWeight: '600', color: 'rgba(6,6,8,0.5)', textAlign: 'right', fontVariant: ['tabular-nums'] },
});
