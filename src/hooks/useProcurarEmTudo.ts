import { useCallback } from 'react';
import { Keyboard } from 'react-native';
import { useDestinos } from '../navigation/destinos';
import { useOfflineMode } from './useOfflineMode';

/**
 * O "Search everywhere" de uma lupa que não achou nada numa lista (29/12, o João: "não achas
 * que devia ter no resto da app?"; até aí só nas Liked Songs): leva o que se escreveu para a
 * pesquisa da app. Dá as `acoes` do `EmptyState`; `undefined` sem rede, que aí não procura nada.
 * `antes`: o que fechar primeiro (uma folha).
 */
export function useProcurarEmTudo() {
  const { irPara } = useDestinos();
  const offline = useOfflineMode();
  return useCallback((texto: string, antes?: () => void) => {
    const pesquisa = texto.trim();
    if (offline || !pesquisa) return undefined;
    return [{ rotulo: 'Search everywhere', aoTocar: () => { Keyboard.dismiss(); antes?.(); irPara({ tipo: 'inicio', pesquisa }); } }];
  }, [irPara, offline]);
}
