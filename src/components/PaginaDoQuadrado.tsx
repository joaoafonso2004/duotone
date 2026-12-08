import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * O que ficou da página que abria por um quadrado (24/11 a 8/12): as páginas abrem
 * agora com o deslizar nativo do iOS (`state/vooDoQuadrado.ts`, o plano da fluidez),
 * e voltam pelo `goBack` de sempre ou pelo dedo na borda. Estas três peças ficam
 * porque as páginas as usam; já não esperam por nenhum voo.
 */

/** O voltar de uma página: o `goBack` da pilha, com a animação nativa. */
export function useVoltarDaPagina(): () => void {
  const navigation = useNavigation();
  return () => navigation.goBack();
}

/** Uma linha de uma página: entrava em cascata quando a capa pousava. Agora já está. */
export function LinhaEmCascata({ children }: { indice: number; children: React.ReactNode }) {
  return <>{children}</>;
}

/** A capa no topo de uma página (era onde a capa que voava pousava). */
export function AlvoDoVoo({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={style}>{children}</View>;
}
