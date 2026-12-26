import React, { useMemo } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { AberturaNativa } from '../../modules/duotone-abertura';
import { useFasesDaAbertura } from '../hooks/useFasesDaAbertura';
import { guiaoDaAbertura, type ImagemDaAbertura } from '../lib/abertura';
import { IMAGENS_DA_ABERTURA } from '../lib/imagensDaAbertura';

/**
 * A abertura: o eclipse que se abre no logo quando a app liga. O guião está em `lib/abertura.ts`; aqui
 * entrega-se ao nativo (`modules/duotone-abertura`), que o corre no servidor de desenho do iOS. É
 * assim que não encrava: a Home monta-se por baixo ao mesmo tempo, e tudo o que avança na app
 * (o `Animated`, um WebP animado) pára enquanto ela se monta.
 *
 * Não é um vídeo: pedia um segundo leitor do expo-video no arranque, que mexe na sessão de áudio e
 * reconstrói os comandos do ecrã bloqueado. O PC tem o seu par, o `Abertura.web.tsx`.
 */
export function Abertura() {
  const { saida, comecou, sair } = useFasesDaAbertura(AberturaNativa != null);
  const { width, height } = useWindowDimensions();
  // Uma vez: o nativo só o lê ao começar.
  const pedido = useMemo(() => {
    if (!AberturaNativa || saida === 'fim') return null;
    const imagens: Record<string, string> = {};
    for (const nome of Object.keys(IMAGENS_DA_ABERTURA) as ImagemDaAbertura[]) {
      imagens[nome] = Image.resolveAssetSource(IMAGENS_DA_ABERTURA[nome]).uri;
    }
    return { guiao: JSON.stringify(guiaoDaAbertura(width, height, true)), imagens };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!AberturaNativa || !pedido || saida === 'fim') return null;
  return (
    <AberturaNativa
      {...pedido}
      saida={saida}
      onComecou={(e) => comecou(e.nativeEvent.em, e.nativeEvent.reduzido)}
      onFalhou={sair}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      // Na saída já não apanha toques: a app por baixo responde logo.
      style={[StyleSheet.absoluteFill, styles.porCima, { pointerEvents: saida ? 'none' : 'auto' }]}
    >
      <Pressable onPress={sair} style={() => StyleSheet.absoluteFill} />
    </AberturaNativa>
  );
}

const styles = StyleSheet.create({ porCima: { zIndex: 1000 } });
