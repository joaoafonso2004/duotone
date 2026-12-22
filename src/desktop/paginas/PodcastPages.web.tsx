import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SimboloCentrado } from '../../components/SimboloCentrado';
import { Revelar } from '../../components/Revelar';
import { useCorDoAmbiente } from '../../hooks/useCorDoAmbiente';
import {
  seguirOPodcast, tirarDaBiblioteca, tirarDoContinuar, tocarOuPausar, useEstadoDoEpisodio, useListaDeEpisodios, usePesquisaDePodcasts, usePodcast,
} from '../../hooks/usePodcast';
import { avisarErro, avisarFeito, avisarInfo } from '../../lib/avisoDeRemocao';
import { crescer, faltaMostrar, PRIMEIRO_LOTE, quantosMostrar } from '../../lib/grelhaQueCresce';
import { menuDoEpisodioAContinuar, menuDoPodcast } from '../../lib/menuDoPodcast';
import { acaoDoEpisodio, capaComLado, capaNaLista, FILTROS_DOS_EPISODIOS, ligacaoDoPodcast } from '../../lib/listaDeEpisodios';
import { fraseDaOrbita } from '../../lib/orbita';
import {
  dataDoEpisodio, duracaoDoEpisodio, faixaDoEpisodio, legendaDoEpisodio, resumoDoEpisodio, textoDosNovos, type Episodio, type Podcast,
} from '../../lib/podcasts';
import { useOuvirJuntos } from '../../state/ouvirJuntos';
import {
  aContinuar, atualizarSeguidos, continuarEpisodio, novosDoSeguido, podcastDoEpisodio, usePodcasts, type PodcastSeguido,
  type PosicaoDoEpisodio,
} from '../../state/podcasts';
import { usePlayer } from '../../state/player';
import { copiarTexto } from '../copiarTexto.web';
import { Carregando } from '../Carregando.web';
import { styles } from '../estilos.web';
import { FichasDaBiblioteca } from '../FichasDaBiblioteca.web';
import { MenuDeContexto, pontoDoEvento, type PontoNoEcra } from '../MenuDeContexto.web';
import { orbitar } from '../Orbita.web';
import type { CommonPageProps, Route } from '../rotas';
import { COR, ESP, RAIO, TIPO } from '../tokens.web';
import { BotaoVoltar, Button, ContentScroll, Empty, Field, IconButton, marcar, Page } from '../ui.web';
import { PlaylistArtwork } from './comum.web';
import { LavagemDaPlaylist } from './PlaylistPages.web';

/**
 * Os podcasts no PC (9/12): a página de um podcast (desde 13/12 a A de
 * `docs/podcasts-maquete.html`, escolhida pelo João: o último episódio em destaque e os
 * outros em linhas com a imagem), a ficha Podcasts da Library e os resultados da ficha
 * Podcasts da pesquisa. Os dados são os do iPhone (`state/podcasts.ts`).
 */

type RotaDoPodcast = Extract<Route, { name: 'podcast' }>;
const paraPodcast = (r: Pick<RotaDoPodcast, 'id' | 'titulo' | 'autor' | 'capa' | 'feed'>): Podcast =>
  ({ id: r.id, titulo: r.titulo, autor: r.autor ?? '', capa: r.capa ?? null, feed: r.feed });
const rotaDoPodcast = (p: Podcast): Route => ({ name: 'podcast', id: p.id, titulo: p.titulo, autor: p.autor || null, capa: p.capa, feed: p.feed });

type Cabeca = { id: string; titulo: string; capa: string | null };
type MenuDaFaixa = CommonPageProps['more'];
/** Abaixo disto (a janela pequena, o painel aberto) a data e o resumo não cabem em colunas. */
const LARGURA_DAS_COLUNAS = 640;

export function PodcastPage({ podcast: rota, back, more, notify }: {
  podcast: RotaDoPodcast; back: () => void; more: MenuDaFaixa; notify: (texto: string) => void;
}) {
  const podcast = useMemo(() => paraPodcast(rota), [rota.id, rota.titulo, rota.autor, rota.capa, rota.feed]);
  const { episodios, titulo, seguido, aCarregar, falhou, tentar, eNovo } = usePodcast(podcast);
  const { filtro, setFiltro, termo, setTermo, lista, meses } = useListaDeEpisodios(episodios);
  const nome = titulo || podcast.titulo;
  const cabeca = useMemo<Cabeca>(() => ({ id: podcast.id, titulo: nome, capa: podcast.capa }), [podcast.id, nome, podcast.capa]);
  const meta = [podcast.autor, episodios ? `${episodios.length} ${episodios.length === 1 ? 'episode' : 'episodes'}` : null].filter(Boolean).join(' · ');
  // As linhas montam-se por lotes, como a grelha dos Artists: um podcast tem até 300.
  const [pedidas, setPedidas] = useState(PRIMEIRO_LOTE);
  const aVista = quantosMostrar(pedidas, lista.length);
  const [largura, setLargura] = useState(0);
  const estreita = largura > 0 && largura < LARGURA_DAS_COLUNAS;
  const ligacao = ligacaoDoPodcast(podcast.id);
  const copiar = () => {
    void copiarTexto(ligacao!).then(() => avisarFeito('Link copied', nome), () => avisarErro("Couldn't copy the link."));
  };
  const accoes = <View style={e.accoes}>
    <Button secondary marcado={seguido} icon={seguido ? 'checkmark' : 'add'} onPress={() => seguirOPodcast({ ...podcast, titulo: nome })}>
      {seguido ? 'Following' : 'Follow'}
    </Button>
    {ligacao ? <IconButton name="share-outline" label="Copy link" onPress={copiar} /> : null}
  </View>;
  return <View style={styles.paginaDaPlaylist}>
    <LavagemDaPlaylist capa={podcast.capa} />
    <ContentScroll scrollKey={`podcast:${podcast.id}`}
      aoChegarAoFim={() => { if (faltaMostrar(pedidas, lista.length)) setPedidas((n) => crescer(n, lista.length)); }}>
      <View style={styles.voltarDaPlaylist}><BotaoVoltar onPress={back} /></View>
      <View style={e.topo} onLayout={(ev) => setLargura(ev.nativeEvent.layout.width)}>
        <PlaylistArtwork artworks={podcast.capa ? [podcast.capa] : []} lado={estreita ? 112 : 148} />
        <View style={styles.detailHeroBody}>
          <Text style={styles.detailHeroEyebrow}>PODCAST</Text>
          <Text numberOfLines={2} style={styles.detailHeroTitle}>{nome}</Text>
          <Text style={styles.detailHeroMeta}>{meta || ' '}</Text>
          {estreita ? <View style={{ marginTop: ESP.md }}>{accoes}</View> : null}
        </View>
        {estreita ? null : accoes}
      </View>
      {aCarregar ? <Carregando forma="linhas" quantas={8} aoTentar={tentar} />
        : falhou ? <Empty icon="alert-circle-outline" title="Podcast unavailable" body={falhou}
          action={<Button onPress={tentar}>Try again</Button>} />
        : !episodios?.length ? <Empty icon="mic-outline" title="No episodes yet" body="This podcast hasn't published anything you can play." />
        : <>
          <UltimoEpisodio episodio={episodios[0]} podcast={cabeca} novo={eNovo(episodios[0])} estreita={estreita} more={more} notify={notify} />
          <View style={e.ferramentas}>
            <View accessibilityRole={'radiogroup' as any} accessibilityLabel="Filter episodes" style={styles.chips}>
              {FILTROS_DOS_EPISODIOS.map((f) => {
                const aceso = f.id === filtro;
                return <Pressable key={f.id} {...marcar('premir')} onPress={() => setFiltro(f.id)} accessibilityRole={'radio' as any} accessibilityState={{ checked: aceso }}
                  style={({ hovered }: any) => [styles.chip, hovered && styles.chipHover, aceso && { backgroundColor: COR.texto }]}>
                  <Text style={[styles.chipText, e.filtro, aceso && { color: COR.fundo }]}>{f.rotulo}</Text>
                </Pressable>;
              })}
            </View>
            <View style={e.pesquisa}><Field icon="search" placeholder="Search episodes" accessibilityLabel="Search episodes" value={termo} onChangeText={setTermo} /></View>
          </View>
          <View style={e.lista}>
            {lista.slice(0, aVista).map((ep, i) => <React.Fragment key={ep.id}>
              {meses[i] ? <Text accessibilityRole="header" style={e.mes}>{meses[i]}</Text> : null}
              <LinhaDoEpisodio episodio={ep} podcast={cabeca} novo={eNovo(ep)} estreita={estreita} more={more} />
            </React.Fragment>)}
            {lista.length ? null : <Text style={e.nenhum}>No episodes match.</Text>}
          </View>
        </>}
    </ContentScroll>
  </View>;
}

/** O menu de um episódio: o botão direito e o "…", como numa música. */
const abrirMenu = (more: MenuDaFaixa, ep: Episodio, podcast: Cabeca) =>
  more(faixaDoEpisodio(ep, podcast), undefined, { de: { tipo: 'podcast', nome: podcast.titulo, id: podcast.id } });

/** O último episódio, em destaque: a imagem, o resumo, e o play com onde ficou. */
function UltimoEpisodio({ episodio: ep, podcast, novo, estreita, more, notify }: {
  episodio: Episodio; podcast: Cabeca; novo: boolean; estreita: boolean; more: MenuDaFaixa; notify: (texto: string) => void;
}) {
  const { estado, aTocar, este } = useEstadoDoEpisodio(ep);
  const capa = capaComLado(ep.capa ?? podcast.capa, 300);
  const cor = useCorDoAmbiente(capa);
  const resumo = resumoDoEpisodio(ep.descricao);
  const acao = acaoDoEpisodio(estado, aTocar);
  const porNaFila = () => {
    if (useOuvirJuntos.getState().sessao) { avisarInfo("Podcasts can't play in a Jam."); return; }
    usePlayer.getState().addToQueue(faixaDoEpisodio(ep, podcast));
    if (!orbitar('fila', capa)) notify(fraseDaOrbita('fila', ep.titulo));
  };
  return <View {...({ onContextMenu: (ev: any) => { ev.preventDefault(); abrirMenu(more, ep, podcast); } } as any)}
    style={[e.ultimo, cor ? { backgroundImage: `linear-gradient(100deg, color-mix(in oklab, ${cor} 78%, ${COR.elevado}), ${COR.elevado} 74%)` } as any : null]}>
    <Capa uri={capa} lado={estreita ? 104 : 150} />
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={e.porCima}>
        {novo ? <View style={e.novo}><Text style={e.novoTexto}>NEW</Text></View> : null}
        <Text style={e.etiqueta}>Latest episode</Text>
        <Text style={e.data}>{legendaDoEpisodio(ep)}</Text>
      </View>
      <Text numberOfLines={2} style={e.tituloDoUltimo}>{ep.titulo}</Text>
      {resumo ? <Text numberOfLines={2} style={e.resumoDoUltimo}>{resumo}</Text> : null}
      <View style={e.accoesDoUltimo}>
        <Button icon={aTocar ? 'pause' : 'play'} onPress={() => tocarOuPausar(ep, podcast)}>{acao}</Button>
        <Button secondary disabled={este} onPress={porNaFila}>Add to queue</Button>
        {estado.tipo === 'a-meio' ? <Text style={e.estado}>{estado.falta}</Text>
          : estado.tipo === 'ouvido' ? <Text style={e.estado}>✓ Played</Text> : null}
      </View>
    </View>
  </View>;
}

/** Um episódio numa linha: a imagem (o play aparece nela), o título com o resumo, a data e onde ficou. */
const LinhaDoEpisodio = React.memo(function LinhaDoEpisodio({ episodio: ep, podcast, novo, estreita, more }: {
  episodio: Episodio; podcast: Cabeca; novo: boolean; estreita: boolean; more: MenuDaFaixa;
}) {
  const { estado, aTocar, este } = useEstadoDoEpisodio(ep);
  const ouvido = estado.tipo === 'ouvido';
  const ondeFicou = estado.tipo === 'a-meio' ? estado.falta : ouvido ? '✓ Played' : duracaoDoEpisodio(ep.duracaoS) ?? '';
  const data = dataDoEpisodio(ep.publicado) ?? '';
  const porBaixo = estreita ? [data, ondeFicou].filter(Boolean).join(' · ') : resumoDoEpisodio(ep.descricao);
  return <View {...marcar('episodio', este ? 'episodio-atual' : '')}
    {...({ onContextMenu: (ev: any) => { ev.preventDefault(); abrirMenu(more, ep, podcast); } } as any)} style={e.linha}>
    <Pressable onPress={() => tocarOuPausar(ep, podcast)} accessibilityRole="button"
      accessibilityLabel={`${acaoDoEpisodio(estado, aTocar)} ${ep.titulo}`} style={e.dentroDaLinha}>
      <View>
        <Capa uri={capaNaLista(ep.capa, podcast.capa, 120)} lado={52} />
        <View {...marcar('episodio-toca')} style={e.porCimaDaCapa}>
          <SimboloCentrado name={aTocar ? 'pause' : 'play'} size={20} color={COR.texto} />
        </View>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={e.linhaDoTitulo}>
          {novo ? <View style={e.ponto} /> : null}
          <Text numberOfLines={1} style={[e.titulo, ouvido && { color: COR.textoFraco }]}>{ep.titulo}</Text>
        </View>
        {porBaixo ? <Text numberOfLines={1} style={[e.descricao, ouvido && { color: COR.textoFraco }]}>{porBaixo}</Text> : null}
      </View>
      {estreita ? null : <>
        <Text numberOfLines={1} style={e.colunaDaData}>{data}</Text>
        <View style={e.colunaDoEstado}>
          <Text numberOfLines={1} style={e.data}>{ondeFicou}</Text>
          {estado.tipo === 'a-meio' && estado.fracao > 0
            ? <View style={e.barra}><View style={[e.cheio, { width: `${Math.round(estado.fracao * 100)}%` }]} /></View> : null}
        </View>
      </>}
    </Pressable>
    <View {...marcar('episodio-mais')}>
      <IconButton name="ellipsis-horizontal" label={`More options for ${ep.titulo}`} onPress={() => abrirMenu(more, ep, podcast)} foraDoTab />
    </View>
  </View>;
});

/** A ficha Podcasts da Library: os seguidos, com os episódios novos, e o Continue listening. */
export function PodcastsPage({ navigate }: { navigate: (r: Route) => void }) {
  const seguidos = usePodcasts((s) => s.seguidos);
  const feeds = usePodcasts((s) => s.feeds);
  const posicoes = usePodcasts((s) => s.posicoes);
  const continuar = aContinuar(posicoes);
  // Os episódios novos leem-se ao abrir a Library, no máximo uma vez por dia por podcast.
  useEffect(() => { void atualizarSeguidos(); }, []);
  const subtitulo = `${seguidos.length} ${seguidos.length === 1 ? 'podcast' : 'podcasts'}`;
  // O menu de um seguido (14/12, `lib/menuDoPodcast.ts`): o botão direito e o "…".
  const [menu, setMenu] = useState<{ p: PodcastSeguido; ponto: PontoNoEcra } | null>(null);
  const abrirMenu = (p: PodcastSeguido, ev?: any) => { ev?.preventDefault?.(); setMenu({ p, ponto: pontoDoEvento(ev) }); };
  // O de um episódio do Continue listening (15/12): ir ao podcast e tirá-lo dali.
  const [menuDoEpisodio, setMenuDoEpisodio] = useState<{
    p: PosicaoDoEpisodio; podcast: Podcast | null; linhas: ReturnType<typeof menuDoEpisodioAContinuar>; ponto: PontoNoEcra;
  } | null>(null);
  const abrirMenuDoEpisodio = (p: PosicaoDoEpisodio, ev?: any) => {
    ev?.preventDefault?.();
    const podcast = podcastDoEpisodio(p.episodioId);
    const c = usePlayer.getState().current;
    const linhas = menuDoEpisodioAContinuar({ temPodcast: !!podcast, noLeitor: c?.source === 'podcast' && c.sourceId === p.episodioId });
    if (linhas.length) setMenuDoEpisodio({ p, podcast, linhas, ponto: pontoDoEvento(ev) });
  };
  // Tirar fecha a linha e só depois a tira da lista; uma que chega depois de a página
  // abrir (o Undo) abre-se. O resto da lista desliza com elas.
  const [aSair, setASair] = useState<ReadonlySet<string>>(() => new Set());
  const aberta = useRef(false);
  useEffect(() => { aberta.current = true; }, []);
  const fecharESair = (chave: string, depois: () => void) => {
    setASair((antes) => new Set(antes).add(chave));
    setTimeout(() => {
      depois();
      setASair((antes) => { const n = new Set(antes); n.delete(chave); return n; });
    }, FECHAR_A_LINHA_MS);
  };
  const tirar = (p: PodcastSeguido) => fecharESair(p.id, () => tirarDaBiblioteca(p));
  // No rolo das outras fichas (15/12): com a margem da página, e rola com muitos podcasts.
  return <Page title="Library" subtitle={subtitulo} fichas={<FichasDaBiblioteca valor="podcasts" navigate={navigate} />}>
    <ContentScroll scrollKey="podcasts">
      <Revelar aberto={continuar.length > 0}>{() => <View style={{ marginBottom: ESP.xl }}>
        <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Continue listening</Text></View>
        {continuar.map((p) => <LinhaQueChega key={p.episodioId} chegou={aberta.current} sai={aSair.has(`e:${p.episodioId}`)}>{() =>
          <LinhaAContinuar p={p} aoMenu={(ev) => abrirMenuDoEpisodio(p, ev)} />}
        </LinhaQueChega>)}
      </View>}</Revelar>
      {seguidos.length ? <View style={e.lista}>
        {seguidos.map((p) => <LinhaQueChega key={p.id} chegou={aberta.current} sai={aSair.has(p.id)}>{() =>
          <SeguidoNaLista p={p} novos={textoDosNovos(novosDoSeguido(p, feeds))} aoAbrir={() => navigate(rotaDoPodcast(p))}
            aoMenu={(ev) => abrirMenu(p, ev)} />}
        </LinhaQueChega>)}
      </View> : <Empty icon="mic-outline" title="Follow a podcast" body="Search for one and press Follow: it shows up here, with its new episodes." />}
    </ContentScroll>
    {menu ? <MenuDeContexto
      rato={menu.ponto}
      rotulo={`Options for ${menu.p.titulo}`}
      cabecalho={<View style={e.cabecalhoDoMenu}>
        <Capa uri={menu.p.capa} lado={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={e.nome}>{menu.p.titulo}</Text>
          {menu.p.autor ? <Text numberOfLines={1} style={e.legenda}>{menu.p.autor}</Text> : null}
        </View>
      </View>}
      linhas={menuDoPodcast()}
      aoEscolher={(id) => {
        const p = menu.p;
        if (id === 'abrir') navigate(rotaDoPodcast(p));
        else if (id === 'tirar') tirar(p);
      }}
      aoFechar={() => setMenu(null)}
    /> : null}
    {menuDoEpisodio ? <MenuDeContexto
      rato={menuDoEpisodio.ponto}
      rotulo={`Options for ${menuDoEpisodio.p.titulo}`}
      cabecalho={<View style={e.cabecalhoDoMenu}>
        <Capa uri={menuDoEpisodio.p.capa} lado={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={e.nome}>{menuDoEpisodio.p.titulo}</Text>
          {menuDoEpisodio.p.podcastTitulo ? <Text numberOfLines={1} style={e.legenda}>{menuDoEpisodio.p.podcastTitulo}</Text> : null}
        </View>
      </View>}
      linhas={menuDoEpisodio.linhas}
      aoEscolher={(id) => {
        const { p, podcast } = menuDoEpisodio;
        if (id === 'abrir' && podcast) navigate(rotaDoPodcast(podcast));
        else if (id === 'tirar') fecharESair(`e:${p.episodioId}`, () => tirarDoContinuar(p));
      }}
      aoFechar={() => setMenuDoEpisodio(null)}
    /> : null}
  </Page>;
}

/** Quanto a linha leva a fechar antes de sair da lista (o `Revelar` fecha em 200 ms). */
const FECHAR_A_LINHA_MS = 220;

/** Uma linha que se abre se chega com a página aberta, e se fecha antes de sair. */
function LinhaQueChega({ chegou, sai, children }: { chegou: boolean; sai: boolean; children: () => React.ReactNode }) {
  const [montada, setMontada] = useState(!chegou);
  useEffect(() => { if (!montada) setMontada(true); }, []);
  return <Revelar aberto={montada && !sai}>{children}</Revelar>;
}

/** Um podcast seguido: abre a página; o botão direito e o "…" (que aparece no hover) abrem o menu. */
function SeguidoNaLista({ p, novos, aoAbrir, aoMenu }: {
  p: PodcastSeguido; novos: string | null; aoAbrir: () => void; aoMenu: (ev?: any) => void;
}) {
  return <View {...marcar('podcast-seguido')} {...({ onContextMenu: aoMenu } as any)} style={e.linha}>
    <Pressable {...marcar('premir')} onPress={aoAbrir} accessibilityRole="button" accessibilityLabel={p.titulo} style={[e.seguido, { flex: 1, minWidth: 0 }]}>
      <Capa uri={p.capa} lado={56} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={e.nome}>{p.titulo}</Text>
        <Text numberOfLines={1} style={e.legenda}>{novos ? <Text style={{ color: COR.metalClaro }}>● </Text> : null}{novos ?? p.autor}</Text>
      </View>
    </Pressable>
    <View {...marcar('episodio-mais')}>
      <IconButton name="ellipsis-horizontal" label={`More options for ${p.titulo}`} onPress={() => aoMenu()} foraDoTab />
    </View>
  </View>;
}

/** Um episódio a meio: toca (ou pausa); o botão direito e o "…" abrem o menu, como num seguido. */
function LinhaAContinuar({ p, aoMenu }: { p: PosicaoDoEpisodio; aoMenu: (ev?: any) => void }) {
  const { estado, aTocar, este } = useEstadoDoEpisodio({ id: p.episodioId, duracaoS: p.duracaoS });
  const legenda = [p.podcastTitulo, estado.tipo === 'a-meio' ? estado.falta : null].filter(Boolean).join(' · ');
  return <View {...marcar('podcast-seguido')} {...({ onContextMenu: aoMenu } as any)} style={e.linha}>
    <Pressable {...marcar('premir')} accessibilityRole="button" accessibilityLabel={`${aTocar ? 'Pause' : 'Play'} ${p.titulo}`}
      onPress={() => { if (este) void usePlayer.getState().togglePlay(); else void continuarEpisodio(p); }}
      style={[e.seguido, { flex: 1, minWidth: 0 }]}>
      <Capa uri={p.capa} lado={48} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[e.nome, este && { color: COR.metalClaro }]}>{p.titulo}</Text>
        <Text numberOfLines={1} style={e.legenda}>{legenda}</Text>
      </View>
      <Ionicons name={aTocar ? 'pause' : 'play'} size={18} color={COR.textoMedio} />
    </Pressable>
    <View {...marcar('episodio-mais')}>
      <IconButton name="ellipsis-horizontal" label={`More options for ${p.titulo}`} onPress={() => aoMenu()} foraDoTab />
    </View>
  </View>;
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

/**
 * O podcast no topo da pesquisa normal (14/12), por baixo do artista em destaque: só para
 * quem já usa podcasts, e só quando a pergunta é o nome dele ou de quem o faz.
 */
export function PodcastEmDestaque({ podcast, navigate }: { podcast: Podcast; navigate: (r: Route) => void }) {
  const abrir = () => navigate(rotaDoPodcast(podcast));
  // Como no cartão do artista: os botões estão lá dentro, por isso o cartão não é um botão.
  return <View style={e.destaque}>
    <Pressable onPress={abrir} accessibilityRole="link" accessibilityLabel={`Open ${podcast.titulo}`}
      style={({ hovered, focused }: any) => [e.destaqueDentro, (hovered || focused) && { opacity: 0.88 }]}>
      <Capa uri={capaComLado(podcast.capa, 200)} lado={72} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={e.etiqueta}>PODCAST</Text>
        <Text numberOfLines={1} style={e.destaqueNome}>{podcast.titulo}</Text>
        {podcast.autor ? <Text numberOfLines={1} style={e.legenda}>{podcast.autor}</Text> : null}
      </View>
    </Pressable>
    <View style={e.accoes}>
      <SeguirPequeno podcast={podcast} />
      <Button secondary icon="mic-outline" onPress={abrir}>Open</Button>
    </View>
  </View>;
}

function SeguirPequeno({ podcast }: { podcast: Podcast }) {
  const seguido = usePodcasts((s) => s.seguidos.some((x) => x.id === podcast.id));
  return <Button secondary marcado={seguido} onPress={() => seguirOPodcast(podcast)}>{seguido ? 'Following' : 'Follow'}</Button>;
}

function Capa({ uri, lado }: { uri: string | null; lado: number }) {
  return <View style={{ width: lado, height: lado, borderRadius: RAIO.cartao, overflow: 'hidden', backgroundColor: COR.metalEscuro, alignItems: 'center', justifyContent: 'center' }}>
    {uri ? <img src={uri} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" draggable={false}
      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      : <Ionicons name="mic-outline" size={lado / 2.6} color={COR.textoFraco} />}
  </View>;
}

const e = StyleSheet.create({
  lista: { paddingBottom: ESP.xxxl },
  topo: { flexDirection: 'row', alignItems: 'center', gap: ESP.xl, marginBottom: ESP.xl },
  accoes: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm },
  // O podcast no topo da pesquisa normal, com o desenho do cartão do artista.
  destaque: {
    flexDirection: 'row', alignItems: 'center', gap: ESP.xl, padding: ESP.lg, paddingRight: ESP.xl, marginBottom: ESP.xl,
    borderRadius: RAIO.superficie, borderWidth: 1, borderColor: COR.linhaSuave, backgroundColor: 'rgba(255,255,255,0.03)', maxWidth: 760,
  },
  destaqueDentro: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: ESP.xl },
  destaqueNome: { ...TIPO.titulo, color: COR.texto, marginTop: 2 },
  // O último episódio.
  ultimo: { flexDirection: 'row', alignItems: 'center', gap: ESP.xl, padding: ESP.lg, borderRadius: 14, overflow: 'hidden', backgroundColor: COR.elevado, marginBottom: ESP.xl },
  porCima: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: ESP.sm },
  etiqueta: { ...TIPO.micro, color: COR.textoMedio },
  novo: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: COR.texto },
  novoTexto: { ...TIPO.micro, color: COR.fundo, letterSpacing: 0.7 },
  tituloDoUltimo: { ...TIPO.titulo, color: COR.texto, lineHeight: 27, marginTop: 7 },
  resumoDoUltimo: { ...TIPO.corpo, color: 'rgba(233,234,238,0.78)', lineHeight: 20, maxWidth: 620, marginTop: 6 },
  accoesDoUltimo: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: ESP.sm, marginTop: 14 },
  estado: { ...TIPO.legenda, color: COR.textoMedio, marginLeft: ESP.xs, fontVariant: ['tabular-nums'] },
  // Os filtros e a pesquisa.
  ferramentas: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: ESP.md, marginBottom: ESP.sm },
  filtro: { fontWeight: '600', color: COR.texto },
  pesquisa: { width: 250 },
  mes: { ...TIPO.legenda, color: COR.textoFraco, fontWeight: '600', paddingHorizontal: ESP.sm, paddingTop: ESP.md, paddingBottom: 6 },
  nenhum: { ...TIPO.corpo, color: COR.textoMedio, paddingHorizontal: ESP.sm, paddingVertical: ESP.xxl },
  // As linhas.
  linha: { flexDirection: 'row', alignItems: 'center', borderRadius: RAIO.cartao, paddingRight: ESP.xs },
  dentroDaLinha: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: ESP.lg, padding: ESP.sm },
  porCimaDaCapa: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO.cartao, backgroundColor: 'rgba(6,6,8,0.5)' },
  linhaDoTitulo: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm },
  ponto: { width: 7, height: 7, borderRadius: 4, backgroundColor: COR.metalClaro },
  titulo: { ...TIPO.corpo, color: COR.texto, fontWeight: '600', lineHeight: 19, flexShrink: 1 },
  descricao: { ...TIPO.legenda, color: COR.textoMedio, marginTop: 2 },
  data: { ...TIPO.legenda, color: COR.textoMedio, fontVariant: ['tabular-nums'] },
  colunaDaData: { ...TIPO.legenda, color: COR.textoMedio, width: 84, fontVariant: ['tabular-nums'] },
  colunaDoEstado: { width: 118 },
  barra: { width: 96, height: 3, borderRadius: 2, backgroundColor: 'rgba(233,234,238,0.18)', overflow: 'hidden', marginTop: 5 },
  cheio: { height: 3, backgroundColor: COR.texto },
  seguido: { flexDirection: 'row', alignItems: 'center', gap: ESP.md, paddingVertical: ESP.sm, paddingHorizontal: ESP.sm, borderRadius: RAIO.cartao },
  cabecalhoDoMenu: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nome: { ...TIPO.corpo, color: COR.texto, fontWeight: '700' },
  legenda: { ...TIPO.legenda, color: COR.textoFraco, marginTop: 2 },
});
