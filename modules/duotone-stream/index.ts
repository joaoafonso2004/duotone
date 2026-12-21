import { requireOptionalNativeModule } from 'expo';
import type { LigacaoAoMotor } from '../../src/lib/youtubeCache';
import { criarAcordadaNoArranque } from '../../src/lib/acordadaNoArranque';

/**
 * Ponte JS para o módulo que serve ao AVPlayer um ficheiro ainda a ser escrito
 * (ver ios/DuotoneStreamModule.swift e `transmitirAudio` no youtubeCache).
 *
 * `null` quando o binário não o traz -- Expo Go, uma build anterior, o PC --, e
 * aí a reprodução descarrega primeiro, como sempre fez. Mesma decisão do
 * `duotone-audio` e do `duotone-remote-commands`.
 */
const nativo = requireOptionalNativeModule<{
  abrir(sessao: string, caminho: string, total: number): string;
  cresceu(sessao: string, disponiveis: number): void;
  /** Só a partir da 9.0.1: um binário anterior não o tem (`chegou` fica de fora). */
  chegou?(sessao: string, inicio: number, fim: number): void;
  concluir(sessao: string): void;
  fechar(sessao: string): void;
  diagnostico(sessao: string): string;
  /** Só a partir da 9.0.2: a app acordada enquanto uma música arranca. */
  segurarArranque?(): Promise<boolean>;
  largarArranque?(): Promise<void>;
}>('DuotoneStream');

const acordada = criarAcordadaNoArranque(
  typeof nativo?.segurarArranque === 'function' && typeof nativo?.largarArranque === 'function'
    ? {
        segurar: () => { nativo.segurarArranque!().catch(() => {}); },
        largar: () => { nativo.largarArranque!().catch(() => {}); },
      }
    : null,
);

/**
 * A app fica acordada até a música soar, mesmo com o ecrã bloqueado logo a
 * seguir ao toque (lib/acordadaNoArranque.ts). Sem a função no binário, nada.
 */
export function segurarNoArranque(): void {
  acordada.segurar();
}

/** O som saiu (ou já não se quer): o iOS pode voltar a decidir sozinho. */
export function largarNoArranque(): void {
  acordada.largar();
}

export const ligacaoAoMotor: LigacaoAoMotor | null = nativo
  ? {
      abrir: (sessao, caminho, total) => nativo.abrir(sessao, caminho, total),
      cresceu: (sessao, disponiveis) => nativo.cresceu(sessao, disponiveis),
      // Sem a função no binário, o fim chega pela ordem, como antes.
      chegou: typeof nativo.chegou === 'function'
        ? (sessao, inicio, fim) => nativo.chegou!(sessao, inicio, fim)
        : undefined,
      concluir: (sessao) => nativo.concluir(sessao),
      fechar: (sessao) => nativo.fechar(sessao),
    }
  : null;

/**
 * O que o AVPlayer pediu a uma sessão e o que se lhe deu, em JSON. Vazio sem
 * módulo ou depois de a sessão fechar. Vai para o relatório de reprodução: é
 * por aqui que se vê, no aparelho, se o motor esperou pelo fim do ficheiro.
 */
export function diagnosticoDoStream(sessao: string): string {
  try {
    return nativo?.diagnostico(sessao) ?? '';
  } catch {
    return '';
  }
}
