import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  PanGestureHandler, State,
  type PanGestureHandlerGestureEvent, type PanGestureHandlerStateChangeEvent,
} from 'react-native-gesture-handler';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { BARRA_A_ARRASTAR, BOTAO_DA_BARRA, ESTADO, SOLTAR } from '../lib/movimento';
import { colors } from '../theme';
import { getTempoRestante, setTempoRestante } from '../lib/prefs';
import { ondeVai, proximoTrajeto, type Trajeto } from '../lib/barraSuave';
import {
  RITMOS, arrastoAbandonado, bateuNaPonta, beganAtrasado, comecarArrasto, eToque, fracaoNoArrasto, mudarDeRitmo,
  ritmoDoArrasto, type Arrasto,
} from '../lib/arrastarBarra';
import { hapticImpact, hapticSelection } from '../lib/haptics';
import { segurarFluidez } from '../state/fluidez';
import { barrasDoRefrao } from '../lib/formaDaOnda';
import { relogioDaFaixa } from '../lib/relogioDaFaixa';

/** O deslizar da barra até ao ponto tocado (um toque salta, mas vê-se ir). */
const DESLIZAR_MS = 280;

/**
 * A fração da música como um valor animado no lado NATIVO (27/9,
 * lib/barraSuave.ts): cada posição que chega lança uma animação linear até
 * onde a música vai estar daqui a um segundo, por isso a barra desliza em vez
 * de saltar de segundo em segundo. Com `fixa` (o dedo na barra) não mexe.
 *
 * `deslizarAte` (3/10): até esse instante, um salto na posição (um toque na
 * barra) desliza em vez de aparecer lá de repente.
 */
export function useFracaoSuave(
  positionMs: number,
  durationMs: number,
  aTocar: boolean,
  ritmo: number,
  fixa: number | null = null,
  deslizarAte?: React.MutableRefObject<number>,
): { valor: Animated.Value; ondeEsta: () => number | null } {
  const valor = useRef(new Animated.Value(0)).current;
  const trajeto = useRef<Trajeto | null>(null);
  useEffect(() => {
    if (fixa != null) {
      valor.stopAnimation();
      valor.setValue(fixa);
      trajeto.current = null;
      return;
    }
    const { trajeto: novo, saltar } = proximoTrajeto({
      anterior: trajeto.current, agora: Date.now(), posicaoMs: positionMs, duracaoMs: durationMs, aTocar, ritmo,
    });
    trajeto.current = novo;
    valor.stopAnimation();
    if (saltar && deslizarAte && Date.now() < deslizarAte.current) {
      deslizarAte.current = 0;
      const resto = Math.max(0, novo.duracao - DESLIZAR_MS);
      Animated.timing(valor, { toValue: novo.de, duration: DESLIZAR_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true })
        .start(({ finished }) => {
          if (finished && resto > 0) {
            Animated.timing(valor, { toValue: novo.para, duration: resto, easing: Easing.linear, useNativeDriver: true }).start();
          }
        });
      return;
    }
    if (saltar) valor.setValue(novo.de);
    if (novo.duracao > 0) {
      Animated.timing(valor, {
        toValue: novo.para, duration: novo.duracao, easing: Easing.linear, useNativeDriver: true,
      }).start();
    }
  }, [positionMs, durationMs, aTocar, ritmo, fixa, valor]);
  const ondeEsta = useCallback(() => ondeVai(trajeto.current, Date.now()), []);
  return { valor, ondeEsta };
}

interface Props {
  positionMs: number;
  durationMs: number;
  /** A tocar: a barra desliza entre as posições que chegam. Parada, fica onde está. */
  aTocar?: boolean;
  /** A velocidade de reprodução, para a barra andar ao ritmo da música. */
  ritmo?: number;
  onSeek?: (ms: number) => void;
  /** Avisa quando o utilizador começa/pára de arrastar (para desativar o
   *  scroll da página por baixo, que ficava a competir com o gesto). */
  onScrubbingChange?: (scrubbing: boolean) => void;
  /**
   * O que se está a ouvir e se a barra está à vista (6/10). Mudar de faixa ou
   * fechar o leitor larga um arrasto que tenha ficado preso.
   */
  faixa?: string | null;
  aVista?: boolean;
  /** A pista com o dobro da espessura (10/10, personalização: "Thick"). */
  grossa?: boolean;
  /** Onde começa o refrão, em segundos (25/10): só com a opção ligada. */
  refraoS?: number | null;
  /**
   * A onda da música (7/12, item 11: "Progress bar" › Waveform): as alturas de 0 a 1
   * de cada barrinha (`lib/formaDaOnda.ts`). Com ela, a barra é a onda; sem ela, a linha.
   */
  onda?: readonly number[] | null;
  /** A cor das barrinhas do refrão (a do tema). */
  corDoRefrao?: string;
}

/** A altura da onda: a da área de toque toda, para o leitor não mudar de sítio. */
const ALTURA_DA_ONDA = 4 + 2 * 12;

/**
 * A área de toque invisível por cima e por baixo da pista. Exportada porque o
 * Now Playing a desconta: o espaço que se VÊ entre o artista e a barra começa
 * na pista, não na caixa.
 */
export const TOQUE_DA_BARRA = 12;

function fmt(ms: number): string {
  return relogioDaFaixa(ms / 1000);
}

/**
 * O que falta, com o sinal de menos tipográfico (U+2212), como o Apple Music.
 * Arredonda para CIMA, ao contrário do decorrido: assim os dois somam sempre a
 * duração ("1:00" + "−2:41" numa música de 3:41) em vez de ficarem um segundo
 * aquém.
 */
function fmtRestante(posicaoMs: number, duracaoMs: number): string {
  const resto = Math.max(0, Math.ceil((duracaoMs - posicaoMs) / 1000 - 1e-6));
  return `−${fmt(resto * 1000)}`;
}

/**
 * Total ou restante, partilhado entre leitores (só há um de cada vez) e lido
 * do disco uma vez.
 */
let restanteGuardado: boolean | null = null;
const ouvintesDoRestante = new Set<(v: boolean) => void>();
function useTempoRestante(): [boolean, () => void] {
  const [restante, setRestante] = useState(restanteGuardado ?? false);
  useEffect(() => {
    ouvintesDoRestante.add(setRestante);
    if (restanteGuardado === null) {
      void getTempoRestante().then((v) => {
        restanteGuardado = v;
        for (const f of ouvintesDoRestante) f(v);
      }).catch(() => {});
    }
    return () => { ouvintesDoRestante.delete(setRestante); };
  }, []);
  const alternar = () => {
    const v = !(restanteGuardado ?? false);
    restanteGuardado = v;
    for (const f of ouvintesDoRestante) f(v);
    void setTempoRestante(v).catch(() => {});
  };
  return [restante, alternar];
}

/**
 * A barra de progresso do leitor (3/10, variante B de `docs/barra-home-folhas.html`;
 * contas em `lib/arrastarBarra.ts`).
 *
 * Agarrar não mexe na música: só o movimento conta. Descer o dedo abranda
 * (meia velocidade, um quarto, ajuste fino). Um toque rápido salta para o ponto
 * tocado, a deslizar. Vibra ao agarrar, ao mudar de ritmo e nas pontas.
 *
 * Dois gestos na MESMA área, em simultâneo:
 *  - o de dentro escreve a translação do dedo num valor do motor nativo
 *    (`Animated.event` nativo): a barra segue o dedo mesmo com o JavaScript
 *    ocupado, como o fechar do leitor;
 *  - o de fora chega ao JavaScript, que só intervém quando muda o ritmo (volta
 *    a contar de onde a barra está, para não saltar), no tempo mostrado (só
 *    quando muda o segundo), nas vibrações e ao largar.
 * Um gesto com `Animated.event` nativo não entrega os movimentos ao JavaScript,
 * e por isso são dois e não um.
 */
export function ProgressBar({ positionMs, durationMs, aTocar = false, ritmo = 1, onSeek, onScrubbingChange, faixa = null, aVista = true, grossa = false, refraoS = null, onda = null, corDoRefrao = colors.text }: Props) {
  const [width, setWidth] = useState(0);
  const reduzido = useReducedMotion();
  /**
   * 0 em repouso, 1 debaixo do dedo.
   *
   * Antes a barra trocava de geometria de um fotograma para o outro: o
   * botao saltava de 10 para 16 px e a margem mudava com ele. Era a troca
   * de fotograma mais visivel da app, porque acontece exactamente no
   * momento em que o dedo esta pousado a olhar para ali.
   */
  const agarrado = useRef(new Animated.Value(0)).current;
  const onScrubbingRef = useRef(onScrubbingChange);
  onScrubbingRef.current = onScrubbingChange;
  const onSeekRef = useRef(onSeek);
  onSeekRef.current = onSeek;
  const durationRef = useRef(durationMs);
  durationRef.current = durationMs;
  const positionRef = useRef(positionMs);
  positionRef.current = positionMs;
  const widthRef = useRef(0);
  widthRef.current = width;
  const deslizarAte = useRef(0);
  const { valor: fracaoAnimada, ondeEsta } = useFracaoSuave(positionMs, durationMs, aTocar, ritmo, null, deslizarAte);

  // O dedo, no motor nativo. A barra a arrastar mostra
  // base + (dedoX - origemX) × fator / largura -- a mesma conta do
  // `fracaoNoArrasto`; o JavaScript só muda base/origem/fator.
  const nos = useRef<ReturnType<typeof criarNos> | null>(null);
  if (!nos.current) nos.current = criarNos();
  const { dedoX, base, origemX, fator, inversoDaLargura, modo, doDedo } = nos.current;
  useEffect(() => { inversoDaLargura.setValue(width > 0 ? 1 / width : 0); }, [width, inversoDaLargura]);

  const [aArrastar, setAArrastar] = useState(false);
  const [ritmoVisto, setRitmoVisto] = useState(0);
  const [segundoArrastado, setSegundoArrastado] = useState<number | null>(null);
  const arrasto = useRef<Arrasto | null>(null);
  /** Os 120 Hz enquanto o dedo está na barra (state/fluidez.ts). */
  const largarFluidez = useRef<(() => void) | null>(null);
  const ultima = useRef(0);
  const inicio = useRef(0);
  /** O último evento do gesto, e o último FIM de um gesto (lib/arrastarBarra.ts). */
  const ultimoEvento = useRef(0);
  const ultimoFim = useRef(0);
  const refDeFora = useRef(null);
  const refDeDentro = useRef(null);

  const mostrarSegundo = (fracao: number) => {
    const s = Math.floor((fracao * durationRef.current) / 1000);
    setSegundoArrastado((antes) => (antes === s ? antes : s));
  };

  /** `tx`: a translação que o dedo já tem (quando o arrasto começa no ACTIVE). */
  const agarrar = (tx = 0) => {
    if (arrasto.current) return;
    const durMs = durationRef.current;
    const agora = ondeEsta() ?? (durMs > 0 ? positionRef.current / durMs : 0);
    arrasto.current = { ...comecarArrasto(agora), origemX: tx };
    ultima.current = arrasto.current.base;
    ultimoEvento.current = Date.now();
    dedoX.setValue(tx);
    base.setValue(arrasto.current.base);
    origemX.setValue(tx);
    fator.setValue(1);
    modo.setValue(1);
    hapticSelection();
    largarFluidez.current?.();
    largarFluidez.current = segurarFluidez(500);
    setAArrastar(true);
    setRitmoVisto(0);
    mostrarSegundo(arrasto.current.base);
    onScrubbingRef.current?.(true);
  };

  const soltar = (fracaoFinal: number | null) => {
    if (!arrasto.current) return;
    arrasto.current = null;
    largarFluidez.current?.();
    largarFluidez.current = null;
    // Onde se largou passa a ser onde a música está: o valor da música vai
    // para lá NO MESMO instante em que deixa de se ver o dedo.
    if (fracaoFinal != null) {
      fracaoAnimada.stopAnimation();
      fracaoAnimada.setValue(fracaoFinal);
    }
    modo.setValue(0);
    dedoX.setValue(0);
    setAArrastar(false);
    setRitmoVisto(0);
    setSegundoArrastado(null);
    onScrubbingRef.current?.(false);
    if (fracaoFinal != null && durationRef.current > 0) onSeekRef.current?.(fracaoFinal * durationRef.current);
  };

  // O gesto de fora: o ritmo, o tempo e as vibrações (no JavaScript).
  const aoMexer = (e: PanGestureHandlerGestureEvent) => {
    ultimoEvento.current = Date.now();
    const a = arrasto.current;
    if (!a) return;
    const { translationX, translationY } = e.nativeEvent;
    const novoRitmo = ritmoDoArrasto(translationY);
    if (novoRitmo !== a.ritmo) {
      const rebase = mudarDeRitmo(a, translationX, widthRef.current, novoRitmo);
      arrasto.current = rebase;
      base.setValue(rebase.base);
      origemX.setValue(rebase.origemX);
      fator.setValue(RITMOS[novoRitmo].fator);
      hapticSelection();
      setRitmoVisto(novoRitmo);
    }
    const f = fracaoNoArrasto(arrasto.current!, translationX, widthRef.current);
    if (bateuNaPonta(ultima.current, f)) hapticImpact();
    ultima.current = f;
    mostrarSegundo(f);
  };

  const aoMudarDeEstado = (e: PanGestureHandlerStateChangeEvent) => {
    const { state, oldState, translationX, translationY, x } = e.nativeEvent;
    const agora = Date.now();
    ultimoEvento.current = agora;
    if (state === State.BEGAN) {
      // Um BEGAN colado ao fim de um gesto é desse gesto, chegado depois: era o
      // que prendia a barra (agarrava sem nada que a largasse).
      if (beganAtrasado(agora, ultimoFim.current)) return;
      inicio.current = agora;
      agarrar();
      return;
    }
    // Sem BEGAN (atrasado ou perdido), o arrasto começa aqui, de onde o dedo já vai.
    if (state === State.ACTIVE) { if (!arrasto.current) agarrar(translationX); return; }
    ultimoFim.current = agora;
    // Acabou: arrastou (larga onde está), foi um toque (salta para lá), ou
    // outro gesto ficou com ele (fica tudo como estava).
    if (oldState === State.ACTIVE && state === State.END && arrasto.current) {
      soltar(fracaoNoArrasto(arrasto.current, translationX, widthRef.current));
      return;
    }
    if (state !== State.CANCELLED && eToque(translationX, translationY, Date.now() - inicio.current) && widthRef.current > 0) {
      const alvo = Math.min(1, Math.max(0, x / widthRef.current));
      soltar(null);
      deslizarAte.current = Date.now() + 600;
      if (durationRef.current > 0) onSeekRef.current?.(alvo * durationRef.current);
      return;
    }
    soltar(null);
  };

  // Rede de segurança: um arrasto sem eventos do gesto há 4 s larga-se (sem
  // seek). E fechar o leitor ou mudar de faixa também o larga.
  useEffect(() => {
    if (!aArrastar) return;
    const vigia = setInterval(() => {
      if (arrasto.current && arrastoAbandonado(Date.now(), ultimoEvento.current)) soltar(null);
    }, 500);
    return () => clearInterval(vigia);
  }, [aArrastar]);
  useEffect(() => {
    if (arrasto.current) soltar(null);
  }, [faixa, aVista]);

  // O gesto de dentro: só a translação, no motor nativo.
  const eventoDoDedo = useMemo(
    () => Animated.event([{ nativeEvent: { translationX: dedoX } }], { useNativeDriver: true }),
    [dedoX],
  );

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  // O que se vê: a música, ou o dedo enquanto se arrasta (`modo`).
  const mostrada = useMemo(
    () => Animated.add(Animated.multiply(fracaoAnimada, Animated.subtract(1, modo)), Animated.multiply(doDedo, modo)),
    [fracaoAnimada, modo, doDedo],
  );
  // Por transformação, que anima no lado nativo: a largura (`width: x%`) é
  // layout e só mudava quando a posição chegava.
  const { avancoDoPreenchimento, avancoDoBotao } = useMemo(() => ({
    avancoDoPreenchimento: mostrada.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }),
    avancoDoBotao: mostrada.interpolate({ inputRange: [0, 1], outputRange: [0, width] }),
  }), [mostrada, width]);

  useEffect(() => {
    // Agarrar e imediato; largar e que volta com mola. Mesma assimetria do
    // resto da app -- ver src/lib/movimento.ts.
    Animated.spring(agarrado, {
      toValue: aArrastar ? 1 : 0,
      ...(aArrastar ? ESTADO : SOLTAR),
      useNativeDriver: true,
    }).start();
  }, [aArrastar, agarrado]);

  // A posição muda continuamente; a geometria do gesto não. Recriar estes
  // nós a cada segundo desmontava e voltava a ligar parte da animação nativa.
  const { espessura, tamanhoDoBotao } = useMemo(() => ({
    espessura: reduzido ? 1
      : agarrado.interpolate({ inputRange: [0, 1], outputRange: [1, BARRA_A_ARRASTAR] }),
    tamanhoDoBotao: agarrado.interpolate({
      inputRange: [0, 1], outputRange: [BOTAO_DA_BARRA.repouso, 1], // 0 em repouso (22/12)
    }),
  }), [agarrado, reduzido]);

  // A onda (item 11): as barrinhas apagadas por baixo, e as mesmas acesas numa janela
  // que anda com a música, pelo MESMO `translateX` nativo do preenchimento (a de
  // dentro anda ao contrário e fica parada à vista). Só se refazem com a música.
  const emOnda = !!onda && onda.length > 0;
  const duracaoS = Math.round(durationMs / 1000);
  const barrasDaOnda = useMemo(() => {
    if (!onda || !onda.length) return null;
    const refrao = barrasDoRefrao(refraoS, duracaoS, onda.length);
    const altura = (h: number) => ({ height: Math.max(2, Math.round(h * ALTURA_DA_ONDA)) });
    return {
      apagadas: onda.map((h, k) => (
        <View key={k} style={[styles.barraDaOnda, altura(h), refrao[k] && { backgroundColor: corDoRefrao, opacity: 0.6 }]} />
      )),
      acesas: onda.map((h, k) => <View key={k} style={[styles.barraDaOnda, styles.barraAcesa, altura(h)]} />),
    };
  }, [onda, refraoS, duracaoS, corDoRefrao]);
  const recuoDaOnda = useMemo(() => Animated.multiply(avancoDoPreenchimento, -1), [avancoDoPreenchimento]);

  const shownMs = segundoArrastado != null ? segundoArrastado * 1000 : positionMs;
  const nomeDoRitmo = RITMOS[ritmoVisto].nome;
  const [restante, alternarRestante] = useTempoRestante();

  return (
    <View style={styles.wrap}>
      <PanGestureHandler
        ref={refDeFora}
        simultaneousHandlers={refDeDentro}
        activeOffsetX={[-4, 4]}
        failOffsetY={[-10, 10]}
        onGestureEvent={aoMexer}
        onHandlerStateChange={aoMudarDeEstado}
      >
        <Animated.View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Song position"
          accessibilityValue={{ text: `${fmt(positionMs)} of ${fmt(durationMs)}` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => {
            const passo = e.nativeEvent.actionName === 'increment' ? 10_000 : -10_000;
            onSeekRef.current?.(Math.min(durationMs, Math.max(0, positionMs + passo)));
          }}
        >
          <PanGestureHandler
            ref={refDeDentro}
            simultaneousHandlers={refDeFora}
            activeOffsetX={[-4, 4]}
            failOffsetY={[-10, 10]}
            onGestureEvent={eventoDoDedo}
          >
            {/* hitSlop maior em cima/baixo para ser fácil de agarrar */}
            <Animated.View style={styles.hit}>
              {/* A pista e o botao sao IRMAOS e nao pai/filho: a pista engorda por
                  `scaleY`, e se o botao vivesse la dentro engordava com ela. */}
              <View style={styles.pista} onLayout={onLayout}>
                {emOnda && barrasDaOnda ? (
                  <>
                    {/* A mesma altura da linha na caixa: a onda ocupa a área de toque. */}
                    <View style={styles.track} />
                    <View pointerEvents="none" style={styles.onda}>{barrasDaOnda.apagadas}</View>
                    <View pointerEvents="none" style={styles.janelaDaOnda}>
                      {width > 0 ? <Animated.View style={[styles.janelaQueAnda, { width, transform: [{ translateX: avancoDoPreenchimento }] }]}>
                        <Animated.View style={[styles.ondaAcesa, { width, transform: [{ translateX: recuoDaOnda }] }]}>
                          {barrasDaOnda.acesas}
                        </Animated.View>
                      </Animated.View> : null}
                    </View>
                  </>
                ) : (
                <Animated.View style={[styles.track, grossa && styles.trackGrossa, { transform: [{ scaleY: espessura }] }]}>
                  {/* Só com a largura conhecida (23/12, auditoria A3): montado antes dela, com a música
                      em pausa ao abrir a app, ficava a barra cheia em 0:00 até a posição mudar. */}
                  {width > 0 ? <Animated.View style={[styles.fill, grossa && styles.fillGrossa, { width, transform: [{ translateX: avancoDoPreenchimento }] }]} /> : null}
                </Animated.View>
                )}
                {/* A risca do refrão (25/10, "Chorus on the progress bar"):
                    fina e meio apagada, por baixo do botão. Na onda, o refrão são as barrinhas na cor. */}
                {!emOnda && refraoS != null && durationMs > 0 ? (
                  <View pointerEvents="none" style={[styles.marcaDoRefrao, grossa && styles.marcaDoRefraoGrossa,
                    { left: `${Math.min(100, (refraoS * 1000 / durationMs) * 100)}%` }]} />
                ) : null}
                {/* Na onda não há botão (a maquete), e sim uma risca fina onde se está
                    (7/12, a variante 2C que o João escolheu): o ponto exato ao arrastar.
                    Anda com o MESMO valor nativo do botão. */}
                {emOnda ? (
                  <Animated.View pointerEvents="none" style={[styles.cursorDaOnda, { transform: [{ translateX: avancoDoBotao }] }]} />
                ) : null}
                {!emOnda ? (
                <Animated.View
                  style={[
                    styles.knob,
                    { transform: [{ translateX: avancoDoBotao }, { scale: tamanhoDoBotao }] },
                  ]}
                />
                ) : null}
              </View>
            </Animated.View>
          </PanGestureHandler>
        </Animated.View>
      </PanGestureHandler>
      <View style={styles.times}>
        {/* O tempo decorrido é o que se lê -- "onde vou" pergunta-se muito mais
            do que "quanto dura". Ficavam os dois no mesmo cinzento fraco, e
            nenhum se lia. A geometria não mudou: só o contraste. */}
        <Text style={[styles.time, styles.decorrido, aArrastar && styles.aArrastar]}>
          {fmt(shownMs)}
        </Text>
        {/* Tocar troca o total pelo que falta (e volta). Acompanha o arrasto. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={restante ? 'Show total time' : 'Show remaining time'}
           hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }}
          onPress={alternarRestante}
        >
          <Text style={styles.time}>{restante && durationMs > 0 ? fmtRestante(shownMs, durationMs) : durationMs > 0 ? fmt(durationMs) : '–:––'}</Text>
        </Pressable>
        {/* O ritmo a que se arrasta, entre os dois tempos, só quando abranda. */}
        <Text pointerEvents="none" style={[styles.ritmo, !nomeDoRitmo && styles.escondido]} accessibilityElementsHidden>
          {nomeDoRitmo || ' '}
        </Text>
      </View>
    </View>
  );
}

function criarNos() {
  const dedoX = new Animated.Value(0);
  const base = new Animated.Value(0);
  const origemX = new Animated.Value(0);
  const fator = new Animated.Value(1);
  const inversoDaLargura = new Animated.Value(0);
  const modo = new Animated.Value(0);
  const doDedo = Animated.add(
    base,
    Animated.multiply(Animated.multiply(Animated.subtract(dedoX, origemX), fator), inversoDaLargura),
  ).interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  return { dedoX, base, origemX, fator, inversoDaLargura, modo, doDedo };
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  // Fora do fluxo: aparecer não empurra nada (fica entre os dois tempos).
  ritmo: {
    position: 'absolute',
    left: 48,
    right: 48,
    top: 0,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  escondido: { opacity: 0 },
  hit: {
    paddingVertical: TOQUE_DA_BARRA,
    justifyContent: 'center',
  },
  // A caixa que da a largura e onde o botao se posiciona. Sem altura
  // propria: e a pista que a define, e o botao sai dela para os lados.
  pista: {
    justifyContent: 'center',
  },
  track: {
    height: 5,
    borderRadius: 2.5,
    // O preenchimento anda por `translateX` a partir de fora da pista.
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'center',
  },
  trackGrossa: { height: 8, borderRadius: 4 },
  marcaDoRefrao: {
    position: 'absolute', width: 2, height: 8, marginLeft: -1, borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.42)',
  },
  marcaDoRefraoGrossa: { height: 12 },
  // A onda por cima e por baixo da linha, na área de toque (`ALTURA_DA_ONDA`).
  onda: {
    position: 'absolute', left: 0, right: 0, top: (5 - ALTURA_DA_ONDA) / 2, height: ALTURA_DA_ONDA,
    flexDirection: 'row', alignItems: 'center', gap: 2,
  },
  janelaDaOnda: {
    position: 'absolute', left: 0, right: 0, top: (5 - ALTURA_DA_ONDA) / 2, height: ALTURA_DA_ONDA, overflow: 'hidden',
  },
  janelaQueAnda: { height: ALTURA_DA_ONDA, overflow: 'hidden' },
  ondaAcesa: { height: ALTURA_DA_ONDA, flexDirection: 'row', alignItems: 'center', gap: 2 },
  barraDaOnda: { flex: 1, borderRadius: 1.5, backgroundColor: 'rgba(255,255,255,0.26)' },
  barraAcesa: { backgroundColor: colors.text },
  // A risca de onde se está: 3 pt acima e abaixo da onda, com o brilho da linha de luz.
  cursorDaOnda: {
    position: 'absolute', left: 0, top: (5 - ALTURA_DA_ONDA) / 2 - 3, width: 2, height: ALTURA_DA_ONDA + 6, marginLeft: -1,
    borderRadius: 1, backgroundColor: '#FFFFFF',
    shadowColor: '#FFFFFF', shadowOpacity: 0.6, shadowRadius: 3, shadowOffset: { width: 0, height: 0 },
  },
  fillGrossa: { borderRadius: 4 },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 2,
    backgroundColor: colors.text,
  },
  // Desenhado sempre no tamanho GRANDE e encolhido por escala. Assim a
  // margem que o centra nao tem de mudar com o estado -- e escalar e a
  // volta do centro, por isso ele nao se desloca ao crescer.
  knob: {
    position: 'absolute',
    left: 0,
    width: BOTAO_DA_BARRA.grande,
    height: BOTAO_DA_BARRA.grande,
    borderRadius: BOTAO_DA_BARRA.grande / 2,
    backgroundColor: colors.text,
    marginLeft: -BOTAO_DA_BARRA.grande / 2,
  },
  times: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  time: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '500',
    color: '#D3D5DC',
    fontVariant: ['tabular-nums'],
  },
  decorrido: {
    color: '#D3D5DC',
    fontWeight: '600',
  },
  // A arrastar, o número que muda passa a ser o mais legível do ecrã: é a
  // confirmação de para onde se vai, sem precisar de balão nenhum.
  aArrastar: {
    color: colors.text,
  },
});
