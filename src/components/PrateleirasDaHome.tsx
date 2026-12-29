import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import React, { memo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { chaveDeArtista, displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { contextoDaPrateleira, notaDaPrateleira, type DiscoveryContext, type RecommendationShelf } from '../lib/contextoDaDescoberta';
import { hapticSelection } from '../lib/haptics';
import { MINIMO_POR_SECCAO } from '../lib/homeViva';
import type { Mistura } from '../lib/misturas';
import type { OrigemDaFila } from '../lib/origemDaFila';
import type { Recente } from '../lib/recentes';
import type { PaletaDaSala } from '../lib/salaDoPalco';
import { semGritar } from '../lib/semGritar';
import { useDestinos } from '../navigation/destinos';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { contar } from '../state/contadorDasSeccoes';
import { usePlayer } from '../state/player';
import { ORDEM_DAS_PRATELEIRAS, useRecomendacoes, type NomeDaPrateleira, type Recomendacoes } from '../state/recomendacoes';
import { useSaved } from '../state/saved';
import { entrarPeloQuadrado } from '../state/vooDoQuadrado';
import { colors, ESCALA_MAXIMA, HOME, radii, spacing, type } from '../theme';
import type { Track } from '../types';
import { BotaoDoRefrao } from './BotaoDoRefrao';
import { CapaDaMistura, CapaDoRadio, CirculoDoArtista, TituloMaisComo } from './CapasDaHome';
import { LADO_DE_HOJE } from './FeitoParaHoje';
import { levantar } from './levantarAoSegurar';
import { CorteDeSeda } from './Seda';
import { SkeletonDeFaixas, SkeletonDePrateleira } from './Skeleton';
import { TrackRow } from './TrackRow';

/**
 * As prateleiras da Home do iPhone, cada uma no seu componente (28/12, auditoria). Viviam
 * dentro do `SearchScreen`, e cada prateleira que chegava voltava a desenhar todas (150 a
 * 430 ms por desenho num iPhone). São `memo`: só se redesenha a que mudou. Para isso as
 * listas mantêm-se as mesmas enquanto não mudam (`lib/mesmaLista.ts`), e o que cada uma
 * recebe tem de ser estável (nada de funções escritas na chamada).
 */

/** Quantas linhas por página na primeira secção. */
const LINHAS_NA_LISTA = 3;


/** Os círculos do "Artists you might like" (a maquete: círculos de 120). */
const CIRCULO_DO_ARTISTA = 120;
/** Largura dos cartões largos das secções de baixo. */
const CARTAO_LARGO = 260;

/** Os atalhos do Jump back in na Home A: quatro, duas linhas. */
const ATALHOS_NA_HOME = 4;
const ALTURA_DO_ATALHO = 56;
/** O tecido do atalho das Liked Songs, que não tem capa: o rosa da maquete (22/12). */
const SEDA_DAS_GUARDADAS: PaletaDaSala = [{ r: 196, g: 84, b: 148 }, { r: 96, g: 52, b: 112 }, { r: 170, g: 120, b: 190 }];

/** Quem é o lote do New to you que está à vista: a primeira faixa dele chega. */
export const loteDoNovoParaTi = (faixas: readonly Track[]): string => (faixas[0] ? `lote:${faixas[0].source}:${faixas[0].sourceId}` : 'lote:');

/**
 * A página é mais estreita do que o ecrã, e a diferença é o ponto.
 *
 * Com `pagingEnabled` cada página ocupava o ecrã inteiro e não sobrava nada
 * para se ver da seguinte -- e três linhas sem nada à direita lêem-se como
 * "só há três músicas". O que diz que há mais não é o "See all": é a capa
 * seguinte a assomar na margem.
 *
 * Por isso o encaixe passa a ser à mão: `snapToInterval` na largura da
 * página mais o intervalo, em vez do `pagingEnabled`, que só sabe encaixar
 * na largura do `ScrollView`.
 */
/**
 * Quanto da pagina seguinte assoma na margem.
 *
 * Eram 44, e 44 corta a capa seguinte ao meio -- uma capa cortada le-se como
 * um erro de desenho, nao como "ha mais para o lado". O numero certo sai da
 * propria `TrackRow`: 24 de `paddingHorizontal` mais 52 de capa dao 76, e os
 * 80 aqui deixam a capa inteira com uma folga de quatro para nao encostar a
 * borda.
 *
 * E nao pode passar de 88: o titulo comeca 12 depois da capa (76 + 12), e a
 * partir dai comecava a espreitar TEXTO cortado, que e o que se queria
 * evitar. Uma capa inteira diz "ha mais"; meia palavra diz "isto esta mal".
 */
const ESPREITADELA = 80;

/** Os artistas de uma mistura, pela ordem em que aparecem, sem o `fora` (o do rádio). */
function artistasDaMistura(faixas: readonly Track[], fora: string): string[] {
  const vistos = new Set([chaveDeArtista(fora)]);
  const nomes: string[] = [];
  for (const t of faixas) {
    const n = displayArtist(t);
    const k = chaveDeArtista(n);
    if (!k || vistos.has(k) || n === 'Unknown artist') continue;
    vistos.add(k);
    nomes.push(n);
    if (nomes.length >= 3) break;
  }
  return nomes;
}

/** Parte uma lista em páginas de `n`. A última pode vir mais curta. */
function paginasDe<T>(lista: readonly T[], n: number): T[][] {
  const saida: T[][] = [];
  for (let i = 0; i < lista.length; i += n) saida.push(lista.slice(i, i + n));
  return saida;
}

/**
 * Uma prateleira de MÚSICAS: em páginas de linhas, em capas, ou em cartões largos.
 */
export const PrateleiraDeFaixas = memo(function PrateleiraDeFaixas({
  nome, title, data, chegou, aoAbrirAcoes, largura = 120, lista = false, linhas = LINHAS_NA_LISTA, largas = false, porque, maisComo,
}: {
  nome: RecommendationShelf; title: string; data: Track[]; chegou: boolean;
  aoAbrirAcoes: (t: Track, contexto: DiscoveryContext, origem: OrigemDaFila) => void;
  largura?: number; lista?: boolean; linhas?: number; largas?: boolean;
  /** S1 (10/12): uma linha por cima do título a dizer porque está ali ("Loved by Rita"). */
  porque?: (t: Track) => string | null;
  /** O artista do "More like": o título leva a cara dele. */
  maisComo?: string;
}) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  // Tocar numa música: com "Start Radio from a song" é o Radio (ver `tocarMusica`).
  const tocarMusica = usePlayer((e) => e.tocarMusica);
  // A carga acabou sem esta: já não vem. Só interessa a quem está vazia, e só essa se redesenha.
  const acabou = useRecomendacoes((e) => !data.length && e.estado === 'pronto');
  const larguraDaPagina = useWindowDimensions().width - ESPREITADELA;
  // Só as prateleiras da store têm "See all": as secções da Home A são listas curtas.
  const daStore = (ORDEM_DAS_PRATELEIRAS as readonly string[]).includes(nome);
  // Chegou e veio vazia: a seccao desaparece, sem deixar um titulo orfao. Com
  // a carga acabada e nada a chegar (falhou, e não havia cópia), também: um
  // esqueleto que já não espera por nada ficava em "Still loading…" (8/12).
  if ((chegou || acabou) && data.length === 0) return null;
  // A primeira seccao e uma LISTA e as outras carrosseis, de proposito: seis
  // prateleiras da mesma forma leem-se como um rolo so, e a mudanca de forma
  // e o que diz "isto aqui e outra coisa" sem precisar de o escrever.
  const emLista = lista && chegou;
  // Só ao tocar: guardar uma música não volta a desenhar a prateleira.
  const contextoDe=(track:Track)=>contextoDaPrateleira(nome,useSaved.getState().keys.has(`${track.source}:${track.sourceId}`));
  // De onde vem (24/11): o topo do leitor ficava só com o símbolo. A mesma do "See all".
  const origem:OrigemDaFila={tipo:'prateleira',nome:title,id:nome};
  const abrirAcoes=(track:Track)=>aoAbrirAcoes(track,contextoDe(track),origem);
  return (
    <View style={s.recsSection}>
      <View style={[s.sectionHeader, { alignItems: 'flex-start' }]}>
        {/* O motivo vai aqui, uma vez, e não por baixo de cada cartão: era a
            mesma frase em todos, cortada a meio. Ver `notaDaPrateleira`. */}
        <View style={{ flex: 1, minWidth: 0 }}>
          {maisComo ? <TituloMaisComo artista={maisComo} /> : (
            <>
              <Text style={s.sectionTitle}>{title}</Text>
              <Text numberOfLines={1} style={s.sectionNota}>{notaDaPrateleira(nome)}</Text>
            </>
          )}
        </View>
        {daStore && chegou && data.length > (emLista ? linhas : 0) && (
          <Pressable
            hitSlop={13}
            onPress={() => navigation.navigate('Prateleira', {
              titulo: title, fonte: { tipo: 'prateleira', nome: nome as NomeDaPrateleira },
            })}
          >
            {/* Na linha do título, e não ao meio das duas linhas do
                cabeçalho. */}
            <Text style={[s.verTudo, { paddingTop: 3 }]}>See all</Text>
          </Pressable>
        )}
      </View>
      {emLista ? (
        // Páginas de três linhas, e desliza-se para a direita. Uma lista
        // vertical cortada em três dava três músicas e um "See all"; assim
        // cabem trinta no espaço de três, sem sair do ecrã.
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={larguraDaPagina}
          snapToAlignment="start"
          disableIntervalMomentum
        >
          {paginasDe(data, linhas).map((pagina, n) => (
            <View key={n} style={{ width: larguraDaPagina }}>
              {pagina.map((track) => (
                <TrackRow
                  key={`${track.source}:${track.sourceId}`}
                  track={track}
                  mostrarDuracao={false}
                  refrao
                  onPress={() => tocarMusica(track, data, true, contextoDe(track), origem)}
                  onAction={() => abrirAcoes(track)}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      ) : !chegou ? (
        // Com a FORMA do que vem. Um esqueleto de carrossel a dar lugar a
        // uma lista é um salto, e um esqueleto existe justamente para não
        // haver salto nenhum.
        lista ? <SkeletonDeFaixas linhas={linhas} />
              : <SkeletonDePrateleira largura={largas ? CARTAO_LARGO : largura} cartoes={largas ? 2 : 4} />
      ) : largas ? (
        // Capa à esquerda, texto à direita. Depois das playlists a página já
        // deu duas formas -- páginas de linhas e mosaicos grandes -- e uma
        // terceira volta aos quadradinhos seria voltar atrás. Isto lê-se
        // como a fila de reprodução, que é uma forma que já existe na app.
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.horizontalScroll}>
          {data.map((track) => (
            <Pressable
              key={`${track.source}:${track.sourceId}`}
              onPress={() => tocarMusica(track, data, true, contextoDe(track), origem)}
              onLongPress={(e) => {
                hapticSelection();
                // Segurar e levantar (25/11): o cartão sobe para o menu.
                levantar(e.currentTarget, (
                  <View style={s.cartaoLargo}>
                    {track.artworkUrl ? <Image source={{ uri: capaParaLista(track.artworkUrl)! }} style={s.capaLarga} contentFit="cover" /> : <View style={[s.capaLarga, s.artFallback]} />}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={s.cardTitle}>{tituloDaFaixa(track)}</Text>
                      <Text numberOfLines={1} style={s.cardArtist}>{displayArtist(track)}</Text>
                    </View>
                  </View>
                ), { semFundo: true });
                abrirAcoes(track);
              }}
              delayLongPress={350}
              style={({ pressed }) => [s.cartaoLargo, pressed && { opacity: 0.8 }]}
            >
              {track.artworkUrl ? (
                <Image source={{ uri: capaParaLista(track.artworkUrl)! }} style={s.capaLarga} contentFit="cover" transition={200} />
              ) : (
                <View style={[s.capaLarga, s.artFallback]}>
                  <Ionicons name="musical-note" size={20} color={colors.textTertiary} />
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.cardTitle}>{tituloDaFaixa(track)}</Text>
                <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.cardArtist}>{displayArtist(track)}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
      <ScrollView
        // O New to you troca de lote inteiro: uma fila nova (volta ao princípio), e a
        // velha apaga por cima dela (`desenhoDasPrateleiras`).
        key={nome === 'nuncaLancado' ? loteDoNovoParaTi(data) : undefined}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.horizontalScroll}
      >
        {data.map((track) => (
          <Pressable
            key={`${track.source}:${track.sourceId}`}
            onPress={() => tocarMusica(track, data, true, contextoDe(track), origem)}
            onLongPress={(e) => {
              hapticSelection();
              // Segurar e levantar (25/11): o cartão sobe para o menu.
              levantar(e.currentTarget, (
                <View style={[s.recCard, { width: largura }]}>
                  {track.artworkUrl ? <Image source={{ uri: capaParaLista(track.artworkUrl)! }} style={[s.cardArt, { width: largura, height: largura }]} contentFit="cover" />
                    : <View style={[s.cardArt, { width: largura, height: largura }, s.artFallback]} />}
                  <Text numberOfLines={1} style={s.cardTitle}>{tituloDaFaixa(track)}</Text>
                  <Text numberOfLines={1} style={s.cardArtist}>{displayArtist(track)}</Text>
                </View>
              ), { semFundo: true });
              abrirAcoes(track);
            }}
            delayLongPress={350}
            style={({ pressed }) => [s.recCard, { width: largura }, pressed && { opacity: 0.8 }]}
          >
            <View>
              {track.artworkUrl ? (
                <Image
                  // A mqdefault: a hqdefault traz o vídeo 16:9 com duas faixas
                  // pretas, que num quadrado se viam por baixo da capa.
                  source={{ uri: capaParaLista(track.artworkUrl)! }}
                  style={[s.cardArt, { width: largura, height: largura }]}
                  contentFit="cover"
                  transition={200}
                />
              ) : (
                <View style={[s.cardArt, { width: largura, height: largura }, s.artFallback]}>
                  <Ionicons name="musical-note" size={24} color={colors.textTertiary} />
                </View>
              )}
              <BotaoDoRefrao track={track} forma="capa" />
            </View>
            {porque ? (
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.cardPorque}>{porque(track) ?? ' '}</Text>
            ) : null}
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.cardTitle}>
              {tituloDaFaixa(track)}
            </Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.cardArtist}>
              {displayArtist(track)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      )}
    </View>
  );
});

/**
 * Uma prateleira de MISTURAS: estilos, rádios ou décadas. O que muda entre elas é o título e a
 * lista; tudo o resto é igual, e está escrito uma vez.
 */
export const PrateleiraDeMisturas = memo(function PrateleiraDeMisturas({ titulo, lista, forma = 'mistura', aoAbrirMenu }: {
  titulo: string; lista: Mistura[]; forma?: 'mistura' | 'radio';
  /** Segurar numa: o menu abre junto ao cartão. */
  aoAbrirMenu: (m: Mistura, cartao: View | null) => void;
}) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const molduras = useRef(new Map<string, View | null>()).current;
  const quadrados = useRef(new Map<string, View | null>()).current;
  if (lista.length === 0) return null;
  return (
    <View style={s.recsSection}>
      <View style={s.sectionHeader}>
        <Text style={[s.sectionTitle, { flex: 1 }]}>{titulo}</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.horizontalScroll}
      >
        {lista.map((m) => {
          // As capas da Home com vida (10/12): o rádio R2 (as caras no quadrado de cor)
          // e a mistura M2 (uma capa e a risca com o nome). Eram todas um mosaico.
          const artista = forma === 'radio' ? m.nome.replace(/ radio$/i, '') : '';
          const nomes = artistasDaMistura(m.faixas, artista);
          const capa = m.faixas.find((t) => t.artworkUrl)?.artworkUrl ?? null;
          return (
            <Pressable
              key={m.id}
              ref={(r) => { molduras.set(m.id, r); }}
              collapsable={false}
              onPress={() => entrarPeloQuadrado(quadrados.get(m.id) ?? null, {
                capas: forma === 'radio' ? m.faixas.slice(0, 4).map((t) => t.artworkUrl) : [capa], raio: radii.sm, destino: 'titulo',
                navegar: (voo) => navigation.navigate('Prateleira', { titulo: m.nome, fonte: { tipo: 'mistura', id: m.id }, ...(voo ? { voo } : {}) }),
              })}
              onLongPress={() => aoAbrirMenu(m, molduras.get(m.id) ?? null)}
              delayLongPress={350}
              style={({ pressed }) => [{ width: LADO_DE_HOJE }, pressed && { opacity: 0.8 }]}
            >
              <View ref={(v) => { quadrados.set(m.id, v); }} collapsable={false}>
                {forma === 'radio'
                  ? <CapaDoRadio artista={artista} vizinhos={nomes.slice(0, 2)} lado={LADO_DE_HOJE} />
                  : <CapaDaMistura capa={capa} nome={m.nome} lado={LADO_DE_HOJE} />}
              </View>
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.cardTitle}>{m.nome}</Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.cardArtist}>
                {(forma === 'radio' ? [artista, ...nomes.slice(0, 2)] : nomes.slice(0, 3)).join(', ') || `${m.faixas.length} songs`}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

/** "Albums with songs you like" (10/12): os da biblioteca com 3 ou mais; abrem a página do álbum. */
export const PrateleiraDeAlbuns = memo(function PrateleiraDeAlbuns({ albuns }: { albuns: Recomendacoes['albuns'] }) {
  const { irPara } = useDestinos();
  if (albuns.length < 2) return null;
  return (
    <View style={s.recsSection}>
      <View style={s.sectionHeader}>
        <Text style={[s.sectionTitle, { flex: 1 }]}>Albums with songs you like</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.horizontalScroll}>
        {albuns.map((a) => {
          const capa = a.faixas.find((t) => t.artworkUrl)?.artworkUrl;
          return (
            <Pressable
              key={`${a.artista}:${a.album}`}
              accessibilityRole="button"
              accessibilityLabel={`${a.album}, ${a.artista}`}
              onPress={() => { contar('albuns', 'tocadas'); irPara({ tipo: 'album', nome: a.album }); }}
              style={({ pressed }) => [{ width: LADO_DE_HOJE }, pressed && { opacity: 0.8 }]}
            >
              <View style={[s.capaDoAlbum, { width: LADO_DE_HOJE, height: LADO_DE_HOJE }]}>
                {capa ? <Image source={{ uri: capaParaLista(capa)! }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
                  : <Ionicons name="disc-outline" size={28} color={colors.textTertiary} />}
              </View>
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.cardTitle}>{a.album}</Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.cardArtist}>
                {`${a.artista} · ${a.faixas.length} songs you like`}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

/** "Artists you might like" (10/12): círculos; abrem a página do artista. */
export const PrateleiraDeArtistas = memo(function PrateleiraDeArtistas({ paraTi }: { paraTi: Recomendacoes['artistasParaTi'] }) {
  const { irPara } = useDestinos();
  if (paraTi.length < MINIMO_POR_SECCAO) return null;
  return (
    <View style={s.recsSection}>
      <View style={[s.sectionHeader, { alignItems: 'flex-start' }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.sectionTitle}>Artists you might like</Text>
          <Text numberOfLines={1} style={s.sectionNota}>Close to who you play</Text>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.horizontalScroll}>
        {paraTi.map((a) => (
          <Pressable
            key={a.chave}
            accessibilityRole="button"
            accessibilityLabel={a.nome}
            onPress={() => { contar('artistas', 'tocadas'); irPara({ tipo: 'artista', nome: a.nome }); }}
            style={({ pressed }) => [{ width: CIRCULO_DO_ARTISTA, alignItems: 'center' }, pressed && { opacity: 0.8 }]}
          >
            <CirculoDoArtista nome={a.nome} lado={CIRCULO_DO_ARTISTA} />
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[s.cardTitle, { textAlign: 'center' }]}>{a.nome}</Text>
            {a.perto[0] ? (
              <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[s.cardArtist, { textAlign: 'center' }]}>{`Close to ${a.perto[0]}`}</Text>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
});

/**
 * O "Jump back in" (3/10): os últimos sítios de onde se ouviu, quatro atalhos em duas colunas.
 */
export const PrateleiraParaVoltar = memo(function PrateleiraParaVoltar({ atalhos, aoVoltar }: {
  atalhos: Recente[]; aoVoltar: (r: Recente, quadrado: View | null) => void;
}) {
  const quadrados = useRef(new Map<string, View | null>()).current;
  if (atalhos.length < 2) return null;
  return (
    <View style={{ marginTop: HOME.entreSeccoes }}>
      <View style={s.sectionHeader}>
        <Text accessibilityRole="header" style={s.sectionTitle}>Jump back in</Text>
      </View>
      <View style={[s.atalhos, { marginTop: HOME.tituloAoConteudo }]}>
        {/* Quatro na Home A (8/12): desce para depois da primeira linha e encolhe. */}
        {atalhos.slice(0, ATALHOS_NA_HOME).map((r) => (
          // Cada um é um corte de seda da cor da capa dele (22/12).
          <CorteDeSeda
            key={r.chave}
            nome={r.chave}
            altura={ALTURA_DO_ATALHO}
            capa={r.tipo === 'guardadas' ? null : capaParaLista(r.capas[0] ?? null)}
            paleta={r.tipo === 'guardadas' ? SEDA_DAS_GUARDADAS : undefined}
            label={r.nome}
            onPress={() => aoVoltar(r, quadrados.get(r.chave) ?? null)}
            style={s.atalho}
          >
            {r.tipo === 'guardadas' ? (
              // Sem capa: o coração por cima do tecido.
              <View style={[s.atalhoCapa, s.atalhoCoracao]}>
                <Ionicons name="heart" size={22} color={colors.text} />
              </View>
            ) : r.tipo === 'artista' && !r.capas[0] ? (
              <View style={[s.atalhoCapa, s.atalhoCoracao]}>
                <Ionicons name="person" size={22} color={colors.text} />
              </View>
            ) : (
              // A fotografia de um artista enche o quadrado como as capas (era um círculo).
              <View ref={(v) => { quadrados.set(r.chave, v); }} collapsable={false} style={s.atalhoCapa}>
                {(r.tipo !== 'artista' && r.capas.length >= 4 ? r.capas.slice(0, 4) : r.capas.slice(0, 1)).map((c, i, todas) => (
                  <Image
                    key={i}
                    source={{ uri: capaParaLista(c)! }}
                    style={todas.length === 1 ? { width: '100%', height: '100%' } : { width: '50%', height: '50%' }}
                    contentFit="cover"
                    transition={200}
                  />
                ))}
              </View>
            )}
            <Text numberOfLines={2} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.atalhoNome}>{r.tipo === 'playlist' ? semGritar(r.nome) : r.nome}</Text>
          </CorteDeSeda>
        ))}
      </View>
    </View>
  );
});

/** O que o ecrã também usa: o espaço de uma secção, a linha do título e o carrossel. */
export const estilosDasPrateleiras = StyleSheet.create({
  recsSection: {
    marginTop: HOME.entreSeccoes,
    gap: HOME.tituloAoConteudo,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  // 22 pt (3/10, auditoria 1.2): a hierarquia saltava do título de 32 para
  // 16, e as prateleiras liam-se como listas.
  sectionTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.2,
    color: colors.text,
  },
  horizontalScroll: {
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  artFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const styles = StyleSheet.create({
  /**
   * A grelha de atalhos: duas colunas de rectangulos baixos.
   *
   * Rectangulo e nao quadrado, e e essa a diferenca entre isto e as
   * prateleiras: aqui a capa e pequena e o nome vive AO LADO dela, o que faz
   * caber oito destinos na altura que uma prateleira gasta com quatro.
   */
  atalhos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  atalho: { flexGrow: 1, flexBasis: '46%', minWidth: 0, gap: 10 },
  atalhoCapa: { width: ALTURA_DO_ATALHO, height: ALTURA_DO_ATALHO, flexDirection: 'row', flexWrap: 'wrap' },
  // Sem `wrap`: a capa partilha o `flexWrap` da colagem de quatro, e com ele
  // o coração (e a foto do artista) encostava ao topo -- visto nas
  // screenshots de 4/10.
  atalhoCoracao: {
    flexWrap: 'nowrap',
    alignItems: 'center',
    justifyContent: 'center',
  },
  atalhoNome: {
    flex: 1, fontSize: 15, lineHeight: 19, fontWeight: '600', color: colors.text, paddingRight: spacing.sm,
    textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5,
  },
  recCard: {
    width: 120,
    gap: 4,
  },
  cardArt: {
    width: 120,
    height: 120,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  // Os tamanhos do "Made for you" (22/12): as prateleiras tinham o nome a 13 e o artista a 11.
  cardTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text, marginTop: 4 },
  cardArtist: { fontSize: 13, lineHeight: 17, color: colors.textSecondary, marginTop: -3 },
  cardPorque: { fontSize: 12, lineHeight: 16, color: colors.textTertiary, marginTop: 4, marginBottom: -6 },
  capaDoAlbum: {
    borderRadius: radii.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  sectionNota: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: 1 },
  cartaoLargo: {
    width: CARTAO_LARGO,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingRight: spacing.sm,
  },
  capaLarga: {
    width: 52,
    height: 52,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  verTudo: {
    ...type.caption,
    fontSize: 15, lineHeight: 20,
    color: colors.textSecondary,
  },
});
const s = { ...estilosDasPrateleiras, ...styles };
