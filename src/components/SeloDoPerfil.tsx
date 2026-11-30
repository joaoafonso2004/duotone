import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

/**
 * A etiqueta ao lado do nome no perfil (30/11): "OG" para os amigos que o João
 * escolheu (`lib/seloDoPerfil.ts`). Uma pílula de vidro claro com o texto em
 * maiúsculas espaçadas, do tamanho de uma linha de texto: acompanha o nome sem
 * competir com ele. A mesma no iPhone e no PC (o cabeçalho de cada um põe-na).
 */
export function SeloDoPerfil({ selo, tamanho = 13 }: { selo: string; tamanho?: number }) {
  return (
    <View accessibilityRole="text" accessibilityLabel={selo} style={[estilos.pilula, { paddingHorizontal: Math.round(tamanho * 0.7), height: Math.round(tamanho * 1.9), borderRadius: tamanho }]}>
      <Text style={[estilos.texto, { fontSize: tamanho, letterSpacing: tamanho * 0.12 }]}>{selo}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  pilula: {
    flexShrink: 0,
    alignSelf: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  texto: { color: '#fff', fontWeight: '800', includeFontPadding: false } as any,
});
