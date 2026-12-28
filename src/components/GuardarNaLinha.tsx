import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { useCoracaoAoCarregar } from '../hooks/useCoracaoAoCarregar';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { avisarErro } from '../lib/avisoDeRemocao';
import { alternarGuardada } from '../lib/guardarFaixa';
import { hapticDoCoracao } from '../lib/haptics';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { pedirFluidez } from '../state/fluidez';
import { savedKey, useSaved } from '../state/saved';
import { useTheme } from '../state/theme';
import { colors } from '../theme';
import type { Track } from '../types';
import { CoracaoAnimado } from './CoracaoAnimado';

/**
 * À direita de um resultado da pesquisa (22/12, `docs/iphone-depois-maquete.html`): o coração
 * no que já é teu, o "+" no resto. O "+" guarda nas Liked Songs e passa a coração no toque; o
 * menu da música abre-se a segurar na linha. Era um "+" num círculo, igual em todas, que abria
 * o menu, e o que já estava guardado só se via por um coração de 11 pt ao lado do artista.
 */
export function GuardarNaLinha({ track }: { track: Track }) {
  const guardada = useSaved((s) => s.keys.has(savedKey(track)));
  const reduzido = useReducedMotion();
  const coracao = useCoracaoAoCarregar(guardada, () => alternarGuardada(track)
    .catch((e) => avisarErro(mensagemDeErro(e, "Couldn't save the song"))));
  // A cor só de quem mostra o coração; a apagar-se fica com a última.
  const cor = useTheme((s) => (coracao.mostrada ? s.porTras.color : null));
  const ultima = useRef<string>(cor ?? colors.textSecondary);
  if (cor) ultima.current = cor;
  const acento = ultima.current;
  const troca = useRef(new Animated.Value(coracao.mostrada ? 1 : 0)).current;
  useEffect(() => {
    if (reduzido) { troca.setValue(coracao.mostrada ? 1 : 0); return; }
    pedirFluidez(260);
    Animated.timing(troca, { toValue: coracao.mostrada ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [coracao.mostrada, reduzido, troca]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={coracao.mostrada ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
      accessibilityState={{ selected: coracao.mostrada }}
      hitSlop={8}
      onPressIn={() => { hapticDoCoracao(!coracao.mostrada); coracao.onPressIn(); }}
      onPress={coracao.onPress}
      onPressOut={coracao.onPressOut}
      style={estilos.caixa}
    >
      <Animated.View style={[estilos.peca, { opacity: troca.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
        <Ionicons name="add" size={24} color={colors.textSecondary} />
      </Animated.View>
      <Animated.View style={[estilos.peca, { opacity: troca }]}>
        <CoracaoAnimado guardada={coracao.mostrada} pulso={coracao.pulso} tamanho={20} cor={colors.textSecondary} corCheio={acento} />
      </Animated.View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  caixa: { width: 28, height: 28, marginRight: -4 },
  peca: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
