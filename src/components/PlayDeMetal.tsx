import type Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type Insets, type StyleProp, type ViewStyle } from 'react-native';
import { detente } from '../lib/haptics';
import { useAparencia } from '../state/aparencia';
import { colors, ESCALA_MAXIMA } from '../theme';
import { DiscoDeMetal, FundoDaPilulaDeMetal, raioDaBarra, useTintaDoMetal } from './DiscoDeMetal';
import { SimboloCentrado } from './SimboloCentrado';

/**
 * Os plays redondos da app (24/11, o João: "o botão de play do song of the moment
 * deve ser o metálico, assim como todos os play buttons da app"): o disco de metal
 * do leitor (`DiscoDeMetal`) na Daily mix, no perfil, na página do artista, numa
 * playlist e numa música de uma conversa.
 *
 * Segue a opção "Play button" da Personalização, como o leitor: com outra que não
 * o metal fica o disco claro de sempre (o "Filled"). O metal é o do Customise
 * (`lib/metal.ts`). Quase todos não têm pausa: a luz dá um quarto de volta a cada toque (22/12).
 * Com `aTocar` (a música do perfil) o símbolo muda, e a luz viaja quando muda o estado.
 *
 * O PC tem o seu par (`PlayDeMetal.web.tsx`), com o metal em CSS da barra.
 *
 * O metal é só para o que faz som (20/12, a fase 7 da auditoria): o play, o shuffle de
 * uma vez, o Mix, o "Play here". Cada um tem o detente háptico (`detente`, em
 * `lib/haptics.ts`), e o `test-metal-so-no-som.ts` falha se o metal for parar a um
 * botão que não toca.
 */

/** Só o desenho: para um play que vive dentro de um toque maior (a linha toda). */
export function DiscoDePlay({ lado, ocupado = false, icone: outro, toques, aTocar }: {
  lado: number; ocupado?: boolean;
  /** Só num play que também pausa. */
  aTocar?: boolean;
  /** Quantas vezes se carregou: a luz do metal roda a cada uma. */
  toques?: number;
  /** Outro símbolo no lugar do triângulo (10/12, o mesmo do par do PC). */
  icone?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  const metal = useAparencia((s) => s.play) === 'metal';
  const tinta = useTintaDoMetal();
  const cor = metal ? tinta.cor : colors.bg;
  const icone = ocupado
    ? <ActivityIndicator size="small" color={cor} />
    : <SimboloCentrado name={outro ?? (aTocar ? 'pause' : 'play')} size={Math.round(lado * (outro && outro !== 'play' ? 0.46 : 0.42))} color={cor} style={metal && tinta.gravado} />;
  if (metal) return <DiscoDeMetal lado={lado} aTocar={aTocar} toques={aTocar === undefined ? toques : undefined}>{icone}</DiscoDeMetal>;
  return <View style={[styles.cheio, { width: lado, height: lado, borderRadius: lado / 2 }]}>{icone}</View>;
}

/** O play com o seu próprio toque (e o detente). */
export function PlayDeMetal({ lado, label, onPress, desligado = false, ocupado = false, hitSlop, style, icone, aTocar }: {
  lado: number;
  label: string;
  onPress: () => void;
  desligado?: boolean;
  ocupado?: boolean;
  hitSlop?: number | Insets;
  style?: StyleProp<ViewStyle>;
  /** Só num play que também pausa: a tocar mostra a pausa. */
  aTocar?: boolean;
  /** Outro símbolo de som (o shuffle de uma vez) no lugar do triângulo. */
  icone?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  const [toques, setToques] = useState(0);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: desligado, busy: ocupado }}
      disabled={desligado} onPress={() => { setToques((n) => n + 1); onPress(); }} hitSlop={hitSlop} {...detente}
      style={({ pressed }) => [{ width: lado, height: lado, borderRadius: lado / 2 },
        pressed && { transform: [{ scale: 0.96 }] }, desligado && { opacity: 0.5 }, style]}>
      <DiscoDePlay lado={lado} ocupado={ocupado} icone={icone} toques={toques} aTocar={aTocar} />
    </Pressable>
  );
}

/**
 * Um botão de som com rótulo (20/12, a fase 7): o metal do play numa pílula, como o
 * "Play song" do Discover, com o detente. Com outro "Play button" no Customise fica
 * a pílula clara, como o disco.
 */
export function PilulaDeMetal({ icone, rotulo, label, onPress, desligado = false, ocupado = false, altura = 40, barra = false, hitSlop, style }: {
  /** Só o "Support Duotone" não leva símbolo: não toca nada. */
  icone?: React.ComponentProps<typeof Ionicons>['name'];
  rotulo: string;
  /** O nome para o VoiceOver, se o rótulo não chegar. */
  label?: string;
  onPress: () => void;
  desligado?: boolean;
  ocupado?: boolean;
  altura?: number;
  /** À largura da página, com cantos em vez das pontas redondas (22/12). */
  barra?: boolean;
  hitSlop?: number | Insets;
  style?: StyleProp<ViewStyle>;
}) {
  const metal = useAparencia((s) => s.play) === 'metal';
  const tinta = useTintaDoMetal();
  const cor = metal ? tinta.cor : colors.bg;
  const [toques, setToques] = useState(0);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? rotulo} accessibilityState={{ disabled: desligado, busy: ocupado }}
      disabled={desligado || ocupado} onPress={() => { setToques((n) => n + 1); onPress(); }} hitSlop={hitSlop} {...detente}
      style={({ pressed }) => [styles.pilula, { height: altura, borderRadius: barra ? raioDaBarra(altura) : altura / 2 }, metal ? styles.sombra : styles.cheio,
        pressed && { transform: [{ scale: 0.97 }] }, desligado && { opacity: 0.5 }, style]}>
      {metal ? <FundoDaPilulaDeMetal altura={altura} toques={toques} barra={barra} /> : null}
      {ocupado ? <ActivityIndicator size="small" color={cor} /> : icone ? <SimboloCentrado encostado name={icone} size={16} color={cor} style={metal && tinta.gravado} /> : null}
      <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.rotulo, { color: cor }, metal && tinta.gravado]}>{rotulo}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cheio: { backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  pilula: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 18, borderCurve: 'continuous',
  },
  // Com fundo, a sombra faz-se pela forma (como no disco); o metal corta-se sozinho.
  sombra: { backgroundColor: '#0c0d10', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 4, shadowOffset: { width: 0, height: 3 } },
  rotulo: { flexShrink: 1, fontSize: 15, lineHeight: 20, fontWeight: '600' },
});
