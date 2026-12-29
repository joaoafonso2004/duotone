import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { Image } from 'expo-image';
import React, { useCallback, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tirarDaBiblioteca, tirarDoContinuar, useEstadoDoEpisodio } from '../hooks/usePodcast';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { hapticImpact, hapticSelection, ImpactFeedbackStyle } from '../lib/haptics';
import { menuDoEpisodioAContinuar, menuDoPodcast, type AcaoDoPodcast, type LinhaDoPodcast } from '../lib/menuDoPodcast';
import { textoDosNovos, type Podcast } from '../lib/podcasts';
import { useDestinos } from '../navigation/destinos';
import { useAlturaDosSeparadores } from '../state/doca';
import {
  aContinuar, atualizarSeguidos, continuarEpisodio, novosDoSeguido, podcastDoEpisodio, usePodcasts,
  type PodcastSeguido, type PosicaoDoEpisodio,
} from '../state/podcasts';
import { usePlayer } from '../state/player';
import { useTheme } from '../state/theme';
import { DiscoDePlay } from './PlayDeMetal';
import { colors, MINI_PLAYER_HEIGHT, radii, spacing, type } from '../theme';
import { EmptyState } from './EmptyState';
import { MenuFlutuante, type Ancora } from './MenuFlutuante';
import type { PlayerAction } from './PlayerActionsSheet';
import type { CabecalhoQueEncolhe } from './Screen';
import { useSemSalto } from './Revelar';

/**
 * A ficha Podcasts da Library do iPhone (9/12, a A de `docs/feedback-9-12-maquete.html`):
 * os podcasts seguidos, com "1 new episode" quando há episódios desde a última
 * visita, e por baixo o Continue listening (os começados e não acabados). Os
 * episódios novos leem-se ao abrir, no máximo uma vez por dia por podcast.
 */
export function PodcastsDaBiblioteca({ cab, topo }: { cab: CabecalhoQueEncolhe; topo?: React.RefObject<any> }) {
  const { irPara } = useDestinos();
  const insets = useSafeAreaInsets();
  const separadores = useAlturaDosSeparadores();
  const theme = useTheme((s) => s.porTras);
  const seguidos = usePodcasts((s) => s.seguidos);
  const feeds = usePodcasts((s) => s.feeds);
  const posicoes = usePodcasts((s) => s.posicoes);
  const continuar = aContinuar(posicoes);
  useFocusEffect(useCallback(() => { void atualizarSeguidos(); }, []));
  // Uma chave do que se desenha: a secção que chega e a linha que sai (ou volta com o Undo).
  useSemSalto(continuar.map((p) => p.episodioId).join(' '));
  // Tirar um podcast (ou o Undo) fecha e abre a linha, e o resto desliza.
  useSemSalto(seguidos.length);
  // O menu ao segurar (14/12, `lib/menuDoPodcast.ts`): abre junto da linha, e a ação
  // corre no `aoFechado`, com o menu já fora do ecrã.
  const linhas = useRef(new Map<string, View | null>());
  const [menu, setMenu] = useState<{ p: PodcastSeguido; ancora: Ancora } | null>(null);
  const escolha = useRef<{ id: AcaoDoPodcast; p: PodcastSeguido } | null>(null);
  const abrirMenu = (p: PodcastSeguido) => {
    const v = linhas.current.get(p.id);
    if (!v) return;
    hapticImpact(ImpactFeedbackStyle.Medium);
    v.measureInWindow((x, y, width, height) => { if (width > 0 && height > 0) setMenu({ p, ancora: { x, y, width, height } }); });
  };
  const accoes: PlayerAction[] = menuDoPodcast().map((l) => ({
    label: l.rotulo, icon: l.icone as any, destructive: l.perigo, inicioDeGrupo: l.inicioDeGrupo,
    onPress: () => { if (menu) escolha.current = { id: l.id, p: menu.p }; setMenu(null); },
  }));
  const fazer = (id: AcaoDoPodcast, p: PodcastSeguido) => {
    if (id === 'abrir') abrir(p);
    else tirarDaBiblioteca(p);
  };
  // O de um episódio do Continue listening (15/12): ir ao podcast e tirá-lo dali.
  const [menuDoEpisodio, setMenuDoEpisodio] = useState<{
    p: PosicaoDoEpisodio; podcast: Podcast | null; linhas: LinhaDoPodcast[]; ancora: Ancora;
  } | null>(null);
  const escolhaDoEpisodio = useRef<{ id: AcaoDoPodcast; p: PosicaoDoEpisodio; podcast: Podcast | null } | null>(null);
  const abrirMenuDoEpisodio = (p: PosicaoDoEpisodio, ancora: Ancora) => {
    const podcast = podcastDoEpisodio(p.episodioId);
    const c = usePlayer.getState().current;
    const linhas = menuDoEpisodioAContinuar({ temPodcast: !!podcast, noLeitor: c?.source === 'podcast' && c.sourceId === p.episodioId });
    if (!linhas.length) return;
    hapticImpact(ImpactFeedbackStyle.Medium);
    setMenuDoEpisodio({ p, podcast, linhas, ancora });
  };
  const accoesDoEpisodio: PlayerAction[] = (menuDoEpisodio?.linhas ?? []).map((l) => ({
    label: l.rotulo, icon: l.icone as any, destructive: l.perigo, inicioDeGrupo: l.inicioDeGrupo,
    onPress: () => {
      if (menuDoEpisodio) escolhaDoEpisodio.current = { id: l.id, p: menuDoEpisodio.p, podcast: menuDoEpisodio.podcast };
      setMenuDoEpisodio(null);
    },
  }));

  const abrir = (p: Podcast) => {
    hapticSelection();
    irPara({ tipo: 'podcast', id: p.id, titulo: p.titulo, autor: p.autor || null, capa: p.capa, feed: p.feed });
  };

  if (!seguidos.length && !continuar.length) {
    return <>
      <View style={{ height: cab.espaco }} />
      <EmptyState icon="mic-outline" title="Follow a podcast"
        subtitle="Search for one and tap Follow: it shows up here, with its new episodes." />
    </>;
  }
  return (<>
    <Animated.FlatList
      ref={topo}
      data={seguidos}
      keyExtractor={(p) => p.id}
      onScroll={cab.onScroll}
      scrollEventThrottle={cab.scrollEventThrottle}
      scrollIndicatorInsets={{ top: cab.espaco }}
      contentContainerStyle={{ paddingTop: cab.espaco + spacing.sm, paddingBottom: separadores + insets.bottom + MINI_PLAYER_HEIGHT + 32 }}
      renderItem={({ item }) => {
        const novos = textoDosNovos(novosDoSeguido(item, feeds));
        const uri = capaParaLista(item.capa);
        return (
          <View ref={(v) => { if (v) linhas.current.set(item.id, v); else linhas.current.delete(item.id); }} collapsable={false}>
            <Pressable onPress={() => abrir(item)} onLongPress={() => abrirMenu(item)}
              accessibilityRole="button" accessibilityLabel={[item.titulo, novos].filter(Boolean).join(', ')}
              accessibilityActions={[{ name: 'longpress', label: 'Options' }]}
              onAccessibilityAction={(ev) => { if (ev.nativeEvent.actionName === 'longpress') abrirMenu(item); }}
              style={({ pressed }) => [s.linha, pressed && { opacity: 0.7 }]}>
              <Capa uri={uri} />
              <View style={s.texto}>
                <Text numberOfLines={1} style={type.headline}>{item.titulo}</Text>
                <Text numberOfLines={1} style={type.caption}>{novos ? <Text style={{ color: theme.color }}>● </Text> : null}{novos ?? item.autor}</Text>
              </View>
            </Pressable>
          </View>
        );
      }}
      ListFooterComponent={continuar.length ? <View style={{ marginTop: spacing.lg }}>
        <Text style={s.seccao}>Continue listening</Text>
        {continuar.map((p) => <LinhaAContinuar key={p.episodioId} p={p} cor={theme.color} aoMenu={(ancora) => abrirMenuDoEpisodio(p, ancora)} />)}
      </View> : null}
    />
    <MenuFlutuante visivel={!!menu} ancora={menu?.ancora ?? null} titulo={menu?.p.titulo ?? null} accoes={accoes}
      aoFechar={() => setMenu(null)}
      aoFechado={() => {
        const e = escolha.current;
        escolha.current = null;
        if (e) fazer(e.id, e.p);
      }} />
    <MenuFlutuante visivel={!!menuDoEpisodio} ancora={menuDoEpisodio?.ancora ?? null} titulo={menuDoEpisodio?.p.titulo ?? null}
      accoes={accoesDoEpisodio}
      aoFechar={() => setMenuDoEpisodio(null)}
      aoFechado={() => {
        const e = escolhaDoEpisodio.current;
        escolhaDoEpisodio.current = null;
        if (e?.id === 'abrir' && e.podcast) abrir(e.podcast);
        else if (e?.id === 'tirar') tirarDoContinuar(e.p);
      }} />
  </>);
}

/** Um episódio a meio: toca (ou pausa); segurar abre o menu junto da linha, como num seguido. */
function LinhaAContinuar({ p, cor, aoMenu }: { p: PosicaoDoEpisodio; cor: string; aoMenu: (ancora: Ancora) => void }) {
  const { estado, aTocar, este } = useEstadoDoEpisodio({ id: p.episodioId, duracaoS: p.duracaoS });
  const legenda = [p.podcastTitulo, estado.tipo === 'a-meio' ? estado.falta : null].filter(Boolean).join(' · ');
  const linha = useRef<View>(null);
  const segurar = () => linha.current?.measureInWindow((x, y, width, height) => { if (width > 0 && height > 0) aoMenu({ x, y, width, height }); });
  return (
    <View ref={linha} collapsable={false}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${aTocar ? 'Pause' : 'Play'} ${p.titulo}`}
        onPress={() => { hapticSelection(); if (este) void usePlayer.getState().togglePlay(); else void continuarEpisodio(p); }}
        onLongPress={segurar}
        accessibilityActions={[{ name: 'longpress', label: 'Options' }]}
        onAccessibilityAction={(ev) => { if (ev.nativeEvent.actionName === 'longpress') segurar(); }}
        style={({ pressed }) => [s.linha, pressed && { opacity: 0.7 }]}>
        <Capa uri={capaParaLista(p.capa)} />
        <View style={s.texto}>
          <Text numberOfLines={1} style={[type.headline, este && { color: cor }]}>{p.titulo}</Text>
          <Text numberOfLines={1} style={type.caption}>{legenda}</Text>
        </View>
        <DiscoDePlay lado={34} icone={aTocar ? 'pause' : undefined} />
      </Pressable>
    </View>
  );
}

function Capa({ uri }: { uri: string | null }) {
  return <View style={s.capa}>
    {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      : <Ionicons name="mic-outline" size={22} color={colors.textTertiary} />}
  </View>;
}

const s = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.sm },
  texto: { flex: 1, minWidth: 0 },
  capa: { width: 56, height: 56, borderRadius: radii.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  seccao: { ...type.title, fontSize: 17, paddingHorizontal: spacing.xl, marginBottom: spacing.sm },
});
