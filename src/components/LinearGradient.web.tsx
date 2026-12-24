import { LinearGradient as DoExpo, type LinearGradientProps } from 'expo-linear-gradient';
import React from 'react';

/** No PC o do Expo já é CSS. O par do iPhone é o `LinearGradient.tsx`. */
export function LinearGradient({ tamanho: _tamanho, ...props }: LinearGradientProps & { tamanho?: { largura: number; altura: number } }) {
  return <DoExpo {...props} />;
}
