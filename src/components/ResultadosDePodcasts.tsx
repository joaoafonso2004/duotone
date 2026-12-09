import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React from 'react';
import { Animated, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePesquisaDePodcasts } from '../hooks/usePodcast';
import { avisarErro } from '../lib/avisoDeRemocao';
import { hapticSelection } from '../lib/haptics';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import type { Podcast } from '../lib/podcasts';
import { useDestinos } from '../navigation/destinos';
import { alternarSeguir, usePodcasts } from '../state/podcasts';
import { useTheme } from '../state/theme';
import { colors, radii, spacing, type } from '../theme';
import { EmptyState } from './EmptyState';
import { SkeletonDeFaixas } from './Skeleton';

/**
 * A ficha Podcasts da pesquisa do iPhone (9/12, a A de `docs/feedback-9-12-maquete.html`):
 * só com ela escolhida é que se pergunta à lista de podcasts. Cada linha abre o
 * podcast; o Follow segue-o sem abrir.
 */
export function ResultadosDePodcasts({ termo, topo, fundo }: { termo: string; topo: number; fundo: number }) {
  const { irPara } = useDestinos();
  const { resultados, falhou, tentar, aProcurar } = usePesquisaDePodcasts(termo, true);
  if (aProcurar) return <View style={{ paddingTop: topo }}><SkeletonDeFaixas /></View>;
  const abrir = (p: Podcast) => {
    Keyboard.dismiss();
    hapticSelection();
    irPara({ tipo: 'podcast', id: p.id, titulo: p.titulo, autor: p.autor || null, capa: p.capa, feed: p.feed });
  };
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

function Seguir({ podcast }: { podcast: Podcast }) {
  const seguido = usePodcasts((s) => s.seguidos.some((x) => x.id === podcast.id));
  const cor = useTheme((s) => s.theme.color);
  return (
    <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={seguido ? `Unfollow ${podcast.titulo}` : `Follow ${podcast.titulo}`}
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
  linha: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.sm },
  capa: { width: 56, height: 56, borderRadius: radii.sm, overflow: 'hidden', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  texto: { flex: 1, minWidth: 0 },
  seguir: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 },
  seguirTexto: { fontSize: 13, fontWeight: '700', color: colors.text },
});
