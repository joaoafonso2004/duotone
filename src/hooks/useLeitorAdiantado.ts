import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useAbertura } from '../state/abertura';
import { depoisDoMovimento } from '../state/fluidez';
import type { Track } from '../types';

/**
 * O que o leitor desenha antes da primeira música: nada. Está escondido (`parado`), não é a `current` de
 * ninguém e não tem id: não pede capa, letra nem áudio, e não conta como música em lado nenhum.
 */
export const SEM_MUSICA: Track = {
  source: 'youtube', sourceId: '', title: '', artist: null, album: null, artworkUrl: null, durationSeconds: null,
};

/**
 * O leitor monta-se às escondidas depois de a app abrir (27/12, o vídeo do João na 9.6.1).
 *
 * Com a app acabada de abrir e sem fila guardada, o primeiro toque montava-o inteiro: ~0,5 s do dedo à
 * abertura, contra menos de 0,1 s no toque seguinte, também sem música a tocar mas com ele já montado.
 *
 * Espera que a abertura saia e que nada se mexa (`depoisDoMovimento`), e só com a app à frente: uma
 * tarefa de fundo não paga um leitor que ninguém vê. Quem tocar antes disso abre como sempre abriu.
 * `true` uma vez, e fica.
 */
export function useLeitorAdiantado(preciso: boolean): boolean {
  const [pronto, setPronto] = useState(false);
  const naAbertura = useAbertura((s) => s.aFrente);
  const esperar = Platform.OS === 'ios' && preciso && !pronto && !naAbertura;
  useEffect(() => {
    if (!esperar) return undefined;
    let espera: { cancel(): void } | null = null;
    const ver = (estado: string) => {
      espera?.cancel();
      espera = estado === 'active' ? depoisDoMovimento(() => setPronto(true)) : null;
    };
    ver(AppState.currentState);
    const ouvinte = AppState.addEventListener('change', ver);
    return () => { espera?.cancel(); ouvinte.remove(); };
  }, [esperar]);
  return pronto;
}
