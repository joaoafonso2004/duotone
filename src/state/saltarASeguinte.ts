import { usePlayer } from './player';
import { useOuvirJuntos } from './ouvirJuntos';
import { trackKey } from '../lib/shuffle';

/**
 * O botão do cartão "Up next" da Live Activity (7/12): tira a seguinte da fila, e a de
 * depois passa a ser a seguinte (o cartão muda sozinho, e o Smart Cache larga a que
 * saiu). Numa Jam a fila é de todos: nada (o botão nem aparece lá).
 *
 * A seguinte é a `proximaFaixa` (a do shuffle, se o há), e sai pela posição dela no
 * `upcomingQueue`, como no "Not interested". `false` quando não havia o que tirar.
 */
export function saltarASeguinte(): boolean {
  if (useOuvirJuntos.getState().sessao) return false;
  const p = usePlayer.getState();
  const seguinte = p.proximaFaixa();
  if (!seguinte) return false;
  const chave = trackKey(seguinte);
  const naFila = p.upcomingQueue().find((e) => trackKey(e.track) === chave);
  if (!naFila) return false;
  p.removeFromQueue(naFila.index);
  return true;
}
