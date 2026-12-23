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
