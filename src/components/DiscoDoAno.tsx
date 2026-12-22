import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { hapticSelection } from '../lib/haptics';
import { colors } from './socialTokens';
import { DiscoDeMetal, useTintaDoMetal } from './DiscoDeMetal';
import { abrirHistoriaDoAno, useSinalDoCartao } from './HistoriaDoAno';
import type { Origem } from './PassagemDaHistoria';

/** O lado das capas dos artistas, ao lado das quais está. */
const LADO = 92;

/**
 * O "Your 2026" do iPhone (22/12, a 2 de `docs/your-2026-perfil-maquete.html`): um disco de
 * metal com o "26" gravado, o primeiro círculo do "Your listening" do próprio perfil. Saiu
 * das abas da Home, onde chamava a mais a atenção para uma coisa que se vê uma vez (o João).
 *
 * É o único metal da app que não toca música: abre a story do ano, e a story sai de dentro
 * dele. A luz viaja ao abrir e volta quando ela pousa. Só na época, como na Home.
 */
export function DiscoDoAno({ ano }: { ano: number }) {
  const tinta = useTintaDoMetal();
  const disco = useRef<View>(null);
  const [toques, setToques] = useState(0);
  const abri = useRef(false);

  // A story voltou para dentro do disco: a luz volta também.
  const sinal = useSinalDoCartao((s) => s.n);
  useEffect(() => {
    if (!abri.current || useSinalDoCartao.getState().tipo !== 'pousar') return;
    abri.current = false;
    setToques((n) => n + 1);
  }, [sinal]);

  const medir = () => new Promise<Origem | null>((res) => {
    const v = disco.current;
    if (!v) { res(null); return; }
    v.measureInWindow((x, y, w, h) => res(w > 0 && h > 0 ? { x, y, w, h, disco: true } : null));
  });
  const abrir = () => {
    hapticSelection();
    abri.current = true;
    setToques((n) => n + 1);
    abrirHistoriaDoAno(ano, medir);
  };

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Watch your ${ano}`} onPress={abrir}
      style={({ pressed }) => [styles.caixa, pressed && { opacity: 0.7 }]}>
      <View ref={disco} collapsable={false} style={styles.disco}>
        <DiscoDeMetal lado={LADO} toques={toques}>
          {/* Gravado na peça: não cresce com a letra do sistema, para não sair do disco. */}
          <Text allowFontScaling={false} style={[styles.numero, tinta.gravado, { color: tinta.cor }]}>{String(ano % 100).padStart(2, '0')}</Text>
        </DiscoDeMetal>
      </View>
      <Text numberOfLines={1} style={styles.nome}>{`Your ${ano}`}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  caixa: { width: LADO, alignItems: 'center' },
  disco: { width: LADO, height: LADO },
  numero: { fontSize: 36, lineHeight: 44, fontWeight: '800', letterSpacing: -1.4, fontVariant: ['tabular-nums'] },
  nome: { fontSize: 15, fontWeight: '600', color: colors.text, marginTop: 8, textAlign: 'center' },
});
