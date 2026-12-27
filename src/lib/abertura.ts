/**
 * A abertura: o eclipse que se abre no logo quando a app liga (26/12, o João, com
 * `docs/abertura-da-app-maquete.html`, a A). A luz nasce num ponto da borda, corre até fechar o anel,
 * os dois discos afastam-se com o reflexo do metal a rodar, e a app aparece pelo vazio do meio.
 *
 * Aqui está o guião todo: as peças (as imagens paradas de `assets/abertura`, do
 * `scripts/gerar-abertura.py`) e, para cada uma, os quadros da entrada e da saída. Quem o toca não faz
 * contas: o Core Animation no iPhone (`modules/duotone-abertura`) e o compositor no PC
 * (`components/Abertura.web.tsx`). Uma vez entregue, anda sozinho, com a app ocupada a arrancar.
 *
 * As medidas são em raios de um disco do logo (`u`). Sem imports: `scripts/test-abertura.ts`.
 */
export const ABERTURA = {
  /** Da luz a nascer ao logo feito. A app pode sair a partir daqui. Eram 1000, e a 27/12 o João achou-a longa. */
  animacaoMs: 600,
  /** A ida pelo vazio, até a app estar toda à vista. */
  saidaMs: 400,
  /** Com menos movimento, ou com um toque a meio: desvanece, sem ampliar nada. */
  desvanecerMs: 220,
  /**
   * Se a animação não começar até aqui, não há abertura. Não é apertado de propósito: no arranque a
   * thread de JavaScript está ocupada a montar a app inteira.
   */
  esperaPelasImagensMs: 1500,
  /** Nunca fica mais do que isto à frente, a contar de quando aparece. */
  tetoMs: 4000,
  /** A app por baixo assenta no lugar, e acaba já depois de estar à vista. */
  assentarMs: 600,
} as const;

/** O fundo. É a cor pintada na `lente.webp`: outra dava uma emenda à volta do vazio. */
export const FUNDO_DA_ABERTURA = '#060608';

/** O logo, medido no `logo_windows.png` (o `--verificar` do gerador confere). */
export const LOGO = {
  raioPx: 362,
  meioXPx: 625.53,
  meioYPx: 620.12,
  /** O centro de cada disco, para cada lado do meio. */
  disco: 0.495,
  /** Os círculos que cortam cada crescente. O vazio é o que está dentro dos dois. */
  corteEx: 0.5123, corteEy: 0.0104, corteEr: 0.9642,
  corteDx: -0.5108, corteDy: 0.0077, corteDr: 0.964,
} as const;

/** A luz com que a entrada acaba. Está também pintada no `logo.webp`, que toma o lugar das peças. */
export const LUZ_NO_FIM = { lequeE: 0.62, lequeD: -0.78, lequeNoFim: 0.41, fioAngulo: -0.95, fioNoFim: 0.55 } as const;

/** O tamanho de cada imagem, em `u`. */
export const TAMANHOS = {
  metal: [3.06, 2.06],
  leque: [2.02, 2.02],
  fio: [2.08, 2.08],
  arco: [4, 4],
  anel: [2.2, 2.2],
  coroa: [4, 4],
  semente: [2.6, 2.6],
  halo: [7, 7],
  logo: [3.06, 2.06],
  lente: [1, 1.8],
} as const;
export type ImagemDaAbertura = keyof typeof TAMANHOS;

/** Os quadros de uma peça. `t` vai de 0 a 1 na duração; o que falta fica como está em repouso. */
export type Quadros = {
  t: number[];
  /** Deslocação, em pontos. */
  x?: number[]; y?: number[];
  escala?: number[];
  /** Só na largura, a multiplicar pela `escala`. */
  escalaX?: number[];
  /** Em radianos, no sentido dos ponteiros. */
  rodar?: number[];
  opacidade?: number[];
};

export type Peca = {
  /** Uma das duas, ou nenhuma (um grupo). */
  imagem?: ImagemDaAbertura;
  cheia?: boolean;
  redonda?: boolean;
  espelho?: boolean;
  /** O centro, a contar do centro de quem a tem, e o tamanho. Em pontos. */
  x: number; y: number; largura: number; altura: number;
  corta?: boolean;
  filhos?: Peca[];
  entrada?: Quadros;
  saida?: Quadros;
};

export type Guiao = {
  entradaMs: number;
  saidaMs: number;
  desvanecerMs: number;
  peca: Peca;
  /** Com menos movimento: só o logo, parado. */
  parado: Peca;
  /** A app por baixo, durante a saída pelo vazio. */
  assentarMs: number;
  assentar: Quadros;
};

// ---------------------------------------------------------------- contas
const lim = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const suave = (a: number, b: number, x: number) => { const t = lim((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** O `cubic-bezier` do CSS. Corre no arranque: 16 bisseções chegam (erro < 0,00002 no tempo). */
function curva(x1: number, y1: number, x2: number, y2: number) {
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let a = 0, b = 1, s = t;
    for (let i = 0; i < 16; i++) {
      const v = 1 - s;
      if (3 * v * v * s * x1 + 3 * v * s * s * x2 + s * s * s < t) a = s; else b = s;
      s = (a + b) / 2;
    }
    const v = 1 - s;
    return 3 * v * v * s * y1 + 3 * v * s * s * y2 + s * s * s;
  };
}
const ASSENTA = curva(0.16, 1, 0.3, 1);
/** Arranque lento (vê-se o anel a abrir) e assentar longo. */
const ABRIR = curva(0.6, 0, 0.12, 1);
const CORRER = curva(0.45, 0, 0.55, 1);
const IDA = curva(0.5, 0, 0.5, 1);
const POUSA = curva(0.2, 0.8, 0.2, 1);

const arredondar = (v: number) => Math.round(v * 1e4) / 1e4;

/** O lado do quadrado do logo no ecrã (236 pt num iPhone de 393; no PC, 320 px). */
export const ladoDaAbertura = (largura: number, altura: number) => Math.min(320, Math.round(Math.min(largura, altura) * 0.6));
/** Um raio, em pontos: o logo ocupa 2/3 do lado e tem 2,99 raios de largura. */
export const raioDaAbertura = (largura: number, altura: number) => (ladoDaAbertura(largura, altura) * 2) / 3 / 2.99;

const CORTES = [[LOGO.corteEx, LOGO.corteEy, LOGO.corteEr], [LOGO.corteDx, LOGO.corteDy, LOGO.corteDr]] as const;

/**
 * Quanto o logo cresce para o vazio passar os quatro cantos do ecrã. O vazio é uma lente, que afunila
 * nas pontas: os cantos são os últimos a abrir, e é por eles que se mede.
 */
export function escalaParaAbrir(largura: number, altura: number, u: number): number {
  if (!(largura > 0) || !(altura > 0) || !(u > 0)) return 1;
  let precisa = 1;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const x = (sx * largura) / 2 / u, y = (sy * altura) / 2 / u, n = x * x + y * y;
      for (const [kx, ky, r] of CORTES) {
        const p = x * kx + y * ky;
        precisa = Math.max(precisa, n / (p + Math.sqrt(p * p - n * (kx * kx + ky * ky - r * r))));
      }
    }
  }
  return precisa * 1.04;
}

/** O fim dos quadros da entrada: depois do teto, para a luz nunca parar à espera da rede. */
const ENTRADA_MS = ABERTURA.tetoMs + 2000;

/** Os instantes da entrada (s): 120 por segundo enquanto abre, 8 com a luz só a andar devagar. */
const ABRE_S = ABERTURA.animacaoMs / 1000;
const A_ABRIR = Math.round(ABRE_S * 120) + 1;
const INSTANTES: number[] = [];
for (let i = 0; i < A_ABRIR; i++) INSTANTES.push(i / 120);
for (let s = ABRE_S + 0.125; s < ENTRADA_MS / 1000 + 0.01; s += 0.125) INSTANTES.push(s);

/**
 * O guião foi desenhado para um segundo, e o último terço quase não se mexe. Aqui comprime-se: a luz e
 * os discos andam pouco mais depressa (1,25x ao começar), e é o fim, já parado, que encurta mais.
 */
const noGuiao = (s: number) => { const x = lim(s / ABRE_S); return x * (0.75 + 0.25 * x); };

/**
 * As peças para um ecrã deste tamanho. `pequeno` é o iPhone, onde a app assenta de mais longe.
 *
 * Cada crescente é uma imagem do metal dentro de metade do ecrã, com um disco da cor do fundo por cima
 * a fazer o corte: assim não são precisas máscaras, que o telemóvel teria de desenhar à parte.
 */
export function guiaoDaAbertura(largura: number, altura: number, pequeno: boolean): Guiao {
  const u = raioDaAbertura(largura, altura);
  const D = LOGO.disco;

  // --- a entrada
  const fim = INSTANTES[INSTANTES.length - 1];
  const te = INSTANTES.map((t) => Math.round((t / fim) * 1e6) / 1e6);
  // O que não é luz fica quieto com o logo feito: não leva os quadros da espera.
  const tq = [...te.slice(0, A_ABRIR), 1];
  const v = INSTANTES.map((s) => {
    const t = noGuiao(s);
    const p = ABRIR((t - 0.24) / 0.62);
    const g = ASSENTA((t - 0.26) / 0.74);
    // Com a rede lenta o logo fica quieto e é a luz que continua a andar.
    const k = Math.max(0, s - ABRE_S), a = 1 - Math.exp(-k * 1.3);
    const metal = suave(0.22, 0.3, t);
    return {
      p,
      raio: mix(1.012, 1, p),
      cena: 1 + 0.13 * (1 - ASSENTA(t)),
      eixo: ((24 * Math.PI) / 180) * (1 - p),
      semente: suave(0, 0.07, t) * (1 - suave(0.1, 0.46, t)),
      arco: Math.min(Math.PI, 3.6 * CORRER(t / 0.44) + 0.06),
      arcoLuz: suave(0, 0.05, t) * (1 - suave(0.33, 0.44, t)),
      anel: suave(0.27, 0.36, t) * (1 - suave(0.4, 0.9, t)),
      halo: 0.05 * suave(0.1, 0.5, t),
      metal,
      leque: metal * Math.min(1, suave(0.26, 0.5, t) * mix(1, LUZ_NO_FIM.lequeNoFim, suave(0.7, 1, t)) + 0.22 * a),
      lequeE: mix(2.9, LUZ_NO_FIM.lequeE, g) + a * 0.55 * Math.sin(k * 1.25),
      lequeD: mix(-2.3, LUZ_NO_FIM.lequeD, g) + a * 0.55 * Math.sin(k * 1.25 + 0.7),
      fio: metal * Math.min(1, 0.8 * (LUZ_NO_FIM.fioNoFim + 0.9 * suave(0.3, 0.5, t) * (1 - suave(0.6, 1, t)) + 0.6 * a)),
      fioAngulo: mix(-2.2, LUZ_NO_FIM.fioAngulo, g) + a * k * 1.9,
      // A aresta de dentro só existe depois de os discos se separarem.
      dentro: suave(0.02, 0.15, p),
    };
  });
  type Valores = (typeof v)[number];
  const serie = (f: (e: Valores) => number) => v.map((e) => arredondar(f(e)));
  const quieta = (f: (e: Valores) => number) => {
    const s = v.slice(0, A_ABRIR).map((e) => arredondar(f(e)));
    return [...s, s[s.length - 1]];
  };

  const metade = (lado: 1 | -1): Peca => {
    const [kx, ky, kr] = lado < 0 ? CORTES[0] : CORTES[1];
    // Metade do ecrã, a contar do eixo. Os filhos medem-se do centro dela.
    const w = 2 * Math.round(1.2 * u), h = 2 * Math.round(2.6 * u), x = (-lado * w) / 2;
    const peca = (imagem: ImagemDaAbertura, entrada: Quadros, espelho?: boolean): Peca => ({
      imagem, espelho, x, y: 0, largura: TAMANHOS[imagem][0] * u, altura: TAMANHOS[imagem][1] * u, entrada,
    });
    const doDisco = (e: Valores) => lado * D * e.p * u, doCorteX = (e: Valores) => kx * e.p * u, doCorteY = (e: Valores) => ky * e.p * u;
    const corte = (e: Valores) => mix(1.012, kr, e.p);
    return {
      x: (lado * w) / 2, y: 0, largura: w, altura: h, corta: true,
      filhos: [
        peca('metal', { t: tq, x: quieta((e) => -lado * D * (1 - e.p) * u), opacidade: quieta((e) => e.metal) }),
        peca('leque', { t: te, x: serie(doDisco), rodar: serie((e) => (lado < 0 ? e.lequeE : e.lequeD)), opacidade: serie((e) => e.leque) }),
        peca('fio', { t: te, x: serie(doDisco), rodar: serie((e) => e.fioAngulo), opacidade: serie((e) => e.fio) }),
        {
          cheia: true, redonda: true, x, y: 0, largura: 2 * u, altura: 2 * u,
          entrada: { t: tq, x: quieta(doCorteX), y: quieta(doCorteY), escala: quieta(corte) },
        },
        // Esta aresta tem o metal do lado de fora: a linha, que está um nada para dentro do raio 1, sai um nada.
        peca('fio', {
          t: te, x: serie(doCorteX), y: serie(doCorteY), escala: serie((e) => corte(e) + 0.0126),
          rodar: serie((e) => e.fioAngulo + Math.PI), opacidade: serie((e) => e.fio * e.dentro),
        }),
        peca('arco', { t: tq, x: quieta(doDisco), rodar: quieta((e) => lado * e.arco), opacidade: quieta((e) => e.arcoLuz) }, lado < 0),
        peca('anel', { t: tq, x: quieta(doDisco), opacidade: quieta((e) => e.anel) }),
      ],
    };
  };

  // --- a saída
  const N = 27;
  const ts = Array.from({ length: N + 1 }, (_, i) => arredondar(i / N));
  const naSaida = (f: (e: number) => number) => ts.map((e) => arredondar(f(e)));
  // Cresce em proporção, e não a direito: assim a velocidade parece sempre a mesma.
  const ate = Math.log(escalaParaAbrir(largura, altura, u));
  const imagem = (nome: ImagemDaAbertura, entrada?: Quadros, saida?: Quadros, y = 0): Peca => ({
    imagem: nome, x: 0, y, largura: TAMANHOS[nome][0] * u, altura: TAMANHOS[nome][1] * u, entrada, saida,
  });
  // O fundo à volta da lente, que cresce com ela. Entra um pouco por cima, para não haver costura.
  const fora = Math.max(largura, altura) * 1.2, costura = 0.02 * u;
  const lx = (TAMANHOS.lente[0] / 2) * u - costura, ly = (TAMANHOS.lente[1] / 2) * u - costura;
  // Os grupos têm medidas inteiras e pares: no PC, meio pixel de um arrastava os que lá estão dentro.
  const ecra = { x: 0, y: 0, largura: 2 * Math.ceil(largura / 2), altura: 2 * Math.ceil(altura / 2) };
  const tira = (x: number, y: number, w: number, h: number): Peca => ({ cheia: true, x, y, largura: w, altura: h });

  return {
    entradaMs: ENTRADA_MS,
    saidaMs: ABERTURA.saidaMs,
    desvanecerMs: ABERTURA.desvanecerMs,
    parado: imagem('logo', { t: [0, 160 / ENTRADA_MS, 1], opacidade: [0, 1, 1] }),
    peca: {
      ...ecra,
      saida: { t: ts, escala: naSaida((e) => Math.exp(ate * IDA(e))) },
      filhos: [
        tira(0, -ly - fora / 2, 2 * fora, fora), tira(0, ly + fora / 2, 2 * fora, fora),
        tira(-lx - fora / 2, 0, fora, 2 * ly + 2), tira(lx + fora / 2, 0, fora, 2 * ly + 2),
        imagem('lente'),
        // Tapa o vazio enquanto a app não pode aparecer.
        { cheia: true, x: 0, y: 0, largura: 2 * largura, altura: 2 * altura, saida: { t: ts, opacidade: naSaida((e) => 1 - suave(0, 0.22, e)) } },
        // O logo inteiro acende-se por cima das peças, igual a elas, e só depois elas saem.
        {
          ...ecra, saida: { t: ts, opacidade: naSaida((e) => 1 - suave(0.1, 0.24, e)) },
          filhos: [{
            ...ecra,
            entrada: { t: tq, escala: quieta((e) => e.cena), rodar: quieta((e) => e.eixo) },
            filhos: [
              // Atrás dos discos e inteira: cortada ao meio com eles, via-se a emenda. Alarga enquanto se separam.
              imagem('coroa', { t: tq, escalaX: quieta((e) => 1 + D * e.p), opacidade: quieta((e) => e.anel) }),
              metade(-1), metade(1), imagem('semente', { t: tq, opacidade: quieta((e) => e.semente) }, undefined, -u),
            ],
          }],
        },
        imagem('logo', { t: [0, 1], opacidade: [0, 0] }, { t: ts, opacidade: naSaida((e) => suave(0, 0.1, e)) }),
        imagem('halo', { t: tq, opacidade: quieta((e) => e.halo) }, { t: ts, opacidade: naSaida((e) => 0.05 * (1 - e)) }),
      ],
    },
    assentarMs: ABERTURA.assentarMs,
    assentar: (() => {
      const t = Array.from({ length: 41 }, (_, i) => arredondar(i / 40));
      const de = pequeno ? 0.93 : 0.955, s = ABERTURA.assentarMs / 1000;
      return { t, escala: t.map((e) => arredondar(mix(de, 1, POUSA((e * s - 0.04) / (s - 0.04))))) };
    })(),
  };
}

/** A que altura da entrada o vazio já está formado: antes disso um toque desvanece, sem ampliar. */
export const VAZIO_FEITO_MS = 530;

/** Como sair: pelo vazio, ou só a desvanecer. `ha` são os ms desde que começou (`null`: não começou). */
export function comoSair(ha: number | null, reduzido: boolean): 'vazio' | 'desvanecer' {
  return !reduzido && ha != null && ha >= VAZIO_FEITO_MS ? 'vazio' : 'desvanecer';
}
