import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SecaoDaHome } from '../lib/aparencia';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import type { DiscoveryContext } from '../lib/contextoDaDescoberta';
import type { AlbumDeQueGostas, ArtistaParaTi } from '../lib/homeViva';
import type { OrigemDaFila } from '../lib/origemDaFila';
import { artistasDaMistura } from '../lib/seccoesDaHome';
import { marcarVista } from '../state/contadorDasSeccoes';
import type { Track } from '../types';
import { comecarArrasto } from './Arrastar.web';
import { CapaDaMisturaDoPc, CapaDoRadioDoPc, CirculoDoArtistaDoPc } from './CapasDaHome.web';
import { Revelar } from './Revelar.web';
import { COR, ESP, RAIO, TIPO } from './tokens.web';
import { Artwork, capaDaFaixa, faixaDoRato, marcar, PlayDoCartao, SetaDaPrateleira, useCarrossel } from './ui.web';

/**
 * As secções da Home com vida que não são uma prateleira de músicas (10/12, fase 6;
 * `docs/home-pc-viva-maquete.html`): os rádios R2 e as misturas M2, o "Start listening"
 * em colunas de três linhas, os álbuns de que se gosta e os artistas em círculos. Cada
 * forma é a do iPhone (`SearchScreen.tsx`), no carrossel do PC (as setas e o arrasto da
 * `Shelf`). As músicas soltas (Picked for today, More like, os amigos) são a `Shelf`.
 */

/** O lado das capas, o mesmo da `Shelf`. */
const LADO = 148;

type Arrastou = { current: boolean };

/** O carrossel de uma secção: o título (ou um desenhado), a nota, as setas e as capas. */
function Carrossel({ titulo, nota, cabecalho, children }: {
  titulo: string; nota?: string; cabecalho?: React.ReactNode;
  children: (arrastou: Arrastou) => React.ReactNode;
}) {
  const { ref, podeEsquerda, podeDireita, deslizar, arrastou } = useCarrossel();
  const rola = podeEsquerda || podeDireita;
  return <View {...marcar('bloco')} style={{ marginBottom: ESP.xxl }}>
    <View style={estilos.cabeca}>
      {cabecalho ?? <>
        <Text accessibilityRole="header" style={estilos.titulo}>{titulo}</Text>
        {nota ? <Text style={estilos.nota}>{nota}</Text> : null}
      </>}
      <View style={{ flex: 1 }} />
      {rola ? <View style={{ flexDirection: 'row', gap: ESP.sm }}>
        <SetaDaPrateleira sentido={-1} activa={podeEsquerda} aoCarregar={() => deslizar(-1)} />
        <SetaDaPrateleira sentido={1} activa={podeDireita} aoCarregar={() => deslizar(1)} />
      </View> : null}
    </View>
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: ESP.lg, paddingRight: ESP.xxxl }}>
      {children(arrastou)}
    </ScrollView>
  </View>;
}

type Mistura = { id: string; nome: string; faixas: Track[] };

/**
 * Os rádios (R2: as caras no quadrado da cor do artista) e as misturas (M2: uma capa com
 * a risca do nome): "Radio", "Your mixes" e "Decades". Abrir é o clique; tocar é o play.
 */
export function MisturasDaHome({ titulo, nota, misturas, forma, aoAbrir, aoTocar, aoMenu, escolhido }: {
  titulo: string; nota?: string; misturas: readonly Mistura[]; forma: 'radio' | 'mistura';
  aoAbrir: (m: Mistura) => void; aoTocar: (m: Mistura) => void;
  aoMenu?: (m: Mistura, e: any) => void; escolhido?: string | null;
}) {
  return <Revelar aberto={misturas.length > 0}>{() => <Carrossel titulo={titulo} nota={nota}>{(arrastou) => misturas.map((m) => {
    const artista = forma === 'radio' ? m.nome.replace(/ radio$/i, '') : '';
    const nomes = artistasDaMistura(m.faixas, artista);
    const capa = m.faixas.map(capaDaFaixa).find((c) => !!c) ?? null;
    // Sem o papel de botão: o play lá dentro já é um (um botão não leva outro).
    return <Pressable key={m.id} {...marcar('cartao', escolhido === m.id ? 'com-menu' : '')}
      accessibilityLabel={m.nome}
      onPress={() => { if (!arrastou.current) aoAbrir(m); }}
      onContextMenu={((e: any) => { if (!aoMenu) return; e.preventDefault(); aoMenu(m, e); }) as any}
      style={({ hovered, pressed }: any) => [estilos.cartao, hovered && estilos.cartaoHover, pressed && estilos.premido]}>
      <View>
        {forma === 'radio'
          ? <CapaDoRadioDoPc artista={artista} vizinhos={nomes.slice(0, 2)} lado={LADO} />
          : <CapaDaMisturaDoPc capa={capa} nome={m.nome} lado={LADO} />}
        <PlayDoCartao aoTocar={() => aoTocar(m)} rotulo={`Play ${m.nome}`} />
      </View>
      <Text numberOfLines={1} style={estilos.nome}>{m.nome}</Text>
      <Text numberOfLines={1} style={estilos.legenda}>
        {(forma === 'radio' ? [artista, ...nomes.slice(0, 2)] : nomes.slice(0, 3)).join(', ') || `${m.faixas.length} songs`}
      </Text>
    </Pressable>;
  })}</Carrossel>}</Revelar>;
}

/** As linhas por coluna do "Start listening": páginas de três, como no iPhone. */
const LINHAS_POR_COLUNA = 3;

/**
 * "Start listening" (uma sessão do que mais tocas, metade conhecidas e metade novas):
 * colunas de três linhas, três colunas à vista, e as setas andam para o lado. Uma linha
 * toca com a sessão inteira por fila; o rato nela pinta a sala e toca o refrão, como
 * numa capa (é um `cartao` com a música).
 */
export function ComecarAOuvir({ faixas, aoTocar, aoMenu, contexto }: {
  faixas: readonly Track[];
  aoTocar: (track: Track, fila: Track[], contexto?: DiscoveryContext, origem?: OrigemDaFila) => void;
  aoMenu: (track: Track, contexto?: DiscoveryContext, origem?: { de?: OrigemDaFila }) => void;
  contexto: (t: Track) => DiscoveryContext;
}) {
  const [largura, setLargura] = useState(0);
  const coluna = Math.max(240, Math.floor((largura - ESP.xxxl - ESP.lg * 2) / 3));
  const colunas: Track[][] = [];
  for (let i = 0; i < faixas.length; i += LINHAS_POR_COLUNA) colunas.push(faixas.slice(i, i + LINHAS_POR_COLUNA));
  const origem: OrigemDaFila = { tipo: 'prateleira', nome: 'Start listening', id: 'comecar' };
  return <Revelar aberto={faixas.length > 0}>{() => <View onLayout={(e) => { const w = e.nativeEvent.layout.width; setLargura((a) => (Math.abs(a - w) > 1 ? w : a)); }}>
    <Carrossel titulo="Start listening" nota="a session from what you play most">{(arrastou) => colunas.map((col, n) => (
      <View key={n} style={{ width: coluna, gap: ESP.xs }}>
        {col.map((t) => <Pressable key={`${t.source}:${t.sourceId}`}
          {...({ dataSet: { ...marcar('cartao').dataSet, ...faixaDoRato(t) } } as any)}
          onPointerDown={((e: any) => comecarArrasto(e, t, {}, { soVertical: true })) as any}
          onPress={() => { if (!arrastou.current) aoTocar(t, [...faixas], contexto(t), origem); }}
          onContextMenu={((e: any) => { e.preventDefault(); aoMenu(t, contexto(t), { de: origem }); }) as any}
          style={({ hovered, pressed }: any) => [estilos.linha, hovered && estilos.linhaHover, pressed && estilos.premido]}>
          <Artwork track={t} size={48} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={estilos.linhaTitulo}>{tituloDaFaixa(t)}</Text>
            <Text numberOfLines={1} style={estilos.legenda}>{displayArtist(t)}</Text>
          </View>
        </Pressable>)}
      </View>
    ))}</Carrossel>
  </View>}</Revelar>;
}

/**
 * "Albums with songs you like": os álbuns de que se têm três músicas ou mais. O PC não
 * tem a página de um álbum da biblioteca (a do iPhone), e por isso o cartão toca essas
 * músicas, com o álbum por origem.
 */
export function AlbunsDaHome({ albuns, aoTocar }: {
  albuns: readonly AlbumDeQueGostas<Track>[]; aoTocar: (a: AlbumDeQueGostas<Track>) => void;
}) {
  return <Revelar aberto={albuns.length >= 2}>{() => <Carrossel titulo="Albums with songs you like">{(arrastou) => albuns.map((a) => {
    const capa = a.faixas.map(capaDaFaixa).find((c) => !!c) ?? null;
    return <Pressable key={`${a.artista}:${a.album}`} {...marcar('cartao')}
      accessibilityLabel={`${a.album}, ${a.artista}`}
      onPress={() => { if (!arrastou.current) aoTocar(a); }}
      style={({ hovered, pressed }: any) => [estilos.cartao, hovered && estilos.cartaoHover, pressed && estilos.premido]}>
      <View style={estilos.capaDoAlbum}>
        {capa ? <Image source={{ uri: capa }} resizeMode="cover" style={StyleSheet.absoluteFill} />
          : <Ionicons name="disc-outline" size={34} color={COR.textoFraco} />}
        <PlayDoCartao lado="esquerda" />
      </View>
      <Text numberOfLines={1} style={estilos.nome}>{a.album}</Text>
      <Text numberOfLines={1} style={estilos.legenda}>{`${a.artista} · ${a.faixas.length} songs you like`}</Text>
    </Pressable>;
  })}</Carrossel>}</Revelar>;
}

/** "Artists you might like": vizinhos dos teus que nunca ouviste, em círculos; abrem a página do artista. */
export function ArtistasDaHome({ artistas, aoAbrir, aoMenu }: {
  artistas: readonly ArtistaParaTi[]; aoAbrir: (a: ArtistaParaTi) => void; aoMenu?: (a: ArtistaParaTi, e: any) => void;
}) {
  return <Revelar aberto={artistas.length >= 4}>{() => <Carrossel titulo="Artists you might like" nota="close to who you play">{(arrastou) => artistas.map((a) => (
    <Pressable key={a.chave} {...marcar('premir')} accessibilityRole="button" accessibilityLabel={a.nome}
      onPress={() => { if (!arrastou.current) aoAbrir(a); }}
      onContextMenu={((e: any) => { if (!aoMenu) return; e.preventDefault(); aoMenu(a, e); }) as any}
      style={({ hovered, pressed }: any) => [estilos.cartao, { alignItems: 'center' }, hovered && estilos.cartaoHover, pressed && estilos.premido]}>
      <CirculoDoArtistaDoPc nome={a.nome} lado={LADO} />
      <Text numberOfLines={1} style={[estilos.nome, { textAlign: 'center' }]}>{a.nome}</Text>
      {a.perto[0] ? <Text numberOfLines={1} style={[estilos.legenda, { textAlign: 'center' }]}>{`Close to ${a.perto[0]}`}</Text> : null}
    </Pressable>
  ))}</Carrossel>}</Revelar>;
}

/**
 * Conta as secções do meio que chegaram ao ecrã com alguma coisa (o "mostrada sem toque"
 * do contador, `state/contadorDasSeccoes.ts`): uma vez por abertura cada. As secções
 * levam `data-secao` quando têm o que mostrar; `chave` muda quando chegam outras.
 */
export function useVistaDasSeccoes(raiz: React.RefObject<HTMLElement | null>, chave: string, visivel: boolean): void {
  useEffect(() => {
    const el = raiz.current;
    if (!el || !visivel || typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        const secao = (e.target as HTMLElement).getAttribute('data-secao');
        if (secao) marcarVista(secao as SecaoDaHome);
        observador.unobserve(e.target);
      }
    }, { threshold: 0.25 });
    el.querySelectorAll('[data-secao]').forEach((n) => observador.observe(n));
    return () => observador.disconnect();
  }, [raiz, chave, visivel]);
}

const estilos = StyleSheet.create({
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: ESP.md, marginBottom: ESP.md },
  titulo: { ...TIPO.titulo, color: COR.texto },
  nota: { ...TIPO.legenda, color: COR.textoFraco },
  cartao: { width: LADO, borderRadius: RAIO.cartao, gap: 2 },
  cartaoHover: { transform: [{ translateY: -3 }], filter: 'brightness(1.08)' } as any,
  premido: { opacity: 0.72, transform: [{ scale: 0.985 }] },
  capaDoAlbum: { width: LADO, height: LADO, borderRadius: RAIO.cartao, overflow: 'hidden', backgroundColor: COR.elevado,
    alignItems: 'center', justifyContent: 'center' },
  nome: { ...TIPO.corpo, color: COR.texto, fontWeight: '500', marginTop: ESP.sm },
  legenda: { ...TIPO.legenda, color: COR.textoMedio },
  linha: { flexDirection: 'row', alignItems: 'center', gap: ESP.md, padding: 6, borderRadius: RAIO.cartao },
  linhaHover: { backgroundColor: 'rgba(233,234,238,0.06)' },
  linhaTitulo: { ...TIPO.corpo, color: COR.texto, fontWeight: '500' },
});
