import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useRef } from 'react';
import { Image } from 'expo-image';
import { LinearGradient } from './LinearGradient';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { displayArtist } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import type { Lancamento } from '../lib/novosLancamentos';
import type { ModoDaMistura } from '../api/descoberta';
import { useCapasComImagem } from '../hooks/useCapasComImagem';
import { useFotoDoArtista } from '../hooks/useVizinhancaDoArtista';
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
export const FeitoParaHoje = React.memo(function FeitoParaHoje({ mostrar }: { mostrar: OQueHoje }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const faixasDoDia = useMisturaDoDia((s) => s.faixas);
  const modos = useMisturaDoDia((s) => s.modos);
  const estadoDoDia = useMisturaDoDia((s) => s.estado);
  const descobrir = useRecomendacoes((s) => s.descobrir);
  const lancamentos = useNovosLancamentos((s) => s.itens);
  const quadrados = useRef(new Map<string, View | null>()).current;

  // Sem quadrados brancos no mosaico (22/12): uma capa vazia dá lugar à seguinte.
  const doDia = useMemo(() => faixasDoDia.map(capaDe).filter((c): c is string => !!c).slice(0, 8), [faixasDoDia]);
  const capasDoDia = useCapasComImagem(doDia);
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
        {temDia && modos.length >= 2 ? modos.map((m, i) => (
          // O Made for you F3 (10/12): uma Daily mix por modo de escuta, cada uma com a
          // foto do artista que mais pesa e a risca com o número.
          <CartaoDoModo
            key={`modo:${i}`}
            modo={m} numero={i + 1}
            noRef={(v) => { quadrados.set(`modo:${i}`, v); }}
            aoTocar={(capa) => abrirMistura(`modo:${i}`, capa ? [capa] : m.faixas.map(capaDe).filter((c): c is string => !!c).slice(0, 4),
              `Daily mix ${i + 1}`, { tipo: 'doDia', modo: i })}
          />
        )) : temDia ? (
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
            rotulo="New every day" nome="Discover daily" legenda={`${descobrir.length} songs`}
            capas={capasDescobrir} capaPropria={<CapaDoDescobrir quantas={descobrir.length} />}
            noRef={(v) => { quadrados.set('descobrir', v); }}
            aoTocar={() => abrirMistura('descobrir', capasDescobrir, 'Discover daily', { tipo: 'prateleira', nome: 'descobrir' })}
          />
        ) : null}
        {osLancamentos.map(({ lancamento: l, novo }) => (
          <Cartao
            key={l.id}
            rotulo={novo ? `New ${l.tipo === 'EP' ? 'EP' : l.tipo.toLowerCase()}` : l.tipo} nome={l.titulo} legenda={l.artista}
            capas={l.capa ? [l.capa] : []} icone="disc-outline"
            etiqueta={novo ? (l.tipo === 'EP' ? 'NEW EP' : `NEW ${l.tipo.toUpperCase()}`) : undefined}
            noRef={(v) => { quadrados.set(`l:${l.id}`, v); }}
            aoTocar={() => abrirLancamento(l)}
          />
        ))}
      </ScrollView>
    </View>
  );
});

/** As cores da risca das mixes de cada modo, pela ordem. */
const RISCAS = ['#7C5CE0', '#1E9E78', '#D9465F'] as const;

/**
 * Uma Daily mix de um modo (o F3 de `docs/home-viva-maquete.html`): a foto do artista
 * que mais pesa, o número em cima e a risca com "Daily mix N". Sem foto, o mosaico.
 */
function CartaoDoModo({ modo, numero, noRef, aoTocar }: {
  modo: ModoDaMistura; numero: number; noRef: (v: View | null) => void; aoTocar: (capa: string | null) => void;
}) {
  const foto = useFotoDoArtista(modo.artistas[0] ?? '');
  const todas = useMemo(() => modo.faixas.map(capaDe).filter((c): c is string => !!c).slice(0, 8), [modo.faixas]);
  const capas = useCapasComImagem(todas);
  const outros = modo.artistas.slice(2, 3);
  return (
    <Cartao
      rotulo="New today" nome={modo.nome}
      legenda={outros.length ? `${modo.faixas.length} songs · with ${outros[0]}` : `${modo.faixas.length} songs`}
      capas={foto ? [foto] : capas}
      capaPropria={foto ? (
        <>
          <Image source={{ uri: foto }} contentFit="cover" transition={150} style={StyleSheet.absoluteFill} />
          <Text style={styles.numero}>{numero}</Text>
          <View style={[styles.risca, { backgroundColor: RISCAS[(numero - 1) % RISCAS.length] }]}>
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.riscaTexto}>{`Daily mix ${numero}`}</Text>
          </View>
        </>
      ) : undefined}
      noRef={noRef}
      aoTocar={() => aoTocar(foto)}
    />
  );
}

/** A capa do Discover daily: a sua, e não um mosaico de capas de outras músicas. */
function CapaDoDescobrir({ quantas }: { quantas: number }) {
  return (
    <LinearGradient colors={['#5B86D6', '#2A1F45', '#B0436F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill}>
      <Ionicons name="sparkles" size={26} color="rgba(255,255,255,0.85)" style={styles.brilho} />
      <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.descobrirNome}>{'Discover\ndaily'}</Text>
      {quantas > 0 ? <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.descobrirQuantas}>{`${quantas} new today`}</Text> : null}
    </LinearGradient>
  );
}

function Cartao({ rotulo, nome, legenda, capas, aFazer = false, icone = 'musical-notes', noRef, aoTocar, capaPropria, etiqueta }: {
  rotulo: string; nome: string; legenda: string; capas: readonly string[]; aFazer?: boolean;
  icone?: keyof typeof Ionicons.glyphMap; noRef: (v: View | null) => void; aoTocar?: () => void;
  /** Uma capa desenhada (a do modo, a do Discover daily) em vez das imagens. */
  capaPropria?: React.ReactNode;
  /** "NEW SINGLE" por cima da capa de um lançamento novo. */
  etiqueta?: string;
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
          : capaPropria ? capaPropria
          : capas.length === 0 ? (
            <View style={[StyleSheet.absoluteFill, styles.semCapa]}><Ionicons name={icone} size={40} color={colors.textTertiary} /></View>
          ) : (mosaico ? capas.slice(0, 4) : capas.slice(0, 1)).map((c, i) => (
            <Image key={i} source={{ uri: c }} contentFit="cover" transition={150}
              style={mosaico ? styles.quarto : StyleSheet.absoluteFill} />
          ))}
        {etiqueta && !aFazer ? (
          <View style={styles.etiqueta} pointerEvents="none">
            <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.etiquetaTexto}>{etiqueta}</Text>
          </View>
        ) : null}
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.rotulo}>{rotulo}</Text>
      <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.nome}>{nome}</Text>
      {legenda ? <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.legenda}>{legenda}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // O espaço de todas as secções (22/12): com 12 vinha colado ao Jump back in.
  seccao: { marginTop: HOME.entreSeccoes },
  titulo: { fontSize: 22, fontWeight: '800', letterSpacing: -0.2, color: colors.text, paddingHorizontal: spacing.xl },
  fila: { paddingHorizontal: spacing.xl, gap: spacing.md, paddingTop: HOME.tituloAoConteudo },
  cartao: { width: LADO_DE_HOJE },
  capa: {
    width: LADO_DE_HOJE, height: LADO_DE_HOJE, borderRadius: radii.sm, borderCurve: 'continuous', overflow: 'hidden',
    backgroundColor: colors.surfaceHigh, flexDirection: 'row', flexWrap: 'wrap',
  },
  quarto: { width: LADO_DE_HOJE / 2, height: LADO_DE_HOJE / 2 },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  rotulo: { fontSize: 12, color: colors.textTertiary, marginTop: 7 },
  nome: { fontSize: 15, fontWeight: '600', color: colors.text, marginTop: 1 },
  legenda: { fontSize: 13, color: colors.textSecondary },
  numero: {
    position: 'absolute', left: 10, top: 8, fontSize: 13, fontWeight: '800', color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 4,
  },
  risca: { position: 'absolute', left: 0, right: 0, bottom: 14, paddingHorizontal: 10, paddingVertical: 3 },
  riscaTexto: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2, color: '#FFFFFF' },
  etiqueta: { position: 'absolute', left: 8, top: 8, paddingHorizontal: 7, paddingVertical: 3, borderRadius: radii.sm, borderCurve: 'continuous', backgroundColor: 'rgba(110,155,224,0.95)' },
  etiquetaTexto: { fontSize: 11, fontWeight: '600', letterSpacing: 0.4, color: '#06101F' },
  brilho: { position: 'absolute', right: 12, top: 10 },
  descobrirNome: { position: 'absolute', left: 12, bottom: 30, fontSize: 22, lineHeight: 27, fontWeight: '800', letterSpacing: -0.5, color: '#FFFFFF' },
  descobrirQuantas: { position: 'absolute', left: 12, bottom: 12, fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
});
