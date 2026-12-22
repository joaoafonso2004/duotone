import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { colors } from '../theme';
import { SimboloCentrado } from './SimboloCentrado';

/**
 * Os botões de vidro das páginas do iPhone (nasceram na página do artista; desde 22/12
 * estão em cima de todas: voltar, procurar, o •••). O metal toca música; os botões ao lado
 * do Play (guardar, o shuffle, partilhar) são cortes de seda (`Seda.tsx`).
 */
export const LADO_DE_CIMA = 36;

/** Um botão redondo de vidro (voltar, coração, shuffle), como os do perfil. */
export function BolaDeVidro({ icone, label, onPress, ativo = false, lado = 44, desligado = false, tamanho, cor = colors.text, claro = false, seleciona = true, desenho }: {
  icone?: keyof typeof Ionicons.glyphMap;
  /** Em vez de um símbolo do Ionicons (a moldura da gaveta). */
  desenho?: React.ReactNode;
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
      {desenho ?? (icone ? <SimboloCentrado name={icone} size={tamanho ?? Math.round(lado * 0.44)} color={cor} /> : null)}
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
});
