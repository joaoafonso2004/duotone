import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { FichaDaHome } from '../components/FichasDaHome';
import { abrirHistoriaDoAno, useAnoNaHome } from '../components/HistoriaDoAno';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaQuadradaGrande } from '../lib/capaGrande';
import { grelhaQueEnche } from '../lib/grelhaDeCartoes';
import { alternarGuardada } from '../lib/guardarFaixa';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { avisarErro } from '../lib/avisoDeRemocao';
import type { Lancamento } from '../lib/novosLancamentos';
import { rotuloDaOrigem } from '../lib/origemDaFila';
import { ESPERA_DO_REFRAO_MS, letraDoTitulo, rolarDoPalco, VOLTA_DA_COR_MS } from '../lib/salaDoPalco';
import { trackKey } from '../lib/shuffle';
import { usePlayer } from '../state/player';
import { ouvirRefrao, pararRefrao, temRefrao, useRefrao } from '../state/refrao';
import { savedKey, useSaved } from '../state/saved';
import { useMisturaDoDia } from '../state/misturaDoDia';
import { useSalaDoPalco } from '../state/salaDoPalco';
import type { Track } from '../types';
import { CapaDoDescobrirDoPc, CapaDoModoDoPc, capasDe } from './CapasDaHome.web';
import { rodarReflexo } from './DiscoDeMetal.web';
import { estilos as estilosDasFichas, FichaDoPc } from './FichasDaBiblioteca.web';
import { usePainelDoLeitor } from './estadoDoPainel.web';
import { IconePlayPause } from './IconesDeEstado.web';
import { COR, ESP, FONT, RAIO, TIPO } from './tokens.web';
import { Artwork, capaDaFaixa, marcar, PlayDoCartao } from './ui.web';
import { Revelar } from './Revelar.web';

/**
 * O Palco (8/12, a Home do PC, `docs/home-pc-palco-maquete.html`, "Sim, faz" do João):
 * o primeiro ecrã é o que toca em grande, por cima da sala que tem as cores dele
 * (`SalaDoPalco.web.tsx`). Por baixo, o "Made for you today" e o "Jump back in", e
 * depois as prateleiras de sempre, que passam por cima da sala a escurecer.
 *
 * Aqui vivem as peças do palco; a página é a `SearchPage` (a pesquisa continua lá).
 */

/** O contorno do "Your 2026": as cores das fitas da story, sem o roxo (o PC não tem roxo). */
const CORES_DO_ANO = 'linear-gradient(90deg, #6fd3e6, #e98fd0)';

/** As fichas do topo (as do iPhone, `FichasDaHome.tsx`): All, Your 2026 (na época), Mixes, New. */
export function FichasDoPalco({ valor, aoEscolher }: { valor: FichaDaHome; aoEscolher: (f: FichaDaHome) => void }) {
  const ano = useAnoNaHome((s) => s.ano);
  const ficha = (id: FichaDaHome, rotulo: string) => {
    const on = valor === id;
    // Na escolhida volta ao All, como no iPhone.
    return <FichaDoPc key={id} on={on} rotulo={rotulo} aoPremir={() => aoEscolher(on && id !== 'tudo' ? 'tudo' : id)} />;
  };
  return <View style={estilosDasFichas.fichas}>
    {ficha('tudo', 'All')}
    {ano !== null ? <Pressable {...marcar('premir')} accessibilityRole="button" accessibilityLabel={`Watch your ${ano}`}
      onPress={() => abrirHistoriaDoAno(ano)} style={[estilos.contornoDoAno, { backgroundImage: CORES_DO_ANO } as any]}>
      <View style={estilos.dentroDoAno}><Text style={estilosDasFichas.fichaTexto}>{`Your ${ano}`}</Text></View>
    </Pressable> : null}
    {ficha('misturas', 'Mixes')}
    {ficha('novo', 'New')}
  </View>;
}

const semMovimento = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/**
 * O que toca, em grande: a capa a inclinar-se com o rato, o título, o play de metal,
 * guardar e a letra. Com o rato numa música de uma prateleira, mostra essa (o refrão
 * dela está a chegar); sem nada no leitor, a Daily mix. Sem as duas, não há palco.
 */
export function HeroiDoPalco({ misturaDoDia }: { misturaDoDia: readonly Track[] }) {
  const atual = usePlayer((s) => s.current);
  const aTocar = usePlayer((s) => s.isPlaying);
  const origem = usePlayer((s) => s.origemDaFila);
  const sugeridas = usePlayer((s) => s.sugeridas);
  const doRadio = usePlayer((s) => s.doRadio);
  const emFoco = useSalaDoPalco((s) => s.foco?.faixa ?? null);
  const guardada = useSaved((s) => !!atual && s.keys.has(savedKey(atual)));
  const capa = useRef<HTMLElement | null>(null);
  const brilho = useRef<HTMLElement | null>(null);
  const reflexo = useRef<HTMLElement | null>(null);

  // A capa inclina-se para o rato (no máximo 12°), e a luz anda por cima dela.
  // Direto no DOM, um fotograma por movimento: nada disto passa pelo React.
  useEffect(() => {
    if (semMovimento()) return;
    let pedido = 0;
    let ultimo: PointerEvent | null = null;
    const aplicar = () => {
      pedido = 0;
      const el = capa.current;
      const e = ultimo;
      if (!el || !e) return;
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const dx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 420));
      const dy = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / 300));
      el.style.transform = `perspective(900px) rotateY(${dx * 12}deg) rotateX(${-dy * 10}deg)`;
      if (brilho.current) brilho.current.style.backgroundImage = `radial-gradient(60% 60% at ${50 + dx * 45}% ${50 + dy * 45}%, rgba(255,255,255,.2), transparent 60%)`;
    };
    const mexer = (e: PointerEvent) => { ultimo = e; if (!pedido) pedido = requestAnimationFrame(aplicar); };
    window.addEventListener('pointermove', mexer, { passive: true });
    return () => { window.removeEventListener('pointermove', mexer); cancelAnimationFrame(pedido); };
  }, []);

  // O laço de luz do disco roda quando o play muda (o mesmo da barra do leitor).
  const antes = useRef(aTocar);
  useEffect(() => {
    if (antes.current === aTocar) return;
    antes.current = aTocar;
    rodarReflexo(reflexo.current, aTocar);
  }, [aTocar]);

  const faixa = emFoco ?? atual;
  const doDia = !faixa && misturaDoDia.length > 0;
  if (!faixa && !doDia) return null;

  // A etiqueta em pedaços (o estado, e de onde vem, como no Now Playing): cada um
  // traduz-se sozinho, e o nome da lista é conteúdo.
  let estado = 'Made for you today';
  let deOnde: { antes: string; nome: string } | null = null;
  if (emFoco) estado = 'Chorus preview';
  else if (atual) {
    const chave = trackKey(atual);
    estado = aTocar ? 'Playing' : 'Paused';
    deOnde = rotuloDaOrigem(origem, { sugerida: sugeridas.includes(chave), doRadio: doRadio.includes(chave) });
  }
  const titulo = faixa ? tituloDaFaixa(faixa) : 'Your Daily mix';
  const artista = faixa ? displayArtist(faixa) : artistasDe(misturaDoDia);
  const daCapa = faixa ?? misturaDoDia[0]!;
  const grande = { ...daCapa, artworkUrl: capaQuadradaGrande(daCapa.artworkUrl, 480) ?? capaDaFaixa(daCapa) };
  const tocar = () => {
    if (atual) { void usePlayer.getState().togglePlay(); return; }
    const leitor = usePlayer.getState();
    void leitor.tocarLista([...misturaDoDia], leitor.shuffle, leitor.shuffleInteligente, { tipo: 'prateleira', nome: 'Daily mix' });
  };
  const guardar = () => {
    if (!atual) return;
    void alternarGuardada(atual).catch((e) => avisarErro(mensagemDeErro(e, "Couldn't update your library.")));
  };
  const abrirLetra = () => { const p = usePainelDoLeitor.getState(); p.mudarAba('letras'); p.abrir(); };

  return <View {...marcar('palco-heroi')} style={estilos.heroi}>
    <View ref={capa as any} {...marcar('palco-capa')} style={estilos.capa}>
      <Artwork track={grande} size={LADO_DA_CAPA} />
      <View ref={brilho as any} pointerEvents="none" style={estilos.brilho} />
    </View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={estilos.etiqueta}>{estado}{deOnde ? <>{' · '}<Text>{deOnde.antes}</Text>{' '}{deOnde.nome}</> : null}</Text>
      <Text numberOfLines={2} style={[estilos.titulo, { fontSize: letraDoTitulo(titulo), lineHeight: Math.round(letraDoTitulo(titulo) * 1.04) }]}>{titulo}</Text>
      {artista ? <Text numberOfLines={1} style={estilos.artista}>{artista}</Text> : null}
      <View style={estilos.acoes}>
        <Pressable accessibilityRole="button" accessibilityLabel={atual ? (aTocar ? 'Pause' : 'Play') : 'Play Daily mix'}
          onPress={tocar} {...marcar('disco-metal')}
          style={({ pressed }: any) => [estilos.disco, pressed && { transform: [{ scale: 0.97 }] }]}>
          <View ref={reflexo as any} {...marcar('reflexo')} />
          <View style={{ zIndex: 1 }}><IconePlayPause tocando={!!atual && aTocar} tamanho={22} /></View>
        </Pressable>
        {atual ? <>
          <Pressable {...marcar('premir')} accessibilityRole="button" accessibilityState={{ selected: guardada }} onPress={guardar}
            style={({ hovered }: any) => [estilos.botao, hovered && estilos.botaoHover]}>
            <Ionicons name={guardada ? 'heart' : 'heart-outline'} size={16} color={COR.texto} />
            <Text style={estilos.botaoTexto}>{guardada ? 'Saved' : 'Save'}</Text>
          </Pressable>
          <Pressable {...marcar('premir')} accessibilityRole="button" onPress={abrirLetra}
            style={({ hovered }: any) => [estilos.botao, hovered && estilos.botaoHover]}>
            <Ionicons name="text-outline" size={16} color={COR.texto} />
            <Text style={estilos.botaoTexto}>Lyrics</Text>
          </Pressable>
        </> : null}
      </View>
    </View>
  </View>;
}

function artistasDe(faixas: readonly Track[]): string {
  const nomes: string[] = [];
  for (const f of faixas) {
    const n = displayArtist(f);
    if (n && n !== 'Unknown artist' && !nomes.includes(n)) nomes.push(n);
    if (nomes.length >= 3) break;
  }
  return nomes.join(', ');
}

/** Quantos lançamentos entram na linha (os outros ficam na prateleira, na ficha New). */
const LANCAMENTOS_NA_LINHA = 4;

/**
 * "Made for you today" (a Home A do iPhone, `FeitoParaHoje.tsx`): a Daily mix, o
 * Discover daily e os lançamentos novos dos teus artistas, em capas grandes que
 * enchem a linha. As misturas tocam; um lançamento abre a pré-visualização do disco.
 *
 * O F3 da Home com vida (10/12, `docs/home-pc-viva-maquete.html`): com dois modos de
 * escuta ou mais, uma Daily mix por modo (a foto do artista que mais pesa e a risca
 * "Daily mix N"); o Discover daily com a capa dele, e os lançamentos com a etiqueta.
 */
export function FeitoParaHojeDoPc({ misturaDoDia, descobrir, lancamentos, comLancamentos, aoAbrirLancamento, aoMenuDoLancamento }: {
  misturaDoDia: readonly Track[]; descobrir: readonly Track[];
  lancamentos: readonly { lancamento: Lancamento; novo: boolean }[];
  comLancamentos: boolean;
  aoAbrirLancamento: (l: Lancamento) => void;
  aoMenuDoLancamento: (l: Lancamento, e: any) => void;
}) {
  const [largura, setLargura] = useState(0);
  const { colunas, lado } = grelhaQueEnche(largura, 150, ESP.lg, { minColunas: 3, maxColunas: 6 });
  const modos = useMisturaDoDia((s) => s.modos);
  const tocar = (faixas: readonly Track[], nome: string) => {
    const leitor = usePlayer.getState();
    void leitor.tocarLista([...faixas], leitor.shuffle, leitor.shuffleInteligente, { tipo: 'prateleira', nome });
  };
  const cartoes: React.ReactNode[] = [];
  if (misturaDoDia.length && modos.length >= 2) {
    modos.forEach((m, i) => {
      const com = m.artistas[2];
      cartoes.push(<CartaoDeHoje key={`modo:${i}`} lado={lado} rotulo="New today" nome={m.nome}
        legenda={com ? `${m.faixas.length} songs · with ${com}` : `${m.faixas.length} songs`}
        capas={[]} capaPropria={<CapaDoModoDoPc modo={m} numero={i + 1} lado={lado} />}
        aoTocar={() => tocar(m.faixas, `Daily mix ${i + 1}`)} />);
    });
  } else if (misturaDoDia.length) cartoes.push(<CartaoDeHoje key="dia" lado={lado} rotulo="Daily mix" nome="Your Daily mix" legenda={artistasDe(misturaDoDia)}
    capas={capasDe(misturaDoDia)} aoTocar={() => tocar(misturaDoDia, 'Daily mix')} />);
  if (descobrir.length) cartoes.push(<CartaoDeHoje key="descobrir" lado={lado} rotulo="New every day" nome="Discover daily" legenda={`${descobrir.length} songs`}
    capas={[]} capaPropria={<CapaDoDescobrirDoPc quantas={descobrir.length} lado={lado} />} aoTocar={() => tocar(descobrir, 'Discover daily')} />);
  if (comLancamentos) {
    for (const { lancamento: l, novo } of lancamentos.slice(0, LANCAMENTOS_NA_LINHA)) {
      cartoes.push(<CartaoDeHoje key={l.id} lado={lado} rotulo={novo ? `New ${l.tipo === 'EP' ? 'EP' : l.tipo.toLowerCase()}` : l.tipo}
        nome={l.titulo} legenda={l.artista} capas={l.capa ? [l.capa] : []}
        etiqueta={novo ? (l.tipo === 'EP' ? 'NEW EP' : `NEW ${l.tipo.toUpperCase()}`) : undefined}
        aoAbrir={() => aoAbrirLancamento(l)} aoMenu={(e) => aoMenuDoLancamento(l, e)} />);
    }
  }
  // Chega com a rede a abrir o lugar, e o resto da Home desce com ele (8/12, `Revelar`).
  return <Revelar aberto={cartoes.length > 0}>{() => <View {...marcar('bloco')} style={{ marginBottom: ESP.xxl }}>
    <Text accessibilityRole="header" style={estilos.tituloDaSeccao}>Made for you today</Text>
    <View style={estilos.linhaDeHoje} onLayout={(e) => { const w = e.nativeEvent.layout.width; setLargura((a) => (Math.abs(a - w) > 1 ? w : a)); }}>
      {cartoes.slice(0, colunas)}
    </View>
  </View>}</Revelar>;
}

function CartaoDeHoje({ lado, rotulo, nome, legenda, capas, aoTocar, aoAbrir, aoMenu, capaPropria, etiqueta }: {
  lado: number; rotulo: string; nome: string; legenda: string; capas: readonly string[];
  /** Uma mistura: o cartão inteiro toca. */
  aoTocar?: () => void;
  /** Um lançamento: o cartão abre o disco. */
  aoAbrir?: () => void;
  aoMenu?: (e: any) => void;
  /** Uma capa desenhada (a Daily mix de um modo, a do Discover daily) em vez das imagens. */
  capaPropria?: React.ReactNode;
  /** "NEW SINGLE" por cima da capa de um lançamento novo. */
  etiqueta?: string;
}) {
  const mosaico = capas.length >= 4;
  return <Pressable {...marcar('cartao')} accessibilityRole="button" accessibilityLabel={`${nome}, ${rotulo}`}
    onPress={aoTocar ?? aoAbrir}
    onContextMenu={((e: any) => { if (!aoMenu) return; e.preventDefault(); aoMenu(e); }) as any}
    style={{ width: lado }}>
    <View style={[estilos.capaDeHoje, { width: lado, height: lado }]}>
      {capaPropria ? capaPropria : capas.length === 0
        ? <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="disc-outline" size={36} color={COR.textoFraco} /></View>
        : (mosaico ? capas.slice(0, 4) : capas.slice(0, 1)).map((c, i) => (
          <Image key={`${i}:${c}`} source={{ uri: c }} resizeMode="cover"
            style={mosaico ? { width: lado / 2, height: lado / 2 } : StyleSheet.absoluteFill} />
        ))}
      {etiqueta ? <View pointerEvents="none" style={estilos.seloDeHoje}><Text style={estilos.seloDeHojeTexto}>{etiqueta}</Text></View> : null}
      {aoTocar ? <PlayDoCartao lado="esquerda" /> : null}
    </View>
    <Text numberOfLines={1} style={estilos.rotuloDeHoje}>{rotulo}</Text>
    <Text numberOfLines={1} style={estilos.nomeDeHoje}>{nome}</Text>
    {legenda ? <Text numberOfLines={1} style={estilos.legendaDeHoje}>{legenda}</Text> : null}
  </Pressable>;
}

/**
 * O rato nas capas da Home: a sala pinta-se com a capa por baixo dele, e parado numa
 * música `ESPERA_DO_REFRAO_MS` toca o refrão dela (a pré-escuta de 25/10). Sair da capa
 * cala o refrão que o rato começou (o que se pediu no auscultador fica) e, passado
 * `VOLTA_DA_COR_MS`, a sala volta ao que toca: de capa em capa a cor desliza.
 *
 * **O custo**: o mesmo de carregar no auscultador, e só com o rato parado numa capa
 * (passar por cima não pede nada). O ponto do refrão fica 60 dias no aparelho.
 *
 * Um ouvinte só, na raiz da Home (delegação): as capas não sabem disto. A música sai
 * do `data-yt` do cartão (`faixaDoRato`), e a capa da imagem que ele já mostra.
 */
export function useRatoNasCapas(raiz: React.RefObject<HTMLElement | null>, faixaDoId: (id: string) => Track | null): void {
  const procurar = useRef(faixaDoId);
  procurar.current = faixaDoId;
  useEffect(() => {
    const el = raiz.current;
    if (!el) return;
    let cartao: HTMLElement | null = null;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let volta: ReturnType<typeof setTimeout> | undefined;
    let doRato: string | null = null;
    const calarODoRato = () => {
      if (doRato && useRefrao.getState().faixa?.sourceId === doRato) pararRefrao();
      doRato = null;
    };
    const entrar = (e: PointerEvent) => {
      const c = (e.target as HTMLElement | null)?.closest?.('[data-dt~="cartao"]') as HTMLElement | null;
      if (!c || c === cartao || !el.contains(c)) return;
      clearTimeout(espera);
      clearTimeout(volta);
      calarODoRato();
      cartao = c;
      const img = c.querySelector('img');
      const capa = img?.currentSrc || img?.getAttribute('src') || null;
      if (!capa) return;
      const id = c.getAttribute('data-yt');
      const faixa = id ? procurar.current(id) : null;
      const comRefrao = temRefrao(faixa) ? faixa : null;
      useSalaDoPalco.setState({ foco: { capa, faixa: comRefrao } });
      if (!comRefrao) return;
      espera = setTimeout(() => {
        if (cartao !== c || useRefrao.getState().faixa?.sourceId === comRefrao.sourceId) return;
        ouvirRefrao(comRefrao);
        doRato = comRefrao.sourceId;
      }, ESPERA_DO_REFRAO_MS);
    };
    const sair = (e: PointerEvent) => {
      if (!cartao) return;
      const para = e.relatedTarget as Node | null;
      if (para && cartao.contains(para)) return;
      cartao = null;
      clearTimeout(espera);
      calarODoRato();
      clearTimeout(volta);
      volta = setTimeout(() => useSalaDoPalco.setState({ foco: null }), VOLTA_DA_COR_MS);
    };
    el.addEventListener('pointerover', entrar);
    el.addEventListener('pointerout', sair);
    return () => {
      el.removeEventListener('pointerover', entrar);
      el.removeEventListener('pointerout', sair);
      clearTimeout(espera);
      clearTimeout(volta);
      calarODoRato();
      useSalaDoPalco.setState({ foco: null });
    };
  }, [raiz]);
}

/**
 * O rolar da Home: o palco sobe e apaga-se, e a sala escurece (`veu`). Escreve variáveis de CSS na raiz (o CSS faz o resto), um
 * fotograma por evento, sem passar pelo React. `cheio`: a pesquisar, a sala fica escura,
 * haja o rolar que houver.
 */
export function useRolarDoPalco(raiz: React.RefObject<HTMLElement | null>, cheio: boolean): void {
  useEffect(() => {
    const el = raiz.current;
    const rolo = el?.querySelector('[data-dt~="rolo-da-pagina"]') as HTMLElement | null;
    if (!el || !rolo) return;
    let pedido = 0;
    const aplicar = () => {
      pedido = 0;
      const r = rolarDoPalco(rolo.scrollTop);
      el.style.setProperty('--palco-heroi', String(r.heroi));
      el.style.setProperty('--palco-subida', `${r.subida}px`);
      const veu = cheio ? 1 : r.veu;
      if (Math.abs(useSalaDoPalco.getState().veu - veu) > 0.01 || (veu === 0 && useSalaDoPalco.getState().veu !== 0)) useSalaDoPalco.setState({ veu });
    };
    const rolar = () => { if (!pedido) pedido = requestAnimationFrame(aplicar); };
    rolo.addEventListener('scroll', rolar, { passive: true });
    aplicar();
    return () => { rolo.removeEventListener('scroll', rolar); cancelAnimationFrame(pedido); };
  }, [raiz, cheio]);
  // A sair da Home, a sala (que pode ficar a apagar-se) volta sem véu.
  useEffect(() => () => useSalaDoPalco.setState({ veu: 0 }), []);
}

/** Um mapa do id de cada música das prateleiras para a música (o refrão precisa dela inteira). */
export function useFaixasPorId(listas: readonly (readonly Track[])[]): (id: string) => Track | null {
  return useMemo(() => {
    const m = new Map<string, Track>();
    for (const l of listas) for (const t of l) if (t.source === 'youtube' && !m.has(t.sourceId)) m.set(t.sourceId, t);
    return (id: string) => m.get(id) ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as listas mudam por referência
  }, listas);
}

const LADO_DA_CAPA = 232;

const estilos = StyleSheet.create({
  contornoDoAno: { height: 32, borderRadius: RAIO.pilula, padding: 1.5 },
  dentroDoAno: { flex: 1, borderRadius: RAIO.pilula, paddingHorizontal: 13, justifyContent: 'center', backgroundColor: 'rgba(12,12,16,.92)' },

  heroi: { flexDirection: 'row', alignItems: 'center', gap: 34, minHeight: 300, paddingTop: ESP.sm, paddingBottom: ESP.xl },
  capa: { width: LADO_DA_CAPA, height: LADO_DA_CAPA, borderRadius: RAIO.cartao, overflow: 'hidden', flexShrink: 0,
    boxShadow: '0 30px 60px rgba(0,0,0,.55)' } as any,
  brilho: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, mixBlendMode: 'screen' } as any,
  etiqueta: { ...TIPO.micro, fontSize: 11, color: 'rgba(233,234,238,.78)' },
  titulo: { fontFamily: FONT.display, fontWeight: '800', letterSpacing: -1.5, color: COR.texto, marginTop: ESP.md, marginBottom: 6,
    textShadow: '0 4px 30px rgba(0,0,0,.35)' } as any,
  artista: { fontFamily: FONT.body, fontSize: 18, fontWeight: '500', color: 'rgba(233,234,238,.85)' },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 22 },
  disco: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  botao: { height: 38, paddingHorizontal: ESP.lg, borderRadius: RAIO.pilula, borderWidth: 1, borderColor: 'rgba(255,255,255,.18)',
    backgroundColor: 'rgba(10,10,14,.35)', flexDirection: 'row', alignItems: 'center', gap: ESP.sm },
  botaoHover: { backgroundColor: 'rgba(24,24,30,.7)' },
  botaoTexto: { fontFamily: FONT.body, fontSize: 13, fontWeight: '600', color: COR.texto },

  tituloDaSeccao: { ...TIPO.titulo, color: COR.texto, marginBottom: ESP.md },
  linhaDeHoje: { flexDirection: 'row', gap: ESP.lg },
  capaDeHoje: { borderRadius: RAIO.cartao, overflow: 'hidden', backgroundColor: COR.elevado, flexDirection: 'row', flexWrap: 'wrap' },
  rotuloDeHoje: { ...TIPO.micro, color: COR.textoFraco, marginTop: ESP.sm },
  nomeDeHoje: { ...TIPO.corpo, color: COR.texto, fontWeight: '600', marginTop: 2 },
  legendaDeHoje: { ...TIPO.legenda, color: COR.textoMedio },
  seloDeHoje: { position: 'absolute', left: ESP.sm, top: ESP.sm, paddingHorizontal: 7, paddingVertical: 3, borderRadius: RAIO.ctrl,
    backgroundColor: 'rgba(207,216,255,0.95)' },
  seloDeHojeTexto: { fontFamily: FONT.body, fontSize: 10, fontWeight: '700', letterSpacing: 0.6, color: '#06101F' },
});
