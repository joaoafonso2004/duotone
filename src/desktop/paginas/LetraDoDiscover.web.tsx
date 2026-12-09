import React, { useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { useLinhaQueSoa } from '../../hooks/useLinhaQueSoa';
import type { LyricLine } from '../../lib/lyricsParser';
import { linhasDoVerso, luzDoVerso } from '../../lib/versoDoDescobrir';
import { COR, FONT } from '../tokens.web';
import { marcar } from '../ui.web';

/**
 * A letra (a A1 do iPhone; refeita a 9/12 como a do iPhone, `lib/versoDoDescobrir.ts`):
 * as linhas da pré-escuta numa coluna, desenhadas logo que se sabe o ponto do refrão
 * (caladas e medidas antes de o som entrar). A que soa fica inteira e a coluna desliza
 * até ela; as seguintes, do mesmo tamanho, cada vez mais apagadas. Antes trocava-se o
 * bloco inteiro a cada linha (sumia num fotograma e o novo subia, aos saltos). A que
 * sai apaga-se antes de a coluna subir, e a que não cabe inteira em baixo fica apagada,
 * por isso não há máscara. A coluna e as linhas andam por transições de CSS, só
 * `transform` e `opacity` (`dc-coluna`, `dc-linha`). Só com letra sincronizada.
 */
export function LetraDoDiscover({ linhas, inicioS, ate }: { linhas: LyricLine[] | null; inicioS: number | null; ate: number | null }) {
  const novas = useMemo(() => linhasDoVerso(linhas, inicioS), [linhas, inicioS]);
  // Quando a pré-escuta acaba, as linhas ficam para se apagarem (nada some de um fotograma para o outro).
  const guardadas = useRef(novas);
  if (novas.length) guardadas.current = novas;
  const verso = novas.length ? novas : guardadas.current;
  const ativa = useLinhaQueSoa(novas, inicioS, ate);
  const [alto, setAlto] = useState(0);
  const medidas = useRef(new Map<number, { y: number; h: number }>()).current;
  const [, setMedido] = useState(0);
  const medir = (i: number, e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    const m = medidas.get(i);
    if (m && m.y === y && m.h === height) return;
    medidas.set(i, { y, h: height });
    setMedido((n) => n + 1);
  };
  const yAtiva = ativa >= 0 ? medidas.get(verso[ativa].i)?.y : undefined;
  // Sem nenhuma acesa, a coluna fica onde estava (apaga-se no sítio); com outra letra, volta ao princípio.
  const coluna = useRef({ verso, y: 0 });
  if (coluna.current.verso !== verso) coluna.current = { verso, y: 0 };
  if (yAtiva != null) coluna.current.y = yAtiva;
  // A primeira de cada pré-escuta salta para o sítio (nada estava à vista: ao repetir a
  // mesma, a coluna vinha a deslizar do fim enquanto a linha acendia); as outras deslizam.
  const visivel = ativa >= 0 && yAtiva != null;
  const estavaVisivel = useRef(false);
  const salta = visivel && !estavaVisivel.current;
  useEffect(() => { estavaVisivel.current = visivel; });
  return <View style={estilos.letra} onLayout={(e: LayoutChangeEvent) => setAlto(e.nativeEvent.layout.height)}>
    <View {...marcar('dc-coluna', salta ? 'salta' : '')} style={[estilos.colunaDaLetra, { transform: [{ translateY: -coluna.current.y }] }]}>
      {verso.map((l, k) => {
        const m = medidas.get(l.i);
        // Por medir fica apagada: a primeira luz chega sempre por transição.
        const cabe = !!m && yAtiva != null && alto > 0 && m.y + m.h - yAtiva <= alto + 0.5;
        const luz = m ? luzDoVerso(k, novas.length ? ativa : -1, cabe) : 0;
        return <Text key={l.i} {...marcar('dc-linha', luz === 0 ? 'apagada' : '')} aria-hidden={luz === 0} onLayout={(e: LayoutChangeEvent) => medir(l.i, e)}
          style={[estilos.linhaDaLetra, { opacity: luz }]}>{l.texto}</Text>;
      })}
    </View>
  </View>;
}

const estilos = StyleSheet.create({
  letra: { marginTop: 26, height: 140, overflow: 'hidden' },
  colunaDaLetra: { position: 'absolute', left: 0, right: 0, top: 0 },
  linhaDaLetra: { fontFamily: FONT.body, fontSize: 21, lineHeight: 30, fontWeight: '700', color: COR.texto, marginBottom: 6 },
});
