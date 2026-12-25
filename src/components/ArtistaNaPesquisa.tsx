import MaskedView from '@react-native-masked-view/masked-view';
import { Image as Fotografia } from 'expo-image';
import React, { useEffect, useRef } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePaletaDaCapa } from '../hooks/usePaletaDaCapa';
import { capaQuadradaGrande } from '../lib/capaGrande';
import type { ArtistaEncontrado } from '../lib/pesquisaPorTipo';
import { coresDoPerfil, corDoCorpo, TECIDO_NEUTRO, TOQUE_NA_SEDA } from '../lib/seda';
import { colors, ESCALA_MAXIMA, radii, spacing } from '../theme';
import { LinearGradient } from './LinearGradient';
import { PilulaDeMetal } from './PlayDeMetal';
import { useToqueDaSeda } from './Seda';

// O tecido grande da `JanelaDoApoio` (800 x 420): tem quase a forma deste cartão.
const BRILHO = require('../../assets/seda/janela-brilho.png');
const COR = require('../../assets/seda/janela-cor.png');
const VIVA = require('../../assets/seda/janela-viva.png');
const ACENTO = require('../../assets/seda/janela-acento.png');
/** Uma elipse que se apaga para fora (49% x 84% da fotografia, a do CSS do PC). */
const MASCARA = require('../../assets/seda/foto-na-seda.png');

const ALTURA = 186;
const rgb = (c: { r: number; g: number; b: number }) => `rgb(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)})`;

/**
 * O artista que se procurou, no topo da pesquisa (25/12, a B · Fotografia de
 * `docs/pesquisa-artista-maquete.html`): seda das cores da fotografia, e a fotografia a
 * desfazer-se nela. Tocar abre a página; o Mix toca. As cores acendem-se quando se sabem, e o
 * tecido só se mexe com o dedo.
 */
export function ArtistaNaPesquisa({ artista, aoAbrir, aoTocarMix, aAbrirMix }: {
  artista: ArtistaEncontrado; aoAbrir: () => void; aoTocarMix: () => void; aAbrirMix: boolean;
}) {
  const toque = useToqueDaSeda();
  const lida = usePaletaDaCapa(artista.foto);
  const cores = lida && (lida === TECIDO_NEUTRO ? lida : coresDoPerfil(lida));
  const aceso = useRef(new Animated.Value(0)).current;
  const temCores = !!cores;
  useEffect(() => {
    if (!temCores) return;
    const a = Animated.timing(aceso, { toValue: 1, duration: 320, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [temCores, aceso]);
  const mexe = (pontos: number) => (toque.reduzido ? null
    : { transform: [{ translateX: toque.toque.interpolate({ inputRange: [0, 1], outputRange: [0, pontos] }) }] });
  return (
    <Animated.View style={[estilos.cartao, toque.estilo]}>
      {cores ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: aceso }]}>
          <Animated.View style={[estilos.camada, mexe(TOQUE_NA_SEDA.tecido)]}>
            <Image source={BRILHO} resizeMode="stretch" fadeDuration={0} style={estilos.cheia} />
            <Image source={COR} resizeMode="stretch" fadeDuration={0} tintColor={rgb(corDoCorpo(cores))} style={estilos.cheia} />
          </Animated.View>
          <Animated.View style={[estilos.camada, mexe(TOQUE_NA_SEDA.luz)]}>
            <Image source={VIVA} resizeMode="stretch" fadeDuration={0} tintColor={rgb(cores[0])} style={estilos.cheia} />
            <Image source={ACENTO} resizeMode="stretch" fadeDuration={0} tintColor={rgb(cores[2])} style={estilos.cheia} />
          </Animated.View>
        </Animated.View>
      ) : null}
      {artista.foto ? (
        <MaskedView pointerEvents="none" style={estilos.foto} maskElement={<Image source={MASCARA} resizeMode="stretch" fadeDuration={0} style={estilos.cheia} />}>
          <Fotografia source={{ uri: capaQuadradaGrande(artista.foto, 720) ?? artista.foto }} style={StyleSheet.absoluteFill} contentFit="cover" transition={220} />
        </MaskedView>
      ) : null}
      {/* A letra é branca e o tecido tem partes acesas: escurece do lado dela. */}
      <LinearGradient pointerEvents="none" colors={['rgba(7,7,10,0.5)', 'rgba(7,7,10,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.62, y: 0 }} style={StyleSheet.absoluteFill} />
      {/* O toque por baixo, e o Mix por cima como irmão: o VoiceOver chega aos dois. */}
      <Pressable onPress={aoAbrir} onPressIn={toque.onPressIn} onPressOut={toque.onPressOut} style={() => StyleSheet.absoluteFill}
        accessibilityRole="button" accessibilityLabel={artista.legenda ? `${artista.nome}, ${artista.legenda}` : artista.nome} accessibilityHint="Opens the artist" />
      <View pointerEvents="box-none" style={estilos.dentro}>
        <View pointerEvents="none" style={estilos.texto} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text numberOfLines={2} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.nome}>{artista.nome}</Text>
          {artista.legenda ? <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.legenda}>{artista.legenda}</Text> : null}
        </View>
        {/* Faz som: a pílula de metal, com o detente (fase 7, 20/12). */}
        <PilulaDeMetal icone="radio-outline" rotulo="Mix" label={`${artista.nome} Mix`} onPress={aoTocarMix} ocupado={aAbrirMix} altura={38} hitSlop={3} style={estilos.mix} />
      </View>
    </Animated.View>
  );
}

const sombra = { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 } as const;
const estilos = StyleSheet.create({
  cartao: { height: ALTURA, marginHorizontal: spacing.xl, marginBottom: spacing.lg, borderRadius: radii.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: '#1b1c21' },
  // Maior do que o cartão dos quatro lados: o que anda ao toque nunca mostra a ponta.
  camada: { position: 'absolute', left: -TOQUE_NA_SEDA.folga, right: -TOQUE_NA_SEDA.folga, top: -8, bottom: -8, opacity: 0.86 },
  cheia: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  foto: { position: 'absolute', right: -62, top: -4, width: 284, height: 240 },
  dentro: { flex: 1, justifyContent: 'flex-end', alignItems: 'flex-start', padding: 16, paddingLeft: 18 },
  texto: { maxWidth: '68%' },
  nome: { fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.4, color: colors.text, ...sombra },
  legenda: { fontSize: 15, lineHeight: 20, color: 'rgba(255,255,255,0.84)', ...sombra },
  mix: { marginTop: 12 },
});
