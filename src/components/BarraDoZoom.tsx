import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import { ZOOM_MINIMO } from '../lib/profileImageCrop';
import { pedirFluidez } from '../state/fluidez';
import { colors } from './socialTokens';

const BOLA = 26;

/** O zoom de um recorte, para quem não usa dois dedos (Edit profile, 22/12). Uma imagem sem resolução para mais esconde-a. */
export function BarraDoZoom({ valor, teto, aoMudar }: { valor: number; teto: number; aoMudar: (zoom: number) => void }) {
  const [largura, setLargura] = useState(0);
  const serve = teto > ZOOM_MINIMO + 0.01;
  const luz = useRef(new Animated.Value(serve ? 1 : 0)).current;
  useEffect(() => {
    pedirFluidez(300);
    Animated.timing(luz, { toValue: serve ? 1 : 0, duration: 220, useNativeDriver: true }).start();
  }, [serve, luz]);
  const andar = Math.max(1, largura - BOLA);
  const parte = serve ? Math.max(0, Math.min(1, (valor - ZOOM_MINIMO) / (teto - ZOOM_MINIMO))) : 0;
  // O gesto cria-se uma vez, e lê daqui o que há de mais novo.
  const vivo = useRef({ andar, teto, parte, aoMudar, inicio: 0 });
  Object.assign(vivo.current, { andar, teto, parte, aoMudar });
  const por = (p: number) => {
    const v = vivo.current;
    v.aoMudar(ZOOM_MINIMO + Math.max(0, Math.min(1, p)) * (v.teto - ZOOM_MINIMO));
  };
  const gesto = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      const v = vivo.current;
      const toque = (e.nativeEvent.locationX - BOLA / 2) / v.andar;
      // Em cima da bola, ela não salta para o dedo; fora dela, vai lá ter.
      v.inicio = Math.abs(toque - v.parte) * v.andar < BOLA ? v.parte : toque;
      por(v.inicio);
    },
    onPanResponderMove: (_e, g) => por(vivo.current.inicio + g.dx / vivo.current.andar),
  })).current;
  return (
    <Animated.View pointerEvents={serve ? 'auto' : 'none'} style={[estilos.linha, { opacity: luz }]}>
      <Ionicons name="remove" size={20} color={colors.textSecondary} />
      <View {...gesto.panHandlers} onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={estilos.barra}
        accessible accessibilityRole="adjustable" accessibilityLabel="Zoom" accessibilityValue={{ min: 0, max: 100, now: Math.round(parte * 100) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => por(parte + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))}>
        <View pointerEvents="none" style={estilos.calha}><View style={[estilos.cheia, { width: parte * andar + BOLA / 2 }]} /></View>
        <View pointerEvents="none" style={[estilos.bola, { transform: [{ translateX: parte * andar }] }]} />
      </View>
      <Ionicons name="add" size={20} color={colors.textSecondary} />
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  barra: { flex: 1, height: 44, justifyContent: 'center' },
  calha: { height: 4, borderRadius: 2, backgroundColor: '#2b2c33', overflow: 'hidden' },
  cheia: { height: 4, backgroundColor: '#eceef3' },
  bola: { position: 'absolute', left: 0, top: (44 - BOLA) / 2, width: BOLA, height: BOLA, borderRadius: BOLA / 2, backgroundColor: '#fff',
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
});
