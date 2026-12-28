import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React from 'react';
import { Animated, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePesquisaDePodcasts } from '../hooks/usePodcast';
import { avisarErro } from '../lib/avisoDeRemocao';
import { hapticSelection } from '../lib/haptics';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { capaComLado } from '../lib/listaDeEpisodios';
import type { Podcast } from '../lib/podcasts';
import { useDestinos } from '../navigation/destinos';
import { alternarSeguir, usePodcasts } from '../state/podcasts';
import { useTheme } from '../state/theme';
import { colors, ESCALA_MAXIMA, radii, spacing, type } from '../theme';
import { EmptyState } from './EmptyState';
import { SkeletonDeFaixas } from './Skeleton';

/**
 * A ficha Podcasts da pesquisa do iPhone (9/12, a A de `docs/feedback-9-12-maquete.html`):
 * só com ela escolhida é que se pergunta à lista de podcasts. Cada linha abre o
 * podcast; o Follow segue-o sem abrir.
 */
export function ResultadosDePodcasts({ termo, topo, fundo }: { termo: string; topo: number; fundo: number }) {
  const abrir = useAbrirPodcast();
  const { resultados, falhou, tentar, aProcurar } = usePesquisaDePodcasts(termo, true);
  if (aProcurar) return <View style={{ paddingTop: topo }}><SkeletonDeFaixas /></View>;
  return (
    <Animated.FlatList
      data={resultados ?? []}
      keyExtractor={(p) => p.id}
      scrollIndicatorInsets={{ top: topo }}
      contentContainerStyle={{ paddingTop: topo, paddingBottom: fundo, flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListEmptyComponent={resultados || falhou ? (
        <EmptyState icon={falhou ? 'cloud-offline-outline' : 'mic-outline'}
          title={falhou ? "Couldn't search podcasts" : 'No podcasts found'}
          subtitle={falhou || "Try the show's name or its host."}
          acoes={falhou ? [{ rotulo: 'Try again', aoTocar: tentar }] : undefined} />
      ) : null}
      renderItem={({ item }) => (
        <Pressable onPress={() => abrir(item)} accessibilityRole="button" accessibilityLabel={`${item.titulo}, ${item.autor}`}
          style={({ pressed }) => [s.linha, pressed && { opacity: 0.7 }]}>
          <View style={s.capa}>
            {item.capa ? <Image source={{ uri: item.capa }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
              : <Ionicons name="mic-outline" size={22} color={colors.textTertiary} />}
          </View>
          <View style={s.texto}>
            <Text numberOfLines={1} style={type.headline}>{item.titulo}</Text>
            <Text numberOfLines={1} style={type.caption}>{['Podcast', item.autor].filter(Boolean).join(' · ')}</Text>
          </View>
          <Seguir podcast={item} />
        </Pressable>
      )}
    />
  );
}

function useAbrirPodcast(): (p: Podcast) => void {
  const { irPara } = useDestinos();
  return (p) => {
    Keyboard.dismiss();
    hapticSelection();
    irPara({ tipo: 'podcast', id: p.id, titulo: p.titulo, autor: p.autor || null, capa: p.capa, feed: p.feed });
  };
}

/**
 * O podcast no topo da pesquisa normal (14/12): o cartão do artista em destaque, com a
 * capa quadrada e o Follow no lugar do Mix. Só para quem já usa podcasts, e só quando a
 * pergunta é o nome dele ou de quem o faz (`usePodcastEmDestaque`).
 */
export function PodcastEmDestaque({ podcast }: { podcast: Podcast }) {
  const abrir = useAbrirPodcast();
  return (
    <View style={s.destaque}>
      <Pressable onPress={() => abrir(podcast)} accessibilityRole="button" accessibilityLabel={`Open ${podcast.titulo}`}
        style={({ pressed }) => [s.destaqueDentro, pressed && { opacity: 0.7 }]}>
        <View style={s.capa}>
          {podcast.capa ? <Image source={{ uri: capaComLado(podcast.capa, 200)! }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
            : <Ionicons name="mic-outline" size={22} color={colors.textTertiary} />}
        </View>
        <View style={s.texto}>
          <Text style={[type.micro, { color: colors.textSecondary }]} maxFontSizeMultiplier={ESCALA_MAXIMA.lista}>PODCAST</Text>
          <Text numberOfLines={2} style={s.destaqueNome} maxFontSizeMultiplier={ESCALA_MAXIMA.lista}>{podcast.titulo}</Text>
          {podcast.autor ? <Text numberOfLines={1} style={[type.caption, { color: colors.textSecondary }]} maxFontSizeMultiplier={ESCALA_MAXIMA.lista}>{podcast.autor}</Text> : null}
        </View>
      </Pressable>
      <Seguir podcast={podcast} />
    </View>
  );
}

function Seguir({ podcast }: { podcast: Podcast }) {
  const seguido = usePodcasts((s) => s.seguidos.some((x) => x.id === podcast.id));
  const cor = useTheme((s) => s.porTras.color);
  return (
    <Pressable hitSlop={9} accessibilityRole="button" accessibilityLabel={seguido ? `Unfollow ${podcast.titulo}` : `Follow ${podcast.titulo}`}
      onPress={() => {
        hapticSelection();
        void alternarSeguir(podcast).catch((e) => avisarErro(mensagemDeErro(e, "Couldn't update your podcasts.")));
      }}
      style={({ pressed }) => [s.seguir, seguido && { borderColor: cor }, pressed && { opacity: 0.7 }]}>
      <Text style={[s.seguirTexto, seguido && { color: cor }]}>{seguido ? 'Following' : 'Follow'}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  // O mesmo cartão do artista em destaque (SearchScreen).
  destaque: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginHorizontal: spacing.xl, marginBottom: spacing.lg,
    padding: spacing.md, borderRadius: radii.lg, borderCurve: 'continuous', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  destaqueDentro: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  destaqueNome: { ...type.body, fontSize: 17, lineHeight: 21, fontWeight: '600', color: colors.text },
  linha: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.sm },
  capa: { width: 56, height: 56, borderRadius: radii.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  texto: { flex: 1, minWidth: 0 },
  seguir: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  seguirTexto: { fontSize: 13, fontWeight: '600', color: colors.text },
});
