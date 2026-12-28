import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { Image } from 'expo-image';
import { LinearGradient } from '../components/LinearGradient';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addTracksToPlaylist, createPlaylist } from '../api/playlists';
import { fetchYouTubePlaylistById } from '../api/youtube';
import { AlvoDoVoo, LinhaEmCascata, useVoltarDaPagina } from '../components/PaginaDoQuadrado';
import { BolaDeVidro, LADO_DE_CIMA } from '../components/BotoesDeVidro';
import { BotaoDeSeda } from '../components/Seda';
import { PlayDeMetal } from '../components/PlayDeMetal';
import { ShareFriendSheet } from '../components/ShareFriendSheet';
import { SkeletonDeFaixas } from '../components/Skeleton';
import { TrackActionsSheet } from '../components/TrackActionsSheet';
import { TrackRow } from '../components/TrackRow';
import { useCorDoAmbiente } from '../hooks/useCorDoAmbiente';
import { EmptyState } from '../components/EmptyState';
import { FalhaAoCarregar } from '../components/FalhaAoCarregar';
import { useOfflineMode } from '../hooks/useOfflineMode';
import { displayArtist, eListaDeUploads, extractArtist } from '../lib/artistName';
import { avisarErro, avisarFeito } from '../lib/avisoDeRemocao';
import { FRASES_DOS_ALBUNS, tituloDoDisco } from '../lib/albunsGuardados';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { textoDasReproducoes } from '../lib/ordemDoArtista';
import type { OrigemDaFila } from '../lib/origemDaFila';
import { hapticNotification, hapticSelection } from '../lib/haptics';
import { menuDaPaginaDoAlbum, type AcaoDoLancamento } from '../lib/menuDoLancamento';
import { alternarAlbumGuardado, useAlbumGuardado } from '../state/albunsGuardados';
import { usePlayer } from '../state/player';
import { useTheme } from '../state/theme';
import { colors, radii, spacing, type } from '../theme';
import type { Track } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Album'>;
export type ParametrosDoAlbum = {
  id: string;
  titulo: string;
  capa?: string | null;
  artista?: string | null;
  ano?: string | null;
  tipo?: string | null;
  voo?: string;
};

const LADO_DO_PLAY = 60;

/** "Album · Lua Vale · 2026 · 11 songs": o que se sabe, pela ordem do disco. */
export function linhaDoAlbum(p: { tipo?: string | null; artista?: string | null; ano?: string | null }, musicas: number | null): string {
  return [p.tipo || 'Album', p.artista, p.ano, musicas === null ? null : `${musicas} ${musicas === 1 ? 'song' : 'songs'}`].filter(Boolean).join(' · ');
}

/**
 * Um álbum numa página (26/11, item 15 do plano de melhorias,
 * `docs/maquetes-da-lista-2026-11-25.html#m15`). Era uma folha por cima da Home
 * (a `YtPlaylistRecommendationSheet`, que fica para as playlists partilhadas e as
 * recomendações). Abre pelo quadrado como uma playlist: a capa voa para o topo
 * (`AlvoDoVoo`), as músicas entram em cascata (`LinhaEmCascata`), e o voltar
 * encolhe-a até ao cartão. A cor da capa lava o topo.
 */
export function AlbumScreen({ route }: Props) {
  const p = route.params;
  const insets = useSafeAreaInsets();
  const { width, height: alturaDoEcra } = useWindowDimensions();
  const voltar = useVoltarDaPagina();
  // A1 (28/11, análise do iPhone): com o leitor aberto por cima, esta página não
  // se vê, por isso fica no destino da cor (um redesenho por música) em vez de
  // redesenhar nos 10 passos da passagem, a meio do Eclipse.
  const theme = useTheme((s) => (usePlayer.getState().expanded ? s.destino : s.theme));
  const tocarMusica = usePlayer((s) => s.tocarMusica);
  const [faixas, setFaixas] = useState<Track[] | null>(null);
  const [reproducoes, setReproducoes] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [titulo, setTitulo] = useState(() => tituloDoDisco(p.titulo));
  const [acao, setAcao] = useState<Track | null>(null);
  const [aGuardar, setAGuardar] = useState(false);
  const [aGuardarLista, setAGuardarLista] = useState(false);
  const [menu, setMenu] = useState(false);
  const [aPartilhar, setAPartilhar] = useState(false);
  const offline = useOfflineMode();
  const guardado = useAlbumGuardado(p.id);
  const cor = useCorDoAmbiente(p.capa ?? null);
  // O mesmo lado que a camada do voo prevê para o centro (\`alvoPrevisto\`).
  const lado = Math.min(240, Math.round(width * 0.52));

  // A leitura falhou (23/12, auditoria M5): era um aviso a passar e a página em branco.
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const tentarOutraVez = () => { hapticSelection(); setFalhou(false); setFaixas(null); setTentativa((n) => n + 1); };
  useEffect(() => {
    let vivo = true;
    fetchYouTubePlaylistById(p.id).then((res) => {
      if (!vivo) return;
      // O título de quem abriu (a pesquisa, a discografia) já é o limpo; o da
      // playlist do YouTube vem com o tipo à frente, "Album - Trilogy" (28/11, E3
      // da análise do iPhone), e ia também para a origem e para o "Save as playlist".
      if (res.title && !p.titulo) setTitulo(tituloDoDisco(res.title));
      // As reproduções de cada linha (9/12, feedback de utilizadores; a A de
      // docs/feedback-9-12-maquete.html): ao lado do artista, "2.4M plays".
      setReproducoes(new Map(res.items.flatMap((i) => {
        const texto = textoDasReproducoes(i.reproducoes);
        return texto ? [[i.videoId, texto] as const] : [];
      })));
      setFaixas(res.items.map((i) => ({
        source: 'youtube' as const, sourceId: i.videoId, title: i.title,
        artist: extractArtist(i.title, i.channel || null), album: null, artworkUrl: i.thumbnail, durationSeconds: i.durationSeconds ?? null,
      })));
    }).catch(() => {
      if (!vivo) return;
      setFalhou(true);
      setFaixas([]);
    });
    return () => { vivo = false; };
  }, [p.id, tentativa]);

  const origem: OrigemDaFila = useMemo(() => ({ tipo: 'album', nome: titulo, id: p.id, capa: p.capa }), [titulo, p.id, p.capa]);
  // Um canal (1/12, o B2: os uploads dele que parecem música) não tem "o artista":
  // cada música é de quem é. E não se guarda como um álbum.
  const eCanal = eListaDeUploads(p.id);
  const artista = eCanal ? null : p.artista ?? (faixas?.[0] ? displayArtist(faixas[0]) : null);

  const tocar = (aleatorio: boolean) => {
    if (!faixas?.length) return;
    void usePlayer.getState().tocarLista(faixas, aleatorio, false, origem);
  };
  const alternarGuardado = async () => {
    if (aGuardar) return;
    setAGuardar(true);
    try {
      const feito = await alternarAlbumGuardado(
        { id: p.id, title: titulo, artworkUrl: p.capa ?? null, tipo: p.tipo ?? 'Album', ano: p.ano ?? null }, artista);
      hapticNotification();
      avisarFeito(feito === 'guardado' ? FRASES_DOS_ALBUNS.feitoGuardar : FRASES_DOS_ALBUNS.feitoTirar, titulo);
    } catch (e) {
      avisarErro(mensagemDeErro(e, "Couldn't update your library."));
    } finally {
      setAGuardar(false);
    }
  };
  const guardarComoPlaylist = async () => {
    if (!faixas?.length || aGuardarLista) return;
    setAGuardarLista(true);
    try {
      const pl = await createPlaylist(titulo);
      await addTracksToPlaylist(pl.id, faixas);
      hapticNotification();
      avisarFeito(`Saved "${titulo}"`, `${faixas.length} ${faixas.length === 1 ? 'song' : 'songs'}`);
    } catch (e) {
      avisarErro(mensagemDeErro(e, "Couldn't save playlist."));
    } finally {
      setAGuardarLista(false);
    }
  };

  const fazer = (id: AcaoDoLancamento) => {
    if (!faixas?.length) return;
    if (id === 'guardar') void guardarComoPlaylist();
    else if (id === 'partilhar') setAPartilhar(true);
    else if (id === 'fila') {
      usePlayer.getState().addManyToQueue(faixas);
      hapticNotification();
      avisarFeito('Added to queue', `${faixas.length} ${faixas.length === 1 ? 'song' : 'songs'}`);
    }
  };

  // A barra de cima (28/11, E2 da análise do iPhone): a página não tinha nenhuma,
  // e ao rolar as faixas passavam por baixo da hora e por trás do voltar e do "+".
  // Como a da playlist: opaca, com o nome ao centro, e aparece quando o título
  // grande passa por baixo dela. O fundo é o da página (o preto e o degradê da
  // cor), do tamanho do ecrã, para não se ver a junção.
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

  const cabecalho = (
    <View style={[styles.topo, { paddingTop: insets.top + 60 }]}>
      <AlvoDoVoo style={[styles.capa, { width: lado, height: lado }]}>
        {p.capa ? <Image source={{ uri: p.capa }} style={StyleSheet.absoluteFill} contentFit="cover" /> : (
          <View style={[StyleSheet.absoluteFill, styles.semCapa]}><Ionicons name="disc-outline" size={lado / 3} color={colors.textTertiary} /></View>
        )}
      </AlvoDoVoo>
      <Text numberOfLines={2} style={styles.titulo}
        onLayout={(e) => setFimDoTitulo(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>{titulo}</Text>
      <Text numberOfLines={1} style={[type.caption, styles.meta]}>{linhaDoAlbum({ ...p, artista }, faixas && !falhou ? faixas.length : null)}</Text>
      <View style={styles.accoes}>
        {/* Um canal não se guarda: sem coração, o Play e o Shuffle ficam os dois ao centro
            (22/12; no lugar dele ficava um círculo vazio, que parecia um botão estragado). */}
        {!eCanal ? <BotaoDeSeda tamanho={22} icone={guardado ? 'heart' : 'heart-outline'} ligado={guardado}
          onPress={() => void alternarGuardado()} label={guardado ? FRASES_DOS_ALBUNS.guardado : FRASES_DOS_ALBUNS.guardar} /> : null}
        <PlayDeMetal lado={LADO_DO_PLAY} label={`Play ${titulo}`} onPress={() => tocar(false)} desligado={!faixas?.length} ocupado={!faixas} />
        {/* Baralhar e tocar faz som: o disco de metal, com o detente (fase 7, 20/12). */}
        <PlayDeMetal lado={48} icone="shuffle" label="Shuffle" onPress={() => tocar(true)} desligado={!faixas?.length} hitSlop={10} />
      </View>
    </View>
  );

  return (
    <View style={styles.pagina}>
      {cor ? <LinearGradient colors={[cor, colors.bg]} locations={[0, 0.55]} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} pointerEvents="none" /> : null}
      <Animated.FlatList
        data={faixas ?? []}
        keyExtractor={(t, i) => `${t.sourceId}:${i}`}
        ListHeaderComponent={cabecalho}
        onScroll={aoRolar}
        scrollEventThrottle={16}
        ListEmptyComponent={faixas === null ? <SkeletonDeFaixas linhas={6} />
          : falhou ? <FalhaAoCarregar titulo="Couldn't load this album" frase="Check your connection and try again." aoTentar={tentarOutraVez} />
          : <EmptyState icon="disc-outline" title="Nothing to play here" subtitle="This album has no songs you can play." />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 140 }}
        renderItem={({ item, index }) => (
          <LinhaEmCascata indice={index}>
            <TrackRow track={item} acompanharATocar contextLabel={reproducoes.get(item.sourceId)}
              onPress={() => tocarMusica(item, faixas ?? [], true, undefined, origem)} onAction={setAcao} />
          </LinhaEmCascata>
        )}
      />
      <Animated.View pointerEvents="none" style={[styles.barra, { height: alturaDaBarra, opacity: barraAparece }]}>
        <View style={[styles.fundoDaBarra, { height: alturaDoEcra }]}>
          {cor ? <LinearGradient colors={[cor, colors.bg]} locations={[0, 0.55]} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} /> : null}
        </View>
        <Text numberOfLines={1} style={[styles.tituloDaBarra, { top: insets.top + 8 }]}>{titulo}</Text>
        <View style={styles.fioDaBarra} />
      </Animated.View>
      <View style={[styles.canto, { left: spacing.lg, top: insets.top + 8 }]}>
        <BolaDeVidro claro seleciona={false} lado={LADO_DE_CIMA} tamanho={20} icone="chevron-back" label="Back" onPress={voltar} />
      </View>
      {/* O ••• (22/12, o "Depois" de docs/botoes-premium-maquete.html): era um "+", que ao
          lado do coração parecia "guardar o álbum" e criava uma playlist. */}
      <View style={[styles.canto, { right: spacing.lg, top: insets.top + 8 }]}>
        <BolaDeVidro claro seleciona={false} lado={LADO_DE_CIMA} tamanho={20} icone="ellipsis-horizontal" label="More options"
          desligado={!faixas?.length} onPress={() => { hapticSelection(); setMenu(true); }} />
      </View>
      <TrackActionsSheet visible={menu} track={null} onClose={() => setMenu(false)}
        cabecalho={{ titulo, capas: p.capa ? [p.capa] : [] }}
        actions={menuDaPaginaDoAlbum({ canal: eCanal, semRede: offline }).map((a) => ({
          icon: a.icone as keyof typeof Ionicons.glyphMap, label: a.rotulo, motivo: a.motivo, inicioDeGrupo: a.inicioDeGrupo, onPress: () => fazer(a.id),
        }))} />
      <ShareFriendSheet visible={aPartilhar} itemType="album" onClose={() => setAPartilhar(false)}
        item={aPartilhar ? { id: p.id, titulo, artista, capa: p.capa ?? null, tipo: p.tipo ?? 'Album', ano: p.ano ?? null } : null} />
      <TrackActionsSheet visible={!!acao} track={acao} origem={origem} onClose={() => setAcao(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  pagina: { flex: 1, backgroundColor: colors.bg },
  topo: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, gap: spacing.sm },
  capa: { borderRadius: radii.md, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface,
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 12 } },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  titulo: { ...type.title, textAlign: 'center', marginTop: spacing.md },
  meta: { textAlign: 'center' },
  accoes: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl, marginTop: spacing.sm },
  barra: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  fundoDaBarra: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
  tituloDaBarra: { ...type.body, position: 'absolute', left: 64, right: 64, height: 36, lineHeight: 36, textAlign: 'center', fontWeight: '600' },
  fioDaBarra: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.08)' },
  canto: { position: 'absolute' },
});
