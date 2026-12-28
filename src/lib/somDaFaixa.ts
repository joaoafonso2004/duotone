/**
 * Como soou cada música, para o relatório de reprodução (28/12).
 *
 * Um utilizador disse que o som piora no CarPlay e no AirPlay quando uma música
 * acaba sem passagem, e o relatório não dizia nada do que o podia explicar: se a
 * música entrou sozinha ou por um salto, com que equalizador e velocidade, de que
 * ficheiro, e o que o iOS tinha na saída. Aqui só se escreve a linha; quem a
 * recolhe é o YouTubePlayerView.
 */

export type ComoEntrou = 'automix' | 'crossfade' | 'depois-do-fim' | 'escolhida';

const ENTRADA: Record<ComoEntrou, string> = {
  automix: 'mixed in by AutoMix',
  crossfade: 'crossfaded in',
  'depois-do-fim': 'after the last song ended, no transition',
  escolhida: 'picked or skipped',
};

/**
 * De onde veio esta música: de uma passagem que se fechou, do fim natural da
 * anterior, ou de um toque. `passagem` é a entrega de `terminarPassagem`.
 */
export function comoEntrou(c: {
  passagem: boolean;
  porAutomix: boolean;
  /** Quando a anterior acabou sozinha, ou null. */
  fimNaturalEm: number | null;
  agora: number;
  janelaMs: number;
}): ComoEntrou {
  if (c.passagem) return c.porAutomix ? 'automix' : 'crossfade';
  if (c.fimNaturalEm != null && c.agora - c.fimNaturalEm <= c.janelaMs) return 'depois-do-fim';
  return 'escolhida';
}

export type SomDaFaixa = {
  id: string;
  entrou: ComoEntrou;
  /** O tipo da saída (CarPlay, AirPlay...), nunca o nome do aparelho. */
  saida: string;
  /** Os ganhos que se ouvem (`ganhosEmVigor`). */
  ganhos: readonly number[];
  /** O EQ vem da saída (o preset do carro ou de uns auscultadores), e não da música. */
  eqDaSaida: boolean;
  velocidade: number;
  mantemTom: boolean;
  origem: string;
  opus: boolean;
  automix: boolean;
  crossfadeS: number;
  /** O que o iOS tem na sessão de áudio (`estadoDoSomNativo`); vazio num binário antigo. */
  nativo: string;
};

export function linhaDoSom(s: SomDaFaixa): string {
  const pico = s.ganhos.reduce((m, g) => (Math.abs(g) > Math.abs(m) ? g : m), 0);
  const eq = pico === 0 ? 'EQ off' : `EQ on (up to ${pico > 0 ? '+' : ''}${pico.toFixed(1)} dB${s.eqDaSaida ? ', from the output preset' : ''})`;
  const formato = s.origem === 'podcast' ? 'podcast' : `${s.opus && s.origem !== 'hls' ? 'opus' : 'aac'} from ${ORIGEM[s.origem] ?? s.origem}`;
  return [
    `${s.id}: ${ENTRADA[s.entrou]}`,
    s.saida,
    formato,
    eq,
    `speed ${s.velocidade}${s.mantemTom ? ' keeping pitch' : ''}`,
    s.automix ? 'AutoMix on' : `crossfade ${s.crossfadeS}s`,
    s.nativo || 'iOS session n/a',
  ].join(' | ');
}

const ORIGEM: Record<string, string> = { cache: 'disk', ficheiro: 'new download', stream: 'stream', hls: 'HLS' };

/** Quanto depois do primeiro som se volta a olhar para a sessão do iOS. */
export const VOLTAR_A_VER_O_SOM_MS = 8000;
