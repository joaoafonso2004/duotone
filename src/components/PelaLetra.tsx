import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { aproximarDoVerso, type VersoQueBate } from '../lib/pesquisaPelaLetra';
import { colors, spacing } from '../theme';
import type { Track } from '../types';
import { useSemSalto } from './Revelar';
import { TrackRow } from './TrackRow';

/**
 * "From the lyrics" na pesquisa do iPhone (9/12, a pesquisa pela letra de
 * docs/feedback-9-12-maquete.html): as canções cuja letra tem o que se
 * escreveu, com a linha por baixo e as palavras que batem acesas. Chega depois
 * dos resultados (a letra de cada uma é um pedido ao lrclib), por isso acende
 * sem empurrar o resto aos saltos (`useSemSalto`).
 */
export function PelaLetra({ itens, aoTocar, aoMenu }: {
  itens: readonly { track: Track; verso: VersoQueBate }[];
  aoTocar: (t: Track) => void;
  aoMenu: (t: Track) => void;
}) {
  useSemSalto(itens.map((i) => i.track.sourceId).join(','));
  if (!itens.length) return null;
  return (
    <View style={estilos.bloco}>
      <View style={estilos.cabeca}>
        <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.text} />
        <Text style={estilos.titulo}>From the lyrics</Text>
      </View>
      {itens.map(({ track, verso }) => {
        const v = aproximarDoVerso(verso);
        return (
          <View key={track.sourceId}>
            <TrackRow track={track} showSavedBadge acompanharATocar actionIcon="add-circle-outline"
              onPress={() => aoTocar(track)} onAction={() => aoMenu(track)} />
            <Text numberOfLines={1} style={estilos.verso} accessibilityLabel={`Lyrics: ${verso.texto}`}>
              <Text style={estilos.nota}>♪  </Text>
              {v.texto.slice(0, v.inicio)}
              <Text style={estilos.acesa}>{v.texto.slice(v.inicio, v.fim)}</Text>
              {v.texto.slice(v.fim)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

// A linha da letra alinha com o título da linha: o padding da linha (24), a capa
// (52) e o espaço entre as duas (12).
const RECUO = spacing.xl + 52 + spacing.md;

const estilos = StyleSheet.create({
  bloco: { marginBottom: spacing.sm },
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xl, marginBottom: spacing.sm },
  titulo: { fontSize: 22, fontWeight: '700', letterSpacing: -0.2, color: colors.text },
  verso: { marginTop: -6, paddingLeft: RECUO, paddingRight: spacing.xl, paddingBottom: spacing.sm, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  nota: { color: colors.textTertiary },
  acesa: { color: colors.text, fontWeight: '700' },
});
