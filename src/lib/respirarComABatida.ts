/**
 * A capa pulsa com a batida (7/12, item 10 do PLANO-MELHORIAS-2026-11-25; refeita a
 * 9/12): a capa grande do leitor do iPhone dá uma pancada em cada bombo e fica
 * parada entre eles. Desligada de origem (pedido do João).
 *
 * **Porque foi refeita.** A de 7/12 seguia uma grelha prevista: o andamento e a
 * fase da análise do AutoMix, medidos só nos primeiros 40 s e nos últimos 45 s, e
 * no meio só se as duas janelas fechassem. Na maior parte das músicas o meio ficava
 * parado ou fora de fase, e a curva (pico aos 70 ms, de volta aos 440 ms, quatro
 * vezes por compasso) deixava a capa sempre a crescer e a encolher um nada. O João,
 * 9/12: "nem está a seguir a batida da música como na app do pc" e "parece que
 * desfoca a capa". Uma escala de 1-3 % que nunca pára lê-se como o foco a respirar.
 *
 * **Agora é o detetor do PC** (`desktop/glitch/beat.web.ts`), com o ficheiro
 * inteiro lido de antemão em vez do som ao vivo:
 *
 *  - os graves de cada quadro (o passa-baixo de 150 Hz do AutoMix, `ritmo.ts`), em
 *    RMS; o fluxo é só o que SUBIU de um quadro para o outro;
 *  - um bombo é um fluxo acima da média + 1,6 desvios do segundo ANTERIOR (o limiar
 *    adaptativo do PC: incluir o próprio ataque abafava os seguintes), com o som
 *    acima do chão;
 *  - 145 ms entre bombos, ou 72 ms para um ataque 24 % acima do limiar com a pancada
 *    anterior já a meio (os double kicks);
 *  - a força é a do PC: 0,82 a 1 consoante quanto passou do limiar.
 *
 * **A pancada é a do PC**: sobe num fotograma e esmorece numa exponencial de 85 ms
 * (`DECAIMENTO_S`), cortada a zero abaixo de 0,055. Entre bombos a escala é 1 exata,
 * e a capa fica nítida e quieta.
 *
 * O ciclo é nativo: um valor que anda no tempo da faixa (linear, à velocidade da
 * música), e a escala sai dele por interpolação sobre os bombos da faixa toda. Cada
 * volta são `VOLTA_S` segundos e a seguinte acerta-se pela posição.
 *
 * Puro: `scripts/test-respirar-com-a-batida.ts`.
 */
import { CHAO_DB, type EnergiasDaJanela } from './ritmo';

export type IntensidadeDoRespirar = 'nao' | 'leve' | 'subtil' | 'forte';

/** Um bombo: quando (segundos da faixa) e com que força (0,82 a 1, como no PC). */
export type Bombo = { t: number; forca: number };

/**
 * Quanto cresce um bombo com força 1. O `forte` é o teto do pulso do PC (2,8 %,
 * `glitchShaders.ts`); o `subtil` e o `leve` são os tempos fortes das variantes A e B
 * da maquete de 7/12, que o João quis no Customise.
 */
export const PICO: Record<Exclude<IntensidadeDoRespirar, 'nao'>, number> = {
  leve: 0.01,
  subtil: 0.016,
  forte: 0.028,
};

// --- o detetor (os números do PC) ----------------------------------------------
/** Quanto tempo a pancada demora a esmorecer: curto de propósito, é uma pancada e não uma respiração. */
export const DECAIMENTO_S = 0.085;
/** Abaixo disto a pancada é zero: a exponencial nunca chega lá, e a capa parecia tremer. */
export const CORTE = 0.055;
/** Onde a pancada chega ao corte, depois do pico. */
export const FIM_DA_PANCADA_S = DECAIMENTO_S * Math.log(1 / CORTE);
export const INTERVALO_NORMAL_S = 0.145;
export const INTERVALO_RAPIDO_S = 0.072;
/** O limiar adaptativo olha para o segundo anterior. */
const JANELA_S = 1;
/** Sem esta história não há média nem desvio com significado. */
const AQUECIMENTO_S = 0.4;
const DESVIOS = 1.6;
const FOLGA_DO_LIMIAR = 2e-4;
/** O chão absoluto do PC (RMS dos graves). */
const RMS_MINIMO = 0.008;
/** E o relativo: graves 20 dB abaixo do forte da música não são bombos (uma intro calma). */
const FRACAO_DO_CHAO = 0.1;

const rmsDe = (db: number) => (db <= CHAO_DB ? 0 : Math.sqrt(10 ** (db / 10)));

/** O RMS dos graves que serve de referência à música: o percentil 95. */
export function rmsDeReferencia(janelas: readonly Pick<EnergiasDaJanela, 'graves'>[]): number {
  const todos: number[] = [];
  for (const j of janelas) for (const db of j.graves) { const r = rmsDe(db); if (r > 0) todos.push(r); }
  if (!todos.length) return 0;
  todos.sort((a, b) => a - b);
  return todos[Math.min(todos.length - 1, Math.floor(todos.length * 0.95))]!;
}

/**
 * Os bombos de uma janela de energias, só os que caem em [`aPartirDeS`, `ateS`): o
 * resto da janela serve para o limiar e o filtro aquecerem (as janelas sobrepõem-se).
 */
export function bombosDasEnergias(
  e: EnergiasDaJanela,
  opcoes: { aPartirDeS?: number; ateS?: number; referencia?: number } = {},
): Bombo[] {
  const { aPartirDeS = -Infinity, ateS = Infinity, referencia = 0 } = opcoes;
  if (!(e.fps > 0)) return [];
  const rms = e.graves.map(rmsDe);
  const janela = Math.max(4, Math.round(JANELA_S * e.fps));
  const aquecimento = Math.round(AQUECIMENTO_S * e.fps);
  const chao = Math.max(RMS_MINIMO, referencia * FRACAO_DO_CHAO);
  const anel = new Array<number>(janela).fill(0);
  let cursor = 0, escritos = 0, soma = 0, somaQ = 0;
  let ultima = -Infinity, picoAmp = 0, picoT = -Infinity;
  const saida: Bombo[] = [];
  for (let i = 1; i < rms.length; i++) {
    const t = e.inicioS + i / e.fps;
    const fluxo = Math.max(0, rms[i]! - rms[i - 1]!);
    const media = escritos ? soma / escritos : 0;
    const desvio = escritos ? Math.sqrt(Math.max(0, somaQ / escritos - media * media)) : 0;
    const limiar = media + DESVIOS * desvio + FOLGA_DO_LIMIAR;
    const env = picoAmp * Math.exp(-Math.max(0, t - picoT) / DECAIMENTO_S);
    const pico = env < CORTE ? 0 : env;
    const desde = t - ultima;
    const rapido = desde > INTERVALO_RAPIDO_S && fluxo > limiar * 1.24 && pico < 0.55;
    if (escritos >= aquecimento && rms[i]! > chao && fluxo > limiar && (desde > INTERVALO_NORMAL_S || rapido)) {
      const excesso = Math.min(1, (fluxo - limiar) / (limiar + 1e-6));
      picoAmp = Math.max(pico, 0.82 + 0.18 * excesso);
      picoT = t;
      ultima = t;
      if (t >= aPartirDeS && t < ateS) saida.push({ t: Math.round(t * 1000) / 1000, forca: Math.round(picoAmp * 1000) / 1000 });
    }
    // Só depois da decisão é que o fluxo atual entra na história.
    const sai = anel[cursor]!;
    if (escritos === janela) { soma -= sai; somaQ -= sai * sai; } else escritos++;
    anel[cursor] = fluxo;
    soma += fluxo;
    somaQ += fluxo * fluxo;
    cursor = (cursor + 1) % janela;
  }
  return saida;
}

// --- a música inteira, em janelas ------------------------------------------------
/** O Swift lê no máximo 45 s por chamada. */
export const JANELA_DO_NATIVO_S = 45;
/** Cada janela começa 1 s antes da sua parte: o limiar e o filtro aquecem aí. */
const SOBREPOSICAO_S = 1;
const PASSO_S = JANELA_DO_NATIVO_S - SOBREPOSICAO_S;
/** Sem duração conhecida, lê-se até aqui (ou até uma janela vir curta). */
const SEM_DURACAO_S = 900;

export type JanelaDaFaixa = { desde: number; segundos: number; aPartirDeS: number; ateS: number };

export function janelasDaFaixa(duracaoS: number | null | undefined): JanelaDaFaixa[] {
  const total = duracaoS && duracaoS > 0 ? Math.min(duracaoS, SEM_DURACAO_S) : SEM_DURACAO_S;
  const saida: JanelaDaFaixa[] = [];
  for (let s = 0; s < total; s += PASSO_S) {
    saida.push({ desde: s === 0 ? 0 : s - SOBREPOSICAO_S, segundos: JANELA_DO_NATIVO_S, aPartirDeS: s, ateS: s + PASSO_S });
  }
  return saida;
}

/** Os bombos da faixa toda, das janelas lidas (cada uma com a sua parte). */
export function bombosDaFaixa(janelas: readonly { e: EnergiasDaJanela; aPartirDeS: number; ateS: number }[]): Bombo[] {
  const referencia = rmsDeReferencia(janelas.map((j) => j.e));
  return janelas
    .flatMap((j) => bombosDasEnergias(j.e, { aPartirDeS: j.aPartirDeS, ateS: j.ateS, referencia }))
    .sort((a, b) => a.t - b.t);
}

// --- a curva no nativo -------------------------------------------------------------
/** A subida: um fotograma a 60 Hz. No PC é instantânea; aqui uma rampa curta não salta. */
export const SUBIDA_S = 0.016;
/** Onde se amostra a exponencial, depois do pico (o resto é linear entre os pontos). */
const AMOSTRAS_DA_QUEDA_S = [0.03, 0.06, 0.1, 0.15, 0.2];

/**
 * A pancada ao longo da faixa: entrada em segundos da faixa, saída quanto a capa
 * cresce (0 entre bombos). Um bombo antes de a pancada anterior acabar parte do que
 * resta dela, e o pico é o maior dos dois (como no PC).
 */
export function curvaDosBombos(bombos: readonly Bombo[], pico: number): { inputRange: number[]; outputRange: number[] } {
  const x: number[] = [0];
  const y: number[] = [0];
  const por = (t: number, v: number) => {
    if (!(t > x[x.length - 1]! + 1e-4)) return;
    x.push(Math.round(t * 10000) / 10000);
    y.push(Math.round(v * pico * 100000) / 100000);
  };
  let ampAnterior = 0;
  let picoAnterior = -Infinity;
  const resto = (t: number) => {
    const d = t - picoAnterior;
    return d < 0 || d >= FIM_DA_PANCADA_S ? 0 : ampAnterior * Math.exp(-d / DECAIMENTO_S);
  };
  for (let j = 0; j < bombos.length; j++) {
    const k = bombos[j]!.t;
    const seguinte = bombos[j + 1]?.t ?? Infinity;
    const antes = resto(k);
    por(k, antes);
    const tp = Math.min(k + SUBIDA_S, (k + seguinte) / 2);
    const amp = Math.max(antes, bombos[j]!.forca);
    por(tp, amp);
    for (const d of AMOSTRAS_DA_QUEDA_S) {
      if (tp + d >= seguinte) break;
      por(tp + d, amp * Math.exp(-d / DECAIMENTO_S));
    }
    if (tp + FIM_DA_PANCADA_S < seguinte) por(tp + FIM_DA_PANCADA_S, 0);
    ampAnterior = amp;
    picoAnterior = tp;
  }
  return { inputRange: x, outputRange: y };
}

/** Segundos da faixa de cada volta do ciclo nativo antes de se acertar pela posição. */
export const VOLTA_S = 8;

/** A próxima volta: do tempo de agora a `VOLTA_S` à frente, à velocidade da música. */
export function voltaDoTempo(posicaoS: number, velocidade: number): { de: number; para: number; duracaoMs: number } {
  const v = velocidade > 0 ? velocidade : 1;
  return { de: posicaoS, para: posicaoS + VOLTA_S, duracaoMs: (VOLTA_S * 1000) / v };
}

/** A posição de agora, em ms, a partir da última amostra do motor. */
export function posicaoAgoraMs(
  s: { positionMs: number; positionAt: number; isPlaying: boolean; playbackRate: number },
  agora: number,
): number {
  return s.positionMs + (s.isPlaying && s.positionAt > 0 ? Math.max(0, agora - s.positionAt) * (s.playbackRate || 1) : 0);
}
