import React from 'react';
import { StyleSheet, View } from 'react-native';

/** A reprodução e as ferramentas partilham os mesmos cinco eixos. */
/**
 * `iguais`: todas as colunas com a mesma largura (11/12, a fila de baixo do leitor
 * com o botão "N with you" a mais, que na coluna do canto, de 48 pt, ficava cortado).
 */
export function PlayerControlRow({ children, iguais = false }: { children: React.ReactNode; iguais?: boolean }) {
  return (
    <View style={styles.row}>
      {React.Children.map(children, (child, index) => (
        <View style={[
          styles.slot,
          iguais ? styles.inner : index === 0 || index === 4 ? styles.edge : index === 2 ? styles.center : styles.inner,
        ]}>
          {child}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { width: '100%', flexDirection: 'row', alignItems: 'center' },
  slot: { alignItems: 'center', justifyContent: 'center' },
  edge: { width: 48 },
  center: { width: 64 },
  inner: { flex: 1, minWidth: 48 },
});
