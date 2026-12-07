/**
 * A capa respira com a batida (7/12, item 10 do PLANO-MELHORIAS-2026-11-25): a capa
 * grande do leitor do iPhone cresce um nada em cada batida e um pouco mais no tempo
 * forte, e volta. Desligada de origem e muito subtil (pedido do João).
 *
 * A batida é a da análise do AutoMix (`ritmoGuardado`): duas janelas, os primeiros
 * 40 s e os últimos 45 s, cada uma com o período e os tempos fortes medidos. Ao
 * contrário do relógio musical (`compasso.ts`, só o andamento), aqui conta a FASE:
 * um pulso fora da batida é pior do que nenhum. Por isso só se respira onde a grelha
 * é de confiança:
 *
 *  - dentro de cada janela, onde ela foi medida (e só onde há batida: `batidaS`);
 *  - no meio, só se as duas janelas se ligam: o mesmo andamento, e um número inteiro
 *    de batidas entre o último tempo forte do início e o primeiro do fim (a menos de
 *    `DESVIO_MAXIMO`). Aí o período do meio é o que as liga, sem deriva. Uma música
 *    que muda de andamento, ou cuja grelha não fecha, não respira no meio.
 *
 * O ciclo é nativo: um valor que anda em batidas (linear, ao andamento), e a escala
 * sai dele por interpolação (o resto da divisão por 4: o compasso). Cada volta são
 * `BATIDAS_POR_VOLTA` batidas, e a seguinte acerta-se outra vez pela posição: o
 * relógio do motor e o do ecrã não derivam um do outro.
 *
 * Puro: `scripts/test-respirar-com-a-batida.ts`.
 */
import { batidaSegura, type Ritmo } from './ritmo';

export type IntensidadeDoRespirar = 'nao' | 'leve' | 'subtil' | 'forte';

/** Um bocado da faixa com uma grelha de confiança, em segundos da faixa. */
export type Trecho = {
  /** Um tempo forte (o "1" do compasso). */
  t0: number;
  /** Segundos entre duas batidas (do ficheiro, sem a velocidade). */
  periodo: number;
  desde: number;
  ate: number;
};

/**
 * Quanto cresce, em fração: em cada batida e no tempo forte. O `forte` é o da
 * maquete (1,4 % e 2,8 %); o `subtil` (0,8 %) e o `leve` (0,5 %, quase só se sente)
 * são as variantes A e B da maquete de 7/12, que o João quis as duas no Customise.
 */
export const AMPLITUDES: Record<Exclude<IntensidadeDoRespirar, 'nao'>, { batida: number; forte: number }> = {
  leve: { batida: 0.005, forte: 0.01 },
  subtil: { batida: 0.008, forte: 0.016 },
  forte: { batida: 0.014, forte: 0.028 },
};
/** A maquete: o pico aos 70 ms, de volta aos 440 ms, a abrandar. */
export const SUBIDA_MS = 70;
export const DURACAO_MS = 440;
/** O pulso volta a 1 antes da batida seguinte, mesmo nos andamentos rápidos. */
const FRACAO_MAXIMA = 0.9;
const SUBIDA_MAXIMA = 0.3;
/** Batidas de cada volta do ciclo nativo antes de se acertar pela posição (uns 8 s a 120 BPM). */
export const BATIDAS_POR_VOLTA = 16;
/** Quanto (em batidas) a ligação das duas janelas pode falhar o número inteiro. */
export const DESVIO_MAXIMO = 0.12;
/** Duas janelas com o mesmo andamento: a menos de 1 %. */
const MESMO_ANDAMENTO = 0.01;

type Janela = Ritmo & { temposFortesS: [number, ...number[]] };
const usavel = (r: Ritmo | null | undefined): r is Janela =>
  !!r && batidaSegura(r) && r.periodoS > 0 && r.temposFortesS.length > 0;

/** Os trechos da faixa onde se pode respirar, por ordem e sem se sobreporem. */
export function trechosDaBatida(r: { inicio: Ritmo | null; fim: Ritmo | null } | null | undefined): Trecho[] {
  const ini = usavel(r?.inicio) ? r!.inicio as Janela : null;
  const fim = usavel(r?.fim) ? r!.fim as Janela : null;
  const trechos: Trecho[] = [];
  if (ini) {
    const t0 = ini.temposFortesS[0];
    const ultimo = ini.temposFortesS[ini.temposFortesS.length - 1]!;
    trechos.push({ t0, periodo: ini.periodoS, desde: Math.max(t0, ini.batidaS ?? t0), ate: ultimo + 4 * ini.periodoS });
  }
  if (ini && fim && Math.abs(ini.periodoS / fim.periodoS - 1) < MESMO_ANDAMENTO) {
    const a = ini.temposFortesS[ini.temposFortesS.length - 1]!;
    const b = fim.temposFortesS[0];
    const n = (b - a) / ((ini.periodoS + fim.periodoS) / 2);
    const inteiras = Math.round(n);
    if (inteiras >= 1 && Math.abs(n - inteiras) < DESVIO_MAXIMO) {
      trechos.push({ t0: a, periodo: (b - a) / inteiras, desde: trechos[0]!.ate, ate: b });
    }
  }
  if (fim) {
    const t0 = fim.temposFortesS[0];
    const ultimo = fim.temposFortesS[fim.temposFortesS.length - 1]!;
    trechos.push({ t0, periodo: fim.periodoS, desde: t0, ate: fim.batidaS ?? ultimo + 4 * fim.periodoS });
  }
  // Numa faixa curta as janelas cruzam-se: cada trecho acaba onde o seguinte começa.
  const ordenados = trechos.sort((x, y) => x.desde - y.desde);
  for (let i = 0; i + 1 < ordenados.length; i++) ordenados[i]!.ate = Math.min(ordenados[i]!.ate, ordenados[i + 1]!.desde);
  return ordenados.filter((t) => t.ate - t.desde >= t.periodo);
}

/** A posição de agora, em ms, a partir da última amostra do motor. */
export function posicaoAgoraMs(
  s: { positionMs: number; positionAt: number; isPlaying: boolean; playbackRate: number },
  agora: number,
): number {
  return s.positionMs + (s.isPlaying && s.positionAt > 0 ? Math.max(0, agora - s.positionAt) * (s.playbackRate || 1) : 0);
}

/**
 * A próxima volta do ciclo: de que batida a que batida, e em quanto tempo; ou quanto
 * esperar até ao próximo trecho; ou `null` se já não há batida nesta faixa.
 */
export function voltaDaBatida(
  trechos: readonly Trecho[],
  posicaoS: number,
  velocidade: number,
): { de: number; para: number; duracaoMs: number } | { esperarMs: number } | null {
  const v = velocidade > 0 ? velocidade : 1;
  const aqui = trechos.find((t) => posicaoS >= t.desde && posicaoS < t.ate);
  if (aqui) {
    const fimS = Math.min(aqui.ate, posicaoS + BATIDAS_POR_VOLTA * aqui.periodo);
    const duracaoMs = ((fimS - posicaoS) * 1000) / v;
    if (duracaoMs >= 50) {
      return { de: (posicaoS - aqui.t0) / aqui.periodo, para: (fimS - aqui.t0) / aqui.periodo, duracaoMs };
    }
  }
  const seguinte = trechos.find((t) => t.desde > posicaoS + 0.01);
  return seguinte ? { esperarMs: ((seguinte.desde - posicaoS) * 1000) / v } : null;
}

const subidaDe = (periodoMs: number) => Math.min(SUBIDA_MAXIMA, SUBIDA_MS / periodoMs);

/**
 * A escala ao longo de um compasso: entrada de 0 a 4 batidas (o resto da divisão
 * por 4 do valor que anda), saída a escala. Sobe depressa até ao pico e volta a
 * abrandar (o "ease-out" da maquete, em pontos), e o tempo forte é o primeiro.
 */
export function curvaDoPulso(
  periodoMs: number,
  intensidade: Exclude<IntensidadeDoRespirar, 'nao'>,
): { inputRange: number[]; outputRange: number[] } {
  const a = AMPLITUDES[intensidade];
  const subida = subidaDe(periodoMs);
  const duracao = Math.max(subida + 0.05, Math.min(FRACAO_MAXIMA, DURACAO_MS / periodoMs));
  const entrada: number[] = [];
  const saida: number[] = [];
  const ponto = (x: number, y: number) => { entrada.push(x); saida.push(1 + y); };
  for (let k = 0; k < 4; k++) {
    const amp = k === 0 ? a.forte : a.batida;
    ponto(k, 0);
    ponto(k + subida / 2, amp * 0.75);
    ponto(k + subida, amp);
    for (const f of [0.25, 0.5, 0.75]) ponto(k + subida + (duracao - subida) * f, amp * (1 - f) ** 2);
    ponto(k + duracao, 0);
  }
  ponto(4, 0);
  return { inputRange: entrada, outputRange: saida };
}

/**
 * Onde parar sem salto: a meio da subida volta-se ao início da batida, depois do
 * pico segue-se até ao fim dela. Em batidas, para o valor que anda.
 */
export function repousoDe(batida: number, periodoMs: number): number {
  const resto = batida - Math.floor(batida);
  return resto < subidaDe(periodoMs) ? Math.floor(batida) : Math.ceil(batida);
}
