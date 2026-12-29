import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { alturaDaLinha } from '../lib/aparencia';
import { procurarNosFicheiros } from '../lib/ficheirosLocais';
import { FRASES_DOS_ESTADOS } from '../lib/frasesDosEstados';
import { useProcurarEmTudo } from '../hooks/useProcurarEmTudo';
import { useAparencia } from '../state/aparencia';
import { useAlturaDosSeparadores } from '../state/doca';
import { atualizarFicheiros, escolherEImportar, useFicheirosLocais, useLinhasDosFicheiros, usePorEnviar } from '../state/ficheirosLocais';
import { usePlayer } from '../state/player';
import { colors, MINI_PLAYER_HEIGHT, radii, spacing, type } from '../theme';
import type { Track } from '../types';
import { EmptyState } from './EmptyState';
import { ListaAnimada } from './ListaAnimada';
import { PillButton } from './PillButton';
import { useSemSalto } from './Revelar';
import type { CabecalhoQueEncolhe } from './Screen';
import { SkeletonDeFaixas } from './Skeleton';
import { TrackActionsSheet } from './TrackActionsSheet';
import { TrackRow } from './TrackRow';

/**
 * A ficha "Your files" da Library do iPhone (24/12, a A de
 * `docs/ficheiros-locais-final-maquete.html`): as músicas que a pessoa importou, aqui ou no
 * PC, na linha de sempre. O estado de cada uma é o `EstadoDoFicheiro`, dentro da linha.
 */
const ORIGEM = { tipo: 'ficheiros', nome: 'Your files' } as const;
const chave = (t: Track) => t.sourceId;

export function FicheirosDaBiblioteca({ cab, topo, procura }: { cab: CabecalhoQueEncolhe; topo?: React.RefObject<any>; procura: string }) {
  const insets = useSafeAreaInsets();
  const separadores = useAlturaDosSeparadores();
  const linhas = useLinhasDosFicheiros();
  const lida = useFicheirosLocais((s) => s.lida);
  const [menuDe, setMenuDe] = useState<Track | null>(null);
  const procurarEmTudo = useProcurarEmTudo();
  useFocusEffect(useCallback(() => { atualizarFicheiros(); }, []));
  const faixas = useMemo(() => {
    const ids = new Set(procurarNosFicheiros(linhas.map((l) => l.ficheiro), procura).map((f) => f.id));
    return linhas.filter((l) => ids.has(l.ficheiro.id)).map((l) => l.faixa);
  }, [linhas, procura]);
  const altura = alturaDaLinha(useAparencia((s) => s.listas));
  const alturaFixa = useCallback(() => altura, [altura]);
  // A fila são todos os ficheiros, mesmo com a lupa a cortar a lista (28/12).
  const tocar = useCallback((t: Track) => { void usePlayer.getState().tocarMusica(t, linhas.map((l) => l.faixa), true, undefined, ORIGEM); }, [linhas]);
  const desenhar = useCallback(({ item }: { item: Track }) => <TrackRow track={item} acompanharATocar showSavedBadge onPress={tocar} onAction={setMenuDe} />, [tocar]);
  // Estável: a barra da percentagem redesenha-se sozinha, e a lista não.
  const cabecalho = useMemo(() => <FaixaDoEnvio />, []);
  // As que entram e as que saem deslizam; com uma pesquisa escrita a lista muda a cada letra.
  useSemSalto(procura ? 'procura' : linhas.length > 0);

  if (!lida) return <View style={{ paddingTop: cab.espaco }}><SkeletonDeFaixas /></View>;
  if (!linhas.length) return <View style={{ flex: 1, paddingTop: cab.espaco }}>
    <FaixaDoEnvio />
    <EmptyState icon="musical-notes-outline" title="Add your own music"
      subtitle="Songs from your iPhone are synced to your account, so they play on your PC too.">
      <View style={{ marginTop: spacing.xl, alignItems: 'center', paddingHorizontal: spacing.xl, gap: spacing.md }}>
        <PillButton label="Add files" onPress={() => { void escolherEImportar(); }} />
        <Text style={s.formatos}>MP3, M4A, FLAC or WAV, up to 20 MB each.</Text>
      </View>
    </EmptyState>
  </View>;
  return <View style={{ flex: 1 }}>
    <ListaAnimada
      ref={topo} data={faixas} extraData={desenhar} keyExtractor={chave}
      getFixedItemSize={alturaFixa} estimatedItemSize={altura}
      ListHeaderComponent={cabecalho}
      ListEmptyComponent={procura ? <EmptyState icon="search-outline" title={FRASES_DOS_ESTADOS.semCorrespondencias.titulo}
        subtitle={FRASES_DOS_ESTADOS.semCorrespondencias.corpo(procura, 'songs')} acoes={procurarEmTudo(procura)} /> : null}
      contentContainerStyle={{ paddingTop: cab.espaco, paddingBottom: separadores + insets.bottom + MINI_PLAYER_HEIGHT + 32 }}
      keyboardShouldPersistTaps="handled"
      onScroll={cab.onScroll} scrollEventThrottle={cab.scrollEventThrottle} scrollIndicatorInsets={{ top: cab.espaco }}
      renderItem={desenhar}
    />
    <TrackActionsSheet visible={!!menuDe} track={menuDe} origem={ORIGEM} onClose={() => setMenuDe(null)} />
  </View>;
}

/** "Adding 3 of 12" e depois "Syncing 9 songs", com a barra da que está a subir. */
function FaixaDoEnvio() {
  const importacao = useFicheirosLocais((x) => x.importacao);
  const aEnviar = useFicheirosLocais((x) => !!x.aEnviar);
  const enviado = useFicheirosLocais((x) => x.enviado);
  const faltam = usePorEnviar();
  const aberta = !!importacao || (faltam > 0 && aEnviar);
  useSemSalto(aberta);
  if (!aberta) return null;
  const pct = importacao ? Math.round((importacao.feitas / importacao.total) * 100) : enviado;
  return <View style={s.faixa} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
    <View style={s.porCima}>
      <Text numberOfLines={1} style={[type.caption, { color: colors.text, fontWeight: '600', flex: 1 }]}>
        {importacao ? `Adding ${importacao.feitas} of ${importacao.total}` : faltam === 1 ? 'Syncing 1 song' : `Syncing ${faltam} songs`}</Text>
      <Text style={[type.caption, { fontVariant: ['tabular-nums'] }]}>{`${pct}%`}</Text>
    </View>
    <View style={s.barra}><View style={[s.cheio, { width: `${pct}%` }]} /></View>
  </View>;
}

const s = StyleSheet.create({
  faixa: { marginHorizontal: spacing.xl, marginBottom: spacing.md, padding: spacing.md, borderRadius: radii.md, borderCurve: 'continuous', backgroundColor: colors.surface, gap: spacing.sm },
  porCima: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  barra: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden' },
  cheio: { height: 4, borderRadius: 2, backgroundColor: colors.text },
  formatos: { ...type.caption, textAlign: 'center' },
});
