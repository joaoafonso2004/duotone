import React, { useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { hapticSelection } from '../lib/haptics';
import { pedirFluidez } from '../state/fluidez';
import { colors, radii, spacing } from '../theme';

const ENTRAR_MS = 220;
const SAIR_MS = 160;

/**
 * A barra de quem está a escolher músicas numa lista do iPhone (24/12): as Liked Songs e
 * uma playlist. Diz quantas são e tem o ✕, porque o "Cancel" das Liked Songs rola com a
 * lista e ficava fora do alcance. Sobe e desce, sem saltos; a sair guarda o último número.
 */
export function BarraDasEscolhidas({ aberta, quantas, fundo, aoJuntar, aoTirar, aoFechar }: {
  aberta: boolean;
  quantas: number;
  /** A distância ao fundo do ecrã (por cima dos separadores e do mini leitor). */
  fundo: number;
  aoJuntar: () => void;
  /** Sem isto (a playlist de outra pessoa), só se junta. */
  aoTirar?: () => void;
  aoFechar: () => void;
}) {
  const reduzido = useReducedMotion();
  const entrada = useRef(new Animated.Value(0)).current;
  const [montada, setMontada] = useState(aberta);
  const vistas = useRef(quantas);
  if (aberta) vistas.current = quantas;
  if (aberta && !montada) setMontada(true);

  useEffect(() => {
    if (!montada) return;
    if (!reduzido) pedirFluidez(ENTRAR_MS + 100);
    const anim = Animated.timing(entrada, {
      toValue: aberta ? 1 : 0,
      duration: reduzido ? 0 : aberta ? ENTRAR_MS : SAIR_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => { if (finished && !aberta) setMontada(false); });
    return () => anim.stop();
  }, [aberta, montada, reduzido, entrada]);

  if (!montada) return null;
  const nenhuma = vistas.current === 0;
  const botao = (icone: keyof typeof Ionicons.glyphMap, rotulo: string, aoTocar: () => void, cor: string) => (
    <Pressable style={styles.botao} disabled={nenhuma} onPress={aoTocar} accessibilityRole="button"
      accessibilityLabel={rotulo} accessibilityState={{ disabled: nenhuma }}>
      <Ionicons name={icone} size={20} color={nenhuma ? colors.textTertiary : cor} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.rotulo, { color: nenhuma ? colors.textTertiary : cor }]}>{rotulo}</Text>
    </Pressable>
  );
  return (
    <Animated.View pointerEvents={aberta ? 'auto' : 'none'} style={[styles.barra, {
      bottom: fundo,
      opacity: entrada,
      transform: [{ translateY: entrada.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
    }]}>
      <Pressable style={styles.fechar} onPress={() => { hapticSelection(); aoFechar(); }} accessibilityRole="button" accessibilityLabel="Cancel">
        <Ionicons name="close" size={22} color={colors.text} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.conta} accessibilityLiveRegion="polite">
          {`${vistas.current} selected`}
        </Text>
      </View>
      {botao('list-outline', 'Add to playlist', aoJuntar, colors.text)}
      {aoTirar ? botao('trash-outline', 'Remove', aoTirar, colors.danger) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  barra: {
    position: 'absolute',
    left: 20,
    right: 20,
    height: 60,
    paddingLeft: 4,
    paddingRight: spacing.sm,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.surfaceHigh,
    borderColor: colors.borderStrong,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  fechar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  conta: { fontSize: 15, fontWeight: '600', color: colors.text },
  botao: { minWidth: 60, maxWidth: 124, height: 52, paddingHorizontal: 8, gap: 3, alignItems: 'center', justifyContent: 'center' },
  rotulo: { fontSize: 11, fontWeight: '600' },
});
