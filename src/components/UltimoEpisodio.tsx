import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCorDoAmbiente } from '../hooks/useCorDoAmbiente';
import { tocarOuPausar, useEstadoDoEpisodio } from '../hooks/usePodcast';
import { textoSobre } from '../lib/corDaCapa';
import { hapticSelection } from '../lib/haptics';
import { acaoDoEpisodio, capaComLado } from '../lib/listaDeEpisodios';
import { dataDoEpisodio, duracaoDoEpisodio, resumoDoEpisodio, type Episodio } from '../lib/podcasts';
import { colors, ESCALA_MAXIMA, radii, spacing } from '../theme';
import type { PodcastDaLinha } from './LinhaDoEpisodio';

/**
 * O último episódio em destaque, no topo da página de um podcast do iPhone (13/12, a A
 * de `docs/podcasts-maquete.html`): a imagem dele, o título, o resumo, e o play com a
 * duração ou onde ficou. O cartão leva a cor da imagem.
 */
export function UltimoEpisodio({ episodio: ep, podcast, novo, cor, aoMenu }: {
  episodio: Episodio; podcast: PodcastDaLinha; novo: boolean; cor: string; aoMenu: (e: Episodio) => void;
}) {
  const { estado, aTocar } = useEstadoDoEpisodio(ep);
  const capa = capaComLado(ep.capa ?? podcast.capa, 300);
  const corDaImagem = useCorDoAmbiente(capa);
  const resumo = resumoDoEpisodio(ep.descricao);
  const quanto = aTocar ? null : estado.tipo === 'a-meio' ? estado.falta : duracaoDoEpisodio(ep.duracaoS);
  return (
    <Pressable onLongPress={() => { hapticSelection(); aoMenu(ep); }} delayLongPress={350} style={s.cartao}>
      {corDaImagem ? <LinearGradient colors={[corDaImagem, colors.surface]} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" /> : null}
      <View style={s.cima}>
        <View style={s.capa}>
          {capa ? <Image source={{ uri: capa }} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} cachePolicy="memory-disk" />
            : <Ionicons name="mic-outline" size={30} color={colors.textTertiary} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={s.etiquetas}>
            {novo ? <View style={[s.novo, { backgroundColor: cor }]}><Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[s.novoTexto, { color: textoSobre(cor) }]}>NEW</Text></View> : null}
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.data}>
              {[novo ? null : 'Latest episode', dataDoEpisodio(ep.publicado)].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Text numberOfLines={3} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.titulo}>{ep.titulo}</Text>
        </View>
      </View>
      {resumo ? <Text numberOfLines={2} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.resumo}>{resumo}</Text> : null}
      <Pressable onPress={() => { hapticSelection(); tocarOuPausar(ep, podcast); }} hitSlop={8} accessibilityRole="button"
        accessibilityLabel={`${acaoDoEpisodio(estado, aTocar)} ${ep.titulo}`} style={({ pressed }) => [s.play, pressed && { opacity: 0.75 }]}>
        <Ionicons name={aTocar ? 'pause' : 'play'} size={16} color="#111" />
        <Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={s.playTexto}>{[acaoDoEpisodio(estado, aTocar), quanto].filter(Boolean).join(' · ')}</Text>
      </Pressable>
    </Pressable>
  );
}

const s = StyleSheet.create({
  cartao: { alignSelf: 'stretch', borderRadius: 18, borderCurve: 'continuous', overflow: 'hidden', padding: 14, backgroundColor: colors.surface },
  cima: { flexDirection: 'row', gap: 13 },
  capa: { width: 92, height: 92, borderRadius: radii.sm + 2, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  etiquetas: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  novo: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  novoTexto: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  data: { flexShrink: 1, fontSize: 13, fontWeight: '500', color: 'rgba(255,255,255,0.68)' },
  titulo: { fontSize: 17, lineHeight: 21, fontWeight: '700', color: colors.text, marginTop: 5 },
  resumo: { fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.72)', marginTop: 11 },
  play: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 38, borderRadius: 19, paddingLeft: 13, paddingRight: spacing.lg, marginTop: 13, backgroundColor: '#fff' },
  playTexto: { fontSize: 14, fontWeight: '700', color: '#111', fontVariant: ['tabular-nums'] },
});
