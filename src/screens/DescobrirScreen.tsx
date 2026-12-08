import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused, useScrollToTop } from '@react-navigation/native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, AppState, Easing, FlatList, Pressable, StyleSheet, Text, View,
  type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddToPlaylistSheet } from '../components/AddToPlaylistSheet';
import { EmptyState } from '../components/EmptyState';
import { ShareFriendSheet } from '../components/ShareFriendSheet';
import { musicaDoAmigo } from '../lib/amigosNaLateral';
import { artistaPrincipal, chaveDeArtista, displayArtist, tituloDaFaixa } from '../lib/artistName';
import { avisarFeito } from '../lib/avisoDeRemocao';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { contextoDaPrateleira } from '../lib/contextoDaDescoberta';
import {
  ABAS_DO_FEED, acabouPorSi, cartasDoNovo, cartasDosAmigos, cartasParaTi, faixaDaCarta,
  type AbaDoFeed, type CartaDoFeed, type MusicaDeAmigo,
} from '../lib/feedDescobrir';
import { alternarGuardada } from '../lib/guardarFaixa';
import { hapticSelection } from '../lib/haptics';
import { useDestinos } from '../navigation/destinos';
import { generoDaFaixa } from '../state/catalogoDeFaixas';
import { useAlturaDosSeparadores } from '../state/doca';
import { chaveDoArtistaPrincipal, faixasDoLancamento } from '../state/lancamentosNoRadio';
import { useNovosLancamentos } from '../state/novosLancamentos';
import { usePlayer } from '../state/player';
import { useRecomendacoes } from '../state/recomendacoes';
import { ouvirRefrao, pararRefrao, temRefrao, useRefrao } from '../state/refrao';
import { savedKey, useSaved } from '../state/saved';
import { useSocial } from '../state/social';
import { useTheme } from '../state/theme';
import { colors, ESCALA_MAXIMA, MINI_PLAYER_HEIGHT, radii, spacing } from '../theme';
import type { Track } from '../types';

const NOMES = { titulo: (t: Track) => tituloDaFaixa(t), artista: (t: Track) => displayArtist(t) };
/** A largura do trilho dos botões, à direita da capa. */
const TRILHO = 56;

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
 * O Discover (8/12, a variante A de `docs/sem-artists-maquete.html`): o separador
 * que ficou no lugar dos Artists (os artistas passaram para a Library). Uma música
 * de cada vez, no ecrã todo, a tocar a partir do refrão; desliza-se para cima e
 * entra a seguinte, e no fim dos 15 s passa sozinha. Cada carta diz porque está
 * ali. As cartas montam-se em `lib/feedDescobrir.ts`, sem pedidos.
 *
 * Quem toca é a pré-escuta do refrão (`state/refrao.ts`, a de 25/10): a música que
 * estava a tocar fica mais baixa por baixo, e "Play the whole song" passa a carta
 * para o leitor (a pré-escuta pára sozinha quando a música muda). Só soa com o
 * separador à frente e a app aberta.
 */
export function DescobrirScreen() {
  const insets = useSafeAreaInsets();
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
      for (const a of amigos) {
        const m = a.status === 'accepted' ? musicaDoAmigo(a) : null;
        if (m) aOuvir.push({ friendId: a.friendId, nome: a.name || a.username, musica: m });
      }
      novas = cartasDosAmigos(aOuvir, NOMES);
    }
    if (novas.length) fixas.set(aba, novas);
    return novas;
  }, [aba, descobrir, raros, dosAmigos, lancamentos, amigos, revisao, fixas]);

  // As músicas de um lançamento: só da carta à frente, uma ida ao YouTube Music
  // por disco (guardada na sessão, `faixasDoLancamento`).
  const [resolvidas, setResolvidas] = useState<Map<string, Track | null>>(new Map());
  const carta = cartas[indice] ?? null;
  const faixaDe = useCallback((c: CartaDoFeed | null): Track | null => (c ? c.faixa ?? resolvidas.get(c.chave) ?? null : null), [resolvidas]);
  const faixa = faixaDe(carta);
  useEffect(() => {
    const l = carta?.lancamento;
    if (!l || !focado || resolvidas.has(carta.chave)) return;
    const chave = carta.chave;
    void faixasDoLancamento(l).then((fs) => {
      setResolvidas((m) => new Map(m).set(chave, faixaDaCarta(fs, l.chave, chaveDoArtistaPrincipal)));
    });
  }, [carta, focado, resolvidas]);

  // A pré-escuta da carta à frente: só com o separador à frente e a app aberta.
  const doFeed = useRef<string | null>(null);
  useEffect(() => {
    if (!focado || !ativa || calada || !faixa || !temRefrao(faixa)) return;
    if (useRefrao.getState().faixa?.sourceId === faixa.sourceId) return;
    doFeed.current = faixa.sourceId;
    ouvirRefrao(faixa);
  }, [focado, ativa, calada, faixa]);
  // Sair do separador (ou esconder a app) cala a do feed; a de outro sítio fica.
  useEffect(() => {
    if (focado && ativa) return;
    const f = useRefrao.getState().faixa;
    if (f && f.sourceId === doFeed.current) pararRefrao();
  }, [focado, ativa]);
  useEffect(() => () => {
    const f = useRefrao.getState().faixa;
    if (f && f.sourceId === doFeed.current) pararRefrao();
  }, []);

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

  const vazio = aba === 'paraTi'
    ? { icon: 'compass-outline' as const, title: 'Nothing new yet', subtitle: 'Play a few songs and new music for you shows up here.' }
    : aba === 'novo'
      ? { icon: 'disc-outline' as const, title: 'No new releases yet', subtitle: 'New songs from the artists you play show up here.' }
      : { icon: 'people-outline' as const, title: 'No friends listening right now', subtitle: 'When a friend plays something, it shows up here.' };

  return (
    <View style={styles.raiz} onLayout={(e: LayoutChangeEvent) => setAltura(Math.round(e.nativeEvent.layout.height))}>
      {cartas.length === 0 ? (
        <View style={{ flex: 1, paddingTop: emCima, justifyContent: 'center' }}><EmptyState {...vazio} /></View>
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
              emCima={emCima}
              embaixo={embaixo}
              aFrente={index === indice && focado}
              primeira={index === 0}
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
            {a.id === aba ? <View style={[styles.risca, { backgroundColor: colors.text }]} /> : null}
          </Pressable>
        ))}
      </View>

      <AddToPlaylistSheet visible={!!paraPlaylist} track={paraPlaylist} onClose={() => setParaPlaylist(null)} />
      <ShareFriendSheet visible={!!aPartilhar} itemType="track" item={aPartilhar} onClose={() => setAPartilhar(null)} />
    </View>
  );
}

function Carta({
  carta, faixa, altura, emCima, embaixo, aFrente, primeira, cor,
  aoTocarNaCapa, aoTocarInteira, aoArtista, aoGuardar, aoPlaylist, aoFila, aoPartilhar,
}: {
  carta: CartaDoFeed; faixa: Track | null; altura: number; emCima: number; embaixo: number;
  aFrente: boolean; primeira: boolean; cor: string;
  aoTocarNaCapa: () => void; aoTocarInteira: () => void; aoArtista: () => void;
  aoGuardar: (t: Track) => void; aoPlaylist: (t: Track) => void; aoFila: (t: Track) => void; aoPartilhar: (t: Track) => void;
}) {
  const capa = carta.capa ? capaParaLista(carta.capa) : faixa?.source === 'youtube' ? `https://i.ytimg.com/vi/${faixa.sourceId}/hqdefault.jpg` : null;
  const guardada = useSaved((s) => (faixa ? s.keys.has(savedKey(faixa)) : false));
  const minha = useRefrao((s) => !!faixa && s.faixa?.sourceId === faixa.sourceId);
  const ate = useRefrao((s) => (faixa && s.faixa?.sourceId === faixa.sourceId ? s.ate : null));
  const lado = Math.max(160, Math.min(340, altura - emCima - embaixo - 250));

  // A barra do refrão: dos 15 s ao fim, por um prazo absoluto (o `ate` da pré-escuta).
  const enche = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    enche.stopAnimation();
    if (ate == null) { enche.setValue(0); return; }
    const total = 15_000;
    const falta = Math.max(0, ate - Date.now());
    enche.setValue(1 - falta / total);
    Animated.timing(enche, { toValue: 1, duration: falta, easing: Easing.linear, useNativeDriver: true }).start();
  }, [ate, enche]);

  const botao = (icone: keyof typeof Ionicons.glyphMap, rotulo: string, aoTocar: (() => void) | undefined, on = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} disabled={!aoTocar} hitSlop={6} onPress={aoTocar}
      style={({ pressed }) => [styles.botao, (pressed || !aoTocar) && { opacity: !aoTocar ? 0.35 : 0.6 }]}>
      <Ionicons name={icone} size={26} color={on ? cor : colors.text} />
      <Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.rotuloDoBotao}>{rotulo}</Text>
    </Pressable>
  );

  return (
    <View style={{ height: altura, overflow: 'hidden' }}>
      {capa ? <Image source={{ uri: capa }} contentFit="cover" blurRadius={40} style={StyleSheet.absoluteFill} /> : null}
      <View style={[StyleSheet.absoluteFill, styles.veu]} />
      <LinearGradient colors={['transparent', colors.bg]} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />

      <View style={[styles.miolo, { paddingTop: emCima, paddingBottom: embaixo }]}>
        <Pressable onPress={aoTocarNaCapa} accessibilityRole="button"
          accessibilityLabel={minha ? 'Stop chorus preview' : 'Play chorus preview'}
          style={[styles.capa, { width: lado, height: lado }]}>
          {capa ? <Image source={{ uri: capa }} contentFit="cover" transition={150} style={StyleSheet.absoluteFill} />
            : <View style={[StyleSheet.absoluteFill, styles.semCapa]}><Ionicons name="musical-notes" size={48} color={colors.textTertiary} /></View>}
        </Pressable>

        <View style={styles.baixo}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.porque}>
              <View style={[styles.pontoDoPorque, { backgroundColor: cor }]} />
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.textoDoPorque}>{carta.porque}</Text>
            </View>
            <Text numberOfLines={2} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.titulo}>{faixa && carta.lancamento ? tituloDaFaixa(faixa) : carta.titulo}</Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} onPress={aoArtista} style={styles.artista}>{carta.artista}</Text>

            <View style={styles.refrao}>
              <Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.rotuloDoRefrao}>CHORUS</Text>
              <View style={styles.trilhoDoRefrao}>
                <Animated.View style={[styles.encheRefrao, { backgroundColor: cor, transform: [{ scaleX: enche }] }]} />
              </View>
              {aFrente && minha && ate == null ? <ActivityIndicator size="small" color={colors.textSecondary} /> : null}
            </View>

            <Pressable onPress={faixa ? aoTocarInteira : undefined} disabled={!faixa} accessibilityRole="button"
              style={({ pressed }) => [styles.inteira, (!faixa || pressed) && { opacity: !faixa ? 0.4 : 0.8 }]}>
              <Ionicons name="play" size={16} color={colors.bg} />
              <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.textoDaInteira}>Play the whole song</Text>
            </Pressable>
            {primeira ? <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.dica}>Swipe up for the next one</Text> : null}
          </View>

          <View style={styles.trilho}>
            {botao(guardada ? 'heart' : 'heart-outline', 'Save', faixa ? () => aoGuardar(faixa) : undefined, guardada)}
            {botao('add-circle-outline', 'Playlist', faixa ? () => aoPlaylist(faixa) : undefined)}
            {botao('list', 'Queue', faixa ? () => aoFila(faixa) : undefined)}
            {botao('paper-plane-outline', 'Share', faixa ? () => aoPartilhar(faixa) : undefined)}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colors.bg },
  abas: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', justifyContent: 'center', gap: spacing.xl },
  aba: { fontSize: 16, fontWeight: '600', color: 'rgba(233,234,238,0.6)', paddingVertical: 6 },
  abaEscolhida: { color: colors.text, fontWeight: '700' },
  risca: { height: 2, borderRadius: 1, marginHorizontal: 6 },
  veu: { backgroundColor: 'rgba(6,6,8,0.55)' },
  miolo: { flex: 1, paddingHorizontal: spacing.xl, justifyContent: 'center', gap: spacing.xl },
  capa: {
    alignSelf: 'center', borderRadius: radii.md, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceHigh,
  },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  baixo: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  porque: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  pontoDoPorque: { width: 6, height: 6, borderRadius: 3 },
  textoDoPorque: { fontSize: 13, color: colors.textSecondary, flexShrink: 1 },
  titulo: { fontSize: 24, fontWeight: '800', letterSpacing: -0.3, color: colors.text },
  artista: { fontSize: 16, color: colors.textSecondary, marginTop: 2 },
  refrao: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, minHeight: 20 },
  rotuloDoRefrao: { fontSize: 11, fontWeight: '700', letterSpacing: 1, color: colors.textTertiary },
  trilhoDoRefrao: { flex: 1, height: 3, borderRadius: 1.5, backgroundColor: 'rgba(233,234,238,0.16)', overflow: 'hidden' },
  // A barra enche a partir da esquerda: a origem do `scaleX` é o centro, por isso
  // ocupa o dobro da largura e começa a meio fora.
  encheRefrao: { position: 'absolute', left: '-100%', width: '200%', top: 0, bottom: 0 },
  inteira: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, marginTop: spacing.md,
    paddingHorizontal: 16, height: 38, borderRadius: 19, backgroundColor: colors.text,
  },
  textoDaInteira: { fontSize: 14, fontWeight: '700', color: colors.bg },
  dica: { fontSize: 12, color: colors.textTertiary, marginTop: spacing.sm },
  trilho: { width: TRILHO, alignItems: 'center', gap: spacing.lg },
  botao: { alignItems: 'center', gap: 2 },
  rotuloDoBotao: { fontSize: 11, color: colors.textSecondary },
});
