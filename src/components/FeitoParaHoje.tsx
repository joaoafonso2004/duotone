import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useRef } from 'react';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { displayArtist } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import type { Lancamento } from '../lib/novosLancamentos';
import { abrirAlbum } from '../navigation/abrirAlbum';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useMisturaDoDia } from '../state/misturaDoDia';
import { useNovosLancamentos } from '../state/novosLancamentos';
import { useRecomendacoes } from '../state/recomendacoes';
import { entrarPeloQuadrado } from '../state/vooDoQuadrado';
import { colors, ESCALA_MAXIMA, HOME, radii, spacing } from '../theme';
import type { Track } from '../types';
import { SkeletonDaCapa } from './Skeleton';
import { useSemSalto } from './Revelar';

/** O lado das capas da primeira linha: as grandes do Spotify. */
export const LADO_DE_HOJE = 150;
/** Quantos lançamentos entram na linha (os outros ficam na ficha New). */
const LANCAMENTOS_NA_LINHA = 6;

/** O que a linha mostra: a Home decide pelas secções visíveis e pela ficha escolhida. */
export type OQueHoje = { misturaDoDia: boolean; descobrir: boolean; lancamentos: boolean };

function capaDe(t: Track): string | null {
  if (t.artworkUrl) return capaParaLista(t.artworkUrl);
  return t.source === 'youtube' ? `https://i.ytimg.com/vi/${t.sourceId}/mqdefault.jpg` : null;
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

/**
 * "Made for you" (9/12: saiu do topo para o lugar dos Rare finds, e o topo é o New to
 * you; era o "Made for you today" da Home A de `docs/home-direta-maquete.html`, 8/12): a
 * primeira linha da Home são capas grandes para tocar, como no Spotify. A Daily
 * mix (a cópia do aparelho entra logo ao abrir), o Discover daily como uma mistura,
 * e os lançamentos novos dos teus artistas. Antes era a pesquisa, os amigos online,
 * o Jump back in e dois cartões grandes até à primeira música nova.
 */
export function FeitoParaHoje({ mostrar }: { mostrar: OQueHoje }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const faixasDoDia = useMisturaDoDia((s) => s.faixas);
  const estadoDoDia = useMisturaDoDia((s) => s.estado);
  const descobrir = useRecomendacoes((s) => s.descobrir);
  const lancamentos = useNovosLancamentos((s) => s.itens);
  const quadrados = useRef(new Map<string, View | null>()).current;

  const capasDoDia = useMemo(() => faixasDoDia.map(capaDe).filter((c): c is string => !!c).slice(0, 4), [faixasDoDia]);
  const capasDescobrir = useMemo(() => descobrir.map(capaDe).filter((c): c is string => !!c).slice(0, 4), [descobrir]);
  const temDia = mostrar.misturaDoDia && !(estadoDoDia === 'vazio' || (estadoDoDia === 'pronto' && faixasDoDia.length === 0));
  const aFazerODia = temDia && faixasDoDia.length === 0;
  const temDescobrir = mostrar.descobrir && descobrir.length > 0;
  const osLancamentos = mostrar.lancamentos ? lancamentos.slice(0, LANCAMENTOS_NA_LINHA) : [];
  useSemSalto(!!(temDia || temDescobrir || osLancamentos.length > 0));
  if (!temDia && !temDescobrir && osLancamentos.length === 0) return null;

  const abrirMistura = (chave: string, capas: string[], titulo: string, fonte: RootStackParamList['Prateleira']['fonte']) =>
    entrarPeloQuadrado(quadrados.get(chave) ?? null, {
      capas, raio: radii.sm, destino: 'titulo',
      navegar: (voo) => navigation.navigate('Prateleira', { titulo, fonte, ...(voo ? { voo } : {}) }),
    });
  const abrirLancamento = (l: Lancamento) =>
    abrirAlbum(navigation, { id: l.id, titulo: l.titulo, capa: l.capa, artista: l.artista, tipo: l.tipo, ano: l.ano }, quadrados.get(`l:${l.id}`) ?? null);

  return (
    <View style={styles.seccao}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.titulo}>Made for you</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila}>
        {temDia ? (
          <Cartao
            rotulo="Daily mix" nome="Your Daily mix"
            legenda={aFazerODia ? 'Making today’s mix…' : artistasDe(faixasDoDia)}
            capas={capasDoDia} aFazer={aFazerODia}
            noRef={(v) => { quadrados.set('dia', v); }}
            aoTocar={aFazerODia ? undefined : () => abrirMistura('dia', capasDoDia, 'Daily mix', { tipo: 'doDia' })}
          />
        ) : null}
        {temDescobrir ? (
          <Cartao
            rotulo="Mix" nome="Discover daily" legenda="New every day"
            capas={capasDescobrir}
            noRef={(v) => { quadrados.set('descobrir', v); }}
            aoTocar={() => abrirMistura('descobrir', capasDescobrir, 'Discover daily', { tipo: 'prateleira', nome: 'descobrir' })}
          />
        ) : null}
        {osLancamentos.map(({ lancamento: l, novo }) => (
          <Cartao
            key={l.id}
            rotulo={novo ? `New ${l.tipo === 'EP' ? 'EP' : l.tipo.toLowerCase()}` : l.tipo} nome={l.titulo} legenda={l.artista}
            capas={l.capa ? [l.capa] : []} icone="disc-outline"
            noRef={(v) => { quadrados.set(`l:${l.id}`, v); }}
            aoTocar={() => abrirLancamento(l)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function Cartao({ rotulo, nome, legenda, capas, aFazer = false, icone = 'musical-notes', noRef, aoTocar }: {
  rotulo: string; nome: string; legenda: string; capas: readonly string[]; aFazer?: boolean;
  icone?: keyof typeof Ionicons.glyphMap; noRef: (v: View | null) => void; aoTocar?: () => void;
}) {
  const mosaico = capas.length >= 4;
  return (
    <Pressable
      onPress={aoTocar}
      disabled={!aoTocar}
      accessibilityRole="button"
      accessibilityLabel={`${nome}, ${rotulo}`}
      style={({ pressed }) => [styles.cartao, pressed && { opacity: 0.8 }]}
    >
      <View ref={noRef} collapsable={false} style={styles.capa}>
        {aFazer ? <SkeletonDaCapa lado={LADO_DE_HOJE} />
          : capas.length === 0 ? (
            <View style={[StyleSheet.absoluteFill, styles.semCapa]}><Ionicons name={icone} size={40} color={colors.textTertiary} /></View>
          ) : (mosaico ? capas.slice(0, 4) : capas.slice(0, 1)).map((c, i) => (
            <Image key={i} source={{ uri: c }} contentFit="cover" transition={150}
              style={mosaico ? styles.quarto : StyleSheet.absoluteFill} />
          ))}
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.rotulo}>{rotulo}</Text>
      <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.nome}>{nome}</Text>
      {legenda ? <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.legenda}>{legenda}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  seccao: { marginTop: spacing.md },
  titulo: { fontSize: 22, fontWeight: '700', letterSpacing: -0.2, color: colors.text, paddingHorizontal: spacing.xl },
  fila: { paddingHorizontal: spacing.xl, gap: spacing.md, paddingTop: HOME.tituloAoConteudo },
  cartao: { width: LADO_DE_HOJE },
  capa: {
    width: LADO_DE_HOJE, height: LADO_DE_HOJE, borderRadius: radii.sm, borderCurve: 'continuous', overflow: 'hidden',
    backgroundColor: colors.surfaceHigh, flexDirection: 'row', flexWrap: 'wrap',
  },
  quarto: { width: LADO_DE_HOJE / 2, height: LADO_DE_HOJE / 2 },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  rotulo: { fontSize: 12, color: colors.textTertiary, marginTop: 7 },
  nome: { fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 1 },
  legenda: { fontSize: 13, color: colors.textSecondary },
});
