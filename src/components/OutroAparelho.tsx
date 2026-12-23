import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { useComandarOutro } from '../lib/comandarOutro';
import { estaAcordado, type TipoDePedido } from '../lib/duotoneConnect';
import { deviceLabel, marcaDoAparelho, type RemoteSession } from '../lib/handoff';
import { detente, hapticSelection } from '../lib/haptics';
import { DiscoDePlay } from './PlayDeMetal';
import { continuarAqui, usePosicaoDoOutro } from '../lib/sessionSync';
import { desvioDaMusica, desvioDoVidro, useAlturaDosSeparadores } from '../state/doca';
import { abrirLeitorDoOutroAparelho, fecharOutroAparelho, reverOAviso, useMusicaDoOutroAparelho, useOutroAparelho } from '../state/outroAparelho';
import { useTheme } from '../state/theme';
import { colors, MINI_PLAYER_HEIGHT, radii } from '../theme';
import { pedirFluidez } from '../state/fluidez';
import { BottomSheet } from './BottomSheet';
import { useVidro } from './Vidro';
import { MUSICA_NO_VIDRO } from '../lib/vidroDaBase';

/**
 * O outro aparelho a tocar, no iPhone (1/11, `docs/continuar-aqui-maquete.html`).
 *
 * O aviso (`HandoffBanner.tsx`) é só a chegada. O que fica:
 *  - com música aqui, uma LINGUETA presa ao canto do vidro da base ("● PC ·
 *    Beverly Hills…"), enquanto o outro tocar;
 *  - sem música aqui, o MINI do outro aparelho, na linha da música da base,
 *    com o ⏯ e o ⏭ a comandá-lo. Desde 20/12 (`docs/leitor-no-pc-maquete.html`)
 *    a capa é um disco com o anel do progresso e a marca do aparelho ("PC"), e
 *    a segunda linha é o artista, como no mini de cá: o disco já diz onde toca.
 * A lingueta volta a abrir o aviso (20/12: ele recolhe-se sozinho ao fim de 4 s);
 * o mini abre o leitor do outro aparelho (`LeitorDoOutroAparelho`).
 * A folha (`FolhaDoOutroAparelho`) ficou sem porta no iPhone desde então. Tudo lê a mesma sessão
 * (`state/outroAparelho.ts`): nenhum pedido novo. O leitor do iPhone (Now
 * Playing e o mini de cá) não muda.
 */

export function fmtRelogio(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** O ponto "ao vivo": respira com o outro a tocar, parado em pausa. */
export function PontoAoVivo({ cor, aTocar }: { cor: string; aTocar: boolean }) {
  const reduzido = useReducedMotion();
  const brilho = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduzido || !aTocar) { brilho.setValue(aTocar ? 1 : 0.5); return; }
    const ciclo = Animated.loop(Animated.sequence([
      Animated.timing(brilho, { toValue: 0.35, duration: 800, useNativeDriver: true }),
      Animated.timing(brilho, { toValue: 1, duration: 800, useNativeDriver: true }),
    ]));
    ciclo.start();
    return () => ciclo.stop();
  }, [reduzido, aTocar, brilho]);
  return <Animated.View style={[estilos.ponto, { backgroundColor: cor, opacity: brilho }]} />;
}

/**
 * O ⏯ do outro aparelho muda no toque (a regra de 8/12), e a verdade chega
 * depois, pelo Realtime. Volta ao que a sessão diz quando ela confirma, quando
 * o pedido corre mal (há `aviso`) ou ao fim de 4 s sem resposta.
 */
export function useTocarPausaNoOutro(sessao: RemoteSession | null, comandar: (tipo: TipoDePedido) => void, aviso: string) {
  const [pedido, setPedido] = useState<boolean | null>(null);
  const real = !!sessao?.isPlaying;
  useEffect(() => { if (pedido !== null && real === pedido) setPedido(null); }, [real, pedido]);
  useEffect(() => { if (aviso) setPedido(null); }, [aviso]);
  useEffect(() => {
    if (pedido === null) return;
    const t = setTimeout(() => setPedido(null), 4000);
    return () => clearTimeout(t);
  }, [pedido]);
  const aTocar = pedido ?? real;
  return { aTocar, alternar: () => { setPedido(!aTocar); comandar('tocar-pausa'); } };
}

/**
 * O disco do outro aparelho (20/12): a capa redonda, o anel do progresso à
 * volta e a marca do aparelho no canto. Sem SVG no binário, o anel são duas
 * metades: cada uma mostra um meio-disco da cor que roda por trás de uma
 * janela com metade da largura (a da direita até meio, a da esquerda depois).
 */
export function DiscoDoOutroAparelho({ capa, fracao, cor, corDaMarca, marca, lado }: {
  capa: string | null; fracao: number; cor: string; corDaMarca: string; marca: string; lado: number;
}) {
  const f = Math.max(0, Math.min(1, fracao));
  const meio = lado / 2;
  const metade = (onde: 'direita' | 'esquerda', graus: number) => (
    <View style={[estilos.janelaDoAnel, { width: meio, height: lado }, onde === 'direita' ? { right: 0 } : { left: 0 }]}>
      <View style={{ position: 'absolute', top: 0, left: onde === 'direita' ? -meio : 0, width: lado, height: lado, transform: [{ rotate: `${graus}deg` }] }}>
        <View style={[
          { position: 'absolute', top: 0, width: meio, height: lado, backgroundColor: cor },
          onde === 'direita'
            ? { left: 0, borderTopLeftRadius: meio, borderBottomLeftRadius: meio }
            : { right: 0, borderTopRightRadius: meio, borderBottomRightRadius: meio },
        ]} />
      </View>
    </View>
  );
  // Um anel de 3 pt: a capa fica com o lado menos 6.
  return (
    <View style={{ width: lado, height: lado }}>
      <View style={[estilos.fundoDoAnel, { width: lado, height: lado, borderRadius: meio }]} />
      {metade('direita', Math.min(f, 0.5) * 360)}
      {metade('esquerda', Math.max(0, f - 0.5) * 360)}
      <View style={[estilos.dentroDoAnel, { top: 3, left: 3, width: lado - 6, height: lado - 6, borderRadius: (lado - 6) / 2 }]}>
        {capa ? <Image source={{ uri: capa }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </View>
      <View style={[estilos.marca, { backgroundColor: cor }]}>
        <Text numberOfLines={1} style={[estilos.marcaTexto, { color: corDaMarca }]}>{marca}</Text>
      </View>
    </View>
  );
}

/** ⏮ ⏯ ⏭ numa pílula: comandam o outro aparelho. Apagados se ele não ouve ordens. */
export function ComandoRemoto({ sessao, comandar, aMandar }: {
  sessao: RemoteSession; comandar: (tipo: TipoDePedido) => void; aMandar: boolean;
}) {
  const nome = deviceLabel(sessao);
  const ouve = estaAcordado(sessao);
  const botao = (rotulo: string, icone: React.ComponentProps<typeof Ionicons>['name'], tipo: TipoDePedido, principal = false) => (
    <Pressable hitSlop={4} accessibilityRole="button" accessibilityLabel={`${rotulo} on ${nome}`} disabled={aMandar || !ouve}
      onPress={() => { hapticSelection(); comandar(tipo); }} style={estilos.botaoRemoto}>
      <Ionicons name={icone} size={principal ? 18 : 16} color={principal ? colors.text : colors.textSecondary} />
    </Pressable>
  );
  return (
    <View style={[estilos.remoto, !ouve && { opacity: 0.4 }]}>
      {botao('Previous', 'play-skip-back', 'anterior')}
      {botao(sessao.isPlaying ? 'Pause' : 'Play', sessao.isPlaying ? 'pause' : 'play', 'tocar-pausa', true)}
      {botao('Next', 'play-skip-forward', 'seguinte')}
    </View>
  );
}

/** A lingueta no canto do vidro da base: com música aqui e o outro a tocar, depois do X. */
export function LinguetaDoOutroAparelho({ alturaDoVidro }: { alturaDoVidro: number }) {
  const oferta = useOutroAparelho((s) => s.oferta);
  const aviso = useOutroAparelho((s) => s.aviso);
  const cor = useTheme((s) => s.theme.color);
  const entrada = useRef(new Animated.Value(0)).current;
  const visivel = !!oferta && !aviso;
  const musica = useMusicaDoOutroAparelho(oferta);
  useEffect(() => {
    if (!visivel) { entrada.setValue(0); return; }
    pedirFluidez(600); // 28/11, A3 da análise do iPhone
    // Nasce do canto quando o aviso acaba de descer (20/12): sobe pouco, cresce e acende.
    Animated.spring(entrada, { toValue: 1, damping: 16, stiffness: 260, mass: 0.9, useNativeDriver: true }).start();
  }, [visivel, entrada]);
  if (!oferta || !musica || aviso) return null;
  const nome = deviceLabel(oferta);
  return (
    <Animated.View style={[estilos.lingueta, { bottom: alturaDoVidro,
      opacity: entrada.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [{ translateY: desvioDoVidro },
        { translateY: entrada.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
        { scale: entrada.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Playing on ${nome}: ${tituloDaFaixa(musica)}`}
        onPress={() => { hapticSelection(); reverOAviso(oferta.deviceId); }} style={estilos.linguetaToque}>
        <PontoAoVivo cor={cor} aTocar={oferta.isPlaying} />
        <Text style={[estilos.linguetaNome, { color: cor }]}>{nome}</Text>
        <Text numberOfLines={1} style={estilos.linguetaFaixa}>{tituloDaFaixa(musica)}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** O mini do outro aparelho, na linha da música da base, quando aqui não toca nada. */
export function MiniDoOutroAparelho() {
  const oferta = useOutroAparelho((s) => s.oferta);
  const tema = useTheme((s) => s.theme);
  const cor = tema.color;
  const insets = useSafeAreaInsets();
  const separadores = useAlturaDosSeparadores();
  const posicao = usePosicaoDoOutro(oferta);
  const { comandar, aMandar, aviso } = useComandarOutro(oferta);
  const { aTocar, alternar } = useTocarPausaNoOutro(oferta, comandar, aviso);
  const vidro = useVidro();
  const musica = useMusicaDoOutroAparelho(oferta);
  if (!oferta || !musica) return null;
  const nome = deviceLabel(oferta);
  const ouve = estaAcordado(oferta);
  const duracao = (oferta.track.durationSeconds ?? 0) * 1000;
  const fracao = duracao > 0 ? Math.min(1, posicao / duracao) : 0;
  const capa = capaParaLista(musica.artworkUrl);
  return (
    <Animated.View style={[estilos.mini, vidro && estilos.miniNoVidro, { bottom: separadores + insets.bottom + 4, transform: [{ translateY: desvioDaMusica }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Playing on ${nome}: ${tituloDaFaixa(musica)}`}
        accessibilityActions={ouve ? [{ name: 'tocar', label: aTocar ? 'Pause' : 'Play' }, { name: 'seguinte', label: 'Next song' }] : undefined}
        onAccessibilityAction={(e) => { if (aMandar) return; if (e.nativeEvent.actionName === 'tocar') alternar(); else comandar('seguinte'); }}
        onPress={() => { hapticSelection(); abrirLeitorDoOutroAparelho(); }} style={[estilos.miniDentro, vidro && estilos.miniDentroNoVidro]}>
        <DiscoDoOutroAparelho capa={capa} fracao={fracao} cor={cor} corDaMarca={tema.textColorOnGradient} marca={marcaDoAparelho(oferta)}
          lado={(vidro ? MUSICA_NO_VIDRO.capa : 48) + 4} />
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <Text numberOfLines={1} style={estilos.miniTitulo}>{tituloDaFaixa(musica)}</Text>
          <Text numberOfLines={1} style={estilos.miniArtista}>{displayArtist(musica)}</Text>
        </View>
        <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={`${aTocar ? 'Pause' : 'Play'} on ${nome}`}
          disabled={aMandar || !ouve} onPress={() => { hapticSelection(); alternar(); }} style={[estilos.miniBotao, !ouve && { opacity: 0.4 }]}>
          <Ionicons name={aTocar ? 'pause' : 'play'} size={22} color={colors.text} />
        </Pressable>
        <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={`Next on ${nome}`}
          disabled={aMandar || !ouve} onPress={() => { hapticSelection(); comandar('seguinte'); }} style={[estilos.miniBotao, !ouve && { opacity: 0.4 }]}>
          <Ionicons name="play-skip-forward" size={20} color={colors.text} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

/** A folha do outro aparelho: o cartão com a barra, os comandos grandes e o "Continue here". */
export function FolhaDoOutroAparelho() {
  const oferta = useOutroAparelho((s) => s.oferta);
  const aberto = useOutroAparelho((s) => s.aberto);
  const tema = useTheme((s) => s.theme);
  const posicao = usePosicaoDoOutro(aberto ? oferta : null);
  const { comandar, aMandar, aviso } = useComandarOutro(oferta);
  const musica = useMusicaDoOutroAparelho(oferta);
  const nome = oferta ? deviceLabel(oferta) : '';
  return (
    <BottomSheet visible={aberto && !!oferta} onClose={fecharOutroAparelho} titulo={oferta ? `Playing on ${nome}` : undefined}>
      {oferta && musica ? (() => {
        const ouve = estaAcordado(oferta);
        const duracao = (oferta.track.durationSeconds ?? 0) * 1000;
        const fracao = duracao > 0 ? Math.min(1, posicao / duracao) : 0;
        const capa = capaParaLista(musica.artworkUrl);
        const grande = (rotulo: string, icone: React.ComponentProps<typeof Ionicons>['name'], tipo: TipoDePedido, principal = false) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`${rotulo} on ${nome}`} disabled={aMandar || !ouve}
            onPress={() => { if (!principal) hapticSelection(); comandar(tipo); }} {...(principal ? detente : {})}
            style={[principal ? estilos.grandePrincipal : estilos.grande, !ouve && { opacity: 0.35 }]}>
            {/* O play/pausa faz som: o disco de metal, com o detente (fase 7, 20/12). */}
            {principal ? <DiscoDePlay lado={58} icone={icone} /> : <Ionicons name={icone} size={26} color={colors.text} />}
          </Pressable>
        );
        return (
          <View style={[estilos.cartao, { borderColor: tema.soft }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              {capa ? <Image source={{ uri: capa }} style={estilos.cartaoCapa} contentFit="cover" /> : <View style={estilos.cartaoCapa} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <PontoAoVivo cor={tema.color} aTocar={oferta.isPlaying} />
                  <Text style={[estilos.olho, { color: tema.color }]}>{oferta.isPlaying ? 'PLAYING' : 'PAUSED'} ON {nome.toUpperCase()}</Text>
                </View>
                <Text numberOfLines={1} style={estilos.cartaoTitulo}>{tituloDaFaixa(musica)}</Text>
                <Text numberOfLines={1} style={estilos.cartaoArtista}>{displayArtist(musica)}</Text>
              </View>
            </View>
            <View style={estilos.barra}><View style={{ height: 4, borderRadius: 2, width: `${fracao * 100}%`, backgroundColor: tema.color }} /></View>
            <View style={estilos.tempos}>
              <Text style={estilos.tempo}>{fmtRelogio(posicao)}</Text>
              <Text style={estilos.tempo}>{duracao > 0 ? fmtRelogio(duracao) : '--:--'}</Text>
            </View>
            <View style={estilos.grandes}>
              {grande('Previous', 'play-skip-back', 'anterior')}
              {grande(oferta.isPlaying ? 'Pause' : 'Play', oferta.isPlaying ? 'pause' : 'play', 'tocar-pausa', true)}
              {grande('Next', 'play-skip-forward', 'seguinte')}
            </View>
            {!ouve || aviso ? <Text style={estilos.nota}>{aviso || `${nome} isn't taking commands right now. Open Duotone there.`}</Text> : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Continue here"
              onPress={() => { hapticSelection(); void continuarAqui(); }}
              style={({ pressed }) => [estilos.continuar, { backgroundColor: tema.color }, pressed && { opacity: 0.85 }]}>
              <Ionicons name="play" size={17} color={tema.textColorOnGradient} />
              <Text style={[estilos.continuarTexto, { color: tema.textColorOnGradient }]}>Continue here</Text>
            </Pressable>
          </View>
        );
      })() : null}
    </BottomSheet>
  );
}

const estilos = StyleSheet.create({
  ponto: { width: 6, height: 6, borderRadius: 3 },
  remoto: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 2, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.07)' },
  botaoRemoto: { width: 38, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  lingueta: {
    position: 'absolute', right: 22, height: 30, maxWidth: 240, borderTopLeftRadius: 15, borderTopRightRadius: 15, borderCurve: 'continuous',
    backgroundColor: 'rgba(24,24,32,0.96)', borderWidth: StyleSheet.hairlineWidth, borderBottomWidth: 0, borderColor: 'rgba(255,255,255,0.14)',
  },
  linguetaToque: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, paddingLeft: 10, paddingRight: 12, minHeight: 30 },
  linguetaNome: { fontSize: 12, fontWeight: '600' },
  linguetaFaixa: { fontSize: 12, fontWeight: '500', color: colors.textSecondary, flexShrink: 1 },
  mini: { position: 'absolute', left: 0, right: 0, height: MINI_PLAYER_HEIGHT, overflow: 'hidden' },
  // Na cápsula de vidro da música (o Liquid Glass, `lib/vidroDaBase.ts`), como a do PlayerRoot.
  miniNoVidro: { left: MUSICA_NO_VIDRO.margem, right: MUSICA_NO_VIDRO.margem, height: MUSICA_NO_VIDRO.altura, borderRadius: MUSICA_NO_VIDRO.altura / 2, borderCurve: 'continuous' },
  miniDentroNoVidro: { paddingLeft: MUSICA_NO_VIDRO.dentro, paddingRight: 8 },
  miniDentro: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 10 },
  miniTitulo: { fontSize: 13, fontWeight: '600', color: colors.text },
  miniArtista: { fontSize: 12, fontWeight: '500', color: colors.textSecondary },
  miniBotao: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  // O disco do outro aparelho (20/12): o anel por trás da capa redonda.
  fundoDoAnel: { position: 'absolute', top: 0, left: 0, backgroundColor: 'rgba(255,255,255,0.16)' },
  janelaDoAnel: { position: 'absolute', top: 0, overflow: 'hidden' },
  dentroDoAnel: { position: 'absolute', overflow: 'hidden', backgroundColor: colors.surface },
  marca: { position: 'absolute', right: -5, bottom: -3, paddingHorizontal: 4, borderRadius: radii.sm, borderCurve: 'continuous', borderWidth: 1.5, borderColor: colors.bg },
  marcaTexto: { fontSize: 11, lineHeight: 14, fontWeight: '800' },
  cartao: { borderRadius: 18, borderCurve: 'continuous', padding: 14, borderWidth: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.04)', marginBottom: 8 },
  cartaoCapa: { width: 72, height: 72, borderRadius: 12, borderCurve: 'continuous', backgroundColor: colors.surface },
  olho: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
  cartaoTitulo: { fontSize: 17, fontWeight: '600', color: colors.text, marginTop: 4 },
  cartaoArtista: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  barra: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden', marginTop: 16, marginBottom: 4 },
  tempos: { flexDirection: 'row', justifyContent: 'space-between' },
  tempo: { fontSize: 12, color: colors.textTertiary, fontVariant: ['tabular-nums'] },
  grandes: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 34, marginTop: 10, marginBottom: 14 },
  grande: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  grandePrincipal: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  nota: { fontSize: 13, color: colors.textTertiary, textAlign: 'center', marginTop: -4, marginBottom: 12 },
  continuar: { height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  continuarTexto: { fontSize: 17, fontWeight: '600' },
});
