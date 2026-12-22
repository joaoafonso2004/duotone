import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { DEGRAU_DO_REFLEXO_MS, voltaDoDisco } from '../lib/luz';
import {
  BISEL_DA_PILULA, CORRIDA_DA_PILULA, ladoDoDesenho, LARGURA_DO_BISEL, METAIS, PARAGENS_DO_BISEL, TINTA_DO_METAL, type Metal,
} from '../lib/metal';
import { SOLTAR } from '../lib/movimento';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useAparencia } from '../state/aparencia';
import { pedirFluidez } from '../state/fluidez';
import { DISCOS, PILULAS } from './imagensDoMetal';

/**
 * O metal dos plays do iPhone (22/12, `lib/metal.ts`): o alumínio torneado, o aço polido
 * ou o titânio escuro, à escolha no Customise ("Metal"). Até aqui eram três cinzentos num
 * degradê com um brilho por cima, e o João: "não parece metal de todo".
 *
 * Duas imagens, desenhadas pela mesma função que pinta o PC (`scripts/gerar-metal.mjs`), a
 * 3 píxeis por ponto e perto do tamanho em que se veem:
 *  - o corpo (os riscos do torno, o sulco e o bisel polido), que está parado;
 *  - a luz, que roda por cima. É um `transform` no driver nativo: nada se redesenha, e não
 *    há máscaras nem `mixBlendMode` (o de antes obrigava o iPhone a compor à parte).
 *
 * A luz roda como sempre rodou, e só quando o play MUDA (nunca ao montar, nem entre
 * músicas): na pausa trava como um prato de gira-discos, meia volta a perder velocidade (o
 * travão); no play arranca, um quarto de volta com ressalto (a mola SOLTAR). Sempre no mesmo
 * sentido, a partir de onde está. Um play sem pausa (o de uma playlist) dá o quarto de volta
 * a cada toque (`toques`). Com menos movimento muda de ângulo sem rodar, num degrau de opacidade.
 */

/**
 * O travão do PC (a curva `travar`, 1033 ms): 90 % do caminho aos ~400 ms, a perder
 * velocidade como um prato a parar. 1 - e^(-kt), com k tal que aos 0,387 vá a 0,9.
 */
export const DURACAO_DO_TRAVAO = 1033;
const K_DO_TRAVAO = Math.log(10) / (400 / DURACAO_DO_TRAVAO);
export const travao = (t: number) => (1 - Math.exp(-K_DO_TRAVAO * t)) / (1 - Math.exp(-K_DO_TRAVAO));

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

export function DiscoDeMetal({ lado, aTocar, toques = 0, children, style }: {
  lado: number;
  /** O estado de agora: a luz roda quando muda. */
  aTocar: boolean;
  /** Quantas vezes se carregou, num play que não tem pausa: a luz roda a cada uma. */
  toques?: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reduzido = useReducedMotion();
  const { corpo, luz } = DISCOS[useAparencia((s) => s.metal)][ladoDoDesenho(lado)];
  // O ângulo em graus, acumulado: o prato só anda para a frente.
  const angulo = useRef(new Animated.Value(0)).current;
  const opacidade = useRef(new Animated.Value(1)).current;
  const onde = useRef(0);
  const antes = useRef(aTocar);
  const toquesAntes = useRef(toques);
  const rodarLuz = useCallback((aTocar: boolean) => {
    const { graus, curva } = voltaDoDisco(aTocar);
    onde.current += graus;
    angulo.stopAnimation();
    if (reduzido) {
      // Muda de ângulo sem rodar: um degrau de opacidade (150 ms), como no PC.
      angulo.setValue(onde.current);
      Animated.sequence([
        Animated.timing(opacidade, { toValue: 1 / 3, duration: DEGRAU_DO_REFLEXO_MS / 2, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(opacidade, { toValue: 1, duration: DEGRAU_DO_REFLEXO_MS / 2, easing: Easing.linear, useNativeDriver: true }),
      ]).start();
      return;
    }
    pedirFluidez(curva === 'travar' ? DURACAO_DO_TRAVAO + 100 : 900);
    if (curva === 'travar') {
      Animated.timing(angulo, { toValue: onde.current, duration: DURACAO_DO_TRAVAO, easing: travao, useNativeDriver: true }).start();
    } else {
      Animated.spring(angulo, { toValue: onde.current, ...SOLTAR, useNativeDriver: true }).start();
    }
  }, [angulo, opacidade, reduzido]);
  useEffect(() => {
    if (antes.current === aTocar) return;
    antes.current = aTocar;
    rodarLuz(aTocar);
  }, [aTocar, rodarLuz]);
  useEffect(() => {
    if (toquesAntes.current === toques) return;
    toquesAntes.current = toques;
    rodarLuz(true);
  }, [toques, rodarLuz]);
  const rodar = angulo.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'], extrapolate: 'extend' });
  const tamanho = { width: lado, height: lado };
  return (
    <View style={[tamanho, { borderRadius: lado / 2 }, styles.sombra, style]}>
      <Image source={corpo} fadeDuration={0} style={[styles.camada, tamanho]} />
      <Animated.View pointerEvents="none" style={[styles.camada, tamanho, { opacity: opacidade, transform: [{ rotate: rodar }] }]}>
        <Image source={luz} fadeDuration={0} style={tamanho} />
      </Animated.View>
      <View style={styles.icone}>{children}</View>
    </View>
  );
}

/** O ícone dentro do disco de metal quando `ligado`; sem ele, o ícone sozinho, como estava. */
export function NoMetal({ ligado, lado, aTocar, children }: { ligado: boolean; lado: number; aTocar: boolean; children: React.ReactNode }) {
  return ligado ? <DiscoDeMetal lado={lado} aTocar={aTocar}>{children}</DiscoDeMetal> : <>{children}</>;
}

/**
 * O metal de uma pílula (22/12): o mesmo do disco, com os riscos ao comprido. O bisel é um
 * degradê à volta e a face entra 2 pt para dentro, com a curva dela: segue a pílula em
 * qualquer largura, sem uma aresta cortada a direito (9/12, o João: "olha os recortes mal
 * feitos"). A cada toque (`toques`) a luz corre para o outro lado.
 *
 * Enche o pai, que dá a altura; `children` fica por cima da face e por dentro do bisel (o
 * que já tocou, no "Play song").
 */
export function FundoDaPilulaDeMetal({ altura, toques = 0, children }: { altura: number; toques?: number; children?: React.ReactNode }) {
  const reduzido = useReducedMotion();
  const metal = useAparencia((s) => s.metal);
  const { face, luz } = PILULAS[metal];
  const [largura, setLargura] = useState(0);
  const corrida = useRef(new Animated.Value(0)).current;
  const toquesAntes = useRef(toques);
  useEffect(() => {
    if (toquesAntes.current === toques) return;
    toquesAntes.current = toques;
    const para = toques % 2;
    if (reduzido) { corrida.setValue(para); return; }
    pedirFluidez(DURACAO_DO_TRAVAO + 100);
    Animated.timing(corrida, { toValue: para, duration: DURACAO_DO_TRAVAO, easing: travao, useNativeDriver: true }).start();
  }, [toques, corrida, reduzido]);
  const correr = corrida.interpolate({ inputRange: [0, 1], outputRange: [0, -largura * CORRIDA_DA_PILULA] });
  const raio = altura / 2;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.pilula, { borderRadius: raio }]}>
      <LinearGradient colors={BISEL_DA_PILULA[metal]} locations={PARAGENS_DO_BISEL} style={StyleSheet.absoluteFill} />
      <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={[styles.face, { borderRadius: raio - LARGURA_DO_BISEL }]}>
        <Image source={face} resizeMode="stretch" fadeDuration={0} style={styles.cheia} />
        {largura > 0 ? (
          <Animated.View style={[styles.luzDaPilula, { width: largura * 2, transform: [{ translateX: correr }] }]}>
            <Image source={luz} resizeMode="stretch" fadeDuration={0} style={styles.cheia} />
          </Animated.View>
        ) : null}
        {children}
        {/* O sulco entre a face e o bisel. */}
        <View style={[StyleSheet.absoluteFill, styles.sulco, { borderRadius: raio - LARGURA_DO_BISEL }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Com fundo, o iPhone faz a sombra pela forma; sem ele, lia o desenho todo para a calcular.
  // O fundo escuro só se vê no fio da borda, e separa o metal do que está atrás.
  sombra: { backgroundColor: '#0c0d10', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 5, shadowOffset: { width: 0, height: 4 } },
  camada: { position: 'absolute', left: 0, top: 0 },
  icone: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  pilula: { overflow: 'hidden', borderCurve: 'continuous' },
  face: {
    position: 'absolute', left: LARGURA_DO_BISEL, right: LARGURA_DO_BISEL, top: LARGURA_DO_BISEL, bottom: LARGURA_DO_BISEL,
    overflow: 'hidden', borderCurve: 'continuous',
  },
  cheia: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  luzDaPilula: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  sulco: { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: 'rgba(0,0,0,0.42)', borderCurve: 'continuous' },
});
