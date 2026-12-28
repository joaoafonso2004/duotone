import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { SEGUNDOS_A_GRAVAR } from '../lib/assinaturaDoSom';
import { alternarGuardada } from '../lib/guardarFaixa';
import { hapticNotification, hapticSelection } from '../lib/haptics';
import { avisarErro } from '../lib/avisoDeRemocao';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import { usePlayer } from '../state/player';
import { fecharReconhecimento, reconhecer, useReconhecimento } from '../state/reconhecerMusica';
import { useSaved } from '../state/saved';
import { useTheme } from '../state/theme';
import { colors, radii, spacing, type } from '../theme';
import { BottomSheet } from './BottomSheet';
import { PillButton } from './PillButton';
import { PilulaDeMetal } from './PlayDeMetal';

/**
 * "What's playing?" no iPhone (7/12, `state/reconhecerMusica.ts`): ouve 12 s, diz
 * que música é, e deixa tocá-la ou guardá-la. Abre pelo botão do ouvido ao lado
 * da pesquisa. Sem a mesma música no catálogo com confiança, "Search" põe o nome
 * na pesquisa (`aoPesquisar`).
 */
export function FolhaDoReconhecimento({ visible, onClose, aoPesquisar }: {
  visible: boolean;
  onClose: () => void;
  aoPesquisar: (texto: string) => void;
}) {
  // Montada sempre com a Home: fechada, só muda de cor uma vez por música.
  const cor = useTheme((s) => (visible ? s.theme : s.porTras).color);
  const { fase, musica, faixa, aProcurarFaixa, desde } = useReconhecimento();
  const guardada = useSaved((s) => (faixa ? s.isSaved(faixa) : false));

  // Ao abrir, começa a ouvir; ao fechar, pára (e a música do Duotone volta, se pausou).
  useEffect(() => {
    if (visible) void reconhecer();
  }, [visible]);
  useEffect(() => {
    if (fase === 'encontrada') hapticNotification();
  }, [fase]);

  // A barra de quanto falta: pelo prazo absoluto, redesenhada a cada 200 ms.
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    if (fase !== 'a-ouvir' || desde == null) return undefined;
    const t = setTimeout(() => setAgora(Date.now()), 200);
    return () => clearTimeout(t);
  }, [fase, desde, agora]);
  const progresso = desde == null ? 0 : Math.min(1, (agora - desde) / (SEGUNDOS_A_GRAVAR * 1000));

  const fechar = (tocouOutra = false) => { fecharReconhecimento(tocouOutra); onClose(); };
  const tocar = () => {
    if (!faixa) return;
    fechar(true);
    void usePlayer.getState().tocarMusica(faixa, undefined, true, undefined, null);
  };
  const gostar = async () => {
    if (!faixa) return;
    hapticSelection();
    try { await alternarGuardada(faixa); } catch (e) { avisarErro(mensagemDeErro(e, 'Liked Songs')); }
  };
  const pesquisar = () => {
    if (!musica) return;
    const texto = `${musica.artista} ${musica.titulo}`.trim();
    fechar();
    aoPesquisar(texto);
  };
  const deNovo = () => { hapticSelection(); void reconhecer(); };

  const nome = musica ? {
    titulo: tituloDaFaixa({ source: 'reconhecida', title: musica.titulo, artist: musica.artista }),
    artista: displayArtist({ source: 'reconhecida', title: musica.titulo, artist: musica.artista }),
  } : null;

  return (
    <BottomSheet visible={visible} onClose={() => fechar()} titulo="What's playing?">
      <View style={styles.raiz}>
        {fase === 'a-ouvir' || fase === 'parado' ? (
          <View style={styles.centro}>
            <View style={[styles.circulo, { borderColor: cor }]}>
              <Ionicons name="ear-outline" size={34} color={cor} />
            </View>
            <Text style={styles.estado}>Listening…</Text>
            <Text style={styles.nota}>Hold your phone near the music.</Text>
            <View style={styles.trilho}>
              <View style={[styles.enchimento, { width: `${Math.round(progresso * 100)}%`, backgroundColor: cor }]} />
            </View>
          </View>
        ) : null}

        {fase === 'a-procurar' ? (
          <View style={styles.centro}>
            <ActivityIndicator color={cor} />
            <Text style={styles.estado}>Searching…</Text>
          </View>
        ) : null}

        {fase === 'encontrada' && musica && nome ? (
          <View style={{ gap: spacing.lg }}>
            <View style={styles.cabeca}>
              {musica.capa || faixa?.artworkUrl ? (
                <Image source={{ uri: musica.capa ?? faixa?.artworkUrl ?? undefined }} style={styles.capa} contentFit="cover" />
              ) : (
                <View style={[styles.capa, { backgroundColor: colors.surface }]} />
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={styles.titulo}>{nome.titulo}</Text>
                <Text numberOfLines={1} style={styles.artista}>{nome.artista}</Text>
              </View>
            </View>
            {faixa || aProcurarFaixa ? (
              <View style={styles.acoes}>
                <View style={{ flex: 1 }}>
                  {/* Faz som: a pílula de metal, com o detente (fase 7, 20/12). */}
                  <PilulaDeMetal icone="play" rotulo="Play" onPress={tocar} ocupado={aProcurarFaixa} desligado={!faixa} altura={48} />
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={guardada ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                  disabled={!faixa} hitSlop={8} onPress={() => void gostar()}
                  style={({ pressed }) => [styles.coracao, (!faixa || pressed) && { opacity: 0.5 }]}>
                  <Ionicons name={guardada ? 'heart' : 'heart-outline'} size={24} color={guardada ? cor : colors.text} />
                </Pressable>
              </View>
            ) : (
              <>
                <Text style={styles.nota}>This exact song isn't in Duotone yet.</Text>
                <PillButton label="Search" variant="ghost" onPress={pesquisar} />
              </>
            )}
          </View>
        ) : null}

        {fase === 'nada' || fase === 'erro' ? (
          <View style={styles.centro}>
            <Text style={styles.estado}>{fase === 'nada' ? 'No match' : 'Couldn\'t listen'}</Text>
            <Text style={styles.nota}>
              {fase === 'nada' ? 'Try again closer to the music, or when it\'s louder.' : 'Check your connection and try again.'}
            </Text>
            <PillButton label="Try again" variant="ghost" onPress={deNovo} />
          </View>
        ) : null}

        {fase === 'sem-microfone' ? (
          <View style={styles.centro}>
            <Text style={styles.estado}>Microphone is off</Text>
            <Text style={styles.nota}>Allow Duotone to use the microphone to find songs around you.</Text>
            <PillButton label="Open Settings" variant="ghost" onPress={() => { fechar(); void Linking.openSettings(); }} />
          </View>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  raiz: { paddingBottom: spacing.md, minHeight: 200 },
  centro: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  circulo: { width: 76, height: 76, borderRadius: 38, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  estado: { ...type.body, fontWeight: '600', color: colors.text },
  nota: { ...type.caption, color: colors.textSecondary, textAlign: 'center' },
  trilho: { alignSelf: 'stretch', height: 3, borderRadius: 2, backgroundColor: colors.surface, overflow: 'hidden', marginTop: spacing.md },
  enchimento: { height: 3 },
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  capa: { width: 72, height: 72, borderRadius: radii.md, borderCurve: 'continuous' },
  titulo: { ...type.title, color: colors.text },
  artista: { ...type.body, color: colors.textSecondary, marginTop: 2 },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  coracao: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
