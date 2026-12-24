import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { useCamadasDaFoto, type EditorDaFoto, type FotoNoTopo } from '../hooks/useFotoDoArtistaNaPagina';
import { fotoNoTamanho } from '../lib/catalogo';
import { imagemPequenaDoVideo, videoDaImagem } from '../lib/fotoDoArtista';
import { hapticSelection } from '../lib/haptics';
import { pedirFluidez } from '../state/fluidez';
import { colors, ESCALA_MAXIMA, radii, spacing } from '../theme';
import { BotaoDeSeda } from './Seda';
import { VidroAVista } from './vidroAVista';

/**
 * Escolher a foto de um artista na página dele, no iPhone (22/12, a A de
 * `docs/foto-do-artista-maquete.html`; no PC, `desktop/FotoDoArtista.web.tsx`). O topo
 * mostra logo como fica: um dedo arrasta, dois aproximam. O painel com as imagens sobe
 * por cima da lista, e do topo fica só o nome.
 */

const MOLA = Easing.bezier(0.22, 1, 0.36, 1);

/** Um valor de 0 a 1 que anda quando `ligado` muda. */
function useLigar(ligado: boolean, duracao = 320): Animated.Value {
  const v = useRef(new Animated.Value(ligado ? 1 : 0)).current;
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; if (!ligado) return; }
    pedirFluidez(duracao + 80);
    Animated.timing(v, { toValue: ligado ? 1 : 0, duration: duracao, easing: MOLA, useNativeDriver: true }).start();
  }, [ligado, duracao, v]);
  return v;
}

/** O que se apaga enquanto se escolhe a foto, sem sair do sítio. */
export function ApagaSe({ apagado, style, children, onLayout }: { apagado: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode; onLayout?: ViewProps['onLayout'] }) {
  const v = useLigar(apagado);
  return <Animated.View onLayout={onLayout} pointerEvents={apagado ? 'none' : 'box-none'} accessibilityElementsHidden={apagado}
    importantForAccessibility={apagado ? 'no-hide-descendants' : 'auto'}
    style={[style, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}><VidroAVista.Provider value={!apagado}>{children}</VidroAVista.Provider></Animated.View>;
}

/** O nome sobe com o painel, o que for preciso para não ficar debaixo dele, e volta a descer. */
export function SobeComOPainel({ quanto, children }: { quanto: number; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; if (!quanto) return; }
    pedirFluidez(500);
    Animated.timing(v, { toValue: -quanto, duration: 420, easing: MOLA, useNativeDriver: true }).start();
  }, [quanto, v]);
  return <Animated.View style={{ transform: [{ translateY: v }] }}>{children}</Animated.View>;
}

/**
 * As imagens do topo, umas por cima das outras: uma nova acende sobre a que lá está.
 * A foto pequena da grelha (já em cache) segura o lugar enquanto a grande chega, a
 * COBRIR como ela (26/10: o `placeholderContentFit` é 'scale-down' de origem, e os 250 px
 * ficavam um quadrado ao centro).
 */
export function ImagensDoTopo({ foto, aoMedir }: { foto: FotoNoTopo | null; aoMedir?: (url: string, w: number, h: number) => void }) {
  const { camadas, aApagar, chegou } = useCamadasDaFoto(foto);
  return <ApagaSe apagado={aApagar} style={StyleSheet.absoluteFill}>
    {camadas.map((c) => <Camada key={c.id} foto={c.foto} aoMedir={aoMedir} aoChegar={() => chegou(c.id)} />)}
  </ApagaSe>;
}

function Camada({ foto, aoMedir, aoChegar }: { foto: FotoNoTopo; aoMedir?: (url: string, w: number, h: number) => void; aoChegar: () => void }) {
  const [pequena, setPequena] = useState(false);
  const video = videoDaImagem(foto.url);
  const { e } = foto;
  const x = `${(e?.x ?? 0.5) * 100}%` as const, y = `${(e?.y ?? 0) * 100}%` as const;
  return <Image source={{ uri: pequena && video ? imagemPequenaDoVideo(video) : foto.url }}
    placeholder={{ uri: video ? imagemPequenaDoVideo(video) : fotoNoTamanho(foto.url, 250) }}
    contentFit="cover" placeholderContentFit="cover" contentPosition={e ? { left: x, top: y } : 'top'}
    style={[StyleSheet.absoluteFill, e && e.z > 1 ? { transform: [{ scale: e.z }], transformOrigin: [x, y, 0] } : null]}
    onLoad={(ev) => { aoMedir?.(foto.url, ev.source.width, ev.source.height); aoChegar(); }}
    onError={() => { if (video) setPequena(true); }}
    transition={{ duration: 450, effect: 'cross-dissolve', timing: 'ease-in-out' }} />;
}

/** O botão da foto, à direita e por cima do nome: "Add photo", ou só a câmara para trocar. */
export function BotaoDaFoto({ temFoto, aEditar, fundo, aoAbrir }: { temFoto: boolean; aEditar: boolean; fundo: number; aoAbrir: () => void }) {
  return <ApagaSe apagado={aEditar || !fundo} style={[estilos.botao, { bottom: fundo + 10 }]}>
    <BotaoDeSeda icone="camera-outline" rotulo={temFoto ? undefined : 'Add photo'} label={temFoto ? 'Change photo' : 'Add photo'} altura={40}
      onPress={() => { hapticSelection(); aoAbrir(); }} />
  </ApagaSe>;
}

/**
 * O painel com as imagens. Fica montado enquanto a página o puder abrir, por baixo do
 * ecrã: sobe e desce sem se montar a meio. `acima`: o espaço do mini leitor e dos separadores.
 */
export function PainelDaFoto({ editor, sugestoes, original, acima, aoMedirTopo }: {
  editor: EditorDaFoto; sugestoes: readonly string[]; original: string | null; acima: number;
  /** Onde o painel começa a escurecer: o nome do artista fica acima disto. */
  aoMedirTopo: (y: number) => void;
}) {
  const v = useLigar(editor.aEditar, 420);
  return <Animated.View onLayout={(e) => aoMedirTopo(e.nativeEvent.layout.y)} pointerEvents={editor.aEditar ? 'box-none' : 'none'} accessibilityElementsHidden={!editor.aEditar}
    importantForAccessibility={editor.aEditar ? 'auto' : 'no-hide-descendants'}
    style={[estilos.painel, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] }]}>
    <LinearGradient pointerEvents="none" colors={['rgba(6,6,8,0)', 'rgba(6,6,8,0.94)', '#060608']} locations={[0, 0.24, 0.5]} style={StyleSheet.absoluteFill} />
    <View style={{ paddingTop: 72, paddingBottom: acima }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={estilos.titulo}>Photo</Text>
      <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={estilos.legenda}>Pick one, then drag to move it</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.imagens}>
        {original ? <Miniatura uri={original} rotulo="Original photo" escolhida={editor.comOriginal} aoEscolher={editor.escolherOriginal} /> : null}
        {editor.fotoDaConta ? <Miniatura uri={editor.fotoDaConta} rotulo="Your photo" escolhida aoEscolher={() => {}} /> : null}
        {sugestoes.map((id, i) => <Miniatura key={id} uri={imagemPequenaDoVideo(id)} rotulo={`Photo ${i + 1}`} escolhida={editor.escolhido === id} aoEscolher={() => editor.escolher(id)} />)}
        <Pressable accessibilityRole="button" accessibilityLabel="Your photos" onPress={() => { hapticSelection(); void editor.escolherDoAparelho(); }}
          style={({ pressed }) => [estilos.miniatura, estilos.tuas, editor.comFotoNova && estilos.escolhida, pressed && { opacity: 0.7 }]}>
          <Ionicons name="images-outline" size={22} color={colors.text} />
          <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.tuasTexto}>Your photos</Text>
        </Pressable>
      </ScrollView>
      <View style={estilos.botoes}>
        <BotaoDeSeda rotulo="Cancel" onPress={editor.cancelar} desligado={editor.aGuardar} style={estilos.metade} />
        <BotaoDeSeda rotulo="Done" onPress={() => { hapticSelection(); void editor.guardar(); }} tipo="primeira" ocupado={editor.aGuardar} desligado={!editor.podeGuardar} style={estilos.metade} />
      </View>
    </View>
  </Animated.View>;
}

function Miniatura({ uri, rotulo, escolhida, aoEscolher }: { uri: string; rotulo: string; escolhida: boolean; aoEscolher: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={{ selected: escolhida }}
    onPress={() => { hapticSelection(); aoEscolher(); }} style={({ pressed }) => [estilos.miniatura, escolhida && estilos.escolhida, pressed && { opacity: 0.7 }]}>
    <Image source={{ uri }} contentFit="cover" style={estilos.imagem} />
  </Pressable>;
}

const estilos = StyleSheet.create({
  botao: { position: 'absolute', right: spacing.xl },
  painel: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  titulo: { fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.4, color: colors.text, paddingHorizontal: spacing.xl },
  legenda: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, paddingHorizontal: spacing.xl, marginTop: 2 },
  imagens: { paddingHorizontal: spacing.xl, paddingVertical: 14, gap: 10 },
  // A moldura existe sempre, transparente: ao escolher acende sem empurrar nada.
  miniatura: { width: 132, height: 76, borderRadius: radii.md, borderCurve: 'continuous', borderWidth: 2, borderColor: 'transparent', padding: 2 },
  imagem: { flex: 1, borderRadius: 8, backgroundColor: colors.surface },
  escolhida: { borderColor: colors.text },
  tuas: { alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.surface },
  tuasTexto: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.text },
  botoes: { flexDirection: 'row', gap: 10, paddingHorizontal: spacing.xl },
  metade: { flex: 1 },
});
