import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { FriendAvatar } from './FriendAvatar';
import { Toque } from './Toque';
import { amigosNaLateral, musicaDoAmigo } from '../lib/amigosNaLateral';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { hapticSelection } from '../lib/haptics';
import { ESCALA } from '../lib/movimento';
import { useDestinos } from '../navigation/destinos';
import { abrirFolhaDoAmigo } from '../state/folhaDoAmigo';
import { useSocial } from '../state/social';
import { colors, ESCALA_MAXIMA, spacing } from '../theme';
import { useSemSalto } from './Revelar';

/** A capa do que um amigo está a ouvir, com a cara dele no canto. */
const CAPA = 124;
const CARA_NO_CANTO = 38;
/** Sem ninguém a ouvir: as caras de quem está online. */
const CARA = 66;

/**
 * Quem dos teus amigos está a ouvir AGORA, no topo do Social (22/12, o "Depois" de
 * docs/iphone-depois-maquete.html): a capa do que ouve, a cara no canto e, por baixo, o
 * nome e a música. Eram caras de 58 com um anel verde, separadas por 112 pt, e a música
 * só se lia num texto de 11.
 *
 * Sem ninguém a ouvir ficam as caras de quem está online, juntas (1/10, o João: um amigo
 * online e parado não estava em lado nenhum). Com alguém a ouvir, esses veem-se pela
 * bolinha verde na lista logo por baixo. Sem ninguém online, isto não existe: nem título,
 * nem espaço, nem uma linha a dizer que não há ninguém.
 *
 * O toque abre a folha do amigo (é lá que está o "Listen along"); segurar abre o perfil,
 * como na linha da Home (`AmigosNaHome`). As Jams dele têm o seu cartão por baixo
 * (`OuvirAgora`).
 */
export function AmigosAOuvir({ margem = spacing.xl }: { /** A margem da página onde vive. */ margem?: number } = {}) {
  const { irPara } = useDestinos();
  // O selector devolve o que está na store, sem construir nada: um array novo a cada
  // leitura punha o `useSyncExternalStore` num ciclo, e a versão não arrancava.
  const amigos = useSocial((s) => s.friends);
  // Sem teto: é uma fila que rola de lado, não a lateral de oito linhas.
  const online = React.useMemo(() => amigosNaLateral(amigos, Infinity).visiveis, [amigos]);
  // Também quem ouve com o ecrã bloqueado (8/11).
  const aOuvir = online.filter((a) => !!musicaDoAmigo(a));
  const comCapas = aOuvir.length > 0;

  useSemSalto(!online.length ? '' : comCapas ? 'capas' : 'caras');
  if (online.length === 0) return null;

  return (
    <View>
      <Text accessibilityRole="header" style={[styles.cabeca, { marginHorizontal: margem }]}>{comCapas ? 'Listening now' : 'Online now'}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.fila, { paddingHorizontal: margem }]}>
        {(comCapas ? aOuvir : online).map((amigo) => {
          const faixa = musicaDoAmigo(amigo);
          const nome = amigo.name || amigo.username;
          const capa = faixa ? capaParaLista(faixa.artworkUrl ?? null) : null;
          return (
            <Toque
              key={amigo.friendId}
              escala={ESCALA.cartao}
              onPress={() => (amigo.musicActivity
                ? abrirFolhaDoAmigo(amigo.friendId)
                : irPara({ tipo: 'perfil', userId: amigo.friendId }))}
              onLongPress={() => { hapticSelection(); irPara({ tipo: 'perfil', userId: amigo.friendId }); }}
              accessibilityRole="button"
              accessibilityLabel={faixa ? `${nome} is listening to ${tituloDaFaixa(faixa)} by ${displayArtist(faixa)}` : `${nome}, online`}
              accessibilityHint={faixa ? 'Opens what they are playing. Touch and hold for their profile.' : undefined}
              style={faixa ? styles.cartao : styles.pessoa}
            >
              {faixa ? (
                <>
                  <View style={styles.quadro}>
                    {capa ? <Image source={{ uri: capa }} style={styles.capa} contentFit="cover" transition={150} />
                      : <View style={[styles.capa, styles.semCapa]}><Ionicons name="musical-notes" size={34} color={colors.textTertiary} /></View>}
                    <View style={styles.cara}><FriendAvatar avatarUrl={amigo.avatarUrl} name={nome} size={CARA_NO_CANTO} /></View>
                  </View>
                  <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.nome}>{nome}</Text>
                  <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.faixa}>{tituloDaFaixa(faixa)}</Text>
                </>
              ) : (
                <>
                  <View><FriendAvatar avatarUrl={amigo.avatarUrl} name={nome} size={CARA} /><View style={styles.online} /></View>
                  <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista} style={styles.nomeDaCara}>{nome}</Text>
                </>
              )}
            </Toque>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  cabeca: { fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.3, color: colors.text, marginBottom: 12 },
  // A cara passa 5 pt para fora da capa; sem este espaço o ScrollView cortava a do fim.
  fila: { gap: 13, paddingBottom: 2 },
  cartao: { width: CAPA },
  quadro: { width: CAPA, height: CAPA, marginBottom: 10 },
  capa: { width: CAPA, height: CAPA, borderRadius: 8, borderCurve: 'continuous', backgroundColor: colors.surfaceHigh },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  // O anel da cor da página separa a cara da capa.
  cara: { position: 'absolute', right: -5, bottom: -5, borderRadius: (CARA_NO_CANTO + 6) / 2, borderWidth: 3, borderColor: colors.bg, backgroundColor: colors.bg },
  nome: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text },
  faixa: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  pessoa: { width: CARA + 8, alignItems: 'center', gap: 6 },
  online: { position: 'absolute', right: 0, bottom: 0, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.online, borderWidth: 3, borderColor: colors.bg },
  nomeDaCara: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, textAlign: 'center' },
});
