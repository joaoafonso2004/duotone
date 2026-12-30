/**
 * A capa em acrílico com a seda no verso (30/12, o João, com `docs/capa-3d-nova-maquete.html`: "Avança
 * com o acrílico e a seda como opção"; desligada de origem nas duas plataformas).
 *
 * Aqui está o que não é desenho: a pose, a física e os valores que o shader (`lib/shaderDoAcrilico.ts`)
 * lê. No iPhone a mesma física corre em Swift (`ios/Puro/FisicaDoAcrilico.swift`), comparada com esta
 * no CI (`scripts/swift/gerar-casos-acrilico.ts`): mexer numa é mexer na outra.
 *
 * A regra é a dele: "não quero que nada disto aumente muito os consumos". Parada não desenha nada: o
 * `avancar` diz quando assentou, e quem desenha só volta a acordar com um toque, uma troca ou o aviso.
 *
 * Medidas em lados da capa, ângulos em radianos, tempos em segundos.
 */
import type { PaletaDaSala } from './salaDoPalco';

export const ACRILICO = {
  /** A pose: menos inclinada do que a da "Floating 3D", para a capa dominar. */
  rotX: 0.43, rotY: 0.45, rotZ: -0.078,
  /** Meia espessura do bloco, e quanto ele ocupa do lado da capa. */
  meiaEspessura: 0.056,
  escala: 0.972,
  perspectiva: 4.28,
  desvioX: 0.0137, desvioY: -0.0448,
  /** Os cantos do bloco e o bisel polido. */
  canto: 0.034, bisel: 0.013,
  /** Quanto o lado do dedo (ou do rato) afunda: 6 graus. */
  inclinacao: 0.105,
  /** O que se desenha à volta do centro da capa: o bloco cabe cá em todas as voltas (`test-acrilico.ts`). */
  meiaLargura: 0.6, meiaAltura: 0.75,
} as const;

/** Nunca mais do que isto por segundo, mesmo num ecrã de 120 ou de 240. */
export const MS_POR_IMAGEM = 15.2;
const NASCER_S = 0.45, TROCAR_S = 0.72;
/** O aviso ("No lyrics for this song"): espera pela volta, mostra-se uma vez e apaga-se. */
export const AVISO = { espera: 0.6, dura: 4.2 } as const;

type Par = [number, number];
export type Matriz = number[];
const mul = (a: Matriz, b: Matriz): Matriz => {
  const r: number[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(a[i * 3]! * b[j]! + a[i * 3 + 1]! * b[3 + j]! + a[i * 3 + 2]! * b[6 + j]!);
  return r;
};
const eixoX = (a: number): Matriz => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
const eixoY = (a: number): Matriz => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
const eixoZ = (a: number): Matriz => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
const suave = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class FisicaDoAcrilico {
  /** O lado de repouso: 0 a capa, 1 o verso. */
  lado = 0;
  vira = 0; viraV = 0;
  balanco = 0; balancoV = 0;
  dedo: Par = [0.5, 0.5];
  forca = 0; forcaV = 0; preme = 0;
  puxa: Par = [0, 0]; puxaV: Par = [0, 0]; puxaAlvo: Par = [0, 0];
  inclina: Par = [0, 0]; inclinaV: Par = [0, 0]; inclinaAlvo: Par = [0, 0];
  onda: [number, number, number, number] = [0.5, 0.5, 0, 0];
  aviso = 0;
  /** Quando o aviso começa (no relógio de quem chama), ou -1. */
  avisoEm = -1;
  veu = 0;
  /** Quanto o bloco já nasceu à volta da capa, e para onde vai. */
  nasce = 0; nasceAlvo = 1;
  /** A capa nova a tapar a de antes: 0 quando não há troca. */
  troca = 0; sentido = 1;
  /** Não há letra: o verso é só a seda, que se pode puxar. */
  semLetra = false;
  /** O aviso já se leu nesta música. */
  avisado = false;
  reduzido = false;
  /** O dedo a virar: o ângulo que ele pede. `null` sem isso. */
  aVirarPara: number | null = null;
  private deOnde = 0;

  /** O que se vê da troca e do nascer, com as pontas suaves. */
  get trocaVista(): number { return suave(this.troca); }
  get nasceVisto(): number { return suave(this.nasce); }
  /** O pano está à frente e pode ser puxado. */
  get noPano(): boolean { return this.lado === 1 && this.semLetra; }
  /** A meio de uma volta (a letra ainda não aceita toques). */
  get aVirar(): boolean { return this.aVirarPara !== null || Math.abs(this.vira - this.lado * Math.PI) > 0.03 || Math.abs(this.viraV) > 0.15; }

  virarPara(lado: number, agora: number): void {
    if (lado === this.lado) return;
    this.lado = lado;
    if (this.reduzido) { this.vira = lado * Math.PI; this.viraV = 0; }
    this.anunciar(agora);
  }
  private anunciar(agora: number): void {
    if (this.lado === 1 && this.semLetra && !this.avisado) this.avisoEm = agora + AVISO.espera;
    if (this.lado === 0) this.avisoEm = -1;
  }
  /** Soube-se se há letra (ou mudou a música, com `nova`). */
  mudarLetra(semLetra: boolean, nova: boolean, agora: number): void {
    if (nova) { this.avisado = false; this.avisoEm = -1; }
    if (semLetra === this.semLetra && !nova) return;
    this.semLetra = semLetra;
    if (!semLetra) this.avisoEm = -1;
    this.anunciar(agora);
  }
  /** `p` é onde se carregou, de 0 a 1 na face que está à frente. */
  agarrar(p: Par): void {
    this.deOnde = this.vira;
    if (this.noPano) { this.dedo = p; this.preme = 1; this.puxaAlvo = [0, 0]; } else this.afundar(p, 1);
  }
  afundar(p: Par, forca: number): void {
    if (this.reduzido) return;
    this.inclinaAlvo = [-(limitar(p[1], -0.15, 1.15) - 0.5) * 2 * ACRILICO.inclinacao * forca, (limitar(p[0], -0.15, 1.15) - 0.5) * 2 * ACRILICO.inclinacao * forca];
  }
  endireitar(): void { this.inclinaAlvo = [0, 0]; }
  /** `voltas` é quanto o dedo andou para o lado, em lados da capa: um lado é meia volta. */
  arrastarParaOLado(voltas: number): void {
    this.preme = 0; this.puxaAlvo = [0, 0];
    if (!this.reduzido) this.aVirarPara = this.deOnde + voltas * Math.PI;
  }
  /** Puxa o pano desde `de` (onde se carregou) até `p`. */
  puxar(de: Par, p: Par): void {
    if (!this.noPano) { this.afundar(p, 1.3); return; }
    const a = p[0] - de[0], b = p[1] - de[1], l = Math.hypot(a, b) || 1, k = (0.18 * Math.tanh(l * 2.6)) / l;
    this.puxaAlvo = [a * k, b * k];
    this.dedo = [de[0] + a * 0.75, de[1] + b * 0.75];
  }
  /** Larga a volta com `velocidade` (lados por segundo, já a zero se o dedo parou). Devolve o lado onde pousa. */
  largarAVolta(voltas: number, velocidade: number, agora: number): number {
    this.aVirarPara = null;
    const de = Math.round(this.deOnde / Math.PI);
    const onde = this.reduzido ? this.deOnde + voltas * Math.PI : this.vira;
    const fim = onde + velocidade * Math.PI * 0.16;
    let n = Math.round(fim / Math.PI);
    if (n === de && Math.abs(fim - this.deOnde) > 0.63) n = de + (voltas < 0 ? -1 : 1);
    const lado = ((n % 2) + 2) % 2;
    if (this.reduzido) this.vira = lado * Math.PI; else this.vira -= (n - lado) * Math.PI;
    if (lado !== this.lado) { this.lado = lado; this.anunciar(agora); }
    return lado;
  }
  /** Larga o que não foi uma volta: o pano volta ao sítio, com uma onda onde estava o dedo. */
  largar(puxou: boolean): void {
    if (this.preme) this.onda = [this.dedo[0], this.dedo[1], puxou ? 0.9 : 1.1, 0];
    this.preme = 0; this.puxaAlvo = [0, 0];
  }
  /** Outra música: a capa nova entra pelo lado do skip. */
  trocar(sentido: number): void { this.sentido = sentido < 0 ? -1 : 1; this.troca = this.reduzido ? 1 : 0.0001; }

  private passo(dt: number): void {
    const mola = (x: number, v: number, a: number, k: number, c: number): Par => { const n = v + (-k * (x - a) - c * v) * dt; return [x + n * dt, n]; };
    const v0 = this.viraV;
    [this.vira, this.viraV] = this.aVirarPara !== null
      ? mola(this.vira, this.viraV, this.aVirarPara, 620, 46)
      : mola(this.vira, this.viraV, this.lado * Math.PI, 58, 12.6);
    // O pano atrasa-se em relação ao bloco, e balança quando ele trava.
    this.balancoV += (-32 * this.balanco - 3.3 * this.balancoV - ((this.viraV - v0) / dt) * 0.17) * dt;
    this.balanco = limitar(this.balanco + this.balancoV * dt, -1.7, 1.7);
    const p = this.preme;
    [this.forca, this.forcaV] = mola(this.forca, this.forcaV, p, p ? 260 : 120, p ? 26 : 12);
    const k = p ? 300 : 95, c = p ? 30 : 7.2;
    for (let i = 0; i < 2; i++) {
      [this.puxa[i], this.puxaV[i]] = mola(this.puxa[i]!, this.puxaV[i]!, this.puxaAlvo[i]!, k, c);
      [this.inclina[i], this.inclinaV[i]] = mola(this.inclina[i]!, this.inclinaV[i]!, this.inclinaAlvo[i]!, 120, 17);
    }
    this.onda[3] += dt;
    this.onda[2] *= Math.exp(-dt * 2.1);
  }

  /** Anda `dt` e diz se assentou. Assente, fica nos valores certos: desenha-se uma última vez e para-se. */
  avancar(dt: number, agora: number, comLetraPorCima: boolean): boolean {
    for (let i = 0; i < 5; i++) this.passo(dt / 5);
    const q = agora - this.avisoEm;
    const mostra = this.avisoEm >= 0 && q >= 0 && (q < AVISO.dura || this.reduzido);
    if (this.avisoEm >= 0 && q >= AVISO.dura) this.avisado = true;
    const alvoDoAviso = mostra ? 1 : 0, alvoDoVeu = comLetraPorCima ? 1 : 0;
    this.aviso += (alvoDoAviso - this.aviso) * (1 - Math.exp(-dt * 3.2));
    if (Math.abs(alvoDoAviso - this.aviso) < 0.004) this.aviso = alvoDoAviso;
    this.veu += (alvoDoVeu - this.veu) * (1 - Math.exp(-dt * 7));
    if (Math.abs(alvoDoVeu - this.veu) < 0.004) this.veu = alvoDoVeu;
    this.nasce = limitar(this.nasce + (this.nasceAlvo > this.nasce ? dt : -dt) / NASCER_S, 0, 1);
    if (this.nasceAlvo === 0 && this.nasce < 0.001) this.nasce = 0;
    if (this.troca > 0) this.troca = Math.min(1, this.troca + dt / TROCAR_S);
    const z = (v: number) => Math.abs(v) < 0.0015;
    const parado = this.aVirarPara === null && !this.preme && this.aviso === alvoDoAviso && this.veu === alvoDoVeu
      && this.nasce === this.nasceAlvo && this.troca === 0
      && z(this.viraV * 0.2) && z(this.vira - this.lado * Math.PI) && z(this.balanco * 0.2) && z(this.balancoV * 0.05) && z(this.forca * 0.3)
      && z(this.puxa[0]) && z(this.puxa[1]) && z(this.puxaV[0] * 0.1) && z(this.puxaV[1] * 0.1)
      && z(this.inclina[0] - this.inclinaAlvo[0]) && z(this.inclina[1] - this.inclinaAlvo[1]) && z(this.inclinaV[0] * 0.1) && z(this.inclinaV[1] * 0.1)
      && this.onda[2] < 0.02;
    if (parado) this.pousar();
    return parado;
  }
  private pousar(): void {
    this.vira = this.lado * Math.PI; this.viraV = 0;
    this.balanco = this.balancoV = this.forca = this.forcaV = 0;
    this.puxa = [0, 0]; this.puxaV = [0, 0]; this.inclinaV = [0, 0];
    this.inclina = [this.inclinaAlvo[0], this.inclinaAlvo[1]];
    this.onda = [0.5, 0.5, 0, 0];
  }
  /** Assente, daqui a quantos segundos há outra vez o que desenhar (o aviso). `null`: só com um toque. */
  acordarDaquiA(agora: number): number | null {
    if (this.avisoEm < 0 || this.avisado) return null;
    const q = agora - this.avisoEm;
    if (q < 0) return -q;
    return this.reduzido ? null : Math.max(0, AVISO.dura - q);
  }
}

/** Onde e de que tamanho se desenha. */
export type CenaDoAcrilico = {
  /** A pose, para comparar: o iPhone roda à volta da face da frente, o PC à volta do meio do bloco. */
  pivoNaFrente: boolean;
  /** O detalhe das imagens (o nível do mipmap): `log2(píxeis da imagem / píxeis da capa)`. */
  lod: number; lodNova: number;
};

export function matrizDoAcrilico(f: FisicaDoAcrilico): { pose: Matriz; M: Matriz } {
  const pose = mul(mul(eixoX(ACRILICO.rotX + f.inclina[0]), eixoY(ACRILICO.rotY + f.inclina[1])), eixoZ(ACRILICO.rotZ));
  return { pose, M: mul(pose, eixoY(f.vira)) };
}
/** O detalhe a usar numa imagem deste lado, com a capa deste tamanho no ecrã. */
export const detalhe = (ladoDaImagem: number, pixeisDaCapa: number): number =>
  Math.max(0, Math.log2(Math.max(1, ladoDaImagem) / Math.max(1, pixeisDaCapa * ACRILICO.escala * 0.936)));
/** O verso está à vista? Só então se desenha a seda. */
export const versoAVista = (M: Matriz): boolean => M[8]! < 0.25;

/** As três cores da luz e a do brilho, tiradas da capa (`paletaDaSala`: viva, base e acento). */
export function coresDoAcrilico(p: PaletaDaSala | null): number[] {
  if (!p) return [0.7, 0.72, 0.76, 0.06, 0.065, 0.075, 0.5, 0.5, 0.54, 0.93, 0.94, 0.96];
  const cheia = (c: { r: number; g: number; b: number }) => { const m = Math.max(c.r, c.g, c.b, 1); return [c.r / m, c.g / m, c.b / m]; };
  const [viva, base, acento] = [cheia(p[0]!), cheia(p[1]!), cheia(p[2]!)];
  return [...viva.map((x) => 0.82 * x), ...base.map((x) => 0.12 * x), ...acento.map((x) => 0.80 * x), ...viva.map((x) => 0.96 * (1 + (x - 1) * 0.34))];
}

/** O que o shader lê, 13 grupos de 4 (a ordem está nos `#define` dele). */
export function valoresDoAcrilico(f: FisicaDoAcrilico, cena: CenaDoAcrilico, cores: readonly number[], fora = new Float32Array(52)): Float32Array {
  const { pose, M } = matrizDoAcrilico(f), T = ACRILICO.meiaEspessura, p = cena.pivoNaFrente ? -T : 0;
  fora.set([
    M[0]!, M[1]!, M[2]!, ACRILICO.escala,
    M[3]!, M[4]!, M[5]!, ACRILICO.perspectiva,
    M[6]!, M[7]!, M[8]!, T,
    pose[2]! * p, pose[5]! * p, pose[8]! * p, f.nasceVisto,
    ACRILICO.desvioX, ACRILICO.desvioY, ACRILICO.meiaLargura, ACRILICO.meiaAltura,
    f.dedo[0], f.dedo[1], f.forca, cena.lod,
    f.puxa[0], f.puxa[1], f.balanco, f.aviso,
    ...f.onda,
    cores[0]!, cores[1]!, cores[2]!, 0,
    cores[3]!, cores[4]!, cores[5]!, f.veu,
    cores[6]!, cores[7]!, cores[8]!, f.trocaVista,
    cores[9]!, cores[10]!, cores[11]!, f.sentido,
    cena.lodNova, 0, 0, 0,
  ]);
  return fora;
}

/**
 * Onde um ponto do ecrã (em lados da capa, a contar do centro dela) cai na face da frente, de 0 a 1.
 * Com o bloco virado é o verso: a esquerda continua a ser a esquerda de quem vê.
 */
export function ondeNaFace(x: number, y: number, f: FisicaDoAcrilico, pivoNaFrente: boolean): Par {
  const { pose } = matrizDoAcrilico(f), S = ACRILICO.escala, P = ACRILICO.perspectiva;
  const z = pivoNaFrente ? 0 : ACRILICO.meiaEspessura;
  // O que se vê é (desvio + S·q) / w, com w = 1 - q.z·S/P e q = pose · (a, b, z): duas equações em a e b.
  const linha = (s: number, i: number, desvio: number) => ({
    a: S * (pose[i]! + (s * pose[6]!) / P), b: S * (pose[i + 1]! + (s * pose[7]!) / P),
    c: s * (1 - (pose[8]! * z * S) / P) - S * pose[i + 2]! * z - desvio,
  });
  const l1 = linha(x, 0, ACRILICO.desvioX), l2 = linha(y, 3, ACRILICO.desvioY);
  const d = l1.a * l2.b - l1.b * l2.a;
  return [(l1.c * l2.b - l1.b * l2.c) / d + 0.5, (l1.a * l2.c - l1.c * l2.a) / d + 0.5];
}

/** A malha do bloco: cantos redondos e o bisel polido. Seis números por ponto (sítio e normal). */
export function malhaDoBloco(): { pontos: Float32Array; indices: Uint16Array } {
  const { meiaEspessura: t, canto: R, bisel: B } = ACRILICO, contorno: number[][] = [], pontos: number[] = [], indices: number[] = [], aneis: number[][] = [];
  for (let q = 0; q < 4; q++) for (let i = 0; i <= 14; i++) {
    const a = ((q + i / 14) * Math.PI) / 2, nx = Math.cos(a), ny = Math.sin(a);
    contorno.push([(q === 0 || q === 3 ? 1 : -1) * (0.5 - R) + nx * R, (q < 2 ? 1 : -1) * (0.5 - R) + ny * R, nx, ny]);
  }
  for (let m = 0; m < 2; m++) for (let i = 0; i <= 8; i++) {
    const a = ((m + i / 8) * Math.PI) / 2;
    aneis.push([-B + B * Math.sin(a), (m ? -t + B : t - B) + B * Math.cos(a), Math.sin(a), Math.cos(a)]);
  }
  const n = contorno.length;
  for (const [o, z, k, nz] of aneis as [number, number, number, number][]) for (const [x, y, nx, ny] of contorno as [number, number, number, number][]) pontos.push(x + nx * o, y + ny * o, z, nx * k, ny * k, nz);
  for (let r = 0; r < aneis.length - 1; r++) for (let i = 0; i < n; i++) {
    const a = r * n + i, b = r * n + ((i + 1) % n);
    indices.push(a, b, a + n, b, b + n, a + n);
  }
  const frente = pontos.length / 6, ultimo = (aneis.length - 1) * n;
  pontos.push(0, 0, t, 0, 0, 1, 0, 0, -t, 0, 0, -1);
  for (let i = 0; i < n; i++) indices.push(frente, i, (i + 1) % n, frente + 1, ultimo + i, ultimo + ((i + 1) % n));
  return { pontos: new Float32Array(pontos), indices: new Uint16Array(indices) };
}
/** A malha da seda: `n` por `n` quadrados, só com o sítio no pano (de 0 a 1). */
export function malhaDaSeda(n = 96): { pontos: Float32Array; indices: Uint16Array } {
  const pontos: number[] = [], indices: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pontos.push(i / n, j / n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; indices.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  return { pontos: new Float32Array(pontos), indices: new Uint16Array(indices) };
}
