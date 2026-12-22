import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import { hapticImpact, ImpactFeedbackStyle } from '../lib/haptics';
import { colors, radii, spacing } from '../theme';
import { TecidoDeSeda, useToqueDaSeda } from './Seda';

interface Props {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: ViewStyle;
}

const PressableAnimado = Animated.createAnimatedComponent(Pressable);

/** O botão com texto das folhas e dos avisos: um corte de seda (22/12, `Seda.tsx`). */
export function PillButton({
  label,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  small,
  style,
}: Props) {
  const toque = useToqueDaSeda();
  return (
    <PressableAnimado
      onPressIn={toque.onPressIn}
      onPressOut={toque.onPressOut}
      accessibilityRole="button"
      onPress={() => {
        hapticImpact(ImpactFeedbackStyle.Medium);
        onPress();
      }}
      disabled={disabled || loading}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={[
        styles.base,
        small && styles.small,
        toque.estilo,
        // A carregar NÃO apaga (20/10, B3): a roda ao lado do texto, a 100 %. A
        // 45 % parecia o botão indisponível ao lado -- um toque recusado.
        disabled && !loading && { opacity: 0.45 },
        style,
      ]}
    >
      <TecidoDeSeda nome={label} altura={small ? 38 : 48} tipo={variant === 'danger' ? 'perigo' : variant === 'primary' ? 'primeira' : 'normal'} toque={toque} />
      {loading ? <ActivityIndicator color={colors.text} /> : null}
      <Text style={[styles.label, small && { fontSize: 13 }]}>{label}</Text>
    </PressableAnimado>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: '#1b1c21',
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: {
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  label: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
