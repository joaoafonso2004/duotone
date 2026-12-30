import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useMemo } from 'react';
import { AccessibilityInfo, FlatList, StyleSheet, Text, View } from 'react-native';
import { useArrastarLista } from '../hooks/useArrastarLista';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { acoesDaLinha, fraseDoMover } from '../lib/menuDaFaixa';
import { chaveDaOrdem } from '../lib/ordemPropria';
import { colors, spacing, type } from '../theme';
import type { Track } from '../types';
import { LinhaArrastavel } from './LinhaArrastavel';
import { TrackRow } from './TrackRow';

/**
 * Arrumar as Liked Songs (30/12): a lista com a pega ≡, com o gesto da fila e da
 * edição de uma playlist (`useArrastarLista`). Só se arruma: nada se tira aqui, e nada
 * se guarda antes do Save do ecrã.
 */
export function ListaDeArrumar({ faixas, aoMover, topo, fundo }: {
  faixas: Track[];
  aoMover: (de: number, para: number) => void;
  /** O espaço da barra de cima e o do mini leitor com os separadores. */
  topo: number;
  fundo: number;
}) {
  const chaves = useMemo(() => faixas.map(chaveDaOrdem), [faixas]);
  const arrasto = useArrastarLista({ chaves, aoReordenar: aoMover });
  const semAcao = useCallback(() => {}, []);
  return (
    // A moldura mede-se no ecrã para o deslize nas bordas.
    <View ref={arrasto.molduraRef} collapsable={false} style={styles.cheia}>
      <FlatList<Track>
        style={styles.lista}
        ref={arrasto.listaRef}
        data={faixas}
        keyExtractor={chaveDaOrdem}
        scrollEnabled={arrasto.arrastar === null}
        scrollEventThrottle={16}
        onScroll={arrasto.aoRolar}
        onContentSizeChange={arrasto.aoMudarTamanho}
        ListHeaderComponent={<Text style={styles.dica}>Drag ≡ to reorder</Text>}
        contentContainerStyle={{ paddingTop: topo, paddingBottom: fundo }}
        renderItem={({ item, index }) => (
          <LinhaArrastavel {...arrasto.propsDaLinha(index)} podeArrastar
            acessibilidade={{
              rotulo: `${tituloDaFaixa(item)}, ${displayArtist(item)}`,
              acoes: acoesDaLinha({ indice: index, total: faixas.length, tocar: false, podeMover: true, tirar: null, guardada: null, menu: false }),
              aoAcao: (nome) => {
                if (nome !== 'subir' && nome !== 'descer') return;
                const para = index + (nome === 'subir' ? -1 : 1);
                aoMover(index, para);
                AccessibilityInfo.announceForAccessibility(fraseDoMover(tituloDaFaixa(item), para + 1));
              },
            }}>
            {(envolverPega) => {
              const pega = (
                <View accessibilityLabel={`Reorder ${tituloDaFaixa(item)}`} style={styles.pega}>
                  <Ionicons name="reorder-three-outline" size={22}
                    color={arrasto.arrastar === index ? colors.text : colors.textTertiary} />
                </View>
              );
              return (
                <View style={styles.linha}
                  onLayout={index === 0 ? (e) => arrasto.medirLinha(e.nativeEvent.layout.height) : undefined}>
                  <View style={styles.cheia}><TrackRow track={item} onPress={semAcao} /></View>
                  {envolverPega ? envolverPega(pega) : pega}
                </View>
              );
            }}
          </LinhaArrastavel>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cheia: { flex: 1 },
  lista: { backgroundColor: colors.bg },
  dica: { ...type.caption, color: colors.textTertiary, paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.sm },
  linha: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg, paddingRight: spacing.lg },
  // Um alvo de dedo, e não só um desenho, como a pega da fila.
  pega: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
});
