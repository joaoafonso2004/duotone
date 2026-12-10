import React from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { useFotoDoArtista } from '../hooks/useVizinhancaDoArtista';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { corDoNome } from '../lib/capasDaHome';
import { colors, ESCALA_MAXIMA, radii } from '../theme';

/**
 * As capas da Home com vida (10/12, escolhidas pelo João em `docs/home-viva-maquete.html`):
 * o rádio R2 (as caras dos artistas num quadrado de cor) e a mistura M2 (uma capa com a
 * risca do nome). Antes eram todas o mesmo mosaico 2×2, e nove secções seguidas liam-se
 * como uma parede.
 */


function Cara({ nome, lado, contorno }: { nome: string; lado: number; contorno: string }) {
  const foto = useFotoDoArtista(nome);
  return (
    <View style={[styles.cara, { width: lado, height: lado, borderRadius: lado / 2, borderColor: contorno }]}>
      {foto ? <Image source={{ uri: foto }} contentFit="cover" transition={150} style={StyleSheet.absoluteFill} /> : null}
    </View>
  );
}

/** R2: o artista ao meio e dois parecidos de lado, no quadrado da cor dele. */
export function CapaDoRadio({ artista, vizinhos, lado }: { artista: string; vizinhos: readonly string[]; lado: number }) {
  const cor = corDoNome(artista);
  const k = lado / 150;
  return (
    <View style={[styles.radio, { width: lado, height: lado, backgroundColor: cor }]}>
      <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.radioTag}>RADIO</Text>
      <View style={[styles.caras, { top: 28 * k }]}>
        {vizinhos[0] ? <View style={{ marginRight: -10 * k }}><Cara nome={vizinhos[0]} lado={58 * k} contorno={cor} /></View> : null}
        <View style={{ zIndex: 2, marginTop: -10 * k }}><Cara nome={artista} lado={82 * k} contorno={cor} /></View>
        {vizinhos[1] ? <View style={{ marginLeft: -10 * k }}><Cara nome={vizinhos[1]} lado={58 * k} contorno={cor} /></View> : null}
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.radioNome}>{artista}</Text>
    </View>
  );
}

/** M2: uma capa e a risca com o nome por baixo. */
export function CapaDaMistura({ capa, nome, lado }: { capa: string | null | undefined; nome: string; lado: number }) {
  const url = capa ? capaParaLista(capa) : null;
  return (
    <View style={[styles.mistura, { width: lado, height: lado }]}>
      {url ? <Image source={{ uri: url }} contentFit="cover" transition={150} style={StyleSheet.absoluteFill} /> : null}
      <View style={[styles.risca, { backgroundColor: corDoNome(nome) }]}>
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.riscaTexto}>{nome}</Text>
      </View>
    </View>
  );
}

/** "Artists you might like": a foto num círculo (as iniciais enquanto não chega). */
export function CirculoDoArtista({ nome, lado }: { nome: string; lado: number }) {
  const foto = useFotoDoArtista(nome);
  return (
    <View style={[styles.circulo, { width: lado, height: lado, borderRadius: lado / 2 }]}>
      {foto ? <Image source={{ uri: foto }} contentFit="cover" transition={150} style={StyleSheet.absoluteFill} />
        : <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.iniciais}>{nome.trim().slice(0, 1).toUpperCase()}</Text>}
    </View>
  );
}

/** O título do "More like <artista>": a cara dele ao lado, como na maquete. */
export function TituloMaisComo({ artista }: { artista: string }) {
  const foto = useFotoDoArtista(artista);
  return (
    <View style={styles.maisComo}>
      <View style={styles.maisComoCara}>
        {foto ? <Image source={{ uri: foto }} contentFit="cover" transition={150} style={StyleSheet.absoluteFill} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.maisComoAntes}>More like</Text>
        <Text numberOfLines={1} accessibilityRole="header" style={styles.maisComoNome}>{artista}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cara: { overflow: 'hidden', borderWidth: 3, backgroundColor: colors.surfaceHigh },
  radio: { borderRadius: radii.sm, borderCurve: 'continuous', overflow: 'hidden' },
  radioTag: { position: 'absolute', right: 8, top: 7, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, color: 'rgba(0,0,0,0.72)' },
  caras: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start' },
  radioNome: { position: 'absolute', left: 10, right: 10, bottom: 8, fontSize: 20, fontWeight: '800', letterSpacing: -0.4, color: '#101014' },
  mistura: { borderRadius: radii.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  risca: { position: 'absolute', left: 0, right: 0, bottom: 12, paddingHorizontal: 10, paddingVertical: 3 },
  riscaTexto: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2, color: '#101014' },
  circulo: { overflow: 'hidden', backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  iniciais: { fontSize: 34, fontWeight: '800', color: colors.textTertiary },
  maisComo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  maisComoCara: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  maisComoAntes: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  maisComoNome: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
});
