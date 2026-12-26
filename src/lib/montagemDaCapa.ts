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
   * Até onde avança antes de haver download, e em quanto tempo: quase toda a esquerda,
   * devagar. Era 0,1 (24/12, o vídeo da 9.3.0): quando o endereço da música demorava
   * (5,7 s no "i got u"), ficava um cantinho parado que parecia encravado.
   */
  aPreparar: 0.4,
  prepararMs: 9000,
  /** Onde está ao começar o download, e com o ficheiro todo à espera do som. */
  aoComecar: 0.41,
  descarregada: 0.84,
  aEsperaDoSom: 0.92,
  /** A parte do bocado seguinte que se adianta enquanto ele não chega. */
  adiantar: 0.8,
  /** Uma curva só por bocado, depressa no começo e devagar no fim: nunca pára de vez. */
  correrMs: 5000,
  /** Num skip: o que se espera antes de a recolher (quase todos chegam antes), e a recolher. */
  esperaNoSkipMs: 450,
  recolherMs: 520,
  /**
   * O som: quanto demora a fechar o que falta, e mais por cada volta inteira que lhe falte.
   * Era 340 e 380 (26/12, o João: "a música já começou e a animação ainda está a correr"):
   * com o som a chegar em menos de um segundo, falta quase sempre mais de meia volta.
   */
  fecharMs: 180,
  fecharPorVoltaMs: 200,
  /** Quanto se espera, no máximo, que a app se despache com o arranque do som. */
  esperaPelaAppMs: 300,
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

/** Até onde a aresta corre com o que já se sabe. Só o som a leva a 1. */
export function alvoDaAresta(fase: FaseDoArranque, download: LeituraDoDownload): number {
  if (fase === 'em-disco' || fase === 'pronta') return 1;
  if (fase !== 'a-descarregar') return ARESTA.aPreparar;
  const total = bocadosPrevistos(download);
  const vindos = total ? Math.min(total, download?.bocados ?? 0) : 0;
  if (total && vindos === total) return ARESTA.aEsperaDoSom;
  const em = (k: number) => ARESTA.aoComecar + (ARESTA.descarregada - ARESTA.aoComecar) * (total ? k / total : 0);
  // Sem o tamanho ainda, só o começo.
  return em(vindos) + (em(vindos + 1) - em(vindos)) * ARESTA.adiantar;
}
