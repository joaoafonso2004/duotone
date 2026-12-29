/**
 * A passagem do AutoMix de quem se segue ("Listen along", 29/12, o João: "a pessoa que
 * se juntou para ouvir não ouve as transições do automix").
 *
 * Quem segue tocava só a música dele, e trocava de repente quando a presença dizia que
 * ele já ia na seguinte. Agora o motor DELE, que calcula o plano uns 45 s antes, manda-o
 * pelo canal da escuta ao vivo (`escutaAoVivo.ts`, o do EQ e da velocidade), e o motor de
 * quem segue prepara a seguinte e faz a mesma passagem, no mesmo ponto das duas músicas.
 * Quem segue não analisa nada nem decide nada: com outro ficheiro (AAC no iPhone, Opus no
 * PC) o plano podia sair outro, e já não era o que ele ouve.
 *
 * O que chega vem do aparelho de outra pessoa: `lerPassagem` só deixa passar os campos
 * conhecidos, com limites. Puro (`scripts/test-passagem-do-amigo.ts`).
 */
import { CORTE_DB, type CurvaDaPassagem, type PlanoDoAutomix, type Pontos, type TipoDePassagem } from './automix';
import { faixaSimples } from './estadoDaPresencaAoVivo';
import type { FaixaSimples } from './seguirAmigo';

export type PassagemDoAmigo = {
  /** A música que sai (o `sourceId`). */
  de: string;
  /** A que entra. */
  para: FaixaSimples;
  plano: PlanoDoAutomix;
  /** A velocidade dela no aparelho dele, sem o acerto do andamento. */
  taxaEntra: number;
  /** A velocidade a que ela fica depois da passagem (no iPhone, a acertada até ao fim). */
  taxaDepois: number;
  /** O EQ com que ela toca no aparelho dele. */
  ganhos: number[];
};

const TIPOS: readonly TipoDePassagem[] = ['batida', 'por-cima', 'cauda', 'corte', 'suave'];
const DURACAO_MAXIMA_S = 30;
const PONTOS_NO_MAXIMO = 24;
const BANDAS_DO_EQ = 10;

const numero = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
const arredondar = (v: number, casas: number) => Math.round(v * 10 ** casas) / 10 ** casas;

/** Pontos [segundos, valor] por ordem de tempo, dentro dos limites. */
function lerPontos(p: unknown, min: number, max: number): Pontos | null {
  if (!Array.isArray(p) || !p.length || p.length > PONTOS_NO_MAXIMO) return null;
  const fora: [number, number][] = [];
  for (const x of p) {
    if (!Array.isArray(x) || x.length !== 2) return null;
    const t = numero(x[0], -DURACAO_MAXIMA_S, 2 * DURACAO_MAXIMA_S);
    const v = numero(x[1], min, max);
    if (t === null || v === null || (fora.length && t < fora[fora.length - 1][0])) return null;
    fora.push([t, v]);
  }
  return fora;
}

function lerCurva(c: any): CurvaDaPassagem | null {
  const volume = (k: string) => lerPontos(c?.[k], 0, 1);
  const corte = (k: string) => lerPontos(c?.[k], CORTE_DB, 0);
  const curva = {
    volSai: volume('volSai'), volEntra: volume('volEntra'),
    gravesSai: corte('gravesSai'), gravesEntra: corte('gravesEntra'),
    mediosSai: corte('mediosSai'), mediosEntra: corte('mediosEntra'),
    agudosSai: corte('agudosSai'), agudosEntra: corte('agudosEntra'),
  };
  return Object.values(curva).every((p) => p !== null) ? curva as CurvaDaPassagem : null;
}

/** O que chegou pelo canal, ou `null` se não serve (outra versão, valores fora dos limites). */
export function lerPassagem(p: any): PassagemDoAmigo | null {
  if (!p || typeof p !== 'object') return null;
  const de = typeof p.de === 'string' && p.de.length > 0 && p.de.length <= 300 ? p.de : null;
  const para = faixaSimples(p.para);
  const l = p.plano;
  const inicioS = numero(l?.inicioS, 0, 86_400);
  const entraEmS = numero(l?.entraEmS, 0, 86_400);
  const duracaoS = numero(l?.duracaoS, 0.05, DURACAO_MAXIMA_S);
  const acertoEntra = numero(l?.acertoEntra, 0.9, 1.1);
  const semitons = numero(l?.semitons, -2, 2);
  const curva = lerCurva(l?.curva);
  const taxaEntra = numero(p.taxaEntra, 0.25, 4);
  const taxaDepois = numero(p.taxaDepois, 0.25, 4);
  if (!de || !para || para.source !== 'youtube' || para.sourceId === de || !TIPOS.includes(l?.tipo) || !curva
    || inicioS === null || entraEmS === null || duracaoS === null || acertoEntra === null || semitons === null
    || taxaEntra === null || taxaDepois === null) return null;
  if (!Array.isArray(p.ganhos) || p.ganhos.length !== BANDAS_DO_EQ
    || !p.ganhos.every((g: unknown) => numero(g, CORTE_DB, -CORTE_DB) !== null)) return null;
  const tom = (v: unknown) => (typeof v === 'string' && /^\d{1,2}[AB]$/.test(v) ? v : null);
  return {
    de, para, taxaEntra, taxaDepois, ganhos: p.ganhos.slice(),
    plano: {
      tipo: l.tipo, inicioS, entraEmS, duracaoS, curva, acertoEntra, semitons,
      // Só para o que se vê (a legenda e o anel das Duas luas) e para o relatório.
      bpmSai: numero(l.bpmSai, 20, 500), bpmEntra: numero(l.bpmEntra, 20, 500),
      confianca: 0, confiancaSai: 0, confiancaEntra: 0,
      tomSai: tom(l.tomSai), tomEntra: tom(l.tomEntra),
      motivo: "friend's transition",
    },
  };
}

/** A passagem como se manda: só com o que `lerPassagem` lê, e sem casas a mais. */
export function passagemParaEnviar(p: PassagemDoAmigo): PassagemDoAmigo {
  const curva = Object.fromEntries(Object.entries(p.plano.curva)
    .map(([k, pontos]) => [k, pontos.map(([t, v]) => [arredondar(t, 3), arredondar(v, 3)] as const)])) as unknown as CurvaDaPassagem;
  return {
    ...p,
    taxaEntra: arredondar(p.taxaEntra, 4),
    taxaDepois: arredondar(p.taxaDepois, 4),
    plano: { ...p.plano, inicioS: arredondar(p.plano.inicioS, 4), entraEmS: arredondar(p.plano.entraEmS, 4), curva },
  };
}

/** A mesma passagem? O canal volta a mandá-la a cada toque no EQ, e o motor não pode recomeçar por isso. */
export function mesmaPassagem(a: PassagemDoAmigo | null, b: PassagemDoAmigo | null): boolean {
  return a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b));
}
