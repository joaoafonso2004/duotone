import React from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { useCoracaoAoCarregar } from '../hooks/useCoracaoAoCarregar';
import { hapticDoCoracao } from '../lib/haptics';
import { CoracaoAnimado } from './CoracaoAnimado';

/**
 * O coração do leitor do iPhone, o grande e o do mini (24/12, o João, com uma gravação: "o haptic
 * feedback vem atrasado, o coração fica desfocado"; `docs/coracao-do-leitor-maquete.html`). Muda,
 * anima e vibra quando o dedo toca; guardar corre ao largar, e o servidor confirma depois. Antes só
 * mudava ao largar, e a vibração esperava pela resposta do servidor.
 *
 * À parte do `PlayerRoot` de propósito: no toque só isto se redesenha. Quem o usa dá-lhe a música
 * por `key`, para um toque a meio de uma troca não passar para a seguinte.
 */
export function CoracaoDoLeitor({ guardada, aoAlternar, pulsoDeFora = 0, tamanho, cor, corCheio, estilo, hitSlop }: {
  guardada: boolean;
  /** Sem ele (a música ainda está a entrar) não responde. */
  aoAlternar?: () => unknown;
  /** Os dois toques na capa: enchem este também. */
  pulsoDeFora?: number;
  tamanho: number;
  cor: string;
  corCheio: string;
  estilo: StyleProp<ViewStyle>;
  hitSlop?: number;
}) {
  const coracao = useCoracaoAoCarregar(guardada, () => aoAlternar?.());
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={coracao.mostrada ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
      hitSlop={hitSlop}
      disabled={!aoAlternar}
      onPressIn={() => { hapticDoCoracao(!coracao.mostrada); coracao.onPressIn(); }}
      onPress={coracao.onPress}
      onPressOut={coracao.onPressOut}
      style={() => estilo}
    >
      <CoracaoAnimado guardada={coracao.mostrada} pulso={coracao.pulso + pulsoDeFora} tamanho={tamanho} cor={cor} corCheio={corCheio} />
    </Pressable>
  );
}
