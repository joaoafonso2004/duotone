import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type ImageSourcePropType, type ImageStyle, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { DEGRAU_DO_REFLEXO_MS } from '../lib/luz';
import { ladoDoDesenho, LARGURA_DO_BISEL, METAIS, MOLA_DA_LUZ, PASSOS, PILULA_DO_IPHONE, RAIO_DA_BARRA, TINTA_DO_METAL, type Metal } from '../lib/metal';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useAparencia } from '../state/aparencia';
import { depoisDoMovimento, pedirFluidez } from '../state/fluidez';
import { BARRAS, DISCOS, PILULAS } from './imagensDoMetal';

/**
 * O metal dos plays do iPhone (22/12, `lib/metal.ts`): o alumínio torneado, o aço polido
 * ou o titânio escuro, à escolha no Customise ("Metal").
 *
 * A luz é calculada em cada ponto, e isso o iPhone não o faz ao vivo sem um módulo novo.
 * Leva-a feita: `PASSOS` imagens da mesma peça, com a luz em cada sítio do caminho
 * (`scripts/gerar-metal.mjs`, a conta que pinta o PC). A viagem é acender cada uma por cima
 * da anterior: são só opacidades, no driver nativo, e nada se redesenha.
 *
 * A luz só anda quando o play MUDA (nunca ao montar, nem entre músicas), ou a cada toque num
 * play que não tem pausa (`toques`): vai para o outro lado, a partir de onde está. Com menos
 * movimento muda de lado sem viajar, num degrau de opacidade.
 */

export type TintaDoMetal = {
  /** O símbolo e o texto por cima do metal. */
  cor: string;
  /** O texto secundário (o tempo do "Play song"). */
  contagem: string;
  /** O que já tocou no "Play song", por cima dos riscos. */
  polido: readonly [string, string, string];
  /** O símbolo gravado: um fio de luz por baixo nos metais claros, uma sombra no titânio. */
  gravado: TextStyle;
};
const TINTAS = Object.fromEntries(METAIS.map((m) => {
  const { cor, contagem, polido, gravado } = TINTA_DO_METAL[m];
  return [m, { cor, contagem, polido, gravado: { textShadowColor: gravado, textShadowOffset: { width: 0, height: 2 / 3 }, textShadowRadius: 0 } }];
})) as unknown as Record<Metal, TintaDoMetal>;
/** Com que se escreve no metal escolhido. */
export function useTintaDoMetal(): TintaDoMetal {
  return TINTAS[useAparencia((s) => s.metal)];
}

/**
 * As imagens da peça, umas por cima das outras. `muda` é o que faz a luz andar: cada valor
 * novo leva-a para o outro lado. Sem ele (um play que nunca muda) fica só a primeira.
 */
function LuzNoMetal({ imagens, muda, estilo, pontas }: {
  imagens: readonly ImageSourcePropType[]; muda?: boolean | number; estilo: StyleProp<ImageStyle>;
  /** O que não estica nas pontas de uma pílula, em pontos. */
  pontas?: number;
}) {
  const reduzido = useReducedMotion();
  const onde = useRef(new Animated.Value(0)).current;
  const opacidade = useRef(new Animated.Value(1)).current;
  const lado = useRef(0);
  const antes = useRef(muda);
  // As outras imagens só entram depois de o ecrã assentar: a abrir uma página basta a primeira.
  const podeMudar = muda !== undefined;
  const [todas, setTodas] = useState(false);
  useEffect(() => {
    if (!podeMudar || todas) return;
    const espera = depoisDoMovimento(() => setTodas(true));
    return () => espera.cancel();
  }, [podeMudar, todas]);
  useEffect(() => {
    if (antes.current === muda) return;
    antes.current = muda;
    lado.current = 1 - lado.current;
    setTodas(true);
    pedirFluidez(1100);
    if (reduzido) {
      onde.setValue(lado.current);
      Animated.sequence([
        Animated.timing(opacidade, { toValue: 0.6, duration: DEGRAU_DO_REFLEXO_MS / 2, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(opacidade, { toValue: 1, duration: DEGRAU_DO_REFLEXO_MS / 2, easing: Easing.linear, useNativeDriver: true }),
      ]).start();
      return;
    }
    Animated.spring(onde, { toValue: lado.current, ...MOLA_DA_LUZ, useNativeDriver: true }).start();
  }, [muda, reduzido, onde, opacidade]);
  const cantos = pontas ? { capInsets: { top: 0, bottom: 0, left: pontas, right: pontas } } : null;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: opacidade }]}>
      {(todas ? imagens : imagens.slice(0, 1)).map((imagem, i) => (
        <Animated.Image key={i} source={imagem} resizeMode="stretch" fadeDuration={0} {...cantos}
          style={[styles.camada, estilo, i > 0 && {
            opacity: onde.interpolate({ inputRange: [(i - 1) / (PASSOS - 1), i / (PASSOS - 1)], outputRange: [0, 1], extrapolate: 'clamp' }),
          }]} />
      ))}
    </Animated.View>
  );
}

export function DiscoDeMetal({ lado, aTocar, toques, children, style }: {
  lado: number;
  /** O estado de agora: a luz viaja quando muda. */
  aTocar?: boolean;
  /** Quantas vezes se carregou, num play que não tem pausa: a luz viaja a cada uma. */
  toques?: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const imagens = DISCOS[useAparencia((s) => s.metal)][ladoDoDesenho(lado)];
  const tamanho = { width: lado, height: lado };
  return (
    <View style={[tamanho, { borderRadius: lado / 2 }, styles.sombra, style]}>
      <LuzNoMetal imagens={imagens} muda={toques ?? aTocar} estilo={tamanho} />
      <View style={styles.icone}>{children}</View>
    </View>
  );
}

/** O ícone dentro do disco de metal quando `ligado`; sem ele, o ícone sozinho, como estava. */
export function NoMetal({ ligado, lado, aTocar, children }: { ligado: boolean; lado: number; aTocar: boolean; children: React.ReactNode }) {
  return ligado ? <DiscoDeMetal lado={lado} aTocar={aTocar}>{children}</DiscoDeMetal> : <>{children}</>;
}

/**
 * O metal de uma pílula (22/12): os riscos ao comprido, e a luz a viajar a cada toque
 * (`toques`). A imagem tem as pontas e um meio que estica (`capInsets`); desenha-se à altura
 * dela e escala-se à do botão, para o chanfro e as pontas não se deformarem.
 *
 * Enche o pai, que dá a altura; `children` fica por cima da face e por dentro do bisel (o
 * que já tocou, no "Play song").
 */
export function FundoDaPilulaDeMetal({ altura, toques, barra = false, children }: {
  altura: number; toques?: number;
  /** Com os cantos de um botão largo (`raioDaBarra`), em vez das pontas redondas. */
  barra?: boolean; children?: React.ReactNode;
}) {
  const metal = useAparencia((s) => s.metal);
  const [largura, setLargura] = useState(0);
  const escala = altura / PILULA_DO_IPHONE.altura;
  const raio = barra ? raioDaBarra(altura) : altura / 2;
  const inteira = { width: largura / escala, height: PILULA_DO_IPHONE.altura };
  return (
    <View pointerEvents="none" onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
      style={[StyleSheet.absoluteFill, styles.pilula, { borderRadius: raio, backgroundColor: TINTA_DO_METAL[metal].fundo }]}>
      {largura > 0 ? (
        <View style={[styles.camada, inteira, { transformOrigin: 'top left', transform: [{ scale: escala }] }]}>
          <LuzNoMetal imagens={(barra ? BARRAS : PILULAS)[metal]} muda={toques} estilo={inteira} pontas={PILULA_DO_IPHONE.ponta} />
        </View>
      ) : null}
      {children ? <View style={[styles.dentro, { borderRadius: raio - LARGURA_DO_BISEL }]}>{children}</View> : null}
    </View>
  );
}

/** O raio de uma barra de metal com esta altura (12 a 48, à escala dela). */
export const raioDaBarra = (altura: number): number => (RAIO_DA_BARRA * altura) / PILULA_DO_IPHONE.altura;

const styles = StyleSheet.create({
  // Com fundo, o iPhone faz a sombra pela forma; sem ele, lia o desenho todo para a calcular.
  // O fundo escuro só se vê no fio da borda, e separa o metal do que está atrás.
  sombra: { backgroundColor: '#0c0d10', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 5, shadowOffset: { width: 0, height: 4 } },
  camada: { position: 'absolute', left: 0, top: 0 },
  icone: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  pilula: { overflow: 'hidden', borderCurve: 'continuous' },
  dentro: {
    position: 'absolute', left: LARGURA_DO_BISEL, right: LARGURA_DO_BISEL, top: LARGURA_DO_BISEL, bottom: LARGURA_DO_BISEL,
    overflow: 'hidden', borderCurve: 'continuous',
  },
});
