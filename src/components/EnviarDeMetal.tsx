import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { detente } from '../lib/haptics';
import { useAparencia } from '../state/aparencia';
import { pedirFluidez } from '../state/fluidez';
import { colors } from '../theme';
import { DiscoDeMetal, useTintaDoMetal } from './DiscoDeMetal';
import { useReducedMotion } from '../hooks/useReducedMotion';

/**
 * O botão de enviar de uma conversa (23/12, o João: "faz do género do botão metálico do
 * play"): o disco de metal do leitor, igual ao do PC. É um só, e por isso o campo não muda
 * de largura ao escrever: com uma música a tocar e o campo vazio manda-a (♪), com texto
 * envia-o (↑), e o símbolo vira de um para o outro.
 *
 * É metal sem tocar nada, a pedido dele (`test-metal-so-no-som.ts`).
 */
export function EnviarDeMetal({ musica = false, icone, label, onPress, desligado = false, lado = 44, style }: {
  /** Manda a música que toca, e não o texto. */
  musica?: boolean;
  /** Um símbolo só, sem virar: o `+` do mesmo campo. */
  icone?: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  desligado?: boolean;
  lado?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const metal = useAparencia((s) => s.play) === 'metal';
  const tinta = useTintaDoMetal();
  const cor = metal ? tinta.cor : colors.bg;
  const parado = useReducedMotion();
  const [toques, setToques] = useState(0);
  const vira = useRef(new Animated.Value(musica ? 1 : 0)).current;
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    if (parado) { vira.setValue(musica ? 1 : 0); return; }
    pedirFluidez(300);
    Animated.spring(vira, { toValue: musica ? 1 : 0, stiffness: 320, damping: 26, mass: 0.8, useNativeDriver: true }).start();
  }, [musica, parado, vira]);
  // Cada símbolo acende na sua metade da volta: a meio nunca se veem os dois.
  const simbolo = (nome: 'arrow-up' | 'musical-note', aqui: 0 | 1) => (
    <Animated.View style={[styles.simbolo, {
      opacity: vira.interpolate({ inputRange: aqui ? [0.45, 0.8] : [0.2, 0.55], outputRange: aqui ? [0, 1] : [1, 0], extrapolate: 'clamp' }),
      transform: [
        { rotate: vira.interpolate({ inputRange: [0, 1], outputRange: aqui ? ['-70deg', '0deg'] : ['0deg', '70deg'] }) },
        { scale: vira.interpolate({ inputRange: [0, 1], outputRange: aqui ? [0.6, 1] : [1, 0.6], extrapolate: 'clamp' }) },
      ],
    }]}>
      <Ionicons name={nome} size={Math.round(lado * 0.48)} color={cor} style={metal && tinta.gravado} />
    </Animated.View>
  );
  const dentro = icone
    ? <Ionicons name={icone} size={Math.round(lado * 0.55)} color={cor} style={metal && tinta.gravado} />
    : <>{simbolo('arrow-up', 0)}{simbolo('musical-note', 1)}</>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: desligado }}
      disabled={desligado} onPress={() => { setToques((n) => n + 1); onPress(); }} {...detente}
      style={({ pressed }) => [{ width: lado, height: lado, borderRadius: lado / 2 },
        pressed && { transform: [{ scale: 0.94 }] }, desligado && { opacity: 0.45 }, style]}>
      {metal
        ? <DiscoDeMetal lado={lado} toques={toques}>{dentro}</DiscoDeMetal>
        : <View style={[styles.cheio, { borderRadius: lado / 2 }]}>{dentro}</View>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  simbolo: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  cheio: { ...StyleSheet.absoluteFill, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
});
