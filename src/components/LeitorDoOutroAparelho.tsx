import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Modal, PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { useComandarOutro } from '../lib/comandarOutro';
import { estaAcordado, type TipoDePedido } from '../lib/duotoneConnect';
import { deviceLabel, marcaDoAparelho, resumoDaFila, type RemoteSession } from '../lib/handoff';
import { hapticSelection } from '../lib/haptics';
import { LADO_DO_PLAY, MARGEM_DA_CAPA, TETO_DA_CAPA } from '../lib/medidasDoLeitor';
import { ESCALA } from '../lib/movimento';
import { continuarAqui, usePosicaoDoOutro } from '../lib/sessionSync';
import { useAparencia } from '../state/aparencia';
import { pedirFluidez } from '../state/fluidez';
import { fecharLeitorDoOutroAparelho, useOutroAparelho } from '../state/outroAparelho';
import { useTheme } from '../state/theme';
import { colors } from '../theme';
import { BotaoGuardar } from './BotaoGuardar';
import { COR_DO_ICONE_NO_METAL, NoMetal } from './DiscoDeMetal';
import { DentroDeUmModal } from './dentroDeUmModal';
import { fmtRelogio, PontoAoVivo, useTocarPausaNoOutro } from './OutroAparelho';
import { StateIcon } from './StateIcon';
import { Toque } from './Toque';

/**
 * O leitor do outro aparelho (iPhone, 20/12, `docs/leitor-no-pc-maquete.html`,
 * a V3 que o João escolheu).
 *
 * O mini do outro aparelho abria uma folha pequena. Agora abre um leitor com a
 * forma do de sempre (capa grande, título, barra, ⏮ ⏯ ⏭), mas que não se pode
 * confundir com ouvir no iPhone -- foi a condição do João ("não quero que esteja
 * a tocar no PC e eu abro o currently playing no iOS e aparece igual"):
 *  - no topo, em vez do "Playing from", uma pílula cheia "Playing on PC";
 *  - a capa (e o fundo) a dois tons, sem cor, com o selo "PC" no canto: a cor
 *    volta quando a música passa para aqui;
 *  - por baixo dos botões, "Controlling Duotone on PC" (ou que o PC não
 *    responde), e o "Play here".
 * Os botões comandam o outro aparelho (`useComandarOutro`); nada toca aqui sem o
 * "Play here". É um componente à parte e não um modo do `PlayerRoot`: o leitor
 * do iPhone fica como estava. Lê a mesma sessão que o mini: nenhum pedido novo.
 */
export function LeitorDoOutroAparelho() {
  const oferta = useOutroAparelho((s) => s.oferta);
  const aberto = useOutroAparelho((s) => s.leitor);
  const visivel = aberto && !!oferta;
  // A última sessão vista, para o leitor descer inteiro quando ela some.
  const ultima = useRef<RemoteSession | null>(oferta);
  if (oferta) ultima.current = oferta;
  const sessao = oferta ?? ultima.current;

  const arrasto = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (visivel) arrasto.setValue(0); }, [visivel, arrasto]);
  // Arrastar para baixo fecha, como o leitor de sempre. Só arrastos verticais:
  // os toques continuam a ser dos botões.
  const gesto = useMemo(() => {
    const voltar = () => {
      pedirFluidez(500);
      Animated.spring(arrasto, { toValue: 0, damping: 22, stiffness: 260, mass: 1, useNativeDriver: true }).start();
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
      onPanResponderMove: (_, g) => arrasto.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 140 || g.vy > 1.2) fecharLeitorDoOutroAparelho();
        else voltar();
      },
      onPanResponderTerminate: voltar,
    });
  }, [arrasto]);

  return (
    <Modal visible={visivel} animationType="slide" presentationStyle="fullScreen" onRequestClose={fecharLeitorDoOutroAparelho}>
      <DentroDeUmModal.Provider value>
        <Animated.View style={[estilos.ecra, { transform: [{ translateY: arrasto }] }]} {...gesto.panHandlers}>
          {sessao ? <Conteudo sessao={sessao} ligado={visivel} /> : null}
        </Animated.View>
      </DentroDeUmModal.Provider>
    </Modal>
  );
}

function Conteudo({ sessao, ligado }: { sessao: RemoteSession; ligado: boolean }) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const tema = useTheme((s) => s.theme);
  const metal = useAparencia((s) => s.play === 'metal');
  const posicao = usePosicaoDoOutro(ligado ? sessao : null);
  const { comandar, aMandar, aviso } = useComandarOutro(sessao);
  const { aTocar, alternar } = useTocarPausaNoOutro(sessao, comandar, aviso);

  const nome = deviceLabel(sessao);
  const ouve = estaAcordado(sessao);
  const noComputador = sessao.deviceKind === 'desktop';
  const iconeDoAparelho = noComputador ? 'desktop-outline' : 'phone-portrait-outline';
  const duracao = (sessao.track.durationSeconds ?? 0) * 1000;
  const fracao = duracao > 0 ? Math.min(1, posicao / duracao) : 0;
  const capa = capaParaLista(sessao.track.artworkUrl);
  const lado = Math.round(Math.min(W - MARGEM_DA_CAPA, H * TETO_DA_CAPA));
  const { proxima } = resumoDaFila(sessao);
  const desligados = aMandar || !ouve;

  const botao = (rotulo: string, icone: 'play-skip-back' | 'play-skip-forward', tipo: TipoDePedido) => (
    <Toque escala={ESCALA.icone} accessibilityRole="button" accessibilityLabel={`${rotulo} on ${nome}`} disabled={desligados}
      onPress={() => { hapticSelection(); comandar(tipo); }} style={[estilos.botao, !ouve && estilos.apagado]}>
      <Ionicons name={icone} size={32} color={colors.text} />
    </Toque>
  );

  return (
    <>
      {/* O fundo: a capa desfocada, sem cor, e o véu do leitor de sempre. */}
      {capa ? <Image source={{ uri: capa }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} /> : null}
      {capa ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.semCor]} /> : null}
      <LinearGradient colors={['rgba(6,6,8,0.45)', 'rgba(6,6,8,0.80)', colors.bg]} locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill} pointerEvents="none" />

      <View style={[estilos.cabecalho, { marginTop: insets.top + 6 }]}>
        <Toque escala={ESCALA.icone} accessibilityRole="button" accessibilityLabel="Minimize player"
          onPress={fecharLeitorDoOutroAparelho} style={estilos.botaoDoTopo}>
          <Ionicons name="chevron-down" size={24} color={colors.text} />
        </Toque>
        {/* A pílula cheia: o sinal que não deixa confundir com ouvir aqui. */}
        <View style={[estilos.pilula, { backgroundColor: tema.color }]} accessibilityRole="text">
          <PontoAoVivo cor={tema.textColorOnGradient} aTocar={aTocar} />
          <Ionicons name={iconeDoAparelho} size={15} color={tema.textColorOnGradient} />
          <Text numberOfLines={1} style={[estilos.pilulaTexto, { color: tema.textColorOnGradient }]}>
            {aTocar ? `Playing on ${nome}` : `Paused on ${nome}`}
          </Text>
        </View>
        <View style={estilos.botaoDoTopo} />
      </View>

      {/* A capa a dois tons: a cor fica para quando a música passar para aqui. */}
      <View style={[estilos.capa, { width: lado, height: lado }]}>
        {capa ? <Image source={{ uri: capa }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} /> : null}
        {capa ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.semCor]} /> : null}
        <View style={[estilos.selo, { borderColor: tema.color }]}>
          <Ionicons name={iconeDoAparelho} size={14} color={tema.color} />
          <Text numberOfLines={1} style={[estilos.seloTexto, { color: tema.color }]}>{marcaDoAparelho(sessao)}</Text>
        </View>
      </View>

      <View style={estilos.linhaDoTitulo}>
        <View style={estilos.ladoDoTitulo} />
        <View style={estilos.textos}>
          <Text numberOfLines={1} style={estilos.titulo}>{tituloDaFaixa(sessao.track)}</Text>
          <Text numberOfLines={1} style={estilos.artista}>{displayArtist(sessao.track)}</Text>
        </View>
        <View style={estilos.ladoDoTitulo}><BotaoGuardar track={sessao.track} tamanho={24} /></View>
      </View>

      <View style={estilos.barra}>
        <View style={{ height: 4, borderRadius: 2, width: `${fracao * 100}%`, backgroundColor: tema.color }} />
      </View>
      <View style={estilos.tempos}>
        <Text style={estilos.tempo}>{fmtRelogio(posicao)}</Text>
        <Text style={estilos.tempo}>{duracao > 0 ? fmtRelogio(duracao) : '--:--'}</Text>
      </View>

      <View style={estilos.controlos}>
        {botao('Previous', 'play-skip-back', 'anterior')}
        <Toque escala={ESCALA.botao} accessibilityRole="button" accessibilityLabel={`${aTocar ? 'Pause' : 'Play'} on ${nome}`}
          disabled={desligados} onPress={() => { hapticSelection(); alternar(); }}
          style={[estilos.play, metal && estilos.playMetal, !ouve && estilos.apagado]}>
          <NoMetal ligado={metal} lado={LADO_DO_PLAY} aTocar={aTocar}>
            <StateIcon trocar name={aTocar ? 'pause' : 'play'} size={27} color={metal ? COR_DO_ICONE_NO_METAL : colors.bg}
              style={!aTocar ? { transform: [{ translateX: 27 * 0.104 }] } : undefined} />
          </NoMetal>
        </Toque>
        {botao('Next', 'play-skip-forward', 'seguinte')}
      </View>

      <View style={{ flex: 1 }} />

      <View style={[estilos.base, { paddingBottom: insets.bottom + 18 }]}>
        {proxima ? (
          <Text numberOfLines={1} style={estilos.seguinte}>{`Up next · ${tituloDaFaixa(proxima)}`}</Text>
        ) : null}
        <View style={estilos.comando}>
          <Ionicons name={ouve && !aviso ? iconeDoAparelho : 'warning-outline'} size={18} color={ouve && !aviso ? colors.textSecondary : colors.text} />
          <Text numberOfLines={2} style={estilos.comandoTexto}>
            {aviso || (ouve ? `Controlling Duotone on ${nome}` : `${nome} isn't taking commands right now. Open Duotone there.`)}
          </Text>
          <Toque escala={ESCALA.botao} accessibilityRole="button" accessibilityLabel="Play here"
            onPress={() => { hapticSelection(); void continuarAqui(); }} style={estilos.aqui}>
            <Ionicons name="phone-portrait-outline" size={15} color={colors.bg} />
            <Text style={estilos.aquiTexto}>Play here</Text>
          </Toque>
        </View>
      </View>
    </>
  );
}

const estilos = StyleSheet.create({
  ecra: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  // A mesma mistura do fundo a preto e branco do Poster (`FundoDoPoster`).
  semCor: { backgroundColor: '#808080', mixBlendMode: 'saturation' },
  cabecalho: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  botaoDoTopo: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pilula: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingLeft: 11, paddingRight: 14, borderRadius: 17, borderCurve: 'continuous' },
  pilulaTexto: { fontSize: 14, lineHeight: 18, fontWeight: '800', flexShrink: 1 },
  capa: { alignSelf: 'center', marginTop: 20, borderRadius: 20, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface },
  selo: {
    position: 'absolute', top: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 5, height: 30, paddingHorizontal: 10,
    borderRadius: 15, borderCurve: 'continuous', borderWidth: 1, backgroundColor: 'rgba(6,6,8,0.72)',
  },
  seloTexto: { fontSize: 13, lineHeight: 16, fontWeight: '800', maxWidth: 120 },
  linhaDoTitulo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 24, paddingHorizontal: 16 },
  ladoDoTitulo: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, minWidth: 0, alignItems: 'center' },
  titulo: { fontSize: 22, lineHeight: 27, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  artista: { fontSize: 14, lineHeight: 18, fontWeight: '500', color: colors.textSecondary, marginTop: 4 },
  barra: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden', marginTop: 20, marginHorizontal: 26 },
  tempos: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, marginHorizontal: 26 },
  tempo: { fontSize: 12, lineHeight: 15, color: colors.textTertiary, fontVariant: ['tabular-nums'] },
  controlos: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 44, marginTop: 14 },
  botao: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  play: { width: LADO_DO_PLAY, height: LADO_DO_PLAY, borderRadius: LADO_DO_PLAY / 2, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  playMetal: { backgroundColor: 'transparent' },
  apagado: { opacity: 0.35 },
  base: { paddingHorizontal: 22, gap: 14 },
  seguinte: { fontSize: 13, lineHeight: 17, color: colors.textTertiary, textAlign: 'center' },
  comando: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  comandoTexto: { flex: 1, fontSize: 13, lineHeight: 17, color: colors.textSecondary },
  aqui: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 40, paddingHorizontal: 16, borderRadius: 20, borderCurve: 'continuous', backgroundColor: colors.text },
  aquiTexto: { fontSize: 14, lineHeight: 18, fontWeight: '700', color: colors.bg },
});
