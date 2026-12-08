import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { criarVoltaDoSegundoPlano } from '../lib/leitorAoVoltar';
import { usePlayer } from '../state/player';

/**
 * Voltar à app com uma música a tocar abre o leitor: é o que acontece ao tocar na
 * ilha do iPhone, que não avisa a app de que foi ela (8/12, `lib/leitorAoVoltar.ts`).
 * Só no iPhone; no PC o AppState fica sempre ativo.
 */
export function useLeitorAoVoltar(): void {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const voltou = criarVoltaDoSegundoPlano();
    const sub = AppState.addEventListener('change', (estado) => {
      const p = usePlayer.getState();
      if (voltou(estado, { temMusica: !!p.current, aTocar: p.isPlaying, aberto: p.expanded })) p.setExpanded(true);
    });
    return () => sub.remove();
  }, []);
}
