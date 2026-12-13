import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useEstadoDoEpisodio } from '../hooks/usePodcast';
import { hapticSelection } from '../lib/haptics';
import { legendaDoEpisodio, resumoDoEpisodio, type Episodio } from '../lib/podcasts';
import { tocarEpisodio } from '../state/podcasts';
import { usePlayer } from '../state/player';
import { colors, spacing } from '../theme';

/**
 * Um episódio na página de um podcast do iPhone (9/12, a A de
 * `docs/feedback-9-12-maquete.html`): a data e a duração (com o ponto, se é novo),
 * o título, a descrição em duas linhas, e o play com onde ficou ("43 min left",
 * "✓ Played"). O play do que está a tocar vira pausa.
 */
export function LinhaDoEpisodio({ episodio: ep, podcast, novo, cor }: {
  episodio: Episodio; podcast: { id: string; titulo: string; capa: string | null }; novo: boolean; cor: string;
}) {
  const { estado, aTocar, este } = useEstadoDoEpisodio(ep);
  const resumo = resumoDoEpisodio(ep.descricao);
  const premir = () => {
    hapticSelection();
    if (este) void usePlayer.getState().togglePlay();
    else void tocarEpisodio(ep, podcast);
  };
  return (
    <View style={s.linha}>
      <Text style={s.data}>{novo ? <Text style={{ color: cor }}>● </Text> : null}{legendaDoEpisodio(ep)}</Text>
      <Text numberOfLines={2} style={[s.titulo, este && { color: cor }]}>{ep.titulo}</Text>
      {resumo ? <Text numberOfLines={2} style={s.descricao}>{resumo}</Text> : null}
      <View style={s.pe}>
        <Pressable onPress={premir} hitSlop={10} accessibilityRole="button"
          accessibilityLabel={aTocar ? `Pause ${ep.titulo}` : `Play ${ep.titulo}`}
          style={({ pressed }) => [s.play, pressed && { opacity: 0.7 }]}>
          <Ionicons name={aTocar ? 'pause' : 'play'} size={15} color="#111" style={aTocar ? undefined : { marginLeft: 2 }} />
        </Pressable>
        {estado.tipo === 'a-meio' ? <>
          {estado.fracao > 0 ? <View style={s.barra}><View style={[s.cheio, { width: `${Math.round(estado.fracao * 100)}%` }]} /></View> : null}
          <Text style={s.estado}>{estado.falta}</Text>
        </> : estado.tipo === 'ouvido' ? <Text style={s.estado}>✓ Played</Text>
          : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  linha: { paddingVertical: spacing.md, paddingHorizontal: spacing.xl, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.08)' },
  data: { fontSize: 13, fontWeight: '500', color: 'rgba(255,255,255,0.5)' },
  titulo: { fontSize: 16, lineHeight: 21, fontWeight: '700', color: colors.text, marginTop: 3 },
  descricao: { fontSize: 14, lineHeight: 19, fontWeight: '500', color: 'rgba(255,255,255,0.6)', marginTop: 3 },
  pe: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: 10 },
  play: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  barra: { width: 70, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  cheio: { height: 4, backgroundColor: '#fff' },
  estado: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.7)' },
});
