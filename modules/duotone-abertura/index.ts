import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';
import { Platform, type NativeSyntheticEvent, type ViewProps } from 'react-native';

export type PropsDaAberturaNativa = ViewProps & {
  /** O `guiaoDaAbertura` (src/lib/abertura.ts), em JSON. Lê-se uma vez. */
  guiao: string;
  /** O endereço de cada imagem de `assets/abertura`. */
  imagens: Record<string, string>;
  /** Vazia enquanto fica. Só a primeira conta. */
  saida: '' | 'vazio' | 'desvanecer';
  /** A animação arrancou: a que horas (ms desde 1970), e se é a de menos movimento. */
  onComecou?: (e: NativeSyntheticEvent<{ em: number; reduzido: boolean }>) => void;
  onFalhou?: () => void;
};

/**
 * A abertura da app no Core Animation (ver ios/DuotoneAberturaModule.swift). `null` fora do iPhone e
 * num binário sem o módulo (anterior a 26/12): aí não há abertura.
 */
export const AberturaNativa: ComponentType<PropsDaAberturaNativa> | null =
  Platform.OS === 'ios' && requireOptionalNativeModule('DuotoneAbertura')
    ? requireNativeView<PropsDaAberturaNativa>('DuotoneAbertura')
    : null;
