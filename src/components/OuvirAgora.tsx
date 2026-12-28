import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useIsFocused } from '@react-navigation/native';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SocialFriend } from '../state/social';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { textoSobre } from '../lib/corDaCapa';
import { hapticSelection } from '../lib/haptics';
import { ESCALA } from '../lib/movimento';
import { avisarRemocao } from '../lib/avisoDeRemocao';
import { esconderJam, jamsDosAmigos, useJamsEscondidas } from '../state/jamsDosAmigos';
import { ouvirComAmigo } from '../state/ouvirComAmigo';
import { useTheme } from '../state/theme';
import { colors, radii, spacing } from '../theme';
import { AmigosAOuvir } from './AmigosAOuvir';
import { Toque } from './Toque';
import { useSemSalto } from './Revelar';

/**
 * O topo do Social: quem está a ouvir, em capas com a cara no canto, ou as caras de
 * quem está online sem ninguém a ouvir (22/12, `AmigosAOuvir`; o título diz qual das
 * duas é). Era a fila de caras da Home antiga (11/10) e, antes dela, a das "notas".
 * Por baixo, as Jams abertas dos amigos.
 */
export function OuvirAgora({ amigos, gutter }: { amigos: readonly SocialFriend[]; gutter: number }) {
  const comMusica = useMemo(() => amigos
    .filter((a) => a.status === 'accepted' && a.musicActivity), [amigos]);
  return (
    <View>
      <View style={{ marginHorizontal: -gutter }}>
        <AmigosAOuvir margem={gutter} />
      </View>
      <JamsDosAmigos amigos={comMusica} />
    </View>
  );
}

/**
 * As Jams abertas dos amigos que estão a ouvir: um cartão com a música dele e
 * "Join". A pergunta é a mesma da Home (`jamsDosAmigos`, guardada 2 min).
 *
 * Pergunta-se ao entrar no Social e quando um deles muda de música, só com a página à
 * vista (24/12: uma Jam que acabava ficava no ecrã): no máximo um pedido por 2 min.
 * O × tira a Jam daqui (o João: "não há como tirar").
 */
function JamsDosAmigos({ amigos }: { amigos: readonly SocialFriend[] }) {
  const tema = useTheme((s) => s.porTras);
  const [jams, setJams] = useState<Map<string, string>>(new Map());
  const escondidas = useJamsEscondidas((s) => s.ids);
  const aVista = useIsFocused();
  const musicas = amigos.map((a) => `${a.friendId}:${a.musicActivity?.track.sourceId}`).join();
  useEffect(() => {
    if (!aVista) return;
    let vivo = true;
    void jamsDosAmigos().then((m) => { if (vivo) setJams(m); });
    return () => { vivo = false; };
  }, [aVista, musicas]);
  const comJam = amigos.filter((a) => jams.has(a.friendId) && !escondidas.includes(jams.get(a.friendId)!));
  useSemSalto(comJam.map((a) => a.friendId).join());
  if (!comJam.length) return null;
  const corDoTexto = textoSobre(tema.color);
  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
      {comJam.map((a) => {
        const faixa = a.musicActivity?.track ?? null;
        const capa = capaParaLista(faixa?.artworkUrl ?? null);
        const nome = a.name || a.username;
        return (
          <View key={a.friendId} style={[styles.jam, { backgroundColor: tema.soft }]}>
            {capa ? <Image source={{ uri: capa }} style={styles.jamCapa} contentFit="cover" />
              : <View style={[styles.jamCapa, { alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="headset" size={20} color={colors.textSecondary} /></View>}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={styles.jamQuem}>{nome}’s Jam</Text>
              {faixa ? <Text numberOfLines={1} style={styles.jamFaixa}>{tituloDaFaixa(faixa)} · {displayArtist(faixa)}</Text> : null}
            </View>
            <Toque hitSlop={{ top: 5, bottom: 5, left: 4, right: 4 }} escala={ESCALA.botao} accessibilityRole="button" accessibilityLabel={`Join ${nome}'s Jam`}
              onPress={() => { hapticSelection(); void ouvirComAmigo(a, jams.get(a.friendId)); }}
              style={[styles.entrar, { backgroundColor: tema.color }]}>
              <Text style={[styles.entrarTexto, { color: corDoTexto }]}>Join</Text>
            </Toque>
            <Toque hitSlop={{ top: 6, bottom: 6, left: 4, right: 8 }} escala={ESCALA.icone} accessibilityRole="button" accessibilityLabel={`Hide ${nome}'s Jam`}
              onPress={() => {
                hapticSelection();
                const id = jams.get(a.friendId)!;
                esconderJam(id);
                avisarRemocao({ texto: `${nome}’s Jam hidden`, desfazer: () => esconderJam(id, false) });
              }}
              style={styles.tirar}>
              <Ionicons name="close" size={18} color={colors.textSecondary} />
            </Toque>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  jam: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md,
    borderRadius: 18, borderCurve: 'continuous', borderWidth: 1, borderColor: colors.border,
  },
  jamCapa: { width: 48, height: 48, borderRadius: radii.sm, borderCurve: 'continuous', backgroundColor: colors.surfaceHigh },
  jamQuem: { fontSize: 15, fontWeight: '600', color: colors.text },
  jamFaixa: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  entrar: { height: 34, paddingHorizontal: spacing.lg, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tirar: { width: 32, height: 32, marginLeft: -spacing.xs, marginRight: -spacing.xs, alignItems: 'center', justifyContent: 'center' },
  entrarTexto: { fontSize: 15, fontWeight: '600' },
});
