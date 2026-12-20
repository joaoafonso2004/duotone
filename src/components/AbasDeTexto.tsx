import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View,
  type LayoutChangeEvent, type StyleProp, type ViewStyle,
} from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { hapticSelection } from '../lib/haptics';
import { pedirFluidez } from '../state/fluidez';
import { colors, ESCALA_MAXIMA, spacing } from '../theme';

/** Quanto a risca leva a ir de uma aba para a outra. */
const DESLIZA_MS = 300;
/** A risca tem esta largura e estica com o `scaleX`: assim anda toda no nativo. */
const BASE = 100;
const CURVA = Easing.bezier(0.2, 0.8, 0.2, 1);

/**
 * Uma aba. Com `acao` não é uma vista, é um botão no meio delas (o "Your 2026" da Home,
 * que abre a story): não fica escolhida e, com `cores`, a palavra vai nessas cores.
 */
export type AbaDeTexto<T extends string> = {
  id: T;
  rotulo: string;
  acao?: () => void;
  cores?: readonly [string, string, ...string[]];
  rotuloAcessivel?: string;
};
type Medida = { x: number; largura: number };

/**
 * Abas em texto com uma risca branca por baixo da escolhida, que desliza para a
 * seguinte (19/12, o João não gostava das pílulas: a A · Abas em texto de
 * `docs/library-fichas-maquete.html`, na Library e depois na Home, "a Home também em
 * abas"). Eram as `Ficha` da Home.
 *
 * A fila rola para o lado quando não cabe, e a escolhida vem sempre para a vista. A
 * risca só se desenha depois de medir as abas, e acende; a partir daí desliza, a
 * 120 Hz (`pedirFluidez`). Com o Reduce Motion muda de sítio sem andar.
 */
export function AbasDeTexto<T extends string>({ abas, valor, aoEscolher, aoTocarNaEscolhida, style }: {
  abas: readonly AbaDeTexto<T>[];
  valor: T;
  aoEscolher: (id: T) => void;
  /** A Home volta ao All; sem isto, tocar na escolhida não faz nada. */
  aoTocarNaEscolhida?: (id: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const reduzido = useReducedMotion();
  const [medidas, setMedidas] = useState<Partial<Record<string, Medida>>>({});
  const x = useRef(new Animated.Value(0)).current;
  const escala = useRef(new Animated.Value(0)).current;
  const acende = useRef(new Animated.Value(0)).current;
  const desenhada = useRef(false);
  const rolo = useRef<ScrollView>(null);
  const rolado = useRef(0);
  const visivel = useRef(0);
  const aqui = medidas[valor];

  useEffect(() => {
    if (!aqui) return;
    const largura = aqui.largura / BASE;
    if (!desenhada.current || reduzido) {
      x.setValue(aqui.x);
      escala.setValue(largura);
      if (!desenhada.current && !reduzido) {
        pedirFluidez(DESLIZA_MS + 150);
        Animated.timing(acende, { toValue: 1, duration: 200, useNativeDriver: true }).start();
      } else acende.setValue(1);
      desenhada.current = true;
    } else {
      pedirFluidez(DESLIZA_MS + 150);
      // Duas animações soltas, e não um `parallel` (a regra dos valores que podem ficar sem filhos).
      Animated.timing(x, { toValue: aqui.x, duration: DESLIZA_MS, easing: CURVA, useNativeDriver: true }).start();
      Animated.timing(escala, { toValue: largura, duration: DESLIZA_MS, easing: CURVA, useNativeDriver: true }).start();
    }
    // A escolhida à vista: só rola se estiver cortada de um dos lados.
    const vista = visivel.current;
    if (!vista) return;
    const antes = aqui.x - spacing.xl;
    const depois = aqui.x + aqui.largura + spacing.xl - vista;
    if (antes < rolado.current) rolo.current?.scrollTo({ x: Math.max(0, antes), animated: !reduzido });
    else if (depois > rolado.current) rolo.current?.scrollTo({ x: depois, animated: !reduzido });
  }, [aqui?.x, aqui?.largura, reduzido]);

  const medir = (id: string) => (e: LayoutChangeEvent) => {
    const { x: px, width } = e.nativeEvent.layout;
    setMedidas((m) => (m[id]?.x === px && m[id]?.largura === width ? m : { ...m, [id]: { x: px, largura: width } }));
  };

  return (
    <View style={[styles.caixa, style]}>
      <ScrollView ref={rolo} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        accessibilityRole="tablist" scrollEventThrottle={32}
        onLayout={(e) => { visivel.current = e.nativeEvent.layout.width; }}
        onScroll={(e) => { rolado.current = e.nativeEvent.contentOffset.x; }}
        contentContainerStyle={styles.fila}>
        {abas.map((a) => {
          const aberta = !a.acao && a.id === valor;
          return (
            <Pressable key={a.id} accessibilityRole={a.acao ? 'button' : 'tab'} accessibilityLabel={a.rotuloAcessivel}
              accessibilityState={a.acao ? undefined : { selected: aberta }} hitSlop={{ top: 6, bottom: 4, left: 11, right: 11 }}
              onLayout={a.acao ? undefined : medir(a.id)} style={styles.aba}
              onPress={() => {
                hapticSelection();
                if (a.acao) a.acao();
                else if (aberta) aoTocarNaEscolhida?.(a.id);
                else aoEscolher(a.id);
              }}>
              {({ pressed }) => (
                <View style={pressed && !aberta ? { opacity: 0.6 } : undefined}>
                  {a.cores ? <PalavraEmCor rotulo={a.rotulo} cores={a.cores} />
                    : <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[styles.texto, aberta && styles.textoAberto]}>{a.rotulo}</Text>}
                </View>
              )}
            </Pressable>
          );
        })}
        <Animated.View pointerEvents="none"
          style={[styles.risca, { opacity: acende, transform: [{ translateX: x }, { scaleX: escala }] }]} />
      </ScrollView>
    </View>
  );
}

/** A palavra pintada num degradê (a máscara é o próprio texto). */
function PalavraEmCor({ rotulo, cores }: { rotulo: string; cores: readonly [string, string, ...string[]] }) {
  const texto = <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[styles.texto, styles.textoAberto]}>{rotulo}</Text>;
  return (
    <MaskedView maskElement={texto}>
      <LinearGradient colors={cores} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}>
        <View style={{ opacity: 0 }}>{texto}</View>
      </LinearGradient>
    </MaskedView>
  );
}

const ALTURA = 40;
const styles = StyleSheet.create({
  // A linha fina de baixo vai de uma ponta à outra do ecrã; a risca anda por cima dela.
  caixa: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.12)' },
  fila: { gap: 22, paddingHorizontal: spacing.xl, height: ALTURA, alignItems: 'stretch' },
  aba: { justifyContent: 'flex-end', paddingBottom: 10 },
  texto: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  textoAberto: { color: colors.text },
  risca: {
    position: 'absolute', left: 0, bottom: 0, width: BASE, height: 2, backgroundColor: colors.text,
    transformOrigin: 'left',
  },
});
