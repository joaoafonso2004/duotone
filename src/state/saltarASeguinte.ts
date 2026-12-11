import { usePlayer } from './player';
import { useOuvirJuntos } from './ouvirJuntos';
import { trackKey } from '../lib/shuffle';
import { passagemAtual } from './passagemAVista';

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
  const fila = p.upcomingQueue();
  const i = fila.findIndex((e) => trackKey(e.track) === chave);
  if (i < 0) return false;
  // A meio de uma passagem a seguinte já soa, e o cartão mostra a de depois (11/12): sai essa.
  const aPassar = passagemAtual();
  const alvo = aPassar && Date.now() >= aPassar.comecaEm && aPassar.para.sourceId === seguinte.sourceId ? fila[i + 1] : fila[i];
  if (!alvo) return false;
  p.removeFromQueue(alvo.index);
  return true;
}
