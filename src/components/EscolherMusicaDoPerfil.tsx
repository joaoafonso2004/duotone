import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import type { PaletaDaSala } from '../lib/salaDoPalco';
import { pedirFluidez } from '../state/fluidez';
import { colors } from './socialTokens';
import type { Track } from '../types';
import { BolaDeVidro } from './BotoesDeVidro';
import { BotaoDeSeda } from './Seda';

/**
 * A música do momento, escolhida entre as guardadas (Edit profile do iPhone, 22/12). Uma página por
 * cima do editor, dentro do mesmo `Modal`: uma folha nativa fechava-o (`dentroDeUmModal.ts`).
 */
export function EscolherMusicaDoPerfil({ aberto, musicas, procura, aCarregar, erro, temMusica, cores, aoProcurar, aoEscolher, aoTirar, aoFechar }: {
  aberto: boolean; musicas: Track[]; procura: string; aCarregar: boolean; erro: string; temMusica: boolean; cores: PaletaDaSala | null;
  aoProcurar: (texto: string) => void; aoEscolher: (musica: Track) => void; aoTirar: () => void; aoFechar: () => void;
}) {
  const safe = useSafeAreaInsets();
  const luz = useRef(new Animated.Value(0)).current;
  const [montado, setMontado] = useState(aberto);
  if (aberto && !montado) setMontado(true);
  useEffect(() => {
    if (!montado) return;
    pedirFluidez(600);
    if (!aberto) Keyboard.dismiss();
    Animated.timing(luz, { toValue: aberto ? 1 : 0, duration: aberto ? 420 : 260, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true })
      .start(({ finished }) => { if (finished && !aberto) setMontado(false); });
  }, [aberto, montado, luz]);
  if (!montado) return null;
  return (
    <Animated.View pointerEvents={aberto ? 'auto' : 'none'} accessibilityViewIsModal style={[StyleSheet.absoluteFill, estilos.pagina, { paddingTop: safe.top + 8, opacity: luz,
      transform: [{ translateY: luz.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) }] }]}>
      <View style={estilos.topo}>
        <BolaDeVidro claro seleciona={false} icone="close" label="Close" onPress={aoFechar} />
        <View style={{ flex: 1 }} />
        {temMusica ? <BotaoDeSeda rotulo="Remove" label="Remove song" altura={40} paleta={cores} onPress={aoTirar} /> : null}
      </View>
      <Text accessibilityRole="header" style={estilos.titulo}>Song of the moment</Text>
      <View style={estilos.campo}>
        <Ionicons name="search" size={18} color={colors.textTertiary} />
        <TextInput accessibilityLabel="Find a song for your profile" value={procura} onChangeText={aoProcurar} placeholder="Search your songs"
          placeholderTextColor={colors.textTertiary} autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" style={estilos.escrever} />
      </View>
      {aCarregar ? <ActivityIndicator color={colors.text} style={{ marginTop: 32 }} />
        : <FlatList data={erro ? [] : musicas} keyExtractor={(m) => String(m.id)} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets
            contentContainerStyle={{ paddingBottom: safe.bottom + 24 }} getItemLayout={(_d, i) => ({ length: LINHA, offset: LINHA * i, index: i })}
            initialNumToRender={12} windowSize={7}
            ListEmptyComponent={<Text style={estilos.vazio}>{erro || 'No matching songs in your library.'}</Text>}
            renderItem={({ item }) => {
              const capa = capaParaLista(item.artworkUrl);
              return (
                <Pressable accessibilityRole="button" onPress={() => aoEscolher(item)} style={({ pressed }) => [estilos.linha, pressed && { opacity: 0.6 }]}>
                  <Image source={capa ? { uri: capa } : null} style={estilos.capa} contentFit="cover" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={estilos.nome}>{tituloDaFaixa(item)}</Text>
                    <Text numberOfLines={1} style={estilos.artista}>{displayArtist(item)}</Text>
                  </View>
                </Pressable>
              );
            }} />}
    </Animated.View>
  );
}

const LINHA = 64;
const estilos = StyleSheet.create({
  pagina: { backgroundColor: colors.bg, zIndex: 20 },
  topo: { flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 24 },
  titulo: { fontSize: 28, lineHeight: 36, fontWeight: '800', letterSpacing: -0.5, color: colors.text, marginTop: 16, paddingHorizontal: 24 },
  campo: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, marginHorizontal: 24, marginTop: 14, marginBottom: 10, paddingHorizontal: 14, borderRadius: 12, borderCurve: 'continuous', backgroundColor: 'rgba(255,255,255,0.08)' },
  escrever: { flex: 1, height: 48, fontSize: 17, color: colors.text, padding: 0 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, height: LINHA, paddingHorizontal: 24 },
  capa: { width: 48, height: 48, borderRadius: 8, backgroundColor: colors.surfaceHigh },
  nome: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  artista: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  vazio: { fontSize: 15, lineHeight: 21, color: colors.textSecondary, paddingHorizontal: 24, paddingTop: 20 },
});
