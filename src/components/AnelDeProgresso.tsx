import React from 'react';
import { StyleSheet, View } from 'react-native';
import { rotacoesDoAnel } from '../lib/anelDeProgresso';

/**
 * Quanto já se ouviu, num anel à volta do play (13/12, a A de `docs/podcasts-maquete.html`).
 *
 * Feito de Views: a app não traz o react-native-svg, e trazer um módulo nativo obrigava
 * a uma build. Cada metade do anel é uma janela que corta uma circunferência com duas
 * bordas acesas (meia volta), e é a rotação dela que diz até onde se vê.
 */
export function AnelDeProgresso({ lado, grossura = 2, fracao, cor = '#fff', fundo = 'rgba(255,255,255,0.22)', children }: {
  lado: number; grossura?: number; fracao: number; cor?: string; fundo?: string; children?: React.ReactNode;
}) {
  const { direita, esquerda } = rotacoesDoAnel(fracao);
  const meia = (graus: number, aEsquerda: boolean) => (
    <View pointerEvents="none" style={[s.janela, { width: lado / 2, height: lado }, aEsquerda ? { left: 0 } : { right: 0 }]}>
      <View style={[s.volta, aEsquerda ? { left: 0 } : { right: 0 }, {
        width: lado, height: lado, borderRadius: lado / 2, borderWidth: grossura,
        borderTopColor: cor, borderRightColor: cor, transform: [{ rotate: `${graus}deg` }],
      }]} />
    </View>
  );
  return (
    <View style={{ width: lado, height: lado, alignItems: 'center', justifyContent: 'center' }}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: lado / 2, borderWidth: grossura, borderColor: fundo }]} />
      {direita !== null ? meia(direita, false) : null}
      {esquerda !== null ? meia(esquerda, true) : null}
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  janela: { position: 'absolute', top: 0, overflow: 'hidden' },
  volta: { position: 'absolute', top: 0, borderColor: 'transparent' },
});
