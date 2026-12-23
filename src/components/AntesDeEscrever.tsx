import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React, { useMemo, useRef } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SharedItem } from '../api/social';
import { rotuloDoAberto, type AbertoDaPesquisa } from '../lib/abertosDaPesquisa';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { enviadasParaTi } from '../lib/enviadasParaTi';
import { hapticSelection } from '../lib/haptics';
import { haQuantoTempo } from '../lib/social';
import { useAbertosDaPesquisa } from '../state/abertosDaPesquisa';
import { savedKey, useSaved } from '../state/saved';
import { useSocial } from '../state/social';
import { colors, ESCALA_MAXIMA, radii, spacing, type } from '../theme';
import type { Track } from '../types';
import { BotaoGuardar } from './BotaoGuardar';
import { EmptyState } from './EmptyState';
import { EntradaEmCascata } from './EntradaEmCascata';
import { FriendAvatar } from './FriendAvatar';
import { useSemSalto } from './Revelar';

/**
 * A pesquisa antes de escrever (20/12, `docs/pesquisa-maquete.html`, a P1).
 *
 * Era só "Recent searches", texto com um relógio em cada linha. Agora é o que
 * se tem à mão para procurar sem escrever:
 *  - **Recent searches**: as pesquisas confirmadas, em etiquetas, em cima, no lugar do
 *    cartão grande "What's playing?" da maquete (o João, 20/12: "tira o retângulo do whats
 *    playing e coloca aí o searched"; o ouvido vive no campo). Tira-se uma a segurar nela
 *    (22/12): eram dez cruzes. As parecidas já chegam juntas (`lib/pesquisasRecentes.ts`);
 *  - **Sent to you**: o que os amigos mandaram há pouco e ainda não está nas
 *    Liked Songs (`lib/enviadasParaTi.ts`, da inbox que o Social já tem);
 *  - **You opened**: as capas do que se abriu a partir da pesquisa
 *    (`state/abertosDaPesquisa.ts`, só do aparelho), o artista redondo.
 * Nenhum pedido novo ao abrir.
 */
export function AntesDeEscrever({ topo, fundo, historico, aoEscolherPesquisa, aoTirarPesquisa, aoLimpar, aoAbrir, aoTocarEnviada }: {
  topo: number;
  fundo: number;
  historico: readonly string[];
  aoEscolherPesquisa: (q: string) => void;
  aoTirarPesquisa: (q: string) => void;
  aoLimpar: () => void;
  aoAbrir: (a: AbertoDaPesquisa) => void;
  aoTocarEnviada: (faixa: Track, de: string) => void;
}) {
  const abertos = useAbertosDaPesquisa((s) => s.lista);
  const recebidas = useSocial((s) => s.received);
  const guardadas = useSaved((s) => s.keys);
  // Uma que se guarda aqui fica onde está, com o coração cheio, até se sair da pesquisa.
  const guardadasAqui = useRef(new Set<string>()).current;
  const enviadas = useMemo(
    () => enviadasParaTi(recebidas, (f) => guardadas.has(savedKey(f)) && !guardadasAqui.has(savedKey(f))),
    [recebidas, guardadas, guardadasAqui],
  );
  // Uma secção que chega depois (o disco, a inbox) ou uma etiqueta que sai: o resto desliza.
  useSemSalto(`${enviadas.length}:${abertos.length}:${historico.length}`);

  if (!enviadas.length && !abertos.length && !historico.length) {
    return (
      <View style={{ flex: 1, paddingTop: topo }}>
        <EmptyState icon="search-outline" title="Start typing to search" subtitle="Search for any song." />
      </View>
    );
  }

  let indice = 0;
  return (
    <Animated.ScrollView
      scrollIndicatorInsets={{ top: topo }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingTop: topo + spacing.lg, paddingBottom: fundo, gap: spacing.xl }}
    >
      {historico.length > 0 ? (
        <EntradaEmCascata indice={indice++}>
          <View style={estilos.cabecalho}>
            <Text style={[estilos.titulo, { paddingHorizontal: 0, marginBottom: 0 }]} accessibilityRole="header">Recent searches</Text>
            <Pressable hitSlop={13} accessibilityRole="button" accessibilityLabel="Clear recent searches" onPress={aoLimpar}>
              <Text style={estilos.limpar}>Clear</Text>
            </Pressable>
          </View>
          <View style={estilos.etiquetas}>
            {historico.map((q) => (
              <Pressable hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} key={q} accessibilityRole="button" accessibilityLabel={`Search again for ${q}`} accessibilityHint="Hold to remove"
                accessibilityActions={[{ name: 'delete', label: 'Remove' }]}
                onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'delete') aoTirarPesquisa(q); }}
                onPress={() => aoEscolherPesquisa(q)} onLongPress={() => aoTirarPesquisa(q)} delayLongPress={350}
                style={({ pressed }) => [estilos.etiqueta, pressed && { opacity: 0.6 }]}>
                <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={estilos.etiquetaTexto}>{q}</Text>
              </Pressable>
            ))}
          </View>
        </EntradaEmCascata>
      ) : null}

      {enviadas.length > 0 ? (
        <EntradaEmCascata indice={indice++}>
          <Text style={estilos.titulo} accessibilityRole="header">Sent to you</Text>
          {enviadas.map((r) => <LinhaEnviada key={r.id} item={r} aoTocar={aoTocarEnviada} aoGuardar={(f) => guardadasAqui.add(savedKey(f))} />)}
        </EntradaEmCascata>
      ) : null}

      {abertos.length > 0 ? (
        <EntradaEmCascata indice={indice++}>
          <Text style={estilos.titulo} accessibilityRole="header">You opened</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            contentContainerStyle={estilos.abertos}>
            {abertos.map((a) => {
              const nome = a.tipo === 'musica' ? tituloDaFaixa(a.faixa) : a.nome;
              const capa = capaParaLista(a.capa);
              const redonda = a.tipo === 'artista';
              return (
                <Pressable key={`${a.tipo}:${a.chave}`} accessibilityRole="button" accessibilityLabel={`${nome}, ${rotuloDoAberto(a)}`}
                  onPress={() => { hapticSelection(); aoAbrir(a); }}
                  style={({ pressed }) => [estilos.aberto, pressed && { opacity: 0.6 }]}>
                  <View style={[estilos.capaAberta, redonda && estilos.redonda]}>
                    {capa ? <Image source={{ uri: capa }} style={StyleSheet.absoluteFill} contentFit="cover" /> : (
                      <Ionicons name={redonda ? 'person' : 'musical-notes-outline'} size={28} color={colors.textSecondary} />
                    )}
                  </View>
                  <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={estilos.nomeAberto}>{nome}</Text>
                  <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={estilos.tipoAberto}>{rotuloDoAberto(a)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </EntradaEmCascata>
      ) : null}
    </Animated.ScrollView>
  );
}

/** Uma música mandada: a capa, o título, quem a mandou e quando, e o coração. Tocar na linha toca-a. */
function LinhaEnviada({ item, aoTocar, aoGuardar }: { item: SharedItem; aoTocar: (faixa: Track, de: string) => void; aoGuardar: (faixa: Track) => void }) {
  const faixa = item.trackData!;
  const de = item.sender.name || item.sender.username;
  const capa = capaParaLista(faixa.artworkUrl);
  const titulo = tituloDaFaixa(faixa);
  const artista = displayArtist(faixa);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${titulo}, ${artista}, sent by ${de}`}
      onPress={() => { hapticSelection(); aoTocar(faixa, de); }}
      style={({ pressed }) => [estilos.linha, pressed && { backgroundColor: colors.surface }]}>
      <View style={estilos.capaDaLinha}>
        {capa ? <Image source={{ uri: capa }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[type.body, { fontWeight: '600' }]}>{titulo}</Text>
        <View style={estilos.quem}>
          <FriendAvatar avatarUrl={item.sender.avatarUrl} name={de} size={18} />
          <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={estilos.quemTexto}>
            {`${de} · ${haQuantoTempo(item.createdAt)}`}
          </Text>
        </View>
      </View>
      <View onTouchStart={() => aoGuardar(faixa)}><BotaoGuardar track={faixa} tamanho={21} /></View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  // O título das secções da pesquisa (`sectionTitle` do SearchScreen): 22 pt.
  titulo: { fontSize: 22, lineHeight: 27, fontWeight: '800', letterSpacing: -0.2, color: colors.text, paddingHorizontal: spacing.xl, marginBottom: spacing.sm },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.xl, marginBottom: spacing.sm },
  limpar: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: colors.textSecondary },
  linha: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: 8 },
  capaDaLinha: { width: 52, height: 52, borderRadius: radii.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface },
  quem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  quemTexto: { flex: 1, fontSize: 13, lineHeight: 17, color: colors.textSecondary },
  abertos: { paddingHorizontal: spacing.xl, gap: 14 },
  aberto: { width: 96 },
  capaAberta: { width: 96, height: 96, borderRadius: radii.md, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  redonda: { borderRadius: 48 },
  nomeAberto: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: colors.text, marginTop: 7 },
  tipoAberto: { fontSize: 12, lineHeight: 15, color: colors.textTertiary },
  etiquetas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: spacing.xl },
  etiqueta: { maxWidth: '100%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: radii.md, borderCurve: 'continuous', backgroundColor: 'rgba(255,255,255,0.085)' },
  etiquetaTexto: { fontSize: 15, lineHeight: 20, color: colors.text },
});
