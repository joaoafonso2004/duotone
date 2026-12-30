import { usePlayer } from './player';
import { useOuvirJuntos } from './ouvirJuntos';
import { ritmoDeQuemSigo, useSeguirAmigo } from './seguirAmigo';
import { useTomDaVelocidade } from './tomDaVelocidade';
import { velocidadeNaSessao } from '../lib/jam';

/**
 * A velocidade a que se OUVE, para quem desenha ou conta pela música (30/12): a do amigo
 * que se segue, a da Jam, ou a escolhida. O `playbackRate` da loja é sempre a escolha de
 * cada um para a música, e numa Jam não é essa que toca.
 */
export function velocidadeEmVigor(): number {
  return ritmoDeQuemSigo() ?? velocidadeNaSessao(usePlayer.getState().playbackRate || 1, useOuvirJuntos.getState().sessao);
}

export function useVelocidadeEmVigor(): number {
  const escolhida = usePlayer((s) => s.playbackRate) || 1;
  const daSala = useOuvirJuntos((s) => (s.sessao ? velocidadeNaSessao(1, s.sessao) : null));
  const ritmo = useSeguirAmigo((s) => s.ritmo);
  return ritmo ?? daSala ?? escolhida;
}

type Sala = { velocidade?: number | null; manterTom?: boolean | null } | null;
/** O tom da sala só conta com ela fora de 1x; a 1x ouve-se igual, e o motor não se mexe. */
const tomDaSala = (s: Sala): boolean | null => (s && velocidadeNaSessao(1, s) !== 1 ? s.manterTom ?? null : null);

/** "Keep original pitch" nas músicas: o da Jam, ou o de cada um. */
export function manterOTom(): boolean {
  return tomDaSala(useOuvirJuntos.getState().sessao) ?? useTomDaVelocidade.getState().manter;
}

export function useManterOTom(): boolean {
  const meu = useTomDaVelocidade((s) => s.manter);
  return useOuvirJuntos((s) => tomDaSala(s.sessao)) ?? meu;
}

/** O gesto de uma barra ou de um botão de velocidade: numa Jam muda a de todos, senão a desta música. */
export function escolherVelocidade(v: number): void {
  const jam = useOuvirJuntos.getState();
  if (jam.sessao) void jam.mudarVelocidade(v);
  else usePlayer.getState().setPlaybackRate(v);
}
