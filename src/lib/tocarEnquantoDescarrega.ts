/**
 * Quando é que o iPhone toca enquanto descarrega, e quando desiste disso.
 *
 * O caminho novo (`transmitirAudio` + `modules/duotone-stream`) só se prova no
 * aparelho, e o Swift nem se compila no Windows. Por isso desliga-se sozinho:
 * se o motor não aguentar o stream em duas faixas seguidas (erro do AVPlayer,
 * ou o watchdog a ter de trocar para o ficheiro), volta-se ao caminho antigo
 * -- descarregar tudo e só depois tocar -- durante três dias. Uma faixa que
 * toca pelo stream zera a contagem.
 *
 * Falhas da REDE não contam: essas partiam o caminho antigo na mesma.
 *
 * Sem imports: `scripts/test-tocar-enquanto-descarrega.ts` corre isto em Node.
 */

/**
 * O interruptor do caminho novo, e está LIGADO outra vez (8/12).
 *
 * Plano da fluidez (8/12): ao lado do Spotify, uma música que não está no
 * iPhone esperava pelo ficheiro inteiro antes do primeiro som. O João escolheu
 * tentar outra vez, com a rede de segurança que já cá estava: duas falhas
 * seguidas do motor desligam-no sozinho por três dias, e o relatório diz
 * porquê. O Opus nunca transmite (o `YouTubePlayerView` só liga o stream ao
 * mp4): o ganho é nas músicas que vêm em AAC.
 *
 * O que estava escrito a 22/9, quando se desligou:
 *
 * Decisão do João, com a app dele a tocar pelo stream: "antes não dava estes
 * problemas, a app baixava a música e tocava, se calhar prefiro essa approach
 * porque nunca encrava". O stream em si portava-se -- o relatório mostra o som
 * a começar com 262 KB de 2,9 MB --, mas com ele ligado apareceram uma música
 * a saltar sozinha para a seguinte e arranques longos, e nenhum deles deixava
 * rasto no relatório.
 *
 * O preço é conhecido e é o de sempre: cada faixa nova espera pelo ficheiro
 * inteiro antes do primeiro som. É o que a app fazia até 17/9.
 *
 * Ligar outra vez é pôr isto a `true` -- o caminho continua todo escrito e
 * testado. Antes disso convém ler a secção "queue decisions" do relatório, que
 * passou a registar quem deu a faixa por acabada.
 */
export const LIGADO = true;

export type SaudeDoStream = { falhasSeguidas: number; desligadoAte: number };

export const SAUDE_INICIAL: SaudeDoStream = { falhasSeguidas: 0, desligadoAte: 0 };

/** Faixas seguidas em que o motor não aguentou o stream. */
export const FALHAS_PARA_DESLIGAR = 2;

/** Quanto tempo fica desligado. Sai uma build nova entretanto, ou tenta outra vez. */
export const DESLIGADO_POR_MS = 3 * 24 * 60 * 60 * 1000;

export function podeTransmitir(s: SaudeDoStream, agora: number): boolean {
  // Um prazo mais longe do que o máximo só pode vir de um relógio que andou
  // para trás: não pode deixar o stream desligado para sempre.
  const desligado = s.desligadoAte > agora && s.desligadoAte - agora <= DESLIGADO_POR_MS;
  return !desligado;
}

export function depoisDeTransmitir(
  s: SaudeDoStream,
  resultado: 'tocou' | 'falhou',
  agora: number,
): SaudeDoStream {
  if (resultado === 'tocou') return SAUDE_INICIAL;
  const falhas = s.falhasSeguidas + 1;
  if (falhas >= FALHAS_PARA_DESLIGAR) return { falhasSeguidas: 0, desligadoAte: agora + DESLIGADO_POR_MS };
  return { falhasSeguidas: falhas, desligadoAte: s.desligadoAte };
}

/** Aceita lixo: o que está guardado pode ser de outra versão. */
export function lerSaude(texto: string | null): SaudeDoStream {
  if (!texto) return SAUDE_INICIAL;
  try {
    const v = JSON.parse(texto);
    const falhas = Number(v?.falhasSeguidas);
    const ate = Number(v?.desligadoAte);
    return {
      falhasSeguidas: Number.isInteger(falhas) && falhas > 0 ? Math.min(falhas, FALHAS_PARA_DESLIGAR) : 0,
      desligadoAte: Number.isFinite(ate) && ate > 0 ? ate : 0,
    };
  } catch {
    return SAUDE_INICIAL;
  }
}

/** Uma linha para o relatório de reprodução. */
export function descreverSaude(
  s: SaudeDoStream,
  agora: number,
  temModulo: boolean,
  /** Por parâmetro para o teste poder ver as duas posições do interruptor. */
  ligado: boolean = LIGADO,
): string {
  if (!ligado) return 'off (turned off in this build)';
  if (!temModulo) return 'off (this build has no streaming module)';
  if (!podeTransmitir(s, agora)) {
    return `off after repeated player failures, back on ${new Date(s.desligadoAte).toISOString().slice(0, 16)}Z`;
  }
  return s.falhasSeguidas ? `on (${s.falhasSeguidas} recent player failure)` : 'on';
}

/**
 * De onde veio o primeiro som de uma faixa:
 * - `cache`: já estava no telemóvel;
 * - `stream`: tocou enquanto descarregava;
 * - `ficheiro`: descarregou tudo e só depois tocou;
 * - `hls`: o YouTube só deu um manifesto;
 * - `embed`: o player oficial do YouTube (o do PC).
 */
/** `podcast` (9/12): o mp3 de um episódio, direto ao AVPlayer. */
export type OrigemDoSom = 'cache' | 'stream' | 'ficheiro' | 'hls' | 'embed' | 'podcast';

/** Acima disto não é uma espera, é outra coisa (a app suspensa, por exemplo). */
export const PRIMEIRA_NOTA_MAX_MS = 120_000;

/** O evento `primeira_nota`, ou nada se a medida não fizer sentido. */
/**
 * Quando o som começou, pela posição do motor na primeira leitura (4/10).
 *
 * O primeiro som media-se ao primeiro `timeUpdate` com a posição acima de 0, e
 * esse evento chega de meio em meio segundo ou de segundo a segundo: numa faixa
 * no telemóvel o relatório dizia 1,2 s quando o motor tinha arrancado no mesmo
 * segundo do toque. A posição diz quanto já tocou; a música começou essa
 * duração (à velocidade dela) antes de agora. Só a partir do início: com mais
 * de `MAX_RECUO_S` a faixa retomou a meio, e aí fica o agora.
 */
const MAX_RECUO_S = 3;
export function inicioDoSom(agora: number, posicaoSegundos: number, ritmo: number): number {
  if (!(posicaoSegundos > 0) || posicaoSegundos > MAX_RECUO_S) return agora;
  const r = Number.isFinite(ritmo) && ritmo > 0 ? ritmo : 1;
  return agora - (posicaoSegundos / r) * 1000;
}

/**
 * As fases do `primeira_nota` (26/12), em ms desde que se pediu a faixa: a fonte dada ao
 * motor (`fonte_ms`), o motor já com ela (`pronta_ms`: o expo-video só a entrega depois
 * de ler a duração), o motor a dizer que toca (`a_tocar_ms`) e o ficheiro inteiro no
 * disco (`inteiro_ms`). Num stream, um `pronta_ms` que espera pelo `inteiro_ms` é o iOS
 * a ler o ficheiro todo para saber quanto dura. Só leva o que se sabe.
 */
export function fasesDaPrimeiraNota(n: {
  pedidaEm: number; dadaEm?: number | null; prontaEm?: number | null; aTocarEm?: number | null; inteiroEm?: number | null;
}): Record<string, number> {
  const d: Record<string, number> = {};
  const por = (chave: string, em?: number | null) => {
    if (em != null && em >= n.pedidaEm) d[chave] = Math.round(em - n.pedidaEm);
  };
  por('fonte_ms', n.dadaEm);
  por('pronta_ms', n.prontaEm);
  por('a_tocar_ms', n.aTocarEm);
  por('inteiro_ms', n.inteiroEm);
  return d;
}

export function primeiraNota(
  pedidaEm: number,
  agora: number,
  origem: OrigemDoSom,
): { origem: OrigemDoSom; ms: number } | null {
  const ms = Math.round(agora - pedidaEm);
  if (!Number.isFinite(ms) || ms < 0 || ms > PRIMEIRA_NOTA_MAX_MS) return null;
  return { origem, ms };
}
