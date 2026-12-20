import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Keyboard, KeyboardAvoidingView, Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '../components/EmptyState';
import { Ficha } from '../components/FichasDaHome';
import { Input } from '../components/Input';
import { LinhaDoEpisodio } from '../components/LinhaDoEpisodio';
import { useVoltarDaPagina } from '../components/PaginaDoQuadrado';
import { PlayDeMetal } from '../components/PlayDeMetal';
import { useSemSalto } from '../components/Revelar';
import { SkeletonDeFaixas } from '../components/Skeleton';
import { TrackActionsSheet } from '../components/TrackActionsSheet';
import { UltimoEpisodio } from '../components/UltimoEpisodio';
import { useCorDoAmbiente } from '../hooks/useCorDoAmbiente';
import { seguirOPodcast, useListaDeEpisodios, usePodcast } from '../hooks/usePodcast';
import { hapticSelection } from '../lib/haptics';
import { FILTROS_DOS_EPISODIOS, ligacaoDoPodcast } from '../lib/listaDeEpisodios';
import { faixaDoEpisodio, type Episodio } from '../lib/podcasts';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { tocarEpisodio } from '../state/podcasts';
import { usePlayer } from '../state/player';
import { useTheme } from '../state/theme';
import { colors, radii, spacing, type } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Podcast'>;
export type ParametrosDoPodcast = { id: string; titulo: string; autor?: string | null; capa?: string | null; feed: string };

/**
 * Um podcast numa página do iPhone (9/12; desde 13/12 a A de
 * `docs/podcasts-maquete.html`, escolhida pelo João): a capa, o título e quem o faz; o
 * Follow (que o põe na Library), a ligação e o play do episódio mais recente; esse
 * episódio em destaque; e os outros em linhas com a imagem e onde ficaram, que se
 * filtram. Os dados são os do PC (`state/podcasts.ts`).
 */
export function PodcastScreen({ route }: Props) {
  const p = route.params;
  const insets = useSafeAreaInsets();
  const { width, height: alturaDoEcra } = useWindowDimensions();
  const voltar = useVoltarDaPagina();
  const theme = useTheme((s) => (usePlayer.getState().expanded ? s.destino : s.theme));
  const podcast = useMemo(() => ({ id: p.id, titulo: p.titulo, autor: p.autor ?? '', capa: p.capa ?? null, feed: p.feed }), [p.id, p.titulo, p.autor, p.capa, p.feed]);
  const { episodios, titulo, seguido, aCarregar, falhou, tentar, eNovo } = usePodcast(podcast);
  const nome = titulo || p.titulo;
  const cabeca = useMemo(() => ({ id: p.id, titulo: nome, capa: p.capa ?? null }), [p.id, nome, p.capa]);
  const cor = useCorDoAmbiente(p.capa ?? null);
  const lado = Math.min(170, Math.round(width * 0.385));
  const { filtro, setFiltro, termo, setTermo, lista, aFiltrar } = useListaDeEpisodios(episodios);
  /**
   * A pesquisa dos episódios (17/12, feedback: "I would like to search for a podcast
   * episode when I'm in the podcast profile"), a do PC (título e notas). A lupa de cima
   * abre-a como a da playlist: a caixa fica presa em cima, o cabeçalho grande sai, e a
   * lista são os episódios todos (o último incluído) com os filtros. O Cancel limpa e volta.
   */
  const [procurando, setProcurando] = useState(false);
  useSemSalto(procurando ? 'pesquisa' : episodios?.length ? 'pagina' : 'vazia');
  const listaRef = useRef<FlatList<Episodio>>(null);
  // O último já está no cartão de cima: só volta às linhas com um filtro ou a procurar.
  const linhas = useMemo(() => (aFiltrar || procurando ? lista : lista.slice(1)), [lista, aFiltrar, procurando]);
  const [comMenu, setComMenu] = useState<Episodio | null>(null);
  const abrirMenu = useCallback((e: Episodio) => setComMenu(e), []);
  const faixaDoMenu = useMemo(() => (comMenu ? faixaDoEpisodio(comMenu, cabeca) : null), [comMenu, cabeca]);
  const ligacao = ligacaoDoPodcast(p.id);

  const seguir = () => {
    hapticSelection();
    seguirOPodcast({ ...podcast, titulo: nome });
  };
  const partilhar = () => {
    hapticSelection();
    void Share.share({ message: nome, url: ligacao! }).catch(() => {});
  };
  const tocarUltimo = () => {
    if (!episodios?.[0]) return;
    hapticSelection();
    void tocarEpisodio(episodios[0], cabeca);
  };
  // Os dois voltam ao topo: a página e a pesquisa têm cabeçalhos de alturas diferentes.
  const abrirPesquisa = () => {
    hapticSelection();
    listaRef.current?.scrollToOffset({ offset: 0, animated: false });
    setProcurando(true);
  };
  const fecharPesquisa = () => {
    hapticSelection();
    Keyboard.dismiss();
    setTermo('');
    listaRef.current?.scrollToOffset({ offset: 0, animated: false });
    setProcurando(false);
  };

  // A barra de cima, como a do álbum: aparece quando o título grande passa por baixo dela.
  const alturaDaBarra = insets.top + 52;
  const [fimDoTitulo, setFimDoTitulo] = useState(0);
  const rolagem = useRef(new Animated.Value(0)).current;
  const aoRolar = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { y: rolagem } } }], { useNativeDriver: true }),
    [rolagem],
  );
  const barraAparece = fimDoTitulo > alturaDaBarra
    ? rolagem.interpolate({ inputRange: [fimDoTitulo - alturaDaBarra - 24, fimDoTitulo - alturaDaBarra], outputRange: [0, 1], extrapolate: 'clamp' })
    : 0;

  const fichas = (
    <View style={s.fichas} accessibilityRole="tablist">
      {FILTROS_DOS_EPISODIOS.map((f) => <Ficha key={f.id} rotulo={f.rotulo} on={filtro === f.id} aoTocar={() => setFiltro(f.id)} />)}
    </View>
  );
  const cabecalho = (
    <View style={[s.topo, { paddingTop: insets.top + 60 }]}>
      <View style={[s.capa, { width: lado, height: lado }]}>
        {p.capa ? <Image source={{ uri: p.capa }} style={StyleSheet.absoluteFill} contentFit="cover" /> : (
          <View style={[StyleSheet.absoluteFill, s.semCapa]}><Ionicons name="mic-outline" size={lado / 3} color={colors.textTertiary} /></View>
        )}
      </View>
      <Text numberOfLines={2} style={s.titulo}
        onLayout={(e) => setFimDoTitulo(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>{nome}</Text>
      <Text numberOfLines={1} style={[type.caption, s.meta]}>
        {[p.autor, episodios ? `${episodios.length} ${episodios.length === 1 ? 'episode' : 'episodes'}` : null].filter(Boolean).join(' · ') || ' '}
      </Text>
      <View style={s.accoes}>
        <Pressable onPress={seguir} hitSlop={8} accessibilityRole="button" accessibilityState={{ selected: seguido }}
          style={({ pressed }) => [s.seguir, seguido && { borderColor: theme.color }, pressed && { opacity: 0.7 }]}>
          <Text style={[s.seguirTexto, seguido && { color: theme.color }]}>{seguido ? 'Following' : 'Follow'}</Text>
        </Pressable>
        {ligacao ? <Pressable onPress={partilhar} hitSlop={8} accessibilityRole="button" accessibilityLabel="Share podcast"
          style={({ pressed }) => [s.partilhar, pressed && { opacity: 0.6 }]}>
          <Ionicons name="share-outline" size={22} color={colors.textSecondary} />
        </Pressable> : null}
        <View style={{ flex: 1 }} />
        <PlayDeMetal lado={56} label={`Play the latest episode of ${nome}`} onPress={tocarUltimo}
          desligado={!episodios?.length} ocupado={aCarregar} />
      </View>
      {episodios?.length ? <>
        <View style={s.ultimo}>
          <UltimoEpisodio episodio={episodios[0]} podcast={cabeca} novo={eNovo(episodios[0])} cor={theme.color} aoMenu={abrirMenu} />
        </View>
        {fichas}
      </> : null}
    </View>
  );
  // A procurar, por cima das linhas só ficam os filtros; a caixa está presa em cima.
  const cabecalhoDaPesquisa = (
    <View style={[s.topoDaPesquisa, { paddingTop: insets.top + ALTURA_DA_PESQUISA }]}>{fichas}</View>
  );

  return (
    <KeyboardAvoidingView style={s.pagina} behavior="padding">
      {cor ? <LinearGradient colors={[cor, colors.bg]} locations={[0, 0.55]} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} pointerEvents="none" /> : null}
      <Animated.FlatList<Episodio>
        ref={listaRef}
        data={linhas}
        keyExtractor={(e) => e.id}
        ListHeaderComponent={procurando ? cabecalhoDaPesquisa : cabecalho}
        onScroll={aoRolar}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={8}
        ListEmptyComponent={aCarregar ? <SkeletonDeFaixas linhas={6} />
          : falhou ? <EmptyState icon="alert-circle-outline" title="Podcast unavailable" subtitle={falhou} acoes={[{ rotulo: 'Try again', aoTocar: tentar }]} />
          : !episodios?.length ? <EmptyState icon="mic-outline" title="No episodes yet" subtitle="This podcast hasn't published anything you can play." />
          : aFiltrar ? <Text style={s.nenhum}>No episodes match.</Text> : null}
        contentContainerStyle={{ paddingBottom: insets.bottom + 140 }}
        renderItem={({ item }) => <LinhaDoEpisodio episodio={item} podcast={cabeca} novo={eNovo(item)} cor={theme.color} aoMenu={abrirMenu} />}
      />
      {procurando ? (
        <View style={[s.barra, { height: insets.top + ALTURA_DA_PESQUISA }]}>
          <View style={[s.fundoDaBarra, { height: alturaDoEcra }]} pointerEvents="none">
            {cor ? <LinearGradient colors={[cor, colors.bg]} locations={[0, 0.55]} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} /> : null}
          </View>
          <View style={[s.linhaDaPesquisa, { top: insets.top + 8 }]}>
            <Input icon="search" placeholder="Search episodes" accessibilityLabel="Search episodes" value={termo}
              onChangeText={setTermo} onClear={() => setTermo('')} autoFocus autoCorrect={false} returnKeyType="search"
              onSubmitEditing={() => Keyboard.dismiss()} containerStyle={s.caixaDaPesquisa} />
            <Pressable onPress={fecharPesquisa} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel search">
              <Text style={[type.body, { color: theme.color }]}>Cancel</Text>
            </Pressable>
          </View>
          <View style={s.fioDaBarra} />
        </View>
      ) : <>
        <Animated.View pointerEvents="none" style={[s.barra, { height: alturaDaBarra, opacity: barraAparece }]}>
          <View style={[s.fundoDaBarra, { height: alturaDoEcra }]}>
            {cor ? <LinearGradient colors={[cor, colors.bg]} locations={[0, 0.55]} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} /> : null}
          </View>
          <Text numberOfLines={1} style={[s.tituloDaBarra, { top: insets.top + 8 }]}>{nome}</Text>
          <View style={s.fioDaBarra} />
        </Animated.View>
        <Pressable onPress={voltar} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back"
          style={[s.botaoDeCima, s.voltar, { top: insets.top + 8 }]}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        {episodios?.length ? (
          <Pressable onPress={abrirPesquisa} hitSlop={12} accessibilityRole="button" accessibilityLabel="Search episodes"
            style={[s.botaoDeCima, s.procurar, { top: insets.top + 8 }]}>
            <Ionicons name="search" size={19} color={colors.text} />
          </Pressable>
        ) : null}
      </>}
      <TrackActionsSheet visible={!!comMenu} track={faixaDoMenu} origem={{ tipo: 'podcast', nome, id: p.id }} onClose={() => setComMenu(null)} />
    </KeyboardAvoidingView>
  );
}

/** A faixa da pesquisa presa em cima: a caixa (46 pt) com 8 pt por cima e por baixo. */
const ALTURA_DA_PESQUISA = 62;

const s = StyleSheet.create({
  pagina: { flex: 1, backgroundColor: colors.bg },
  topo: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingBottom: spacing.md, gap: spacing.sm },
  capa: { borderRadius: radii.md, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface,
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 12 } },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  titulo: { ...type.title, textAlign: 'center', marginTop: spacing.md },
  meta: { textAlign: 'center' },
  accoes: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', marginTop: spacing.sm },
  partilhar: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', marginLeft: spacing.sm },
  // O cartão e os filtros chegam mais perto da borda do que o cabeçalho.
  ultimo: { alignSelf: 'stretch', marginHorizontal: -spacing.sm, marginTop: spacing.sm },
  fichas: { alignSelf: 'stretch', flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  nenhum: { ...type.body, color: colors.textSecondary, paddingHorizontal: spacing.xl, paddingVertical: spacing.xl },
  seguir: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 5 },
  seguirTexto: { fontSize: 15, fontWeight: '600', color: colors.text },
  barra: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  fundoDaBarra: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
  tituloDaBarra: { ...type.body, position: 'absolute', left: 64, right: 64, height: 36, lineHeight: 36, textAlign: 'center', fontWeight: '600' },
  fioDaBarra: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.08)' },
  botaoDeCima: { position: 'absolute', width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  voltar: { left: spacing.lg },
  procurar: { right: spacing.lg },
  topoDaPesquisa: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md },
  linhaDaPesquisa: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  caixaDaPesquisa: { flex: 1 },
});
