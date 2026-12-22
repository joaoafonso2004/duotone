/**
 * O metal dos plays (22/12, `docs/metal-dos-botoes-maquete.html`). O João: "nao parece
 * metal de todo, gosto do efeito da luz a mudar de sitio quando se clica mas o cinzento
 * em si nao parece metalico". Três metais à escolha; o alumínio é o de origem.
 *
 * O desenho é um só, píxel a píxel, para as duas plataformas:
 *  - o PC pinta-o num canvas, à resolução do ecrã (`desktop/metalDoPc.web.ts`);
 *  - o iPhone leva-o em PNG, feitos por esta função (`scripts/gerar-metal.mjs`; o
 *    `test-metal.ts` falha se os PNG não forem os que ela desenha hoje).
 *
 * Cada botão tem duas camadas: o CORPO (o metal, os riscos do torno e o bisel polido),
 * que nunca se mexe, e a LUZ (branco onde acende, preto onde apaga), que roda no disco e
 * corre na pílula quando se carrega. Os riscos são círculos, por isso a luz roda por cima
 * deles sem os arrastar.
 *
 * O que faz ler metal e não plástico: o contraste, a luz desfiada pelos riscos (cada um
 * reflete num ângulo um pouco diferente) e a aresta, que apanha a luz ao contrário da face.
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
    cor: '#15161b', gravado: 'rgba(255,255,255,0.45)', contagem: 'rgba(20,20,24,0.66)',
    polido: ['rgba(255,255,255,0.62)', 'rgba(255,255,255,0.42)', 'rgba(255,255,255,0.28)'], fundo: '#9b9da3',
  },
  aco: {
    cor: '#15161b', gravado: 'rgba(255,255,255,0.45)', contagem: 'rgba(20,20,24,0.66)',
    polido: ['rgba(255,255,255,0.62)', 'rgba(255,255,255,0.46)', 'rgba(255,255,255,0.34)'], fundo: '#a5a7ac',
  },
  titanio: {
    cor: '#f1f2f6', gravado: 'rgba(0,0,0,0.7)', contagem: 'rgba(241,242,246,0.86)',
    polido: ['rgba(255,255,255,0.2)', 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0.09)'], fundo: '#3a3b42',
  },
};

/** O bisel da pílula, de cima para baixo (na pílula é um degradê à volta, no disco vai no corpo). */
export const BISEL_DA_PILULA: Record<Metal, readonly [string, string, string, string]> = {
  aluminio: ['#fafbfd', '#8e9097', '#4c4e55', '#8b8d94'],
  aco: ['#ffffff', '#85878e', '#3f4148', '#92949b'],
  titanio: ['#c9ccd6', '#4b4d55', '#1d1e23', '#565861'],
};
export const PARAGENS_DO_BISEL = [0, 0.34, 0.74, 1] as const;
/** A largura do bisel da pílula, em pontos. */
export const LARGURA_DO_BISEL = 2;

/** Um leque de luz: o ângulo (0° à direita, no sentido dos ponteiros), a largura e a força. */
type Leque = readonly [number, number, number];
type Receita = {
  /** O tom da face e quanto a luz a muda. */
  base: number; ganho: number;
  /** O contraste dos riscos, e quantos graus cada um desvia a luz. */
  risco: number; desfia: number;
  claro: readonly [number, number, number]; escuro: readonly [number, number, number];
  leques: readonly Leque[]; media: number;
  /** O bisel: a parte do raio, e o mínimo em pontos (nos discos pequenos). */
  bisel: number; biselMinimo: number; luzDoBisel: number;
  /** Os tons da pílula. */
  pilula: number; quedaDaPilula: number; ganhoDaPilula: number;
  espelho?: boolean;
};
const RECEITAS: Record<Metal, Receita> = {
  aluminio: {
    base: 0.66, ganho: 0.6, risco: 0.1, desfia: 3.2, claro: [250, 251, 253], escuro: [26, 27, 32],
    leques: [[-52, 25, 1], [128, 29, 0.84], [-4, 11, 0.26], [178, 13, 0.24]], media: 0.33,
    bisel: 0.085, biselMinimo: 2.1, luzDoBisel: 1, pilula: 0.66, quedaDaPilula: 0.15, ganhoDaPilula: 0.4,
  },
  // Um espelho côncavo: um horizonte curvo e nítido, e a luz só a acender.
  aco: {
    base: 0.34, ganho: 0.55, risco: 0.02, desfia: 0.8, claro: [252, 253, 255], escuro: [12, 13, 17],
    leques: [[-50, 26, 0.95], [130, 24, 0.7]], media: 0.04,
    bisel: 0.075, biselMinimo: 1.9, luzDoBisel: 1, pilula: 0.6, quedaDaPilula: 0, ganhoDaPilula: 0.4, espelho: true,
  },
  titanio: {
    base: 0.19, ganho: 0.5, risco: 0.1, desfia: 3.4, claro: [214, 218, 228], escuro: [10, 11, 14],
    leques: [[-52, 24, 1], [128, 28, 0.76], [-4, 11, 0.24], [178, 13, 0.2]], media: 0.27,
    bisel: 0.07, biselMinimo: 1.8, luzDoBisel: 0.86, pilula: 0.15, quedaDaPilula: 0.06, ganhoDaPilula: 0.24,
  },
};

const lim = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
/** Um degrau macio de `a` a `b`. */
const degrau = (a: number, b: number, x: number) => { const t = lim((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const sino = (d: number, largura: number) => Math.exp(-((d / largura) ** 2));
/** A diferença entre dois ângulos, entre -180 e 180. */
const entre = (a: number, b: number) => { const d = (a - b) % 360; return d > 180 ? d - 360 : d < -180 ? d + 360 : d; };
/** Um ruído que se repete igual em todo o lado (contas inteiras, sem o `Math.sin`, que varia com o motor). */
function acaso(n: number, semente: number): number {
  let h = Math.imul(n | 0, 374761393) ^ Math.imul(semente | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function ruido(x: number, semente: number): number {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return acaso(i, semente) * (1 - u) + acaso(i + 1, semente) * u;
}
/** Os riscos a uma distância `p` (em pontos), de -1 a 1: finos, médios e largos. */
const riscos = (p: number) => (ruido(p * 1.55, 1) - 0.5) * 0.9 + (ruido(p * 0.8, 2) - 0.5) * 0.8 + (ruido(p * 0.22, 3) - 0.5) * 0.5;

export type Pixeis = { largura: number; altura: number; dados: Uint8ClampedArray };
const folha = (largura: number, altura: number): Pixeis => ({ largura, altura, dados: new Uint8ClampedArray(largura * altura * 4) });

function porCorpo(p: Pixeis, i: number, r: Receita, tom: number, alfa: number): void {
  const t = lim(tom);
  for (let c = 0; c < 3; c++) p.dados[i + c] = r.escuro[c]! + (r.claro[c]! - r.escuro[c]!) * t;
  p.dados[i + 3] = 255 * alfa;
}
/** A luz como tinta: quanto falta de `tom` para o branco (acender) ou para o preto (apagar). */
function porLuz(p: Pixeis, i: number, muda: number, tom: number, alfa: number): void {
  const acende = muda > 0;
  const forca = acende ? muda / Math.max(0.05, 1 - tom) : -muda / Math.max(0.05, tom);
  p.dados[i] = p.dados[i + 1] = p.dados[i + 2] = acende ? 255 : 0;
  p.dados[i + 3] = 255 * lim(forca) * alfa;
}

/** O disco de `lado` pontos, a `escala` píxeis por ponto. */
export function pintarDisco(metal: Metal, lado: number, escala: number): { corpo: Pixeis; luz: Pixeis } {
  const m = RECEITAS[metal];
  const n = Math.round(lado * escala), R = n / 2, raio = lado / 2;
  const corpo = folha(n, n), luz = folha(n, n);
  const bisel = Math.max(m.biselMinimo / raio, m.bisel), sulco = Math.max(0.9 / raio, 0.018) * 1.6;
  // Nos botões pequenos o metal acalma e clareia, para o símbolo se ler (o B perdia-o no horizonte).
  const calma = lim(0.45 + lado / 170, 0.6, 1), pequeno = 1 - degrau(34, 76, lado);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (x + 0.5 - R) / R, dy = (y + 0.5 - R) / R, r = Math.hypot(dx, dy);
      const alfa = lim((1 - r) * R + 0.5);
      if (alfa <= 0) continue;
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI, i = (y * n + x) * 4;
      let tom: number, muda: number;
      if (r > 1 - bisel) {
        // O bisel: polido e virado para fora, com a luz de cima e um eco em baixo.
        const t = (r - (1 - bisel)) / bisel;
        tom = 0.1 + 0.98 * sino(entre(ang, -92), 50) + 0.34 * sino(entre(ang, 90), 30)
          + 0.16 * sino(entre(ang, 178), 16) + 0.16 * sino(entre(ang, 2), 16);
        tom *= (0.62 + 0.38 * Math.sin(Math.PI * lim(t * 1.05))) * m.luzDoBisel;
        muda = 0.75 * sino(entre(ang, -52), 13) + 0.6 * sino(entre(ang, 128), 15);
      } else {
        const p = r * raio, g = riscos(p) * calma;
        const desvio = ((ruido(p * 1.5, 4) - 0.5) + (ruido(p * 0.45, 5) - 0.5) * 0.8) * m.desfia;
        let f = 0;
        for (const [a, l, k] of m.leques) f += k * sino(entre(ang + desvio, a), l);
        // Ao centro os riscos são quase um ponto e a luz junta-se toda; à borda a face curva.
        const queda = (0.25 + 0.75 * degrau(0.06, 0.5, r)) * (1 - 0.3 * degrau(0.7, 1 - bisel, r));
        if (m.espelho) {
          const h = dy + 0.3 * dx * dx - 0.1 + 0.05 * Math.sin(dx * 3);
          const ceu = 0.93 - (0.5 - 0.16 * pequeno) * degrau(-1, -0.02, h);
          const chao = 0.1 + 0.32 * pequeno + (0.62 - 0.2 * pequeno) * degrau(-0.02, 0.95, h) ** 1.25;
          tom = (ceu + (chao - ceu) * degrau(-0.022, 0.022, h)) * 0.92 + 0.02;
        } else {
          tom = m.base - 0.1 * dy * (metal === 'titanio' ? 0.6 : 1);
        }
        muda = (f - m.media) * m.ganho * queda;
        tom *= 1 + g * m.risco;
        muda *= 1 + g * m.risco * 3;
        // O sulco escuro entre a face e o bisel: é ele que os separa em duas peças.
        const s = degrau(1 - bisel - sulco, 1 - bisel, r);
        tom *= 1 - 0.72 * s;
        muda *= 1 - s;
      }
      porCorpo(corpo, i, m, tom, alfa);
      porLuz(luz, i, muda, lim(tom), alfa);
    }
  }
  return { corpo, luz };
}

/** O meio da pílula (sem o bisel): os riscos ao comprido. Estica-se à largura que for precisa. */
export function pintarFaceDaPilula(metal: Metal, largura: number, altura: number, escala: number): Pixeis {
  const m = RECEITAS[metal], n = Math.round(largura * escala), h = Math.round(altura * escala), p = folha(n, h);
  for (let y = 0; y < h; y++) {
    const Y = (y + 0.5) / escala, fy = (Y / altura) * 2 - 1, g = riscos(Y);
    let tom: number;
    if (m.espelho) {
      const k = fy - 0.34, ceu = 0.98 - 0.26 * degrau(-1.3, -0.05, k), chao = 0.42 + 0.34 * degrau(-0.02, 0.66, k);
      tom = ceu + (chao - ceu) * degrau(-0.1, 0.1, k);
    } else tom = m.pilula - m.quedaDaPilula * fy;
    // A sombra do bisel, logo por dentro dele.
    tom *= 1 - 0.5 * (1 - degrau(0, 1.3, Math.min(Y, altura - Y)));
    for (let x = 0; x < n; x++) {
      const X = (x + 0.5) / escala;
      porCorpo(p, (y * n + x) * 4, m, tom * (1 + g * m.risco * 0.8 + (ruido(X * 0.05 + Y * 3, 7) - 0.5) * m.risco * 0.4), 1);
    }
  }
  return p;
}

/** As bandas de luz da pílula, com o dobro da largura dela: ao carregar, correm para o lado. */
export const BANDAS_DA_PILULA: readonly Leque[] = [[0.12, 34, 0.9], [0.42, 30, 0.55], [0.6, 38, 0.85], [0.9, 30, 0.6]];
/** Quanto correm, na largura da pílula. */
export const CORRIDA_DA_PILULA = 0.9;
export function pintarLuzDaPilula(metal: Metal, largura: number, altura: number, escala: number): Pixeis {
  const m = RECEITAS[metal], L = largura * 2, n = Math.round(L * escala), h = Math.round(altura * escala), p = folha(n, h);
  for (let y = 0; y < h; y++) {
    const Y = (y + 0.5) / escala, g = riscos(Y), desvio = (ruido(Y * 1.5, 4) - 0.5) * m.desfia * 1.2;
    const queda = 1 - 0.6 * (1 - degrau(0, 1.6, Math.min(Y, altura - Y)));
    for (let x = 0; x < n; x++) {
      const X = (x + 0.5) / escala + Y * 0.55 + desvio;
      let f = 0;
      for (const [c, l, k] of BANDAS_DA_PILULA) f += k * sino(X - c * L, l * (largura / 135));
      porLuz(p, (y * n + x) * 4, (f - 0.36) * m.ganhoDaPilula * (1 + g * m.risco * 2) * queda, m.pilula, 1);
    }
  }
  return p;
}

/**
 * Os tamanhos em que o iPhone tem o disco, em pontos: os plays vão dos 32 (o mini) aos
 * 62 (o leitor). Cada um usa o desenho logo acima do seu, para quase não se escalar.
 */
export const LADOS_DO_DISCO = [34, 48, 62] as const;
export type LadoDoDisco = typeof LADOS_DO_DISCO[number];
export function ladoDoDesenho(lado: number): LadoDoDisco {
  return LADOS_DO_DISCO.find((l) => lado <= l) ?? 62;
}
/** A face e as bandas da pílula do iPhone, em pontos (a altura do meio, sem o bisel). */
export const PILULA_DO_IPHONE = { largura: 72, altura: 42 } as const;
