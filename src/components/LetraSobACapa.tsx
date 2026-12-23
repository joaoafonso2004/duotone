import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ALTURA_DA_LINHA_SOB_A_CAPA, chaveDoEstado, estadoDaLetraSobACapa, linhasGuardadas, SEM_LINHA, type LetraSobACapa as Modo,
} from '../lib/letraSobACapa';
import type { LyricLine } from '../lib/lyricsParser';
import { pedirFluidez } from '../state/fluidez';
import { lyricsCacheKey, useLyrics } from '../state/lyrics';
import { usePlayer } from '../state/player';
import type { Track } from '../types';

/** O ar por cima e por baixo do lugar da linha. */
const AR = 6;
/** A troca de uma linha para a seguinte: a nova sobe um nada e acende. */
const TROCA_MS = 320;
/** Aparecer e apagar (a voz que volta, o instrumental, o verso da capa aberto). */
const MOSTRAR_MS = 350;
const SUBIDA = 10;

const SEM_LINHAS: LyricLine[] = [];
type Bloco = { a: string; b: string | null };

/**
 * A linha da letra por baixo da capa do leitor do iPhone (8/12, a L1 "No chão" de
 * `docs/amigos-e-letra-maquete.html`; as contas em `lib/letraSobACapa.ts`). Parada,
 * direita e ao centro, por baixo da capa e da sombra dela: a capa flutua por cima,
 * a letra lê-se sempre igual.
 *
 * O lugar está sempre lá (uma ou duas linhas, a escolha do Customise): com ou sem
 * letra, a capa e o nome não saltam. Tocar abre a letra inteira (o verso da capa).
 *
 * Lê a posição por um seletor que só muda com a LINHA (como o `LyricsView`): o
 * leitor não se redesenha a cada aviso do motor.
 */
export const LetraSobACapa = memo(function LetraSobACapa({ track, modo, escondida, reduzido, aoTocar }: {
  track: Track | null;
  modo: Modo;
  /** Com o verso da capa aberto (a letra está lá em grande), a fila, o carro ou o leitor fechado. */
  escondida: boolean;
  reduzido: boolean;
  aoTocar: () => void;
}) {
  const entrada = useLyrics((s) => (track ? s.entries[lyricsCacheKey(track)] : undefined));
  const data = entrada?.status === 'ready' ? entrada.data : null;
  const lines = data && data.timingAvailable && !data.instrumental ? data.parsedLines : SEM_LINHAS;
  const chaveDaFaixa = track ? `${track.source}:${track.sourceId}` : '';
  // A posição é da música que toca: com outra à vista (a meio de um skip), nada.
  const chave = usePlayer(useCallback((s: { current: Track | null; positionMs: number }) => {
    const c = s.current;
    if (!c || `${c.source}:${c.sourceId}` !== chaveDaFaixa) return chaveDoEstado(SEM_LINHA);
    return chaveDoEstado(estadoDaLetraSobACapa(lines, s.positionMs, modo));
  }, [lines, modo, chaveDaFaixa]));
  const [indice, seguinte] = chave.split(':').map(Number) as [number, number];

  // A linha de agora e a que sai, para as duas se cruzarem na troca.
  const [bloco, setBloco] = useState<Bloco | null>(null);
  const [antes, setAntes] = useState<Bloco | null>(null);
  const blocoRef = useRef<Bloco | null>(null);
  const indiceAntes = useRef(-1);
  const troca = useRef(new Animated.Value(1)).current;
  const mostrar = useRef(new Animated.Value(0)).current;
  const visivel = indice >= 0 && !escondida;

  useEffect(() => {
    const vinhaApagada = indiceAntes.current < 0;
    indiceAntes.current = indice;
    if (indice < 0) return;
    const novo: Bloco = { a: lines[indice]?.text ?? '', b: seguinte >= 0 ? lines[seguinte]?.text ?? null : null };
    const velho = blocoRef.current;
    if (velho && velho.a === novo.a && velho.b === novo.b) return;
    blocoRef.current = novo;
    setBloco(novo);
    troca.stopAnimation();
    // A voz que volta (ou a primeira linha) só acende com a caixa: sem a de antes
    // a sair por cima, que já não estava à vista.
    if (vinhaApagada) { setAntes(null); troca.setValue(1); return; }
    setAntes(velho);
    troca.setValue(0);
    pedirFluidez(TROCA_MS + 150);
    Animated.timing(troca, { toValue: 1, duration: reduzido ? 0 : TROCA_MS, useNativeDriver: true }).start();
  }, [indice, seguinte, lines, reduzido, troca]);

  useEffect(() => {
    pedirFluidez(MOSTRAR_MS + 150);
    const a = Animated.timing(mostrar, { toValue: visivel ? 1 : 0, duration: reduzido ? 0 : MOSTRAR_MS, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [visivel, reduzido, mostrar]);

  // As interpolações uma vez, e não por desenho.
  const estilos = useMemo(() => ({
    entra: {
      opacity: troca,
      transform: [{ translateY: troca.interpolate({ inputRange: [0, 1], outputRange: [reduzido ? 0 : SUBIDA, 0] }) }],
    },
    sai: {
      opacity: troca.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
      transform: [{ translateY: troca.interpolate({ inputRange: [0, 1], outputRange: [0, reduzido ? 0 : -SUBIDA] }) }],
    },
  }), [troca, reduzido]);

  const n = linhasGuardadas(modo);
  if (!n) return null;
  const altura = n * ALTURA_DA_LINHA_SOB_A_CAPA;
  const linhas = (b: Bloco) => (
    <>
      <Text style={styles.linha} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{b.a}</Text>
      {n === 2 && b.b ? <Text style={[styles.linha, styles.seguinte]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{b.b}</Text> : null}
    </>
  );
  return (
    <Pressable
      onPress={aoTocar}
      disabled={!visivel}
      accessibilityRole="button"
      accessibilityLabel="Show lyrics"
      accessibilityElementsHidden={!visivel}
      importantForAccessibility={visivel ? 'auto' : 'no-hide-descendants'}
      style={() => [styles.lugar, { height: altura + AR * 2 }]}
    >
      <Animated.View pointerEvents="none" style={[styles.caixa, { height: altura, opacity: mostrar }]}>
        {antes ? <Animated.View style={[styles.bloco, estilos.sai]}>{linhas(antes)}</Animated.View> : null}
        {bloco ? <Animated.View style={[styles.bloco, estilos.entra]}>{linhas(bloco)}</Animated.View> : null}
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  lugar: { justifyContent: 'center', paddingHorizontal: 32 },
  caixa: { overflow: 'hidden' },
  bloco: { position: 'absolute', left: 0, right: 0, top: 0 },
  linha: {
    color: 'rgba(255,255,255,0.94)', fontSize: 17, lineHeight: ALTURA_DA_LINHA_SOB_A_CAPA, fontWeight: '700',
    textAlign: 'center', letterSpacing: -0.2,
  },
  seguinte: { opacity: 0.4 },
});
