import React, { useEffect, useRef } from 'react';
import { Animated, Image, View } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { corDaSetaNova } from '../lib/seda';
import { pedirFluidez } from '../state/fluidez';
import { useTheme } from '../state/theme';

const SETA = require('../../assets/seda/seta.png');
const NOVA = require('../../assets/seda/seta-nova.png');

/** A cor da seta nova: a outra cor do tecido (a da capa, ou o cinzento do Steel). */
export const useCorDaSetaNova = (acesa = true): string | null => useTheme((s) => (acesa ? corDaSetaNova(s.tecido) : null));

/**
 * O símbolo do shuffle (22/12, `docs/smart-shuffle-maquete.html`, "Onde não cabe tecido"). Com
 * o Smart shuffle, a seta que entra leva a outra cor da capa, em vez do ponto âmbar ao canto.
 * A cor nova acende-se por cima da outra; nada muda de sítio. No PC, `SimboloDoShuffle.web.tsx`.
 */
export function SimboloDoShuffle({ tamanho, cor, inteligente = false, corNova }: {
  tamanho: number; cor: string; inteligente?: boolean;
  /** Se não for a de sempre (`useCorDaSetaNova`). */
  corNova?: string;
}) {
  // Só o Smart shuffle a mostra: apagada, a passagem de cor de cada música não redesenha o
  // símbolo. Ao apagar-se fica com a última, para a seta não mudar de cor a meio.
  const agora = useCorDaSetaNova(inteligente && !corNova);
  const ultima = useRef(agora);
  if (agora) ultima.current = agora;
  const daCapa = ultima.current ?? cor;
  const reduzido = useReducedMotion();
  const aceso = useRef(new Animated.Value(inteligente ? 1 : 0)).current;
  const antes = useRef(inteligente);
  useEffect(() => {
    if (antes.current === inteligente) return;
    antes.current = inteligente;
    if (reduzido) { aceso.setValue(inteligente ? 1 : 0); return; }
    pedirFluidez(560);
    Animated.timing(aceso, { toValue: inteligente ? 1 : 0, duration: 480, useNativeDriver: true }).start();
  }, [inteligente, reduzido, aceso]);
  const caixa = { position: 'absolute' as const, left: 0, top: 0, width: tamanho, height: tamanho };
  return (
    <View pointerEvents="none" style={{ width: tamanho, height: tamanho }}>
      <Image source={SETA} fadeDuration={0} tintColor={cor} style={caixa} />
      <Animated.View style={[caixa, { opacity: aceso.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
        <Image source={NOVA} fadeDuration={0} tintColor={cor} style={caixa} />
      </Animated.View>
      <Animated.View style={[caixa, { opacity: aceso }]}>
        <Image source={NOVA} fadeDuration={0} tintColor={corNova ?? daCapa} style={caixa} />
      </Animated.View>
    </View>
  );
}
