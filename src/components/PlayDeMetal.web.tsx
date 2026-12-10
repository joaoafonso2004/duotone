import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { ActivityIndicator, Pressable, View, type Insets, type StyleProp, type ViewStyle } from 'react-native';
import { SIMBOLO_DO_PLAY } from '../desktop/DiscoDeMetal.web';
import { marcar } from '../desktop/ui.web';
import { COR_DO_ICONE_NO_METAL } from './DiscoDeMetal';

/**
 * O par do PC de `PlayDeMetal.tsx` (24/11): o mesmo disco de metal da barra do
 * leitor, pelas regras `[data-dt~="disco-metal"]` e `reflexo` que a casca escreve
 * (desktop/DiscoDeMetal.web.ts). No PC o metal é sempre o play: não há a opção.
 */

/**
 * O triângulo do play (10/12): o da barra do leitor (`SIMBOLO_DO_PLAY`), com o centro de
 * massa no centro do quadrado. O glifo do Ionicons não tem: centrado pela caixa fica à
 * esquerda à vista, e com uma margem (a de 8/12) ficava 1,5 px à direita e meio acima
 * (medido nos prints do João). Por isso não leva margem nenhuma.
 */
export function TrianguloDoPlay({ tamanho, cor = COR_DO_ICONE_NO_METAL }: { tamanho: number; cor?: string }) {
  return <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'block' }}>
    <path d={SIMBOLO_DO_PLAY} fill={cor} />
  </svg>;
}

/**
 * Só o desenho: para um play que vive dentro de um toque maior (a linha toda). `icone`
 * troca o triângulo por outro símbolo do mesmo tamanho (o da Jam, o de parar de seguir).
 */
export function DiscoDePlay({ lado, ocupado = false, icone }: {
  lado: number; ocupado?: boolean; icone?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  const tamanho = Math.round(lado * 0.46);
  return (
    <View {...marcar('disco-metal')} style={{ width: lado, height: lado, borderRadius: lado / 2, alignItems: 'center', justifyContent: 'center' }}>
      <View {...marcar('reflexo')} />
      <View style={{ zIndex: 1 }}>
        {ocupado
          ? <ActivityIndicator size="small" color={COR_DO_ICONE_NO_METAL} />
          : icone
            ? <Ionicons name={icone} size={tamanho} color={COR_DO_ICONE_NO_METAL} />
            : <TrianguloDoPlay tamanho={tamanho} />}
      </View>
    </View>
  );
}

/** O play com o seu próprio clique. */
export function PlayDeMetal({ lado, label, onPress, desligado = false, ocupado = false, hitSlop, style }: {
  lado: number;
  label: string;
  onPress: () => void;
  desligado?: boolean;
  ocupado?: boolean;
  hitSlop?: number | Insets;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: desligado, busy: ocupado }}
      disabled={desligado} onPress={onPress} hitSlop={hitSlop}
      style={({ pressed }) => [{ width: lado, height: lado, borderRadius: lado / 2 },
        pressed && { transform: [{ scale: 0.97 }] }, desligado && { opacity: 0.5 }, style]}>
      <DiscoDePlay lado={lado} ocupado={ocupado} />
    </Pressable>
  );
}
