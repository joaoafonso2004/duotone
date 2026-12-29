import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React, { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { tocarOuPausar, useEstadoDoEpisodio } from '../hooks/usePodcast';
import { hapticSelection } from '../lib/haptics';
import { acaoDoEpisodio, capaNaLista } from '../lib/listaDeEpisodios';
import { dataDoEpisodio, duracaoDoEpisodio, type Episodio } from '../lib/podcasts';
import { mostrarPrevia } from '../state/previaDoMenu';
import { medirJa } from '../state/vooDoQuadrado';
import { colors, ESCALA_MAXIMA, radii, spacing } from '../theme';
import { AnelDeProgresso } from './AnelDeProgresso';
import { DiscoDePlay } from './PlayDeMetal';

export type PodcastDaLinha = { id: string; titulo: string; capa: string | null };

/**
 * Um episódio na página de um podcast do iPhone (13/12, a A de
 * `docs/podcasts-maquete.html`): a imagem dele, o título, a data com onde ficou (o ponto
 * se é novo), e o play à direita com um anel do que já se ouviu. Tocar na linha toca-o;
 * segurar abre o menu, com as notas em "About this episode".
 */
export const LinhaDoEpisodio = React.memo(function LinhaDoEpisodio({ episodio: ep, podcast, novo, cor, aoMenu }: {
  episodio: Episodio; podcast: PodcastDaLinha; novo: boolean; cor: string; aoMenu?: (e: Episodio) => void;
}) {
  const { estado, aTocar, este } = useEstadoDoEpisodio(ep);
  const linha = useRef<View>(null);
  const capa = capaNaLista(ep.capa, podcast.capa, 180);
  const ondeFicou = estado.tipo === 'a-meio' ? estado.falta : estado.tipo === 'ouvido' ? '✓ Played' : duracaoDoEpisodio(ep.duracaoS);
  const segurar = () => {
    hapticSelection();
    const ret = medirJa(linha.current);
    if (ret) mostrarPrevia(ret, <LinhaDoEpisodio episodio={ep} podcast={podcast} novo={novo} cor={cor} />);
    aoMenu?.(ep);
  };
  return (
    <Pressable ref={linha} onPress={() => { hapticSelection(); tocarOuPausar(ep, podcast); }}
      onLongPress={aoMenu ? segurar : undefined} delayLongPress={350}
      accessibilityRole="button" accessibilityLabel={`${acaoDoEpisodio(estado, aTocar)} ${ep.titulo}`}
      style={({ pressed }) => [s.linha, pressed && { opacity: 0.7 }]}>
      <View style={s.capa}>
        {capa ? <Image source={{ uri: capa }} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} cachePolicy="memory-disk" recyclingKey={ep.id} />
          : <Ionicons name="mic-outline" size={22} color={colors.textTertiary} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} maxFontSizeMultiplier={ESCALA_MAXIMA.lista}
          style={[s.titulo, estado.tipo === 'ouvido' && { color: colors.textTertiary }, este && { color: cor }]}>{ep.titulo}</Text>
        <View style={s.porBaixo}>
          {novo ? <View style={[s.ponto, { backgroundColor: cor }]} /> : null}
          <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.data}>
            {[dataDoEpisodio(ep.publicado), ondeFicou].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      <AnelDeProgresso lado={40} fracao={estado.tipo === 'a-meio' ? estado.fracao : 0}>
        {/* Sem luz a viajar (`icone`, e não `aTocar`): numa lista cada disco é uma imagem só. */}
        <DiscoDePlay lado={32} icone={aTocar ? 'pause' : undefined} />
      </AnelDeProgresso>
    </Pressable>
  );
});

const s = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: spacing.xl },
  capa: { width: 58, height: 58, borderRadius: radii.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text },
  porBaixo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  ponto: { width: 7, height: 7, borderRadius: 4 },
  data: { flexShrink: 1, fontSize: 13, fontWeight: '500', color: colors.textSecondary, fontVariant: ['tabular-nums'] },
});
