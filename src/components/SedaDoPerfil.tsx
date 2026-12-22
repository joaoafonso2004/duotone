import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import type { PaletaDaSala } from '../lib/salaDoPalco';
import { coresDoPerfil } from '../lib/seda';
import { usePaletaDaCapa } from '../hooks/usePaletaDaCapa';
import { trackKey } from '../lib/shuffle';
import { usePlayer } from '../state/player';
import { colors, ESCALA_MAXIMA } from '../theme';
import { PlayDeMetal } from './PlayDeMetal';
import { BotaoDeSeda, CorteDeSeda } from './Seda';

/**
 * A seda de um perfil no iPhone (22/12, o João: "que o cortado de seda tenha as cores do
 * background de cada perfil"): as peças tiram a cor da fotografia do fundo, e não da música
 * que toca. No perfil de um amigo, da dele. No PC não existe (`SedaDoPerfil.web.tsx`).
 */
export type CoresDaSedaDoPerfil = PaletaDaSala | null;

/** As cores do fundo do perfil; `null` enquanto se leem, e o cinzento neutro sem fotografia. */
export function useSedaDoPerfil(fundo: string | null): CoresDaSedaDoPerfil {
  const paleta = usePaletaDaCapa(fundo);
  return useMemo(() => (paleta && fundo ? coresDoPerfil(paleta) : paleta), [paleta, fundo]);
}

/** O botão ao lado do nome: Edit profile, Listen along, You two, Add friend. */
export function BotaoDoPerfil({ rotulo, cores, onPress, desligado }: { rotulo: string; cores: CoresDaSedaDoPerfil; onPress: () => void; desligado?: boolean }) {
  return <BotaoDeSeda rotulo={rotulo} altura={40} paleta={cores} onPress={onPress} desligado={desligado} />;
}

const LADO = 64;

/**
 * Uma música num corte de seda: a do momento, ou a que o amigo está a ouvir. Segurar abre o menu.
 * Quando é ela que está no leitor, o play passa a pausa e continua de onde ficou (22/12, o João:
 * "devia ir para estado de pausa ou não achas?"): antes, tocar outra vez recomeçava-a.
 */
export function MusicaDoPerfil({ faixa, titulo, artista, capa, cores, ocupado = false, onTocar, onSegurar }: {
  faixa: { source: string; sourceId: string };
  titulo: string; artista: string; capa: string | null; cores: CoresDaSedaDoPerfil; ocupado?: boolean;
  onTocar: () => void; onSegurar?: () => void;
}) {
  const uri = capaParaLista(capa);
  const chave = trackKey(faixa);
  const noLeitor = usePlayer((s) => !!s.current && trackKey(s.current) === chave);
  const aTocar = usePlayer((s) => s.isPlaying) && noLeitor;
  const carregar = noLeitor ? () => void usePlayer.getState().togglePlay() : onTocar;
  const rotulo = `${aTocar ? 'Pause' : 'Play'} ${titulo}`;
  return (
    <CorteDeSeda nome={titulo} altura={LADO} paleta={cores} onPress={carregar} onLongPress={onSegurar} label={rotulo}
      dica={onSegurar ? 'Hold for more options' : undefined} style={estilos.corte}>
      {uri ? <Image source={{ uri }} style={estilos.capa} />
        : <View style={[estilos.capa, estilos.semCapa]}><Ionicons name="musical-notes" size={24} color={colors.textTertiary} /></View>}
      <View style={estilos.texto}>
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.titulo}>{titulo}</Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.fixa} style={estilos.artista}>{artista}</Text>
      </View>
      <PlayDeMetal lado={44} label={rotulo} aTocar={aTocar} onPress={carregar} ocupado={ocupado} hitSlop={8} />
    </CorteDeSeda>
  );
}

const sombra = { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 } as const;
const estilos = StyleSheet.create({
  corte: { paddingRight: 12 },
  capa: { width: LADO, height: LADO, backgroundColor: colors.surfaceHigh },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  texto: { flex: 1, minWidth: 0 },
  titulo: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text, ...sombra },
  artista: { fontSize: 15, lineHeight: 20, color: 'rgba(255,255,255,0.84)', ...sombra },
});
