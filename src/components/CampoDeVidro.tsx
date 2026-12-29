import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useFormarVidro } from './BotoesDeVidro';
import { useVidro, Vidro } from './Vidro';
import { VidroAVista } from './vidroAVista';

/** O tempo da mola que traz o campo (`ENTRADA`): antes disso está transparente, e o vidro do iOS não o aguenta. */
const CAMPO_JA_ENTROU_MS = 320;
const ALTO = 44;

/**
 * O campo da pesquisa em Liquid Glass (26/12, `docs/pesquisa-campo-em-vidro-maquete.html`, o João
 * escolheu a "Vidro e seda"; um utilizador: "the search button is liquid but when we click on it he
 * came back black"). Entra com o translúcido de sempre e passa a vidro quando acaba de entrar. Sem o
 * Liquid Glass, os filhos ficam como estavam.
 */
export function CampoDeVidro({ aVista, children }: { aVista: boolean; children: React.ReactNode }) {
  const deVidro = useVidro();
  const [entrou, setEntrou] = useState(false);
  useEffect(() => {
    if (!aVista || !deVidro) { setEntrou(false); return undefined; }
    const t = setTimeout(() => setEntrou(true), CAMPO_JA_ENTROU_MS);
    return () => clearTimeout(t);
  }, [aVista, deVidro]);
  const { montado, formado, desenho } = useFormarVidro(entrou);
  if (!deVidro) return <>{children}</>;
  return (
    <View style={styles.campo}>
      {montado ? (
        <VidroAVista.Provider value={formado}>
          <Vidro style={[StyleSheet.absoluteFill, styles.raio]} />
        </VidroAVista.Provider>
      ) : null}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.raio, styles.translucido, { opacity: desenho }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  campo: { minHeight: ALTO },
  raio: { borderRadius: ALTO / 2 },
  translucido: { backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.1)' },
});
