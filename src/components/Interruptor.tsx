import React from 'react';
import { StyleSheet, Switch, View, type SwitchProps } from 'react-native';
import { colors } from '../theme';
import { useGuardaDoScroll } from './RoloProtegido';

/**
 * O interruptor do iPhone, um só para a app toda (23/12, auditoria M3).
 *
 * O `Switch` do React Native põe `alignSelf: 'flex-start'` em si próprio: numa linha
 * centrada colava-se ao cimo, e no iOS 26, com o interruptor mais baixo, ficava 4 pt
 * acima do texto. A caixa à volta é que se centra. A cor também vive aqui
 * (`test-interruptores.ts`).
 *
 * Numa página que rola (`RoloProtegido`, 31/12), o toque que a parou não o muda: sem o
 * `onValueChange` o valor fica, e o próprio `Switch` volta ao sítio.
 */
export function Interruptor({ onValueChange, ...props }: Omit<SwitchProps, 'trackColor' | 'thumbColor'>) {
  const guarda = useGuardaDoScroll();
  return (
    <View style={styles.caixa}>
      <Switch {...props} onValueChange={onValueChange ? (v) => { if (!guarda || guarda.valeu()) void onValueChange(v); } : undefined}
        trackColor={{ false: colors.surfacePressed, true: colors.interruptor }} thumbColor="#fff" />
    </View>
  );
}

const styles = StyleSheet.create({ caixa: { alignSelf: 'center', justifyContent: 'center' } });
