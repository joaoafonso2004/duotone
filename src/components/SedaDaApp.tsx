import { useIsFocused } from '@react-navigation/native';
import React, { useMemo, useRef } from 'react';
import { Animated, StyleSheet, useWindowDimensions } from 'react-native';
import { SedaNativa, SeguidorDoPano } from '../../modules/duotone-pano';
import { coresDoPano } from '../lib/panoDoPerfil';
import { tecidoEmLuz } from '../lib/seda';
import { usePlayer } from '../state/player';
import { useTheme } from '../state/theme';

/**
 * A seda por trás do topo da Home e do mini leitor (23/12, o João, com `docs/seda-na-app-maquete.html`:
 * "Home só no topo (a cor depende do que o user use, se usar follow accent fica da cor da capa)",
 * "Mini só à direita"). É a mesma do perfil, desenhada em Metal (`DuotoneSedaView.swift`), e a cor é a
 * do tema: a da capa com "follow cover", cinzenta com o Steel. Parada não desenha nada. Um binário sem
 * ela fica como estava.
 */
function useCoresDaSeda(): number[] {
  const tecido = useTheme((s) => s.tecidoPorTras);
  return useMemo(() => coresDoPano(tecidoEmLuz(tecido)) ?? [], [tecido]);
}

const LARGURA = 440, ALTURA = 560;

/**
 * O topo da Home. As pregas andam com o scroll (no nativo) e o tecido sobe e apaga-se com ele. O
 * `grupo` é o da `MarcaDaSeda` no princípio do scroll. A barra de cima leva uma cópia dela
 * (`fundoDaBarra` do `Screen`), com o seu grupo: opaca, cortava-a a direito.
 *
 * A pesquisar apaga-se com a Home (`recuo`). Com o campo em vidro (26/12) fica por trás dele, mais
 * suave (`naPesquisa`), e no sítio do topo, esteja a Home onde estiver: sem nada por trás, o vidro
 * ficava preto.
 */
export const SEDA_NA_PESQUISA = 0.72;
export function SedaDaHome({ grupo, rolagem, recuo, barra, naPesquisa = 0, aPesquisar = false }: {
  barra?: boolean; grupo: string; rolagem: Animated.Value; recuo: Animated.Value;
  naPesquisa?: number; aPesquisar?: boolean;
}) {
  const { width } = useWindowDimensions();
  const emFoco = useIsFocused();
  const cores = useCoresDaSeda();
  const estilo = useMemo(() => {
    const k = width / LARGURA;
    const casa = recuo.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' });
    const opacidade = Animated.multiply(
      rolagem.interpolate({ inputRange: [0, 105 * k, 210 * k, 315 * k, 420 * k, 600 * k], outputRange: [1, 0.86, 0.55, 0.24, 0.1, 0], extrapolate: 'clamp' }),
      casa,
    );
    const sobe = rolagem.interpolate({ inputRange: [0, 1000], outputRange: [0, -350], extrapolateLeft: 'clamp' });
    return {
      height: Math.round(ALTURA * k),
      opacity: naPesquisa
        ? Animated.add(opacidade, recuo.interpolate({ inputRange: [0, 1], outputRange: [0, naPesquisa], extrapolate: 'clamp' }))
        : opacidade,
      transform: [{ translateY: naPesquisa ? Animated.multiply(sobe, casa) : sobe }],
    };
  }, [width, rolagem, recuo, naPesquisa]);
  if (!SedaNativa) return null;
  return (
    <Animated.View pointerEvents="none" style={[estilos.topo, estilo]}>
      <SedaNativa grupo={grupo} barra={barra} pesquisa={aPesquisar && naPesquisa > 0} cores={cores} ativo={emFoco} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/** No princípio do scroll da Home: é por ela que o nativo o acha. Não ocupa lugar. */
export function MarcaDaSeda({ grupo }: { grupo: string }) {
  if (!SedaNativa || !SeguidorDoPano) return null;
  return <SeguidorDoPano grupo={grupo} papel="conteudo" pointerEvents="none" style={estilos.marca} />;
}

/** O mini leitor: o tecido vem da direita, e anda um passo a cada música. */
export function SedaDoMini({ ativo }: { ativo: boolean }) {
  const cores = useCoresDaSeda();
  const chave = usePlayer((s) => (s.current ? `${s.current.source}:${s.current.sourceId}` : ''));
  const passo = useRef({ chave, n: 0 });
  if (passo.current.chave !== chave) passo.current = { chave, n: passo.current.n + 1 };
  if (!SedaNativa) return null;
  return <SedaNativa lado cores={cores} passo={passo.current.n} ativo={ativo} pointerEvents="none" style={StyleSheet.absoluteFill} />;
}

const estilos = StyleSheet.create({
  topo: { position: 'absolute', left: 0, right: 0, top: 0 },
  marca: { position: 'absolute', left: 0, top: 0, width: 1, height: 1 },
});
