import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { hapticSelection } from '../lib/haptics';
import { textoSobre } from '../lib/corDaCapa';
import { usePlayer } from '../state/player';
import { useTheme } from '../state/theme';
import { colors, ESCALA_MAXIMA, spacing } from '../theme';
import { AbasDeTexto } from './AbasDeTexto';

/** O que as fichas filtram (8/12, a Home A). */
export type FichaDaHome = 'tudo' | 'misturas' | 'novo';

const FICHAS: readonly { id: FichaDaHome; rotulo: string }[] = [
  { id: 'tudo', rotulo: 'All' },
  { id: 'misturas', rotulo: 'Mixes' },
  { id: 'novo', rotulo: 'New' },
];

/**
 * O topo da Home: All, Mixes e New. Eram fichas (8/12, a Home A
 * de `docs/home-direta-maquete.html`); desde 19/12 são abas de texto, como as da
 * Library (o João: "a Home também em abas"). Filtram o que se vê, e tocar na escolhida
 * volta ao All. O "Your 2026" esteve aqui até 22/12: passou para o próprio perfil
 * (`DiscoDoAno`), porque se vê uma vez e não é para ser o centro das atenções.
 */
export function FichasDaHome({ valor, aoEscolher }: { valor: FichaDaHome; aoEscolher: (f: FichaDaHome) => void }) {
  return (
    <AbasDeTexto abas={FICHAS} valor={valor} style={styles.abas} aoEscolher={aoEscolher}
      aoTocarNaEscolhida={(f) => { if (f !== 'tudo') aoEscolher('tudo'); }} />
  );
}

/**
 * Uma ficha: a escolhida na cor do tema. Era a da Home e a da Library (8/12), que
 * passaram a abas a 19/12; fica nos episódios de um podcast.
 */
export function Ficha({ rotulo, on, aoTocar }: { rotulo: string; on: boolean; aoTocar: () => void }) {
  const cor = useTheme((s) => (usePlayer.getState().expanded ? s.destino : s.theme).color);
  return (
    <Pressable hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={() => { hapticSelection(); aoTocar(); }}
      style={({ pressed }) => [styles.ficha, on && { backgroundColor: cor, borderColor: 'transparent' }, pressed && { opacity: 0.75 }]}
    >
      <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[styles.texto, on && { color: textoSobre(cor) }]}>{rotulo}</Text>
    </Pressable>
  );
}

const ALTURA = 34;
const styles = StyleSheet.create({
  // As abas vão de uma ponta à outra (a linha fina e o rolar), por cima da margem do cabeçalho da Home.
  abas: { marginHorizontal: -spacing.xl },
  ficha: {
    height: ALTURA, borderRadius: ALTURA / 2, paddingHorizontal: 15, justifyContent: 'center',
    backgroundColor: colors.surfaceHigh, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  texto: { fontSize: 15, fontWeight: '600', color: colors.text },
});
