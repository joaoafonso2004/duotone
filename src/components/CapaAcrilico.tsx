import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, AppState, Easing, Image, PanResponder, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { ACRILICO_NA_APP, AcrilicoNativo } from '../../modules/duotone-pano';
import type { ImageRef } from 'expo-image';
import { useCapasDoVidro } from '../hooks/useCapasDoVidro';
import { usePaletaDaCapa } from '../hooks/usePaletaDaCapa';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { traduzir } from '../i18n';
import { ACRILICO, coresDoAcrilico } from '../lib/acrilico';
import { CAPA_FLUTUANTE, ondaSeno } from '../lib/capaFlutuante3D';
import { FRASES_DOS_ESTADOS } from '../lib/frasesDosEstados';
import { acceptsCubeSwipe } from '../lib/lyricsCubeGesture';
import type { Sentido } from '../lib/transicaoDaCapa';
import { useAparencia } from '../state/aparencia';
import { depoisDoMovimento, pedirFluidez } from '../state/fluidez';
import { lyricsCacheKey, useLyrics } from '../state/lyrics';
import { guardarMedidaDoAcrilico } from '../state/medidaDoAcrilico';
import { luasNoEcra } from '../state/passagemAVista';
import { abertura, arrastoVisto, aterrar, forcaDaPose, suave } from '../state/transicaoDoLeitor';
import type { Track } from '../types';
import type { PoseDaCapa3D } from './CapaFlutuante3D';
import { CapaComTransicao } from './CapaComTransicao';
import { DuploToqueParaGostar } from './DuploToqueParaGostar';
import { CapaComLuas } from './DuasLuas';
import { LyricsView } from './LyricsView';
import { idDa } from './PanoDaPagina';

const SOMBRA_AMBIENTE: ImageSourcePropType = require('../../assets/capa3d-sombra-ambiente.png');
const SOMBRA_DE_CONTACTO: ImageSourcePropType = require('../../assets/capa3d-sombra-contacto.png');

/**
 * A capa do leitor em acrílico, com a seda no verso (30/12, o João, com `docs/capa-3d-nova-maquete.html`:
 * "Avança com o acrílico e a seda como opção"). **Desligada de origem** (Customise › Acrylic); é uma
 * forma da "Floating 3D", e a `CapaFlutuante3D` de sempre não sabe que isto existe.
 *
 * O bloco e a seda são do nativo (`DuotoneAcrilicoView.swift`), que só desenha quando se mexe. Aqui
 * ficam as peças de React Native à volta dele:
 *  - a capa lisa, que é a que voa do mini-player e de volta. O bloco só nasce à volta dela com o leitor
 *    já aberto e sossegado: a abertura não leva trabalho nenhum a mais. Ao fechar, o vidro apaga-se;
 *  - a letra, por cima da seda, que se acende quando a volta acaba;
 *  - a flutuação, que é o sistema a mover a imagem já desenhada (nada se redesenha por ela);
 *  - as sombras no fundo, com a cor da capa.
 */
let falhou = false;
const ouvintes = new Set<() => void>();
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
const lerFalha = () => falhou;
/** Este iPhone não conseguiu: fica a capa 3D de sempre até a app voltar a abrir. */
const desistir = () => { falhou = true; ouvintes.forEach((f) => f()); };

/** A opção ligada, num binário que a sabe desenhar. */
export function useAcrilicoNoLeitor(): boolean {
  const ligado = useAparencia((s) => s.acrilico);
  const semPlaca = useSyncExternalStore(assinar, lerFalha, lerFalha);
  return ACRILICO_NA_APP && ligado && !semPlaca;
}

/** O mesmo, fora do React: só para dizer na medição do skip que capa era. */
export const acrilicoEscolhido = (): boolean => ACRILICO_NA_APP && !falhou && useAparencia.getState().acrilico;

const graus = (r: number) => `${(r * 180) / Math.PI}deg`;
/** 1 com o leitor aberto e quieto; a fechar ou a arrastar, o vidro apaga-se logo e fica a capa lisa. */
const noSitio = Animated.multiply(
  Animated.multiply(suave(abertura, 0.9, 0.995), suave(arrastoVisto, 0, 0.14, true)),
  suave(aterrar, 0, 0.1, true),
);
const SENO = ondaSeno();
const onda = (tamanho: number) => ({ inputRange: SENO.inputRange, outputRange: SENO.outputRange.map((v) => v * tamanho) });
const inclinar = (g: number) => ({ inputRange: SENO.inputRange, outputRange: SENO.outputRange.map((v) => `${v * g}deg`) });
/** O leitor assenta em ~0,5 s; daqui para a frente ainda se espera que nada se mexa. */
const DEPOIS_DE_ABRIR_MS = 450;
const LETRAS_DEPOIS_MS = 900;
/** Sem imagem para o bloco (uma música sem capa), a letra não fica à espera dele. */
const SEM_VIDRO_MS = 1500;
/** Os cantos da capa lisa e os do bloco. */
const RAIO_DA_CAPA = CAPA_FLUTUANTE.raio;

type Props = {
  track: Track;
  size: number;
  artSource: string | null;
  transicao: { chave: string; sentido: Sentido } | null;
  showLyrics: boolean;
  onChange: (letra: boolean) => void;
  onArtError: () => void;
  /** O véu de "a carregar". */
  escurecerCapa: Animated.AnimatedInterpolation<number>;
  /** Dois toques na capa. `null` num episódio. */
  aoGostar: (() => void) | null;
  aFlutuar: boolean;
  /** O leitor aberto, com ou sem a fila por cima. */
  aberto: boolean;
  aVista: boolean;
};

export function CapaAcrilico({ track, size, artSource, transicao, showLyrics, onChange, onArtError, escurecerCapa, aoGostar, aFlutuar, aberto, aVista }: Props) {
  const reduzido = useReducedMotion();
  const [ativa, setAtiva] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAtiva(s === 'active'));
    return () => sub.remove();
  }, []);

  /** O leitor já abriu e assentou: só daqui para a frente há trabalho do acrílico. */
  const [pousada, setPousada] = useState(false);
  /** O bloco já tapa a capa lisa. */
  const [vidro, setVidro] = useState(false);
  const [semVidro, setSemVidro] = useState(false);
  /** Onde o bloco pousou: 0 a capa, 1 o verso, -1 a virar. */
  const [lado, setLado] = useState(0);
  useEffect(() => {
    if (!aberto) {
      setPousada(false); setVidro(false); setSemVidro(false); setLado(0);
      return;
    }
    let cancelar: (() => void) | null = null;
    const t = setTimeout(() => { cancelar = depoisDoMovimento(() => setPousada(true)).cancel; }, DEPOIS_DE_ABRIR_MS);
    return () => { clearTimeout(t); cancelar?.(); };
  }, [aberto]);
  useEffect(() => {
    if (!pousada || vidro) return;
    const t = setTimeout(() => setSemVidro(true), SEM_VIDRO_MS);
    return () => clearTimeout(t);
  }, [pousada, vidro]);

  // A imagem vai com a música dela. A mesma imagem noutra música (um álbum) não é uma troca.
  const chave = transicao?.chave ?? `${track.source}:${track.sourceId}`;
  const { atual: imagem, vizinhas } = useCapasDoVidro(pousada, artSource, chave);
  // A imagem fica aqui presa: largada pelo JavaScript, o nativo ficava com um id de nada.
  const naPlaca = useRef<{ uri: string; imagem: ImageRef; id: number | null; chave: string; sentido: number } | null>(null);
  if (pousada && imagem && artSource && naPlaca.current?.uri !== artSource) {
    // Com as Duas luas no ecrã, a passagem já se vê nelas: por baixo troca-se sem mais.
    naPlaca.current = { uri: artSource, imagem, id: idDa(imagem), chave, sentido: luasNoEcra() ? 0 : transicao?.sentido === -1 ? -1 : 1 };
  }
  // A imagem nova não chega (sem rede): a do vidro é a da música de antes, e volta a capa lisa.
  const [atrasada, setAtrasada] = useState(false);
  const emDia = !!artSource && naPlaca.current?.uri === artSource;
  const idsDasVizinhas = vizinhas.map((v) => idDa(v)).filter((id): id is number => id != null).join(',');
  const daVizinhanca = useMemo(() => (idsDasVizinhas ? idsDasVizinhas.split(',').map(Number) : []), [idsDasVizinhas]);
  useEffect(() => {
    if (!vidro || emDia) { setAtrasada(false); return; }
    const t = setTimeout(() => setAtrasada(true), SEM_VIDRO_MS);
    return () => clearTimeout(t);
  }, [vidro, emDia]);
  const comBloco = vidro && !atrasada;
  const comVidro = useRef(new Animated.Value(0)).current;
  useEffect(() => { comVidro.setValue(comBloco ? 1 : 0); }, [comBloco, comVidro]);

  const paleta = usePaletaDaCapa(track.artworkUrl);
  const cores = useMemo(() => (paleta ? coresDoAcrilico(paleta) : null), [paleta]);
  const ultimasCores = useRef<number[] | null>(null);
  if (cores) ultimasCores.current = cores;
  const cor = paleta?.[0] ?? null;

  const letra = useLyrics((s) => s.entries[lyricsCacheKey(track)]);
  const instrumental = !!letra?.data?.instrumental;
  const semLetra = letra?.status === 'missing' || instrumental;
  const aviso = traduzir((instrumental ? FRASES_DOS_ESTADOS.instrumental : FRASES_DOS_ESTADOS.semLetra).titulo);

  // As letras montam-se depois de tudo assentar, como no cubo: são dezenas de linhas medidas.
  const [letras, setLetras] = useState<{ chave: string; track: Track } | null>(null);
  useEffect(() => {
    if (!pousada) { setLetras(null); return; }
    if (showLyrics) { setLetras({ chave, track }); return; }
    // E com nada a mexer-se (31/12): caíam em cima da passagem de um skip.
    let espera: { cancel(): void } | null = null;
    const t = setTimeout(() => { espera = depoisDoMovimento(() => setLetras({ chave, track })); }, LETRAS_DEPOIS_MS);
    return () => { clearTimeout(t); espera?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, pousada, showLyrics]);
  const comLetras = showLyrics && letras?.chave === chave && (comBloco ? lado === 1 && !semLetra : semVidro || atrasada);
  const letraAcesa = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(letraAcesa, { toValue: comLetras ? 1 : 0, duration: comLetras ? 200 : 90, useNativeDriver: true }).start();
  }, [comLetras, letraAcesa]);
  // De lado, a sombra estreita com o bloco.
  const deLado = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const aVirar = lado < 0;
    if (aVirar) pedirFluidez(700);
    Animated.timing(deLado, { toValue: aVirar ? 1 : 0, duration: aVirar ? 180 : 260, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
  }, [lado, deLado]);

  // A flutuação e a deriva da capa 3D, numa vista à volta de tudo. Paradas com Reduzir movimento,
  // em segundo plano, com o leitor fechado, ou por escolha ("Float").
  const flutuar = useRef(new Animated.Value(0)).current;
  const derivar = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!aFlutuar || reduzido || !ativa) return;
    const volta = (v: Animated.Value, ms: number) =>
      Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
    const uma = volta(flutuar, CAPA_FLUTUANTE.cicloMs), outra = volta(derivar, CAPA_FLUTUANTE.deriva.cicloMs);
    uma.start();
    outra.start();
    return () => { uma.stop(); outra.stop(); flutuar.setValue(0); derivar.setValue(0); };
  }, [aFlutuar, reduzido, ativa, flutuar, derivar]);

  // Tudo o que se anima, guardado entre desenhos: um nó novo era religar o grafo nativo.
  const nos = useMemo(() => {
    const ate = (fim: number) => forcaDaPose.interpolate({ inputRange: [0, 1], outputRange: [0, fim] });
    const angulo = (r: number) => forcaDaPose.interpolate({ inputRange: [0, 1], outputRange: ['0deg', graus(r)] });
    // A pose da face da frente: a mesma que o nativo desenha (`lib/acrilico.ts`), com o pivô nela.
    const postura = [
      { perspective: ACRILICO.perspectiva * size },
      { translateX: ate(ACRILICO.desvioX * size) },
      { translateY: ate(ACRILICO.desvioY * size) },
      { rotateX: angulo(ACRILICO.rotX) },
      { rotateY: angulo(ACRILICO.rotY) },
      { rotateZ: angulo(ACRILICO.rotZ) },
      { scale: forcaDaPose.interpolate({ inputRange: [0, 1], outputRange: [1, ACRILICO.escala] }) },
    ];
    const opVidro = Animated.multiply(noSitio, comVidro);
    const estreita = deLado.interpolate({ inputRange: [0, 1], outputRange: [1, 0.62] });
    return {
      postura,
      noAr: { transform: [
        { perspective: ACRILICO.perspectiva * size },
        { translateY: flutuar.interpolate(onda(CAPA_FLUTUANTE.amplitude)) },
        { rotateX: derivar.interpolate(inclinar(-0.6)) },
        { rotateY: derivar.interpolate(inclinar(1.2)) },
      ] },
      vidro: { opacity: opVidro },
      // A capa lisa só sai com o vidro já quase todo à vista: a meio, as duas não deixam ver o fundo.
      lisa: { opacity: opVidro.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0], extrapolate: 'clamp' }) },
      letra: { opacity: Animated.multiply(letraAcesa, noSitio) },
      veu: { opacity: Animated.multiply(escurecerCapa, noSitio) },
      poca: { opacity: Animated.multiply(forcaDaPose, 0.42), transform: [{ scaleX: estreita }] },
      contacto: { opacity: Animated.multiply(forcaDaPose, 0.72), transform: [{ rotate: '7deg' }, { scaleX: estreita }] },
    };
  }, [size, flutuar, derivar, comVidro, letraAcesa, deLado, escurecerCapa]);
  // As Duas luas desenham-se com a pose desta capa.
  const pose3D = useMemo<PoseDaCapa3D>(
    () => ({ postura: nos.postura as unknown as PoseDaCapa3D['postura'], pose: forcaDaPose as unknown as PoseDaCapa3D['pose'], espessura: 2 * ACRILICO.meiaEspessura * size, montagem: null }),
    [nos.postura, size],
  );

  // Quem vira a capa com o dedo é o nativo. Aqui só se fica com o arrasto de lado, para a letra não
  // rolar nem saltar de verso; e, sem bloco, para virar na mesma.
  const atual = useRef({ showLyrics, onChange, comBloco, size });
  atual.current = { showLyrics, onChange, comBloco, size };
  const responder = useMemo(() => {
    const deLadoOuNao = (_: unknown, g: { dx: number; dy: number }) => acceptsCubeSwipe(g.dx, g.dy);
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: deLadoOuNao,
      onMoveShouldSetPanResponder: deLadoOuNao,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        const a = atual.current;
        if (!a.comBloco && Math.abs(g.dx) > a.size * 0.2) a.onChange(!a.showLyrics);
      },
    });
  }, []);

  // Um aviso que chega já com o leitor fechado não conta: na abertura seguinte a capa lisa saía sem haver vidro.
  const estaPousada = useRef(false);
  estaPousada.current = pousada;
  const aoFicarPronto = useCallback(() => { if (estaPousada.current) setVidro(true); }, []);
  const largura = 2 * ACRILICO.meiaLargura * size, altura = 2 * ACRILICO.meiaAltura * size;
  const canto = { borderRadius: Math.round(ACRILICO.canto * size) };
  const face = [estilos.face, { transform: nos.postura }];
  return (
    <View style={{ width: size, height: size, overflow: 'visible' }}>
      <Animated.View pointerEvents="none" style={[estilos.solta, { left: size * -0.02, top: size * 0.76, width: size * 1.1, height: size * 0.44 }, nos.poca]}>
        <Image source={SOMBRA_AMBIENTE} resizeMode="stretch" style={[estilos.cheia, cor ? { tintColor: `rgb(${cor.r},${cor.g},${cor.b})` } : null]} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[estilos.solta, { left: size * 0.06, top: size * 0.87, width: size * 0.98, height: size * 0.2 }, nos.contacto]}>
        <Image source={SOMBRA_DE_CONTACTO} resizeMode="stretch" style={estilos.cheia} />
      </Animated.View>
      <Animated.View collapsable={false} style={[StyleSheet.absoluteFill, nos.noAr]}>
        <CapaComLuas size={size} raio={RAIO_DA_CAPA} pose3D={pose3D} capaDaQueSai={artSource} aVista={aVista} letras={showLyrics}>
          <View {...responder.panHandlers} collapsable={false} testID="capa-acrilico" style={{ width: size, height: size }}
            accessible={!showLyrics} accessibilityRole="adjustable"
            accessibilityLabel={!showLyrics ? 'Album artwork' : semLetra ? aviso : 'Lyrics'}
            accessibilityValue={{ text: showLyrics ? 'Lyrics' : 'Artwork' }}
            accessibilityActions={[{ name: 'activate', label: showLyrics ? 'Show artwork' : 'Show lyrics' }, { name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={() => onChange(!showLyrics)} onAccessibilityEscape={() => onChange(false)}>
            {/* Cada camada na sua vista direita: duas faces com 3D lado a lado ordenavam-se pela
                profundidade, e a letra ficava meio atrás do vidro. */}
            <Animated.View collapsable={false} pointerEvents="none" style={[StyleSheet.absoluteFill, nos.lisa]}>
              <Animated.View style={[face, { borderRadius: RAIO_DA_CAPA }]}>
                {artSource ? <CapaComTransicao uri={artSource} onError={onArtError} escondida={comBloco} /> : null}
              </Animated.View>
            </Animated.View>
            {/* O nativo ouve o dedo na vista à volta desta (a avó dele): não meter outra pelo meio. */}
            <Animated.View collapsable={false} pointerEvents="none"
              style={[estilos.solta, { left: (size - largura) / 2, top: (size - altura) / 2, width: largura, height: altura }, nos.vidro]}>
              {AcrilicoNativo ? (
                <AcrilicoNativo style={StyleSheet.absoluteFill} aberto={pousada} ativo={aVista && pousada} nascido={vidro}
                  letra={showLyrics} semLetra={semLetra} aviso={aviso}
                  chave={naPlaca.current?.chave ?? chave} sentido={naPlaca.current?.sentido ?? 1} foto={naPlaca.current?.id ?? null} vizinhas={daVizinhanca}
                  cores={ultimasCores.current} onFalhou={desistir} onPronto={aoFicarPronto}
                  onVirou={(e) => onChange(e.nativeEvent.letra)} onPousou={(e) => setLado(e.nativeEvent.lado)}
                  onMedida={(e) => guardarMedidaDoAcrilico(e.nativeEvent)} />
              ) : null}
            </Animated.View>
            <View collapsable={false} pointerEvents={showLyrics ? 'none' : 'box-none'} style={StyleSheet.absoluteFill}>
              <Animated.View pointerEvents="box-none" style={[face, canto]}>
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.preto, nos.veu]} />
                {aoGostar ? <DuploToqueParaGostar aoGostar={aoGostar} /> : null}
              </Animated.View>
            </View>
            <Animated.View collapsable={false} pointerEvents={comLetras ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, nos.letra]}
              accessibilityElementsHidden={!showLyrics} importantForAccessibility={showLyrics ? 'auto' : 'no-hide-descendants'}>
              <Animated.View style={[face, canto, { padding: Math.round(size * 0.034) }, comBloco ? null : estilos.escuro]}>
                {letras && !(comBloco && semLetra) ? <LyricsView key={letras.chave} track={letras.track} visible={aVista && comLetras} /> : null}
              </Animated.View>
            </Animated.View>
          </View>
        </CapaComLuas>
      </Animated.View>
    </View>
  );
}

const estilos = StyleSheet.create({
  solta: { position: 'absolute' },
  cheia: { width: '100%', height: '100%' },
  face: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, overflow: 'hidden' },
  preto: { backgroundColor: '#000' },
  escuro: { backgroundColor: 'rgba(8,8,15,0.9)' },
});
