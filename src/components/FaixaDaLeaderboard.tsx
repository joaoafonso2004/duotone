import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from '@react-navigation/native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { leaderboardGuardada, lerDaLeaderboard } from '../api/leaderboard';
import { usePaletaDaCapa } from '../hooks/usePaletaDaCapa';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { decodeAvatar } from '../lib/avatarPrefs';
import { minutosPorExtenso, resumoDaLeaderboard, type Leaderboard } from '../lib/leaderboard';
import { useProfileMedia } from '../lib/profileMedia';
import type { PaletaDaSala } from '../lib/salaDoPalco';
import { coresDoPerfil, TECIDO_NEUTRO } from '../lib/seda';
import { useAuth } from '../state/auth';
import { pedirFluidez } from '../state/fluidez';
import { colors, ESCALA_MAXIMA, radii } from '../theme';
import { FriendAvatar } from './FriendAvatar';
import { useSemSalto } from './Revelar';
import { CorteDeSeda, TecidoDeSeda, useToqueDaSeda } from './Seda';
import { Toque } from './Toque';

/** A leaderboard em faixas de seda (25/12, a B de `docs/leaderboard-maquete.html`). Só no iPhone. */
const ALTURA = 72;
const CARA = 52;
/** De onde a seda parte ao encher: o número e a cara. */
const PARTIDA = 0.26;

const daHex = (h: string) => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) });

/** As cores de uma fotografia de perfil. Um emoji dá as do gradiente dele; sem nada, o cinzento. */
export function useSedaDaCara(foto: string | null): PaletaDaSala | null {
  const doStorage = !!foto?.startsWith('storage:');
  const link = useProfileMedia(doStorage ? foto : null);
  const avatar = decodeAvatar(doStorage ? link : foto, null);
  const lida = usePaletaDaCapa(avatar.kind === 'image' ? avatar.url : null);
  const a = avatar.kind === 'emoji' ? avatar.gradient[0] : null, b = avatar.kind === 'emoji' ? avatar.gradient[1] : null;
  return useMemo(() => {
    if (a && b) return coresDoPerfil([daHex(a), daHex(b), daHex(b)]);
    // O link de uma fotografia privada ainda não chegou: espera, para não acender duas vezes.
    if (doStorage && !link) return null;
    return lida && (lida === TECIDO_NEUTRO ? lida : coresDoPerfil(lida));
  }, [a, b, doStorage, link, lida]);
}

/**
 * Uma linha: o lugar, a cara, o nome e os minutos, em cima de seda que enche até `enche` (0 a 1).
 * Encher é uma janela que desliza com o tecido a deslizar ao contrário (o truque do fio do
 * Smart shuffle): só translações, no driver nativo, e nada a correr depois.
 */
export function FaixaDaLeaderboard({ lugar, nome, minutos, cara, paleta, enche, largura, ordem, minha = false, fim, label, onPress }: {
  lugar: number; nome: string; minutos: number;
  cara: React.ReactNode; paleta: PaletaDaSala | null;
  enche: number; largura: number; ordem: number; minha?: boolean;
  /** À direita: quem mais ouve o artista. */
  fim?: React.ReactNode;
  label: string; onPress: () => void;
}) {
  const reduzido = useReducedMotion();
  const toque = useToqueDaSeda();
  const v = useRef(new Animated.Value(PARTIDA)).current;
  useEffect(() => {
    if (!largura) return;
    if (reduzido) { v.setValue(enche); return; }
    const delay = Math.min(ordem, 8) * 60;
    pedirFluidez(delay + 1000);
    const a = Animated.timing(v, { toValue: enche, duration: 900, delay, easing: Easing.bezier(0.22, 0.8, 0.24, 1), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [enche, largura, ordem, reduzido, v]);
  const anda = (de: number) => ({ transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [de, 0] }) }] });
  return (
    <Toque escala={1} onPress={onPress} onPressIn={toque.onPressIn} onPressOut={toque.onPressOut} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[estilos.linha, toque.estilo]}>
        {largura ? (
          <Animated.View pointerEvents="none" style={[estilos.janela, anda(-largura)]}>
            <Animated.View style={[StyleSheet.absoluteFill, anda(largura)]}>
              <TecidoDeSeda nome={nome} altura={ALTURA} tipo="primeira" toque={toque} paleta={paleta} />
            </Animated.View>
          </Animated.View>
        ) : null}
        <Text maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.lugar}>{lugar}</Text>
        {cara}
        <View style={estilos.texto}>
          <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.nome}>{nome}</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.minutos}>{minutosPorExtenso(minutos)}</Text>
        </View>
        {fim}
        {minha ? <View pointerEvents="none" style={estilos.aro} /> : null}
      </Animated.View>
    </Toque>
  );
}

/** A linha de uma pessoa, com as cores da fotografia dela. */
export function FaixaDaPessoa({ foto, ...resto }: { foto: string | null } & Omit<React.ComponentProps<typeof FaixaDaLeaderboard>, 'cara' | 'paleta'>) {
  return <FaixaDaLeaderboard {...resto} paleta={useSedaDaCara(foto)} cara={<FriendAvatar avatarUrl={foto} name={resto.nome} size={CARA} />} />;
}

/**
 * A porta da leaderboard: uma faixa de seda no topo do Social, com o teu lugar da semana.
 * Só aparece com alguém com quem comparar, e nunca sem o SQL corrido. Uma leitura por
 * entrada no Social, e nenhuma com a última a ter menos de 10 minutos.
 */
export function LeaderboardNoSocial({ onPress }: { onPress: () => void }) {
  const eu = useAuth((s) => s.session?.user?.id);
  const aVista = useIsFocused();
  const [lista, setLista] = useState<Leaderboard | null>(null);
  useEffect(() => {
    if (!aVista || !eu) return;
    let vivo = true;
    void leaderboardGuardada('friends', 'week').then((l) => { if (vivo && l) setLista((atual) => atual ?? l); });
    // Sem rede fica a última; sem nenhuma, a faixa não aparece.
    void lerDaLeaderboard('friends', 'week').then((l) => { if (vivo) setLista(l); }).catch(() => {});
    return () => { vivo = false; };
  }, [aVista, eu]);
  const resumo = lista && resumoDaLeaderboard(lista.pessoas, eu);
  const minha = lista?.pessoas.find((p) => p.id === eu)?.foto ?? resumo?.caras[0]?.foto ?? null;
  const paleta = useSedaDaCara(minha);
  useSemSalto(!!resumo);
  if (!resumo) return null;
  return (
    <CorteDeSeda nome="Leaderboard" altura={ALTURA} paleta={paleta} onPress={onPress} label={`${resumo.titulo}. ${resumo.frase}`} dica="Opens the leaderboard" style={estilos.porta}>
      <View style={estilos.caras}>
        {resumo.caras.map((p, i) => <View key={p.id} style={[estilos.cara, i > 0 && { marginLeft: -12 }]}><FriendAvatar avatarUrl={p.foto} name={p.nome} size={36} /></View>)}
      </View>
      <View style={estilos.texto}>
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.nome}>{resumo.titulo}</Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.minutos}>{resumo.frase}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.text} />
    </CorteDeSeda>
  );
}

const sombra = { textShadowColor: 'rgba(0,0,0,0.65)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 } as const;
const estilos = StyleSheet.create({
  linha: {
    height: ALTURA, borderRadius: radii.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: '#101016',
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 8, paddingRight: 14,
  },
  // O canto direito da seda também é redondo: a janela leva o mesmo raio.
  janela: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden', borderRadius: radii.lg, borderCurve: 'continuous', backgroundColor: '#1b1c21' },
  lugar: { width: 32, textAlign: 'center', fontSize: 22, lineHeight: 28, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'], ...sombra },
  texto: { flex: 1, minWidth: 0 },
  nome: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text, ...sombra },
  minutos: { fontSize: 15, lineHeight: 20, color: 'rgba(255,255,255,0.84)', fontVariant: ['tabular-nums'], ...sombra },
  // Qual é a tua: um aro fino à volta da linha toda, e não só do que a seda enche.
  aro: { ...StyleSheet.absoluteFill, borderRadius: radii.lg, borderCurve: 'continuous', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)' },
  porta: { borderRadius: radii.lg, borderCurve: 'continuous', paddingLeft: 12, paddingRight: 16 },
  caras: { flexDirection: 'row' },
  cara: { borderRadius: radii.pill, borderWidth: 2, borderColor: 'rgba(10,10,14,0.8)' },
});
