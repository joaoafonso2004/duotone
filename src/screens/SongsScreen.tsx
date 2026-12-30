import { useOfflineMode } from '../hooks/useOfflineMode';
import { ListaAnimada } from '../components/ListaAnimada';
import { OfflineNotice } from '../components/OfflineNotice';
import { useAuth } from '../state/auth';
import { isAudioCached,useAudioCache } from '../lib/youtubeCache';
import { readLikedSongsCache } from '../lib/likedSongsCache';
import { esquecerBiblioteca, faixasEmCache, lerFaixas, ouvirFaixas } from '../lib/cacheDaBiblioteca';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { prepararCampos, prepararTexto, textoContem } from '../lib/searchText';
import { useFocusEffect, useNavigation, useScrollToTop } from '@react-navigation/native';
import { useDestinos } from '../navigation/destinos';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getLikedSongs, reporGuardadas, tirarDasGuardadas } from '../api/library';
import { avisarRemocao, contarMusicas, avisarErro } from '../lib/avisoDeRemocao';
import { BarraDasEscolhidas } from '../components/BarraDasEscolhidas';
import { AddToPlaylistSheet } from '../components/AddToPlaylistSheet';
import { EmptyState } from '../components/EmptyState';
import { PrimeiroPasso } from '../components/PrimeiroPasso';
import { PillButton } from '../components/PillButton';
import { ordenarFaixas } from '../lib/ordenacao';
import { moverNoRascunho, type Rascunho } from '../lib/edicaoDaPlaylist';
import { chaveDaOrdem, chavesComNoTopo, porOrdemPropria } from '../lib/ordemPropria';
import { getOrdemDasGostadas, setOrdemDasGostadas } from '../lib/prefs';
import { arrumarGostadas, carregarOrdemDasGostadas, useOrdemDasGostadas } from '../state/ordemDasGostadas';
import { pedirFluidez } from '../state/fluidez';
import { ListaDeArrumar } from '../components/ListaDeArrumar';
import { useSemSalto } from '../components/Revelar';
import { Screen, useCabecalhoQueEncolhe } from '../components/Screen';
import { SkeletonDeFaixas } from '../components/Skeleton';
import { TrackActionsSheet } from '../components/TrackActionsSheet';
import { TrackRow } from '../components/TrackRow';
import { Input } from '../components/Input';
import { useSaved } from '../state/saved';
import { hapticNotification, hapticSelection } from '../lib/haptics';
import { usePlayer } from '../state/player';
import { BolaDeVidro } from '../components/BotoesDeVidro';
import { BotaoDeShuffle } from '../components/Seda';
import { raioDaBarra } from '../components/DiscoDeMetal';
import { PilulaDeMetal } from '../components/PlayDeMetal';
import { SeletorDeTexto } from '../components/SeletorDeTexto';
import { useTheme } from '../state/theme';
import { colors, MINI_PLAYER_HEIGHT, radii, spacing, type } from '../theme';
import type { Track } from '../types';
import { useAlturaDosSeparadores } from '../state/doca';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { useProcurarEmTudo } from '../hooks/useProcurarEmTudo';
import { FRASES_DOS_ESTADOS } from '../lib/frasesDosEstados';
import { useAparencia } from '../state/aparencia';
import { alturaDaLinha } from '../lib/aparencia';
import { medirRolagem } from '../state/medicaoDaRolagem';

const medirAsSongs = () => medirRolagem('Songs');

const chaveDaLinha = (t: Track) => t.id ?? `${t.source}:${t.sourceId}`;

/** De onde vem a lista (o "Jump back in" da Home, lib/recentes.ts). */
const ORIGEM_GUARDADAS = { tipo: 'guardadas', nome: 'Liked Songs' } as const;

type Ordem = 'recent' | 'az' | 'custom';

/**
 * O "Edit" do Custom (30/12). Fica no sítio e só acende e apaga: um lugar a abrir
 * animava o mesmo desenho em que a lista muda de ordem.
 */
function BotaoDeArrumar({ visivel, desligado, onPress }: { visivel: boolean; desligado: boolean; onPress: () => void }) {
  const luz = useRef(new Animated.Value(visivel ? 1 : 0)).current;
  useEffect(() => {
    pedirFluidez(250);
    const a = Animated.timing(luz, { toValue: visivel ? 1 : 0, duration: 180, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [visivel, luz]);
  return (
    <Animated.View pointerEvents={visivel ? 'auto' : 'none'} style={{ opacity: luz }}
      accessibilityElementsHidden={!visivel} importantForAccessibility={visivel ? 'auto' : 'no-hide-descendants'}>
      <Pressable hitSlop={{ top: 7, bottom: 7, left: 4, right: 0 }} accessibilityRole="button" accessibilityLabel="Edit order"
        accessibilityState={{ disabled: desligado }} disabled={desligado} onPress={onPress}
        style={[styles.selectButton, desligado && { opacity: 0.4 }]}>
        <Text style={styles.selectButtonText}>Edit</Text>
      </Pressable>
    </Animated.View>
  );
}

export function SongsScreen() {
  // Tocar no separador onde ja se esta volta ao topo (3/10, como no iOS).
  const topo = useRef<any>(null);
  useScrollToTop(topo);
  const insets = useSafeAreaInsets();
  // A barra dos separadores MEDIDA (auditoria 1.3), não um 49 à mão.
  const separadores = useAlturaDosSeparadores();
  const navigation = useNavigation<any>();
  const { irPara } = useDestinos();
  const procurarEmTudo = useProcurarEmTudo();
  
  // Tocar numa música: com "Start Radio from a song" é o Radio (ver `tocarMusica`).
  const tocarMusica = usePlayer((s) => s.tocarMusica);
  const tocarLista = usePlayer((s) => s.tocarLista);
  const inteligente = usePlayer((s) => s.shuffleInteligente);
  const ligado = usePlayer((s) => s.shuffle);
  const alternarShuffle = usePlayer((s) => s.toggleShuffle);

  const offline=useOfflineMode();
  const userId=useAuth(s=>s.session?.user.id??s.offlineUserId);
  const cacheVersion=useAudioCache(s=>s.revision);
  const [loadError,setLoadError]=useState('');
  const generation=useRef(0);
  const [allTracks, setTracks] = useState<Track[]>([]);
  const tracks=useMemo(()=>offline?allTracks.filter(t=>(t.source==='youtube'||t.source==='local')&&isAudioCached(t.sourceId)):allTracks,[allTracks,offline,cacheVersion]);
  const [loading, setLoading] = useState(true);
  const [actionTrack, setActionTrack] = useState<Track | null>(null);
  
  // Selection states
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [playlistMultipleOpen, setPlaylistMultipleOpen] = useState(false);

  // Search & Theme states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  // A1 (28/11, análise do iPhone): com o leitor aberto por cima, esta página não
  // se vê, por isso fica no destino da cor (um redesenho por música) em vez de
  // redesenhar nos 10 passos da passagem, a meio do Eclipse.
  const theme = useTheme((s) => (usePlayer.getState().expanded ? s.destino : s.theme));

  // Sorting state -- fica guardada (9/10): voltava sempre a "Recent". A
  // preferência é a mesma do PC, que tem mais ordens; aqui só "A–Z" e "Custom" são outras.
  const [escolhida, setSortByLocal] = useState<Ordem>('recent');
  useEffect(() => {
    let vivo = true;
    void getOrdemDasGostadas().then((v) => { if (vivo) setSortByLocal(v === 'title' ? 'az' : v === 'custom' ? 'custom' : 'recent'); });
    return () => { vivo = false; };
  }, []);
  const setSortBy = (v: Ordem) => { setSortByLocal(v); void setOrdemDasGostadas(v === 'az' ? 'title' : v); };
  // A ordem da pessoa (30/12). Sem a tabela na base não aparece, e quem a tinha fica no Recent.
  const comCustom = useOrdemDasGostadas((s) => s.disponivel && s.dono === userId);
  const chavesDaOrdem = useOrdemDasGostadas((s) => s.chaves);
  useSemSalto(comCustom);
  const sortBy: Ordem = escolhida === 'custom' && !comCustom ? 'recent' : escolhida;
  useFocusEffect(useCallback(() => {
    if (userId) void carregarOrdemDasGostadas({ emUso: escolhida === 'custom' });
  }, [userId, escolhida]));
  /** A arrumar: a lista como vai ficando, até ao Save. */
  const [rascunho, setRascunho] = useState<Rascunho<Track> | null>(null);
  const rascunhoDeOrigem = useRef<Track[] | null>(null);
  const [aGuardarOrdem, setAGuardarOrdem] = useState(false);

  const load = useCallback(async () => {
    const run=++generation.current;
    setLoadError('');
    if(!userId){setTracks([]);setLoading(false);return;}
    // O que o arranque aqueceu, se estiver quente: pinta SEM esperar sequer
    // pelo disco. Ver `hooks/useAquecerSeccoes.ts`.
    const aquecidas=faixasEmCache(getLikedSongs);
    if(aquecidas){setTracks(aquecidas);setLoading(false);}
    else {
      // Senão o ficheiro: é local, sobrevive a fechar a app e serve offline,
      // que a memória não faz.
      const cached=await readLikedSongsCache(userId);
      if(run!==generation.current)return;
      setTracks(cached);setLoading(false);
    }
    if(offline)return;
    try {
      // Pela cache partilhada: duas visitas seguidas ao separador deixam de ser
      // duas consultas. Gostar de uma música limpa-a (ver `markSaved`), por
      // isso isto nunca mostra uma lista velha.
      const result=await lerFaixas(getLikedSongs);
      if(run===generation.current)setTracks(result);
    }catch{
      if(run===generation.current)setLoadError("Couldn't refresh your liked songs. Your last saved list is shown.");
    }
  },[offline,userId]);
  useFocusEffect(useCallback(()=>{void load();return()=>{generation.current++;};},[load]));
  // O que o aquecimento traz com o separador já montado: pinta-se logo.
  useEffect(()=>ouvirFaixas((leitor,items)=>{
    if(leitor!==getLikedSongs||!userId)return;
    setTracks(items);setLoading(false);
  }),[userId]);
  useEffect(()=>{if(offline){setSelectMode(false);setSelectedIds(new Set());setPlaylistMultipleOpen(false);}},[offline]);

  const acabarDeEscolher = useCallback(() => { setSelectMode(false); setSelectedIds(new Set()); }, []);
  const toggleSelection = useCallback((trackId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) {
        next.delete(trackId);
      } else {
        next.add(trackId);
      }
      return next;
    });
  }, []);

  // Sem "Tens a certeza?" (3/10): tira logo, e o aviso deixa desfazer. As
  // músicas voltam com a data de antes, ao mesmo sítio da lista.
  const doRemoveMultiple = async () => {
    const escolhidas = getSelectedTracksObjects().filter((t) => t.id);
    if (escolhidas.length === 0) return;
    const dbIds = escolhidas.map((t) => t.id as string);
    const saem = new Set(dbIds);
    // Saem da lista no toque; a verdade chega depois, e uma falha relê a lista.
    acabarDeEscolher();
    setTracks((atual) => atual.filter((t) => !t.id || !saem.has(t.id)));
    // A lista em memória também: a API só a esquece com várias, e ao tirar UMA o
    // `load` voltava a mostrá-la (24/12). O conjunto de "já guardadas" alimenta os
    // corações da pesquisa; sem o `refresh` ficavam acesos até reiniciar a app.
    const reler = () => { esquecerBiblioteca(); void useSaved.getState().refresh(); void load(); };
    try {
      const tiradas = await tirarDasGuardadas(dbIds);
      reler();
      avisarRemocao({
        texto: `Removed ${contarMusicas(tiradas.length)}`,
        detalhe: 'from Liked Songs',
        desfazer: async () => {
          await reporGuardadas(tiradas, escolhidas);
          reler();
        },
      });
    } catch (e: any) {
      reler();
      avisarErro(mensagemDeErro(e, "Couldn't remove songs."));
    }
  };

  const getSelectedTracksObjects = (): Track[] => {
    return tracks.filter((t) => {
      const id = t.id ?? `${t.source}:${t.sourceId}`;
      return selectedIds.has(id);
    });
  };

  // Todas, pela ordem escolhida: é a fila de quem toca numa música, mesmo com a lupa a
  // cortar a lista (28/12, o João: a música achada acabava e a app parava).
  const todasPorOrdem = useMemo(
    // A MESMA regra do PC: sem isto, `Ángel` e `angel` ordenavam em sítios
    // diferentes conforme a plataforma. Sem ordem, a da base (added_at desc).
    // Pelo título que se vê, e não pelo do upload (28/12): "Artista - X" ia parar à letra do artista.
    () => (sortBy === 'az' ? ordenarFaixas(tracks, 'title', { titulo: (t) => tituloDaFaixa(t) })
      : sortBy === 'custom' ? porOrdemPropria(tracks, chavesDaOrdem) : tracks),
    [tracks, sortBy, chavesDaOrdem],
  );

  const podeArrumar = sortBy === 'custom' && !selectMode && !searchQuery.trim() && todasPorOrdem.length > 1;
  const comecarAArrumar = () => {
    hapticSelection();
    setSearchOpen(false);
    // A lista volta ao topo, e o cabeçalho com ela.
    cab.repor();
    rascunhoDeOrigem.current = todasPorOrdem;
    setRascunho({ nome: '', faixas: todasPorOrdem, tiradas: [] });
  };
  const mexida = !!rascunho && rascunho.faixas.some((t, i) => t !== rascunhoDeOrigem.current?.[i]);
  const guardarArrumacao = async () => {
    if (!rascunho || !mexida) return;
    setAGuardarOrdem(true);
    try {
      await arrumarGostadas(rascunho.faixas.map(chaveDaOrdem));
      hapticNotification();
      setRascunho(null);
    } catch (e) {
      // Fica a arrumar, com o que já se fez, para se tentar outra vez.
      avisarErro(mensagemDeErro(e, "Couldn't save your order."));
    } finally { setAGuardarOrdem(false); }
  };
  const porNoTopo = (faixa: Track) => {
    const antes = chavesDaOrdem ?? [];
    void arrumarGostadas(chavesComNoTopo(todasPorOrdem, faixa)).then(() => {
      avisarRemocao({ tipo: 'feito', texto: 'Moved to the top.', luz: 'avancar', desfazer: () => arrumarGostadas(antes).catch(() => {}) });
    }).catch((e) => avisarErro(mensagemDeErro(e, "Couldn't move the song.")));
  };
  const agulha = useMemo(() => prepararTexto(searchQuery), [searchQuery]);
  // O texto de cada música, já sem acentos: uma vez por lista, e não por letra escrita.
  const comAgulha = useMemo(() => (searchOpen
    ? todasPorOrdem.map((faixa) => ({ faixa, texto: prepararCampos(faixa.title, tituloDaFaixa(faixa), displayArtist(faixa)) }))
    : []), [todasPorOrdem, searchOpen]);
  /** As que se veem: as que a lupa deixa, pela mesma ordem. */
  const sortedTracks = useMemo(() => {
    if (!agulha.bruto) return todasPorOrdem;
    // Sem acentos dos dois lados (23/12, auditoria M7): "Iris" não encontrava "Íris Amaro".
    return comAgulha.filter(({ texto }) => textoContem(texto, agulha)).map(({ faixa }) => faixa);
  }, [todasPorOrdem, agulha, comAgulha]);

  const bottomPad = separadores + insets.bottom + MINI_PLAYER_HEIGHT + (selectMode ? 80 : 32);
  const cab = useCabecalhoQueEncolhe();
  const conteudoDaLista = useMemo(() => ({ paddingBottom: bottomPad, paddingTop: cab.espaco }), [bottomPad, cab.espaco]);
  // As posições das linhas contam com o espaço do cabeçalho e com o Play/Shuffle
  // por cima delas: a virtualização mede a partir do topo do conteúdo.
  // A altura das linhas segue as listas compactas (10/10, personalização).
  const alturaDaFila = alturaDaLinha(useAparencia((s) => s.listas));
  // Todas as linhas têm a mesma altura: a Legend List sabe onde cada uma fica
  // sem as medir, e mede o cabeçalho ela própria (16/11).
  const alturaFixa = useCallback(() => alturaDaFila, [alturaDaFila]);

  // Estáveis (27/9): com o `React.memo` do TrackRow, uma linha só se redesenha
  // quando muda o que ela mostra. O `current` já não passa por aqui -- cada
  // linha sabe se é a que toca (`acompanharATocar`), e um skip deixou de
  // redesenhar a lista inteira.
  const aoTocarNaLinha = useCallback((item: Track) => {
    if (selectMode) toggleSelection(item.id ?? `${item.source}:${item.sourceId}`);
    else tocarMusica(item, todasPorOrdem, true, undefined, ORIGEM_GUARDADAS);
  }, [selectMode, toggleSelection, tocarMusica, todasPorOrdem]);
  const desenharLinha = useCallback(({ item }: { item: Track }) => (
    <TrackRow
      track={item}
      acompanharATocar={!selectMode}
      selectMode={selectMode}
      selected={selectedIds.has(item.id ?? `${item.source}:${item.sourceId}`)}
      onPress={aoTocarNaLinha}
      onAction={setActionTrack}
    />
  ), [selectMode, selectedIds, aoTocarNaLinha]);

  // O título encolhe ao rolar (3/10, variante B): o cabeçalho flutua por cima
  // da lista. A pesquisa fica presa por baixo da barra compacta; o Play/Shuffle
  // e os filtros rolam com as músicas, como no resto do iOS.
  // Falhou e não há lista nenhuma (nem a do disco): é "não consegui carregar",
  // e não "Nothing here yet" (16/10, auditoria 5). Com lista, fica ela e o aviso.
  const semLista = !!loadError && tracks.length === 0;
  const avisosDoTopo = (
    <>
      {offline&&<OfflineNotice compact/>}
      {!!loadError&&!semLista&&<Text accessibilityRole="alert" style={{color:colors.textSecondary,paddingHorizontal:spacing.xl,paddingBottom:12}}>{loadError}</Text>}
    </>
  );
  // A lupa que não achou nada (28/12, a 2B de `docs/auditoria-2026-12-28-maquete.html`): era uma
  // página em branco. O botão leva o que se escreveu para a pesquisa da Home.
  const procurado = searchQuery.trim();
  const semCorrespondencias = searchOpen && procurado ? (
    <EmptyState icon="search-outline" title={FRASES_DOS_ESTADOS.semCorrespondencias.titulo}
      subtitle={FRASES_DOS_ESTADOS.semCorrespondencias.corpo(procurado, 'songs')}
      acoes={procurarEmTudo(procurado)} />
  ) : null;
  const cabecalhoDaLista = (
    <View>
      {avisosDoTopo}
          {!selectMode && sortedTracks.length > 0 && (
            // O Play e o Shuffle a meias, à largura da lista (22/12, o João: "Liked Songs
            // faz o depois"): aqui não há capa nem outros botões a que se encostarem.
            <View style={styles.actionRow}>
              <PilulaDeMetal icone="play" rotulo="Play" label="Play Liked Songs" altura={50} barra style={styles.metade}
                onPress={() => void tocarLista(sortedTracks, ligado, inteligente, ORIGEM_GUARDADAS)} />

              <BotaoDeShuffle comNome altura={50} ligado={ligado} inteligente={inteligente} style={[styles.metade, { borderRadius: raioDaBarra(50) }]}
                onPress={() => { hapticSelection(); alternarShuffle(); }} />
            </View>
          )}
          {/* Sorting & Edit Mode Filters */}
          <View style={styles.filtersRow}>
            {/* A ordem: texto com a linha de luz (28/11, E6 da análise do iPhone). */}
            <SeletorDeTexto tamanho="pequeno" rotulo="Sort"
              opcoes={[{ id: 'recent', label: 'Recent' }, { id: 'az', label: 'A–Z', acessivel: 'A to Z' },
                ...(comCustom ? [{ id: 'custom' as const, label: 'Custom' }] : [])]}
              valor={sortBy} aoEscolher={setSortBy} />

            <View style={styles.acoesDaLista}>
            <BotaoDeArrumar visivel={podeArrumar} desligado={offline} onPress={comecarAArrumar} />
            <Pressable hitSlop={{ top: 7, bottom: 7, left: 4, right: 4 }}
              style={[styles.selectButton,offline&&{opacity:0.4}]}
              disabled={offline}
              onPress={() => {
                hapticSelection();
                if (selectMode) acabarDeEscolher();
                else setSelectMode(true);
              }}
            >
              <Text style={[styles.selectButtonText, selectMode && { color: colors.text }]}>
                {selectMode ? 'Cancel' : 'Select'}
              </Text>
            </Pressable>
            </View>
          </View>

    </View>
  );

  // A arrumar (30/12): a mesma moldura da edição de uma playlist, Cancel e Save em cima.
  if (rascunho) {
    const podeGuardar = mexida && !aGuardarOrdem;
    return (
      <Screen encolhe={cab} fundoSempre topLeft={
        <View style={styles.moldura}>
          <Pressable hitSlop={13} accessibilityRole="button" disabled={aGuardarOrdem}
            onPress={() => { hapticSelection(); setRascunho(null); }}>
            <Text style={[type.body, { color: colors.textSecondary }]}>Cancel</Text>
          </Pressable>
          <Text style={[type.body, { fontWeight: '600' }]}>Edit order</Text>
          <Pressable hitSlop={13} accessibilityRole="button" disabled={!podeGuardar} accessibilityState={{ disabled: !podeGuardar }}
            onPress={() => void guardarArrumacao()}>
            {aGuardarOrdem ? <ActivityIndicator size="small" color={theme.color} />
              : <Text style={[type.body, { fontWeight: '600', color: podeGuardar ? theme.color : colors.textTertiary }]}>Save</Text>}
          </Pressable>
        </View>
      }>
        <ListaDeArrumar faixas={rascunho.faixas} topo={cab.espaco} fundo={bottomPad}
          aoMover={(de, para) => setRascunho((r) => (r ? moverNoRascunho(r, de, para) : r))} />
      </Screen>
    );
  }

  return (
    <Screen
      encolhe={cab}
      fixo={searchOpen ? (
            <View style={{ paddingHorizontal: spacing.xl, marginBottom: spacing.md }}>
              <Input
                icon="search"
                placeholder="Search your Liked Songs"
                value={searchQuery}
                onChangeText={setSearchQuery}
                onClear={() => setSearchQuery('')}
                // Abrir a pesquisa É querer escrever. Sem isto eram dois
                // toques -- um na lupa e outro na caixa -- para uma coisa só.
                autoFocus
              />
            </View>
      ) : undefined}
      title="Liked Songs"
      subtitle={semLista ? undefined : `${tracks.length} ${offline?'downloaded':'saved'} ${tracks.length === 1 ? 'song' : 'songs'}`}
      right={
        tracks.length > 0 ? (
          <BolaDeVidro claro seleciona={false} icone={searchOpen ? 'close' : 'search-outline'} label={searchOpen ? 'Close search' : 'Search your Liked Songs'}
            onPress={() => {
              setSearchOpen(!searchOpen);
              if (searchOpen) setSearchQuery('');
            }} />
        ) : undefined
      }
    >
      {loading ? (
        <View style={{ paddingTop: cab.espaco }}>
          {avisosDoTopo}
          <SkeletonDeFaixas />
        </View>
      ) : semLista ? (
        <View style={{ flex: 1, paddingTop: cab.espaco }}>
        {avisosDoTopo}
        <EmptyState
          icon="alert-circle-outline"
          title="Couldn't load your liked songs"
          subtitle="Check your connection. Nothing was removed: your songs are still saved."
        >
          <View style={{ marginTop: spacing.lg }}>
            <PillButton label="Try again" onPress={() => void load()} />
          </View>
        </EmptyState>
        </View>
      ) : tracks.length === 0 ? (
        <View style={{ flex: 1, paddingTop: cab.espaco }}>
        {avisosDoTopo}
        <EmptyState
          icon="heart-outline"
          title={offline ? "No downloaded liked songs" : "Nothing here yet"}
          subtitle={offline
            ? "Download your liked songs while online to listen here without internet."
            : "Bring in a playlist you already have, or find something new."}
        >
          {/* Um ecrã vazio que não diz o que fazer a seguir é um beco. A
              importação já existia, escondida numa página que só se
              encontrava por acaso. */}
          {!offline && (
            <View style={{ gap: spacing.sm, marginTop: spacing.xl, alignSelf: "stretch", paddingHorizontal: spacing.xl }}>
              <PrimeiroPasso
                icon="download-outline"
                label="Import your music"
                onPress={() => navigation.navigate("ImportYouTube")}
              />
              <PrimeiroPasso
                icon="search-outline"
                label="Search for music"
                onPress={() => irPara({ tipo: 'inicio' })}
              />
            </View>
          )}
        </EmptyState>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {/* A Legend List (16/11, pedido do João): as linhas reaproveitam os
              contentores em vez de montar e desmontar a cada ecrã rolado, e
              com milhares de gostadas não há espaços em branco a rolar depressa.
              A versão animada aceita o `Animated.event` nativo do título que encolhe. */}
          <ListaAnimada
            ref={topo}
            data={sortedTracks}
            // Sem isto as linhas à vista não mudavam ao escolher (`ListaAnimada`).
            extraData={desenharLinha}
            keyExtractor={chaveDaLinha}
            getFixedItemSize={alturaFixa}
            estimatedItemSize={alturaDaFila}
            ListHeaderComponent={cabecalhoDaLista}
            ListEmptyComponent={semCorrespondencias}
            // Com o teclado aberto, o primeiro toque já toca a música (ou procura), em vez de só o fechar.
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={conteudoDaLista}
            onScroll={cab.onScroll}
            onScrollBeginDrag={medirAsSongs}
            scrollEventThrottle={cab.scrollEventThrottle}
            scrollIndicatorInsets={{ top: cab.espaco }}
            renderItem={desenharLinha}
          />
        </View>
      )}

      <BarraDasEscolhidas aberta={selectMode} quantas={selectedIds.size}
        fundo={separadores + insets.bottom + MINI_PLAYER_HEIGHT + 8}
        aoJuntar={() => setPlaylistMultipleOpen(true)}
        aoTirar={() => { void doRemoveMultiple(); }}
        aoFechar={acabarDeEscolher} />

      {/* O menu é o de todas as listas (lib/menuDaFaixa.ts); daqui só se diz
          que, depois de tirar da biblioteca, esta lista tem de reler. */}
      <TrackActionsSheet
        visible={!!actionTrack}
        track={actionTrack}
        origem={ORIGEM_GUARDADAS}
        onClose={() => setActionTrack(null)}
        aoMudarBiblioteca={load}
        aoPorNoTopo={sortBy === 'custom' ? porNoTopo : null}
      />

      <AddToPlaylistSheet
        visible={playlistMultipleOpen}
        tracks={getSelectedTracksObjects()}
        // Fechar sem escolher uma playlist não deita fora o que se marcou.
        onDone={acabarDeEscolher}
        onClose={() => setPlaylistMultipleOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  filtersRow: {
    flexDirection: 'row',
    // Com a letra grande (ou em francês) as ações descem, em vez de saírem do ecrã.
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.md,
  },
  acoesDaLista: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' },
  // A linha de 40 que o `ESPACO_DO_HEROI` prevê (Screen.tsx).
  moldura: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 },
  selectButton: {
    paddingVertical: 6,
    paddingLeft: 12,
  },
  selectButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.lg,
  },
  metade: { flex: 1 },
});
