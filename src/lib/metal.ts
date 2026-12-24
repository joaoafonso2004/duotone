/**
 * O metal dos plays (22/12, `docs/metal-e-seda-maquete.html`). O primeiro, da manhã do
 * mesmo dia, era um desenho parado com um brilho branco a rodar por cima, e o João: "o
 * brilho branco do botao metalico parece bue artificial, principalmente quando clico e o
 * branco se mexe... nota-se que é só uma camada branca a mexer-se por cima do cinzento".
 *
 * Agora não há camada nenhuma: a luz calcula-se em cada ponto. Um metal riscado não reflete
 * num ponto, cada risco abre a luz num leque atravessado a ele (o reflexo anisotrópico, como
 * no Filament e no glTF Sample Renderer). Aqui soma-se esse leque em `DIRECOES` direções
 * sobre um estúdio com três painéis de luz (`sala`), e o que se mexe são os painéis.
 *
 * A conta é uma, em dois sítios:
 *  - aqui, em TypeScript: faz as imagens do iPhone (`scripts/gerar-metal.mjs`), a luz a
 *    viajar em `PASSOS` passos; o `test-metal.ts` falha se não forem as que ela desenha hoje;
 *  - no PC, em WebGL (`desktop/metalGl.web.ts`), ao vivo e só quando alguma coisa se mexe.
 *    Lê os números de cada metal daqui (`RECEITAS`). Quem mexe na conta mexe nas duas.
 *
 * Puro, sem imports.
 */

export type Metal = 'aluminio' | 'aco' | 'titanio';
export const METAIS: readonly Metal[] = ['aluminio', 'aco', 'titanio'];
export const METAL_DE_ORIGEM: Metal = 'aluminio';
/** Os nomes na interface, pela ordem de `METAIS`. */
export const NOMES_DOS_METAIS: Record<Metal, string> = {
  aluminio: 'Aluminium', aco: 'Polished steel', titanio: 'Dark titanium',
};
export function lerMetal(v: unknown): Metal {
  return (METAIS as readonly unknown[]).includes(v) ? (v as Metal) : METAL_DE_ORIGEM;
}

/**
 * O símbolo e o texto em cada metal: escuros e gravados (um fio de luz por baixo) nos
 * claros, claros no titânio. `contagem` é o texto secundário (o tempo do "Play song");
 * `polido` é o que já tocou nesse botão, em transparência, para os riscos se verem.
 */
export const TINTA_DO_METAL: Record<Metal, {
  cor: string; gravado: string; contagem: string; polido: readonly [string, string, string]; fundo: string;
}> = {
  aluminio: {
    cor: '#0b0c10', gravado: 'rgba(255,255,255,0.45)', contagem: 'rgba(20,20,24,0.66)',
    polido: ['rgba(255,255,255,0.62)', 'rgba(255,255,255,0.42)', 'rgba(255,255,255,0.28)'], fundo: '#9b9da3',
  },
  aco: {
    cor: '#0b0c10', gravado: 'rgba(255,255,255,0.45)', contagem: 'rgba(20,20,24,0.66)',
    polido: ['rgba(255,255,255,0.62)', 'rgba(255,255,255,0.46)', 'rgba(255,255,255,0.34)'], fundo: '#a5a7ac',
  },
  titanio: {
    cor: '#f1f2f6', gravado: 'rgba(0,0,0,0.7)', contagem: 'rgba(241,242,246,0.86)',
    polido: ['rgba(255,255,255,0.13)', 'rgba(255,255,255,0.1)', 'rgba(255,255,255,0.07)'], fundo: '#3a3b42',
  },
};

/** Quanto o chanfro e o sulco ocupam na borda de uma pílula, em pontos: o que se pinta por cima da face fica para dentro. */
export const LARGURA_DO_BISEL = 3;

/** O que distingue os metais: a cor do reflexo, quanto cada risco desvia a luz, quanto a abre, e o contraste dos riscos. */
export type Receita = {
  reflexo: readonly [number, number, number]; desvio: number; abre: number; riscos: number;
  /** A força do chanfro polido. */
  chanfro: number;
  /** Quanto a face espelha a sala (o aço polido); 0 nos riscados. */
  espelho: number;
  /** A altura da luz: mais baixa no aço, para o horizonte ficar nítido. */
  altura: number;
};
export const RECEITAS: Record<Metal, Receita> = {
  aluminio: { reflexo: [0.9, 0.905, 0.915], desvio: 0.085, abre: 0.54, riscos: 0.12, chanfro: 1.12, espelho: 0, altura: 1 },
  aco: { reflexo: [0.82, 0.825, 0.84], desvio: 0.018, abre: 0.25, riscos: 0.02, chanfro: 1.12, espelho: 0.52, altura: 0.74 },
  titanio: { reflexo: [0.185, 0.19, 0.205], desvio: 0.09, abre: 0.5, riscos: 0.15, chanfro: 1.9, espelho: 0, altura: 1 },
};

/** Onde está a luz: `az` à volta do botão e `el` a partir de cima dele, em radianos (a principal e a segunda). */
export type Luz = { az: number; el: number; az2: number; el2: number };
const RAD = Math.PI / 180;
/** Os dois sítios da luz, em graus: cada toque leva-a de um ao outro. */
const SITIOS = { disco: [128, 38], pilula: [146, 34] } as const;
/** A luz a `t` do caminho (0 e 1 são os dois sítios). A meio passa quase por cima e o metal abre-se todo por um instante. */
export function luzEm(metal: Metal, t: number, pilula: boolean): Luz {
  const [de, para] = SITIOS[pilula ? 'pilula' : 'disco'];
  const az = (de + (para - de) * t) * RAD, arco = Math.sin(Math.PI * lim(t));
  return { az, el: (0.86 - 0.26 * arco) * RECEITAS[metal].altura, az2: az * 0.55 - 2.05, el2: 0.8 + 0.12 * arco };
}
/** A mola que leva a luz (massa 1): arranca com o toque e assenta sem ressalto à vista. */
export const MOLA_DA_LUZ = { stiffness: 42, damping: 9.5, mass: 1 } as const;

type V = [number, number, number];
const lim = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const degrau = (a: number, b: number, x: number) => { const t = lim((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const norma = (x: number, y: number, z: number): V => { const n = Math.hypot(x, y, z) || 1; return [x / n, y / n, z / n]; };
/** Um ruído que se repete igual em todo o lado (contas inteiras, sem o `Math.sin`, que varia com o motor). */
function acaso(n: number, semente: number): number {
  let h = Math.imul(n | 0, 374761393) ^ Math.imul(semente | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Ruído macio em duas dimensões, que fecha a volta em `y` a cada `volta` (o disco não tem costura). */
function ruido(x: number, y: number, volta: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const y0 = ((iy % volta) + volta) % volta, y1 = (y0 + 1) % volta;
  const a = acaso(ix, y0), b = acaso(ix + 1, y0), c = acaso(ix, y1), d = acaso(ix + 1, y1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

const dir = (az: number, el: number): V => [Math.cos(az) * Math.sin(el), Math.sin(az) * Math.sin(el), Math.cos(el)];
const painel = (x: number, y: number, z: number, a: V, w: number, s: number) => {
  const ang = Math.acos(lim(x * a[0] + y * a[1] + z * a[2], -1, 1)), q = w * w + s * s;
  return Math.exp((-ang * ang) / q) * w / Math.sqrt(q) * 1.25;
};
/** O estúdio à volta do botão, visto na direção (x, y, z) com o reflexo aberto em `s`. */
function sala(x: number, y: number, z: number, s: number, l: readonly [V, V, V], fora: V): void {
  const h = degrau(-0.75 - s, 0.95 + s, y), chao = 0.0175 * degrau(0.25, -0.9, y), alto = 0.5 + 0.5 * degrau(1, 0.8, z);
  const p = 3.5 * painel(x, y, z, l[0], 0.3, s), q = 1.7 * painel(x, y, z, l[1], 0.22, s), r = 1.1 * painel(x, y, z, l[2], 0.13, s);
  fora[0] = (0.03 + 0.27 * h + chao) * alto + p + 0.866 * q + 0.95 * r;
  fora[1] = (0.03 + 0.275 * h + chao) * alto + 0.985 * p + 0.93 * q + 0.97 * r;
  fora[2] = (0.03 + 0.285 * h + chao) * alto + 0.96 * p + q + r;
}
/** A curva de exposição (ACES) e o gama. */
const tom = (v: number) => { const c = v * 0.92; return lim((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14)) ** 0.4545; };
/** A distância à borda de um retângulo de cantos redondos (negativa por dentro). */
const borda = (x: number, y: number, bx: number, by: number, r: number) => {
  const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const DIRECOES = 26;
export const ENCHIMENTO = 0.05;

export type Pixeis = { largura: number; altura: number; dados: Uint8ClampedArray };

/**
 * Um botão de `largura` × `altura` pontos, a `escala` píxeis por ponto, com a luz a `t` do
 * caminho. Quadrado é um disco torneado (riscos à volta); o resto é uma placa escovada
 * (riscos ao comprido), com os cantos de `raio` (sem ele, uma pílula).
 *
 * Com `aro`, é um anel com essa largura (24/12, a cara dos perfis): o mesmo disco torneado
 * com um furo, polido dos dois lados, e a sombra dele no que está por baixo. Sem sulcos: numa
 * peça de 5 pt eram só riscas, e tiravam o leque de luz à face, que é o que se lê como metal.
 */
export function pintarMetal(metal: Metal, largura: number, altura: number, escala: number, t = 0, raio = altura / 2, aro = 0): Pixeis {
  const m = RECEITAS[metal], disco = largura === altura && raio >= altura / 2;
  const n = Math.round(largura * escala), nh = Math.round(altura * escala), dados = new Uint8ClampedArray(n * nh * 4);
  const pt = 1 / escala, H = altura / 2, rr = Math.min(H, raio) - 0.4, bx = largura / 2 - 0.4, by = H - 0.4;
  const luz = luzEm(metal, t, !disco);
  const luzes: [V, V, V] = [dir(luz.az, luz.el), dir(luz.az2, luz.el2), dir(luz.az + 2.05, 1)];
  const larg = aro ? aro * 0.17 : lim(H * 0.085, 1.7, 5), furo = H - aro;
  const sulcoEm = Math.max(0.55, H * 0.016), sulcoLargo = Math.max(0.45, H * 0.013), canto = aro ? aro * 0.06 : Math.max(1, H * 0.035), fr = Math.min(1.25, 0.62 * escala);
  const c: V = [0, 0, 0], u: V = [0, 0, 0];
  // A sala no reflexo de quem olha (v) numa superfície virada para (x, y, z).
  const ver = (v: V, x: number, y: number, z: number, s: number, fora: V) => {
    const k = 2 * (v[0] * x + v[1] * y + v[2] * z);
    sala(k * x - v[0], k * y - v[1], k * z - v[2], s, luzes, fora);
  };
  for (let iy = 0; iy < nh; iy++) {
    for (let ix = 0; ix < n; ix++) {
      const X = (ix + 0.5 - n / 2) * pt, Y = (nh / 2 - iy - 0.5) * pt, px = X / H, py = Y / H;
      const sd = borda(X, Y, bx, by, rr), r = Math.hypot(px, py), R = Math.hypot(X, Y);
      const alfa = aro ? Math.min(lim(0.5 - sd / pt), lim(0.5 + (R - furo) / pt)) : lim(0.5 - sd / pt);
      const sombra = aro && R < furo + pt ? 0.42 * Math.exp((R - furo) / (aro * 0.24)) : 0;
      if (alfa <= 0) {
        if (sombra > 0.004) dados[(iy * n + ix) * 4 + 3] = 255 * sombra;
        continue;
      }
      // Num aro, a borda mais perto pode ser a do furo: o chanfro dela vira-se para o centro.
      const paraDentro = aro > 0 && R - furo < -sd, dentro = paraDentro ? R - furo : -sd, vira = paraDentro ? -1 : 1;
      let rx: number, ry: number;
      if (disco) [rx, ry] = norma(X + 1e-4, Y + 1e-4, 0);
      else [rx, ry] = norma(borda(X + 0.05, Y, bx, by, rr) - borda(X - 0.05, Y, bx, by, rr) + 1e-5, borda(X, Y + 0.05, bx, by, rr) - borda(X, Y - 0.05, bx, by, rr) + 1e-5, 0);
      // O perfil torneado: o chanfro polido, o sulco que o separa, e a face um nada côncava.
      const k = lim(1 - dentro / larg), noChanfro = dentro <= larg;
      const sx = (dentro - larg - sulcoEm) / sulcoLargo, sulco = aro ? 0 : Math.exp(-sx * sx);
      const decl = ((noChanfro ? -0.32 - 1.98 * k * k : 0) + sulco * Math.sign(sx) * 0.9) * vira;
      const nn = norma(-rx * decl - (disco ? px * 0.085 : 0), -ry * decl - (disco ? py * 0.085 : py * 0.1), 1);
      const f = disco ? 1 : 0.62, v = norma(-px * f, -py * f, 3.3);
      if (noChanfro) {
        // Polido: um espelho.
        const kk = 2 * (v[0] * nn[0] + v[1] * nn[1] + v[2] * nn[2]);
        const dx = kk * nn[0] - v[0], dy = kk * nn[1] - v[1], dz = kk * nn[2] - v[2];
        sala(dx, dy, dz, 0.05, luzes, c);
        const e = norma(dx + rx * 0.16, dy + ry * 0.16, dz);
        sala(e[0], e[1], e[2], 0.1, luzes, u);
        const fres = (1 - Math.max(kk / 2, 0)) ** 5;
        for (let i = 0; i < 3; i++) c[i] = (c[i]! * 0.65 + u[i]! * 0.35) * (m.reflexo[i]! + (1 - m.reflexo[i]!) * fres) * m.chanfro;
      } else {
        // Os riscos: arcos finos, cada um com a sua direção.
        const q = (disco ? R : Y) * fr, lon = disco ? Math.atan2(Y, X) / (2 * Math.PI) : X / 260 + 3;
        const gr = (ruido(q, lon * 5, disco ? 5 : 997) - 0.5) * 0.9 + (ruido(q * 0.53 + 31, lon * 11, disco ? 11 : 997) - 0.5) * 0.8
          + (ruido(q * 2.1 + 77, lon * 23, disco ? 23 : 997) - 0.5) * 0.55;
        const g4 = ruido(R * 0.16 + (disco ? 0 : Y * 0.2) + 11, 0, 9);
        const dv = gr * m.desvio + (g4 - 0.5) * m.desvio * 0.35, ax = disco ? rx : 0, ay = disco ? ry : 1;
        const cx = Math.cos(dv) * ax + Math.sin(dv) * ay, cy = -Math.sin(dv) * ax + Math.cos(dv) * ay;
        const pn = cx * nn[0] + cy * nn[1], b = norma(cx - nn[0] * pn, cy - nn[1] * pn, -nn[2] * pn);
        const s = m.abre * (1 + gr * 0.35), jit = (acaso(ix, iy + 9001) - 0.5) * 0.6;
        // Ao centro os riscos são um ponto e a luz abre para todos os lados.
        const mac = disco ? degrau(0.16, 0, r) * 0.35 : 0, liso = (m.espelho ? 0.04 : 0.12) + mac;
        let soma = 0; c[0] = c[1] = c[2] = 0;
        for (let i = 0; i < DIRECOES; i++) {
          const fi = (((i + 0.5 + jit) / DIRECOES) * 2 - 1) * 1.05, co = Math.cos(fi), se = Math.sin(fi);
          const w = Math.exp((-fi * fi) / (s * s)) * co;
          ver(v, nn[0] * co + b[0] * se, nn[1] * co + b[1] * se, nn[2] * co + b[2] * se, liso, u);
          c[0] += u[0] * w; c[1] += u[1] * w; c[2] += u[2] * w; soma += w;
        }
        // Uma placa leva texto: uma luz de enchimento, para ele se ler na parte que está à sombra.
        for (let i = 0; i < 3; i++) c[i] = c[i]! / soma + (disco ? 0 : ENCHIMENTO);
        if (m.espelho) {
          const e = norma(nn[0] - px * 0.42, nn[1], nn[2]), kk = 2 * (v[0] * e[0] + v[1] * e[1] + v[2] * e[2]);
          const dx = kk * e[0] - v[0], dy = kk * e[1] - v[1], dz = kk * e[2] - v[2];
          const h = dy + (disco ? 0.35 * dx * dx : 0), sobe = degrau(-0.05, 0.07, h), forca = 0.75 + 0.6 * Math.abs(h);
          const p = disco ? 2.2 * painel(dx, dy, dz, luzes[0], 0.2, 0.06) : 0;
          c[0] = c[0] * 1.1 * (1 - m.espelho) + ((0.045 + 0.575 * sobe) * forca + p) * m.espelho;
          c[1] = c[1] * 1.1 * (1 - m.espelho) + ((0.047 + 0.583 * sobe) * forca + p) * m.espelho;
          c[2] = c[2] * 1.1 * (1 - m.espelho) + ((0.053 + 0.597 * sobe) * forca + p) * m.espelho;
        }
        const g = (1 + gr * m.riscos) * (1 - 0.62 * sulco) * (1 - 0.3 * Math.exp(-(dentro - larg) / canto));
        for (let i = 0; i < 3; i++) c[i] = c[i]! * m.reflexo[i]! * g;
      }
      const o = (iy * n + ix) * 4;
      dados[o] = 255 * tom(c[0]); dados[o + 1] = 255 * tom(c[1]); dados[o + 2] = 255 * tom(c[2]); dados[o + 3] = 255 * (alfa + sombra * (1 - alfa));
    }
  }
  return { largura: n, altura: nh, dados };
}

/** O aro da cara de um perfil, com a luz parada: pintado ao dobro e encolhido, para os fios polidos não saírem às bolinhas. */
export function pintarAro(metal: Metal, lado: number, largura: number, escala: number): Pixeis {
  const g = pintarMetal(metal, lado, lado, escala * 2, 0, lado / 2, largura), n = Math.round(lado * escala);
  const dados = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let a = 0; const c = [0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const i = ((y * 2 + dy) * g.largura + x * 2 + dx) * 4, p = g.dados[i + 3]!;
        a += p; for (let k = 0; k < 3; k++) c[k]! += g.dados[i + k]! * p;
      }
      if (!a) continue;
      const o = (y * n + x) * 4;
      for (let k = 0; k < 3; k++) dados[o + k] = c[k]! / a;
      dados[o + 3] = a / 4;
    }
  }
  return { largura: n, altura: n, dados };
}

/** Em quantas imagens o iPhone leva a viagem da luz: passa de uma para a outra a acender a seguinte por cima. */
export const PASSOS = 9;
/**
 * Os tamanhos em que o iPhone tem o disco, em pontos: os plays vão dos 32 (o mini) aos
 * 72 (o leitor). Cada um usa o desenho logo acima do seu, para quase não se escalar.
 */
export const LADOS_DO_DISCO = [34, 48, 72, 92] as const;
export type LadoDoDisco = typeof LADOS_DO_DISCO[number];
export function ladoDoDesenho(lado: number): LadoDoDisco {
  return LADOS_DO_DISCO.find((l) => lado <= l) ?? 92;
}
/** A pílula do iPhone, em pontos: as pontas ficam como estão e só o meio estica à largura do botão. */
export const PILULA_DO_IPHONE = { largura: 112, altura: 48, ponta: 26 } as const;
/** A cara de um perfil no iPhone, com o aro: o lado de fora e a largura do metal, em pontos. */
export const ARO_DO_IPHONE = { lado: 90, largura: 5 } as const;
/** O mesmo no PC, na página de um perfil. */
export const ARO_DO_PC = { lado: 118, largura: 6.5 } as const;
/** O raio da `barra`: a mesma peça com os cantos de um botão largo (o Play das Liked Songs, o do Discover). */
export const RAIO_DA_BARRA = 12;
