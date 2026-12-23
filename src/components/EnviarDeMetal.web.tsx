import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, View } from 'react-native';
import { TINTA_NO_METAL } from '../desktop/DiscoDeMetal.web';
import { marcar } from '../desktop/ui.web';

/** O par do PC (`EnviarDeMetal.tsx`): o disco da barra, com o símbolo a virar por CSS. Saiu do `SocialPc` a 23/12, para o grupo ter o mesmo. */
export function EnviarDeMetal({ musica = false, label, onPress, desligado = false, lado = 36 }: {
  musica?: boolean; label: string; onPress: () => void; desligado?: boolean; lado?: number;
}) {
  return (
    <Pressable {...marcar('disco-metal', 'metal-toque', musica ? '' : 'com-texto')} accessibilityRole="button"
      accessibilityLabel={label} accessibilityState={{ disabled: desligado }}
      disabled={desligado} onPress={onPress}
      style={{ width: lado, height: lado, borderRadius: lado / 2, alignItems: 'center', justifyContent: 'center', opacity: desligado ? 0.42 : 1 }}>
      <View {...marcar('reflexo')} />
      <View {...marcar('vira')} style={{ zIndex: 1 }}><Ionicons name={musica ? 'musical-note' : 'arrow-up'} size={Math.round(lado / 2)} color={TINTA_NO_METAL} /></View>
    </Pressable>
  );
}
