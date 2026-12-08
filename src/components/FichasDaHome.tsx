import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { hapticSelection } from '../lib/haptics';
import { textoSobre } from '../lib/corDaCapa';
import { usePlayer } from '../state/player';
import { useTheme } from '../state/theme';
import { colors, ESCALA_MAXIMA, spacing } from '../theme';
import { abrirHistoriaDoAno, useAnoNaHome } from './HistoriaDoAno';

/** O que as fichas filtram (8/12, a Home A). */
export type FichaDaHome = 'tudo' | 'misturas' | 'novo';

const FICHAS: readonly { id: FichaDaHome; rotulo: string }[] = [
  { id: 'tudo', rotulo: 'All' },
  { id: 'misturas', rotulo: 'Mixes' },
  { id: 'novo', rotulo: 'New' },
];
/** O contorno do ano: as cores das fitas da story do "Your 2026". */
const CORES_DO_ANO = ['#9b8cf2', '#6fd3e6', '#e98fd0'] as const;

/**
 * As fichas do topo da Home (8/12, a Home A de `docs/home-direta-maquete.html`):
 * All, Mixes e New filtram o que se vê, e o "Your 2026" (na época) abre a story do
 * ano, com o contorno das cores dela, como o "Wrapped". Era um cartão grande por
 * cima da Daily mix.
 */
export function FichasDaHome({ valor, aoEscolher }: { valor: FichaDaHome; aoEscolher: (f: FichaDaHome) => void }) {
  const ano = useAnoNaHome((s) => s.ano);
  const ficha = (id: FichaDaHome, rotulo: string) => (
    <Ficha key={id} rotulo={rotulo} on={valor === id}
      aoTocar={() => { if (valor === id && id !== 'tudo') aoEscolher('tudo'); else if (valor !== id) aoEscolher(id); }} />
  );
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.fila}>
      {ficha(FICHAS[0].id, FICHAS[0].rotulo)}
      {ano !== null ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Watch your ${ano}`}
          onPress={() => { hapticSelection(); abrirHistoriaDoAno(ano); }}
          style={({ pressed }) => pressed && { opacity: 0.75 }}>
          <LinearGradient colors={CORES_DO_ANO} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.contorno}>
            <View style={styles.dentroDoAno}>
              <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.texto}>{`Your ${ano}`}</Text>
            </View>
          </LinearGradient>
        </Pressable>
      ) : null}
      {FICHAS.slice(1).map((f) => ficha(f.id, f.rotulo))}
    </ScrollView>
  );
}

/**
 * Uma ficha: a escolhida na cor do tema. A mesma na Home e na Library (8/12).
 * O toque na escolhida chega na mesma a `aoTocar` (a Home volta ao All).
 */
export function Ficha({ rotulo, on, aoTocar }: { rotulo: string; on: boolean; aoTocar: () => void }) {
  const cor = useTheme((s) => (usePlayer.getState().expanded ? s.destino : s.theme).color);
  return (
    <Pressable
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
  fila: { gap: spacing.sm, alignItems: 'center' },
  ficha: {
    height: ALTURA, borderRadius: ALTURA / 2, paddingHorizontal: 15, justifyContent: 'center',
    backgroundColor: colors.surfaceHigh, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  texto: { fontSize: 14, fontWeight: '600', color: colors.text },
  contorno: { height: ALTURA, borderRadius: ALTURA / 2, padding: 1.5 },
  dentroDoAno: {
    flex: 1, borderRadius: ALTURA / 2 - 1.5, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: colors.surfaceHigh,
  },
});
