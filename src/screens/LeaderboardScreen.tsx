import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fotoDoArtista, fotoJaConhecida } from '../api/catalogo';
import { escolhaNaLeaderboard, leaderboardGuardada, lerDaLeaderboard } from '../api/leaderboard';
import { EmptyState } from '../components/EmptyState';
import { FaixaDaLeaderboard, FaixaDaPessoa } from '../components/FaixaDaLeaderboard';
import { FalhaAoCarregar } from '../components/FalhaAoCarregar';
import { FriendAvatar } from '../components/FriendAvatar';
import { MenuFlutuante, type Ancora } from '../components/MenuFlutuante';
import { usePuxarParaAtualizar } from '../components/PuxarParaAtualizar';
import { useSemSalto } from '../components/Revelar';
import { Screen, useCabecalhoQueEncolhe } from '../components/Screen';
import { BotaoDeSeda } from '../components/Seda';
import { SeletorDeTexto } from '../components/SeletorDeTexto';
import { SkeletonDeConversas } from '../components/Skeleton';
import { usePaletaDaCapa } from '../hooks/usePaletaDaCapa';
import { avisarErro } from '../lib/avisoDeRemocao';
import { hapticSelection } from '../lib/haptics';
import { minutosPorExtenso, PERIODOS_DA_LEADERBOARD, quantoEnche, type ArtistaDaLeaderboard, type Leaderboard, type PeriodoDaLeaderboard, type VistaDaLeaderboard } from '../lib/leaderboard';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { coresDoPerfil, TECIDO_NEUTRO } from '../lib/seda';
import { useDestinos } from '../navigation/destinos';
import type { PilhaParamList } from '../navigation/RootNavigator';
import { useAuth } from '../state/auth';
import { useAlturaDosSeparadores } from '../state/doca';
import { colors, ESCALA_MAXIMA, MINI_PLAYER_HEIGHT, spacing, type } from '../theme';

const VISTAS = [{ id: 'friends', label: 'Friends' }, { id: 'artists', label: 'Artists' }, { id: 'everyone', label: 'Everyone' }] as const;

/**
 * A leaderboard (25/12, a B · Seda que enche de `docs/leaderboard-maquete.html`): quem ouviu
 * mais minutos entre amigos, os artistas mais ouvidos por eles, e toda a gente da app que
 * não se escondeu (26/12). Abre com a última cópia e troca-a quando a nova chega.
 */
export function LeaderboardScreen({ navigation }: NativeStackScreenProps<PilhaParamList, 'Leaderboard'>) {
  const cab = useCabecalhoQueEncolhe();
  const insets = useSafeAreaInsets();
  const separadores = useAlturaDosSeparadores();
  const { irPara } = useDestinos();
  const eu = useAuth((s) => s.session?.user?.id);
  const [vista, setVista] = useState<VistaDaLeaderboard>('friends');
  const [periodo, setPeriodo] = useState<PeriodoDaLeaderboard>('week');
  const [lida, setLida] = useState<{ de: string; lista: Leaderboard } | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aEntrar, setAEntrar] = useState(false);
  const [largura, setLargura] = useState(0);
  const [menu, setMenu] = useState<Ancora | null>(null);
  const botaoDoPeriodo = useRef<View>(null);
  const pedido = useRef(0);
  const de = `${vista}:${periodo}`;

  const carregar = useCallback(async (forcar = false) => {
    const este = ++pedido.current;
    const meu = `${vista}:${periodo}`;
    setFalhou(false);
    if (!forcar) {
      const guardada = await leaderboardGuardada(vista, periodo);
      if (este !== pedido.current) return;
      if (guardada) setLida({ de: meu, lista: guardada });
    }
    try {
      const lista = await lerDaLeaderboard(vista, periodo, forcar);
      if (este === pedido.current) setLida({ de: meu, lista });
    } catch { if (este === pedido.current) setFalhou(true); }
  }, [vista, periodo]);
  useEffect(() => { void carregar(); }, [carregar]);
  const puxar = usePuxarParaAtualizar(() => carregar(true), cab.espaco);

  const lista = lida?.de === de ? lida.lista : null;
  const linhas = vista === 'artists' ? lista?.artistas.length : lista?.pessoas.length;
  const maior = (vista === 'artists' ? lista?.artistas[0]?.minutos : lista?.pessoas[0]?.minutos) ?? 0;
  const convite = vista === 'everyone' && !!lista && !lista.entrei;
  useSemSalto(convite);

  const entrar = async () => {
    setAEntrar(true);
    try { await escolhaNaLeaderboard({ todos: true }); await carregar(true); }
    catch (e) { avisarErro(mensagemDeErro(e, "Couldn't change who sees you on the leaderboard. Please try again.")); }
    finally { setAEntrar(false); }
  };

  const rotuloDoPeriodo = PERIODOS_DA_LEADERBOARD.find((p) => p.id === periodo)!.rotulo;
  const abrirMenu = () => {
    hapticSelection();
    botaoDoPeriodo.current?.measureInWindow((x, y, width, height) => setMenu({ x, y, width, height }));
  };

  return (
    <Screen encolhe={cab} title="Leaderboard" onBack={() => navigation.goBack()}>
      <Animated.ScrollView refreshControl={puxar} onScroll={cab.onScroll} scrollEventThrottle={cab.scrollEventThrottle} scrollIndicatorInsets={{ top: cab.espaco }}
        contentContainerStyle={{ paddingTop: cab.espaco, paddingHorizontal: spacing.xl, paddingBottom: separadores + insets.bottom + MINI_PLAYER_HEIGHT + 32 }}>
        <View style={estilos.escolhas}>
          <SeletorDeTexto rotulo="Leaderboard" fio={false} opcoes={VISTAS} valor={vista} aoEscolher={setVista} />
          <Pressable ref={botaoDoPeriodo} onPress={abrirMenu} hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel={`Period: ${rotuloDoPeriodo}`} style={() => estilos.periodo}>
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.textoDoPeriodo}>{rotuloDoPeriodo}</Text>
            <Ionicons name="chevron-down" size={13} color={colors.textSecondary} />
          </Pressable>
        </View>

        {convite ? (
          <View style={estilos.convite}>
            <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={estilos.frase}>You're hidden from this list. Others can't see you here.</Text>
            <BotaoDeSeda rotulo="Show me" label="Show me to everyone on the leaderboard" altura={44} onPress={() => void entrar()} ocupado={aEntrar} />
          </View>
        ) : null}

        <View onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))} style={estilos.lista}>
          {!lista ? (falhou
            ? <FalhaAoCarregar titulo="Couldn't load the leaderboard" frase="Check your connection and try again." aoTentar={() => void carregar()} />
            : <SkeletonDeConversas />)
            : !linhas ? (convite ? null : <EmptyState icon="people-outline" title="Nothing yet" subtitle="It fills up as you and your friends listen. A new week starts on Monday." />)
              : vista === 'artists'
                ? lista.artistas.map((a, i) => <FaixaDoArtista key={`${de}:${a.nome}`} artista={a} enche={quantoEnche(a.minutos, maior)} largura={largura} ordem={i}
                  mais={a.mais ? (a.mais.id === eu ? 'you' : a.mais.nome) : null} onPress={() => irPara({ tipo: 'artista', nome: a.nome })} />)
                : lista.pessoas.map((p, i) => {
                  const minha = p.id === eu, nome = minha ? 'You' : p.nome;
                  return <FaixaDaPessoa key={`${de}:${p.id}`} foto={p.foto} lugar={p.lugar} nome={nome} minutos={p.minutos} enche={quantoEnche(p.minutos, maior)}
                    largura={largura} ordem={i} minha={minha} label={`Number ${p.lugar}. ${nome}. ${minutosPorExtenso(p.minutos)}`}
                    onPress={() => irPara(minha ? { tipo: 'perfil' } : { tipo: 'perfil', userId: p.id })} />;
                })}
        </View>
        {vista !== 'artists' && linhas ? <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={estilos.nota}>Choose who sees you in Edit profile.</Text> : null}
      </Animated.ScrollView>
      <MenuFlutuante visivel={!!menu} ancora={menu} aoFechar={() => setMenu(null)}
        accoes={PERIODOS_DA_LEADERBOARD.map((p) => ({ label: p.rotulo, icon: p.id === periodo ? 'checkmark' as const : 'calendar-outline' as const, onPress: () => setPeriodo(p.id) }))} />
    </Screen>
  );
}

/** A linha de um artista: a fotografia do catálogo (guardada no aparelho) e, à direita, quem o ouve mais. */
function FaixaDoArtista({ artista, enche, largura, ordem, mais, onPress }: { artista: ArtistaDaLeaderboard; enche: number; largura: number; ordem: number; mais: string | null; onPress: () => void }) {
  const [foto, setFoto] = useState<string | null>(() => fotoJaConhecida(artista.nome) ?? null);
  useEffect(() => {
    let vivo = true;
    void fotoDoArtista(artista.nome).then((u) => { if (vivo && u) setFoto(u); }).catch(() => {});
    return () => { vivo = false; };
  }, [artista.nome]);
  const lida = usePaletaDaCapa(foto);
  const paleta = lida && (lida === TECIDO_NEUTRO ? lida : coresDoPerfil(lida));
  return <FaixaDaLeaderboard lugar={artista.lugar} nome={artista.nome} minutos={artista.minutos} paleta={paleta} enche={enche} largura={largura} ordem={ordem} onPress={onPress}
    label={`Number ${artista.lugar}. ${artista.nome}. ${minutosPorExtenso(artista.minutos)}${mais ? `. Most by ${mais}` : ''}`}
    cara={foto ? <Image source={{ uri: foto }} style={estilos.foto} contentFit="cover" cachePolicy="memory-disk" transition={200} />
      : <View style={[estilos.foto, estilos.semFoto]}><Ionicons name="person" size={24} color={colors.textTertiary} /></View>}
    fim={artista.mais ? <FriendAvatar avatarUrl={artista.mais.foto} name={artista.mais.nome} size={32} /> : null} />;
}

const estilos = StyleSheet.create({
  escolhas: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(233,234,238,0.12)' },
  periodo: { height: 40, flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  textoDoPeriodo: { fontSize: 15, lineHeight: 20, color: colors.textSecondary, flexShrink: 1 },
  convite: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: spacing.lg },
  frase: { flex: 1, fontSize: 15, lineHeight: 20, color: colors.textSecondary },
  lista: { gap: 8, paddingTop: spacing.lg },
  nota: { ...type.caption, textAlign: 'center', marginTop: spacing.xl },
  foto: { width: 52, height: 52, borderRadius: 26 },
  semFoto: { backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
});
