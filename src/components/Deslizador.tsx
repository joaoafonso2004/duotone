import React, { useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  PanGestureHandler, State, TapGestureHandler, type PanGestureHandlerGestureEvent,
  type PanGestureHandlerStateChangeEvent, type TapGestureHandlerStateChangeEvent,
} from 'react-native-gesture-handler';
import { colors, radii } from '../theme';
import { hapticSelection } from '../lib/haptics';

const BOLA = 26;

/**
 * Uma barra que se arrasta (28/11, a opacidade do Liquid Glass na Customise: o
 * João pediu "uma dragable bar"). Anda aos `passo`, com um toque a cada um, e o
 * valor vai à direita.
 *
 * O dedo só é da barra quando anda na horizontal (28/11, B1 da análise do
 * iPhone). Antes ativava ao primeiro ponto (`minDist` 0) e aplicava logo no
 * BEGAN, como as bandas do equalizador: um dedo que pousava na pista para rolar
 * a Customise mudava a opacidade ou o desfocado e a página não rolava. Agora o
 * arrasto ativa a 6 pt na horizontal e falha a 8 pt na vertical (a página rola),
 * e um toque parado acerta o valor por um `TapGestureHandler` à parte, que falha
 * sozinho se a página começar a rolar.
 */
export function Deslizador({ valor, min = 0, max = 100, passo = 5, rotulo, formatar, aoMudar }: {
  valor: number;
  min?: number;
  max?: number;
  passo?: number;
  /** Para o VoiceOver. */
  rotulo: string;
  formatar: (v: number) => string;
  aoMudar: (v: number) => void;
}) {
  const larguraRef = useRef(0);
  const ultimoRef = useRef(valor);
  ultimoRef.current = valor;
  const aoMudarRef = useRef(aoMudar);
  aoMudarRef.current = aoMudar;
  const arrastoRef = useRef(false);

  const aplicar = (x: number) => {
    const w = larguraRef.current - BOLA;
    if (w <= 0) return;
    const f = Math.max(0, Math.min(1, (x - BOLA / 2) / w));
    const novo = Math.round((min + f * (max - min)) / passo) * passo;
    if (novo === ultimoRef.current) return;
    ultimoRef.current = novo;
    hapticSelection();
    aoMudarRef.current(novo);
  };
  // O `x` do Gesture Handler é relativo à própria pista, em todo o gesto.
  const aoMudarDeEstado = useMemo(() => (e: PanGestureHandlerStateChangeEvent) => {
    const { state, x } = e.nativeEvent;
    if (state === State.ACTIVE) { arrastoRef.current = true; aplicar(x); return; }
    if (state === State.END || state === State.FAILED || state === State.CANCELLED) arrastoRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const aoArrastar = useMemo(() => (e: PanGestureHandlerGestureEvent) => {
    if (arrastoRef.current) aplicar(e.nativeEvent.x);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const aoTocar = useMemo(() => (e: TapGestureHandlerStateChangeEvent) => {
    if (e.nativeEvent.state === State.ACTIVE) aplicar(e.nativeEvent.x);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const f = max > min ? (Math.min(max, Math.max(min, valor)) - min) / (max - min) : 0;
  return (
    <View style={styles.linha}>
      <TapGestureHandler maxDist={8} onHandlerStateChange={aoTocar}>
      <View collapsable={false} style={styles.alvo}>
      <PanGestureHandler activeOffsetX={[-6, 6]} failOffsetY={[-8, 8]}
        onHandlerStateChange={aoMudarDeEstado} onGestureEvent={aoArrastar}>
        <View
          collapsable={false}
          onLayout={(e) => { larguraRef.current = e.nativeEvent.layout.width; }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={rotulo}
          accessibilityValue={{ min, max, now: valor, text: formatar(valor) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => {
            const p = e.nativeEvent.actionName === 'increment' ? passo : e.nativeEvent.actionName === 'decrement' ? -passo : 0;
            const novo = Math.max(min, Math.min(max, valor + p));
            if (!p || novo === valor) return;
            hapticSelection();
            aoMudarRef.current(novo);
          }}
          style={styles.pista}
        >
          <View style={styles.fundo} />
          <View style={[styles.cheio, { width: `${f * 100}%` }]} />
          <View style={[styles.bola, { left: `${f * 100}%`, marginLeft: -BOLA * f }]} />
        </View>
      </PanGestureHandler>
      </View>
      </TapGestureHandler>
      <Text style={styles.valor}>{formatar(valor)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  alvo: { flex: 1 },
  pista: { height: 36, justifyContent: 'center' },
  fundo: { position: 'absolute', left: 0, right: 0, height: 4, borderRadius: radii.pill, backgroundColor: colors.border },
  cheio: { position: 'absolute', left: 0, height: 4, borderRadius: radii.pill, backgroundColor: colors.text },
  bola: {
    position: 'absolute', width: BOLA, height: BOLA, borderRadius: BOLA / 2, backgroundColor: '#fff',
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
  },
  valor: { minWidth: 42, textAlign: 'right', fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'], color: colors.textSecondary },
});
