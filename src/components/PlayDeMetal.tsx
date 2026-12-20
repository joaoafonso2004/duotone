import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type Insets, type StyleProp, type ViewStyle } from 'react-native';
import { detente } from '../lib/haptics';
import { useAparencia } from '../state/aparencia';
import { colors, ESCALA_MAXIMA } from '../theme';
import { COR_DO_ICONE_NO_METAL, CORES_DO_METAL, DiscoDeMetal } from './DiscoDeMetal';

/**
 * Os plays redondos da app (24/11, o João: "o botão de play do song of the moment
 * deve ser o metálico, assim como todos os play buttons da app"): o disco de metal
 * do leitor (`DiscoDeMetal`) na Daily mix, no perfil, na página do artista, numa
 * playlist e numa música de uma conversa.
 *
 * Segue a opção "Play button" da Personalização, como o leitor: com outra que não
 * o metal fica o disco claro de sempre (o "Filled"). O laço não roda: estes não
 * têm pausa, e rodar só quando o play muda é a regra do disco.
 *
 * O PC tem o seu par (`PlayDeMetal.web.tsx`), com o metal em CSS da barra.
 *
 * O metal é só para o que faz som (20/12, a fase 7 da auditoria): o play, o shuffle de
 * uma vez, o Mix, o "Play here". Cada um tem o detente háptico (`detente`, em
 * `lib/haptics.ts`), e o `test-metal-so-no-som.ts` falha se o metal for parar a um
 * botão que não toca.
 */

/** Só o desenho: para um play que vive dentro de um toque maior (a linha toda). */
export function DiscoDePlay({ lado, ocupado = false, icone: outro }: {
  lado: number; ocupado?: boolean;
  /** Outro símbolo no lugar do triângulo (10/12, o mesmo do par do PC); simétrico, sem margem. */
  icone?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  const metal = useAparencia((s) => s.play) === 'metal';
  const cor = metal ? COR_DO_ICONE_NO_METAL : colors.bg;
  const icone = ocupado
    ? <ActivityIndicator size="small" color={cor} />
    : outro && outro !== 'play'
      ? <Ionicons name={outro} size={Math.round(lado * 0.46)} color={cor} />
      // O `marginLeft` acerta o centro ótico do triângulo.
      : <Ionicons name="play" size={Math.round(lado * 0.42)} color={cor} style={{ marginLeft: Math.round(lado * 0.06) }} />;
  if (metal) return <DiscoDeMetal lado={lado} aTocar={false}>{icone}</DiscoDeMetal>;
  return <View style={[styles.cheio, { width: lado, height: lado, borderRadius: lado / 2 }]}>{icone}</View>;
}

/** O play com o seu próprio toque (e o detente). */
export function PlayDeMetal({ lado, label, onPress, desligado = false, ocupado = false, hitSlop, style, icone }: {
  lado: number;
  label: string;
  onPress: () => void;
  desligado?: boolean;
  ocupado?: boolean;
  hitSlop?: number | Insets;
  style?: StyleProp<ViewStyle>;
  /** Outro símbolo de som (o shuffle de uma vez) no lugar do triângulo. */
  icone?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: desligado, busy: ocupado }}
      disabled={desligado} onPress={onPress} hitSlop={hitSlop} {...detente}
      style={({ pressed }) => [{ width: lado, height: lado, borderRadius: lado / 2 },
        pressed && { transform: [{ scale: 0.96 }] }, desligado && { opacity: 0.5 }, style]}>
      <DiscoDePlay lado={lado} ocupado={ocupado} icone={icone} />
    </Pressable>
  );
}

/**
 * Um botão de som com rótulo (20/12, a fase 7): o metal do play numa pílula, como o
 * "Play song" do Discover, com o detente. Com outro "Play button" no Customise fica
 * a pílula clara, como o disco.
 */
export function PilulaDeMetal({ icone, rotulo, label, onPress, desligado = false, ocupado = false, altura = 40, hitSlop, style }: {
  icone: React.ComponentProps<typeof Ionicons>['name'];
  rotulo: string;
  /** O nome para o VoiceOver, se o rótulo não chegar. */
  label?: string;
  onPress: () => void;
  desligado?: boolean;
  ocupado?: boolean;
  altura?: number;
  hitSlop?: number | Insets;
  style?: StyleProp<ViewStyle>;
}) {
  const metal = useAparencia((s) => s.play) === 'metal';
  const cor = metal ? COR_DO_ICONE_NO_METAL : colors.bg;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? rotulo} accessibilityState={{ disabled: desligado, busy: ocupado }}
      disabled={desligado || ocupado} onPress={onPress} hitSlop={hitSlop} {...detente}
      style={({ pressed }) => [styles.pilula, { height: altura, borderRadius: altura / 2 }, !metal && styles.cheio,
        pressed && { transform: [{ scale: 0.97 }] }, desligado && { opacity: 0.5 }, style]}>
      {metal ? (
        <>
          <LinearGradient pointerEvents="none" colors={CORES_DO_METAL} locations={PARAGENS} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
          <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.34)', 'rgba(255,255,255,0)']} style={styles.brilho} />
          <LinearGradient pointerEvents="none" colors={ARESTA_DE_CIMA} locations={PARAGENS_DA_ARESTA} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.arestaDeCima} />
          <LinearGradient pointerEvents="none" colors={ARESTA_DE_BAIXO} locations={PARAGENS_DA_ARESTA} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.arestaDeBaixo} />
        </>
      ) : null}
      {ocupado ? <ActivityIndicator size="small" color={cor} /> : <Ionicons name={icone} size={16} color={cor} />}
      <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.rotulo, { color: cor }]}>{rotulo}</Text>
    </Pressable>
  );
}

const PARAGENS = [0, 0.48, 1] as const;
/** As arestas do metal do Discover: luz em cima e sombra em baixo, apagadas onde a pílula curva. */
const ARESTA_DE_CIMA = ['rgba(255,255,255,0)', 'rgba(255,255,255,0.4)', 'rgba(255,255,255,0.4)', 'rgba(255,255,255,0)'] as const;
const ARESTA_DE_BAIXO = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0)'] as const;
const PARAGENS_DA_ARESTA = [0, 0.16, 0.84, 1] as const;

const styles = StyleSheet.create({
  cheio: { backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  pilula: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 16,
    overflow: 'hidden', borderCurve: 'continuous', backgroundColor: CORES_DO_METAL[1],
  },
  brilho: { position: 'absolute', left: 0, right: 0, top: 0, height: '50%' },
  arestaDeCima: { position: 'absolute', left: 0, right: 0, top: 0, height: StyleSheet.hairlineWidth * 3 },
  arestaDeBaixo: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth * 3 },
  rotulo: { flexShrink: 1, fontSize: 15, lineHeight: 19, fontWeight: '600' },
});
