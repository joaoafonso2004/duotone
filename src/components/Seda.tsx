import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { corteDoNome, luzDoLigado, pedacoDaFita } from '../lib/seda';
import { useAparencia } from '../state/aparencia';
import { pedirFluidez } from '../state/fluidez';
import { useTheme } from '../state/theme';
import { colors, ESCALA_MAXIMA, radii } from '../theme';
import { SimboloCentrado } from './SimboloCentrado';

/**
 * Os botões de seda do iPhone (22/12, `lib/seda.ts`, a maquete `docs/metal-e-seda-maquete.html`):
 * cada um é um corte do cetim, na cor da capa que toca com "Follow the cover" e num cinzento
 * neutro com o Steel. O metal continua a ser só do que toca música, e o vidro
 * (`BotoesDeVidro.tsx`) do que está no topo de uma página.
 *
 * O tecido são imagens feitas pelo shader do PC (`scripts/gerar-seda.mjs`), paradas: a cinzenta,
 * e por cima as luzes de cor, tingidas. Ligado, acende-se uma luz por trás (ou o cetim vira para
 * o lado claro, à escolha no Customise), sem contorno nenhum; só a opacidade anda, no driver nativo.
 */
const FITA = require('../../assets/seda/fita.png');
const VIVA = require('../../assets/seda/viva.png');
const ACENTO = require('../../assets/seda/acento.png');
const CLARA = require('../../assets/seda/clara.png');
const LUZ = require('../../assets/seda/luz.png');

/** A letra em cima do cetim claro. */
const TINTA_NO_CETIM = '#0b0b0f';
export type TipoDeSeda = 'normal' | 'primeira' | 'perigo';
const rgb = (c: { r: number; g: number; b: number }) => `rgb(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)})`;

/** O tecido, por baixo do que o botão mostra. Quem o usa recorta (`overflow: 'hidden'`). */
export function TecidoDeSeda({ nome, altura, ligado = false, tipo = 'normal' }: {
  /** Diz de que ponto da fita se corta: dois botões lado a lado não saem iguais. */
  nome: string; altura: number; ligado?: boolean; tipo?: TipoDeSeda;
}) {
  const tecido = useTheme((s) => s.tecido);
  const cetim = useAparencia((s) => s.sedaLigada) === 'cetim';
  const reduzido = useReducedMotion();
  const aceso = useRef(new Animated.Value(ligado ? 1 : 0)).current;
  const antes = useRef(ligado);
  // As peças do ligado só se montam em quem já esteve ligado: a maior parte dos botões nunca está.
  const jaLigou = useRef(ligado);
  if (ligado) jaLigou.current = true;
  useEffect(() => {
    if (antes.current === ligado) return;
    antes.current = ligado;
    if (reduzido) { aceso.setValue(ligado ? 1 : 0); return; }
    pedirFluidez(480);
    Animated.timing(aceso, { toValue: ligado ? 1 : 0, duration: 400, useNativeDriver: true }).start();
  }, [ligado, reduzido, aceso]);

  const p = pedacoDaFita(altura, corteDoNome(nome));
  const fita = { position: 'absolute' as const, left: p.esquerda, right: 0, top: p.cima, height: p.altura, minWidth: p.largura, width: undefined };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={FITA} resizeMode="stretch" fadeDuration={0} style={fita} />
      <Image source={VIVA} resizeMode="stretch" fadeDuration={0} tintColor={rgb(tecido[0])} style={fita} />
      <Image source={ACENTO} resizeMode="stretch" fadeDuration={0} tintColor={rgb(tecido[2])} style={fita} />
      <View style={[StyleSheet.absoluteFill, tipo === 'perigo' ? styles.perigo : styles.veu]} />
      {/* O véu que deixa ler a letra sai quando o botão se liga. */}
      {tipo === 'normal' ? <Animated.View style={[StyleSheet.absoluteFill, styles.veuDeRepouso, { opacity: aceso.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]} /> : null}
      {jaLigou.current ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: aceso }]}>
          {cetim
            ? <Image source={CLARA} resizeMode="stretch" fadeDuration={0} style={fita} />
            : <Image source={LUZ} resizeMode="stretch" fadeDuration={0} tintColor={luzDoLigado(tecido)} style={styles.luz} />}
        </Animated.View>
      ) : null}
      <View style={styles.aresta} />
    </View>
  );
}

/** A cor da letra e do símbolo de um botão de seda: escura só em cima do cetim claro. */
export function useTintaDaSeda(ligado: boolean): string {
  const cetim = useAparencia((s) => s.sedaLigada) === 'cetim';
  return ligado && cetim ? TINTA_NO_CETIM : colors.text;
}

/** Um corte de seda: quadrado só com o símbolo, ou com o nome escrito. */
export function BotaoDeSeda({ icone, rotulo, label, onPress, ligado, altura = 48, tamanho, ocupado = false, desligado = false, tipo = 'normal', atras, style }: {
  icone?: keyof typeof Ionicons.glyphMap;
  rotulo?: string;
  /** O nome para o VoiceOver (obrigatório sem rótulo). */
  label?: string;
  onPress: () => void;
  /** Só num botão que se liga e desliga: o VoiceOver diz "selecionado". */
  ligado?: boolean;
  altura?: number;
  /** O tamanho do símbolo, se não for o de sempre. */
  tamanho?: number;
  ocupado?: boolean; desligado?: boolean; tipo?: TipoDeSeda;
  /** Por cima do tecido e por baixo do símbolo (o brilho do Smart Shuffle). */
  atras?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const cor = useTintaDaSeda(!!ligado);
  const simbolo = tamanho ?? (rotulo ? 18 : Math.round(altura * 0.45));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? rotulo}
      accessibilityState={{ disabled: desligado || ocupado, busy: ocupado, ...(ligado === undefined ? {} : { selected: ligado }) }}
      disabled={desligado || ocupado} onPress={onPress} hitSlop={altura < 44 ? 8 : 4}
      style={({ pressed }) => [styles.botao, { height: altura }, rotulo ? styles.comNome : { width: altura },
        pressed && styles.carregado, desligado && !ocupado && styles.desligado, style]}>
      <TecidoDeSeda nome={rotulo ?? label ?? icone ?? ''} altura={altura} ligado={ligado} tipo={tipo} />
      {atras}
      {ocupado ? <ActivityIndicator size="small" color={cor} /> : icone ? <SimboloCentrado encostado={!!rotulo} name={icone} size={simbolo} color={cor} /> : null}
      {rotulo ? <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.rotulo, { color: cor }, cor === colors.text && styles.sombra]}>{rotulo}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  botao: { borderRadius: radii.md, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#1b1c21' },
  comNome: { paddingHorizontal: 18 },
  carregado: { opacity: 0.8, transform: [{ scale: 0.97 }] },
  desligado: { opacity: 0.45 },
  rotulo: { fontSize: 15, lineHeight: 20, fontWeight: '600', flexShrink: 1 },
  // Por baixo da letra passa a parte acesa do tecido: a sombra é o que a deixa ler, como no PC.
  sombra: { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 },
  veu: { backgroundColor: 'rgba(7,7,10,0.24)' },
  // Com o véu de baixo, os 66% do PC em repouso.
  veuDeRepouso: { backgroundColor: 'rgba(7,7,10,0.55)' },
  perigo: { backgroundColor: 'rgba(150,34,28,0.72)' },
  luz: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: undefined, height: undefined, opacity: 0.72 },
  aresta: { position: 'absolute', left: 8, right: 8, top: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.18)' },
});
