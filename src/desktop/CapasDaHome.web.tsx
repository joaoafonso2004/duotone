import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { ModoDaMistura } from '../api/descoberta';
import { useFotoDoArtista } from '../hooks/useVizinhancaDoArtista';
import { corDoNomeNoPc as corDoNome } from '../lib/capasDaHome';
import type { Track } from '../types';
import { COR, FONT, RAIO, TIPO } from './tokens.web';
import { capaDaFaixa } from './ui.web';

/**
 * As capas da Home com vida no PC (10/12, fase 6; `docs/home-pc-viva-maquete.html`, "Fica
 * assim, faz" do João): as mesmas do iPhone (`components/CapasDaHome.tsx` e o
 * `FeitoParaHoje.tsx`) com as letras e os raios do PC. O rádio R2 (as caras dos artistas
 * no quadrado de cor), a mistura M2 (uma capa com a risca do nome), a Daily mix de cada
 * modo (F3), a capa do Discover daily, o círculo de um artista e o título do "More like".
 * As cores saem do nome (`lib/capasDaHome.ts`): a mesma em todas as aberturas.
 */

const inicial = (nome: string) => nome.trim().slice(0, 1).toUpperCase();

/** Uma cara redonda, com o contorno da cor do quadrado (as iniciais enquanto a foto não chega). */
function Cara({ nome, lado, contorno }: { nome: string; lado: number; contorno: string }) {
  const foto = useFotoDoArtista(nome);
  return <View style={[estilos.cara, { width: lado, height: lado, borderRadius: lado / 2, borderColor: contorno }]}>
    {foto ? <Image source={{ uri: foto }} resizeMode="cover" style={StyleSheet.absoluteFill} />
      : <Text style={[estilos.inicialPequena, { fontSize: Math.round(lado * 0.36) }]}>{inicial(nome)}</Text>}
  </View>;
}

/** R2: o artista ao meio e dois parecidos de lado, no quadrado da cor dele. */
export function CapaDoRadioDoPc({ artista, vizinhos, lado }: { artista: string; vizinhos: readonly string[]; lado: number }) {
  const cor = corDoNome(artista);
  const k = lado / 150;
  return <View style={[estilos.radio, { width: lado, height: lado, backgroundColor: cor }]}>
    <Text style={estilos.radioTag}>RADIO</Text>
    <View style={[estilos.caras, { top: Math.round(28 * k) }]}>
      {vizinhos[0] ? <View style={{ marginRight: -10 * k }}><Cara nome={vizinhos[0]} lado={Math.round(58 * k)} contorno={cor} /></View> : null}
      <View style={{ zIndex: 2, marginTop: -10 * k }}><Cara nome={artista} lado={Math.round(82 * k)} contorno={cor} /></View>
      {vizinhos[1] ? <View style={{ marginLeft: -10 * k }}><Cara nome={vizinhos[1]} lado={Math.round(58 * k)} contorno={cor} /></View> : null}
    </View>
    <Text numberOfLines={1} style={estilos.radioNome}>{artista}</Text>
  </View>;
}

/** M2: uma capa e a risca com o nome por baixo. */
export function CapaDaMisturaDoPc({ capa, nome, lado }: { capa: string | null | undefined; nome: string; lado: number }) {
  return <View style={[estilos.capa, { width: lado, height: lado }]}>
    {capa ? <Image source={{ uri: capa }} resizeMode="cover" style={StyleSheet.absoluteFill} />
      : <View style={[StyleSheet.absoluteFill, estilos.semCapa]}><Ionicons name="musical-notes" size={34} color={COR.textoFraco} /></View>}
    <View style={[estilos.risca, { backgroundColor: corDoNome(nome) }]}>
      <Text numberOfLines={1} style={estilos.riscaTexto}>{nome}</Text>
    </View>
  </View>;
}

/**
 * A Daily mix de um modo de escuta (o F3): a foto do artista que mais pesa, o número em
 * cima e a risca "Daily mix N". Sem a foto, o mosaico das capas dela.
 */
export function CapaDoModoDoPc({ modo, numero, lado }: { modo: ModoDaMistura; numero: number; lado: number }) {
  const foto = useFotoDoArtista(modo.artistas[0] ?? '');
  const capas = capasDe(modo.faixas);
  const mosaico = !foto && capas.length >= 4;
  return <View style={[estilos.capa, estilos.mosaico, { width: lado, height: lado }]}>
    {foto ? <Image source={{ uri: foto }} resizeMode="cover" style={StyleSheet.absoluteFill} />
      : (mosaico ? capas.slice(0, 4) : capas.slice(0, 1)).map((c, i) => (
        <Image key={`${i}:${c}`} source={{ uri: c }} resizeMode="cover" style={mosaico ? { width: lado / 2, height: lado / 2 } : StyleSheet.absoluteFill} />
      ))}
    <Text style={estilos.numero}>{numero}</Text>
    <View style={[estilos.risca, estilos.riscaDoModo, { backgroundColor: corDoNome(modo.artistas[0] ?? `Daily mix ${numero}`) }]}>
      <Text numberOfLines={1} style={estilos.riscaTexto}>{`Daily mix ${numero}`}</Text>
    </View>
  </View>;
}

/** A capa do Discover daily: a sua, e não um mosaico de capas de outras músicas. */
export function CapaDoDescobrirDoPc({ quantas, lado }: { quantas: number; lado: number }) {
  return <View style={[estilos.capa, estilos.descobrir, { width: lado, height: lado }]}>
    <Ionicons name="sparkles" size={22} color="rgba(255,255,255,0.85)" style={estilos.brilho} />
    <Text style={estilos.descobrirNome}>{'Discover\ndaily'}</Text>
    {quantas > 0 ? <Text style={estilos.descobrirQuantas}>{`${quantas} new today`}</Text> : null}
  </View>;
}

/** "Artists you might like": a foto num círculo (a inicial enquanto não chega). */
export function CirculoDoArtistaDoPc({ nome, lado }: { nome: string; lado: number }) {
  const foto = useFotoDoArtista(nome);
  return <View style={[estilos.circulo, { width: lado, height: lado, borderRadius: lado / 2 }]}>
    {foto ? <Image source={{ uri: foto }} resizeMode="cover" style={StyleSheet.absoluteFill} />
      : <Text style={estilos.inicialGrande}>{inicial(nome)}</Text>}
  </View>;
}

/** O título do "More like <artista>": a cara dele ao lado. */
export function TituloMaisComoDoPc({ artista }: { artista: string }) {
  const foto = useFotoDoArtista(artista);
  return <View style={estilos.maisComo}>
    <View style={estilos.maisComoCara}>
      {foto ? <Image source={{ uri: foto }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
    </View>
    <View style={{ minWidth: 0 }}>
      <Text style={estilos.maisComoAntes}>More like</Text>
      <Text numberOfLines={1} accessibilityRole="header" style={estilos.maisComoNome}>{artista}</Text>
    </View>
  </View>;
}

/** As capas diferentes de uma lista, para um mosaico. */
export function capasDe(faixas: readonly Track[]): string[] {
  return faixas.map(capaDaFaixa).filter((c): c is string => !!c).filter((c, i, l) => l.indexOf(c) === i).slice(0, 4);
}

const estilos = StyleSheet.create({
  capa: { borderRadius: RAIO.cartao, overflow: 'hidden', backgroundColor: COR.elevado },
  mosaico: { flexDirection: 'row', flexWrap: 'wrap' },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  cara: { overflow: 'hidden', borderWidth: 3, backgroundColor: COR.elevado, alignItems: 'center', justifyContent: 'center' },
  inicialPequena: { fontFamily: FONT.display, fontWeight: '800', color: COR.textoFraco },
  radio: { borderRadius: RAIO.cartao, overflow: 'hidden' },
  radioTag: { position: 'absolute', right: 8, top: 7, fontFamily: FONT.body, fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: 'rgba(0,0,0,0.72)' },
  caras: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start' },
  radioNome: { position: 'absolute', left: 10, right: 10, bottom: 8, fontFamily: FONT.display, fontSize: 18, fontWeight: '800', letterSpacing: -0.4, color: '#101014' },
  risca: { position: 'absolute', left: 0, right: 0, bottom: 12, paddingHorizontal: 10, paddingVertical: 3 },
  riscaDoModo: { bottom: 14 },
  riscaTexto: { fontFamily: FONT.display, fontSize: 14, fontWeight: '800', letterSpacing: -0.2, color: '#101014' },
  numero: { position: 'absolute', left: 10, top: 8, fontFamily: FONT.body, fontSize: 13, fontWeight: '800', color: '#FFFFFF',
    textShadow: '0 1px 4px rgba(0,0,0,.5)' } as any,
  descobrir: { backgroundColor: '#15121F',
    backgroundImage: 'radial-gradient(90% 70% at 20% 15%, #6E9BE0, transparent 60%), radial-gradient(90% 80% at 90% 95%, #C0497A, transparent 60%)' } as any,
  brilho: { position: 'absolute', right: 12, top: 10 },
  descobrirNome: { position: 'absolute', left: 12, bottom: 30, fontFamily: FONT.display, fontSize: 22, lineHeight: 23, fontWeight: '800', letterSpacing: -0.5, color: '#FFFFFF' },
  descobrirQuantas: { position: 'absolute', left: 12, bottom: 12, fontFamily: FONT.body, fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },
  circulo: { overflow: 'hidden', backgroundColor: COR.elevado, alignItems: 'center', justifyContent: 'center' },
  inicialGrande: { fontFamily: FONT.display, fontSize: 34, fontWeight: '800', color: COR.textoFraco },
  maisComo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  maisComoCara: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: COR.elevado },
  maisComoAntes: { ...TIPO.legenda, color: COR.textoMedio },
  maisComoNome: { ...TIPO.titulo, color: COR.texto },
});
