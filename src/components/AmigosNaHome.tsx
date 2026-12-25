import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from '@react-navigation/native';
import { Image } from 'expo-image';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, AppState, Pressable, StyleSheet, Text, useWindowDimensions, View,
  type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView,
} from 'react-native';
import { FriendAvatar } from './FriendAvatar';
import { LinearGradient } from './LinearGradient';
import { useSemSalto } from './Revelar';
import { TecidoDeSeda, useToqueDaSeda, type ToqueDaSeda } from './Seda';
import { Toque } from './Toque';
import { musicaDoAmigo } from '../lib/amigosNaLateral';
import { amigoSeguinte, amigosAOuvirNaHome, luzDaSeda, paginaDoAmigo, paginasDosAmigos, RODA_MS } from '../lib/amigosNaHome';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { hapticSelection } from '../lib/haptics';
import { ESCALA } from '../lib/movimento';
import { usePaletaDaCapa } from '../hooks/usePaletaDaCapa';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useDestinos } from '../navigation/destinos';
import { abrirFolhaDoAmigo } from '../state/folhaDoAmigo';
import { pedirFluidez } from '../state/fluidez';
import { jamsDosAmigos } from '../state/jamsDosAmigos';
import { ouvirComAmigo } from '../state/ouvirComAmigo';
import { useSeguirAmigo } from '../state/seguirAmigo';
import { useSocial } from '../state/social';
import { colors, ESCALA_MAXIMA, HOME, radii, spacing } from '../theme';

const ALTURA = 60;
/** Dos amigos ao título da secção de baixo. */
const ATE_A_SECCAO = 20;
const CARA = 19;
const OUTRA_CARA = 22;
/** As caras dos outros que também estão a ouvir. */
const OUTRAS = 3;
/** O que o iOS leva a passar de uma página para a outra, com folga. */
const TROCA_MS = 500;

type Amigo = ReturnType<typeof useSocial.getState>['friends'][number];

/**
 * Os amigos na Home do iPhone (25/12, a A "Cartão de seda" que o João escolheu em
 * `docs/amigos-na-home-v3-maquete.html`; quem aparece em `lib/amigosNaHome.ts`).
 *
 * Um corte de seda como os do Jump back in, com UM amigo de cada vez: a capa do que ele ouve, a
 * cara e o nome, a música, e o Join. Desliza-se para os lados para trocar (25/12, o João), sem
 * fim, e a seda de um funde-se na do outro com o dedo. De 5 em 5 s passa sozinho ao seguinte, só
 * com a Home à frente e a app aberta. Com um só não desliza. Sem ninguém a ouvir, não existe.
 *
 * Os toques: o cartão abre a folha do amigo de sempre (`FolhaDoAmigo`); o Join segue-o logo (o
 * Jam dele, se tiver um aberto); segurar abre o perfil. Enquanto se segue alguém, o cartão sai (a
 * barra "Listening along with X · Leave" já o diz).
 *
 * Não pede nada à rede: a presença já chega pelo canal do Social. Os Jams dos amigos só se leem
 * no toque do Join.
 */
export function AmigosNaHome({ aVista = true }: {
  /** A Home à vista (com a pesquisa aberta ela fica montada por baixo, e o cartão não roda). */
  aVista?: boolean;
} = {}) {
  // A store tal como está (um array novo no seletor punha o `useSyncExternalStore` num ciclo).
  const amigos = useSocial((s) => s.friends);
  const aOuvir = useMemo(() => amigosAOuvirNaHome(amigos), [amigos]);
  const aSeguir = useSeguirAmigo((s) => !!s.seguindo);
  const focada = useIsFocused();
  const quantos = aOuvir.length;

  const [ativa, setAtiva] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const s = AppState.addEventListener('change', (e) => setAtiva(e === 'active'));
    return () => s.remove();
  }, []);

  // Roda só com a Home à frente, a app aberta e mais de um amigo: nada corre de fundo.
  const roda = aVista && focada && ativa && quantos > 1 && !aSeguir;

  // O cartão a chegar e a ir (8/12, o João: "só dá snap"): acende e a Home desce com
  // ele; ao sumir, apaga e a Home sobe (components/Revelar.tsx).
  const haAmigos = quantos > 0 && !aSeguir;
  useSemSalto(haAmigos);
  if (!haAmigos) return null;
  return <CartaoDosAmigos amigos={aOuvir} roda={roda} />;
}

function CartaoDosAmigos({ amigos, roda }: { amigos: Amigo[]; roda: boolean }) {
  const quantos = amigos.length;
  const reduzido = useReducedMotion();
  const toque = useToqueDaSeda();

  // Quem está à vista, pelo id: a lista muda com a presença e o índice não pode saltar de pessoa.
  const [idAtual, setIdAtual] = useState<string | null>(null);
  const indice = Math.max(0, amigos.findIndex((a) => a.friendId === idAtual));
  const agora = useRef({ amigos, indice });
  agora.current = { amigos, indice };

  // Cada página é do tamanho do cartão. A conta acerta à primeira; o `onLayout` confirma-a.
  const doEcra = useWindowDimensions().width - spacing.xl * 2;
  const [medida, setMedida] = useState<number | null>(null);
  const largura = medida ?? doEcra;
  const rolo = useRef<ScrollView>(null);
  const x = useRef(new Animated.Value(paginaDoAmigo(indice, quantos) * largura)).current;
  const evento = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: true }), [x]);
  const irParaPagina = (p: number, animated: boolean) => rolo.current?.scrollTo({ x: p * largura, y: 0, animated });

  // Alguém entrou ou saiu, ou a largura mudou: a mesma pessoa continua à vista.
  const quem = amigos.map((a) => a.friendId).join('|');
  useLayoutEffect(() => {
    irParaPagina(paginaDoAmigo(agora.current.indice, quantos), false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quem, largura]);

  /** Parou numa página: fica essa pessoa, e uma cópia dá o lugar à verdadeira, que é igual. */
  const [volta, setVolta] = useState(0);
  const assentar = (onde: number) => {
    const paginas = paginasDosAmigos(quantos);
    const p = Math.max(0, Math.min(paginas.length - 1, Math.round(onde / largura)));
    const i = paginas[p] ?? 0;
    if (paginaDoAmigo(i, quantos) !== p) irParaPagina(paginaDoAmigo(i, quantos), false);
    setIdAtual(amigos[i]?.friendId ?? null);
    setVolta((v) => v + 1);
  };

  // Passa sozinho, 5 s depois da última troca. Com o dedo no cartão espera.
  const [comODedo, setComODedo] = useState(false);
  useEffect(() => {
    if (!roda || comODedo) return;
    const t = setTimeout(() => {
      const { indice: i, amigos: lista } = agora.current;
      if (reduzido) {
        const s = amigoSeguinte(i, lista.length);
        irParaPagina(paginaDoAmigo(s, lista.length), false);
        setIdAtual(lista[s]?.friendId ?? null);
      } else {
        pedirFluidez(TROCA_MS + 150);
        irParaPagina(paginaDoAmigo(i, lista.length) + 1, true);
      }
      setVolta((v) => v + 1);
    }, RODA_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roda, comODedo, volta, reduzido, largura]);

  // Onde se vai, a dar a volta. O que se soma é o que o módulo do nativo pede: não faz contas a negativos.
  const naVolta = useMemo(() => {
    const total = Math.max(1, quantos) * largura;
    return Animated.modulo(Animated.add(x, total), total);
  }, [x, quantos, largura]);

  return (
    <Animated.View style={[styles.cartao, toque.estilo]} onLayout={(e) => {
      const l = Math.round(e.nativeEvent.layout.width * 100) / 100;
      if (l > 0 && Math.abs(l - largura) > 0.5) setMedida(l);
    }}>
      {amigos.map((a, i) => <SedaDoAmigo key={a.friendId} amigo={a} indice={i} quantos={quantos} largura={largura} naVolta={naVolta} toque={toque} />)}
      <Animated.ScrollView
        ref={rolo}
        horizontal pagingEnabled scrollEnabled={quantos > 1}
        showsHorizontalScrollIndicator={false} scrollsToTop={false}
        contentOffset={{ x: paginaDoAmigo(indice, quantos) * largura, y: 0 }}
        scrollEventThrottle={1} onScroll={evento}
        onScrollBeginDrag={() => { pedirFluidez(TROCA_MS * 2); setComODedo(true); }}
        onScrollEndDrag={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
          setComODedo(false);
          // Largado mesmo em cima de uma página, o iOS não abranda nada e não avisa mais.
          const onde = e.nativeEvent.contentOffset.x;
          if (Math.abs(onde - Math.round(onde / largura) * largura) < 0.5) assentar(onde);
        }}
        onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => assentar(e.nativeEvent.contentOffset.x)}
      >
        {paginasDosAmigos(quantos).map((i, p) => (
          <PaginaDoAmigo key={p} amigo={amigos[i]!} outros={amigos.filter((_, j) => j !== i).slice(0, OUTRAS)}
            largura={largura} copia={p !== paginaDoAmigo(i, quantos)} toque={toque} />
        ))}
      </Animated.ScrollView>
    </Animated.View>
  );
}

/** O tecido de um amigo, da cor da capa do que ele ouve. Ao deslizar, funde-se no do vizinho. */
function SedaDoAmigo({ amigo, indice, quantos, largura, naVolta, toque }: {
  amigo: Amigo; indice: number; quantos: number; largura: number;
  naVolta: Animated.AnimatedInterpolation<number>; toque: ToqueDaSeda;
}) {
  const paleta = usePaletaDaCapa(capaParaLista(musicaDoAmigo(amigo)?.artworkUrl));
  const opacity = useMemo(() => {
    if (quantos < 2) return 1;
    const { inputRange, outputRange } = luzDaSeda(indice, quantos);
    return naVolta.interpolate({ inputRange: inputRange.map((r) => r * largura), outputRange });
  }, [indice, quantos, largura, naVolta]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <TecidoDeSeda nome={amigo.friendId} altura={ALTURA} tipo="primeira" toque={toque} paleta={paleta} />
    </Animated.View>
  );
}

function PaginaDoAmigo({ amigo, outros, largura, copia, toque }: {
  amigo: Amigo; outros: Amigo[]; largura: number;
  /** As das pontas, que só servem para a volta não ter fim: o VoiceOver não as lê. */
  copia: boolean; toque: ToqueDaSeda;
}) {
  const { irPara } = useDestinos();
  const faixa = musicaDoAmigo(amigo);
  if (!faixa) return <View style={{ width: largura }} />;
  const nome = amigo.name || amigo.username;
  const titulo = tituloDaFaixa(faixa);
  const artista = displayArtist(faixa);
  const capa = capaParaLista(faixa.artworkUrl);
  const abrirPerfil = () => irPara({ tipo: 'perfil', userId: amigo.friendId });
  const seguir = async () => {
    hapticSelection();
    const jams = await jamsDosAmigos().catch(() => new Map<string, string>());
    await ouvirComAmigo(amigo, jams.get(amigo.friendId));
  };

  return (
    <Pressable
      onPress={() => { hapticSelection(); abrirFolhaDoAmigo(amigo.friendId); }}
      onLongPress={() => { hapticSelection(); abrirPerfil(); }}
      onPressIn={toque.onPressIn} onPressOut={toque.onPressOut}
      accessibilityElementsHidden={copia}
      accessibilityRole="button"
      accessibilityLabel={`${nome} is listening to ${titulo} by ${artista}`}
      accessibilityHint="Opens what they are playing. Touch and hold for their profile."
      accessibilityActions={[{ name: 'seguir', label: 'Listen along' }, { name: 'perfil', label: 'Open profile' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'seguir') void seguir();
        else abrirPerfil();
      }}
      // Quem cede ao toque é o tecido.
      style={() => [styles.pagina, { width: largura }]}
    >
      {capa ? <Image source={{ uri: capa }} style={styles.capa} contentFit="cover" transition={150} />
        : <View style={[styles.capa, styles.semCapa]}><Ionicons name="musical-notes" size={22} color={colors.textTertiary} /></View>}
      <View style={styles.textos}>
        <View style={styles.quem}>
          <FriendAvatar avatarUrl={amigo.avatarUrl} name={nome} size={CARA} />
          <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.nome}>{nome}</Text>
        </View>
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.musica}>
          {titulo}<Text style={styles.artista}>{' · '}{artista}</Text>
        </Text>
      </View>
      {outros.length ? (
        <View style={styles.outros}>
          {outros.map((o) => (
            <View key={o.friendId} style={styles.outro}><FriendAvatar avatarUrl={o.avatarUrl} name={o.name || o.username} size={OUTRA_CARA} /></View>
          ))}
        </View>
      ) : null}
      <Toque
        escala={ESCALA.icone}
        hitSlop={8}
        onPress={() => void seguir()}
        accessibilityRole="button"
        accessibilityLabel={`Listen along with ${nome}`}
        style={styles.join}
      >
        <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.12)', 'rgba(255,255,255,0.30)', 'rgba(255,255,255,0.11)', 'rgba(255,255,255,0.22)']}
          locations={[0, 0.38, 0.62, 1]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={StyleSheet.absoluteFill} />
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={styles.joinNome}>Join</Text>
      </Toque>
    </Pressable>
  );
}

// Por baixo da letra passa a parte acesa do tecido, como nos atalhos.
const sombra = { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 };

const styles = StyleSheet.create({
  cartao: {
    marginHorizontal: spacing.xl,
    marginTop: spacing.lg,
    // Do cartão à secção de baixo, 20 pt (10/12, o João: "entre o new to you e os amigos
    // tem muito espaço livre"): eram os 8 dele mais os 32 que a secção já traz
    // (`HOME.entreSeccoes`). O cartão é parte do topo, e não uma secção.
    marginBottom: ATE_A_SECCAO - HOME.entreSeccoes,
    height: ALTURA,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: '#1b1c21',
  },
  pagina: { height: ALTURA, flexDirection: 'row', alignItems: 'center' },
  capa: { width: ALTURA, height: ALTURA, backgroundColor: colors.surfaceHigh },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, minWidth: 0, paddingLeft: 12, paddingRight: 10, gap: 2 },
  quem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nome: { flexShrink: 1, fontSize: 13, lineHeight: 18, fontWeight: '600', color: 'rgba(255,255,255,0.86)', ...sombra },
  musica: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text, ...sombra },
  artista: { fontWeight: '400', color: 'rgba(255,255,255,0.72)' },
  outros: { flexDirection: 'row', paddingLeft: 7, marginRight: 10 },
  outro: { marginLeft: -7, borderRadius: (OUTRA_CARA + 3) / 2, borderWidth: 1.5, borderColor: '#33343a' },
  join: {
    height: 34, minWidth: 58, borderRadius: 17, marginRight: 13, paddingHorizontal: 13,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  joinNome: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text, ...sombra },
});
