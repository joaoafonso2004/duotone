import { NavigationContext } from '@react-navigation/native';
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import { useCompasso } from '../hooks/useCompasso';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { duracoesDasBarras } from '../lib/compasso';
import {
  ALTURA_MAXIMA, BARRAS, FASES_PARADAS, LARGURA, PASSAGEM_MS, amostrasDaOnda, pecasDaCapsula,
} from '../lib/barrasDaFaixa';
import { ACENDER_MS } from '../state/linhaEscolhida';
import { usePlayer } from '../state/player';

/** A última onda que começou: as barras do voo (`BarrasNoVoo`) continuam-na. */
let ultimaOnda: { em: number; duracoes: readonly number[] } | null = null;

function nosDasBarras(fases: Animated.Value[], tocando: Animated.Value) {
  return fases.map((fase, i) => {
    const extra = Animated.multiply(fase.interpolate({ ...amostrasDaOnda(i), extrapolate: 'clamp' }), tocando);
    const { escalaDoMeio } = pecasDaCapsula(1);
    return {
      cima: Animated.multiply(extra, -0.5),
      baixo: Animated.multiply(extra, 0.5),
      // Um quase nada acima de zero: uma escala 0 é uma matriz sem inversa.
      meio: Animated.add(Animated.multiply(extra, escalaDoMeio), 0.0001),
    };
  });
}

/**
 * As barrinhas por cima da capa da música que toca (3/10, `lib/barrasDaFaixa.ts`).
 * A tocar mexem; em pausa encolhem, suaves, até serem reticências, e voltam a
 * crescer ao tocar. Tudo no motor nativo.
 *
 * Só andam à vista: com a app atrás, o ecrã fora de foco (os separadores ficam
 * todos montados) ou o leitor aberto por cima, a onda pára onde está. Retoma do
 * princípio -- mas ninguém viu onde tinha parado.
 *
 * Andam no andamento da música quando ele se sabe (S3, `lib/compasso.ts`), e no
 * ciclo de sempre quando não. Só a duração: o motor e o custo são os mesmos.
 *
 * `escolhida`: acabou de se tocar nela (24/12, `state/linhaEscolhida.ts`). Entram num
 * instante e já a mexer, mesmo que a música de antes estivesse em pausa.
 */
export function BarrasDaFaixa({ escolhida = false }: { escolhida?: boolean }) {
  const aTocar = usePlayer((s) => s.isPlaying) || escolhida;
  const aVista = useAVista();
  const reduzido = useReducedMotion();
  const bpm = useCompasso()?.bpm;
  const duracoes = useMemo(() => duracoesDasBarras(bpm) ?? BARRAS.map((b) => b.duracaoMs), [bpm]);
  const fases = useRef(BARRAS.map(() => new Animated.Value(0))).current;
  const tocando = useRef(new Animated.Value(aTocar ? 1 : 0)).current;
  const entrada = useRef(new Animated.Value(0)).current;

  // Os nós uma vez só: refazê-los a cada desenho religava o grafo nativo.
  const barras = useMemo(() => nosDasBarras(fases, tocando), [fases, tocando]);
  const entradaMs = useRef(escolhida ? ACENDER_MS : 180).current;

  useEffect(() => {
    Animated.timing(entrada, { toValue: 1, duration: entradaMs, useNativeDriver: true }).start();
  }, [entrada, entradaMs]);

  // Da barra ao ponto e de volta.
  useEffect(() => {
    const passagem = Animated.timing(tocando, {
      toValue: aTocar ? 1 : 0, duration: PASSAGEM_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    passagem.start();
    return () => passagem.stop();
  }, [aTocar, tocando]);

  // A onda continua enquanto encolhe, e só pára depois: parar no instante da
  // pausa congelava as barras a meio e via-se.
  const [onda, setOnda] = useState(aTocar);
  useEffect(() => {
    if (aTocar) { setOnda(true); return; }
    const t = setTimeout(() => setOnda(false), PASSAGEM_MS + 40);
    return () => clearTimeout(t);
  }, [aTocar]);

  const anda = onda && aVista && !reduzido;
  useEffect(() => {
    if (reduzido) { fases.forEach((f, i) => f.setValue(FASES_PARADAS[i])); return; }
    if (!anda) return;
    // Do 0, sempre: o loop nativo volta ao valor com que COMEÇOU, e a onda só
    // fecha sem salto entre 0 e 1 (ver "Nunca uma sequência de ida e volta"
    // no CLAUDE.md). Quando recomeça, as barras são pontos -- não se vê.
    const voltas = fases.map((f, i) => {
      f.setValue(0);
      return Animated.loop(Animated.timing(f, {
        toValue: 1, duration: duracoes[i], easing: Easing.linear, useNativeDriver: true,
      }));
    });
    ultimaOnda = { em: Date.now(), duracoes };
    voltas.forEach((v) => v.start());
    return () => voltas.forEach((v) => v.stop());
  }, [anda, reduzido, fases, duracoes]);

  return (
    <Animated.View pointerEvents="none" style={[styles.veu, { opacity: entrada }]}>
      <Capsulas barras={barras} />
    </Animated.View>
  );
}

function Capsulas({ barras }: { barras: ReturnType<typeof nosDasBarras> }) {
  return <>{barras.map((b, i) => (
    <View key={i} style={styles.barra}>
      <Animated.View style={[styles.meio, { transform: [{ scaleY: b.meio }] }]} />
      <Animated.View style={[styles.ponto, { transform: [{ translateY: b.cima }] }]} />
      <Animated.View style={[styles.ponto, { transform: [{ translateY: b.baixo }] }]} />
    </View>
  ))}</>;
}

/**
 * As barrinhas que a capa leva da linha (24/12): a capa grande aparece por cima da
 * pequena, e sem elas apagavam-se num fotograma. Apagam-se com o voo (`opacidade`), e
 * a onda segue de onde a da linha ia. `escala`: a capa grande sobre a da linha.
 */
export function BarrasNoVoo({ escala, raio, opacidade }: { escala: number; raio: number; opacidade: Animated.AnimatedInterpolation<number> }) {
  const reduzido = useReducedMotion();
  const fases = useRef(BARRAS.map((_, i) => {
    const ms = ultimaOnda?.duracoes[i];
    return new Animated.Value(ms ? ((Date.now() - ultimaOnda!.em) % ms) / ms : FASES_PARADAS[i]);
  })).current;
  const tocando = useRef(new Animated.Value(1)).current;
  const barras = useMemo(() => nosDasBarras(fases, tocando), [fases, tocando]);
  useEffect(() => {
    if (reduzido || !ultimaOnda) return;
    const { em, duracoes } = ultimaOnda;
    // Só até ao fim da volta: o voo acaba antes, e a onda fecha no mesmo sítio.
    const voltas = fases.map((f, i) => Animated.timing(f, {
      toValue: 1, duration: duracoes[i] - ((Date.now() - em) % duracoes[i]), easing: Easing.linear, useNativeDriver: true,
    }));
    voltas.forEach((v) => v.start());
    return () => voltas.forEach((v) => v.stop());
  }, [fases, reduzido]);
  return (
    <Animated.View pointerEvents="none" style={[styles.veu, { borderRadius: raio, opacity: opacidade }]}>
      <View style={[styles.fila, { transform: [{ scale: escala }] }]}><Capsulas barras={barras} /></View>
    </Animated.View>
  );
}

/** Se alguém pode estar a ver: a app à frente, o ecrã em foco e o leitor fechado. */
function useAVista(): boolean {
  // Opcional: uma linha também pode viver fora de um ecrã do navegador.
  const navegacao = useContext(NavigationContext);
  const [focado, setFocado] = useState(() => navegacao?.isFocused() ?? true);
  useEffect(() => {
    if (!navegacao) return;
    setFocado(navegacao.isFocused());
    const a = navegacao.addListener('focus', () => setFocado(true));
    const b = navegacao.addListener('blur', () => setFocado(false));
    return () => { a(); b(); };
  }, [navegacao]);
  const [ativa, setAtiva] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => setAtiva(e === 'active'));
    return () => sub.remove();
  }, []);
  const leitorAberto = usePlayer((s) => s.expanded);
  return focado && ativa && !leitorAberto;
}

const styles = StyleSheet.create({
  // A capa escurece um pouco: as barras leem-se em qualquer capa, clara ou escura.
  veu: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.42)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  fila: { flexDirection: 'row', gap: 3 },
  barra: { width: LARGURA, height: ALTURA_MAXIMA },
  meio: {
    position: 'absolute',
    top: LARGURA / 2,
    width: LARGURA,
    height: ALTURA_MAXIMA - LARGURA,
    backgroundColor: '#fff',
  },
  ponto: {
    position: 'absolute',
    top: (ALTURA_MAXIMA - LARGURA) / 2,
    width: LARGURA,
    height: LARGURA,
    borderRadius: LARGURA / 2,
    backgroundColor: '#fff',
  },
});
