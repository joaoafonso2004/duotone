import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, View } from 'react-native';
import { depoisDoFotograma } from '../lib/fotogramas';
import { fundoDoVidro } from '../lib/vidroDaBase';
import { useAparencia } from '../state/aparencia';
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
 * editor do perfil) dizem quando está parado (`formaSe`, 24/12): até lá são o vidro desenhado
 * (`VidroDesenhado`), que o verdadeiro substitui sem se notar.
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
 * O vidro desenhado (24/12, o João escolheu a A da maquete `docs/botoes-vidro-ao-abrir-maquete.html`:
 * "já em vidro"): a imagem do Liquid Glass de um botão, medida no vídeo dele (`scripts/gerar-vidro.mjs`),
 * por cima do escuro da Customise. Uma imagem aguenta um pai transparente; o vidro do iOS não.
 */
const VIDRO_DESENHADO = require('../../assets/vidro/botao.png');
/** O PNG tem o botão (44 pt) e 2 pt de margem à volta, para o fio escuro de fora. */
const MARGEM_DO_DESENHO = 2 / 44;
function VidroDesenhado({ lado }: { lado: number }) {
  const fundo = fundoDoVidro(useAparencia((s) => s.opacidadeDoVidro));
  const margem = lado * MARGEM_DO_DESENHO;
  return (
    <>
      {fundo ? <View style={[StyleSheet.absoluteFill, { borderRadius: lado / 2, backgroundColor: fundo }]} /> : null}
      <Image source={VIDRO_DESENHADO} resizeMode="stretch" fadeDuration={0} accessible={false}
        style={{ position: 'absolute', left: -margem, top: -margem, width: lado + margem * 2, height: lado + margem * 2 }} />
    </>
  );
}

/**
 * O desenho e o verdadeiro cruzam-se. No vídeo da 9.3.1 o do iOS só se começa a ver uns 350 ms depois de
 * pedido e fica inteiro aos ~480. O desenho sai entre os 300 e os 600: se o verdadeiro chegar mais cedo,
 * os dois juntos são um nada mais claros, e o botão nunca fica sem fundo.
 */
const VIDRO_JA_SE_VE_MS = 300;
const TROCA_MS = 300;
/** Ao sair, o desenho volta depressa: a página já vai a apagar-se. */
const VOLTA_MS = 120;

/**
 * Um botão que já nasce em vidro: o desenhado, trocado pelo verdadeiro quando quem está à volta já não é
 * transparente, e outra vez o desenhado antes de se apagar. O verdadeiro só se monta da primeira vez que
 * é preciso: montado e escondido, o `expo-glass-effect` ficava a cada fotograma a ver se já se via.
 */
export function useFormarVidro(quando: boolean) {
  const [montado, setMontado] = useState(false);
  const [formado, setFormado] = useState(false);
  const desenho = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!quando) { setFormado(false); return undefined; }
    if (!montado) { setMontado(true); return undefined; }
    // Num fotograma a seguir ao de se montar: assim forma-se, em vez de aparecer feito.
    return depoisDoFotograma(() => setFormado(true));
  }, [quando, montado]);
  useEffect(() => {
    pedirFluidez(formado ? VIDRO_JA_SE_VE_MS + TROCA_MS + 80 : 400);
    const a = Animated.timing(desenho, { toValue: formado ? 0 : 1, duration: formado ? TROCA_MS : VOLTA_MS, delay: formado ? VIDRO_JA_SE_VE_MS : 0, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [formado, desenho]);
  return { montado, formado, desenho };
}

function VidroQueSeForma({ lado, ativo, desligado, quando }: { lado: number; ativo: boolean; desligado: boolean; quando: boolean }) {
  const { montado, formado, desenho } = useFormarVidro(quando);
  return (
    <>
      {montado ? <VidroAVista.Provider value={formado}><FundoDeVidro lado={lado} ativo={ativo} desligado={desligado} /></VidroAVista.Provider> : null}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: desenho }]}><VidroDesenhado lado={lado} /></Animated.View>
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
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)',
  },
  vidroClaro: { backgroundColor: 'rgba(255,255,255,0.08)' },
  vidroAtivo: { backgroundColor: 'rgba(233,234,238,0.22)', borderColor: 'rgba(255,255,255,0.45)' },
  vidroCarregado: { backgroundColor: colors.surfacePressed },
});
