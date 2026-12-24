import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { depoisDoFotograma } from '../lib/fotogramas';
import { pedirFluidez } from '../state/fluidez';
import { colors } from '../theme';
import { SimboloCentrado } from './SimboloCentrado';
import { useVidro, Vidro } from './Vidro';
import { VidroAVista } from './vidroAVista';

/**
 * Os botões de vidro das páginas do iPhone (nasceram na página do artista; desde 22/12
 * estão em cima de todas: voltar, procurar, o •••). O metal toca música; os botões ao lado
 * do Play (guardar, o shuffle, partilhar) são cortes de seda (`Seda.tsx`).
 *
 * Com o Liquid Glass são o vidro da barra de baixo (23/12, o João: "não achas que estes
 * botões deviam ser vidro como estes?"); sem ele (outro iOS, ou desligado na Customise), o
 * círculo translúcido de sempre. Os que vivem dentro do que se apaga por opacidade (o leitor, o
 * editor do perfil) dizem quando está parado (`formaSe`, 24/12): até lá são o círculo, e o vidro
 * forma-se por cima dele.
 */
export const LADO_DE_CIMA = 36;

/**
 * O vidro de um botão redondo, por trás do símbolo: a opacidade e o desfocado são os da
 * Customise, os mesmos do mini leitor, sem mínimos (24/12, o João: "devem aplicar-se a esses
 * botões também"). Quem garante o branco sobre uma fotografia clara é a `SOMBRA_NO_VIDRO`.
 */
export function FundoDeVidro({ lado, ativo = false, desligado = false }: { lado: number; ativo?: boolean; desligado?: boolean }) {
  const raio = lado / 2;
  return (
    <Vidro interativo={!desligado} style={[StyleSheet.absoluteFill, { borderRadius: raio }]}>
      {ativo ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: raio, backgroundColor: 'rgba(233,234,238,0.22)' }]} /> : null}
    </Vidro>
  );
}

/**
 * O círculo só se apaga com o vidro já por cima (24/12, o vídeo da 9.3.0): o do iOS começa a ver-se
 * ~150 ms depois de pedido, e pelo meio o botão ficava sem fundo nenhum.
 */
const VIDRO_JA_SE_VE_MS = 280;

/**
 * O círculo de sempre, que passa a vidro quando quem está à volta já não é transparente, e volta a
 * círculo antes de se apagar. O vidro só se monta da primeira vez que é preciso: montado e escondido,
 * o `expo-glass-effect` ficava a cada fotograma a ver se já se via.
 */
function VidroQueSeForma({ lado, ativo, desligado, quando }: { lado: number; ativo: boolean; desligado: boolean; quando: boolean }) {
  const [montado, setMontado] = useState(false);
  const [formado, setFormado] = useState(false);
  const circulo = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!quando) { setFormado(false); return undefined; }
    if (!montado) { setMontado(true); return undefined; }
    // Num fotograma a seguir ao de se montar: assim forma-se, em vez de aparecer feito.
    return depoisDoFotograma(() => setFormado(true));
  }, [quando, montado]);
  useEffect(() => {
    pedirFluidez(formado ? VIDRO_JA_SE_VE_MS + 300 : 400);
    const a = Animated.timing(circulo, { toValue: formado ? 0 : 1, duration: 220, delay: formado ? VIDRO_JA_SE_VE_MS : 0, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [formado, circulo]);
  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.vidro, { borderRadius: lado / 2, opacity: circulo }]} />
      {montado ? <VidroAVista.Provider value={formado}><FundoDeVidro lado={lado} ativo={ativo} desligado={desligado} /></VidroAVista.Provider> : null}
    </>
  );
}

/** A sombra do próprio símbolo em cima do vidro. */
export const SOMBRA_NO_VIDRO = { shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 3, shadowOffset: { width: 0, height: 0 } } as const;

/** Um botão redondo de vidro (voltar, coração, shuffle), como os do perfil. */
export function BolaDeVidro({ icone, label, onPress, ativo = false, lado = 44, desligado = false, tamanho, cor = colors.text, claro = false, seleciona = true, desenho, formaSe }: {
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
  /** Só onde quem está à volta se apaga por opacidade (o vidro do iOS não a aguenta): já está todo à vista. */
  formaSe?: boolean;
}) {
  const deVidro = useVidro();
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
        {formaSe === undefined ? <FundoDeVidro lado={lado} ativo={ativo} desligado={desligado} />
          : <VidroQueSeForma lado={lado} ativo={ativo} desligado={desligado} quando={formaSe} />}
        <View pointerEvents="none" style={[SOMBRA_NO_VIDRO, desligado && { opacity: 0.5 }]}>{simbolo}</View>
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
