import React, { useEffect, useRef } from 'react';
import { Animated, type ViewProps } from 'react-native';
import { pedirFluidez } from '../state/fluidez';

const DURACAO_MS = 200;

/** Um bloco que acende ao aparecer, em vez de surgir de repente (por cima do resto, sem empurrar nada). */
export function Acende({ style, children, ...resto }: ViewProps) {
  const luz = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    pedirFluidez(DURACAO_MS + 60);
    Animated.timing(luz, { toValue: 1, duration: DURACAO_MS, useNativeDriver: true }).start();
  }, [luz]);
  return <Animated.View {...resto} style={[style, { opacity: luz }]}>{children}</Animated.View>;
}
