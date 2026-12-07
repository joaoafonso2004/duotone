import { requireOptionalNativeModule } from 'expo';

/**
 * Ponte JS para ouvir uns segundos do microfone (7/12, ver ios/DuotoneEscutaModule.swift):
 * o reconhecimento da música que toca à volta (`state/reconhecerMusica.ts`).
 *
 * `requireOptionalNativeModule` devolve null sem o módulo no binário (build
 * antiga, PC): aí o botão nem aparece.
 */
type Nativo = {
  estadoDoMicrofone(): 'granted' | 'denied' | 'undetermined';
  pedirMicrofone(): Promise<boolean>;
  ouvir(segundos: number): Promise<string>;
  parar(): void;
};

const nativo = requireOptionalNativeModule<Nativo>('DuotoneEscuta');

/** Há microfone nesta build? */
export function haEscuta(): boolean {
  return !!nativo;
}

export function estadoDoMicrofone(): 'granted' | 'denied' | 'undetermined' {
  return nativo?.estadoDoMicrofone() ?? 'denied';
}

export async function pedirMicrofone(): Promise<boolean> {
  return nativo ? nativo.pedirMicrofone() : false;
}

/** Grava `segundos` e devolve o som em base64 (mono, 16 kHz, inteiros de 16 bits). */
export async function ouvir(segundos: number): Promise<string> {
  if (!nativo) throw new Error('No microphone in this build');
  return nativo.ouvir(segundos);
}

export function pararDeOuvir(): void {
  nativo?.parar();
}
