import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused, useScrollToTop } from '@react-navigation/native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator, Animated, AppState, Easing, FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View,
  type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchLyrics } from '../api/lyrics';
import { AddToPlaylistSheet } from '../components/AddToPlaylistSheet';
import { EmptyState } from '../components/EmptyState';
import { FriendAvatar } from '../components/FriendAvatar';
import { DiscoDePlay } from '../components/PlayDeMetal';
import { ShareFriendSheet } from '../components/ShareFriendSheet';
import { musicaDoAmigo } from '../lib/amigosNaLateral';
import { artistaPrincipal, chaveDeArtista, displayArtist, tituloDaFaixa } from '../lib/artistName';
import { avisarFeito } from '../lib/avisoDeRemocao';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { capaQuadradaGrande } from '../lib/capaGrande';
import { contextoDaPrateleira } from '../lib/contextoDaDescoberta';
import {
  ABAS_DO_FEED, acabouPorSi, cartasDoNovo, cartasDosAmigos, cartasParaTi, faixaDaCarta, posicaoDoRefraoMs, textoDaContagem,
  type AbaDoFeed, type CartaDoFeed, type MusicaDeAmigo, type TipoDaCarta,
} from '../lib/feedDescobrir';
import { alternarGuardada } from '../lib/guardarFaixa';
import { hapticSelection } from '../lib/haptics';
import { estadoDaLetraSobACapa } from '../lib/letraSobACapa';
import { lyricsIdentity } from '../lib/lyricsMatch';
import type { LyricLine } from '../lib/lyricsParser';
import { PRE_ESCUTA_S } from '../lib/refrao';
import { useDestinos } from '../navigation/destinos';
import { generoDaFaixa } from '../state/catalogoDeFaixas';
import { capaGrande, ouvirCapasGrandes, preCarregarCapasGrandes } from '../state/capasGrandes';
import { useAlturaDosSeparadores } from '../state/doca';
import { pedirFluidez } from '../state/fluidez';
import { chaveDoArtistaPrincipal, faixasDoLancamento } from '../state/lancamentosNoRadio';
import { useNovosLancamentos } from '../state/novosLancamentos';
import { lerOuvidasDosAmigos, useOuvidasDosAmigos } from '../state/ouvidasDosAmigos';
import { usePlayer } from '../state/player';
import { useRecomendacoes } from '../state/recomendacoes';
import { ouvirRefrao, pararRefrao, prepararRefrao, temRefrao, useRefrao } from '../state/refrao';
import { savedKey, useSaved } from '../state/saved';
import { useSocial } from '../state/social';
import { useTheme } from '../state/theme';
import { colors, ESCALA_MAXIMA, MINI_PLAYER_HEIGHT, spacing } from '../theme';
import type { Track } from '../types';

const NOMES = { titulo: (t: Track) => tituloDaFaixa(t), artista: (t: Track) => displayArtist(t) };

// As medidas da maquete (`docs/sem-artists-maquete.html`, a variante A, num ecrã de 393).
/** A margem da esquerda: a capa, a pílula, o nome, o verso, a barra e o botão. */
const MARGEM = 24;
/** A coluna dos botões, à direita da capa, e o que fica até à borda. */
const TRILHO = 56;
const MARGEM_DO_TRILHO = 14;
/** Cada botão do trilho: o círculo, o rótulo por baixo e o que os separa. */
const BOTAO = 48;
const ITEM_DO_TRILHO = BOTAO + 4 + 14;
/** Entre as abas e a capa. */
const ACIMA_DA_CAPA = 28;
/**
 * O que vem por baixo da capa, de cima a baixo: a pílula do porquê (22 + 28), o
 * nome e o artista (14 + 53), o verso (12 + 46), a folga mínima (12), a barra do
 * refrão (20), o botão (14 + 50) e a dica (12 + 16).
 */
const ABAIXO_DA_CAPA = 299;
/** O verso guarda sempre duas linhas: a letra a chegar não empurra nada. */
const ALTURA_DO_VERSO = 46;

const ICONE_DO_PORQUE: Record<TipoDaCarta, keyof typeof Ionicons.glyphMap> = {
  descobrir: 'sparkles', amigos: 'people', raros: 'diamond', novo: 'disc', amigo: 'person',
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

/**
 * O Discover (8/12, a variante A de `docs/sem-artists-maquete.html`): o separador
 * que ficou no lugar dos Artists (os artistas passaram para a Library). Uma música
 * de cada vez, no ecrã todo, a tocar a partir do refrão; desliza-se para cima e
 * entra a seguinte, e no fim dos 15 s passa sozinha. Cada carta diz porque está
 * ali. As cartas montam-se em `lib/feedDescobrir.ts`, sem pedidos.
 *
 * Quem toca é a pré-escuta do refrão (`state/refrao.ts`, a de 25/10): a música que
 * estava a tocar fica mais baixa por baixo, e "Play the whole song" passa a carta
 * para o leitor (a pré-escuta pára sozinha quando a música muda). Só soa com o
 * separador à frente e a app aberta. A carta seguinte vem preparada
 * (`prepararRefrao`), para o som entrar logo ao deslizar.
 */
export function DescobrirScreen() {
  const insets = useSafeAreaInsets();
  const { width: largura } = useWindowDimensions();
  const separadores = useAlturaDosSeparadores();
  const comMini = usePlayer((s) => !!s.current);
  const tocarMusica = usePlayer((s) => s.tocarMusica);
  const addToQueue = usePlayer((s) => s.addToQueue);
  const cor = useTheme((s) => (usePlayer.getState().expanded ? s.destino : s.theme).color);
  const { irPara } = useDestinos();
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
  const lista = useRef<FlatList<CartaDoFeed>>(null);
  useScrollToTop(lista);

  const descobrir = useRecomendacoes((s) => s.descobrir);
  const raros = useRecomendacoes((s) => s.nuncaLancado);
  const dosAmigos = useRecomendacoes((s) => s.amigos);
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
  const [revisao, setRevisao] = useState(0);
  const cartas = useMemo(() => {
    void revisao;
    const ja = fixas.get(aba);
    if (ja?.length) return ja;
    let novas: CartaDoFeed[];
    if (aba === 'paraTi') {
      const guardadas = useSaved.getState().keys;
      novas = cartasParaTi({ descobrir, amigos: dosAmigos, raros }, NOMES, {
        generoDe: generoDaFaixa,
        artistaDe: (t) => chaveDeArtista(artistaPrincipal(displayArtist(t))),
        guardada: (t) => guardadas.has(savedKey(t)),
      });
    }
    else if (aba === 'novo') novas = cartasDoNovo(lancamentos);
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
      if (!ouvidasLidas) return novas;
    }
    if (novas.length) fixas.set(aba, novas);
    return novas;
  }, [aba, descobrir, raros, dosAmigos, lancamentos, aceites, ouvidas, ouvidasLidas, revisao, fixas]);

  // As recentes dos amigos: só com a aba Friends à frente (e parada), guardadas 15 min.
  useEffect(() => {
    if (aba !== 'amigos' || !assente) return;
    void lerOuvidasDosAmigos(aceites.map((a) => ({ friendId: a.friendId, nome: a.name || a.username, avatarUrl: a.avatarUrl })));
  }, [aba, assente, aceites]);

  // As músicas de um lançamento: só da carta à frente e da seguinte (a preparada),
  // uma ida ao YouTube Music por disco (guardada na sessão, `faixasDoLancamento`).
  const [resolvidas, setResolvidas] = useState<Map<string, Track | null>>(new Map());
  const aLer = useRef(new Set<string>()).current;
  const carta = cartas[indice] ?? null;
  const cartaSeguinte = cartas[indice + 1] ?? null;
  const faixaDe = useCallback((c: CartaDoFeed | null): Track | null => (c ? c.faixa ?? resolvidas.get(c.chave) ?? null : null), [resolvidas]);
  const faixa = faixaDe(carta);
  const faixaSeguinte = faixaDe(cartaSeguinte);
  const lerLancamento = useCallback((c: CartaDoFeed | null) => {
    const l = c?.lancamento;
    if (!l || resolvidas.has(c.chave) || aLer.has(c.chave)) return;
    const chave = c.chave;
    aLer.add(chave);
    void faixasDoLancamento(l).then((fs) => {
      setResolvidas((m) => new Map(m).set(chave, faixaDaCarta(fs, l.chave, chaveDoArtistaPrincipal)));
    }).catch(() => {}).finally(() => aLer.delete(chave));
  }, [resolvidas, aLer]);
  useEffect(() => {
    const l = carta?.lancamento;
    if (!l || !assente || resolvidas.has(carta.chave)) return;
    lerLancamento(carta);
  }, [carta, assente, resolvidas, lerLancamento]);

  // As capas grandes (8/12, o João: "não está em HD"): a da frente e a seguinte, as
  // mesmas do leitor (1280 px, `state/capasGrandes`). Até chegarem, a pequena.
  useEffect(() => {
    if (!focado) return;
    const doVideo = (c: CartaDoFeed | null, f: Track | null) => (f?.source === 'youtube' && !capaQuadradaGrande(c?.capa) ? [f] : []);
    preCarregarCapasGrandes([...doVideo(carta, faixa), ...doVideo(cartaSeguinte, faixaSeguinte)]);
  }, [focado, carta, faixa, cartaSeguinte, faixaSeguinte]);

  // A pré-escuta da carta à frente: só com o separador parado à frente e a app aberta.
  const doFeed = useRef<string | null>(null);
  useEffect(() => {
    if (!assente || calada || !faixa || !temRefrao(faixa)) return;
    if (useRefrao.getState().faixa?.sourceId === faixa.sourceId) return;
    doFeed.current = faixa.sourceId;
    ouvirRefrao(faixa);
  }, [assente, calada, faixa]);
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

  const irParaCarta = useCallback((i: number) => {
    if (i < 0 || i >= cartas.length || !altura) return;
    lista.current?.scrollToOffset({ offset: i * altura, animated: true });
    setIndice(i);
    setCalada(false);
  }, [cartas.length, altura]);
  // No fim dos 15 s, a seguinte (só quando acabou por si: ver `acabouPorSi`).
  const seguinte = useRef(() => {});
  seguinte.current = () => irParaCarta(indice + 1);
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
    hapticSelection();
    if (a === aba) fixas.delete(a);
    const f = useRefrao.getState().faixa;
    if (f && f.sourceId === doFeed.current) pararRefrao();
    setAba(a);
    setIndice(0);
    setCalada(false);
    setRevisao((r) => r + 1);
    lista.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const aoAssentar = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!altura) return;
    const i = Math.round(e.nativeEvent.contentOffset.y / altura);
    if (i !== indice) { setIndice(i); setCalada(false); }
  };

  const embaixo = separadores + insets.bottom + (comMini ? MINI_PLAYER_HEIGHT : 0) + spacing.lg;
  const emCima = insets.top + 52;
  // A capa da maquete (290 num ecrã de 393), a encolher quando a altura não chega.
  const lado = Math.round(Math.max(160, Math.min(
    largura - MARGEM - TRILHO - MARGEM_DO_TRILHO - 8,
    altura - emCima - ACIMA_DA_CAPA - ABAIXO_DA_CAPA - embaixo,
  )));

  const vazio = aba === 'paraTi'
    ? { icon: 'compass-outline' as const, title: 'Nothing new yet', subtitle: 'Play a few songs and new music for you shows up here.' }
    : aba === 'novo'
      ? { icon: 'disc-outline' as const, title: 'No new releases yet', subtitle: 'New songs from the artists you play show up here.' }
      : aceites.length === 0
        ? { icon: 'people-outline' as const, title: 'No friends yet', subtitle: 'Add friends to see what they play.', acoes: [{ rotulo: 'Find friends', aoTocar: () => irPara({ tipo: 'social' }) }] }
        : { icon: 'people-outline' as const, title: 'Nothing from your friends yet', subtitle: 'Songs your friends play show up here.' };
  // A ler as recentes dos amigos pela primeira vez: nada, em vez de um vazio que não é verdade.
  const aCarregar = aba === 'amigos' && cartas.length === 0 && !ouvidasLidas && (aLerOuvidas || aceites.length > 0);

  return (
    <View style={styles.raiz} onLayout={(e: LayoutChangeEvent) => setAltura(Math.round(e.nativeEvent.layout.height))}>
      {cartas.length === 0 ? (
        <View style={{ flex: 1, paddingTop: emCima, justifyContent: 'center' }}>
          {aCarregar ? <ActivityIndicator color={colors.textTertiary} /> : <EmptyState {...vazio} />}
        </View>
      ) : altura > 0 ? (
        <FlatList
          ref={lista}
          data={cartas}
          keyExtractor={(c) => c.chave}
          pagingEnabled
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, i) => ({ length: altura, offset: altura * i, index: i })}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          windowSize={3}
          onMomentumScrollEnd={aoAssentar}
          renderItem={({ item, index }) => (
            <Carta
              carta={item}
              faixa={faixaDe(item)}
              altura={altura}
              lado={lado}
              emCima={emCima}
              embaixo={embaixo}
              aFrente={index === indice && focado}
              cor={cor}
              aoTocarNaCapa={() => {
                const f = faixaDe(item);
                if (!f) return;
                hapticSelection();
                const soa = useRefrao.getState().faixa?.sourceId === f.sourceId;
                if (soa) { setCalada(true); pararRefrao(); } else { setCalada(false); doFeed.current = f.sourceId; ouvirRefrao(f); }
              }}
              aoTocarInteira={() => {
                const f = faixaDe(item);
                if (!f) return;
                hapticSelection();
                void tocarMusica(f, [f], false, contextoDaPrateleira(item.lancamento ? 'nuncaLancado' : 'descobrir'));
              }}
              aoArtista={() => irPara({ tipo: 'artista', nome: item.artista })}
              aoGuardar={(f) => { hapticSelection(); void alternarGuardada(f).catch(() => {}); }}
              aoPlaylist={setParaPlaylist}
              aoFila={(f) => { hapticSelection(); addToQueue(f); avisarFeito('Added to queue', tituloDaFaixa(f)); }}
              aoPartilhar={setAPartilhar}
            />
          )}
        />
      ) : null}

      {/* As abas por cima do feed, como no topo de um vídeo. */}
      <View pointerEvents="box-none" style={[styles.abas, { paddingTop: insets.top + spacing.sm }]}>
        {ABAS_DO_FEED.map((a) => (
          <Pressable key={a.id} hitSlop={8} accessibilityRole="tab" accessibilityState={{ selected: a.id === aba }}
            onPress={() => escolherAba(a.id)}>
            <Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.aba, a.id === aba && styles.abaEscolhida]}>{a.rotulo}</Text>
            {a.id === aba ? <View style={styles.risca} /> : null}
          </Pressable>
        ))}
      </View>

      <AddToPlaylistSheet visible={!!paraPlaylist} track={paraPlaylist} onClose={() => setParaPlaylist(null)} />
      <ShareFriendSheet visible={!!aPartilhar} itemType="track" item={aPartilhar} onClose={() => setAPartilhar(null)} />
    </View>
  );
}

/** "0:15" ao lado da barra: só a carta que soa tem relógio. */
function Contagem({ ate, aPreparar }: { ate: number | null; aPreparar: boolean }) {
  const agora = useRelogio(ate != null);
  if (aPreparar) return <ActivityIndicator size="small" color={colors.textSecondary} style={styles.contagem} />;
  return <Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.contagem}>{textoDaContagem(ate, agora, PRE_ESCUTA_S)}</Text>;
}

/**
 * O verso da carta (a linha "verso" da maquete): a linha da letra que se canta no
 * refrão que está a soar. Só com letra sincronizada; o lugar fica, com ou sem ela.
 */
function Verso({ faixa, aFrente, inicioS, ate }: { faixa: Track | null; aFrente: boolean; inicioS: number | null; ate: number | null }) {
  const k = faixa ? savedKey(faixa) : null;
  const [linhas, setLinhas] = useState<LyricLine[] | null>(() => (k ? letrasDasCartas.get(k) ?? null : null));
  useEffect(() => {
    setLinhas(k ? letrasDasCartas.get(k) ?? null : null);
    if (!aFrente || !faixa || !k || letrasDasCartas.has(k)) return;
    let viva = true;
    void letraDaCarta(faixa).then((l) => { if (viva) setLinhas(l); });
    return () => { viva = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, aFrente]);
  const agora = useRelogio(!!linhas && ate != null);
  let texto: string | null = null;
  if (linhas && inicioS != null && ate != null) {
    const e = estadoDaLetraSobACapa(linhas, posicaoDoRefraoMs(inicioS, ate - PRE_ESCUTA_S * 1000, agora), 'uma');
    if (e.indice >= 0) texto = linhas[e.indice].text;
  }
  const acende = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    acende.stopAnimation();
    if (!texto) { acende.setValue(0); return; }
    acende.setValue(0);
    pedirFluidez(320);
    Animated.timing(acende, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [texto, acende]);
  return (
    <View style={styles.verso}>
      {texto ? (
        <Animated.Text numberOfLines={2} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.textoDoVerso, { opacity: acende }]}>{texto}</Animated.Text>
      ) : null}
    </View>
  );
}

function Carta({
  carta, faixa, altura, lado, emCima, embaixo, aFrente, cor,
  aoTocarNaCapa, aoTocarInteira, aoArtista, aoGuardar, aoPlaylist, aoFila, aoPartilhar,
}: {
  carta: CartaDoFeed; faixa: Track | null; altura: number; lado: number; emCima: number; embaixo: number;
  aFrente: boolean; cor: string;
  aoTocarNaCapa: () => void; aoTocarInteira: () => void; aoArtista: () => void;
  aoGuardar: (t: Track) => void; aoPlaylist: (t: Track) => void; aoFila: (t: Track) => void; aoPartilhar: (t: Track) => void;
}) {
  // A capa grande (8/12, o João: "não está em HD... deves ter usado a fonte errada"):
  // era a miniatura de 320 px das listas, esticada a ~290 pt. Um disco do YouTube
  // Music é quadrado e pede-se a 1080; um vídeo, a do leitor (1280 px, a pequena
  // enquanto não chega). O fundo desfocado fica com a pequena (`desfoqueLeve`).
  const quadrada = capaQuadradaGrande(carta.capa);
  const grande = useSyncExternalStore(ouvirCapasGrandes, () => (!quadrada && faixa?.source === 'youtube' ? capaGrande(faixa) : null));
  const pequena = carta.capa ? capaParaLista(carta.capa) : faixa?.source === 'youtube' ? `https://i.ytimg.com/vi/${faixa.sourceId}/mqdefault.jpg` : null;
  const capa = quadrada ?? grande ?? pequena;
  const guardada = useSaved((s) => (faixa ? s.keys.has(savedKey(faixa)) : false));
  const minha = useRefrao((s) => !!faixa && s.faixa?.sourceId === faixa.sourceId);
  const ate = useRefrao((s) => (faixa && s.faixa?.sourceId === faixa.sourceId ? s.ate : null));
  const inicioS = useRefrao((s) => (faixa && s.faixa?.sourceId === faixa.sourceId ? s.inicioS : null));

  // O trilho ao lado da capa, da altura dela; numa capa pequena (o mini leitor por
  // baixo) desce para o lado da pílula e do nome, que se afastam dele.
  const folgaDoTrilho = Math.max(6, Math.min(18, (lado - 10 - 4 * ITEM_DO_TRILHO) / 3));
  const passaDaCapa = 10 + 4 * ITEM_DO_TRILHO + 3 * folgaDoTrilho - lado > 18;

  // A barra do refrão: dos 15 s ao fim, por um prazo absoluto (o `ate` da pré-escuta).
  const enche = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    enche.stopAnimation();
    if (ate == null) { enche.setValue(0); return; }
    const total = PRE_ESCUTA_S * 1000;
    const falta = Math.max(0, ate - Date.now());
    enche.setValue(1 - falta / total);
    Animated.timing(enche, { toValue: 1, duration: falta, easing: Easing.linear, useNativeDriver: true }).start();
  }, [ate, enche]);

  const botao = (icone: keyof typeof Ionicons.glyphMap, rotulo: string, aoTocar: (() => void) | undefined, on = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} disabled={!aoTocar} hitSlop={4} onPress={aoTocar}
      style={({ pressed }) => [styles.itemDoTrilho, (pressed || !aoTocar) && { opacity: !aoTocar ? 0.35 : 0.6 }]}>
      <View style={styles.botao}><Ionicons name={icone} size={22} color={on ? cor : colors.text} /></View>
      <Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} numberOfLines={1} style={styles.rotuloDoBotao}>{rotulo}</Text>
    </Pressable>
  );

  const tipo = carta.tipo ?? 'descobrir';
  return (
    <View style={{ height: altura, overflow: 'hidden' }}>
      {/* A luz da capa por trás (o "bg" da maquete): a capa desfocada, apagada em
          cima e a fundir-se no preto por baixo do botão. */}
      {pequena ? <Image source={{ uri: pequena }} contentFit="cover" blurRadius={40} style={StyleSheet.absoluteFill} /> : null}
      <View style={[StyleSheet.absoluteFill, styles.veu]} />
      <LinearGradient colors={[colors.bg, 'rgba(6,6,8,0)']} locations={[0, 0.3]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(6,6,8,0)', colors.bg]} locations={[0.5, 0.86]} style={StyleSheet.absoluteFill} />

      <View style={{ flex: 1, paddingTop: emCima + ACIMA_DA_CAPA, paddingBottom: embaixo }}>
        <View style={styles.linhaDaCapa}>
          <View style={[styles.sombraDaCapa, { width: lado, height: lado }]}>
            <Pressable onPress={aoTocarNaCapa} accessibilityRole="button"
              accessibilityLabel={minha ? 'Stop chorus preview' : 'Play chorus preview'}
              style={[styles.capa, { width: lado, height: lado }]}>
              {capa ? <Image source={{ uri: capa }} contentFit="cover" transition={150} style={StyleSheet.absoluteFill} />
                : <View style={[StyleSheet.absoluteFill, styles.semCapa]}><Ionicons name="musical-notes" size={48} color={colors.textTertiary} /></View>}
            </Pressable>
          </View>
          <View style={[styles.trilho, { gap: folgaDoTrilho }]}>
            {botao(guardada ? 'heart' : 'heart-outline', 'Save', faixa ? () => aoGuardar(faixa) : undefined, guardada)}
            {botao('add', 'Playlist', faixa ? () => aoPlaylist(faixa) : undefined)}
            {botao('list', 'Queue', faixa ? () => aoFila(faixa) : undefined)}
            {botao('paper-plane-outline', 'Share', faixa ? () => aoPartilhar(faixa) : undefined)}
          </View>
        </View>

        <View style={[styles.texto, passaDaCapa && styles.textoAoLadoDoTrilho]}>
          <View style={styles.porque}>
            {tipo === 'amigo'
              ? <FriendAvatar avatarUrl={carta.avatar} name={carta.quem ?? carta.porque} size={20} />
              : <View style={[styles.circuloDoPorque, { backgroundColor: cor }]}><Ionicons name={ICONE_DO_PORQUE[tipo]} size={11} color={colors.bg} /></View>}
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.textoDoPorque}>{carta.porque}</Text>
          </View>
          <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.titulo}>{faixa && carta.lancamento ? tituloDaFaixa(faixa) : carta.titulo}</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} onPress={aoArtista} style={styles.artista}>{carta.artista}</Text>
        </View>
        <View style={[styles.texto, passaDaCapa && styles.textoAoLadoDoTrilho]}>
          <Verso faixa={faixa} aFrente={aFrente} inicioS={inicioS} ate={ate} />
        </View>

        <View style={{ flex: 1, minHeight: 12 }} />

        <View style={styles.texto}>
          <View style={styles.refrao}>
            <Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.rotuloDoRefrao}>CHORUS</Text>
            <View style={styles.trilhoDoRefrao}>
              <Animated.View style={[styles.encheRefrao, { transform: [{ scaleX: enche }] }]} />
            </View>
            <Contagem ate={ate} aPreparar={aFrente && minha && ate == null} />
          </View>

          <Pressable onPress={faixa ? aoTocarInteira : undefined} disabled={!faixa} accessibilityRole="button"
            style={({ pressed }) => [styles.inteira, (!faixa || pressed) && { opacity: !faixa ? 0.4 : 0.8 }]}>
            <DiscoDePlay lado={30} />
            <Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.textoDaInteira}>Play the whole song</Text>
          </Pressable>
          <Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.dica}>Swipe up for the next one</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colors.bg },
  abas: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', justifyContent: 'center', gap: 22 },
  aba: { fontSize: 16, fontWeight: '700', color: 'rgba(255,255,255,0.55)', paddingVertical: 6 },
  abaEscolhida: { color: '#fff' },
  risca: { height: 3, borderRadius: 1.5, marginHorizontal: '20%', marginTop: 1, backgroundColor: '#fff' },
  veu: { backgroundColor: 'rgba(6,6,8,0.5)' },
  linhaDaCapa: { flexDirection: 'row', alignItems: 'flex-start', paddingLeft: MARGEM, paddingRight: MARGEM_DO_TRILHO },
  sombraDaCapa: {
    borderRadius: 18, backgroundColor: colors.surfaceHigh,
    shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 30, shadowOffset: { width: 0, height: 24 },
  },
  capa: { borderRadius: 18, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  trilho: { width: TRILHO, marginLeft: 'auto', alignItems: 'center', paddingTop: 10 },
  itemDoTrilho: { alignItems: 'center', gap: 4, width: TRILHO },
  botao: {
    width: BOTAO, height: BOTAO, borderRadius: BOTAO / 2, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  rotuloDoBotao: { fontSize: 11, fontWeight: '500', color: colors.textSecondary },
  texto: { paddingHorizontal: MARGEM },
  textoAoLadoDoTrilho: { paddingRight: MARGEM_DO_TRILHO + TRILHO + 8 },
  porque: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 7, marginTop: 22,
    height: 28, borderRadius: 14, paddingLeft: 4, paddingRight: 12, backgroundColor: 'rgba(255,255,255,0.1)', maxWidth: '100%',
  },
  circuloDoPorque: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  textoDoPorque: { fontSize: 13, fontWeight: '600', color: 'rgba(233,234,238,0.92)', flexShrink: 1 },
  titulo: { fontSize: 26, lineHeight: 30, fontWeight: '800', letterSpacing: -0.3, color: colors.text, marginTop: 14 },
  artista: { fontSize: 17, fontWeight: '500', color: colors.textSecondary, marginTop: 2 },
  verso: { height: ALTURA_DO_VERSO, marginTop: 12, justifyContent: 'flex-start' },
  textoDoVerso: { fontSize: 17, lineHeight: 23, fontWeight: '700', color: 'rgba(255,255,255,0.9)' },
  refrao: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 20 },
  rotuloDoRefrao: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5, color: colors.textSecondary },
  trilhoDoRefrao: { flex: 1, height: 3, borderRadius: 1.5, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  // A barra enche a partir da esquerda: a origem do `scaleX` é o centro, por isso
  // ocupa o dobro da largura e começa a meio fora.
  encheRefrao: { position: 'absolute', left: '-100%', width: '200%', top: 0, bottom: 0, backgroundColor: '#fff' },
  contagem: { minWidth: 30, fontSize: 12, fontWeight: '600', letterSpacing: 0.5, color: colors.textSecondary, textAlign: 'right', fontVariant: ['tabular-nums'] },
  inteira: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 14,
    height: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.12)',
  },
  textoDaInteira: { fontSize: 15, fontWeight: '700', color: colors.text },
  dica: { fontSize: 12, fontWeight: '500', color: colors.textTertiary, textAlign: 'center', marginTop: 12 },
});
