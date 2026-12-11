import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { quemOuveComigo } from '../lib/amigosNaLateral';
import { hapticSelection } from '../lib/haptics';
import { ESCALA } from '../lib/movimento';
import type { Destino } from '../lib/destinos';
import { useAuth } from '../state/auth';
import { useOuvirJuntos } from '../state/ouvirJuntos';
import { useSocial } from '../state/social';
import { colors, spacing, type } from '../theme';
import { BottomSheet } from './BottomSheet';
import { FriendAvatar } from './FriendAvatar';
import { Toque } from './Toque';
import { create } from 'zustand';

/** O anel de metal de quem está ligado (o mesmo `#C4C7CE` do fio e do anel do PC). */
const METAL = '#C4C7CE';
const CARAS_NO_BOTAO = 3;

/**
 * Quem ouve contigo, no leitor do iPhone (11/12, o João escolheu a B de
 * docs/amigos-juntos-leitor-maquete.html: "B, faz"). Como no Spotify, nada por
 * cima do leitor pequeno: um botão na fila de baixo do leitor aberto, ao lado da
 * Queue, só enquanto alguém ouve contigo (o Listen along de um amigo, que publica
 * o `com` na presença ao vivo). O toque abre a folha "Listening with you", com
 * cada um e o "Message"; sem Stop nem Remove (quem segue sai do lado dele).
 *
 * Numa Jam não aparece: lá a sala tem o seu painel (o topo diz "Jam").
 *
 * Três peças: o leitor pergunta `useHaQuemOuveComigo` (um booleano, para não se
 * redesenhar a cada batimento da presença), o botão só existe com alguém, e a
 * folha fica sempre montada (quem sai com ela aberta não a fecha aos saltos).
 */
const useFolha = create<{ aberta: boolean }>(() => ({ aberta: false }));
const abrir = (aberta: boolean) => useFolha.setState({ aberta });

function useQuemOuveComigo() {
  const euId = useAuth((s) => s.session?.user.id ?? null);
  const amigos = useSocial((s) => s.friends);
  const numaJam = useOuvirJuntos((s) => !!s.sessao);
  return useMemo(() => (numaJam ? [] : quemOuveComigo(amigos, euId)), [amigos, euId, numaJam]);
}

/** Há alguém a ouvir contigo (fora de uma Jam)? Só muda quando isto muda. */
export function useHaQuemOuveComigo(): boolean {
  const euId = useAuth((s) => s.session?.user.id ?? null);
  const numaJam = useOuvirJuntos((s) => !!s.sessao);
  return useSocial((s) => !numaJam && quemOuveComigo(s.friends, euId).length > 0);
}

export function BotaoOuvemComigo({ estilo, estiloDoRotulo }: {
  estilo: StyleProp<ViewStyle>;
  estiloDoRotulo: StyleProp<TextStyle>;
}) {
  const comigo = useQuemOuveComigo();
  if (!comigo.length) return null;
  return (
    <Toque
      escala={ESCALA.icone}
      accessibilityRole="button"
      accessibilityLabel={comigo.length === 1 ? `${comigo[0].name || comigo[0].username} is listening with you` : `${comigo.length} listening with you`}
      onPress={() => { hapticSelection(); abrir(true); }}
      style={estilo}
    >
      <View style={styles.caras}>
        {comigo.slice(0, CARAS_NO_BOTAO).map((a, i) => (
          <View key={a.friendId} style={[styles.anelPequeno, i > 0 && styles.sobreposta]}>
            <FriendAvatar avatarUrl={a.avatarUrl} name={a.name || a.username} size={20} />
          </View>
        ))}
      </View>
      <Text style={[estiloDoRotulo, styles.rotulo]} numberOfLines={1}>{`${comigo.length} with you`}</Text>
    </Toque>
  );
}

export function FolhaOuvemComigo({ aoIr }: {
  /** Fecha o leitor e vai (o leitor está por cima de tudo). */
  aoIr: (d: Destino) => void;
}) {
  const aberta = useFolha((s) => s.aberta);
  const comigo = useQuemOuveComigo();
  const fecharE = (fn: () => void) => { abrir(false); setTimeout(fn, 320); };
  return (
      <BottomSheet visible={aberta} onClose={() => abrir(false)} titulo="Listening with you">
        <Text style={styles.sub}>They hear what you play, where you are in the song.</Text>
        {comigo.length ? comigo.map((a) => {
          const nome = a.name || a.username;
          return (
            <View key={a.friendId} style={styles.linha}>
              <Toque escala={ESCALA.cartao} accessibilityRole="link" accessibilityLabel={nome}
                onPress={() => fecharE(() => aoIr({ tipo: 'perfil', userId: a.friendId }))} style={styles.pessoa}>
                <View style={styles.anel}>
                  <FriendAvatar avatarUrl={a.avatarUrl} name={nome} size={42} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.nome} numberOfLines={1}>{nome}</Text>
                  <Text style={styles.estado} numberOfLines={1}>Listening along</Text>
                </View>
              </Toque>
              <Toque escala={ESCALA.botao} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Message ${nome}`}
                onPress={() => fecharE(() => aoIr({ tipo: 'conversa', kind: 'friend', id: a.friendId }))} style={styles.mensagem}>
                <Ionicons name="chatbubble-outline" size={14} color={colors.text} />
                <Text style={styles.mensagemTexto}>Message</Text>
              </Toque>
            </View>
          );
        }) : <Text style={styles.sub}>No one is listening with you right now.</Text>}
      </BottomSheet>
  );
}

const styles = StyleSheet.create({
  caras: { flexDirection: 'row', alignItems: 'center', height: 24 },
  anelPequeno: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: METAL, alignItems: 'center', justifyContent: 'center' },
  sobreposta: { marginLeft: -8 },
  rotulo: { color: colors.text },
  sub: { ...type.caption, color: colors.textSecondary, marginTop: -spacing.sm, marginBottom: spacing.sm },
  linha: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pessoa: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  anel: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: METAL, alignItems: 'center', justifyContent: 'center' },
  nome: { fontSize: 16, fontWeight: '600', color: colors.text },
  estado: { fontSize: 13, color: colors.textSecondary, marginTop: 1 },
  mensagem: {
    flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12,
    borderRadius: 16, borderCurve: 'continuous', backgroundColor: 'rgba(255,255,255,0.1)',
  },
  mensagemTexto: { fontSize: 13, fontWeight: '600', color: colors.text },
});
