import type Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type Insets, type StyleProp, type ViewStyle } from 'react-native';
import { SIMBOLO_DO_PLAY, TINTA_NO_METAL } from '../desktop/DiscoDeMetal.web';
import { FONT } from '../desktop/tokens.web';
import { marcar } from '../desktop/marcar.web';
import { SimboloCentrado } from './SimboloCentrado';

/**
 * O par do PC de `PlayDeMetal.tsx` (24/11): o mesmo disco de metal da barra do
 * leitor, pelas regras `[data-dt~="disco-metal"]` e `reflexo` que a casca escreve
 * (desktop/DiscoDeMetal.web.ts). No PC o play é sempre de metal; qual deles escolhe-se
 * nas Definições (22/12, `lib/metal.ts`).
 */

/**
 * O triângulo do play (10/12): o da barra do leitor (`SIMBOLO_DO_PLAY`), com o centro de
 * massa no centro do quadrado. O glifo do Ionicons não tem: centrado pela caixa fica à
 * esquerda à vista, e com uma margem (a de 8/12) ficava 1,5 px à direita e meio acima
 * (medido nos prints do João). Por isso não leva margem nenhuma.
 */
export function TrianguloDoPlay({ tamanho, cor = TINTA_NO_METAL }: { tamanho: number; cor?: string }) {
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
    <View {...marcar('disco-metal', 'metal-toque', lado > 40 ? 'metal-g' : lado < 32 ? 'metal-p' : '')} style={{ width: lado, height: lado, borderRadius: lado / 2, alignItems: 'center', justifyContent: 'center' }}>
      <View {...marcar('reflexo')} />
      <View style={{ zIndex: 1 }}>
        {ocupado
          ? <ActivityIndicator size="small" color={TINTA_NO_METAL} />
          : icone
            ? <SimboloCentrado name={icone} size={tamanho} color={TINTA_NO_METAL} />
            : <TrianguloDoPlay tamanho={tamanho} />}
      </View>
    </View>
  );
}

/**
 * O play de uma LINHA de lista (29/12): o mesmo metal, sem luz a viajar nem nada que o vigie.
 * São centenas de linhas, e isto é uma imagem já pintada (`--metal-disco-p`, a de 26).
 */
export function DiscoParado({ aTocar = false }: { aTocar?: boolean }) {
  return <View {...marcar('metal-parado')} style={estilos.parado}>
    {aTocar ? <SimboloCentrado name="pause" size={12} color={TINTA_NO_METAL} /> : <TrianguloDoPlay tamanho={12} />}
  </View>;
}

/** O play com o seu próprio clique. */
export function PlayDeMetal({ lado, label, onPress, desligado = false, ocupado = false, hitSlop, style, icone }: {
  lado: number;
  label: string;
  onPress: () => void;
  desligado?: boolean;
  ocupado?: boolean;
  hitSlop?: number | Insets;
  style?: StyleProp<ViewStyle>;
  /** Outro símbolo de som (o shuffle de uma vez), como no iPhone. */
  icone?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: desligado, busy: ocupado }}
      disabled={desligado} onPress={onPress} hitSlop={hitSlop}
      style={({ pressed }) => [{ width: lado, height: lado, borderRadius: lado / 2 },
        pressed && { transform: [{ scale: 0.97 }] }, desligado && { opacity: 0.5 }, style]}>
      <DiscoDePlay lado={lado} ocupado={ocupado} icone={icone} />
    </Pressable>
  );
}

/**
 * O par do PC da pílula de metal do iPhone (20/12, a fase 7): a regra `pilula-metal`
 * (os riscos ao comprido, e a luz que viaja para o outro lado ao carregar). No PC
 * não há háptica: o detente é só do iPhone.
 */
export function PilulaDeMetal({ icone, rotulo, label, onPress, desligado = false, ocupado = false, altura = 40, pequena = false, hitSlop, style }: {
  /** Só o "Support Duotone" não leva símbolo: não toca nada. */
  icone?: React.ComponentProps<typeof Ionicons>['name'];
  rotulo: string;
  label?: string;
  onPress: () => void;
  desligado?: boolean;
  ocupado?: boolean;
  altura?: number;
  /** Ao lado de botões pequenos (a barra do leitor, uma linha): letra de 13. */
  pequena?: boolean;
  /** Só no iPhone: a barra à largura da página. */
  barra?: boolean;
  hitSlop?: number | Insets;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? rotulo} accessibilityState={{ disabled: desligado, busy: ocupado }}
      disabled={desligado || ocupado} onPress={onPress} hitSlop={hitSlop}
      {...marcar('pilula-metal')}
      style={({ pressed }) => [estilos.pilula, pequena && { paddingHorizontal: 14 }, { height: altura, borderRadius: altura / 2 },
        pressed && { transform: [{ scale: 0.97 }] }, desligado && { opacity: 0.5 }, style]}>
      <View style={[estilos.dentro, pequena && { gap: 7 }]}>
        {ocupado ? <ActivityIndicator size="small" color={TINTA_NO_METAL} /> : icone ? <SimboloCentrado encostado name={icone} size={pequena ? 13 : 16} color={TINTA_NO_METAL} /> : null}
        <Text numberOfLines={1} style={[estilos.rotulo, pequena && { fontSize: 13, lineHeight: 18 }]}>{rotulo}</Text>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  parado: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  pilula: { justifyContent: 'center', paddingHorizontal: 18 },
  dentro: { zIndex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  rotulo: { flexShrink: 1, fontFamily: FONT.body, fontSize: 15, lineHeight: 20, fontWeight: '600', color: TINTA_NO_METAL },
});
