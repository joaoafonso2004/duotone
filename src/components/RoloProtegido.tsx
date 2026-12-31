import React, { createContext, forwardRef, useContext, useMemo } from 'react';
import { Animated, View, type GestureResponderEvent, type ScrollViewProps } from 'react-native';
import { criarGuardaDoScroll, type GuardaDoScroll } from '../lib/guardaDoScroll';

const Guarda = createContext<GuardaDoScroll | null>(null);
/** O guarda da página à volta; `null` fora dela (numa folha), onde tudo responde como sempre. */
export const useGuardaDoScroll = () => useContext(Guarda);

/**
 * A página que rola das Definições e da Customise (31/12): um toque dado para a parar,
 * ou logo a seguir, não carrega em nada (`lib/guardaDoScroll.ts`). Os botões param aqui,
 * na `View` de dentro; os interruptores e as barras, que são do iOS e do Gesture Handler,
 * perguntam ao guarda (`Interruptor`, `BarraVelocidade`, `BarraDoLimite`, `Deslizador`).
 *
 * Quem fica com o toque é a `View` de DENTRO, nunca uma à volta: uma vista por cima do
 * `ScrollView` com o toque trava o scroll nativo (`_shouldDisableScrollInteraction`).
 */
export const RoloProtegido = forwardRef<any, Omit<ScrollViewProps, 'onScroll'> & { onScroll?: (...a: any[]) => void }>(
  function RoloProtegido({ children, contentContainerStyle, ...resto }, ref) {
    const guarda = useMemo(() => criarGuardaDoScroll(), []);
    const doRolo = useMemo(() => ({
      onScrollBeginDrag: guarda.comecouArrasto,
      onScrollEndDrag: guarda.acabouArrasto,
      onMomentumScrollBegin: guarda.comecouInercia,
      onMomentumScrollEnd: guarda.acabouInercia,
      onTouchStart: (e: GestureResponderEvent) => guarda.pousou(e.nativeEvent.touches.length),
      onTouchEnd: (e: GestureResponderEvent) => { if (!e.nativeEvent.touches.length) guarda.levantou(); },
      onTouchCancel: guarda.levantou,
    }), [guarda]);
    return (
      <Guarda.Provider value={guarda}>
        <Animated.ScrollView {...resto} ref={ref} {...doRolo}>
          <View style={contentContainerStyle} onStartShouldSetResponderCapture={guarda.aMexer}>{children}</View>
        </Animated.ScrollView>
      </Guarda.Provider>
    );
  },
);
