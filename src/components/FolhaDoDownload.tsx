import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { hapticSelection } from '../lib/haptics';
import { colors, spacing, type } from '../theme';
import { BottomSheet } from './BottomSheet';
import { Interruptor } from './Interruptor';
import { PillButton } from './PillButton';

/** O que se escolheu na folha: manter a par. */
export type EscolhaDoDownload = { manter: boolean };

/**
 * "Download playlist" (29/12, a A de `docs/playlists-sempre-descarregadas-maquete.html`): o que
 * vai descarregar e o "Keep it downloaded", que já vem ligado. Até 31/12 também subia o limite
 * de armazenamento; os downloads já não contam para ele.
 */
export function FolhaDoDownload({ visible, onClose, ...resto }: {
  visible: boolean; onClose: () => void;
  nome: string;
  /** "42 songs, about 140 MB": o que falta descarregar (ou a playlist, se já cá está toda). */
  detalhe: string;
  /** Quantas faltam descarregar. */
  faltam: number;
  aoDescarregar: (e: EscolhaDoDownload) => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} titulo="Download playlist">
      <Conteudo {...resto} aoFechar={onClose} />
    </BottomSheet>
  );
}

/** À parte: só se monta com a folha aberta, e o interruptor volta a vir ligado. */
function Conteudo({ nome, detalhe, faltam, aoDescarregar, aoFechar }: {
  nome: string; detalhe: string; faltam: number; aoDescarregar: (e: EscolhaDoDownload) => void; aoFechar: () => void;
}) {
  const [manter, setManter] = useState(true);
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
      <PillButton label={faltam ? 'Download' : 'Done'}
        onPress={() => { aoFechar(); aoDescarregar({ manter }); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  tudo: { paddingBottom: spacing.sm },
  nome: { ...type.body, color: colors.text, fontWeight: '600' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.lg, marginBottom: spacing.xl },
});
