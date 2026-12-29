import { useProcurarEmTudo } from '../hooks/useProcurarEmTudo';
import { Button } from './ui.web';

/** O botão de um filtro que não achou nada (29/12): o mesmo do iPhone, no `action` do `Empty`. */
export function ProcurarEmTudo({ texto }: { texto: string }) {
  const acao = useProcurarEmTudo()(texto)?.[0];
  return acao ? <Button secondary icon="search" onPress={acao.aoTocar}>{acao.rotulo}</Button> : null;
}
