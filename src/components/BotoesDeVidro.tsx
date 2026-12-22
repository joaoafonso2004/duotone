import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors, ESCALA_MAXIMA } from '../theme';
import { SimboloCentrado } from './SimboloCentrado';

/**
 * Os botões de vidro das páginas do iPhone (nasceram na página do artista; desde 22/12
 * são os do álbum, da playlist, do podcast, da Library e dos Downloads: o "Depois" de
 * `docs/botoes-premium-maquete.html`). O metal toca música; o vidro é o resto: voltar,
 * procurar, o •••, guardar, o shuffle de uma lista, partilhar.
 *
 * O lado: 36 em cima (`LADO_DE_CIMA`) e 48 ao lado do Play (`LADO_DA_ACAO`).
 */
export const LADO_DE_CIMA = 36;
export const LADO_DA_ACAO = 48;

/** Um botão redondo de vidro (voltar, coração, shuffle), como os do perfil. */
export function BolaDeVidro({ icone, label, onPress, ativo = false, lado = 44, desligado = false, tamanho, cor = colors.text, claro = false, seleciona = true }: {
  icone: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  ativo?: boolean;
  lado?: number;
  desligado?: boolean;
  /** O tamanho do símbolo, se não for o de sempre. */
  tamanho?: number;
  cor?: string;
  /** Por cima da página (e não de uma fotografia): o vidro clareia em vez de escurecer. */
  claro?: boolean;
  /** Falso num botão que só faz (voltar, o •••): o VoiceOver não lhe chama "selecionado". */
  seleciona?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={seleciona ? { selected: ativo, disabled: desligado } : { disabled: desligado }}
      disabled={desligado} onPress={onPress} hitSlop={lado < 44 ? 10 : 6}
      style={({ pressed }) => [styles.vidro, claro && styles.vidroClaro, { width: lado, height: lado, borderRadius: lado / 2 },
        ativo && styles.vidroAtivo, pressed && styles.vidroCarregado, desligado && { opacity: 0.5 }]}>
      <SimboloCentrado name={icone} size={tamanho ?? Math.round(lado * 0.44)} color={cor} />
    </Pressable>
  );
}

/**
 * Uma pílula de vidro com o nome escrito: o Mix do artista (21/12, a C de
 * `docs/mix-artista-maquete.html`) e o Follow de um podcast. Ao lado do Play e do
 * Shuffle, do mesmo vidro: o metal fica só no Play.
 */
export function PilulaDeVidro({ icone, rotulo, label, onPress, ocupado = false, altura = 46, ativo = false, claro = false }: {
  icone?: keyof typeof Ionicons.glyphMap;
  rotulo: string;
  /** O nome para o VoiceOver, se o rótulo não chegar. */
  label?: string;
  onPress: () => void;
  ocupado?: boolean;
  altura?: number;
  ativo?: boolean;
  claro?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? rotulo} accessibilityState={{ busy: ocupado, disabled: ocupado, selected: ativo }}
      disabled={ocupado} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [styles.vidro, claro && styles.vidroClaro, styles.pilula, { height: altura, borderRadius: altura / 2 },
        ativo && styles.vidroAtivo, pressed && styles.vidroCarregado]}>
      {ocupado ? <ActivityIndicator size="small" color={colors.text} /> : icone ? <SimboloCentrado encostado name={icone} size={17} color={colors.text} /> : null}
      <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.rotuloDaPilula}>{rotulo}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  vidro: {
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(6,6,8,0.42)',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.2)',
  },
  vidroClaro: { backgroundColor: 'rgba(255,255,255,0.08)' },
  vidroAtivo: { backgroundColor: 'rgba(233,234,238,0.22)', borderColor: 'rgba(255,255,255,0.45)' },
  vidroCarregado: { backgroundColor: colors.surfacePressed },
  pilula: { flexDirection: 'row', gap: 8, paddingHorizontal: 17 },
  rotuloDaPilula: { flexShrink: 1, fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text },
});
