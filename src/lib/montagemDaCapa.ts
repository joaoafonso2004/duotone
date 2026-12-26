/**
 * A capa 3D a montar-se ao ritmo do download, e quando é que ficou preso.
 *
 * Decidido com o João numa preview interativa (14/9, "A capa a montar-se").
 *
 * ## A capa nunca desaparece (24/12)
 *
 * O João, com a gravação: "eu quero isto mesmo awwwards". Até aqui a face era a
 * última peça a chegar: a capa voava da lista e, quando a música entrava na
 * store, apagava-se num fotograma a meio do voo; ficavam as arestas sozinhas, a
 * face voltava como um fantasma, e no som saltava para o sítio.
 *
 * Agora a capa que voa É a face, inteira e opaca do toque ao fim. Chega como uma
 * folha, inclinada e sem espessura, e a ARESTA corre à volta dela com o download:
 * desce pela esquerda e segue por baixo. O som fecha-a, e a caixa recua. É a B do
 * ensaio de 24/12 (`docs/capa-a-carregar-opcoes.mp4`), que o João escolheu: "dá
 * mais a entender o que se está a passar". A primeira, com a caixa já feita e a
 * face a pousar, "parece que já vem feito".
 *
 * Num skip com o leitor aberto a aresta só recolhe se a música demorar
 * (`ARESTA.esperaNoSkipMs`). Em disco não corre nada: a caixa está inteira.
 *
 * ## Dois presos diferentes
 *
 * - `nao-comecou`: ainda nenhum download a correr para esta faixa (a resolver o
 *   stream, ou à espera de vez na fila) há `NAO_COMECOU_MS`.
 * - `preso-a-meio`: há download, mas nenhum bocado há `PRESO_A_MEIO_MS`.
 *
 * Nos dois aparece o botão que guarda o relatório (`relatorioDoArranque.ts`),
 * que é para chegar à causa de uma faixa que não arranca.
 *
 * Sem imports de runtime: testado em Node puro (`scripts/test-montagem-da-capa.ts`).
 */

export const NAO_COMECOU_MS = 8000;
export const PRESO_A_MEIO_MS = 6000;

/** A aresta a correr à volta da capa: 0 sem aresta, 1 a caixa inteira. Os tempos em ms. */
export const ARESTA = {
  /**
   * Até onde vai sem o som. É uma corrida só, do toque até aqui, cada vez mais devagar
   * (26/12, o vídeo da 9.6.0: 10 s em 4G com a aresta parada no canto, e a de baixo a
   * fechar toda em 0,25 s: "bue rápido em vez de ir gradualmente"). Tinha dois patamares,
   * até 0,4 sem download e por bocados depois; a tocar enquanto descarrega o som vem com
   * o primeiro bocado, e ela nunca passava do primeiro patamar.
   */
  aEsperaDoSom: 0.92,
  /** O ritmo: em cada `ritmoMs` anda 63 % do que lhe falta. 1 s -> 0,26; 3 s -> 0,58; 10 s -> 0,89. */
  ritmoMs: 3000,
  /** Com o ficheiro todo no telemóvel, só falta o som. */
  ritmoNoFimMs: 600,
  /** Quantos ritmos dura a corrida: ao fim deles está a menos de 1 % do sítio. */
  ritmos: 6,
  /** Num skip: o que se espera antes de a recolher (quase todos chegam antes), e a recolher. */
  esperaNoSkipMs: 450,
  recolherMs: 520,
  /**
   * Quanto demora a fechar o que falta, e mais por cada volta inteira que lhe falte. Conta
   * do aviso de que o som vai sair (`somAChegar.ts`), ~0,1 s antes dele, e sem esperar que a
   * app se despache (26/12, o João: "a música ainda começa mais cedo que a animação").
   */
  fecharMs: 140,
  fecharPorVoltaMs: 170,
  /** Onde passa da esquerda para a de baixo. */
  canto: 0.45,
} as const;

export type FaseDoArranque = 'em-disco' | 'a-preparar' | 'a-descarregar' | 'pronta';
export type Preso = 'nao-comecou' | 'preso-a-meio' | null;

/** O que a montagem precisa de saber do download da faixa (ver `EstadoDoDownload`). */
export type LeituraDoDownload = {
  fase: 'na-fila' | 'a-descarregar';
  bocados: number;
  total: number | null;
  bocadoBytes: number;
  inicioEm: number | null;
  ultimoBocadoEm: number | null;
} | null;

export function faseDoArranque(e: {
  emDiscoAoComecar: boolean;
  pronta: boolean;
  download: LeituraDoDownload;
}): FaseDoArranque {
  if (e.emDiscoAoComecar) return 'em-disco';
  if (e.pronta) return 'pronta';
  // Na fila ainda não é download: é o "não começou".
  if (e.download?.fase === 'a-descarregar') return 'a-descarregar';
  return 'a-preparar';
}

export function estadoPreso(e: {
  fase: FaseDoArranque;
  agora: number;
  pedidoEm: number;
  download: LeituraDoDownload;
}): Preso {
  if (e.fase === 'a-preparar') return e.agora - e.pedidoEm >= NAO_COMECOU_MS ? 'nao-comecou' : null;
  if (e.fase === 'a-descarregar') {
    const desde = e.download?.ultimoBocadoEm ?? e.download?.inicioEm ?? e.pedidoEm;
    return e.agora - desde >= PRESO_A_MEIO_MS ? 'preso-a-meio' : null;
  }
  return null;
}

/** Quantos bocados vai ter o ficheiro; 0 enquanto não se sabe o tamanho. */
export function bocadosPrevistos(d: LeituraDoDownload): number {
  if (!d || !d.total || d.bocadoBytes <= 0) return 0;
  return Math.max(1, Math.ceil(d.total / d.bocadoBytes));
}

/**
 * O ritmo da aresta com o que já se sabe: cada bocado que chega apressa-a, e nada a
 * abranda nem a faz saltar. Só o som a leva a 1.
 */
export function ritmoDaAresta(fase: FaseDoArranque, download: LeituraDoDownload): number {
  const total = fase === 'a-descarregar' ? bocadosPrevistos(download) : 0;
  const parte = total ? Math.min(total, download?.bocados ?? 0) / total : 0;
  return ARESTA.ritmoMs - (ARESTA.ritmoMs - ARESTA.ritmoNoFimMs) * parte;
}

/** A corrida até ao `aEsperaDoSom`, de 0 a 1: anda sempre, cada vez mais devagar. */
export function curvaDaEspera(t: number): number {
  return (1 - Math.exp(-ARESTA.ritmos * t)) / (1 - Math.exp(-ARESTA.ritmos));
}
