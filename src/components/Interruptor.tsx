import React from 'react';
import { StyleSheet, Switch, View, type SwitchProps } from 'react-native';
import { colors } from '../theme';

/**
 * O interruptor do iPhone, um só para a app toda (23/12, auditoria M3).
 *
 * O `Switch` do React Native põe `alignSelf: 'flex-start'` em si próprio: numa linha
 * centrada colava-se ao cimo, e no iOS 26, com o interruptor mais baixo, ficava 4 pt
 * acima do texto. A caixa à volta é que se centra. A cor também vive aqui
 * (`test-interruptores.ts`).
 */
export function Interruptor(props: Omit<SwitchProps, 'trackColor' | 'thumbColor'>) {
  return (
    <View style={styles.caixa}>
      <Switch {...props} trackColor={{ false: colors.surfacePressed, true: colors.interruptor }} thumbColor="#fff" />
    </View>
  );
}

const styles = StyleSheet.create({ caixa: { alignSelf: 'center', justifyContent: 'center' } });
