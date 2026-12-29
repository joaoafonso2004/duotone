import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { hapticSelection } from '../lib/haptics';
import { rotuloDoLimite } from '../lib/limiteDoAudio';
import { limiteDoAudioGuardado } from '../lib/youtubeCache';
import { limiteQuePede } from '../state/playlistsNoAparelho';
import { colors, spacing, type } from '../theme';
import type { Track } from '../types';
import { BottomSheet } from './BottomSheet';
import { Interruptor } from './Interruptor';
import { PillButton } from './PillButton';
import { useSemSalto } from './Revelar';

/** O que se escolheu na folha: manter a par, e o limite a que subir (`null`: o de agora chega). */
export type EscolhaDoDownload = { manter: boolean; limite: number | null };

/**
 * "Download playlist" (29/12, a A de `docs/playlists-sempre-descarregadas-maquete.html`): o que
 * vai descarregar e o "Keep it downloaded", que já vem ligado. Se o limite de armazenamento não
 * chegar, diz-se aqui e o botão sobe-o: uma segunda pergunta eram duas folhas seguidas.
 */
export function FolhaDoDownload({ visible, onClose, ...resto }: {
  visible: boolean; onClose: () => void;
  nome: string;
  /** "42 songs, about 140 MB": o que falta descarregar (ou a playlist, se já cá está toda). */
  detalhe: string;
  /** Quantas faltam descarregar. */
  faltam: number;
  /** A playlist inteira: é ela que tem de caber. */
  faixas: readonly Track[];
  aoDescarregar: (e: EscolhaDoDownload) => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} titulo="Download playlist">
      <Conteudo {...resto} aoFechar={onClose} />
    </BottomSheet>
  );
}

/** À parte: só se monta com a folha aberta, e o interruptor volta a vir ligado. */
function Conteudo({ nome, detalhe, faltam, faixas, aoDescarregar, aoFechar }: {
  nome: string; detalhe: string; faltam: number; faixas: readonly Track[]; aoDescarregar: (e: EscolhaDoDownload) => void; aoFechar: () => void;
}) {
  const [manter, setManter] = useState(true);
  const [limitePedido] = useState(() => limiteQuePede(faixas));
  const limite = manter ? limitePedido : null;
  useSemSalto(limite !== null);
  const botao = limite !== null
    ? faltam ? `Raise to ${rotuloDoLimite(limite)} and download` : `Raise to ${rotuloDoLimite(limite)}`
    : faltam ? 'Download' : 'Done';
  return (
    <View style={styles.tudo}>
      <Text numberOfLines={1} style={styles.nome}>{nome}</Text>
      <Text style={type.caption}>{detalhe}</Text>
      <View style={styles.linha}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.nome}>Keep it downloaded</Text>
          <Text style={type.caption}>New songs download by themselves, over Wi-Fi</Text>
        </View>
        <Interruptor value={manter} accessibilityLabel="Keep it downloaded"
          onValueChange={(v) => { hapticSelection(); setManter(v); }} />
      </View>
      {limite !== null ? (
        <Text style={styles.espaco}>
          {`Duotone keeps up to ${rotuloDoLimite(limiteDoAudioGuardado())} now, and this needs more.`}
        </Text>
      ) : null}
      <PillButton label={botao}
        onPress={() => { aoFechar(); aoDescarregar({ manter, limite }); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  tudo: { paddingBottom: spacing.sm },
  nome: { ...type.body, color: colors.text, fontWeight: '600' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.lg, marginBottom: spacing.xl },
  espaco: { ...type.caption, marginTop: -spacing.sm, marginBottom: spacing.lg },
});
