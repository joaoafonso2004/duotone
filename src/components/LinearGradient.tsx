import { LinearGradient as DoExpo, type LinearGradientProps } from 'expo-linear-gradient';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { degradeEmCss, type Ponto } from '../lib/degrade';

/**
 * O degradê da app no iPhone (24/12, o encravar da abertura do leitor). Usa-se este, e nunca o do
 * `expo-linear-gradient`.
 *
 * O do Expo pinta uma imagem do tamanho da caixa, no processador e na thread que mexe as animações,
 * e pinta-a DUAS vezes (o `super.display()` chama o mesmo `draw`) sempre que a cor ou o tamanho
 * mudam. Do tamanho do ecrã são 12 MB de cada vez, e o fundo com a cor da música tem dois por
 * página montada: a capa nova dava a cor a meio da subida do leitor e o ecrã parava 80 a 170 ms
 * (o `stuck in … CGContextDrawLinearGradient` do relatório da build 940b3b45).
 *
 * O `experimental_backgroundImage` do React Native é um `CAGradientLayer`: quem o desenha é a placa
 * gráfica, e mudar a cor não custa nada à app. Na diagonal o ângulo depende da caixa: com `tamanho`
 * faz-se aqui; sem ele fica o do Expo (peças pequenas).
 */
type Props = LinearGradientProps & { tamanho?: { largura: number; altura: number } };

export function LinearGradient({ colors, locations, start, end, tamanho, style, children, dither: _dither, ...resto }: Props) {
  const largura = tamanho?.largura, altura = tamanho?.altura;
  const css = degradeEmCss(colors as readonly string[], locations as readonly number[] | null | undefined, start as Ponto, end as Ponto,
    largura && altura ? { largura, altura } : undefined);
  const estilo = useMemo(() => [style, { experimental_backgroundImage: css ?? undefined }], [style, css]);
  if (!css) return <DoExpo {...resto} colors={colors} locations={locations} start={start} end={end} style={style}>{children}</DoExpo>;
  return <View {...resto} collapsable={false} style={estilo}>{children}</View>;
}
