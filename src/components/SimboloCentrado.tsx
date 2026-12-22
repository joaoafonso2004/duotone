import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Platform, View, type StyleProp, type TextStyle } from 'react-native';
import { centroDoSimbolo, folgaDoSimbolo } from '../lib/centroDoSimbolo';

/**
 * Um símbolo do Ionicons no centro de um botão (22/12, o João: "os botões do iPhone também
 * não estão centrados no centro do botão"). Havia três acertos do triângulo, cada um num
 * ficheiro; as medidas são agora uma só tabela (`lib/centroDoSimbolo.ts`).
 *
 * - Num disco, o centro de massa do desenho fica no centro da caixa.
 * - Com `encostado` (ao lado de um texto) a caixa é a do desenho, sem a folga que o glifo
 *   traz dos lados: o espaço até ao texto é o mesmo com qualquer símbolo, e o conjunto
 *   centra-se pelo que se vê.
 */
export function SimboloCentrado({ name, size, color, style, encostado = false }: {
  name: React.ComponentProps<typeof Ionicons>['name'];
  size: number;
  color: string;
  style?: StyleProp<TextStyle>;
  encostado?: boolean;
}) {
  const folga = encostado ? folgaDoSimbolo(name) * size : 0;
  const puxa = encostado ? 0 : centroDoSimbolo(name) * size;
  return (
    <View pointerEvents="none" style={{ width: size - 2 * folga, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', flexShrink: 0, transform: [{ translateX: puxa }] }}>
        {/* No Windows a linha da letra dos ícones é mais alta do que o desenho, e ele subia 1 px. */}
        <Ionicons name={name} size={size} color={color} style={[style, Platform.OS === 'web' && { lineHeight: size }]} />
      </View>
    </View>
  );
}
