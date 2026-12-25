/**
 * As contas do pano do perfil em TypeScript, tal como a maquete aprovada as faz
 * (`docs/perfil-tecido-maquete.html`, 22/12). A app não as usa: quem anda no iPhone é o
 * `modules/duotone-pano/ios/Puro/FisicaDoPano.swift`. Isto serve para o CI provar que o Swift dá o
 * mesmo (`gerar-casos-pano.ts`, `teste-pano.swift`) e para o `scripts/ensaio-do-pano.mjs` mover o
 * pano no browser.
 */
export const lim = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
export const troc = (t: number, a: number, b: number): number => a + (b - a) * t;
export const liso = (x: number): number => { const t = lim(x); return t * t * (3 - 2 * t); };

export const PANO = { comprimento: 470, dobra: 379, raio: 12, largura: 440 };
export const percurso = (fim: number): number => PANO.dobra + PANO.raio - fim;

export const parar = (falta: number): number => (falta > 400 ? falta : 9 * Math.log1p(Math.exp(falta / 9)));
export const forcaDaGota = (g: { forca: number; idade: number }): number => g.forca * liso(g.idade / 0.14);

export type Pose = { dobra: number; raio: number; angulo: number; mole: number; comprimento: number; alturaDaFoto: number; levantado: number; onda: number; sombra: number; veu: number };

export class Fisica {
  s = 0; levantado = 0; levantadoV = 0; onda = 0; tempo = 3; fase = 0.6; anterior = 0;
  gotas = [0, 1, 2].map(() => ({ x: 0, y: 0, forca: 0, idade: 9 }));
  pousar(s: number): void { this.s = s; this.anterior = s; }
  gota(x: number, y: number, forca: number): void {
    let i = 0;
    this.gotas.forEach((g, k) => { if (g.forca < this.gotas[i]!.forca) i = k; });
    if (this.gotas[i]!.forca < 0.4) this.gotas[i] = { x, y, forca, idade: 0 };
  }
  passo(dt: number): boolean {
    const v = dt > 0 ? (this.s - this.anterior) / dt : 0;
    this.anterior = this.s;
    const alvo = lim(v / 1500, -1, 1) * 0.9, h = dt / 4;
    for (let i = 0; i < 4; i++) {
      this.levantadoV += ((alvo - this.levantado) * 190 - this.levantadoV * 9) * h;
      this.levantado += this.levantadoV * h;
    }
    this.onda += (lim(Math.abs(v) / 1300) - this.onda) * (1 - Math.exp(-dt * (Math.abs(v) > 60 ? 9 : 3.2)));
    if (this.onda > 0.004) this.tempo += dt;
    this.fase += v * dt * 0.0062 + dt * this.onda * 0.6;
    let vivo = Math.abs(v) > 0.5 || Math.abs(this.levantado) > 0.002 || Math.abs(this.levantadoV) > 0.01 || this.onda > 0.004;
    for (const g of this.gotas) {
      if (g.forca > 0.02) { g.idade += dt; g.forca *= Math.exp(-dt * 2.9); vivo = true; } else g.forca = 0;
    }
    return vivo;
  }
  pose(fim: number): Pose {
    const p = lim(this.s / percurso(fim)), e = liso(p), puxado = Math.max(0, -this.s), meio = Math.sin(Math.PI * p);
    const raio = troc(e, PANO.raio, 9) * (1 + lim(puxado / 150) * 0.5);
    const comprimento = PANO.comprimento + Math.max(0, puxado - 100) * 0.9;
    return {
      raio, comprimento,
      dobra: fim - raio + parar(percurso(fim) - this.s),
      angulo: ((6.4 * (1 - e) * (1 - lim(puxado / 140)) + 7 * meio * meio * (1 - p * 0.3)) * Math.PI) / 180,
      mole: troc(e, 1, 0.3) * (1 - lim(puxado / 170) * 0.5),
      alturaDaFoto: troc(lim(puxado / 100), 418, comprimento + 26),
      levantado: Math.max(-0.05, 0.1 * (1 - e) + Math.abs(this.levantado) * 0.42 * (1 - e * 0.9) + meio * 0.13),
      onda: this.onda * (1 - e * 0.75),
      sombra: 0.8 * lim(this.s / 50),
      veu: e,
    };
  }
}

export class Mola {
  valor = 0; velocidade = 0;
  passo(dt: number, alvo: number): boolean {
    if (Math.abs(alvo - this.valor) < 0.05 && Math.abs(this.velocidade) < 0.5) { this.valor = alvo; this.velocidade = 0; return false; }
    const h = dt / 4;
    for (let i = 0; i < 4; i++) { this.velocidade += ((alvo - this.valor) * 92 - this.velocidade * 15.5) * h; this.valor += this.velocidade * h; }
    return true;
  }
}

export type Sitios = { caraX: number; caraY: number; caraLado: number; barraX: number; barraY: number; barraLado: number; percurso: number; escala: number };
export const caraEm = (o: Sitios, s: number): { x: number; y: number; escala: number } => {
  const e = liso(s / Math.max(1, o.percurso - 6 * o.escala)), alto = o.caraY - s - o.barraY;
  return { x: troc(e, o.caraX, o.barraX), y: s > 0 ? o.barraY + parar(alto) : o.caraY - s, escala: troc(e, 1, o.barraLado / o.caraLado) };
};
export const nomeEm = (o: Sitios, s: number): { opacidade: number; y: number } => {
  const b = liso((s - (o.percurso - 43 * o.escala)) / (60 * o.escala));
  return { opacidade: b, y: (1 - b) * 16 };
};
export const seloEm = (o: Sitios, s: number): number => 1 - lim((s - 90 * o.escala) / (90 * o.escala));
export const porDesenrolar = (t: number): number | null => { const q = (t - 0.09) / 1.16; if (q >= 1) return null; const x = Math.max(0, q); return 300 * (1 - (x * x * 1.06) / (x + 0.06)) ** 4; };
export const aEnrolar = (t: number): number | null => { const q = t / 0.42; return q >= 1 ? null : 300 * liso(q); };

/** Os 52 valores do shader, pela ordem do `U` (`ShaderDoPano.swift`). `pele`: a frente (0 fotografia, 1 seda com capa), a capa impressa e a cor viva. */
export function valoresDoPano(f: Fisica, fim: number, altura: number, razao: number, fios: number, cores: readonly { r: number; g: number; b: number }[], recorte: readonly number[] = [0.5, 0.5, 1, 1], pele: readonly number[] = [0, 0, 0]): number[] {
  const p = f.pose(fim), [a, b, c] = cores.map((k) => [k.r / 255, k.g / 255, k.b / 255]), m = Math.max(...a!, 0.001);
  return [
    p.dobra, p.raio, p.angulo, p.levantado, p.onda, f.tempo, p.comprimento, p.mole, f.fase, p.alturaDaFoto, 440, altura,
    p.veu, p.sombra, (razao * recorte[2]!) / recorte[3]!, fios, 1, ...pele, ...f.gotas.flatMap((g) => [g.x, g.y, forcaDaGota(g), g.idade]),
    ...a!, 0, ...b!, 0, ...c!, 0, a![0]! / m, a![1]! / m, a![2]! / m, 0, ...recorte,
  ];
}

/* --- O cartão do Discover (24/12): `FisicaDoCartao.swift` --- */
export const CARTAO = { foto: 440, raio: 12, angulo: (2.2 * Math.PI) / 180, escalaDeTras: 0.93, subidaDeTras: 0.55 };

export class FisicaDoCartao {
  onda = 0; tempo = 3; fase = 0.6; levantado = 0; levantadoV = 0; anterior: number | null = null;
  gotas = [0, 1, 2].map(() => ({ x: 0, y: 0, forca: 0, idade: 9 }));
  gota(x: number, y: number, forca: number): void {
    let i = 0;
    this.gotas.forEach((g, k) => { if (g.forca < this.gotas[i]!.forca) i = k; });
    if (this.gotas[i]!.forca < 0.4) this.gotas[i] = { x, y, forca, idade: 0 };
  }
  passo(dt: number, lugar: number): boolean {
    const v = dt > 0 ? (lugar - (this.anterior ?? lugar)) / dt : 0;
    this.anterior = lugar;
    const forca = lim(Math.abs(v) * 0.42) * 0.9;
    this.onda += (forca - this.onda) * (1 - Math.exp(-dt * (forca > this.onda ? 9 : 3.2)));
    if (this.onda > 0.004) this.tempo += dt;
    this.fase += v * dt * 0.5 + dt * this.onda * 1.1;
    const alvo = lim(v * 0.6, -1, 1) * 0.9, h = dt / 4;
    for (let i = 0; i < 4; i++) {
      this.levantadoV += ((alvo - this.levantado) * 190 - this.levantadoV * 9) * h;
      this.levantado += this.levantadoV * h;
    }
    let vivo = Math.abs(v) > 0.001 || this.onda > 0.004 || Math.abs(this.levantado) > 0.002 || Math.abs(this.levantadoV) > 0.01;
    for (const g of this.gotas) {
      if (g.forca > 0.02) { g.idade += dt; g.forca *= Math.exp(-dt * 2.9); vivo = true; } else g.forca = 0;
    }
    return vivo;
  }
}
export const subidaDoCartao = (escala: number): number =>
  troc(liso(lim((escala - CARTAO.escalaDeTras) / (1 - CARTAO.escalaDeTras)) * 1.15), CARTAO.subidaDeTras, 1);
export const tecidoDoCartao = (altura: number, bainha: number, subida: number): { dobra: number; comprimento: number } => {
  const dobra = altura + 15, ponta = troc(subida, altura - 15, bainha);
  return { dobra, comprimento: dobra + Math.PI * CARTAO.raio + (dobra - ponta) };
};
export const recorteNoPano = (aspeto: number, corte: number, janela: number): number[] => {
  const a = Math.max(0.05, aspeto), j = lim(janela, 0.35, 1), alto = Math.min(1 - 2 * lim(corte, 0, 0.3), a * j);
  return [0.5, 0.5 - alto / 2 + alto / (2 * j), alto / (a * j), alto / j];
};
export const acertoDoVideo = (falta: number): { saltar: boolean; ritmo: number } =>
  Math.abs(falta) > 1.2 ? { saltar: true, ritmo: 1 } : { saltar: false, ritmo: Math.abs(falta) < 0.05 ? 1 : 1 + lim(falta * 0.4, -0.08, 0.08) };

export function contornosDaImagem(largura: number, altura: number, corte: number, aspeto: number, ler: (x: number, y: number) => number): number[] {
  const C = 48, L = 27, P = 4, alto = altura * (1 - 2 * lim(corte, 0, 0.3)), largo = Math.min(largura, alto * aspeto);
  const x0 = (largura - largo) / 2, y0 = (altura - alto) / 2, luz = new Array<number>(C * L).fill(0);
  for (let y = 0; y < L * P; y++) {
    const py = Math.min(altura - 1, Math.floor(y0 + ((y + 0.5) * alto) / (L * P)));
    for (let x = 0; x < C * P; x++) {
      const px = Math.min(largura - 1, Math.floor(x0 + ((x + 0.5) * largo) / (C * P)));
      luz[Math.floor(y / P) * C + Math.floor(x / P)]! += ler(px, py) / (P * P);
    }
  }
  const fora: number[] = [];
  for (let y = 0; y < L - 1; y++) for (let x = 0; x < C - 1; x++) {
    const i = y * C + x;
    fora.push(Math.abs(luz[i + 1]! - luz[i]!) + Math.abs(luz[i + C]! - luz[i]!));
  }
  return fora;
}
export function semelhancaDosContornos(a: number[], b: number[]): number {
  if (a.length !== b.length || !a.length) return 0;
  const ma = a.reduce((s, x) => s + x, 0) / a.length, mb = b.reduce((s, x) => s + x, 0) / b.length;
  let ab = 0, aa = 0, bb = 0;
  a.forEach((v, i) => { const x = v - ma, y = b[i]! - mb; ab += x * y; aa += x * x; bb += y * y; });
  const d = Math.sqrt(aa * bb);
  return d > 1e-6 ? ab / d : 0;
}

/** 0 por saber, 1 mexe, 2 parado, 3 mexe por baixo da capa. */
export class MovimentoDoVideo {
  antes: number[] = []; vistas = 0; mexeu = false; semACapa = 0;
  ver(pontos: number[], parecido: number | null = null): 0 | 1 | 2 | 3 {
    if (!pontos.length || pontos.reduce((a, b) => a + b, 0) / pontos.length < 6) return 0;
    const antes = this.antes;
    this.antes = pontos;
    if ((parecido ?? 0) < 0.45) this.semACapa++;
    if (antes.length !== pontos.length) return 0;
    this.vistas++;
    const d = pontos.map((p, i) => Math.abs(p - antes[i]!));
    if (d.reduce((a, b) => a + b, 0) / d.length > 3 || d.filter((x) => x > 9).length / d.length > 0.08) this.mexeu = true;
    if (this.mexeu) {
      if (this.semACapa >= 2) return 1;
      if (this.vistas >= 8) return 3;
    }
    return this.vistas >= 12 ? 2 : 0;
  }
}

/** Os 52 valores do cartão, pela mesma ordem (`valoresDoCartao` em DuotonePanoCartaoView.swift). */
export function valoresDoCartao(f: FisicaDoCartao, altura: number, bainha: number, subida: number, lugar: number, fios: number, cores: readonly { r: number; g: number; b: number }[]): number[] {
  const t = tecidoDoCartao(altura, bainha, subida), [a, b, c] = cores.map((k) => [k.r / 255, k.g / 255, k.b / 255]), m = Math.max(...a!, 0.001);
  return [
    t.dobra, CARTAO.raio, CARTAO.angulo, 0.05 + Math.abs(f.levantado) * 0.3, f.onda * 0.8, f.tempo, t.comprimento, 0.46, f.fase, CARTAO.foto, 440, altura,
    0, 0, 1, fios, 1, 0, 1, 1, ...f.gotas.flatMap((g) => [g.x, g.y, forcaDaGota(g), g.idade]),
    ...a!, 0.58, ...b!, lim(lugar) * 0.5, ...c!, (t.comprimento - t.dobra - Math.PI * CARTAO.raio) * 0.04 + 18, a![0]! / m, a![1]! / m, a![2]! / m, 0, 0.5, 0.5, 1, 1,
  ];
}
