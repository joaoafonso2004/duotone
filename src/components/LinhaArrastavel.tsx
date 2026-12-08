import React from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import {
  PanGestureHandler, State,
  type PanGestureHandlerGestureEvent, type PanGestureHandlerStateChangeEvent,
} from 'react-native-gesture-handler';
import { desvioDaLinha } from '../lib/arrastarFila';
import type { AcaoDaLinha, NomeDaAcaoDaLinha } from '../lib/menuDaFaixa';
import { pedirFluidez } from '../state/fluidez';
import { colors } from '../theme';

/** Quanto tempo de dedo parado numa linha abre o arrasto. */
export const TOQUE_LONGO_PARA_ARRASTAR_MS = 500;

/**
 * Uma linha que se pega e se muda de sítio.
 *
 * ## Os dois gestos
 *
 * **A pega (≡) pega logo**, ao primeiro movimento: é o gesto de reordenar que
 * o iOS ensinou, e o que a pega promete.
 *
 * **Meio segundo de dedo parado em qualquer ponto da linha** também abre o
 * arrasto, para quem não der pela pega. Mexer antes disso é deslizar a lista
 * (o gesto falha e a lista fica com o dedo); um toque curto toca a música.
 *
 * ## Porque é do Gesture Handler (3/10)
 *
 * Era um `PanResponder`, e continuou a sê-lo enquanto a fila vivia numa folha
 * feita à mão (que sabia não fechar com uma linha pegada). A fila passou a
 * uma folha NATIVA do iOS, e aí o gesto da folha -- arrastar para baixo -- é
 * um reconhecedor do UIKit, que passa à frente dos toques do React Native e os
 * cancela: arrastar uma música para baixo arrastava a folha. Os gestos do
 * Gesture Handler entram na mesma arbitragem do UIKit, e o primeiro a ativar
 * fica com o dedo -- o toque longo (o dedo parado) e a pega (ao primeiro
 * ponto) ativam antes de a folha ter distância para começar.
 *
 * ## Quem é a linha pegada, sem esperar pelo React
 *
 * O `pegadaRef` diz qual das linhas está pegada, e é escrito no próprio
 * gesto. Com uma prop, o primeiro movimento a seguir ao toque longo ainda
 * chegava antes do render que a marcava.
 */
/** Quanto uma vizinha demora a ceder o lugar (25/10: era um salto de 16 px). */
export const CEDER_MS = 150;

export function LinhaArrastavel({
  index, arrastarIndex, ativa, pegadaRef, podeArrastar, altura, dy, total, podeEscrever, ordemMudou, aEsperarOrdem,
  aoComecar, aoPegar, aoMover, aoLargar, aoCancelar, children, acessibilidade,
}: {
  index: number;
  /** Qual das linhas está a ser arrastada, para as vizinhas. `null` = nenhuma. */
  arrastarIndex: number | null;
  /**
   * Esta é a linha pegada, pela CHAVE (8/12). Pelo índice, o commit da lista
   * reordenada podia chegar antes do do fim do arrasto, e o índice velho
   * apontava para outra música: ela ficava um instante com o ar de pegada.
   */
  ativa: boolean;
  /** O arrasto ainda pode escrever nos desvios (fecha-se quando a linha assenta). */
  podeEscrever: () => boolean;
  /** Este render traz a lista reordenada pelo arrasto: o desvio passa para fora (ver `fora`). */
  ordemMudou: boolean;
  /** A linha assentou e a lista ainda não se reordenou: nada se mexe até lá. */
  aEsperarOrdem: boolean;
  /** O mesmo, mas escrito no gesto: é o que decide quem fica com o dedo. */
  pegadaRef: React.RefObject<number | null>;
  /** Numa sessão a fila é de toda a gente e não se reordena daqui. */
  podeArrastar: boolean;
  altura: number;
  dy: Animated.Value;
  /** Quantas linhas tem a lista: o sítio onde a pegada cai nunca passa da última. */
  total: number;
  /** O arrasto abre aqui (a pega, ou o toque longo). */
  aoComecar: (index: number) => void;
  /**
   * O arrasto arrancou, com o dedo `yNaVista` pontos abaixo do topo de `vista`
   * (a linha ou a pega). Quem é dono da lista mede onde a vista está nela.
   * Nada de coordenadas do ecrã: numa folha nativa, as do React Native e as do
   * UIKit não batem (ver `useArrastarLista`).
   */
  aoPegar: (yNaVista: number, vista: View | null) => void;
  /**
   * A cada movimento, quanto o dedo andou. Quem escreve no `dy` animado é o
   * dono da lista e não esta linha: durante o deslize o valor tem de somar o
   * que a lista correu, senão a linha fica para trás.
   */
  aoMover: (dy: number) => void;
  aoLargar: (dyFinal: number) => void;
  /**
   * O sistema tirou-nos o dedo (uma chamada a entrar, por exemplo). Não é um
   * largar: largar com o deslocamento a zero ainda contava o que a lista
   * tinha corrido, e a música mudava de sítio sem ninguém a ter largado.
   */
  aoCancelar: () => void;
  /**
   * Recebe quem embrulha a pega (≡) com o gesto dela, ou `null` sem arrasto.
   * A pega desenha-se como sempre e passa por `envolverPega(<View>≡</View>)`.
   */
  children: (envolverPega: ((pega: React.ReactElement) => React.ReactElement) | null) => React.ReactNode;
  /**
   * O VoiceOver (A5, 31/10): a linha passa a UM elemento, com o nome da música
   * e as ações no rotor ("Move up", "Move down", "Remove from queue"…, de
   * `acoesDaLinha` em lib/menuDaFaixa.ts). Arrumar só se fazia com o dedo (a
   * pega, o toque longo, o deslize para tirar), e com o VoiceOver nada disso
   * se alcança.
   */
  acessibilidade?: { rotulo: string; acoes: readonly AcaoDaLinha[]; aoAcao: (nome: NomeDaAcaoDaLinha) => void };
}) {
  const activo = ativa;
  // Os gestos leem tudo por referência -- incluindo o índice, que muda quando
  // a fila se reordena e esta mesma linha passa a estar noutro sítio.
  const indexRef = React.useRef(index);
  indexRef.current = index;
  const podeRef = React.useRef(podeArrastar);
  podeRef.current = podeArrastar;
  const cb = React.useRef({ aoComecar, aoPegar, aoMover, aoLargar, aoCancelar });
  cb.current = { aoComecar, aoPegar, aoMover, aoLargar, aoCancelar };
  const minha = () => pegadaRef.current === indexRef.current;
  // As vistas dos dois gestos: o `y` de cada um é relativo à SUA vista.
  const vistaDaLinha = React.useRef<View>(null);
  const vistaDaPega = React.useRef<View>(null);

  // Os mesmos para a linha e para a pega: só muda o que os ativa.
  const aoMexer = React.useCallback((e: PanGestureHandlerGestureEvent) => {
    if (minha()) cb.current.aoMover(e.nativeEvent.translationY);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const criarAoMudar = (vista: React.RefObject<View | null>) => (e: PanGestureHandlerStateChangeEvent) => {
    const { state, oldState, translationY, y } = e.nativeEvent;
    if (state === State.ACTIVE) {
      if (!podeRef.current) return;
      cb.current.aoComecar(indexRef.current);
      // `y` é onde o dedo está agora; o arrasto conta a partir de onde pegou.
      cb.current.aoPegar(y - translationY, vista.current);
      return;
    }
    if (oldState !== State.ACTIVE) return;
    if (state === State.END) cb.current.aoLargar(translationY);
    else cb.current.aoCancelar();
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const aoMudarNaLinha = React.useCallback(criarAoMudar(vistaDaLinha), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const aoMudarNaPega = React.useCallback(criarAoMudar(vistaDaPega), []);

  const envolverPega = React.useCallback((pega: React.ReactElement) => (
    <PanGestureHandler minDist={1} onGestureEvent={aoMexer} onHandlerStateChange={aoMudarNaPega}>
      {/* Uma vista própria por baixo do gesto: o filho de um handler tem de ser nativo. */}
      <View ref={vistaDaPega} collapsable={false}>{pega}</View>
    </PanGestureHandler>
  ), [aoMexer, aoMudarNaPega]);

  /**
   * O deslocamento desta linha, SEMPRE ligado à vista (20/10).
   *
   * Era a interpolação do `dy` durante o arrasto e um `translateY: 0` fixo
   * fora dele. No Fabric, o Animated sem driver nativo escreve na vista nativa
   * e só acerta o React 48 ms depois (`createAnimatedPropsHook` do RN): uma
   * vizinha que começava a ceder o lugar nesses 48 ms antes de largar ficava
   * deslocada para sempre, porque o React a julgava a 0 e o 0 do fim não lhe
   * mudava nada. Eram as linhas umas por cima das outras, com um buraco, na
   * fila do iPhone. Com o valor sempre ligado, o 0 do fim chega pelo mesmo
   * caminho que o resto. E só escreve quem muda: as linhas paradas já não se
   * redesenham a cada movimento do dedo.
   */
  const desvio = React.useRef(new Animated.Value(0)).current;
  /**
   * O fim do arrasto sem a lista a piscar (8/12).
   *
   * O desvio é do driver nativo (25/10: a vizinha cede o lugar sem esperar pelo
   * JavaScript), e o driver nativo escreve na vista LOGO, enquanto a lista
   * reordenada só chega ao ecrã quando o commit do React for montado, uns
   * fotogramas depois. Pôr o desvio a 0 no fim mostrava, entre os dois, a ordem
   * antiga: no vídeo do João de 8/12 a música largada voltava ~4 fotogramas ao
   * sítio de onde veio e só depois aparecia no novo.
   *
   * Agora o desvio nativo nunca volta a 0 no fim. A vista de fora tem um
   * deslocamento do React (`fora`), e o commit que traz a lista reordenada
   * passa-lhe o desvio desta linha, com o sinal trocado: a linha muda de lugar
   * e o desvio deixa de contar NO MESMO commit, montado de uma vez. Em repouso,
   * `fora` + o valor nativo = 0; durante o arrasto, o nativo é `-fora + d`.
   */
  const foraRef = React.useRef(0);
  /** Quanto esta linha está desviada do lugar dela, sem contar o `fora`. */
  const dRef = React.useRef(0);
  const fora = ordemMudou ? foraRef.current - dRef.current : foraRef.current;
  // Antes do efeito do desvio (a ordem dos efeitos é a da declaração).
  React.useLayoutEffect(() => {
    if (fora === foraRef.current) return;
    foraRef.current = fora;
    dRef.current = 0;
  }, [fora]);
  const cedencia = React.useRef<Animated.CompositeAnimation | null>(null);
  // Antes de pintar: com o `useEffect`, a lista reordenada aparecia um frame
  // com os deslocamentos do arrasto ainda postos.
  React.useLayoutEffect(() => {
    // Já: a pegada segue o dedo.
    const por = (d: number) => {
      cedencia.current?.stop();
      cedencia.current = null;
      if (d === dRef.current) return;
      dRef.current = d;
      desvio.setValue(d - foraRef.current);
    };
    // A deslizar: uma vizinha cede o lugar (ou volta a ele) em `CEDER_MS`, em
    // vez de saltar numa banda de 16 px do dedo -- era o "muito snappy" (25/10).
    // No driver nativo, que não espera pelo JavaScript ocupado com o gesto.
    const ceder = (d: number) => {
      if (d === dRef.current) return;
      dRef.current = d;
      cedencia.current?.stop();
      const v = d - foraRef.current;
      const a = Animated.timing(desvio, {
        toValue: v, duration: CEDER_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true,
      });
      cedencia.current = a;
      a.start(() => { if (cedencia.current === a) cedencia.current = null; });
    };
    if (arrastarIndex != null && altura > 0 && podeEscrever()) {
      const valor = () => (dy as unknown as { __getValue: () => number }).__getValue();
      if (activo) {
        por(valor());
        const id = dy.addListener(({ value }) => { if (podeEscrever()) por(value); });
        return () => dy.removeListener(id);
      }
      // As outras cedem o lugar quando a pegada passa o meio delas (`desvioDaLinha`).
      const alvo = (d: number) => desvioDaLinha(index, arrastarIndex, d, altura, total);
      ceder(alvo(valor()));
      const id = dy.addListener(({ value }) => { if (podeEscrever()) ceder(alvo(value)); });
      return () => dy.removeListener(id);
    }
    // A linha assentou: o commit da lista reordenada leva o desvio (`fora`).
    if (aEsperarOrdem || ordemMudou) return;
    // Sem reordenar (largada no sítio de onde veio, a lista mudou por baixo do
    // dedo, ou o reordenar não chegou): volta ao lugar, a deslizar.
    ceder(0);
  }, [activo, arrastarIndex, altura, desvio, dy, index, total, podeEscrever, aEsperarOrdem, ordemMudou]);

  /** A pegada cresce um pouco ao pegar e encolhe ao largar, a deslizar (25/10). */
  const escala = React.useRef(new Animated.Value(1)).current;
  React.useEffect(() => {
    // Ao pegar, o arrasto já segura os 120 Hz (`useArrastarLista`); ao largar,
    // ele solta-os, e encolher ainda tem de ir a 120 Hz.
    if (!activo) pedirFluidez(250);
    Animated.timing(escala, {
      toValue: activo ? 1.03 : 1, duration: activo ? 120 : 200,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [activo, escala]);
  // A MESMA forma sempre (os dois valores ligados), e o objeto só nasce uma
  // vez: trocar a forma do transform refazia a ligação do Animated.
  const estilo = React.useMemo(() => ({ transform: [{ translateY: desvio }, { scale: escala }] }), [desvio, escala]);

  return (
    // A vista de fora só leva o `fora` (ver em cima), e é do React: muda no
    // mesmo commit em que a linha muda de lugar. O `zIndex` é o que põe a linha
    // pegada POR CIMA das vizinhas. Sem ele ela passa por baixo assim que as
    // alcança, e o que se vê é a música a desaparecer debaixo da lista.
    <View style={[{ transform: [{ translateY: fora }] }, activo && styles.aPegar]}>
      <PanGestureHandler
        enabled={podeArrastar}
        activateAfterLongPress={TOQUE_LONGO_PARA_ARRASTAR_MS}
        onGestureEvent={aoMexer}
        onHandlerStateChange={aoMudarNaLinha}
      >
        <Animated.View
          ref={vistaDaLinha}
          style={estilo}
          accessible={!!acessibilidade}
          accessibilityLabel={acessibilidade?.rotulo}
          accessibilityActions={acessibilidade ? [...acessibilidade.acoes] : undefined}
          onAccessibilityAction={acessibilidade ? (e) => acessibilidade.aoAcao(e.nativeEvent.actionName as NomeDaAcaoDaLinha) : undefined}
        >
          <View style={activo ? styles.pegada : undefined}>
            {children(podeArrastar ? envolverPega : null)}
          </View>
        </Animated.View>
      </PanGestureHandler>
    </View>
  );
}

const styles = StyleSheet.create({
  aPegar: { zIndex: 3, elevation: 3 },
  pegada: {
    backgroundColor: colors.surfaceHigh,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
});
