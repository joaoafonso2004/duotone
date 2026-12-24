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
 * Agora a capa que voa É a face, inteira e opaca do toque ao fim, e chega ao sítio
 * como uma caixa maciça. Enquanto a música não soa, a face paira acima dela (a
 * "tampa"), a respirar devagar; o download baixa-a, e o som fecha-a. Continua a ser
 * a B da maquete de 21/12 ("monta-se até ao som"), sem peças soltas: as arestas a
 * chegar uma a uma, ensaiadas primeiro, liam-se como bocados perdidos.
 *
 * É igual num skip com o leitor aberto, mas aí a tampa só se levanta se a música
 * demorar (`TAMPA.esperaNoSkipMs`). Nada volta atrás, e nada aparece do nada.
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

/** A face enquanto a música não soa. Os tempos em ms, as distâncias em lados da capa. */
export const TAMPA = {
  /** Quanto paira acima da caixa: vez e meia a espessura dela (0,078). */
  altura: 0.12,
  /** Quanto respira, em fração da altura, e o ciclo. */
  respirar: 0.14,
  cicloMs: 3600,
  levantarMs: 760,
  /** Num skip, o que se espera antes de a levantar: quase todos chegam antes. */
  esperaNoSkipMs: 450,
  /** Até onde o download a baixa (0 no alto, 1 fechada): ao começar, e no fim dele. */
  aoComecar: 0.12,
  ateAoSom: 0.5,
  baixarMs: 1100,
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

/** Onde deve estar a tampa: 0 no alto, 1 fechada. Só o som a fecha. */
export function alvoDaTampa(fase: FaseDoArranque, download: LeituraDoDownload): number {
  if (fase === 'em-disco' || fase === 'pronta') return 1;
  if (fase !== 'a-descarregar') return 0;
  const total = bocadosPrevistos(download);
  const feito = total ? Math.min(1, (download?.bocados ?? 0) / total) : 0;
  return TAMPA.aoComecar + (TAMPA.ateAoSom - TAMPA.aoComecar) * feito;
}
