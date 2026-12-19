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
 * A pose da caixa com a "3D cover" ligada, em graus: de frente, e o canto do lado do
 * rato cai para trás, a mostrar as laterais do lado de lá ("quando existe essa
 * inclinação deve ser possível ver as bordas por trás", 9/12). `ry`/`rx` são quanto o
 * rato inclina no máximo.
 *
 * Com ela desligada a capa é plana, sem inclinar (o João, 10/12: "sem a 3D cover não
 * deve haver 3D nenhum"). Até aqui era ao contrário: desligada fazia isto, e ligada
 * ficava virada para o texto (essa pose saiu).
 *
 * 7° e 5,6° (19/12, o João: "a capa mexe demasiado com o rato, quero um movimento
 * muito mas muito mais subtil"; na docs/discover-capa-subtil-maquete.html pediu 7°).
 * Eram 18° e 14°; o de cima e baixo fica na proporção dos níveis da maquete (0,8).
 */
export const POSE_DA_CAIXA = { ry: 7, rx: 5.6 } as const;

/**
 * Quanto do caminho até à pose do rato a caixa anda num fotograma a 60 fps (o da
 * maquete): chega lá devagar, e um puxão do rato não a sacode.
 */
export const SUAVIDADE_DA_CAIXA = 0.06;

/**
 * Um passo da caixa (em `dx`/`dy`, de -1 a 1) até ao rato, passados `dt` segundos:
 * o mesmo andamento a 60, 120 ou 144 Hz. Perto do fim, chega (o ciclo pára).
 */
export function passoDaCaixa(atual: number, alvo: number, dt: number): number {
  const k = 1 - Math.pow(1 - SUAVIDADE_DA_CAIXA, Math.max(0, dt) * 60);
  const novo = atual + (alvo - atual) * k;
  return Math.abs(alvo - novo) < 0.001 ? alvo : novo;
}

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
 * Sem a 3D cover, nenhuma.
 */
export function inclinacaoDaCaixa(capa3D: boolean, dx: number, dy: number): { rotateY: number; rotateX: number } {
  if (!capa3D) return { rotateY: 0, rotateX: 0 };
  // `+ 0` tira o -0 (o rato ao meio dá 0, e não -0).
  return { rotateY: limitar(dx) * POSE_DA_CAIXA.ry + 0, rotateX: -limitar(dy) * POSE_DA_CAIXA.rx + 0 };
}

/** O transform da caixa, com o rato onde está (`dx`/`dy` de `ratoNaCaixa`). */
export function transformDaCaixa(capa3D: boolean, dx: number, dy: number): string {
  const r = inclinacaoDaCaixa(capa3D, dx, dy);
  return `rotateY(${r.rotateY.toFixed(2)}deg) rotateX(${r.rotateX.toFixed(2)}deg)`;
}

/** A coluna do texto ao lado da capa (a A · Capa grande de `docs/discover-pc-melhor-maquete.html`). */
export const LARGURA_DO_TEXTO = 380;
/** O espaço entre a capa e o texto, e as margens da cena (à direita, as setas). */
export const CENA_DO_DISCOVER = { espaco: 52, esquerda: 40, direita: 120 } as const;

/**
 * O lado da capa (10/12, a A · Capa grande: "a capa está pequena"): quase a altura toda
 * do corpo, e 55 % da largura que sobra; nunca tanto que empurre o texto e as setas
 * para fora. Pelo menos 220 px.
 */
export function ladoDaCapa(largura: number, altura: number): number {
  const pelaAltura = altura - 64;
  const pelaLargura = (largura - 170) * 0.55;
  const comOTexto = largura - CENA_DO_DISCOVER.esquerda - CENA_DO_DISCOVER.espaco - LARGURA_DO_TEXTO - 80;
  return Math.round(Math.max(220, Math.min(pelaAltura, pelaLargura, comOTexto)));
}

/** O tamanho do nome na coluna de 380 px: 42, e 34 acima de 22 letras (a maquete); os muito longos, menos. */
export function letraDoNome(titulo: string): number {
  const n = [...titulo].length;
  return n <= 22 ? 42 : n <= 40 ? 34 : n <= 60 ? 28 : 24;
}

/**
 * A rodar depressa não toca nada a meio (a maquete: "só a carta em que se pára"):
 * a pré-escuta da carta à frente começa depois disto parada nela.
 */
export const ESPERA_DA_CARTA_MS = 400;

/**
 * Parada à frente isto, a carta fica pronta para o Play song (10/12: demorava 5 a 6 s):
 * o motor resolve-a e adianta o 1.º bocado, como com o rato parado numa linha. Mais do
 * que a espera da pré-escuta, para quem passa as cartas não pedir nada.
 */
export const ADIANTAR_A_CARTA_MS = 1200;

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
