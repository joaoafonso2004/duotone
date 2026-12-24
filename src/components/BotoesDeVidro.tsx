import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from '../theme';
import { SimboloCentrado } from './SimboloCentrado';
import { useVidro, Vidro } from './Vidro';

/**
 * Os botões de vidro das páginas do iPhone (nasceram na página do artista; desde 22/12
 * estão em cima de todas: voltar, procurar, o •••). O metal toca música; os botões ao lado
 * do Play (guardar, o shuffle, partilhar) são cortes de seda (`Seda.tsx`).
 *
 * Com o Liquid Glass são o vidro da barra de baixo (23/12, o João: "não achas que estes
 * botões deviam ser vidro como estes?"); sem ele (outro iOS, ou desligado na Customise), o
 * círculo translúcido de sempre. Os que vivem dentro do que se apaga (o leitor, o editor do
 * perfil) ficam no de sempre: `vidro={false}`.
 */
export const LADO_DE_CIMA = 36;

/** O escuro por baixo do vidro, em %: sobre a página, e sobre uma fotografia ou a seda. */
const ESCURO = { pagina: 15, fotografia: 35 } as const;

/** O vidro de um botão redondo, por trás do símbolo. */
export function FundoDeVidro({ lado, claro = false, ativo = false, desligado = false }: { lado: number; claro?: boolean; ativo?: boolean; desligado?: boolean }) {
  const raio = lado / 2;
  return (
    <Vidro semDesfocado interativo={!desligado} escuro={claro ? ESCURO.pagina : ESCURO.fotografia} style={[StyleSheet.absoluteFill, { borderRadius: raio }]}>
      {ativo ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: raio, backgroundColor: 'rgba(233,234,238,0.22)' }]} /> : null}
    </Vidro>
  );
}

/** Um botão redondo de vidro (voltar, coração, shuffle), como os do perfil. */
export function BolaDeVidro({ icone, label, onPress, ativo = false, lado = 44, desligado = false, tamanho, cor = colors.text, claro = false, seleciona = true, desenho, vidro = true }: {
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
  /** Falso onde quem está à volta se apaga por opacidade: o vidro do iOS não a aguenta. */
  vidro?: boolean;
}) {
  const deVidro = useVidro() && vidro;
  const simbolo = desenho ?? (icone ? <SimboloCentrado name={icone} size={tamanho ?? Math.round(lado * 0.44)} color={cor} /> : null);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={seleciona ? { selected: ativo, disabled: desligado } : { disabled: desligado }}
      disabled={desligado} onPress={onPress} hitSlop={lado < 44 ? 10 : 6}
      style={({ pressed }) => (deVidro ? [styles.centro, { width: lado, height: lado }]
        : [styles.centro, styles.vidro, claro && styles.vidroClaro, { width: lado, height: lado, borderRadius: lado / 2 },
          ativo && styles.vidroAtivo, pressed && styles.vidroCarregado, desligado && { opacity: 0.5 }])}>
      {/* O toque é do vidro, que lhe responde: o símbolo deixa-o passar. */}
      {deVidro ? <>
        <FundoDeVidro lado={lado} claro={claro} ativo={ativo} desligado={desligado} />
        <View pointerEvents="none" style={desligado && { opacity: 0.5 }}>{simbolo}</View>
      </> : simbolo}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  centro: { alignItems: 'center', justifyContent: 'center' },
  vidro: {
    backgroundColor: 'rgba(6,6,8,0.42)',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.2)',
  },
  vidroClaro: { backgroundColor: 'rgba(255,255,255,0.08)' },
  vidroAtivo: { backgroundColor: 'rgba(233,234,238,0.22)', borderColor: 'rgba(255,255,255,0.45)' },
  vidroCarregado: { backgroundColor: colors.surfacePressed },
});
