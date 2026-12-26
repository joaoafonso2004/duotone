import { emRecuo } from '../lib/pedidosAoYouTube';
import { continuarPesquisaFree, pesquisarPaginaFree, type FreeSearchResult, type PaginaDePesquisa } from './ytSearchFree';
import { semClean } from '../state/versoesClean';
import { searchYouTube } from './youtube';
import type { Track } from '../types';

export interface ResultadoDePesquisa {
  faixas: Track[];
  /** Token da página seguinte, ou `null` quando não há mais nada. */
  continuacao: string | null;
  /**
   * De cada vídeo, pelo id: as visualizações e há quanto tempo saiu (15/10).
   * Só a pesquisa livre os traz; a da Data API vem sem eles.
   */
  detalhes?: Record<string, DetalheDaPesquisa>;
}

export interface DetalheDaPesquisa { visualizacoes: string | null; publicado: string | null; imagemGrande?: boolean }

function detalhesDe(resultados: FreeSearchResult[]): Record<string, DetalheDaPesquisa> {
  const detalhes: Record<string, DetalheDaPesquisa> = {};
  for (const r of resultados) {
    detalhes[r.track.sourceId] = { visualizacoes: r.visualizacoes ?? null, publicado: r.publicado ?? null, imagemGrande: r.imagemGrande };
  }
  return detalhes;
}

const VAZIO: ResultadoDePesquisa = { faixas: [], continuacao: null };

/**
 * Quanto se espera pela pesquisa livre antes de ir à Data API (16/10). Eram
 * 10 s: numa ligação que o YouTube estava a travar, a livre respondia 403 ao
 * fim de 5 a 9 s (medido), e a pesquisa demorava isso tudo antes da
 * alternativa. A livre normal responde em ~1 s.
 */
export const ESPERA_DA_PESQUISA_LIVRE_MS = 4000;
/** Sem resposta até aqui, pede-se outra vez a mesma página e fica a que chegar primeiro (26/12). */
export const SEGUNDO_PEDIDO_MS = 1800;
/** O máximo que uma pesquisa espera por tudo; depois é uma falha, com o "Try again". */
export const TETO_DA_PESQUISA_MS = 12_000;

/**
 * As últimas pesquisas, em memória (26/12): apagar uma letra e voltar a escrevê-la, ou
 * repetir uma pesquisa, não pede nada. Guarda-se a página como veio: o `semClean` corre sempre.
 */
const LEMBRAR_MS = 10 * 60_000;
const LEMBRADAS = 30;
const lembradas = new Map<string, { em: number; pagina: PaginaDePesquisa }>();
const chaveDaPergunta = (q: string) => q.trim().toLowerCase();

const daPagina = async (p: PaginaDePesquisa): Promise<ResultadoDePesquisa> => ({
  // As clean que este aparelho ja conhece saem aqui, sem pedido nenhum (state/versoesClean.ts).
  faixas: await semClean(p.resultados.map((r) => r.track)), continuacao: p.continuacao, detalhes: detalhesDe(p.resultados),
});

/**
 * A pesquisa livre primeiro; a Data API só gasta quota quando ela falha ou demora.
 *
 * Aos 4 s a livre era CANCELADA e começava-se do zero pela Data API (26/12, um
 * utilizador: "algumas pesquisas demoram muito"): numa rede lenta deitava-se fora uma
 * resposta a meio, e a Data API não tinha limite nenhum. Agora ela continua a correr
 * ao lado, e fica a primeira que responder.
 */
export async function pesquisarMusica(query: string, signal?: AbortSignal): Promise<ResultadoDePesquisa> {
  if (signal?.aborted) return VAZIO;
  const chave = chaveDaPergunta(query);
  const lembrada = lembradas.get(chave);
  if (lembrada && Date.now() - lembrada.em < LEMBRAR_MS) return daPagina(lembrada.pagina);

  const livre = new AbortController();
  const relogios: ReturnType<typeof setTimeout>[] = [];
  try {
    const r = await new Promise<PaginaDePesquisa | Track[] | null>((resolver, rejeitar) => {
      let aEspera = 0;
      let foiPaga = false;
      const correr = <T extends PaginaDePesquisa | Track[]>(pedido: Promise<T>, aoFalhar: (e: unknown) => void) => {
        aEspera++;
        pedido.then(resolver, (e) => { aEspera--; aoFalhar(e); });
      };
      let ultimoErro: unknown;
      const falhouTudo = (e: unknown) => { ultimoErro = e; if (!aEspera) rejeitar(e); };
      const irAPaga = () => {
        // Apagar o campo não deve lançar uma pesquisa paga para o texto antigo.
        if (foiPaga || signal?.aborted) return;
        foiPaga = true;
        correr(searchYouTube(query).then((faixas) => {
          // Vazia com a livre ainda a caminho não decide: ela pode trazer resultados.
          if (!faixas.length && aEspera > 1) throw new Error('No results.');
          return faixas;
        }), falhouTudo);
      };
      // Uma pesquisa livre VAZIA não cai para a Data API de propósito: são 100
      // unidades por chamada de um tecto diário de 10.000, e uma pesquisa sem
      // resultados costuma ser mesmo uma pesquisa sem resultados. A alternativa
      // paga é para quando a livre FALHA.
      const irALivre = () => correr(pesquisarPaginaFree(query, livre.signal), (e) => {
        if (foiPaga) falhouTudo(e); else if (!aEspera) irAPaga();
      });
      signal?.addEventListener('abort', () => resolver(null), { once: true });
      relogios.push(setTimeout(() => { if (!foiPaga && !emRecuo()) irALivre(); }, SEGUNDO_PEDIDO_MS));
      relogios.push(setTimeout(irAPaga, ESPERA_DA_PESQUISA_LIVRE_MS));
      relogios.push(setTimeout(() => rejeitar(ultimoErro ?? new Error('Search timed out.')), TETO_DA_PESQUISA_MS));
      irALivre();
    });
    if (!r || signal?.aborted) return VAZIO;
    if (Array.isArray(r)) return { faixas: await semClean(r), continuacao: null };
    if (r.resultados.length) {
      lembradas.delete(chave);
      lembradas.set(chave, { em: Date.now(), pagina: r });
      if (lembradas.size > LEMBRADAS) lembradas.delete(lembradas.keys().next().value!);
    }
    return await daPagina(r);
  } finally {
    relogios.forEach(clearTimeout);
    // O pedido que perdeu (ou o que já ninguém quer) pára aqui.
    livre.abort();
  }
}

/**
 * Só as faixas, pelo mesmo caminho: livre primeiro, Data API se a livre falhar.
 *
 * A Data API é UMA chave para toda a gente que usa a app, com 10.000 unidades
 * por dia e 100 por pesquisa -- cem pesquisas por dia, somadas entre todos.
 * A rádio, a alternativa de uma faixa que falha no PC e a página de um artista
 * iam direto a ela (24/9); esgotada a quota, paravam as três ao mesmo tempo.
 */
export async function pesquisarFaixas(query: string, signal?: AbortSignal): Promise<Track[]> {
  return (await pesquisarMusica(query, signal)).faixas;
}

/** A página seguinte da pesquisa livre. A Data API não pagina. */
export async function pesquisarMaisMusica(
  continuacao: string,
  signal?: AbortSignal,
): Promise<ResultadoDePesquisa> {
  if (signal?.aborted) return VAZIO;
  const pagina = await continuarPesquisaFree(continuacao, signal);
  return { faixas: await semClean(pagina.resultados.map((r) => r.track)), continuacao: pagina.continuacao, detalhes: detalhesDe(pagina.resultados) };
}
