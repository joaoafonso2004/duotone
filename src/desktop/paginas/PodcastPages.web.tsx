import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Revelar } from '../../components/Revelar';
import { useEstadoDoEpisodio, usePesquisaDePodcasts, usePodcast } from '../../hooks/usePodcast';
import { avisarErro } from '../../lib/avisoDeRemocao';
import { mensagemDeErro } from '../../lib/mensagemDeErro';
import { legendaDoEpisodio, resumoDoEpisodio, textoDosNovos, type Episodio, type Podcast } from '../../lib/podcasts';
import {
  aContinuar, alternarSeguir, atualizarSeguidos, continuarEpisodio, novosDoSeguido, tocarEpisodio, usePodcasts,
  type PosicaoDoEpisodio,
} from '../../state/podcasts';
import { usePlayer } from '../../state/player';
import { Carregando } from '../Carregando.web';
import { styles } from '../estilos.web';
import { FichasDaBiblioteca } from '../FichasDaBiblioteca.web';
import type { Route } from '../rotas';
import { COR, ESP, RAIO, TIPO } from '../tokens.web';
import { BotaoVoltar, Button, ContentScroll, Empty, marcar, Page } from '../ui.web';
import { PlaylistArtwork } from './comum.web';
import { LavagemDaPlaylist } from './PlaylistPages.web';

/**
 * Os podcasts no PC (9/12, a A de `docs/feedback-9-12-maquete.html`, escolhida pelo
 * João): a página de um podcast, a ficha Podcasts da Library e os resultados da
 * ficha Podcasts da pesquisa. Os dados são os do iPhone (`state/podcasts.ts`).
 */

type RotaDoPodcast = Extract<Route, { name: 'podcast' }>;
const paraPodcast = (r: Pick<RotaDoPodcast, 'id' | 'titulo' | 'autor' | 'capa' | 'feed'>): Podcast =>
  ({ id: r.id, titulo: r.titulo, autor: r.autor ?? '', capa: r.capa ?? null, feed: r.feed });
const rotaDoPodcast = (p: Podcast): Route => ({ name: 'podcast', id: p.id, titulo: p.titulo, autor: p.autor || null, capa: p.capa, feed: p.feed });

/** Seguir muda no toque; uma falha volta atrás, com o aviso. */
function seguir(p: Podcast): void {
  void alternarSeguir(p).catch((e) => avisarErro(mensagemDeErro(e, "Couldn't update your podcasts.")));
}

export function PodcastPage({ podcast: rota, back }: { podcast: RotaDoPodcast; back: () => void }) {
  const podcast = paraPodcast(rota);
  const { episodios, titulo, seguido, aCarregar, falhou, tentar, eNovo } = usePodcast(podcast);
  const nome = titulo || podcast.titulo;
  const cabeca = { id: podcast.id, titulo: nome, capa: podcast.capa };
  const meta = [podcast.autor, episodios ? `${episodios.length} ${episodios.length === 1 ? 'episode' : 'episodes'}` : null].filter(Boolean).join(' · ');
  return <View style={styles.paginaDaPlaylist}>
    <LavagemDaPlaylist capa={podcast.capa} />
    <ContentScroll scrollKey={`podcast:${podcast.id}`}>
      <View style={styles.voltarDaPlaylist}><BotaoVoltar onPress={back} /></View>
      <View style={styles.detailHero}>
        <PlaylistArtwork artworks={podcast.capa ? [podcast.capa] : []} lado={220} />
        <View style={styles.detailHeroBody}>
          <Text style={styles.detailHeroEyebrow}>PODCAST</Text>
          <Text numberOfLines={2} style={styles.detailHeroTitle}>{nome}</Text>
          <Text style={styles.detailHeroMeta}>{meta || ' '}</Text>
          <View style={styles.detailHeroActions}>
            <Button secondary marcado={seguido} icon={seguido ? 'checkmark' : 'add'} onPress={() => seguir({ ...podcast, titulo: nome })}>
              {seguido ? 'Following' : 'Follow'}
            </Button>
            <Button icon="play" disabled={!episodios?.length} onPress={() => { if (episodios?.[0]) void tocarEpisodio(episodios[0], cabeca); }}>Latest episode</Button>
          </View>
        </View>
      </View>
      {aCarregar ? <Carregando forma="linhas" quantas={8} aoTentar={tentar} />
        : falhou ? <Empty icon="alert-circle-outline" title="Podcast unavailable" body={falhou}
          action={<Button onPress={tentar}>Try again</Button>} />
        : !episodios?.length ? <Empty icon="mic-outline" title="No episodes yet" body="This podcast hasn't published anything you can play." />
        : <View style={e.lista}>
          {episodios.map((ep) => <LinhaDoEpisodio key={ep.id} episodio={ep} podcast={cabeca} novo={eNovo(ep)} />)}
        </View>}
    </ContentScroll>
  </View>;
}

/** Um episódio: a data e a duração, o título, a descrição em duas linhas, e o play com onde ficou. */
function LinhaDoEpisodio({ episodio: ep, podcast, novo }: {
  episodio: Episodio; podcast: { id: string; titulo: string; capa: string | null }; novo: boolean;
}) {
  const { estado, aTocar, este } = useEstadoDoEpisodio(ep);
  const resumo = resumoDoEpisodio(ep.descricao);
  const premir = () => {
    if (este) void usePlayer.getState().togglePlay();
    else void tocarEpisodio(ep, podcast);
  };
  return <View style={e.linha}>
    <Text style={e.data}>{novo ? <Text style={e.ponto}>● </Text> : null}{legendaDoEpisodio(ep)}</Text>
    <Text numberOfLines={2} style={[e.titulo, este && { color: COR.metalClaro }]}>{ep.titulo}</Text>
    {resumo ? <Text numberOfLines={2} style={e.descricao}>{resumo}</Text> : null}
    <View style={e.pe}>
      <Pressable {...marcar('premir')} onPress={premir} accessibilityRole="button"
        accessibilityLabel={aTocar ? `Pause ${ep.titulo}` : `Play ${ep.titulo}`} style={e.play}>
        <Ionicons name={aTocar ? 'pause' : 'play'} size={15} color={COR.fundo} style={aTocar ? undefined : { marginLeft: 2 }} />
      </Pressable>
      {estado.tipo === 'a-meio' ? <>
        {estado.fracao > 0 ? <View style={e.barra}><View style={[e.cheio, { width: `${Math.round(estado.fracao * 100)}%` }]} /></View> : null}
        <Text style={e.estado}>{estado.falta}</Text>
      </> : estado.tipo === 'ouvido' ? <Text style={e.estado}>✓ Played</Text> : null}
    </View>
  </View>;
}

/** A ficha Podcasts da Library: os seguidos, com os episódios novos, e o Continue listening. */
export function PodcastsPage({ navigate }: { navigate: (r: Route) => void }) {
  const seguidos = usePodcasts((s) => s.seguidos);
  const feeds = usePodcasts((s) => s.feeds);
  const posicoes = usePodcasts((s) => s.posicoes);
  const continuar = aContinuar(posicoes);
  // Os episódios novos leem-se ao abrir a Library, no máximo uma vez por dia por podcast.
  useEffect(() => { void atualizarSeguidos(); }, []);
  const subtitulo = `${seguidos.length} ${seguidos.length === 1 ? 'podcast' : 'podcasts'}`;
  return <Page title="Library" subtitle={subtitulo} fichas={<FichasDaBiblioteca valor="podcasts" navigate={navigate} />}>
    <Revelar aberto={continuar.length > 0}>{() => <View style={{ marginBottom: ESP.xl }}>
      <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Continue listening</Text></View>
      {continuar.map((p) => <LinhaAContinuar key={p.episodioId} p={p} />)}
    </View>}</Revelar>
    {seguidos.length ? <View style={e.lista}>
      {seguidos.map((p) => {
        const novos = textoDosNovos(novosDoSeguido(p, feeds));
        return <Pressable key={p.id} {...marcar('premir')} onPress={() => navigate(rotaDoPodcast(p))} accessibilityRole="button"
          accessibilityLabel={p.titulo} style={({ hovered }: any) => [e.seguido, hovered && { backgroundColor: COR.hover }]}>
          <Capa uri={p.capa} lado={56} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={e.nome}>{p.titulo}</Text>
            <Text numberOfLines={1} style={e.legenda}>{novos ? <Text style={e.ponto}>● </Text> : null}{novos ?? p.autor}</Text>
          </View>
        </Pressable>;
      })}
    </View> : <Empty icon="mic-outline" title="Follow a podcast" body="Search for one and press Follow: it shows up here, with its new episodes." />}
  </Page>;
}

function LinhaAContinuar({ p }: { p: PosicaoDoEpisodio }) {
  const { estado, aTocar, este } = useEstadoDoEpisodio({ id: p.episodioId, duracaoS: p.duracaoS });
  const legenda = [p.podcastTitulo, estado.tipo === 'a-meio' ? estado.falta : null].filter(Boolean).join(' · ');
  return <Pressable {...marcar('premir')} accessibilityRole="button" accessibilityLabel={`${aTocar ? 'Pause' : 'Play'} ${p.titulo}`}
    onPress={() => { if (este) void usePlayer.getState().togglePlay(); else void continuarEpisodio(p); }}
    style={({ hovered }: any) => [e.seguido, hovered && { backgroundColor: COR.hover }]}>
    <Capa uri={p.capa} lado={48} />
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={[e.nome, este && { color: COR.metalClaro }]}>{p.titulo}</Text>
      <Text numberOfLines={1} style={e.legenda}>{legenda}</Text>
    </View>
    <Ionicons name={aTocar ? 'pause' : 'play'} size={18} color={COR.textoMedio} />
  </Pressable>;
}

/** A ficha Podcasts da pesquisa: só pergunta à lista com a ficha escolhida. */
export function ResultadosDePodcasts({ termo, navigate }: { termo: string; navigate: (r: Route) => void }) {
  const { resultados, falhou, tentar, aProcurar } = usePesquisaDePodcasts(termo, true);
  if (aProcurar) return <Carregando forma="linhas" quantas={6} />;
  if (falhou) return <Empty icon="cloud-offline-outline" title="Couldn't search podcasts" body={falhou}
    action={<Button onPress={tentar}>Try again</Button>} />;
  if (!resultados) return null;
  if (!resultados.length) return <Empty icon="mic-outline" title="No podcasts found" body="Try the show's name or its host." />;
  return <View style={e.lista}>
    {resultados.map((p) => <Pressable key={p.id} {...marcar('premir')} onPress={() => navigate(rotaDoPodcast(p))} accessibilityRole="button"
      accessibilityLabel={`${p.titulo}, ${p.autor}`} style={({ hovered }: any) => [e.seguido, hovered && { backgroundColor: COR.hover }]}>
      <Capa uri={p.capa} lado={56} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={e.nome}>{p.titulo}</Text>
        <Text numberOfLines={1} style={e.legenda}>{['Podcast', p.autor].filter(Boolean).join(' · ')}</Text>
      </View>
      <SeguirPequeno podcast={p} />
    </Pressable>)}
  </View>;
}

function SeguirPequeno({ podcast }: { podcast: Podcast }) {
  const seguido = usePodcasts((s) => s.seguidos.some((x) => x.id === podcast.id));
  return <Button secondary marcado={seguido} onPress={() => seguir(podcast)}>{seguido ? 'Following' : 'Follow'}</Button>;
}

function Capa({ uri, lado }: { uri: string | null; lado: number }) {
  return <View style={{ width: lado, height: lado, borderRadius: RAIO.cartao, overflow: 'hidden', backgroundColor: COR.metalEscuro, alignItems: 'center', justifyContent: 'center' }}>
    {uri ? <img src={uri} alt="" referrerPolicy="no-referrer" decoding="async" draggable={false}
      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      : <Ionicons name="mic-outline" size={lado / 2.6} color={COR.textoFraco} />}
  </View>;
}

const e = StyleSheet.create({
  lista: { paddingBottom: ESP.xxxl },
  linha: { paddingVertical: ESP.md, borderBottomWidth: 1, borderBottomColor: COR.linhaSuave, maxWidth: 820 },
  data: { ...TIPO.legenda, color: COR.textoFraco },
  ponto: { color: COR.metalClaro },
  titulo: { ...TIPO.corpo, color: COR.texto, fontWeight: '700', marginTop: 3 },
  descricao: { ...TIPO.legenda, color: COR.textoMedio, marginTop: 3 },
  pe: { flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginTop: ESP.sm },
  play: { width: 32, height: 32, borderRadius: 16, backgroundColor: COR.texto, alignItems: 'center', justifyContent: 'center' },
  barra: { width: 70, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  cheio: { height: 4, backgroundColor: COR.texto },
  estado: { ...TIPO.legenda, color: COR.textoMedio, fontWeight: '600' },
  seguido: { flexDirection: 'row', alignItems: 'center', gap: ESP.md, paddingVertical: ESP.sm, paddingHorizontal: ESP.sm, borderRadius: RAIO.cartao },
  nome: { ...TIPO.corpo, color: COR.texto, fontWeight: '700' },
  legenda: { ...TIPO.legenda, color: COR.textoFraco, marginTop: 2 },
});
