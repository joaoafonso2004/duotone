import React from 'react';
import { Image, View } from 'react-native';
import type { PoseDoVazio } from '../lib/luz';

/**
 * O símbolo da Duotone num vazio (8/12, o João: "caso não haja mesmo o que mostrar
 * deve aparecer o símbolo do DUOTONE e não dois círculos"). Era um par de discos
 * soltos numa pose por estado (C10, 1/11), que não era o símbolo. Agora é o
 * símbolo a sério (`assets/simbolo.png`: o do ícone, recortado e sem a orla solta
 * do canto que o `auth-logo.png` traz). As duas plataformas: o `Empty` do PC e o
 * `EmptyState` do iPhone. Sem rede ou numa falha (`eclipse`) fica apagado.
 * É decoração: o título e a frase do vazio é que o dizem, por isso não chega ao VoiceOver.
 */
const ALTURA = 52;
const LARGURA = Math.round((ALTURA * 331) / 240);

export function SimboloDoVazio({ pose }: { pose: PoseDoVazio }) {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ marginBottom: 10, opacity: pose === 'eclipse' ? 0.45 : 0.92 }}>
      <Image source={require('../../assets/simbolo.png')} style={{ width: LARGURA, height: ALTURA }} resizeMode="contain" />
    </View>
  );
}
