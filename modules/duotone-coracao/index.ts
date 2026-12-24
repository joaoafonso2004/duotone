import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';
import { Platform, type ProcessedColorValue, type ViewProps } from 'react-native';

export type PropsDoCoracaoNativo = ViewProps & {
  guardada: boolean;
  /** Muda a cada toque: só com ele a mudança se anima. */
  pulso: number;
  /** Já passadas pelo `processColor`: o Expo não lê um `rgba(...)` em texto. */
  cor?: ProcessedColorValue | null;
  corCheio?: ProcessedColorValue | null;
  /** "Reduzir movimento": só muda o estado. */
  parado: boolean;
};

/**
 * O coração desenhado como forma (ver ios/DuotoneCoracaoModule.swift). `null` fora do
 * iPhone e num binário sem o módulo (anterior a 24/12): aí fica o do `CoracaoAnimado`.
 */
export const CoracaoNativo: ComponentType<PropsDoCoracaoNativo> | null =
  Platform.OS === 'ios' && requireOptionalNativeModule('DuotoneCoracao')
    ? requireNativeView<PropsDoCoracaoNativo>('DuotoneCoracao')
    : null;
