import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { naoLidasPorAmigo } from '../lib/social';
import { useSocial } from '../state/social';
import { colors } from '../theme';
import { BolaDeVidro } from './BotoesDeVidro';

/**
 * As mensagens por ler e os pedidos de amizade por responder: o mesmo número
 * que acende o Social na lateral do PC (`casca.web.tsx`).
 */
export function useAvisosDoSocial(): number {
  const received = useSocial((s) => s.received);
  const seen = useSocial((s) => s.seen);
  const pedidos = useSocial((s) => s.friends.filter((f) => f.status === 'pending' && !f.isSender).length);
  return [...naoLidasPorAmigo(received, seen).values()].reduce((n, v) => n + v, 0) + pedidos;
}

/**
 * A porta para o Social no cabeçalho da Home (5/10, auditoria de consistência
 * N4). No iPhone o Social é um separador fora da barra (seis ícones não
 * cabiam), e só se chegava lá a deslizar para lá do Perfil ou pelo botão do
 * perfil. A Home é onde já estão os amigos a ouvir.
 */
export function BotaoDasMensagens({ onPress }: { onPress: () => void }) {
  const avisos = useAvisosDoSocial();
  return (
    // O mesmo vidro da lupa e da gaveta (22/12). Antes, caixas de 44 pt sem fundo ao lado de
    // uma com ele (8/12, o João: "botões mal posicionados e opacidades diferentes").
    <View>
      <BolaDeVidro claro seleciona={false} icone="chatbubbles-outline" onPress={onPress}
        label={avisos ? `Friends and chats, ${avisos} new` : 'Friends and chats'} />
      {avisos > 0 ? (
        <View style={styles.emblema} pointerEvents="none">
          <Text style={styles.numero}>{avisos > 99 ? '99+' : avisos}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  emblema: {
    position: 'absolute', right: -4, top: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: colors.danger, justifyContent: 'center', borderWidth: 2, borderColor: colors.bg,
  },
  numero: { fontSize: 10, fontWeight: '800', color: '#fff', textAlign: 'center' },
});
