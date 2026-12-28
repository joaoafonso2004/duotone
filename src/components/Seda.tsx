import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from './LinearGradient';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { PaletaDaSala } from '../lib/salaDoPalco';
import { corDoCorpo, corDaSetaNova, corDoFio, corteDoNome, CURVA_DO_FIO, FIO_A_ENTRAR_MS, FIO_A_SAIR_MS, luzDoLigado, pedacoDaFita, TECIDO_NEUTRO, TOQUE_NA_SEDA } from '../lib/seda';
import { useAparencia } from '../state/aparencia';
import { pedirFluidez } from '../state/fluidez';
import { useTheme } from '../state/theme';
import { colors, ESCALA_MAXIMA, radii } from '../theme';
import { usePaletaDaCapa } from '../hooks/usePaletaDaCapa';
import { SimboloCentrado } from './SimboloCentrado';
import { SimboloDoShuffle } from './SimboloDoShuffle';

/**
 * Os botões de seda do iPhone (22/12, `lib/seda.ts`, a maquete `docs/metal-e-seda-maquete.html`):
 * cada um é um corte do cetim, na cor da capa que toca com "Follow the cover" e num cinzento
 * neutro com o Steel. O metal continua a ser só do que toca música, e o vidro
 * (`BotoesDeVidro.tsx`) do que está no topo de uma página.
 *
 * O tecido são imagens feitas pelo shader do PC (`scripts/gerar-seda.mjs`): a cinzenta, e por
 * cima as luzes de cor, tingidas. Ligado, acende-se uma luz por trás (ou o cetim vira para o
 * lado claro, à escolha no Customise), sem contorno nenhum.
 *
 * Só se mexe ao toque (22/12, o João: "só ao toque mas sem snaps"; sempre a mexer gastava
 * bateria): o tecido cede uns pontos para um lado, as luzes para o outro, e assentam no sítio
 * de onde saíram. Tudo translações e opacidades no driver nativo, e nada a correr em repouso.
 */
const FITA = require('../../assets/seda/fita.png');
const BRILHO = require('../../assets/seda/brilho.png');
const COR = require('../../assets/seda/cor.png');
const VIVA = require('../../assets/seda/viva.png');
const ACENTO = require('../../assets/seda/acento.png');
const CLARA = require('../../assets/seda/clara.png');
const LUZ = require('../../assets/seda/luz.png');
const FIO = require('../../assets/seda/fio.png');
const PressableAnimado = Animated.createAnimatedComponent(Pressable);

/** A letra em cima do cetim claro. */
const TINTA_NO_CETIM = '#0b0b0f';
export type TipoDeSeda = 'normal' | 'primeira' | 'perigo';
const rgb = (c: { r: number; g: number; b: number }) => `rgb(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)})`;

/**
 * O toque num corte de seda: 0 em repouso, 1 com o dedo em cima. Largar acaba primeiro o
 * caminho de ida, para um toque curto também se ver, e só depois assenta.
 */
export function useToqueDaSeda() {
  const reduzido = useReducedMotion();
  const toque = useRef(new Animated.Value(0)).current;
  return useMemo(() => {
    const ir = (toValue: number, duration: number, easing: (n: number) => number) =>
      Animated.timing(toque, { toValue, duration, easing, useNativeDriver: true });
    const { carregarMs, assentarMs } = TOQUE_NA_SEDA;
    return {
      toque, reduzido,
      onPressIn: () => { pedirFluidez(carregarMs + 60); ir(1, carregarMs, Easing.out(Easing.quad)).start(); },
      onPressOut: () => {
        pedirFluidez(assentarMs + 200);
        Animated.sequence([ir(1, 90, Easing.out(Easing.quad)), ir(0, reduzido ? 200 : assentarMs, Easing.bezier(0.22, 0.8, 0.24, 1))]).start();
      },
      /** O botão encolhe um nada; com o Reduce Motion só escurece. */
      estilo: reduzido
        ? { opacity: toque.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }) }
        : { transform: [{ scale: toque.interpolate({ inputRange: [0, 1], outputRange: [1, 0.975] }) }] },
    };
  }, [toque, reduzido]);
}
export type ToqueDaSeda = ReturnType<typeof useToqueDaSeda>;

/** O tecido, por baixo do que o botão mostra. Quem o usa recorta (`overflow: 'hidden'`). */
export function TecidoDeSeda({ nome, altura, ligado = false, tipo = 'normal', toque, paleta, fio }: {
  /** Diz de que ponto da fita se corta: dois botões lado a lado não saem iguais. */
  nome: string; altura: number; ligado?: boolean; tipo?: TipoDeSeda;
  /** Quem o mexe ao carregar (`useToqueDaSeda`). Sem ele, está sempre parado. */
  toque?: ToqueDaSeda;
  /** As cores, se não forem as do que toca; `null` enquanto se leem (`usePaletaDaCapa`). */
  paleta?: PaletaDaSala | null;
  /** Os fios soltos do Smart shuffle: entram no tecido ao passar a `true`. Só num botão que o possa ter. */
  fio?: boolean;
}) {
  // Com cores próprias, a do tema não se usa: não se redesenha por ela.
  const doTema = useTheme((s) => (paleta ? null : s.tecidoPorTras));
  const cetim = useAparencia((s) => s.sedaLigada) === 'cetim';
  const reduzido = useReducedMotion();
  const aceso = useRef(new Animated.Value(ligado ? 1 : 0)).current;
  const antes = useRef(ligado);
  // As peças do ligado só se montam em quem já esteve ligado: a maior parte dos botões nunca está.
  const jaLigou = useRef(ligado);
  if (ligado) jaLigou.current = true;
  useEffect(() => {
    if (antes.current === ligado) return;
    antes.current = ligado;
    if (reduzido) { aceso.setValue(ligado ? 1 : 0); return; }
    pedirFluidez(480);
    Animated.timing(aceso, { toValue: ligado ? 1 : 0, duration: 400, useNativeDriver: true }).start();
  }, [ligado, reduzido, aceso]);

  // As cores de uma capa chegam depois do cartão: acendem-se sobre o cinzento.
  const aEspera = paleta === null;
  const cor = useRef(new Animated.Value(aEspera ? 0 : 1)).current;
  useEffect(() => {
    if (aEspera) return;
    Animated.timing(cor, { toValue: 1, duration: 320, useNativeDriver: true }).start();
  }, [aEspera, cor]);
  const tecido = paleta ?? doTema ?? TECIDO_NEUTRO;

  const p = pedacoDaFita(altura, corteDoNome(nome));
  const fita = { position: 'absolute' as const, left: p.esquerda, right: 0, top: p.cima, height: p.altura, minWidth: p.largura, width: undefined };
  const mexe = (pontos: number) => (toque && !toque.reduzido
    ? { transform: [{ translateX: toque.toque.interpolate({ inputRange: [0, 1], outputRange: [0, pontos] }) }] } : null);
  const doTecido = mexe(TOQUE_NA_SEDA.tecido);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.camada, doTecido]}><Image source={FITA} resizeMode="stretch" fadeDuration={0} style={fita} /></Animated.View>
      {/* Com cores próprias (um perfil, um disco), o corpo do tecido também as leva, e não só as luzes. */}
      {paleta ? (
        <Animated.View style={[styles.camada, doTecido, { opacity: cor }]}>
          <Image source={BRILHO} resizeMode="stretch" fadeDuration={0} style={fita} />
          <Image source={COR} resizeMode="stretch" fadeDuration={0} tintColor={rgb(corDoCorpo(paleta))} style={fita} />
        </Animated.View>
      ) : null}
      <Animated.View style={[styles.camada, mexe(TOQUE_NA_SEDA.luz), paleta === undefined ? null : { opacity: cor }]}>
        <Image source={VIVA} resizeMode="stretch" fadeDuration={0} tintColor={rgb(tecido[0])} style={fita} />
        <Image source={ACENTO} resizeMode="stretch" fadeDuration={0} tintColor={rgb(tecido[2])} style={fita} />
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, tipo === 'perigo' ? styles.perigo : styles.veu]} />
      {/* O véu que deixa ler a letra sai quando o botão se liga. */}
      {tipo === 'normal' ? <Animated.View style={[StyleSheet.absoluteFill, styles.veuDeRepouso, { opacity: aceso.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]} /> : null}
      {jaLigou.current ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: aceso }]}>
          {cetim
            ? <Animated.View style={[styles.camada, doTecido]}><Image source={CLARA} resizeMode="stretch" fadeDuration={0} style={fita} /></Animated.View>
            : <Image source={LUZ} resizeMode="stretch" fadeDuration={0} tintColor={luzDoLigado(tecido)} style={styles.luz} />}
        </Animated.View>
      ) : null}
      {fio === undefined ? null : (
        <FioNaTrama dentro={fio} reduzido={reduzido}>
          <Animated.View style={[styles.camada, doTecido]}>
            <Image source={FIO} resizeMode="stretch" fadeDuration={0} tintColor={cetim ? corDaSetaNova(tecido, true) : corDoFio(tecido)} style={fita} />
          </Animated.View>
        </FioNaTrama>
      )}
      <View style={styles.aresta} />
    </View>
  );
}

/**
 * O fio a entrar no tecido, da esquerda para a direita (22/12, o João: "quero uma animaçao a
 * entrar em fio tecido"). Eram riscas direitas, e num corte pequeno só cabia uma: agora são
 * seis fios que seguem a prega (a D de `docs/smart-shuffle-fio-maquete.html`). Os filhos já estão no sítio;
 * a janela desliza por cima deles e eles deslizam ao contrário, e por isso só a frente anda.
 * Uma máscara dava o mesmo com muito mais trabalho para o telemóvel. Acabado, fica parado.
 */
function FioNaTrama({ dentro, reduzido, children }: { dentro: boolean; reduzido: boolean; children: React.ReactNode }) {
  const [largura, setLargura] = useState(0);
  const v = useRef(new Animated.Value(dentro ? 1 : 0)).current;
  const antes = useRef(dentro);
  const [montado, setMontado] = useState(dentro);
  if (dentro && !montado) setMontado(true);
  useEffect(() => {
    if (antes.current === dentro) return;
    antes.current = dentro;
    if (reduzido) { v.setValue(dentro ? 1 : 0); return; }
    const duration = dentro ? FIO_A_ENTRAR_MS : FIO_A_SAIR_MS;
    pedirFluidez(duration + 80);
    Animated.timing(v, { toValue: dentro ? 1 : 0, duration, easing: Easing.bezier(...CURVA_DO_FIO), useNativeDriver: true }).start();
  }, [dentro, reduzido, v]);
  const anda = (de: number) => ({ transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [de, 0] }) }] });
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setLargura(Math.ceil(e.nativeEvent.layout.width) + 1)}>
      {montado && largura ? <>
        <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, anda(-largura)]}>
          <Animated.View style={[StyleSheet.absoluteFill, anda(largura)]}>{children}</Animated.View>
        </Animated.View>
        {/* O brilho que vai à frente do fio. Em repouso não se vê, dentro ou fora. */}
        <Animated.View style={[styles.agulha, {
          opacity: v.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 1, 0.8, 0] }),
          transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-LARGURA_DA_AGULHA, largura] }) }],
        }]}>
          <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.18)', 'rgba(255,255,255,0)']} locations={[0, 0.7, 1]}
            start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </> : null}
    </View>
  );
}
const LARGURA_DA_AGULHA = 30;

/** A cor da letra e do símbolo de um botão de seda: escura só em cima do cetim claro. */
export function useTintaDaSeda(ligado: boolean): string {
  const cetim = useAparencia((s) => s.sedaLigada) === 'cetim';
  return ligado && cetim ? TINTA_NO_CETIM : colors.text;
}

/** Um corte de seda: quadrado só com o símbolo, ou com o nome escrito. */
export function BotaoDeSeda({ icone, desenho, rotulo, label, onPress, aoCarregar, aoLargar, ligado, altura = 48, tamanho, ocupado = false, desligado = false, tipo = 'normal', paleta, style }: {
  icone?: keyof typeof Ionicons.glyphMap;
  /** O próprio símbolo, se for dos que se mexem (o coração de guardar). */
  desenho?: React.ReactNode;
  rotulo?: string;
  /** O nome para o VoiceOver (obrigatório sem rótulo). */
  label?: string;
  onPress: () => void;
  /** Ao pousar e ao levantar o dedo, além do que o tecido faz (`useCoracaoAoCarregar`). */
  aoCarregar?: () => void; aoLargar?: () => void;
  /** Só num botão que se liga e desliga: o VoiceOver diz "selecionado". */
  ligado?: boolean;
  altura?: number;
  /** O tamanho do símbolo, se não for o de sempre. */
  tamanho?: number;
  ocupado?: boolean; desligado?: boolean; tipo?: TipoDeSeda;
  /** As cores do tecido, se não forem as do que toca (o fundo de um perfil). */
  paleta?: PaletaDaSala | null;
  style?: StyleProp<ViewStyle>;
}) {
  const cor = useTintaDaSeda(!!ligado);
  const toque = useToqueDaSeda();
  const simbolo = tamanho ?? (rotulo ? 18 : Math.round(altura * 0.45));
  return (
    <PressableAnimado accessibilityRole="button" accessibilityLabel={label ?? rotulo}
      accessibilityState={{ disabled: desligado || ocupado, busy: ocupado, ...(ligado === undefined ? {} : { selected: ligado }) }}
      disabled={desligado || ocupado} onPress={onPress} hitSlop={altura < 44 ? 8 : 4}
      onPressIn={() => { toque.onPressIn(); aoCarregar?.(); }} onPressOut={() => { toque.onPressOut(); aoLargar?.(); }}
      style={[styles.botao, { height: altura }, rotulo ? styles.comNome : { width: altura }, toque.estilo, desligado && !ocupado && styles.desligado, style]}>
      <TecidoDeSeda nome={rotulo ?? label ?? icone ?? ''} altura={altura} ligado={ligado} tipo={tipo} toque={toque} paleta={paleta} />
      {ocupado ? <ActivityIndicator size="small" color={cor} /> : desenho ? desenho : icone ? <SimboloCentrado encostado={!!rotulo} name={icone} size={simbolo} color={cor} /> : null}
      {rotulo ? <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={[styles.rotulo, { color: cor }, cor === colors.text && styles.sombra]}>{rotulo}</Text> : null}
    </PressableAnimado>
  );
}

/**
 * O shuffle de uma lista (22/12): desligado, Shuffle e Smart shuffle, sempre no mesmo corte de
 * tecido. Ao passar a inteligente entra o fio e a seta nova ganha a outra cor da capa; ao
 * desligar sai tudo pelo mesmo caminho. O modo vem do leitor, que é quem decide.
 *
 * Com o nome escrito, os dois nomes estão sempre montados, um por cima do outro, e a conta do
 * espaço é a do maior: trocar é uma opacidade e uma translação, e o botão não muda de tamanho.
 */
export function BotaoDeShuffle({ ligado, inteligente, onPress, comNome = false, altura = 48, desligado = false, style }: {
  ligado: boolean; inteligente: boolean; onPress: () => void; comNome?: boolean; altura?: number; desligado?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const cor = useTintaDaSeda(ligado);
  const noCetim = useTheme((s) => corDaSetaNova(s.tecidoPorTras, true));
  const toque = useToqueDaSeda();
  const [larguras, setLarguras] = useState<[number, number]>([0, 0]);
  const nome = useRef(new Animated.Value(inteligente ? 1 : 0)).current;
  const antes = useRef(inteligente);
  useEffect(() => {
    if (antes.current === inteligente) return;
    antes.current = inteligente;
    if (toque.reduzido) { nome.setValue(inteligente ? 1 : 0); return; }
    Animated.timing(nome, { toValue: inteligente ? 1 : 0, duration: 520, easing: Easing.bezier(...CURVA_DO_FIO), useNativeDriver: true }).start();
  }, [inteligente, nome, toque.reduzido]);
  const medir = (i: 0 | 1) => (e: { nativeEvent: { layout: { width: number } } }) => {
    const w = e.nativeEvent.layout.width;
    setLarguras((l) => (Math.abs(l[i] - w) < 0.5 ? l : i ? [l[0], w] : [w, l[1]]));
  };
  const texto = [styles.rotulo, { color: cor }, cor === colors.text && styles.sombra];
  const simbolo = <SimboloDoShuffle tamanho={comNome ? 20 : 21} cor={cor} inteligente={inteligente} corNova={cor === colors.text ? undefined : noCetim} />;
  return (
    <PressableAnimado accessibilityRole="button" accessibilityLabel={inteligente ? 'Smart shuffle on' : ligado ? 'Shuffle on' : 'Shuffle off'}
      accessibilityState={{ disabled: desligado, selected: ligado }}
      disabled={desligado} onPress={onPress} onPressIn={toque.onPressIn} onPressOut={toque.onPressOut} hitSlop={4}
      style={[styles.botao, { height: altura }, comNome ? styles.comNome : { width: altura }, toque.estilo, desligado && styles.desligado, style]}>
      <TecidoDeSeda nome="Shuffle" altura={altura} ligado={ligado} fio={inteligente} toque={toque} />
      {comNome ? (
        <Animated.View style={[styles.conjunto, {
          transform: [{ translateX: nome.interpolate({ inputRange: [0, 1], outputRange: [Math.max(0, larguras[1] - larguras[0]) / 2, 0] }) }],
        }]}>
          {simbolo}
          <View>
            <Animated.View style={{ opacity: nome.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 0, 1] }) }}>
              <Text numberOfLines={1} onLayout={medir(1)} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={texto}>Smart shuffle</Text>
            </Animated.View>
            <Animated.View style={[styles.porCima, { opacity: nome.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 0, 0] }) }]}>
              <Text numberOfLines={1} onLayout={medir(0)} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={texto}>Shuffle</Text>
            </Animated.View>
          </View>
        </Animated.View>
      ) : simbolo}
    </PressableAnimado>
  );
}

/**
 * Um cartão que é um corte de seda da cor da sua capa (22/12, `docs/iphone-depois-maquete.html`):
 * o Jump back in, o melhor resultado da pesquisa, a música do momento. Cede ao toque como os
 * botões. Os filhos vão por cima do tecido, em linha.
 */
export function CorteDeSeda({ nome, altura, capa, paleta, onPress, onLongPress, label, dica, style, children }: {
  nome: string; altura: number;
  /** A imagem de onde saem as cores; ou as próprias cores (o fundo de um perfil). */
  capa?: string | null; paleta?: PaletaDaSala | null;
  onPress?: () => void; onLongPress?: () => void; label?: string; dica?: string;
  style?: StyleProp<ViewStyle>; children: React.ReactNode;
}) {
  const daCapa = usePaletaDaCapa(paleta === undefined ? capa : null);
  const toque = useToqueDaSeda();
  return (
    <PressableAnimado accessible={!!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={label} accessibilityHint={dica}
      disabled={!onPress} onPress={onPress} onLongPress={onLongPress} onPressIn={toque.onPressIn} onPressOut={toque.onPressOut}
      style={[styles.botao, styles.cartao, { height: altura }, toque.estilo, style]}>
      <TecidoDeSeda nome={nome} altura={altura} tipo="primeira" toque={toque} paleta={paleta === undefined ? daCapa : paleta} />
      {children}
    </PressableAnimado>
  );
}

const styles = StyleSheet.create({
  botao: { borderRadius: radii.md, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#1b1c21' },
  comNome: { paddingHorizontal: 18 },
  // Num cartão o conteúdo encosta-se à esquerda, a seguir à capa.
  cartao: { justifyContent: 'flex-start', gap: 12 },
  conjunto: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  porCima: { position: 'absolute', left: 0, top: 0 },
  // Mais larga do que o botão dos dois lados: o que anda ao toque nunca mostra a ponta.
  camada: { position: 'absolute', top: 0, bottom: 0, left: -TOQUE_NA_SEDA.folga, right: -TOQUE_NA_SEDA.folga },
  agulha: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 30 },
  desligado: { opacity: 0.45 },
  rotulo: { fontSize: 15, lineHeight: 20, fontWeight: '600', flexShrink: 1 },
  // Por baixo da letra passa a parte acesa do tecido: a sombra é o que a deixa ler, como no PC.
  sombra: { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 },
  veu: { backgroundColor: 'rgba(7,7,10,0.24)' },
  // Com o véu de baixo, os 66% do PC em repouso.
  veuDeRepouso: { backgroundColor: 'rgba(7,7,10,0.55)' },
  perigo: { backgroundColor: 'rgba(150,34,28,0.72)' },
  luz: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: undefined, height: undefined, opacity: 0.72 },
  aresta: { position: 'absolute', left: 8, right: 8, top: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.18)' },
});
