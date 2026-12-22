import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { relogioDaFaixa } from '../lib/relogioDaFaixa';
import { useDuracaoDaLinha } from '../state/duracoes';
import { colors, ESCALA_MAXIMA, spacing } from '../theme';
import type { Track } from '../types';
import { PlayDeMetal } from './PlayDeMetal';
import { CorteDeSeda } from './Seda';

const ALTURA = 84;

/**
 * O melhor resultado da pesquisa (22/12, `docs/iphone-depois-maquete.html`): um corte de seda
 * da cor da capa dele, com o play de metal. Tocar no cartão ou no play faz o mesmo; segurar
 * abre o menu da música.
 */
export function MelhorResultado({ track, aoTocar, aoMenu }: { track: Track; aoTocar: (t: Track) => void; aoMenu: (t: Track) => void }) {
  const capa = capaParaLista(track.artworkUrl);
  const titulo = tituloDaFaixa(track), artista = displayArtist(track);
  const duracao = useDuracaoDaLinha(track);
  return (
    <CorteDeSeda nome={track.sourceId} altura={ALTURA} capa={capa} label={`${titulo}, ${artista}`} dica="Plays the song"
      onPress={() => aoTocar(track)} onLongPress={() => aoMenu(track)} style={estilos.cartao}>
      <View style={estilos.capa}>
        {capa ? <Image source={{ uri: capa }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
      </View>
      <View style={estilos.texto}>
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.titulo}>{titulo}</Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.legenda}>
          {duracao ? `${artista} · ${relogioDaFaixa(duracao)}` : artista}
        </Text>
      </View>
      <PlayDeMetal lado={42} label={`Play ${titulo}`} onPress={() => aoTocar(track)} hitSlop={8} />
    </CorteDeSeda>
  );
}

const sombra = { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 } as const;
const estilos = StyleSheet.create({
  cartao: { marginHorizontal: spacing.xl, marginBottom: spacing.lg, paddingRight: spacing.lg },
  capa: { width: ALTURA, height: ALTURA, backgroundColor: colors.surfaceHigh },
  texto: { flex: 1, minWidth: 0, gap: 2 },
  titulo: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text, ...sombra },
  legenda: { fontSize: 15, lineHeight: 20, color: 'rgba(255,255,255,0.84)', ...sombra },
});
