import type { ComandoDeIntent } from '../../modules/duotone-intents';

/**
 * O que cada comando da Siri faz ao leitor.
 *
 * Vive à parte porque a regra que interessa não é óbvia: os comandos da Siri
 * têm de ser IDEMPOTENTES. Dizer "tocar" com a música já a tocar não pode
 * pausá-la -- e é exactamente isso que aconteceria se isto fosse ligado ao
 * `togglePlay`, que é o que os botões da app usam. Quem carrega num botão vê o
 * estado antes de carregar; quem fala com a Siri não vê nada.
 */
export type AccaoDoLeitor =
  | 'tocar' | 'pausar' | 'seguinte' | 'anterior' | 'nada'
  /** As ações rápidas do ícone (`state/atalhosDoIcone.ts`), pela Siri (7/12). */
  | 'continuar' | 'mistura-do-dia' | 'baralhar-gostadas'
  /** O botão do cartão "Up next" (7/12): tira a seguinte da fila. */
  | 'saltar-seguinte';

export interface EstadoDoLeitor {
  aTocar: boolean;
  temFaixa: boolean;
}

export function accaoParaComando(
  comando: ComandoDeIntent,
  estado: EstadoDoLeitor
): AccaoDoLeitor {
  // Pedir uma lista toca-a, haja o que houver (é o que se pediu).
  if (comando === 'misturaDoDia') return 'mistura-do-dia';
  if (comando === 'baralharGostadas') return 'baralhar-gostadas';
  // Sem faixa aberta não há nada para pausar ou saltar. "Tocar" retoma a sessão
  // guardada (7/12): com a app arrancada escondida pela Siri, a faixa ainda não foi
  // lida do disco, e o "continuar" espera por ela (ou avisa que não há nada).
  if (!estado.temFaixa) return comando === 'tocar' ? 'continuar' : 'nada';

  switch (comando) {
    case 'tocar':
      return estado.aTocar ? 'nada' : 'tocar';
    case 'pausar':
      return estado.aTocar ? 'pausar' : 'nada';
    case 'seguinte':
      return 'seguinte';
    case 'anterior':
      return 'anterior';
    case 'saltarSeguinte':
      return 'saltar-seguinte';
    default:
      return 'nada';
  }
}
