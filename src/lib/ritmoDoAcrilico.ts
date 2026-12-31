/**
 * A que ritmo o PC desenha a capa em acrílico (31/12, o João: "sempre que uso fica lagado").
 *
 * Tinha um teto de 60 imagens por segundo, e num ecrã de 165 Hz ele dava ~55: tudo à volta deslizava
 * e a capa ia aos solavancos. Agora segue o ecrã enquanto alguém lhe mexe, e abranda sozinha:
 *  - na cauda de um gesto (o pano ainda a balançar, quase sem se ver), para não gastar por nada;
 *  - num computador que não dá conta: falha imagens, e passa a um ritmo certo que ele aguente.
 *
 * Sem imports. `scripts/test-acrilico.ts`. No iPhone é o `DuotoneAcrilicoView.swift` que decide.
 */

/** Depois do último gesto, quanto tempo ainda vai ao ritmo do ecrã. */
export const CAUDA_MS = 1200;
/** O intervalo mínimo em cada degrau: o do ecrã, ~80 e ~60 por segundo. */
export const DEGRAUS_MS = [0, 11.5, 15.2] as const;
/** Falhas (descontadas as imagens boas) até descer um degrau. */
export const FALHAS_QUE_ABRANDAM = 12;
const AMOSTRAS = 15;

export class RitmoDoAcrilico {
  /** O degrau a que este computador ficou: só desce, e vale até a app fechar. */
  degrau = 0;
  private gesto = -Infinity;
  private volta = 0;
  private desenhou = 0;
  private falhas = 0;
  private readonly intervalos: number[] = [];

  /** Alguém lhe mexeu: o rato, um gesto, outra música. */
  mexeu(t: number): void { this.gesto = t; }
  /** O ciclo voltou a andar depois de parado: o tempo parado não é uma falha. */
  acordou(): void { this.volta = 0; }

  /** Uma volta do relógio do ecrã, aos `t` ms: diz se esta se desenha. */
  desenhar(t: number): boolean {
    const passou = this.volta ? t - this.volta : 0;
    this.volta = t;
    this.vigiar(passou);
    const minimo = Math.max(DEGRAUS_MS[this.degrau]!, t - this.gesto > CAUDA_MS ? DEGRAUS_MS[1] : 0);
    if (t - this.desenhou < minimo) return false;
    this.desenhou = t;
    return true;
  }

  private vigiar(passou: number): void {
    // Dois avisos do mesmo instante, ou uma pausa da página, não dizem nada do ecrã.
    if (passou < 3 || passou > 200) return;
    this.intervalos.push(passou);
    if (this.intervalos.length > AMOSTRAS) this.intervalos.shift();
    if (this.intervalos.length < AMOSTRAS || this.degrau === DEGRAUS_MS.length - 1) return;
    const doEcra = [...this.intervalos].sort((a, b) => a - b)[3]!;
    this.falhas = passou > doEcra * 1.6 ? this.falhas + 1 : Math.max(0, this.falhas - 0.25);
    if (this.falhas < FALHAS_QUE_ABRANDAM) return;
    this.falhas = 0;
    this.degrau++;
  }
}
