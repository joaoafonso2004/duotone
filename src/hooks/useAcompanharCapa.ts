import { useEffect } from 'react';
import { Platform } from 'react-native';
import { usePlayer } from '../state/player';
import { depoisDeTapar } from '../state/esperaDaOcultacao';
import { depoisDoMovimento } from '../state/fluidez';
import { useTheme, type LeitorPorCima } from '../state/theme';

/** Só no iPhone o leitor tapa a app inteira; no PC o resto continua à vista, e passa suave. */
const leitorPorCima: LeitorPorCima | undefined = Platform.OS === 'ios'
  ? { tapa: () => usePlayer.getState().expanded, depois: depoisDoMovimento } : undefined;

/**
 * Liga a capa a tocar ao acento da app.
 *
 * Fica num hook e não dentro da loja do tema para não haver uma loja a
 * observar a outra: assim a dependência é num sítio só, à vista, e o mesmo
 * código serve o telemóvel e o PC -- os dois montam isto na sua raiz.
 *
 * Reage ao ENDEREÇO da capa e não à faixa: duas músicas do mesmo álbum têm a
 * mesma capa, e relê-la a cada troca era trabalho para chegar à mesma cor. No
 * modo steel isto não faz nada -- quem decide é o `aplicarCapa`.
 */
export function useAcompanharCapa(): void {
  const capa = usePlayer((s) => s.current?.artworkUrl ?? null);
  const modo = useTheme((s) => s.mode);
  const aplicarCapa = useTheme((s) => s.aplicarCapa);

  useEffect(() => {
    // O modo entra nas dependências para a cor aparecer mal se escolha
    // "seguir a capa", sem ser preciso esperar pela música seguinte.
    // Com uma Ocultação a passar (iPhone, 25/11), o tom troca quando o disco tapa a
    // capa, junto com ela; sem nenhuma, já. No PC ninguém a conta, e é como era.
    return depoisDeTapar(() => { void aplicarCapa(capa, leitorPorCima); });
  }, [capa, modo, aplicarCapa]);
}
