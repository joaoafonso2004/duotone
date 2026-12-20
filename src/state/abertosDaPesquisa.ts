import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { juntarAberto, lerAbertos, type AbertoDaPesquisa } from '../lib/abertosDaPesquisa';
import { idDaConta } from '../lib/idDaConta';

/**
 * O "You opened" da pesquisa (20/12, `lib/abertosDaPesquisa.ts`): só do
 * aparelho, no AsyncStorage, e por conta (quem entra a seguir não vê o que o
 * outro abriu). Nenhum pedido: o `idDaConta` não vai ao Auth.
 */
export const useAbertosDaPesquisa = create<{ lista: AbertoDaPesquisa[]; conta: string | null }>(() => ({ lista: [], conta: null }));

const chave = (conta: string) => `abertos-da-pesquisa:v1:${conta}`;

/** Lê do disco a lista da conta que está dentro (a Home chama-o ao montar). */
export async function carregarAbertosDaPesquisa(): Promise<void> {
  const conta = await idDaConta().catch(() => null);
  if (!conta) { useAbertosDaPesquisa.setState({ conta: null, lista: [] }); return; }
  if (useAbertosDaPesquisa.getState().conta === conta) return;
  useAbertosDaPesquisa.setState({ conta, lista: [] });
  try {
    const lista = lerAbertos(await AsyncStorage.getItem(chave(conta)));
    if (useAbertosDaPesquisa.getState().conta !== conta) return;
    // O que se abriu entretanto fica à frente.
    let juntos = lista;
    for (const a of [...useAbertosDaPesquisa.getState().lista].reverse()) juntos = juntarAberto(juntos, a);
    useAbertosDaPesquisa.setState({ lista: juntos });
  } catch { /* sem disco, começa vazio */ }
}

/** Abriu-se uma coisa a partir da pesquisa. */
export function lembrarAberto(a: AbertoDaPesquisa): void {
  const { conta, lista } = useAbertosDaPesquisa.getState();
  const nova = juntarAberto(lista, a);
  useAbertosDaPesquisa.setState({ lista: nova });
  if (conta) void AsyncStorage.setItem(chave(conta), JSON.stringify(nova)).catch(() => {});
}
