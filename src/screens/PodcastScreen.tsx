import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '../components/EmptyState';
import { LinhaDoEpisodio } from '../components/LinhaDoEpisodio';
import { useVoltarDaPagina } from '../components/PaginaDoQuadrado';
import { PlayDeMetal } from '../components/PlayDeMetal';
import { SkeletonDeFaixas } from '../components/Skeleton';
import { useCorDoAmbiente } from '../hooks/useCorDoAmbiente';
import { usePodcast } from '../hooks/usePodcast';
import { avisarErro } from '../lib/avisoDeRemocao';
import { hapticSelection } from '../lib/haptics';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import type { Episodio } from '../lib/podcasts';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { alternarSeguir, tocarEpisodio } from '../state/podcasts';
import { usePlayer } from '../state/player';
import { useTheme } from '../state/theme';
import { colors, radii, spacing, type } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Podcast'>;
export type ParametrosDoPodcast = { id: string; titulo: string; autor?: string | null; capa?: string | null; feed: string };

/**
 * Um podcast numa página do iPhone (9/12, a A de `docs/feedback-9-12-maquete.html`,
 * escolhida pelo João): a capa, o título e quem o faz; o Follow (que o põe na
 * Library) e o play do episódio mais recente; e os episódios, cada um com a data,
 * a duração e onde ficou. Os dados são os do PC (`state/podcasts.ts`).
 */
export function PodcastScreen({ route }: Props) {
  const p = route.params;
  const insets = useSafeAreaInsets();
  const { width, height: alturaDoEcra } = useWindowDimensions();
  const voltar = useVoltarDaPagina();
  const theme = useTheme((s) => (usePlayer.getState().expanded ? s.destino : s.theme));
  const podcast = useMemo(() => ({ id: p.id, titulo: p.titulo, autor: p.autor ?? '', capa: p.capa ?? null, feed: p.feed }), [p.id, p.titulo, p.autor, p.capa, p.feed]);
  const { episodios, titulo, seguido, aCarregar, falhou, tentar, eNovo } = usePodcast(podcast);
  const nome = titulo || p.titulo;
  const cabeca = useMemo(() => ({ id: p.id, titulo: nome, capa: p.capa ?? null }), [p.id, nome, p.capa]);
  const cor = useCorDoAmbiente(p.capa ?? null);
  const lado = Math.min(220, Math.round(width * 0.5));

  const seguir = () => {
    hapticSelection();
    void alternarSeguir({ ...podcast, titulo: nome }).catch((e) => avisarErro(mensagemDeErro(e, "Couldn't update your podcasts.")));
  };
  const tocarUltimo = () => {
    if (!episodios?.[0]) return;
    hapticSelection();
    void tocarEpisodio(episodios[0], cabeca);
  };

  // A barra de cima, como a do álbum: aparece quando o título grande passa por baixo dela.
  const alturaDaBarra = insets.top + 52;
  const [fimDoTitulo, setFimDoTitulo] = useState(0);
  const rolagem = useRef(new Animated.Value(0)).current;
  const aoRolar = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { y: rolagem } } }], { useNativeDriver: true }),
    [rolagem],
  );
  const barraAparece = fimDoTitulo > alturaDaBarra
    ? rolagem.interpolate({ inputRange: [fimDoTitulo - alturaDaBarra - 24, fimDoTitulo - alturaDaBarra], outputRange: [0, 1], extrapolate: 'clamp' })
    : 0;

  const cabecalho = (
    <View style={[s.topo, { paddingTop: insets.top + 60 }]}>
      <View style={[s.capa, { width: lado, height: lado }]}>
        {p.capa ? <Image source={{ uri: p.capa }} style={StyleSheet.absoluteFill} contentFit="cover" /> : (
          <View style={[StyleSheet.absoluteFill, s.semCapa]}><Ionicons name="mic-outline" size={lado / 3} color={colors.textTertiary} /></View>
        )}
      </View>
      <Text numberOfLines={2} style={s.titulo}
        onLayout={(e) => setFimDoTitulo(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>{nome}</Text>
      {p.autor ? <Text numberOfLines={1} style={[type.caption, s.meta]}>{p.autor}</Text> : null}
      <View style={s.accoes}>
        <Pressable onPress={seguir} hitSlop={8} accessibilityRole="button" accessibilityState={{ selected: seguido }}
          style={({ pressed }) => [s.seguir, seguido && { borderColor: theme.color }, pressed && { opacity: 0.7 }]}>
          <Text style={[s.seguirTexto, seguido && { color: theme.color }]}>{seguido ? 'Following' : 'Follow'}</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <PlayDeMetal lado={56} label={`Play the latest episode of ${nome}`} onPress={tocarUltimo}
          desligado={!episodios?.length} ocupado={aCarregar} />
      </View>
    </View>
  );

  return (
    <View style={s.pagina}>
      {cor ? <LinearGradient colors={[cor, colors.bg]} locations={[0, 0.55]} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} pointerEvents="none" /> : null}
      <Animated.FlatList<Episodio>
        data={episodios ?? []}
        keyExtractor={(e) => e.id}
        ListHeaderComponent={cabecalho}
        onScroll={aoRolar}
        scrollEventThrottle={16}
        initialNumToRender={8}
        ListEmptyComponent={aCarregar ? <SkeletonDeFaixas linhas={6} />
          : falhou ? <EmptyState icon="alert-circle-outline" title="Podcast unavailable" subtitle={falhou} acoes={[{ rotulo: 'Try again', aoTocar: tentar }]} />
          : <EmptyState icon="mic-outline" title="No episodes yet" subtitle="This podcast hasn't published anything you can play." />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 140 }}
        renderItem={({ item }) => <LinhaDoEpisodio episodio={item} podcast={cabeca} novo={eNovo(item)} cor={theme.color} />}
      />
      <Animated.View pointerEvents="none" style={[s.barra, { height: alturaDaBarra, opacity: barraAparece }]}>
        <View style={[s.fundoDaBarra, { height: alturaDoEcra }]}>
          {cor ? <LinearGradient colors={[cor, colors.bg]} locations={[0, 0.55]} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} /> : null}
        </View>
        <Text numberOfLines={1} style={[s.tituloDaBarra, { top: insets.top + 8 }]}>{nome}</Text>
        <View style={s.fioDaBarra} />
      </Animated.View>
      <Pressable onPress={voltar} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back"
        style={[s.voltar, { top: insets.top + 8 }]}>
        <Ionicons name="chevron-back" size={22} color={colors.text} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  pagina: { flex: 1, backgroundColor: colors.bg },
  topo: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingBottom: spacing.md, gap: spacing.sm },
  capa: { borderRadius: radii.md, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface,
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 12 } },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  titulo: { ...type.title, textAlign: 'center', marginTop: spacing.md },
  meta: { textAlign: 'center' },
  accoes: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', marginTop: spacing.sm },
  seguir: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 5 },
  seguirTexto: { fontSize: 14, fontWeight: '700', color: colors.text },
  barra: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  fundoDaBarra: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
  tituloDaBarra: { ...type.body, position: 'absolute', left: 64, right: 64, height: 36, lineHeight: 36, textAlign: 'center', fontWeight: '700' },
  fioDaBarra: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.08)' },
  voltar: { position: 'absolute', left: spacing.lg, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
});
