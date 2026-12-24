import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { hapticSelection } from '../lib/haptics';
import { tentarOutraVez, useEstadoDoFicheiro, useFicheirosLocais } from '../state/ficheirosLocais';
import { colors, ESCALA_MAXIMA, type } from '../theme';
import { AnelDeProgresso } from './AnelDeProgresso';

/**
 * O estado de uma música da pessoa, antes do artista, na linha de baixo (24/12, a A de
 * `docs/ficheiros-locais-final-maquete.html`). Vale em todas as listas: "Your files", as
 * Liked Songs e as playlists. Só esta peça redesenha enquanto a música sobe ou desce.
 */
export function EstadoDoFicheiro({ id, children }: { id: string; children: React.ReactNode }) {
  const e = useEstadoDoFicheiro(id);
  const lida = useFicheirosLocais((s) => s.lida);
  // De outra pessoa, numa playlist partilhada: só quem a pôs a ouve.
  if (!e) return lida ? <><Texto>Not available</Texto><Texto>·</Texto>{children}</> : <>{children}</>;
  if (e.estado === 'falhou') return <>
    <Ionicons name="alert-circle-outline" size={13} color={colors.danger} />
    <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[type.caption, { color: colors.danger }]}>{"Couldn't sync"}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Retry sync" hitSlop={{ top: 14, bottom: 14, left: 10, right: 14 }}
      onPress={() => { hapticSelection(); tentarOutraVez(id); }}>
      <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={s.tentar}>Retry</Text>
    </Pressable>
  </>;
  return <>
    {e.estado === 'enviar' || e.estado === 'baixar' ? <>
      <AnelDeProgresso lado={12} grossura={2} fracao={e.pct / 100} />
      <Texto>{`${e.pct}%`}</Texto><Texto>·</Texto>
    </> : e.estado === 'espera' ? <>
      <Ionicons name="time-outline" size={13} color={colors.textSecondary} /><Texto>Waiting</Texto><Texto>·</Texto>
    </> : e.estado === 'nuvem' ? <Ionicons name="cloud-outline" size={14} color={colors.textSecondary} accessibilityLabel="Downloads when you play it" />
      : e.estado === 'aqui' ? <Ionicons name="arrow-down-circle" size={12} color={colors.textSecondary} accessibilityLabel="Downloaded" /> : null}
    {children}
  </>;
}
const Texto = ({ children }: { children: string }) =>
  <Text maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={[type.caption, { fontVariant: ['tabular-nums'] }]}>{children}</Text>;

const s = StyleSheet.create({
  tentar: { ...type.caption, color: colors.text, fontWeight: '600', textDecorationLine: 'underline' },
});
