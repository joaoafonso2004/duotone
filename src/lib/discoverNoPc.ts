/**
 * As contas do Discover do PC (9/12, a A · Palco de `docs/discover-pc-maquete.html`,
 * escolhida pelo João): uma música de cada vez, em grande, com a capa em caixa.
 *
 * Puro e sem imports: testa-se em Node (`scripts/test-discover-pc.ts`), e quem o usa
 * é a página (`desktop/paginas/DescobrirPage.web.tsx`) e a caixa (`desktop/CaixaDaCapa.web.tsx`).
 */

/**
 * A espessura da caixa, em lados da capa. No Now Playing é 7,8 % (`CAPA_FLUTUANTE`),
 * mas lá a capa está de lado; de frente, com 7,8 %, as laterais mal se viam ao
 * inclinar (9/12, a maquete).
 */
export const ESPESSURA_DA_CAIXA = 0.1;

/**
 * A pose da caixa, em graus (o João, 9/12: "se o utilizador tiver o 3D ativado, então
 * fica dessa maneira que mandaste. Se estiver desligado, fica [...] da visão central").
 * - `frente` (a "3D cover" desligada, a de origem): de frente. O canto do lado do rato
 *   cai para trás e, com a inclinação, vêem-se as laterais do lado de lá ("quando
 *   existe essa inclinação deve ser possível ver as bordas por trás").
 * - `virada` (a "3D cover" ligada): virada para o texto mesmo parada, a mostrar a
 *   lateral da esquerda e a de baixo, sem a pose de lado do Now Playing.
 * `y`/`x` são o repouso; `ry`/`rx`, quanto o rato soma no máximo.
 */
export const POSE_DA_CAIXA = {
  frente: { y: 0, x: 0, ry: 18, rx: 14 },
  virada: { y: 22, x: 13, ry: 10, rx: 8 },
} as const;

/** A que distância do centro da capa (px) o rato inclina a caixa por inteiro. */
export const ALCANCE_DO_RATO = { x: 400, y: 280 } as const;

/** Em lados: a perspetiva da caixa, a do Now Playing (`CAPA_FLUTUANTE.perspectiva`). */
export const PERSPETIVA_DA_CAIXA = 6.3;

const limitar = (v: number) => Math.max(-1, Math.min(1, v));

/** Onde está o rato em relação ao centro da capa, de -1 a 1 em cada eixo. */
export function ratoNaCaixa(rato: { x: number; y: number }, centro: { x: number; y: number }): { dx: number; dy: number } {
  return { dx: limitar((rato.x - centro.x) / ALCANCE_DO_RATO.x), dy: limitar((rato.y - centro.y) / ALCANCE_DO_RATO.y) };
}

/**
 * A rotação da caixa. Com o rato à direita, o lado direito vai para trás (`rotateY`
 * positivo); em baixo, o de baixo (`rotateX` negativo): o canto do lado do rato cai.
 */
export function inclinacaoDaCaixa(capa3D: boolean, dx: number, dy: number): { rotateY: number; rotateX: number } {
  const p = capa3D ? POSE_DA_CAIXA.virada : POSE_DA_CAIXA.frente;
  // `+ 0` tira o -0 (o rato ao meio de uma caixa de frente dá 0, e não -0).
  return { rotateY: p.y + limitar(dx) * p.ry + 0, rotateX: p.x - limitar(dy) * p.rx + 0 };
}

/** O transform da caixa, com o rato onde está (`dx`/`dy` de `ratoNaCaixa`). */
export function transformDaCaixa(capa3D: boolean, dx: number, dy: number): string {
  const r = inclinacaoDaCaixa(capa3D, dx, dy);
  return `rotateY(${r.rotateY.toFixed(2)}deg) rotateX(${r.rotateX.toFixed(2)}deg)`;
}

/**
 * O lado da capa: cabe na altura do corpo (com o espaço do texto por baixo do título
 * a contar pela altura) e em ~40 % da largura, entre 220 e 400 px.
 */
export function ladoDaCapa(largura: number, altura: number): number {
  const pelaAltura = altura - 120;
  const pelaLargura = (largura - 64 - 112 - 46) * 0.45;
  return Math.round(Math.max(220, Math.min(400, pelaAltura, pelaLargura)));
}

/** O tamanho do nome, para caber em duas linhas na coluna da direita (até ~480 px). */
export function letraDoNome(titulo: string): number {
  const n = [...titulo].length;
  return n <= 24 ? 40 : n <= 44 ? 36 : n <= 60 ? 30 : 26;
}

/** A linha que se canta e até quatro das seguintes, apagadas (as da A1 do iPhone). */
export const LINHAS_QUE_VEM = 4;

/**
 * A rodar depressa não toca nada a meio (a maquete: "só a carta em que se pára"):
 * a pré-escuta da carta à frente começa depois disto parada nela.
 */
export const ESPERA_DA_CARTA_MS = 400;

/**
 * Quanto o Discover tem de ficar à frente antes de tocar (o `ASSENTAR_MS` do iPhone é
 * 900, para passar por ele a deslizar entre separadores; no PC chega-se por um clique).
 */
export const ASSENTAR_NO_PC_MS = 400;

/** A roda do rato: uma música por gesto (um gesto do trackpad são dezenas de eventos). */
export const RODA_MS = 480;
/** Abaixo disto, a roda não conta (o fim de um gesto de inércia). */
export const RODA_MINIMA = 4;

/** Para onde vai a roda: 1 a seguinte, -1 a anterior, 0 nada. */
export function passoDaRoda(dx: number, dy: number): 1 | -1 | 0 {
  if (Math.abs(dx) + Math.abs(dy) < RODA_MINIMA) return 0;
  const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
  return d > 0 ? 1 : -1;
}

/** O véu da sala no Discover: um pouco mais escura do que no topo da Home, para a letra se ler. */
export const VEU_DO_DISCOVER = 0.2;

export type AcaoDoDiscover = 'seguinte' | 'anterior' | 'calar' | 'inteira' | 'guardar' | 'fila';

export type TeclaNoDiscover = {
  key: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  repetida: boolean;
  /** O foco num campo de texto (a paleta, um diálogo): as teclas são de quem escreve. */
  editavel: boolean;
  /** O foco num botão, numa ficha ou numa ligação: o Enter é dele. */
  emBotao: boolean;
  /** Um diálogo ou um menu abertos: as teclas são deles. */
  comDialogo: boolean;
  /** A carta à frente tem uma música com refrão (sem ela, o Espaço volta a ser tocar e pausar). */
  comRefrao: boolean;
};

/**
 * As teclas do Discover (a maquete): ↑ ↓ passam de música, o Espaço cala (ou volta a
 * tocar) a pré-escuta, o Enter toca a música inteira, o L guarda e o Q põe na fila.
 * As setas para os lados ficam com a janela (recuar e avançar 10 s na música que toca),
 * e com Ctrl, Alt ou a tecla Windows nada é do Discover (o Ctrl+L continua a gostar da
 * que toca).
 */
export function acaoDoDiscover(t: TeclaNoDiscover): AcaoDoDiscover | null {
  if (t.editavel || t.comDialogo) return null;
  if (t.ctrl || t.alt || t.meta || t.shift) return null;
  if (t.key === 'ArrowDown') return 'seguinte';
  if (t.key === 'ArrowUp') return 'anterior';
  if (t.key === ' ' || t.key === 'Spacebar') return t.comRefrao && !t.repetida ? 'calar' : null;
  if (t.repetida) return null;
  if (t.key === 'Enter') return t.emBotao ? null : 'inteira';
  const letra = t.key.length === 1 ? t.key.toLowerCase() : '';
  if (letra === 'l') return 'guardar';
  if (letra === 'q') return 'fila';
  return null;
}
