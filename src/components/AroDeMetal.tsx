import React from 'react';
import { Image } from 'react-native';
import { useAparencia } from '../state/aparencia';
import { AROS } from './imagensDoMetal';

/**
 * O aro da fotografia de um perfil, do metal dos plays (24/12, o João: "metálico de
 * qualidade, do mm género do botão"). A mesma conta de luz (`lib/metal.ts`), num anel
 * torneado: os riscos à volta, um chanfro polido por fora e outro por dentro, e a sombra
 * dele na fotografia. É do metal escolhido no Customise. A luz está parada: o aro não toca nada.
 *
 * Põe-se por cima da fotografia, que entra um pouco por baixo dele.
 */
export function AroDeMetal({ lado }: { lado: number }) {
  return <Image source={AROS[useAparencia((s) => s.metal)]} resizeMode="stretch" fadeDuration={0} accessible={false}
    style={{ position: 'absolute', left: 0, top: 0, width: lado, height: lado }} />;
}
