import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getLibrary } from '../api/library';
import { faixasEmCache, lerFaixas, ouvirFaixas } from '../lib/cacheDaBiblioteca';
import { chaveDeArtista } from '../lib/artistName';
import { cartoesDosArtistas, gruposDaBiblioteca } from '../state/gruposDaBiblioteca';
import { garantirCatalogo } from '../state/catalogoDeFaixas';
import { useCatalogoAssente } from '../hooks/useCatalogoAssente';
import { medirRolagem } from '../state/medicaoDaRolagem';
import { ordenarArtistas } from '../lib/ordenacao';
import { getTopArtists } from '../api/plays';
import { correspondeAPesquisa } from '../lib/searchText';
import { getOrdemDosArtistas, getVistaDosArtistas, setOrdemDosArtistas, setVistaDosArtistas, type OrdemDosArtistas, type VistaDosArtistas } from '../lib/prefs';
import { EmptyState } from '../components/EmptyState';
import type { CabecalhoQueEncolhe } from '../components/Screen';
import { SkeletonDeArtistas } from '../components/Skeleton';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { colors, MINI_PLAYER_HEIGHT, spacing, type } from '../theme';
import { hapticSelection } from '../lib/haptics';
import { useArtistasFavoritos } from '../state/artistasFavoritos';
import { entrarPeloQuadrado } from '../state/vooDoQuadrado';
import { ArtistFavoritesSyncStatus } from '../components/ArtistFavoritesSyncStatus';
import { useAuth } from '../state/auth';
import { useTheme } from '../state/theme';
import { useNovosLancamentos } from '../state/novosLancamentos';
import type { Track } from '../types';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { useFotoDoArtista } from '../hooks/useVizinhancaDoArtista';
import { focoDe, useFotoEscolhida } from '../state/fotosDosArtistas';
import { fotoNoTamanho } from '../lib/catalogo';
import { useAlturaDosSeparadores } from '../state/doca';
import { useProcurarEmTudo } from '../hooks/useProcurarEmTudo';
import { FRASES_DOS_ESTADOS } from '../lib/frasesDosEstados';
import { SeletorDeTexto } from '../components/SeletorDeTexto';

interface ArtistGroup { name: string; chave: string; artworkUrl: string | null; count: number }

/**
 * A imagem de um artista nos Artists (23/10): a foto do catálogo, a MESMA da
 * página dele ("as imagens continuam diferentes de fora para dentro"); sem
 * ela, a capa de uma música dele. `aoSaber` diz à grelha qual se está a ver,
 * para a página abrir com ela.
 */
function ImagemDoArtista({ nome, capa, lado, aoSaber }: { nome: string; capa: string | null; lado: number; aoSaber: (imagem: string | null) => void }) {
  const foto = useFotoDoArtista(nome);
  const imagem = foto ?? capa;
  const escolhida = useFotoEscolhida(nome);
  useEffect(() => { aoSaber(imagem); }, [imagem, aoSaber]);
  const uri = foto ? fotoNoTamanho(foto, 250) : capa ? capaParaLista(capa) : null;
  // O contorno (29/11, o João: "o Drake aparece cortado em cima"): a foto dele tem o
  // cabelo encostado ao topo, quase preto, e no fundo escuro a borda do círculo
  // desaparecia ali -- parecia cortado a direito. Um fio claro por cima faz o círculo
  // ler-se sempre inteiro, seja qual for a foto.
  return uri ? <View style={{ width: lado, height: lado }}>
      <Image source={{ uri }} contentFit="cover" transition={200} contentPosition={escolhida ? { left: focoDe(escolhida), top: '50%' } : undefined}
        style={{ width: lado, height: lado, borderRadius: lado / 2, backgroundColor: colors.surfaceHigh }} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.contorno, { borderRadius: lado / 2 }]} />
    </View>
    : <View style={[styles.fallback, { width: lado, height: lado, borderRadius: lado / 2 }]}><Ionicons name="person" size={30} color={colors.textTertiary} /></View>;
}

const medirOsArtistas = () => medirRolagem('Artists');

/**
 * Os artistas da Library (8/12, `docs/sem-artists-maquete.html`): eram um separador
 * (a grelha de fotos grandes e o "On repeat"), que passou a ser o Discover. Aqui
 * são uma lista, com a foto redonda, o coração dos favoritos, All · Favourites e a
 * ordem A–Z ou Most played. Um artista abre como antes: pela pesquisa da Home, por
 * um nome numa música, ou por aqui.
 */
export function ArtistasDaBiblioteca({ cab, topo, procura, aoContar }: {
  cab: CabecalhoQueEncolhe;
  topo: React.RefObject<any>;
  procura: string;
  aoContar: (n: number) => void;
}) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const procurarEmTudo = useProcurarEmTudo();
  const insets = useSafeAreaInsets();
  // A barra dos separadores MEDIDA (auditoria 1.3), não um 49 à mão.
  const separadores = useAlturaDosSeparadores();
  const userId = useAuth(s => s.session?.user.id);
  // O que o arranque já aqueceu (`hooks/useAquecerSeccoes.ts`): com a biblioteca
  // na mão, os artistas abrem desenhados em vez de mostrarem o esqueleto para
  // desenhar, um segundo depois, a mesma lista de sempre.
  const aquecidas = faixasEmCache(getLibrary);
  const [tracks, setTracks] = useState<Track[]>(aquecidas ?? []);
  const [loading, setLoading] = useState(!aquecidas);
  const [ranking, setRanking] = useState<Map<string, number>>(new Map());
  const [order, setOrder] = useState<OrdemDosArtistas>('played_most');
  const choseOrder = useRef(false);
  // Todos ou só os favoritos (7/12): "a new tab for favorited artists".
  const [vista, setVista] = useState<VistaDosArtistas>('todos');
  const escolheuVista = useRef(false);
  useEffect(() => {
    let alive = true;
    void getOrdemDosArtistas().then(v => { if (alive && !choseOrder.current) setOrder(v); }).catch(() => {});
    void getVistaDosArtistas().then(v => { if (alive && !escolheuVista.current) setVista(v); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  // O ranking vive FORA do foco: é uma RPC. A ordem de quem se ouve não muda
  // entre duas visitas à mesma página; a biblioteca muda, e é essa que recarrega.
  useEffect(() => {
    let alive = true;
    if (!userId) { setRanking(new Map()); return; }
    void getTopArtists(200).then(tops => {
      if (alive) setRanking(new Map(tops.filter(a => a.plays > 0).map((a, i) => [chaveDeArtista(a.name), i])));
    }).catch(() => {});
    return () => { alive = false; };
  }, [userId]);
  useFocusEffect(useCallback(() => {
    let alive = true;
    if (!userId) { setTracks([]); setLoading(false); return; }
    // Pela cache: a biblioteca muda quando ELE a muda, e até lá duas visitas
    // seguidas não são duas consultas ao Supabase.
    void lerFaixas(getLibrary).then(items => {
      if (!alive) return;
      setTracks(items); void garantirCatalogo(items);
    }).catch(() => {}).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [userId]));
  // O que o aquecimento traz com a página já montada: pinta-se logo.
  useEffect(() => ouvirFaixas((leitor, items) => {
    if (leitor !== getLibrary || !userId) return;
    setTracks(items); setLoading(false); void garantirCatalogo(items);
  }), [userId]);
  const catalogVersion = useCatalogoAssente();
  const favoritos = useArtistasFavoritos(s => s.chaves);
  const alternarFavorito = useArtistasFavoritos(s => s.alternar);
  useEffect(() => { void useArtistasFavoritos.getState().carregar(); }, []);
  const artists = useMemo<ArtistGroup[]>(() => {
    // A versão invalida a projeção quando o catálogo confirma metadados.
    void catalogVersion;
    // Sem quem só aparece como convidado ("(feat. X)"), a não ser que seja favorito (7/12).
    return ordenarArtistas(cartoesDosArtistas(gruposDaBiblioteca(tracks), favoritos), ranking, favoritos).map(g => ({
      name: g.nome, chave: g.chave,
      artworkUrl: g.faixas.find(t => t.artworkUrl)?.artworkUrl ?? null, count: g.faixas.length,
    }));
  }, [tracks, catalogVersion, ranking, favoritos]);
  useEffect(() => { aoContar(artists.length); }, [artists.length, aoContar]);
  // Memorizado: sem isto, cada tecla da pesquisa varria os 753 artistas outra vez.
  const filtered = useMemo(() => {
    const found = artists.filter(a => (vista === 'todos' || favoritos.has(a.chave)) && correspondeAPesquisa(procura.trim(), a.name));
    if (order !== 'az') return found;
    // Alfabético continua a pôr os favoritos primeiro: favoritar é para os ter
    // à mão, e uma ordem que os ignorasse desfazia o gesto.
    return [...found].sort((a, b) => {
      const fa = favoritos.has(a.chave) ? 0 : 1;
      const fb = favoritos.has(b.chave) ? 0 : 1;
      return fa !== fb ? fa - fb : a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
  }, [artists, procura, order, favoritos, vista]);
  // A cor da capa, como o resto dos corações (3/10).
  const corDoTema = useTheme((s) => s.destinoPorTras.color);
  // Um lançamento novo que ainda não se foi ver (10/10, state/novosLancamentos.ts).
  const comNovidade = useNovosLancamentos((s) => s.comNovidade);
  // A imagem que cada linha está a mostrar: a página do artista abre com ela.
  const imagens = useRef(new Map<string, string | null>()).current;
  // O círculo de cada linha: a página do artista abre a partir dele (24/11, entrar pelo quadrado).
  const circulos = useRef(new Map<string, View | null>()).current;
  const renderArtist = (artist: ArtistGroup) => {
    const novidade = comNovidade.has(artist.chave);
    const favorito = favoritos.has(artist.chave);
    return <Pressable accessibilityRole="button" accessibilityLabel={`${artist.name}, ${artist.count} songs${novidade ? ', new release' : ''}`}
      accessibilityActions={[{ name: 'favorito', label: favorito ? 'Unfavourite' : 'Favourite' }]}
      onAccessibilityAction={() => alternarFavorito(artist.chave)}
      onPress={() => {
        const capa = imagens.get(artist.chave) ?? artist.artworkUrl;
        entrarPeloQuadrado(circulos.get(artist.chave) ?? null, {
          forma: 'circulo', capas: [capa], destino: 'larga',
          navegar: (voo) => navigation.navigate('LibraryGroup', { type: 'artist', name: artist.name, capa, ...(voo ? { voo } : {}) }),
        });
      }}
      style={({ pressed }) => [styles.linha, pressed && { opacity: 0.6 }]}>
      <View ref={(v) => { circulos.set(artist.chave, v); }} collapsable={false}>
        <ImagemDoArtista nome={artist.name} capa={artist.artworkUrl} lado={LADO_DA_FOTO} aoSaber={(imagem) => { imagens.set(artist.chave, imagem); }} />
        {novidade && <View pointerEvents="none" style={[styles.pontoNovo, { backgroundColor: corDoTema }]} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={styles.name}>{artist.name}</Text>
        <Text numberOfLines={1} style={type.caption}>{artist.count} {artist.count === 1 ? 'song' : 'songs'}</Text>
      </View>
      {/* O MESMO coração das músicas (como no PC, 20/9): guardar é um gesto só em toda a app. */}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: favorito }}
        accessibilityLabel={favorito ? `Unfavourite ${artist.name}` : `Favourite ${artist.name}`}
        hitSlop={10}
        onPress={() => { hapticSelection(); alternarFavorito(artist.chave); }}
        style={styles.coracao}>
        <Ionicons name={favorito ? 'heart' : 'heart-outline'} size={20} color={favorito ? corDoTema : colors.textTertiary} />
      </Pressable>
    </Pressable>;
  };
  const fundo = separadores + insets.bottom + MINI_PLAYER_HEIGHT + 32;
  if (loading) return <View style={{ paddingTop: cab.espaco, paddingHorizontal: spacing.xl }}><SkeletonDeArtistas /></View>;
  if (!artists.length) return <View style={{ flex: 1, paddingTop: cab.espaco }}><EmptyState icon="mic-outline" title="No artists yet"
    subtitle="Save songs to your library and their artists show up here." /></View>;
  return <Animated.FlatList ref={topo} data={filtered} onScroll={cab.onScroll} onScrollBeginDrag={medirOsArtistas} scrollEventThrottle={cab.scrollEventThrottle}
    scrollIndicatorInsets={{ top: cab.espaco }} keyExtractor={a => chaveDeArtista(a.name)}
    keyboardShouldPersistTaps="handled" initialNumToRender={15} windowSize={7}
    contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingTop: cab.espaco + spacing.sm, paddingBottom: fundo }}
    ListHeaderComponent={<>
      <ArtistFavoritesSyncStatus />
      <View style={styles.orderRow}>
        {/* Todos ou só os favoritos (7/12) e a ordem, texto com a linha de luz (28/11, E6). */}
        <SeletorDeTexto tamanho="pequeno" rotulo="Show"
          opcoes={[{ id: 'todos', label: 'All' }, { id: 'favoritos', label: 'Favourites' }] as const}
          valor={vista} aoEscolher={(v) => { escolheuVista.current = true; setVista(v); void setVistaDosArtistas(v).catch(() => {}); }} />
        <SeletorDeTexto tamanho="pequeno" rotulo="Sort"
          opcoes={[{ id: 'az', label: 'A–Z', acessivel: 'A to Z' }, { id: 'played_most', label: 'Most played' }] as const}
          valor={order} aoEscolher={(value) => { choseOrder.current = true; setOrder(value); void setOrdemDosArtistas(value).catch(() => {}); }} />
      </View>
    </>}
    ListEmptyComponent={vista === 'favoritos' && !procura.trim()
      ? <EmptyState icon="heart-outline" title="No favourite artists yet" subtitle="Tap the heart on an artist to keep them here." />
      : <EmptyState icon="search-outline" title={FRASES_DOS_ESTADOS.semCorrespondencias.titulo} subtitle={FRASES_DOS_ESTADOS.semCorrespondencias.corpo(procura, 'artists')} acoes={procurarEmTudo(procura)} />}
    renderItem={({ item }) => renderArtist(item)} />;
}
/** O lado da foto redonda de cada linha. */
const LADO_DA_FOTO = 52;
const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 7 },
  /** O fio à volta da foto de um artista: a borda do círculo vê-se mesmo numa foto escura no topo. */
  contorno: { borderWidth: 1, borderColor: colors.borderStrong },
  /** Um lançamento novo por ver: o ponto no canto da foto. */
  pontoNovo: {
    position: 'absolute', top: 0, left: 0, width: 13, height: 13, borderRadius: 6.5, borderWidth: 2, borderColor: colors.bg,
  },
  coracao: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  name: { ...type.body, fontSize: 15, fontWeight: '600' },
  fallback: { backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  orderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: spacing.sm, minHeight: 44 },
});
