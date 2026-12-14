/**
 * O motor do PC diz que toca e a posição não anda (14/12, os amigos do João: "está a
 * tocar a música e do nada para, e para voltar têm que se skipar").
 *
 * As duas causas provadas corrigem-se no sítio delas: um bocado que falha volta a
 * pedir-se na casca (`desktop/src/audio.rs`), e o `AudioContext` que o sistema suspende
 * retoma-se no `statechange`. Isto é a rede por baixo: nas duas o `<audio>` não dá erro
 * nem pausa, e uma terceira causa faria o mesmo. Uma amostra por segundo, só com a
 * música a tocar; aqui decide-se, o motor faz.
 *
 * Sem imports de runtime: `scripts/test-som-parado.ts` corre isto em Node puro.
 */

/** Porque é que não anda, pelo que o motor deixa ver. */
export type PorqueParado =
  /** O `AudioContext` não corre (a saída de som mudou ou falhou): nada puxa pelo `<audio>`. */
  | 'contexto'
  /** O `<audio>` está em pausa e ninguém a pediu. */
  | 'pausado'
  /** À espera de bytes. */
  | 'dados'
  /** Tem tudo e não anda. */
  | 'motor';

export type AcaoDoSomParado =
  | 'nada'
  /** Retomar o contexto e mandar tocar. */
  | 'retomar'
  /** Um salto para o mesmo sítio. */
  | 'empurrar'
  /** Outro URL para a casca, sem mexer no `<audio>`. */
  | 'url-novo'
  /** Carregar a música de novo no mesmo segundo. */
  | 'recarregar'
  /** Este motor não consegue: a música passa ao recurso. */
  | 'desistir';

export type AmostraDoSom = {
  /** Relógio que só anda para a frente (`performance.now()`), em ms. */
  agora: number;
  id: string;
  posicaoS: number;
  /** A app diz que está a tocar, e não há outra coisa a tratar da posição (resolver, trocar de voz). */
  aTocar: boolean;
  contextoACorrer: boolean;
  pausado: boolean;
  temDados: boolean;
  semRede: boolean;
};

export type EstadoDoSom = {
  id: string;
  posicaoS: number;
  agora: number;
  porque: PorqueParado;
  /** Há quanto tempo está parado, ao todo e pelo motivo de agora. */
  paradoMs: number;
  nesteMotivoMs: number;
  /** As ações já feitas por este motivo. */
  feitas: number;
};

/** Abaixo disto não é uma paragem: é um salto, um arranque ou um soluço. */
export const PARAGEM_QUE_CONTA_MS = 3000;
/** Uma amostra muito depois da anterior (o PC adormeceu) não conta como tempo parado. */
const BURACO_MS = 5000;

/** O que se faz por cada motivo, e ao fim de quanto tempo parado por ele. */
const PLANO: Record<PorqueParado, readonly (readonly [number, AcaoDoSomParado])[]> = {
  contexto: [[1000, 'retomar'], [3000, 'retomar'], [5000, 'retomar'], [8000, 'retomar'], [12_000, 'desistir']],
  pausado: [[3000, 'retomar'], [6000, 'retomar'], [12_000, 'recarregar']],
  // Aqui quem trabalha é a casca, que insiste sozinha. Com ligação e sem vir nada,
  // pode ser aquele servidor do googlevideo: outro URL costuma ser outro servidor, e a
  // casca passa a ele na tentativa seguinte. Depois, um pedido novo.
  dados: [[12_000, 'url-novo'], [45_000, 'recarregar']],
  motor: [[4000, 'empurrar'], [8000, 'empurrar'], [12_000, 'recarregar']],
};

const porqueDe = (a: AmostraDoSom): PorqueParado =>
  !a.contextoACorrer ? 'contexto' : a.pausado ? 'pausado' : a.temDados ? 'motor' : 'dados';

export type Vigilancia = {
  estado: EstadoDoSom | null;
  acao: AcaoDoSomParado;
  /** A posição voltou a andar depois de uma paragem que conta. */
  voltou?: { paradoS: number; porque: PorqueParado; posicaoS: number };
};

export function vigiarOSom(antes: EstadoDoSom | null, a: AmostraDoSom): Vigilancia {
  if (!a.aTocar) return { estado: null, acao: 'nada' };
  const porque = porqueDe(a);
  const novo: EstadoDoSom = { id: a.id, posicaoS: a.posicaoS, agora: a.agora, porque, paradoMs: 0, nesteMotivoMs: 0, feitas: 0 };
  if (!antes || antes.id !== a.id) return { estado: novo, acao: 'nada' };
  if (Math.abs(a.posicaoS - antes.posicaoS) > 0.01) {
    return {
      estado: novo, acao: 'nada',
      voltou: antes.paradoMs >= PARAGEM_QUE_CONTA_MS
        ? { paradoS: Math.round(antes.paradoMs / 1000), porque: antes.porque, posicaoS: antes.posicaoS } : undefined,
    };
  }
  const intervalo = a.agora - antes.agora;
  // Sem rede não há nada a tentar, e o tempo não conta: a casca retoma quando ela voltar.
  const conta = intervalo > BURACO_MS || (porque === 'dados' && a.semRede) ? 0 : Math.max(0, intervalo);
  const mesmo = antes.porque === porque;
  const estado: EstadoDoSom = {
    ...novo,
    paradoMs: antes.paradoMs + conta,
    nesteMotivoMs: (mesmo ? antes.nesteMotivoMs : 0) + conta,
    feitas: mesmo ? antes.feitas : 0,
  };
  const passo = PLANO[porque][estado.feitas];
  if (!passo || estado.nesteMotivoMs < passo[0]) return { estado, acao: 'nada' };
  return { estado: { ...estado, feitas: estado.feitas + 1 }, acao: passo[1] };
}

/** O motivo no relatório do João (em inglês, como o resto dele). */
export const MOTIVO_NO_RELATORIO: Record<PorqueParado, string> = {
  contexto: 'audio output suspended', pausado: 'paused by the system', dados: 'waiting for data', motor: 'not advancing',
};
