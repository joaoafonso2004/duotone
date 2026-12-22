import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Image, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePaletaDaCapa } from '../hooks/usePaletaDaCapa';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { FRASES_DO_APOIO } from '../lib/apoio';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { ENDERECO_DO_APOIO, ENDERECO_DO_PROJETO, ROTULOS } from '../lib/rotulosDasDefinicoes';
import type { PaletaDaSala } from '../lib/salaDoPalco';
import { corDoCorpo, coresDoPerfil, TECIDO_NEUTRO } from '../lib/seda';
import { useJanelaDoApoio } from '../state/apoio';
import { pedirFluidez } from '../state/fluidez';
import { useEcraAtual, useGaveta } from '../state/gaveta';
import { usePlayer } from '../state/player';
import { colors, ESCALA_MAXIMA } from '../theme';
import { DentroDeUmModal, haAlgoAFrente, useModalDoRNAberto } from './dentroDeUmModal';
import { PilulaDeMetal } from './PlayDeMetal';
import { BotaoDeSeda } from './Seda';

/**
 * "Enjoying Duotone?" (22/12, `lib/apoio.ts`, a "2 · Janela com seda" de
 * `docs/apoiar-janela-maquete.html`): aparece sozinha uma vez por conta, na Home, a pedir uma
 * ajuda para o servidor. O "Support Duotone" é de metal porque o João o pediu (as exceções do
 * `test-metal-so-no-som.ts`); o que leva à estrela do portfolio é um corte de seda.
 *
 * O tecido tem as cores da capa que está no leitor e, sem música, é cinzento: escolhem-se ao
 * abrir e não mudam com a janela aberta. São as imagens do `scripts/gerar-seda.mjs`, com o
 * tecido a deslizar para um lado e as luzes para o outro enquanto a janela lá está.
 */
const BRILHO = require('../../assets/seda/janela-brilho.png');
const COR = require('../../assets/seda/janela-cor.png');
const VIVA = require('../../assets/seda/janela-viva.png');
const ACENTO = require('../../assets/seda/janela-acento.png');
const SIMBOLO = require('../../assets/simbolo.png');
const FUNDO = '#101016';
const ALTURA_DA_SEDA = 210;
const SIMBOLO_L = 118, SIMBOLO_A = 85.5;
const ENTRAR_MS = 420, SAIR_MS = 190, JUNTAR_MS = 900;
const rgb = (c: { r: number; g: number; b: number }) => `rgb(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)})`;

/** Só com a Home à vista: nem o leitor, nem a gaveta, nem um menu, nem outra janela. */
const livre = () => AppState.currentState === 'active' && !usePlayer.getState().expanded && !useGaveta.getState().aberta && !haAlgoAFrente();

export function JanelaDoApoio() {
  const naHome = useEcraAtual((s) => s.nome === 'Search');
  const { aberta, fechar } = useJanelaDoApoio(naHome, livre);
  return aberta ? <Conteudo aoFechar={fechar} /> : null;
}

/** As cores com que a janela abre. Uma capa que demora mais de segundo e meio fica no cinzento. */
function useCoresAoAbrir(): PaletaDaSala | null {
  const [capa] = useState(() => capaParaLista(usePlayer.getState().current?.artworkUrl ?? null));
  const lida = usePaletaDaCapa(capa);
  const [cores, setCores] = useState<PaletaDaSala | null>(null);
  useEffect(() => {
    if (cores) return;
    if (lida) { setCores(lida === TECIDO_NEUTRO ? lida : coresDoPerfil(lida)); return; }
    const t = setTimeout(() => setCores(TECIDO_NEUTRO), 1500);
    return () => clearTimeout(t);
  }, [lida, cores]);
  return cores;
}

function Conteudo({ aoFechar }: { aoFechar: () => void }) {
  useModalDoRNAberto(true);
  const cores = useCoresAoAbrir();
  const reduzido = useReducedMotion();
  const entrada = useRef(new Animated.Value(0)).current;
  const metades = useRef(new Animated.Value(0)).current;
  const aSair = useRef(false);

  useEffect(() => {
    if (!cores) return;
    if (reduzido) metades.setValue(1);
    pedirFluidez(JUNTAR_MS + 200);
    const a = Animated.timing(entrada, { toValue: 1, duration: reduzido ? 200 : ENTRAR_MS, easing: Easing.bezier(0.2, 0.9, 0.25, 1), useNativeDriver: true });
    const b = Animated.timing(metades, { toValue: 1, duration: JUNTAR_MS, delay: 120, easing: Easing.bezier(0.18, 0.9, 0.22, 1), useNativeDriver: true });
    a.start();
    if (!reduzido) b.start();
    return () => { a.stop(); b.stop(); };
  }, [cores, reduzido, entrada, metades]);

  const sair = () => {
    if (aSair.current) return;
    aSair.current = true;
    pedirFluidez(SAIR_MS + 60);
    Animated.timing(entrada, { toValue: 0, duration: SAIR_MS, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(aoFechar);
  };
  const abrir = (endereco: string) => { void Linking.openURL(endereco).catch(() => {}); sair(); };

  const metade = (lado: -1 | 1) => (
    <Animated.View style={[estilos.metade, lado < 0 ? { left: 0 } : { right: 0 }, {
      opacity: metades.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }),
      transform: [{ translateX: metades.interpolate({ inputRange: [0, 1], outputRange: [lado * SIMBOLO_L * 0.34, 0] }) }],
    }]}>
      <Image source={SIMBOLO} fadeDuration={0} style={[estilos.simbolo, lado < 0 ? { left: 0 } : { right: 0 }]} />
    </Animated.View>
  );

  return (
    <Modal visible transparent statusBarTranslucent animationType="none" onRequestClose={sair}><DentroDeUmModal.Provider value>
      <Animated.View style={[StyleSheet.absoluteFill, estilos.veu, { opacity: entrada }]}>
        <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} onPress={sair} />
      </Animated.View>
      <View pointerEvents="box-none" style={estilos.centro}>
        <Animated.View accessibilityViewIsModal style={[estilos.sombra, {
          opacity: entrada, transform: [{ scale: reduzido ? 1 : entrada.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
        }]}>
          <View style={estilos.cartao}>
            <View pointerEvents="none" style={estilos.seda}>
              {cores ? <SedaDaJanela cores={cores} parada={reduzido} /> : null}
              <LinearGradient colors={['rgba(16,16,22,0)', 'rgba(16,16,22,0.62)', FUNDO]} locations={[0.5, 0.8, 1]} style={StyleSheet.absoluteFill} />
              <View accessible accessibilityRole="image" accessibilityLabel="Duotone" style={estilos.par}>{metade(-1)}{metade(1)}</View>
            </View>
            <View style={estilos.corpo}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.titulo}>{FRASES_DO_APOIO.titulo}</Text>
              <Text style={estilos.texto}>{FRASES_DO_APOIO.texto}</Text>
              <PilulaDeMetal rotulo={ROTULOS.apoiar} label={ROTULOS.apoiar} altura={50} barra onPress={() => abrir(ENDERECO_DO_APOIO)} style={estilos.apoiar} />
              <BotaoDeSeda icone="star-outline" rotulo={FRASES_DO_APOIO.estrela} altura={48} paleta={cores} onPress={() => abrir(ENDERECO_DO_PROJETO)} style={estilos.estrela} />
              <Pressable accessibilityRole="button" onPress={sair} style={({ pressed }) => [estilos.nao, pressed && { opacity: 0.6 }]}>
                <Text style={estilos.naoTexto}>{FRASES_DO_APOIO.naoAgora}</Text>
              </Pressable>
            </View>
            <View pointerEvents="none" style={estilos.aresta} />
          </View>
        </Animated.View>
      </View>
    </DentroDeUmModal.Provider></Modal>
  );
}

/** O tecido a deslizar devagar, para lá e para cá. Só existe com a janela aberta. */
function SedaDaJanela({ cores, parada }: { cores: PaletaDaSala; parada: boolean }) {
  const onde = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (parada) return;
    const ir = (toValue: number) => Animated.timing(onde, { toValue, duration: 7000, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const volta = Animated.loop(Animated.sequence([ir(1), ir(0)]));
    volta.start();
    return () => volta.stop();
  }, [onde, parada]);
  const anda = (x: number, y: number) => ({ transform: [
    { translateX: onde.interpolate({ inputRange: [0, 1], outputRange: [-x, x] }) },
    { translateY: onde.interpolate({ inputRange: [0, 1], outputRange: [-y, y] }) },
  ] });
  return (
    <>
      <Animated.View style={[estilos.camada, anda(9, 4)]}>
        <Image source={BRILHO} resizeMode="stretch" fadeDuration={0} style={estilos.cheia} />
        <Image source={COR} resizeMode="stretch" fadeDuration={0} tintColor={rgb(corDoCorpo(cores))} style={estilos.cheia} />
      </Animated.View>
      <Animated.View style={[estilos.camada, anda(-13, -5)]}>
        <Image source={VIVA} resizeMode="stretch" fadeDuration={0} tintColor={rgb(cores[0])} style={estilos.cheia} />
        <Image source={ACENTO} resizeMode="stretch" fadeDuration={0} tintColor={rgb(cores[2])} style={estilos.cheia} />
      </Animated.View>
    </>
  );
}

const estilos = StyleSheet.create({
  veu: { backgroundColor: 'rgba(3,3,5,0.66)' },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 34 },
  sombra: { width: '100%', maxWidth: 372, borderRadius: 24, backgroundColor: FUNDO, shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 34, shadowOffset: { width: 0, height: 22 } },
  cartao: { borderRadius: 24, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: FUNDO },
  aresta: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 24, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.1)' },
  seda: { height: ALTURA_DA_SEDA, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  // Maior do que o topo dos quatro lados: o que desliza nunca mostra a ponta.
  camada: { position: 'absolute', left: -16, right: -16, top: -8, bottom: -8, opacity: 0.86 },
  cheia: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  par: { width: SIMBOLO_L, height: SIMBOLO_A, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 12, shadowOffset: { width: 0, height: 9 } },
  metade: { position: 'absolute', top: 0, width: SIMBOLO_L / 2, height: SIMBOLO_A, overflow: 'hidden' },
  simbolo: { position: 'absolute', top: 0, width: SIMBOLO_L, height: SIMBOLO_A },
  corpo: { paddingHorizontal: 24, paddingBottom: 14, alignItems: 'center' },
  titulo: { fontSize: 22, lineHeight: 29, fontWeight: '800', letterSpacing: -0.3, color: colors.text, textAlign: 'center' },
  texto: { marginTop: 8, fontSize: 15, lineHeight: 22, color: colors.textSecondary, textAlign: 'center' },
  apoiar: { alignSelf: 'stretch', marginTop: 22 },
  estrela: { alignSelf: 'stretch', marginTop: 10 },
  nao: { alignSelf: 'stretch', height: 46, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  naoTexto: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.textSecondary },
});
