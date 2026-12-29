import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  PanGestureHandler, State,
  type PanGestureHandlerGestureEvent, type PanGestureHandlerStateChangeEvent,
} from 'react-native-gesture-handler';
import { efeitoDoTemporizador } from '../lib/efeitoDasDefinicoes';
import { hapticSelection } from '../lib/haptics';
import { ROTULOS } from '../lib/rotulosDasDefinicoes';
import {
  fraccaoDosMinutos, MINUTOS_MAXIMO, MINUTOS_MINIMO, minutosCertos, minutosDaFraccao, PASSO_DOS_MINUTOS,
} from '../lib/temporizador';
import { usePlayer } from '../state/player';
import { escolherTemporizador, lerTemporizador, useTemporizador } from '../state/temporizador';
import { colors, radii, spacing, type } from '../theme';
import { BottomSheet } from './BottomSheet';
import { Interruptor } from './Interruptor';
import { PillButton } from './PillButton';
import { BotaoDeSeda } from './Seda';

const ALTURA_TOQUE = 44;
const TRILHO = 4;
const BOLA = 18;

/**
 * A folha do temporizador (28/12, a 3B de `docs/auditoria-2026-12-28-maquete.html`): os minutos
 * à escolha, a hora a que a música pára e o "Fade out". Abre-se da lua do leitor e das
 * Definições, que tinham um menu com tempos fixos. O "End of song" e o desligar, que a maquete
 * não tinha, ficam por baixo.
 */
export function FolhaDoTemporizador({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} titulo={ROTULOS.temporizador}>
      <Conteudo aoFechar={onClose} />
    </BottomSheet>
  );
}

/** À parte: só com a folha aberta se segue o tempo que falta, que muda a cada segundo. */
function Conteudo({ aoFechar }: { aoFechar: () => void }) {
  useEffect(lerTemporizador, []);
  const guardados = useTemporizador((s) => s.minutos);
  const descer = useTemporizador((s) => s.descer);
  const [escolhidos, setEscolhidos] = useState<number | null>(null);
  const minutos = escolhidos ?? guardados;
  const noFim = usePlayer((s) => s.pararNoFimDaFaixa);
  const fimEm = usePlayer((s) => s.sleepTimerEndsAt);
  const aContar = noFim || !!fimEm;
  // A hora a que pára anda com o relógio enquanto a folha está aberta.
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), 5000);
    return () => clearInterval(id);
  }, []);
  const escolher = (fazer: () => void) => { hapticSelection(); fazer(); aoFechar(); };
  const leitor = usePlayer.getState;

  return (
    <View style={styles.tudo}>
      {aContar ? (
        <Text style={styles.agora}>
          {`On now · ${efeitoDoTemporizador({ restanteS: fimEm ? Math.max(1, (fimEm - agora.getTime()) / 1000) : 0, agora, noFimDaFaixa: noFim })}`}
        </Text>
      ) : null}
      <View style={styles.linha}>
        <Text style={styles.minutos}>{`${minutos} minutes`}</Text>
        <Text style={styles.hora}>{efeitoDoTemporizador({ restanteS: minutos * 60, agora })}</Text>
      </View>
      <BarraDosMinutos valor={minutos} aoMudar={setEscolhidos} />
      <View style={[styles.linha, styles.descida]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[type.body, { fontWeight: '600' }]}>Fade out</Text>
          <Text style={type.caption}>Lowers the volume over the last 30 seconds</Text>
        </View>
        <Interruptor value={descer} accessibilityLabel="Fade out"
          onValueChange={(v) => { hapticSelection(); escolherTemporizador({ descer: v }); }} />
      </View>
      <PillButton label="Start timer" onPress={() => {
        escolherTemporizador({ minutos });
        leitor().setSleepTimer(minutos);
        aoFechar();
      }} />
      <View style={styles.outros}>
        <BotaoDeSeda rotulo="End of song" altura={44} ligado={noFim} style={styles.metade}
          onPress={() => escolher(() => leitor().setSleepTimerNoFimDaFaixa())} />
        {aContar ? (
          <BotaoDeSeda rotulo="Turn off" altura={44} style={styles.metade} onPress={() => escolher(() => leitor().setSleepTimer(0))} />
        ) : null}
      </View>
    </View>
  );
}

/**
 * De 5 em 5 minutos, até 2 horas. O gesto e o desenho são os das outras barras
 * (`BarraDoLimite`): Gesture Handler com `minDist` 0, para a folha não roubar o arrasto.
 */
function BarraDosMinutos({ valor, aoMudar }: { valor: number; aoMudar: (min: number) => void }) {
  const largura = useRef(0);
  const ir = (min: number) => {
    const novo = minutosCertos(min);
    if (novo === valor) return;
    hapticSelection();
    aoMudar(novo);
  };
  const noPonto = (x: number) => { if (largura.current) ir(minutosDaFraccao(x / largura.current)); };
  const onde = `${fraccaoDosMinutos(valor) * 100}%` as const;
  return (
    <PanGestureHandler minDist={0}
      onGestureEvent={(e: PanGestureHandlerGestureEvent) => noPonto(e.nativeEvent.x)}
      // O toque parado também escolhe: sem se mexer, o pan só passa pelo BEGAN.
      onHandlerStateChange={(e: PanGestureHandlerStateChangeEvent) => { if (e.nativeEvent.state === State.BEGAN) noPonto(e.nativeEvent.x); }}>
      <View
        onLayout={(e) => { largura.current = e.nativeEvent.layout.width; }}
        collapsable={false}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Minutes"
        accessibilityValue={{ min: MINUTOS_MINIMO, max: MINUTOS_MAXIMO, now: valor, text: `${valor} minutes` }}
        accessibilityActions={[{ name: 'increment', label: 'More' }, { name: 'decrement', label: 'Less' }]}
        onAccessibilityAction={(e) => ir(valor + (e.nativeEvent.actionName === 'increment' ? PASSO_DOS_MINUTOS : -PASSO_DOS_MINUTOS))}
        style={styles.barra}
      >
        <View style={styles.trilho}><View style={[styles.cheio, { width: onde }]} /></View>
        <View pointerEvents="none" style={[styles.bola, { left: onde }]} />
      </View>
    </PanGestureHandler>
  );
}

const styles = StyleSheet.create({
  tudo: { paddingBottom: spacing.sm },
  agora: { ...type.caption, marginTop: -spacing.sm, marginBottom: spacing.md },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  minutos: { fontSize: 28, lineHeight: 36, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  hora: { ...type.caption, fontVariant: ['tabular-nums'] },
  barra: { height: ALTURA_TOQUE, justifyContent: 'center', marginBottom: spacing.sm },
  trilho: { height: TRILHO, borderRadius: radii.pill, backgroundColor: colors.border, overflow: 'hidden' },
  cheio: { height: TRILHO, backgroundColor: colors.text },
  bola: { position: 'absolute', width: BOLA, height: BOLA, marginLeft: -BOLA / 2, borderRadius: radii.pill, backgroundColor: colors.text },
  descida: { marginBottom: spacing.xl },
  outros: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  metade: { flex: 1 },
});
