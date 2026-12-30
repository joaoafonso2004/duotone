import { chaveDaFaixa } from '../lib/seguirAmigo';
import { lerPassagem, mesmaPassagem, type PassagemDoAmigo } from '../lib/passagemDoAmigo';

/**
 * As passagens do AutoMix numa Jam (30/12, o João: "mete as jams com transições também").
 *
 * O aparelho do anfitrião, que já é quem avança a fila, calcula o plano entre a música da
 * sala e a primeira da fila e manda-o pelo canal da Jam. Cada um faz a mesma passagem, no
 * mesmo ponto das duas músicas. No fim dela o leitor de cada um passa logo para a que
 * entrou, sem esperar pelo servidor (era essa espera que fazia o buraco), e só o anfitrião
 * lhe diz: a sala avança, e já na posição em que a música vai.
 *
 * Aqui guarda-se o plano recebido, a passagem que o motor acabou, e a música que este
 * aparelho já entregou enquanto a sala ainda diz a anterior. Quem liga isto à Jam é o
 * `state/ouvirJuntos.ts`; este ficheiro não importa a loja, para os testes o correrem só.
 */

/** À espera que a sala diga a música que já se ouve aqui. Passado isto, manda a sala. */
export const ESPERA_PELA_SALA_MS = 10_000;
/** Depois de entrar por uma passagem, uma confirmação da sala não volta a pôr a tocar o que já toca. */
const ENTROU_HA_POUCO_MS = 15_000;
/** A passagem anunciada ainda conta isto depois do fim previsto. */
const FOLGA_DO_FIM_MS = 1500;

type Faixa = { source: string; sourceId: string } | null | undefined;
type Anunciada = { de: string; para: { sourceId: string }; comecaEm: number; duracaoMs: number } | null;

let recebida: PassagemDoAmigo | null = null;
let feita: { de: string; para: string } | null = null;
let entregue: { de: string; para: string; em: number; ganhos: number[] | null } | null = null;

/**
 * O que chegou pelo canal da Jam (`null` desfaz o plano). Numa Jam andam todos à velocidade
 * da sala, que cada um põe por si (30/12): no aviso o plano vai a 1x, e um que mexa na
 * velocidade não serve.
 */
export function receberPassagemDaSala(p: unknown): void {
  const lida = lerPassagem(p);
  const nova = lida && lida.taxaEntra === 1 && lida.taxaDepois === 1
    && lida.plano.acertoEntra === 1 && lida.plano.semitons === 0 ? lida : null;
  if (!mesmaPassagem(recebida, nova)) recebida = nova;
}

export const passagemRecebida = (): PassagemDoAmigo | null => recebida;

/** O motor acabou uma passagem do AutoMix: a que entrou já soa. Diz-se antes do `ended`. */
export function passagemAcabou(de: string, para: string | null | undefined): void {
  feita = para ? { de, para } : null;
}

/** A passagem que acabou de sair desta música, uma só vez. */
export function levarPassagemFeita(de: string | null | undefined): { de: string; para: string } | null {
  const f = feita;
  feita = null;
  return f && f.de === de ? f : null;
}

/** Este aparelho passou para a música que entrou. `ganhos`: o EQ do anfitrião, se a sala o partilha. */
export function anotarEntrega(de: Faixa, para: Faixa, ganhos: number[] | null): void {
  entregue = { de: chaveDaFaixa(de)!, para: chaveDaFaixa(para)!, em: Date.now(), ganhos };
}

/** Desde quando (`Date.now()`) esta música entrou por uma passagem da sala, se foi há pouco. */
export function entrouPelaPassagem(faixa: Faixa): number | null {
  return entregue && entregue.para === chaveDaFaixa(faixa) && Date.now() - entregue.em < ENTROU_HA_POUCO_MS ? entregue.em : null;
}

/** O EQ com que ela entrou, até chegar o que o anfitrião transmite. */
export function ganhosDaEntrega(faixa: Faixa): number[] | null {
  return entrouPelaPassagem(faixa) != null ? entregue!.ganhos : null;
}

/** O motor está a meio de uma passagem que sai desta música? */
export function aPassarAgora(faixa: Faixa, anunciada: Anunciada): boolean {
  const agora = Date.now();
  return !!faixa && !!anunciada && anunciada.de === faixa.sourceId
    && agora >= anunciada.comecaEm && agora < anunciada.comecaEm + anunciada.duracaoMs + FOLGA_DO_FIM_MS;
}

/**
 * Quanto falta (ms) para se obedecer à sala, ou 0. Uns acabam a passagem umas décimas antes
 * dos outros: quem já acabou não volta à música que saiu, e quem ainda vai a meio não corta.
 */
export function esperaDaSala(
  sessao: { track: Faixa; aTocar: boolean } | null, daqui: Faixa, anunciada: Anunciada,
): number {
  if (!sessao?.aTocar || !sessao.track || !daqui) return 0;
  const daSala = chaveDaFaixa(sessao.track), minha = chaveDaFaixa(daqui);
  if (daSala === minha) return 0;
  const agora = Date.now();
  if (entregue && entregue.para === minha && entregue.de === daSala) return Math.max(0, entregue.em + ESPERA_PELA_SALA_MS - agora);
  if (aPassarAgora(daqui, anunciada) && anunciada!.para.sourceId === sessao.track.sourceId) {
    return anunciada!.comecaEm + anunciada!.duracaoMs + FOLGA_DO_FIM_MS - agora;
  }
  return 0;
}

/** Outra Jam, ou nenhuma. */
export function esquecerPassagensDaSala(): void {
  recebida = null; feita = null; entregue = null;
}
