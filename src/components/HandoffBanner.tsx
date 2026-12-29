import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { useComandarOutro } from '../lib/comandarOutro';
import { estaAcordado } from '../lib/duotoneConnect';
import { deviceLabel, resumoDaFila } from '../lib/handoff';
import { hapticSelection } from '../lib/haptics';
import { useHandoffSession } from '../lib/sessionSync';
import { useAlturaDosSeparadores } from '../state/doca';
import { useMusicaDoOutroAparelho } from '../state/outroAparelho';
import { usePlayer } from '../state/player';
import { useTheme } from '../state/theme';
import { colors, MINI_PLAYER_HEIGHT, radii } from '../theme';
import { pedirFluidez } from '../state/fluidez';
import { ComandoRemoto, fmtRelogio, PontoAoVivo } from './OutroAparelho';
import { useSemSalto } from './Revelar';

/**
 * O aviso de chegada do outro aparelho, no iPhone (1/11,
 * `docs/continuar-aqui-maquete.html`): "● PLAYING ON PC · 0:32", a música, a
 * fila numa linha, ⏮ ⏯ ⏭ e o "Continue here".
 *
 * É só a CHEGADA: o X recolhe-o para a lingueta no canto da base (com música
 * aqui) ou para o mini do outro aparelho (sem música aqui), e marca a sessão
 * como vista. Antes calava o aparelho 15 minutos, sem porta para voltar.
 *
 * Desde 20/12 (a B de `docs/social-perfil-maquete.html`) recolhe sozinho ao fim
 * de 4 s: diz uma vez que o PC está a tocar e sai da frente (tapava o fim das
 * listas). Um toque no cartão recomeça a conta, e com o VoiceOver são 15 s. A
 * lingueta volta a abri-lo (`reverOAviso`). A animação de recolher foi refinada
 * a pedido: em vez de encolher para um ponto (a escala a 0,2), desce um pouco
 * para a base e para o lado da lingueta, a acelerar, e a lingueta nasce com uma
 * mola.
 * Também é aqui que vive o `useHandoffSession` (uma vez só): o resto lê a store.
 */
export function HandoffBanner() {
  const insets = useSafeAreaInsets();
  const separadores = useAlturaDosSeparadores();
  const theme = useTheme((s) => s.porTras);
  const aTocarAqui = usePlayer((s) => s.isPlaying && !!s.current);
  const comMusicaAqui = usePlayer((s) => !!s.current);
  const expanded = usePlayer((s) => s.expanded);
  const { session, aviso, positionMs, dismiss, adopt } = useHandoffSession();
  const { comandar, aMandar, aviso: avisoDoComando } = useComandarOutro(session);
  const reduzido = useReducedMotion();
  const musica = useMusicaDoOutroAparelho(session);
  const saida = useRef(new Animated.Value(0)).current;
  const aRecolher = useRef(false);
  useEffect(() => { saida.setValue(0); aRecolher.current = false; }, [session?.deviceId, aviso, saida]);
  const visivel = !!session && !!musica && !!aviso && !expanded;

  // Desce para onde vai ficar (a lingueta à direita, ou o mini por baixo). O X e a conta dos 4 s.
  const recolher = useCallback((comToque: boolean) => {
    if (aRecolher.current) return;
    aRecolher.current = true;
    if (comToque) hapticSelection();
    if (reduzido) { dismiss(); return; }
    pedirFluidez(500); // 28/11, A3 da análise do iPhone
    // A curva de saída "acelerada": começa devagar e sai depressa, sem ressalto.
    Animated.timing(saida, { toValue: 1, duration: 300, easing: Easing.bezier(0.3, 0, 0.8, 0.15), useNativeDriver: true })
      .start(() => dismiss());
  }, [reduzido, dismiss, saida]);

  // Recolhe sozinho (20/12). Um toque no cartão recomeça a conta.
  const [mexido, setMexido] = useState(0);
  useEffect(() => {
    if (!visivel) return;
    let vivo = true;
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const contar = (ms: number) => { relogio = setTimeout(() => recolher(false), ms); };
    void AccessibilityInfo.isScreenReaderEnabled()
      .then((leitor) => { if (vivo) contar(leitor ? 15_000 : 4_000); })
      .catch(() => { if (vivo) contar(4_000); });
    return () => { vivo = false; if (relogio) clearTimeout(relogio); };
  }, [visivel, session?.deviceId, mexido, recolher]);

  // Com o Now Playing aberto o banner ficaria por baixo do overlay.
  useSemSalto(!!session && !!aviso && !expanded);
  if (!session || !musica || !aviso || expanded) return null;

  const nome = deviceLabel(session);
  const { proxima, depois } = resumoDaFila(session);
  const segunda = [
    displayArtist(musica),
    proxima ? `Next: ${tituloDaFaixa(proxima)}${depois ? ` · ${depois} more` : ''}` : '',
  ].filter(Boolean).join(' · ');
  const nota = avisoDoComando || (!estaAcordado(session) ? `${nome} isn't taking commands right now.` : aTocarAqui ? 'Replaces what’s playing here' : '');
  // Por cima da linha da música: a de cá, ou a do outro aparelho (sem música aqui).
  const bottom = separadores + insets.bottom + 8 + MINI_PLAYER_HEIGHT + 10;
  const durationMs = (session.track.durationSeconds ?? 0) * 1000;
  const fraction = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;
  const capa = capaParaLista(musica.artworkUrl);

  return (
    <Animated.View onTouchStart={() => setMexido((n) => n + 1)}
      style={[styles.wrap, { bottom, borderColor: theme.soft, opacity: saida.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 0.25, 0] }),
      transform: [
        { translateX: saida.interpolate({ inputRange: [0, 1], outputRange: [0, comMusicaAqui ? 44 : 0] }) },
        { translateY: saida.interpolate({ inputRange: [0, 1], outputRange: [0, comMusicaAqui ? 34 : 56] }) },
        { scale: saida.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) },
      ] }]}>
      <View style={styles.cima}>
        {capa ? <Image source={{ uri: capa }} style={styles.capa} contentFit="cover" /> : <View style={styles.capa} />}
        <View style={styles.textos}>
          <View style={styles.olhoLinha}>
            <PontoAoVivo cor={theme.color} aTocar={session.isPlaying} />
            <Text numberOfLines={1} style={[styles.olho, { color: theme.color }]}>
              {session.isPlaying ? 'PLAYING' : 'PAUSED'} ON {nome.toUpperCase()}{durationMs > 0 ? ` · ${fmtRelogio(positionMs)}` : ''}
            </Text>
          </View>
          <Text numberOfLines={1} style={styles.titulo}>{tituloDaFaixa(musica)}</Text>
          <Text numberOfLines={1} style={styles.segunda}>{segunda}</Text>
        </View>
        <Pressable onPress={() => recolher(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss" style={styles.fechar}>
          <Ionicons name="close" size={20} color={colors.textTertiary} />
        </Pressable>
      </View>
      <View style={styles.baixo}>
        <ComandoRemoto sessao={session} comandar={comandar} aMandar={aMandar} />
        <View style={{ flex: 1 }} />
        {/* O texto do botão vem do TEMA, não é branco fixo: sobre o acento
            `steel` (#E9EAEE) o branco deixava o botão sem letras. */}
        <Pressable hitSlop={{ top: 3, bottom: 3, left: 4, right: 4 }} accessibilityRole="button" accessibilityLabel="Continue here"
          onPress={() => { hapticSelection(); void adopt(); }}
          style={({ pressed }) => [styles.cta, { backgroundColor: theme.color }, pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] }]}>
          <Ionicons name="play" size={15} color={theme.textColorOnGradient} />
          <Text style={[styles.ctaTexto, { color: theme.textColorOnGradient }]}>Continue here</Text>
        </Pressable>
      </View>
      {nota ? <Text numberOfLines={1} style={styles.nota}>{nota}</Text> : null}
      {/* Barra de progresso projetada — anda sozinha entre batimentos. */}
      <View style={styles.fio}><View style={[styles.fioCheio, { width: `${fraction * 100}%`, backgroundColor: theme.color }]} /></View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute', left: 10, right: 10, borderRadius: 18, borderCurve: 'continuous', overflow: 'hidden',
    backgroundColor: 'rgb(30, 30, 40)', borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.45, shadowRadius: 20, elevation: 8,
  },
  cima: { flexDirection: 'row', gap: 12, paddingTop: 12, paddingHorizontal: 12, paddingBottom: 8 },
  capa: { width: 56, height: 56, borderRadius: radii.md, borderCurve: 'continuous', backgroundColor: colors.surfaceHigh },
  textos: { flex: 1, minWidth: 0 },
  olhoLinha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  olho: { fontSize: 11, fontWeight: '600', letterSpacing: 0.5, flexShrink: 1 },
  titulo: { fontSize: 17, fontWeight: '600', color: colors.text, marginTop: 3 },
  segunda: { fontSize: 13, color: colors.textSecondary, marginTop: 1 },
  fechar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.05)' },
  baixo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 16, borderRadius: 19 },
  ctaTexto: { fontSize: 15, fontWeight: '600' },
  nota: { fontSize: 12, color: colors.textTertiary, paddingHorizontal: 12, paddingBottom: 10, marginTop: -4 },
  fio: { height: 3, backgroundColor: 'rgba(255,255,255,0.05)' },
  fioCheio: { height: 3 },
});
