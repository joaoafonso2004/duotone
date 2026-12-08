import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from '@react-navigation/native';
import { Image } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, LayoutAnimation, StyleSheet, Text, View } from 'react-native';
import { FriendAvatar } from './FriendAvatar';
import { Toque } from './Toque';
import { musicaDoAmigo } from '../lib/amigosNaLateral';
import { amigoSeguinte, amigosAOuvirNaHome, RODA_MS } from '../lib/amigosNaHome';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { hapticSelection } from '../lib/haptics';
import { ESCALA } from '../lib/movimento';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useDestinos } from '../navigation/destinos';
import { abrirFolhaDoAmigo } from '../state/folhaDoAmigo';
import { pedirFluidez } from '../state/fluidez';
import { jamsDosAmigos } from '../state/jamsDosAmigos';
import { ouvirComAmigo } from '../state/ouvirComAmigo';
import { useSeguirAmigo } from '../state/seguirAmigo';
import { useSocial } from '../state/social';
import { colors, spacing } from '../theme';

const ALTURA = 48;
const CAPA = 34;
const CARA = 17;
const TROCA_MS = 450;
const APARECER_MS = 320;
/**
 * A linha a chegar e a ir (8/12, o João: "só dá snap"): o primeiro amigo a ouvir
 * fazia-a nascer de uma vez e a Home saltava 60 pt para baixo, e o último a parar
 * fazia-a sumir. Agora a altura abre e a linha desvanece, e o que está por baixo
 * desce ou sobe com ela (o mesmo `LayoutAnimation` dos grupos das Definições).
 */
const APARECER_E_SUMIR = {
  duration: APARECER_MS,
  create: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
  update: { type: LayoutAnimation.Types.easeOut },
  delete: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
};

/**
 * Os amigos na Home A do iPhone (8/12, a H1 "A cara na capa" que o João escolheu em
 * `docs/amigos-na-home-g2-maquete.html`; quem aparece em `lib/amigosNaHome.ts`).
 *
 * Uma linha por baixo das fichas, com UM amigo de cada vez: a capa do que ele
 * ouve, redonda, com a cara dele no canto (o anel verde diz "a ouvir", sem o
 * escrever), a música e o artista numa linha, e os auscultadores à direita. De 5
 * em 5 s passa ao seguinte, só com a Home à frente e a app aberta; com um só fica
 * parada. Sem ninguém a ouvir, não existe.
 *
 * Os toques (`docs/amigos-na-home-toque-maquete.html`): a linha abre a folha do
 * amigo de sempre (`FolhaDoAmigo`); os auscultadores seguem-no logo (o Jam dele,
 * se tiver um aberto); segurar abre o perfil. Enquanto se segue alguém, a linha
 * sai (a barra "Listening along with X · Leave" já o diz).
 *
 * Não pede nada à rede: a presença já chega pelo canal do Social. Os Jams dos
 * amigos só se leem no toque dos auscultadores.
 */
export function AmigosNaHome({ aVista = true }: {
  /** A Home à vista (com a pesquisa aberta ela fica montada por baixo, e a linha não roda). */
  aVista?: boolean;
} = {}) {
  // A store tal como está (um array novo no seletor punha o `useSyncExternalStore` num ciclo).
  const amigos = useSocial((s) => s.friends);
  const aOuvir = useMemo(() => amigosAOuvirNaHome(amigos), [amigos]);
  const aSeguir = useSeguirAmigo((s) => !!s.seguindo);
  const focada = useIsFocused();
  const reduzido = useReducedMotion();
  const { irPara } = useDestinos();

  // Quem está à vista, pelo id: a lista muda com a presença e o índice não pode saltar de pessoa.
  const [idAtual, setIdAtual] = useState<string | null>(null);
  const indice = Math.max(0, aOuvir.findIndex((a) => a.friendId === idAtual));
  const amigo = aOuvir[indice] ?? null;
  const quantos = aOuvir.length;

  const [ativa, setAtiva] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const s = AppState.addEventListener('change', (e) => setAtiva(e === 'active'));
    return () => s.remove();
  }, []);

  // Roda só com a Home à frente, a app aberta e mais de um amigo: nada corre de fundo.
  const roda = aVista && focada && ativa && quantos > 1 && !aSeguir;
  const listaRef = useRef(aOuvir);
  listaRef.current = aOuvir;
  useEffect(() => {
    if (!roda) return;
    const t = setInterval(() => {
      const lista = listaRef.current;
      setIdAtual((atual) => {
        const i = Math.max(0, lista.findIndex((a) => a.friendId === atual));
        return lista[amigoSeguinte(i, lista.length)]?.friendId ?? null;
      });
    }, RODA_MS);
    return () => clearInterval(t);
  }, [roda]);

  // A troca: o amigo novo sobe um nada e acende (com Reduce Motion, troca sem se mexer).
  const entra = useRef(new Animated.Value(1)).current;
  const chave = amigo?.friendId ?? null;
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    if (!chave || reduzido) { entra.setValue(1); return; }
    entra.setValue(0);
    pedirFluidez(TROCA_MS + 150);
    Animated.timing(entra, { toValue: 1, duration: TROCA_MS, useNativeDriver: true }).start();
  }, [chave, reduzido, entra]);
  const estiloDaTroca = useMemo(() => ({
    opacity: entra,
    transform: [{ translateY: entra.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
  }), [entra]);

  // Aparecer e sumir com o layout animado: o commit que muda a altura vem um desenho
  // depois, com o `configureNext` já pedido. Ao sumir, desenha-se o último à vista.
  const faixaAgora = amigo && !aSeguir ? musicaDoAmigo(amigo) : null;
  const aparece = !!faixaAgora;
  const [mostrar, setMostrar] = useState(aparece);
  const ultimo = useRef<{ amigo: NonNullable<typeof amigo>; faixa: NonNullable<typeof faixaAgora> } | null>(null);
  if (amigo && faixaAgora) ultimo.current = { amigo, faixa: faixaAgora };
  useEffect(() => {
    if (aparece === mostrar) return;
    if (!reduzido) {
      pedirFluidez(APARECER_MS + 150);
      LayoutAnimation.configureNext(APARECER_E_SUMIR);
    }
    setMostrar(aparece);
  }, [aparece, mostrar, reduzido]);

  if (!mostrar || !ultimo.current) return null;
  const { amigo: amigoAVista, faixa } = aparece ? { amigo: amigo!, faixa: faixaAgora! } : ultimo.current;
  const nome = amigoAVista.name || amigoAVista.username;
  const titulo = tituloDaFaixa(faixa);
  const artista = displayArtist(faixa);
  const capa = capaParaLista(faixa.artworkUrl);

  const seguir = async () => {
    hapticSelection();
    const jams = await jamsDosAmigos().catch(() => new Map<string, string>());
    await ouvirComAmigo(amigoAVista, jams.get(amigoAVista.friendId));
  };

  return (
    <Toque
      escala={ESCALA.cartao}
      onPress={() => { hapticSelection(); abrirFolhaDoAmigo(amigoAVista.friendId); }}
      onLongPress={() => { hapticSelection(); irPara({ tipo: 'perfil', userId: amigoAVista.friendId }); }}
      accessibilityRole="button"
      accessibilityLabel={`${nome} is listening to ${titulo} by ${artista}`}
      accessibilityHint="Opens what they are playing. Touch and hold for their profile."
      style={styles.linha}
    >
      <Animated.View style={[styles.dentro, estiloDaTroca]}>
        <View style={styles.duo}>
          {capa ? <Image source={{ uri: capa }} style={styles.capa} contentFit="cover" transition={150} />
            : <View style={[styles.capa, styles.semCapa]}><Ionicons name="musical-notes" size={15} color={colors.textTertiary} /></View>}
          <View style={styles.cara}>
            <FriendAvatar avatarUrl={amigoAVista.avatarUrl} name={nome} size={CARA} />
          </View>
        </View>
        <Text numberOfLines={1} style={styles.texto}>
          <Text style={styles.titulo}>{titulo}</Text>{'  '}{artista}
        </Text>
      </Animated.View>
      {quantos > 1 ? (
        <View style={styles.pontos} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {aOuvir.map((a, i) => <View key={a.friendId} style={[styles.ponto, i === indice && styles.pontoAceso]} />)}
        </View>
      ) : null}
      <Toque
        escala={ESCALA.icone}
        hitSlop={6}
        onPress={() => void seguir()}
        accessibilityRole="button"
        accessibilityLabel={`Listen along with ${nome}`}
        style={styles.ouvir}
      >
        <Ionicons name="headset" size={17} color={colors.bg} />
      </Toque>
    </Toque>
  );
}

const styles = StyleSheet.create({
  linha: {
    marginHorizontal: spacing.xl,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
    height: ALTURA,
    borderRadius: ALTURA / 2,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 7,
    paddingRight: 7,
    overflow: 'hidden',
  },
  dentro: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  duo: { width: CAPA, height: CAPA },
  capa: { width: CAPA, height: CAPA, borderRadius: CAPA / 2, backgroundColor: colors.surfaceHigh },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  // A cara no canto, com o anel verde de "a ouvir" (o mesmo verde do resto da app).
  cara: {
    position: 'absolute', right: -4, bottom: -4,
    borderRadius: (CARA + 6) / 2, borderWidth: 1.5, borderColor: colors.online,
    padding: 1.5, backgroundColor: colors.bg,
  },
  texto: { flex: 1, minWidth: 0, fontSize: 14, color: colors.textSecondary },
  titulo: { fontWeight: '700', color: colors.text },
  pontos: { flexDirection: 'row', gap: 3 },
  ponto: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)' },
  pontoAceso: { backgroundColor: colors.online },
  ouvir: {
    width: 34, height: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.online,
  },
});
