import { useDestinos } from '../navigation/destinos';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getLibrary } from '../api/library';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { BolaDeVidro } from '../components/BotoesDeVidro';
import { EmptyState } from '../components/EmptyState';
import { Input } from '../components/Input';
import { ListaAnimada } from '../components/ListaAnimada';
import { Screen, useCabecalhoQueEncolhe } from '../components/Screen';
import { PilulaDeMetal } from '../components/PlayDeMetal';
import { TrackActionsSheet } from '../components/TrackActionsSheet';
import { TrackRow } from '../components/TrackRow';
import { useOfflineMode } from '../hooks/useOfflineMode';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { avisarErro, avisarRemocao } from '../lib/avisoDeRemocao';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { correspondeAPesquisa } from '../lib/searchText';
import { useProcurarEmTudo } from '../hooks/useProcurarEmTudo';
import { FRASES_DOS_ESTADOS } from '../lib/frasesDosEstados';
import { alturaDaLinha } from '../lib/aparencia';
import { pedirDownload, tirarDownload, tirarVariosDownloads } from '../lib/descarregarFaixa';
import { deixarDeManterTodas, usePlaylistsNoAparelho } from '../state/playlistsNoAparelho';
import {
  faixaDoPedido, pedidosPorOrdem, situacaoDoDownload, type SituacaoDoDownload,
} from '../lib/downloadsExplicitos';
import { useDownloadsFixados } from '../lib/downloadsFixados';
import { hapticSelection } from '../lib/haptics';
import { readLikedSongsCache } from '../lib/likedSongsCache';
import { formatCacheSize, limiteDoAudioGuardado, limparSoACache, listarDescarregados, useAudioCache } from '../lib/youtubeCache';
import { rotuloDoLimite } from '../lib/limiteDoAudio';
import { useAparencia } from '../state/aparencia';
import { useAuth } from '../state/auth';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { usePlayer } from '../state/player';
import { useTheme } from '../state/theme';
import { colors, MINI_PLAYER_HEIGHT, spacing, type } from '../theme';
import type { Track } from '../types';
import { ConfirmSheet } from '../components/ConfirmSheet';

type Props = NativeStackScreenProps<RootStackParamList, 'Downloads'>;

interface Linha {
  id: string;
  faixa: Track;
  situacao: SituacaoDoDownload;
  bytes: number;
}

/** O que a lista desenha: os downloads, o título da cache e as gostadas que estão nela. */
type Item = { tipo: 'download'; linha: Linha } | { tipo: 'titulo-da-cache' } | { tipo: 'cache'; faixa: Track };
const chaveDoItem = (i: Item) => (i.tipo === 'download' ? i.linha.id : i.tipo === 'cache' ? `cache:${i.faixa.sourceId}` : i.tipo);

/** O topo do leitor diz de onde vem (24/11); era só o símbolo. */
const ORIGEM = { tipo: 'prateleira' as const, nome: 'Downloads' };

/** Um pedido antigo pode não ter a capa: a do próprio vídeo. */
const comCapa = (t: Track): Track => (t.artworkUrl ? t : { ...t, artworkUrl: `https://i.ytimg.com/vi/${t.sourceId}/mqdefault.jpg` });

/**
 * Os downloads pedidos neste telemóvel, e à parte a cache.
 *
 * Mostrava os FICHEIROS em disco -- incluindo cada música que só tinha tocado
 * -- e para um download não ser apagado era preciso fixá-lo com o cadeado. Agora
 * a lista são os downloads que alguém pediu (lib/downloadsExplicitos.ts).
 * Downloads e cache partilham o teto das Definições (300 MB de origem): os mais antigos saem
 * automaticamente e deixam de aparecer como descarregados.
 *
 * Os títulos vêm da cópia guardada com o pedido, por isso a lista mostra-se sem
 * rede e mostra faixas que já saíram da biblioteca. Só os pedidos que vieram
 * dos fixados antigos (que guardavam só o id) vão buscar o título à biblioteca.
 */
export function DownloadsScreen({ navigation }: Props) {
  // Os vazios dizem para onde ir (25/11, item 14 do plano de melhorias).
  const { irPara } = useDestinos();
  const procurarEmTudo = useProcurarEmTudo();
  // O título encolhe ao rolar (3/10, lib/tituloQueEncolhe.ts).
  const cab = useCabecalhoQueEncolhe();
  const insets = useSafeAreaInsets();
  const tema = useTheme((s) => s.porTras);
  const offline = useOfflineMode();
  const playTrack = usePlayer((s) => s.playTrack);
  // Tocar numa música: com "Start Radio from a song" é o Radio (ver `tocarMusica`).
  const tocarMusica = usePlayer((s) => s.tocarMusica);
  const playShuffled = usePlayer((s) => s.playShuffled);
  const userId = useAuth((s) => s.session?.user.id ?? s.offlineUserId);
  const registo = useDownloadsFixados((s) => s.registo);
  const aDescarregar = useDownloadsFixados((s) => s.aDescarregar);
  // Muda sempre que o disco muda (download novo, remoção, limpeza).
  const revisao = useAudioCache((s) => s.revision);

  const ficheiros = useMemo(() => {
    const porId = new Map<string, number>();
    for (const f of listarDescarregados()) porId.set(f.id, f.bytes);
    return porId;
    // `revisao` é a razão de reler o disco.
  }, [revisao]); // eslint-disable-line react-hooks/exhaustive-deps

  // Os títulos dos pedidos sem cópia (fixados antigos) vêm da biblioteca.
  const semCopia = useMemo(
    () => Object.keys(registo.pedidos).filter((id) => !registo.pedidos[id].faixa).join(','),
    [registo],
  );
  const [daBiblioteca, setDaBiblioteca] = useState<Map<string, Track> | null>(null);
  useEffect(() => {
    if (!semCopia) return;
    let vivo = true;
    lerFaixas(getLibrary)
      .then((todas) => {
        const porId = new Map<string, Track>();
        for (const t of todas) if (t.source === 'youtube') porId.set(t.sourceId, t);
        if (vivo) setDaBiblioteca(porId);
      })
      .catch(() => { /* sem rede fica o id, que continua a tocar */ });
    return () => { vivo = false; };
  }, [semCopia]);

  // As gostadas que estão no telemóvel sem terem sido pedidas (tocaram e
  // ficaram na cache). A lista das gostadas vem da cópia em disco, por isso
  // também aparece sem rede -- que é quando esta secção serve.
  const [gostadas, setGostadas] = useState<Track[]>([]);
  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    readLikedSongsCache(userId).then((t) => { if (vivo) setGostadas(t); }).catch(() => {});
    return () => { vivo = false; };
  }, [userId]);
  const tambemAqui = useMemo(
    () => gostadas.filter((t) => t.source === 'youtube' && ficheiros.has(t.sourceId) && !(t.sourceId in registo.pedidos)),
    [gostadas, ficheiros, registo],
  );

  const { linhas, bytesDosDownloads, emFalta, cache } = useMemo(() => {
    const linhas: Linha[] = pedidosPorOrdem(registo).map((id) => {
      const p = registo.pedidos[id];
      return {
        id,
        faixa: comCapa(p.faixa ? faixaDoPedido(id, p) : (daBiblioteca?.get(id) ?? faixaDoPedido(id, p))),
        situacao: situacaoDoDownload({ pedido: true, emDisco: ficheiros.has(id), aDescarregar: aDescarregar.has(id) }),
        bytes: ficheiros.get(id) ?? 0,
      };
    });
    let bytesDosDownloads = 0;
    for (const l of linhas) bytesDosDownloads += l.bytes;
    let cacheBytes = 0;
    let cacheFaixas = 0;
    for (const [id, bytes] of ficheiros) {
      if (id in registo.pedidos) continue;
      cacheBytes += bytes;
      cacheFaixas++;
    }
    return {
      linhas,
      bytesDosDownloads,
      emFalta: linhas.filter((l) => l.situacao === 'em-falta'),
      cache: { bytes: cacheBytes, faixas: cacheFaixas },
    };
  }, [registo, aDescarregar, ficheiros, daBiblioteca]);

  // Os que se tiraram e esperam pelo fim do aviso (o "Undo" ainda os traz).
  const [aSair, setASair] = useState<ReadonlySet<string>>(() => new Set());
  const visiveis = useMemo(() => linhas.filter((l) => !aSair.has(l.id)), [linhas, aSair]);
  const nada = linhas.length === 0 && cache.faixas === 0;
  // A pesquisa (24/12, pedida com 214 downloads), como a das Liked Songs: a lupa abre o
  // campo por baixo do título. Procura nos downloads e nas gostadas que estão na cache.
  const [aProcurar, setAProcurar] = useState(false);
  const [procura, setProcura] = useState('');
  const comProcura = !!procura.trim();
  const { achados, achadasNaCache } = useMemo(() => {
    const serve = (t: Track) => correspondeAPesquisa(procura, t.title, tituloDaFaixa(t), displayArtist(t));
    return comProcura
      ? { achados: visiveis.filter((l) => serve(l.faixa)), achadasNaCache: tambemAqui.filter(serve) }
      : { achados: visiveis, achadasNaCache: [] };
  }, [visiveis, tambemAqui, procura, comProcura]);
  const [verTodaACache, setVerTodaACache] = useState(false);
  const [comMenu, setComMenu] = useState<Track | null>(null);
  const abrirMenu = useCallback((t: Track) => { hapticSelection(); setComMenu(t); }, []);
  const botao = (label: string, icone: keyof typeof Ionicons.glyphMap, aoTocar: () => void, desligado = false) => (
    <Pressable onPress={aoTocar} disabled={desligado} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [styles.botao, (pressed || desligado) && { opacity: 0.4 }]}>
      <Ionicons name={icone} size={20} color={colors.textSecondary} />
    </Pressable>
  );

  // Sem pergunta (3/10): sai já da lista, e o ficheiro só se apaga quando o
  // aviso sai -- assim desfazer não precisa de rede nem de descarregar outra vez.
  const remover = (l: Linha) => {
    setASair((s) => new Set(s).add(l.id));
    const voltar = () => setASair((s) => { const n = new Set(s); n.delete(l.id); return n; });
    avisarRemocao({
      texto: 'Download removed',
      detalhe: tituloDaFaixa(l.faixa),
      desfazer: voltar,
      aoAcabar: () => { void tirarDownload(l.id).finally(voltar); },
    });
  };

  // Cada parte limpa-se no seu título (22/12, o João: "o botão para limpar está no fundo
  // da página"). O "Remove all" do fundo levava os downloads E a cache de uma vez.
  // A folha de confirmar da app, e não o aviso do iOS (23/12, auditoria B7).
  const haMantidas = usePlaylistsNoAparelho((s) => Object.keys(s.mantidas).length > 0);
  const [aConfirmar, setAConfirmar] = useState<'downloads' | 'cache' | null>(null);
  const tirarOsDownloads = () => {
    const quantos = linhas.length;
    // As playlists que se mantinham descarregadas deixam de o ser: senão voltava tudo sozinho.
    void deixarDeManterTodas().then(() => tirarVariosDownloads(linhas.map((l) => l.id)))
      .then(() => avisarRemocao({ texto: 'All downloads removed', detalhe: `${quantos} ${quantos === 1 ? 'song' : 'songs'}` }))
      .catch((e) => avisarErro(mensagemDeErro(e, "Couldn't remove the downloads.")));
  };
  const limparACache = () => {
    try {
      limparSoACache(Object.keys(useDownloadsFixados.getState().registo.pedidos));
      avisarRemocao({ texto: 'Cache cleared', detalhe: `${formatCacheSize(cache.bytes)} freed` });
    } catch (e) {
      avisarErro(mensagemDeErro(e, "Couldn't clear the cache."));
    }
  };

  // Um de cada vez: cada um resolve o stream antes de pedir vaga na fila, e
  // cinquenta resoluções ao mesmo tempo seriam cinquenta pedidos ao YouTube.
  const descarregarEmFalta = async () => {
    hapticSelection();
    for (const l of emFalta) {
      if (useDownloadsFixados.getState().registo.pedidos[l.id] === undefined) continue;
      await pedirDownload(l.faixa);
    }
  };

  // Tudo o que toca sem rede: os downloads que estão no disco e, a seguir, as
  // gostadas que ficaram na cache. É a fila de "Tocar" e "Aleatório", e a de
  // quem toca numa linha -- sem rede, a fila já só pára no que está aqui
  // (lib/filaSemRede.ts), mas assim nem entra o resto.
  const tocaveis = useMemo(
    () => [...linhas.filter((l) => l.situacao === 'descarregada').map((l) => l.faixa), ...tambemAqui],
    [linhas, tambemAqui],
  );
  const tocar = useCallback((faixa: Track) => {
    const dentro = tocaveis.some((t) => t.sourceId === faixa.sourceId);
    if (!dentro && offline) return;
    void tocarMusica(faixa, dentro ? tocaveis : [faixa], true, undefined, ORIGEM);
  }, [tocaveis, offline, tocarMusica]);
  const tocarTudo = (baralhar: boolean) => {
    if (!tocaveis.length) return;
    if (baralhar) void playShuffled(tocaveis, false, ORIGEM);
    else void playTrack(tocaveis[0], tocaveis, true, false, undefined, ORIGEM);
  };

  // A linha é a das Liked Songs (28/12, a 1A de `docs/auditoria-2026-12-28-maquete.html`): a
  // capa de 52, a duração, as barrinhas na que toca e o menu ao segurar, com o tamanho a seguir
  // ao artista. Era uma linha à parte, sem nada disso.
  const linhaDoDownload = (l: Linha) => (
    <TrackRow track={l.faixa} acompanharATocar onPress={tocar}
      detalhe={l.situacao === 'descarregada' ? formatCacheSize(l.bytes) : l.situacao === 'a-descarregar' ? 'Downloading…' : 'Not downloaded'}
      onAction={l.situacao === 'descarregada' ? abrirMenu : undefined}
      direita={l.situacao === 'a-descarregar' ? <ActivityIndicator size="small" color={colors.textTertiary} style={styles.botao} />
        : l.situacao === 'em-falta' ? <>
          {botao('Download again', 'refresh', () => { hapticSelection(); void pedirDownload(l.faixa); }, offline)}
          {/* O ••• desta só saberia descarregá-la outra vez. */}
          {botao('Remove download', 'close', () => remover(l))}
        </> : undefined} />
  );

  // Uma lista só, com o título da cache pelo meio (28/12): com centenas de downloads, só as
  // linhas à vista se montam. Num ScrollView montavam-se todas ao abrir a página.
  const itens = useMemo<Item[]>(() => {
    const daCache = comProcura ? achadasNaCache : verTodaACache ? tambemAqui : tambemAqui.slice(0, CACHE_A_VISTA);
    return [
      ...achados.map((linha): Item => ({ tipo: 'download', linha })),
      ...((comProcura ? daCache.length : cache.faixas) > 0 ? [{ tipo: 'titulo-da-cache' } as Item] : []),
      ...daCache.map((faixa): Item => ({ tipo: 'cache', faixa })),
    ];
  }, [achados, achadasNaCache, tambemAqui, verTodaACache, comProcura, cache.faixas]);
  const alturaDaFila = alturaDaLinha(useAparencia((s) => s.listas));
  const alturaFixa = useCallback((i: Item) => (i.tipo === 'titulo-da-cache' ? undefined : alturaDaFila), [alturaDaFila]);
  const desenharItem = useCallback(({ item }: { item: Item }) => {
    if (item.tipo === 'download') return linhaDoDownload(item.linha);
    if (item.tipo === 'cache') return <TrackRow track={item.faixa} acompanharATocar onPress={tocar} onAction={abrirMenu} />;
    if (comProcura) return <Text accessibilityRole="header" style={[styles.titulo, styles.tituloDaCacheAchada, achados.length > 0 && { marginTop: spacing.xxl }]}>Cache</Text>;
    // A cache (22/12): o que é, quanto ocupa e o "Clear", tudo no título dela.
    return (
      <>
        <View style={[styles.cabeca, styles.cabecaDaCache]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" style={styles.titulo}>Cache</Text>
            <Text style={type.caption}>
              {`${cache.faixas} played ${cache.faixas === 1 ? 'song' : 'songs'} · ${formatCacheSize(cache.bytes)}`}
            </Text>
          </View>
          <AcaoDaSeccao rotulo="Clear" label="Clear the cache" aoTocar={() => setAConfirmar('cache')} />
        </View>
        {/* Dizer o limite é o que torna a limpeza automática previsível em vez de
            misteriosa. O teto é o das Definições (11/11). */}
        <Text style={styles.nota}>
          {Number.isFinite(limiteDoAudioGuardado())
            ? `Kept because you played them. Above ${rotuloDoLimite(limiteDoAudioGuardado())}, the oldest songs leave by themselves, downloads included.`
            : 'Kept because you played them, until you clear them.'}
        </Text>
      </>
    );
    // As linhas só mudam com isto: o resto que usam é estável.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tocar, abrirMenu, offline, comProcura, achados.length, cache.faixas, cache.bytes]);

  return (
    <Screen encolhe={cab} title="Downloads" onBack={() => navigation.goBack()}
      right={linhas.length + tambemAqui.length > 0 ? (
        <BolaDeVidro claro seleciona={false} icone={aProcurar ? 'close' : 'search-outline'} label={aProcurar ? 'Close search' : 'Search your downloads'}
          onPress={() => { setProcura(''); setAProcurar(!aProcurar); }} />
      ) : undefined}
      fixo={aProcurar ? (
        <View style={styles.procura}>
          <Input icon="search" placeholder="Search your downloads" value={procura} onChangeText={setProcura} onClear={() => setProcura('')}
            autoCorrect={false} returnKeyType="search" autoFocus />
        </View>
      ) : undefined}>
      <ListaAnimada
        data={itens}
        renderItem={desenharItem}
        extraData={desenharItem}
        keyExtractor={chaveDoItem}
        getFixedItemSize={alturaFixa}
        estimatedItemSize={alturaDaFila}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={cab.onScroll}
        scrollEventThrottle={cab.scrollEventThrottle}
        scrollIndicatorInsets={{ top: cab.espaco }}
        contentContainerStyle={{ paddingTop: cab.espaco, paddingBottom: insets.bottom + MINI_PLAYER_HEIGHT + spacing.xxl }}
        ListHeaderComponent={nada ? (
          <EmptyState
            icon="arrow-down-circle-outline"
            title="Nothing saved yet"
            subtitle="Tap Download in a song's menu. It stays on this phone and plays without internet."
            acoes={[
              { rotulo: 'Open Liked Songs', aoTocar: () => irPara({ tipo: 'gostadas' }) },
              { rotulo: 'Browse playlists', aoTocar: () => irPara({ tipo: 'playlists' }) },
            ]}
          />
        ) : comProcura ? (itens.length > 0 ? null : (
          <EmptyState icon="search-outline" title={FRASES_DOS_ESTADOS.semCorrespondencias.titulo} subtitle={FRASES_DOS_ESTADOS.semCorrespondencias.corpo(procura, 'songs')} acoes={procurarEmTudo(procura)} />
        )) : (
          <>
            {/* Quantos e quanto ocupam, e à direita o que os tira a todos. */}
            <View style={styles.cabeca}>
              <Text style={[type.caption, styles.cabecaTexto]}>
                {visiveis.length} {visiveis.length === 1 ? 'download' : 'downloads'}
                {bytesDosDownloads > 0 ? ` · ${formatCacheSize(bytesDosDownloads)}` : ''}
                {emFalta.length > 0 ? ` · ${emFalta.length} not downloaded` : ''}
              </Text>
              {visiveis.length > 1 ? <AcaoDaSeccao rotulo="Remove all" label="Remove all downloads" aoTocar={() => setAConfirmar('downloads')} /> : null}
            </View>

            {tocaveis.length > 0 ? (
              <View style={styles.tocarTudo}>
                {/* O texto leva a cor que o tema diz para ir em cima da cor
                    dele. Era branco fixo, e com o tema claro o "Play" ficava
                    branco sobre branco -- parecia desligado. */}
                {/* Os dois fazem som: as pílulas de metal, com o detente (fase 7, 20/12). */}
                <PilulaDeMetal icone="play" rotulo="Play" label="Play everything on this phone" onPress={() => tocarTudo(false)} altura={44} style={{ flex: 1 }} />
                <PilulaDeMetal icone="shuffle" rotulo="Shuffle" label="Shuffle everything on this phone" onPress={() => tocarTudo(true)} altura={44} style={{ flex: 1 }} />
              </View>
            ) : null}

            {emFalta.length > 0 && !offline ? (
              <Pressable hitSlop={{ top: 13, bottom: 13, left: 4, right: 4 }} onPress={() => void descarregarEmFalta()} style={({ pressed }) => [styles.acao, pressed && { opacity: 0.7 }]}>
                <Ionicons name="refresh" size={16} color={tema.color} />
                <Text style={[type.body, { color: tema.color, fontWeight: '600' }]}>
                  {emFalta.length === 1 ? 'Download the missing one' : `Download the ${emFalta.length} missing`}
                </Text>
              </Pressable>
            ) : null}

            {visiveis.length === 0 ? (
              <Text style={[type.caption, styles.semDownloads]}>
                No downloads yet. Tap Download in a song's menu.
              </Text>
            ) : null}
          </>
        )}
        ListFooterComponent={nada || comProcura || cache.faixas === 0 ? null : (
          <>
            {!verTodaACache && tambemAqui.length > CACHE_A_VISTA ? (
              <Pressable hitSlop={{ top: 1, bottom: 1, left: 4, right: 4 }} onPress={() => { hapticSelection(); setVerTodaACache(true); }} accessibilityRole="button"
                style={({ pressed }) => [styles.verMais, pressed && { opacity: 0.6 }]}>
                <Text style={styles.verMaisTexto}>{`Show all ${tambemAqui.length} songs`}</Text>
              </Pressable>
            ) : null}
            {cache.faixas > tambemAqui.length && (verTodaACache || tambemAqui.length <= CACHE_A_VISTA) ? (
              <Text style={[styles.nota, { marginTop: spacing.sm }]}>
                {tambemAqui.length > 0 ? `And ${cache.faixas - tambemAqui.length} more that aren't in your Liked Songs.` : "None of them is in your Liked Songs."}
              </Text>
            ) : null}
          </>
        )}
      />
      <TrackActionsSheet visible={!!comMenu} track={comMenu} origem={ORIGEM} onClose={() => setComMenu(null)}
        aoTirarDownload={(t) => { const l = linhas.find((x) => x.id === t.sourceId); if (l) remover(l); }} />
      <ConfirmSheet visible={aConfirmar === 'downloads'} title="Remove all downloads?" destructive confirmLabel="Remove all"
        message={haMantidas ? 'They leave this phone, and your playlists stop downloading by themselves. The songs stay in your library and playlists.'
          : 'They leave this phone. The songs stay in your library and playlists.'}
        onClose={() => setAConfirmar(null)} onConfirm={() => { setAConfirmar(null); tirarOsDownloads(); }} />
      <ConfirmSheet visible={aConfirmar === 'cache'} title="Clear the cache?" destructive confirmLabel="Clear"
        message="Songs you only played leave this phone. Your downloads stay."
        onClose={() => setAConfirmar(null)} onConfirm={() => { setAConfirmar(null); limparACache(); }} />
    </Screen>
  );
}

/** Quantas músicas da cache se veem antes do "Show all". */
const CACHE_A_VISTA = 6;

/** A ação de uma secção, à direita do título dela: texto, como o "Edit" do iOS. */
function AcaoDaSeccao({ rotulo, label, aoTocar }: { rotulo: string; label: string; aoTocar: () => void }) {
  return (
    <Pressable onPress={() => { hapticSelection(); aoTocar(); }} hitSlop={13} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => pressed && { opacity: 0.6 }}>
      <Text style={styles.acaoDaSeccao}>{rotulo}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginHorizontal: spacing.xl, marginBottom: spacing.lg },
  cabecaTexto: { flex: 1 },
  procura: { marginHorizontal: spacing.xl, marginBottom: spacing.md },
  tituloDaCacheAchada: { marginHorizontal: spacing.xl, marginBottom: spacing.sm },
  cabecaDaCache: { marginTop: spacing.xxl, marginBottom: spacing.xs },
  titulo: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: colors.text },
  acaoDaSeccao: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text },
  nota: { ...type.caption, color: colors.textTertiary, marginHorizontal: spacing.xl, marginBottom: spacing.sm },
  verMais: { alignSelf: 'flex-start', marginHorizontal: spacing.xl, paddingVertical: spacing.md },
  verMaisTexto: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text },
  acao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
  },
  semDownloads: { marginHorizontal: spacing.xl, marginBottom: spacing.md },
  tocarTudo: { flexDirection: 'row', gap: spacing.sm, marginHorizontal: spacing.xl, marginBottom: spacing.lg },
  botao: { padding: 6 },
});
