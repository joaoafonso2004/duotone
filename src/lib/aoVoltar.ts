import { Platform } from 'react-native';
import { useConnectivity } from '../state/connectivity';
import { ouvirVisibilidade } from './appVisibility';

/**
 * Corre quando a rede volta ou quando se volta à app (24/12): o sítio único de voltar a
 * tentar uma leitura que falhou calada ao abrir. Sem isto, o que falhava nesse instante
 * (um túnel, o Wi-Fi a ligar) ficava vazio até se reiniciar a app.
 *
 * Quem chama decide se há alguma coisa por fazer: isto não faz pedidos. O `minimoMs`
 * é o espaço entre duas voltas, para um alt-tab atrás do outro não repetir nada.
 */
export function aoVoltar(correr: () => void, minimoMs = 0): () => void {
  let ultima = 0;
  const tentar = () => {
    if (useConnectivity.getState().offline) return;
    const agora = Date.now();
    if (ultima && agora - ultima < minimoMs) return;
    ultima = agora;
    correr();
  };
  const largarRede = useConnectivity.subscribe((s, p) => { if (p.offline && !s.offline) tentar(); });
  const largarApp = ouvirVisibilidade((visivel) => { if (visivel) tentar(); });
  // No PC o `useConnectivity` não mede a rede: quem avisa é a janela.
  const web = Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  if (web) window.addEventListener('online', tentar);
  return () => {
    largarRede();
    largarApp();
    if (web) window.removeEventListener('online', tentar);
  };
}
