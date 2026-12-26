import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { CATALOGO_SEM_RESPOSTA, idDoArtistaResolvido, resolverFaixa, type FaixaResolvida } from '../api/catalogo';
import {
  chaveDoCatalogo, completarArtistaNoCatalogo, guardarNoCatalogo, lerCatalogoDeFaixas, marcarSemArtistaNoCatalogo,
  marcarSemEdicao,
} from '../api/catalogoDeFaixas';
import { displayArtist, chaveDeArtista, nomeDeFonteFiavel, nomesDeConfianca, tituloDaFaixa } from '../lib/artistName';
import { achadoServe, artistasCompativeis } from '../lib/catalogoDaFaixa';
import type { Track } from '../types';

/**
 * O que um catálogo a sério sabe sobre as faixas da biblioteca.
 *
 * A app adivinha o artista e o título a partir do título do vídeo do YouTube,
 * porque é o que tem. Medido numa biblioteca real de 2.694 faixas, isso dava
 * 898 "artistas", 641 deles com uma só música. Esta camada é a correcção: fica
 * POR CIMA do que se adivinha e nunca no lugar — sem resposta do catálogo, ou
 * sem rede, tudo se comporta como sempre se comportou.
 */

type Estado = {
  porFaixa: Record<string, FaixaResolvida>;
  /** Sobe a cada lote resolvido, para as listas voltarem a desenhar. */
  versao: number;
};

export const useCatalogoDeFaixas = create<Estado>(() => ({ porFaixa: {}, versao: 0 }));

/** Já se tentou (e falhou): não se pergunta outra vez nesta sessão. */
const semResposta = new Set<string>();
const aResolver = new Set<string>();

/** Quantas faixas se resolvem de cada vez. O Deezer é uma chamada de rede por
 * faixa, às vezes duas: uma biblioteca inteira de uma assentada seriam minutos
 * de rádio ligado. Vai por lotes, à medida que as listas aparecem. */
const LOTE_POR_VEZ = 12;

function guardar(chave: string, faixa: FaixaResolvida) {
  useCatalogoDeFaixas.setState((s) => ({
    porFaixa: { ...s.porFaixa, [chave]: faixa },
    versao: s.versao + 1,
  }));
}

/**
 * Garante que estas faixas têm metadados, se houver.
 *
 * Primeiro pergunta à tabela partilhada — o que outro dispositivo (ou outra
 * pessoa) já resolveu vem de graça. Só o que sobra é que vai ao Deezer, e
 * mesmo esse vai aos poucos.
 */
export async function garantirCatalogo(faixas: readonly Track[]): Promise<void> {
  const uteis = faixas.filter((t) => t.sourceId && t.source);
  if (!uteis.length) return;

  const porConhecer = uteis.filter((t) => {
    const k = chaveDoCatalogo(t.source, t.sourceId);
    return !useCatalogoDeFaixas.getState().porFaixa[k] && !semResposta.has(k) && !aResolver.has(k);
  });
  // Tudo resolvido: falta só o id do artista das de antes da coluna (15/12).
  if (!porConhecer.length) { void completarIdsDosArtistas(uteis); return; }

  // A tabela partilhada só se pergunta UMA vez por faixa em cada sessão (23/10,
  // os logs do Supabase): só se resolvem doze de cada vez, e as que sobravam
  // voltavam todas à tabela a cada leitura da biblioteca -- e ela continuava
  // sem as ter. Marca-se antes de esperar, como no `encherDoPartilhado`.
  const porPerguntar = porConhecer.filter((t) => !jaPerguntado.has(chaveDoCatalogo(t.source, t.sourceId)));
  porPerguntar.forEach((t) => jaPerguntado.add(chaveDoCatalogo(t.source, t.sourceId)));
  const sabidas = porPerguntar.length
    ? await lerCatalogoDeFaixas(porPerguntar.map((t) => ({ source: t.source, sourceId: t.sourceId })))
    : new Map<string, never>();
  if (sabidas.size) {
    useCatalogoDeFaixas.setState((s) => ({
      porFaixa: { ...s.porFaixa, ...Object.fromEntries(sabidas) },
      versao: s.versao + 1,
    }));
  }

  // A confiança no artista adivinhado decide qual das duas buscas se faz, e
  // por isso mede-se contra a BIBLIOTECA toda, não contra este lote.
  const confianca = nomesDeConfianca(uteis);

  const porResolver = porConhecer
    .filter((t) => !sabidas.has(chaveDoCatalogo(t.source, t.sourceId)))
    .slice(0, LOTE_POR_VEZ);

  for (const t of porResolver) {
    const k = chaveDoCatalogo(t.source, t.sourceId);
    aResolver.add(k);
    try {
      const artista = displayArtist(t);
      const achado = await resolverFaixa({
        titulo: tituloDaFaixa(t),
        artista,
        artistaFiavel: artista !== 'Unknown artist' && confianca.has(chaveDeArtista(artista)),
        artistaOficial: !!canalOficial(t),
        duracaoSegundos: t.durationSeconds ?? null,
      });
      if (achado) {
        guardar(k, achado);
        void guardarNoCatalogo({ source: t.source, sourceId: t.sourceId }, achado);
      } else {
        semResposta.add(k);
        // "Nao existe" e uma resposta, e vale para toda a gente: guarda-se.
        // Era a informacao mais barata que a app tinha e a unica que nunca
        // partilhava. Ver `marcarSemEdicao`.
        void marcarSemEdicao({ source: t.source, sourceId: t.sourceId });
      }
    } catch {
      // O catálogo não respondeu (24/12): fica por saber, e a leitura seguinte tenta
      // outra vez. Não vale a pena insistir com as outras deste lote.
      break;
    } finally {
      aResolver.delete(k);
    }
  }

  // As de antes da coluna `artista_id` ganham o id aos poucos (15/12), sem fazer
  // esperar quem chamou.
  void completarIdsDosArtistas(uteis);
}

/** Já se procurou o id do artista desta faixa nesta sessão. */
const idsProcurados = new Set<string>();
/** Quantas faixas antigas ganham o id de cada vez: uma pesquisa ao Deezer cada. */
const IDS_POR_VEZ = 6;

/**
 * O id do artista para as faixas que o catálogo resolveu antes de o guardar
 * (15/12). Como o resto do catálogo, converge com o uso: seis de cada vez, à
 * medida que as listas aparecem, uma vez por faixa e por sessão. O id fica no
 * aparelho e, com o `supabase/artista-do-catalogo.sql` corrido, na tabela para
 * toda a gente. Sem rede não se marca nada: tenta-se noutra sessão.
 */
async function completarIdsDosArtistas(faixas: readonly Track[]): Promise<void> {
  const porFaixa = useCatalogoDeFaixas.getState().porFaixa;
  const alvo: { t: Track; k: string }[] = [];
  for (const t of faixas) {
    const k = chaveDoCatalogo(t.source, t.sourceId);
    const f = porFaixa[k];
    // Um achado que não serve a esta faixa (outro artista, 21/12) não gasta uma pesquisa.
    if (!f || f.semEdicao || !f.artista || f.artistaId != null || idsProcurados.has(k) || !achadoDe(t)) continue;
    idsProcurados.add(k);
    alvo.push({ t, k });
    if (alvo.length >= IDS_POR_VEZ) break;
  }
  for (const { t, k } of alvo) {
    const antes = useCatalogoDeFaixas.getState().porFaixa[k];
    if (!antes) continue;
    const id = await idDoArtistaResolvido(antes).catch(() => null);
    if (id === null) continue;
    const agora = useCatalogoDeFaixas.getState().porFaixa[k] ?? antes;
    guardar(k, { ...agora, artistaId: id });
    const chave = { source: t.source, sourceId: t.sourceId };
    if (id > 0) completarArtistaNoCatalogo(chave, agora, id);
    else marcarSemArtistaNoCatalogo(chave, agora);
  }
}

/** O id do artista que o catálogo deu à faixa, se o sabe (15/12). */
export function idDoArtistaDaFaixa(faixa: Track | null | undefined): number | null {
  const id = achadoDe(faixa)?.artistaId;
  return typeof id === 'number' && id > 0 ? id : null;
}

/**
 * O id do artista desta faixa, a procurar já se o catálogo ainda não o tem
 * (15/12, ao abrir o artista de uma música): a faixa resolve-se, e a que já está
 * resolvida sem id faz a pesquisa que o completa. `null`: não se sabe.
 */
export async function garantirIdDoArtista(faixa: Track): Promise<number | null> {
  if (!faixa?.sourceId || !faixa?.source) return null;
  const k = chaveDoCatalogo(faixa.source, faixa.sourceId);
  if (!useCatalogoDeFaixas.getState().porFaixa[k]) await garantirCatalogo([faixa]);
  const conhecido = idDoArtistaDaFaixa(faixa);
  if (conhecido) return conhecido;
  const f = useCatalogoDeFaixas.getState().porFaixa[k];
  if (!f || f.semEdicao || !f.artista || f.artistaId === 0 || !achadoDe(faixa)) return null;
  idsProcurados.add(k);
  const id = await idDoArtistaResolvido(f).catch(() => null);
  if (id === null) return null;
  const agora = useCatalogoDeFaixas.getState().porFaixa[k] ?? f;
  guardar(k, { ...agora, artistaId: id });
  const chave = { source: faixa.source, sourceId: faixa.sourceId };
  if (id > 0) completarArtistaNoCatalogo(chave, agora, id);
  else marcarSemArtistaNoCatalogo(chave, agora);
  return id > 0 ? id : null;
}

/** Já se perguntou à tabela partilhada por esta faixa nesta sessão. */
const jaPerguntado = new Set<string>();

/**
 * Enche o catálogo com o que a tabela partilhada JÁ sabe — e mais nada.
 *
 * O `garantirCatalogo` faz isto e a seguir ainda vai ao Deezer resolver o que
 * sobrou, doze faixas de cada vez. Aqui não se vai: quem chama quer o que já
 * está resolvido para a biblioteca INTEIRA, de uma vez, e não pode pagar uma
 * ida à rede por faixa para o ter.
 *
 * É disto que vivem as misturas por década. O ano sai daqui ou não sai de lado
 * nenhum — o `garantirCatalogo` resolve à medida que as listas aparecem, e num
 * arranque frio isso são zero anos conhecidos, logo zero décadas. Ler a tabela
 * (que outro dispositivo, ou outra pessoa, já pagou) resolve isso sem custar
 * rádio ligado nenhum.
 *
 * Pergunta uma vez por faixa e por sessão: quem não estava na tabela continua
 * a não estar, e refrescar a Pesquisa não repete a leitura toda. Marca-se
 * ANTES de esperar, para duas chamadas ao mesmo tempo não pedirem o mesmo.
 */
export async function encherDoPartilhado(faixas: readonly Track[]): Promise<void> {
  const porPerguntar = faixas.filter((t) => {
    if (!t?.sourceId || !t?.source) return false;
    const k = chaveDoCatalogo(t.source, t.sourceId);
    return !useCatalogoDeFaixas.getState().porFaixa[k] && !jaPerguntado.has(k);
  });
  if (!porPerguntar.length) return;
  for (const t of porPerguntar) jaPerguntado.add(chaveDoCatalogo(t.source, t.sourceId));

  const sabidas = await lerCatalogoDeFaixas(
    porPerguntar.map((t) => ({ source: t.source, sourceId: t.sourceId })),
  );
  if (!sabidas.size) return;
  useCatalogoDeFaixas.setState((s) => ({
    porFaixa: { ...s.porFaixa, ...Object.fromEntries(sabidas) },
    versao: s.versao + 1,
  }));
}

/**
 * A faixa como se deve mostrar: com o que o catálogo confirmou, se confirmou.
 *
 * Devolve a MESMA referência quando não há nada a corrigir, para as listas não
 * voltarem a desenhar à toa.
 */
/**
 * O ano de lancamento de uma faixa, quando o catalogo o sabe.
 *
 * A parte do `comCatalogo` de proposito: o `Track` e o tipo que anda pela app
 * toda e por dentro do leitor, e acrescentar-lhe um campo que so duas
 * prateleiras usam obrigava a mexer em todos os sitios que constroem um.
 * Quem precisa do ano -- ou do genero -- pergunta por ele.
 */
export function generoDaFaixa(faixa: Track | null | undefined): string | null {
  const achado = achadoDe(faixa);
  const g = achado?.genero;
  return typeof g === 'string' && g.trim() ? g.trim() : null;
}

export function anoDaFaixa(faixa: Track | null | undefined): number | null {
  const achado = achadoDe(faixa);
  return typeof achado?.ano === 'number' ? achado.ano : null;
}

/**
 * O que o catálogo sabe desta faixa, se ainda a SERVE (1/11): a tabela
 * partilhada tem resultados aceites antes de se separarem as versões, e um
 * remix guardado no lugar da original não se mostra (nem o ano nem o género
 * dele). A faixa fica como se adivinhou, que era o que acontecia sem catálogo.
 */
/** O ano do álbum que o catálogo deu à faixa, ou `null` (3/12, o "Newest" da página do artista). */
export function anoDoCatalogoDe(faixa: Track): number | null {
  const ano = achadoDe(faixa)?.ano;
  return typeof ano === 'number' && ano > 0 ? ano : null;
}

/** O álbum da faixa: o do catálogo, ou o que veio com ela, ou `null` (7/12, ordenar por álbum). */
export function albumDaFaixa(faixa: Track): string | null {
  const a = achadoDe(faixa)?.album ?? faixa.album;
  return typeof a === 'string' && a.trim() ? a.trim() : null;
}

/** O artista que o catálogo deu à faixa, ou `null` (3/12, o leitor dos artistas que contam). */
export function artistaDoCatalogoDe(faixa: Track): string | null {
  return achadoDe(faixa)?.artista || null;
}

/** O nome do artista quando a faixa vem do canal dele ("Isak - Topic", um VEVO). */
function canalOficial(faixa: Track): string | null {
  return faixa.source === 'youtube' ? nomeDeFonteFiavel(faixa.artist) : null;
}

const mesmaChave = (a: string, b: string) => !!chaveDeArtista(a) && chaveDeArtista(a) === chaveDeArtista(b);

function achadoDe(faixa: Track | null | undefined): FaixaResolvida | null {
  if (!faixa?.sourceId || !faixa?.source) return null;
  const achado = useCatalogoDeFaixas.getState().porFaixa[chaveDoCatalogo(faixa.source, faixa.sourceId)];
  if (!achado || !achadoServe(tituloDaFaixa(faixa), achado)) return null;
  // A faixa do canal do próprio artista mostra esse artista (21/12, o João: a barra do
  // PC dizia "Duplex · Yung Wizze" e a lista "Duplex · Isak"). Um achado com outro
  // nome é de outra música; a tabela partilhada tem destes, aceites noutro aparelho.
  const oficial = canalOficial(faixa);
  if (oficial && achado.artista && !artistasCompativeis(oficial, achado.artista, mesmaChave)) return null;
  return achado;
}

/**
 * Uma faixa como se mostra (20/12): pelo catálogo, que se pede da primeira vez.
 * É o que o PC faz com a música que toca desde 1/11, e o iPhone passou a fazer no
 * leitor (o João: "sim, passa"). Só para MOSTRAR: o motor, o coração, o Continue
 * here e a sessão continuam com a faixa crua. A mesma faixa dá o mesmo objeto
 * enquanto o que o catálogo sabe DELA não mudar. Um episódio não se procura no catálogo.
 */
export function useComCatalogo<T extends Track>(faixa: T | null | undefined): T | null {
  // Só a entrada DESTA faixa (26/12, a A3): pela versão, cada música que o catálogo
  // identificasse (doze seguidas) dava um objeto novo e redesenhava o leitor inteiro.
  // É tudo o que o `comCatalogo` lê do catálogo, por isso o que se vê é o mesmo.
  const achado = useCatalogoDeFaixas((s) => (faixa?.sourceId && faixa.source ? s.porFaixa[chaveDoCatalogo(faixa.source, faixa.sourceId)] : undefined));
  const chave = faixa && faixa.source !== 'podcast' && faixa.source !== 'local' ? chaveDoCatalogo(faixa.source, faixa.sourceId) : '';
  useEffect(() => {
    if (chave && faixa) void garantirCatalogo([faixa]);
    // A faixa é a mesma enquanto a chave for a mesma.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- o `comCatalogo` lê o `achado` da store
  return useMemo(() => (faixa ? comCatalogo(faixa) : null), [faixa, achado]);
}

export function comCatalogo<T extends Track>(faixa: T): T {
  const achado = achadoDe(faixa);
  if (!achado) return faixa;
  return {
    ...faixa,
    title: achado.titulo || faixa.title,
    artist: achado.artista || faixa.artist,
    album: achado.album ?? faixa.album,
    // A capa do catálogo é quadrada; a do YouTube vem com barras.
    artworkUrl: achado.capa || faixa.artworkUrl,
  };
}

/**
 * Identificar a biblioteca toda, de uma vez, com a app aberta.
 *
 * O `garantirCatalogo` resolve aos poucos à medida que as listas aparecem, o que
 * converge com o uso mas nunca acaba numa biblioteca de milhares de faixas. Isto
 * é o caminho explícito: a pessoa pede, vê a barra andar, e pode parar.
 *
 * Não corre sozinho e não corre em segundo plano de propósito. São uma ou duas
 * chamadas de rede por faixa — pô-las a acontecer sem ninguém pedir era o género
 * de trabalho contínuo que se andou a tirar desta app.
 */
export async function varrerCatalogo(
  faixas: readonly Track[],
  aoProgredir: (feitas: number, total: number) => void,
  deveParar: () => boolean = () => false,
): Promise<{ resolvidas: number; semResposta: number }> {
  const uteis = faixas.filter((t) => t.sourceId && t.source);
  const confianca = nomesDeConfianca(uteis);

  // O que a tabela partilhada já sabe vem de graça, e em lotes.
  const sabidas = await lerCatalogoDeFaixas(
    uteis.map((t) => ({ source: t.source, sourceId: t.sourceId })),
  );
  if (sabidas.size) {
    useCatalogoDeFaixas.setState((s) => ({
      porFaixa: { ...s.porFaixa, ...Object.fromEntries(sabidas) },
      versao: s.versao + 1,
    }));
  }

  const porResolver = uteis.filter((t) => {
    const k = chaveDoCatalogo(t.source, t.sourceId);
    return !sabidas.has(k) && !useCatalogoDeFaixas.getState().porFaixa[k] && !semResposta.has(k);
  });

  let resolvidas = 0;
  let falhadas = 0;
  let seguidas = 0;
  aoProgredir(0, porResolver.length);

  for (let i = 0; i < porResolver.length; i++) {
    if (deveParar()) break;
    const t = porResolver[i]!;
    const k = chaveDoCatalogo(t.source, t.sourceId);
    try {
      const artista = displayArtist(t);
      const achado = await resolverFaixa({
        titulo: tituloDaFaixa(t),
        artista,
        artistaFiavel: artista !== 'Unknown artist' && confianca.has(chaveDeArtista(artista)),
        artistaOficial: !!canalOficial(t),
        duracaoSegundos: t.durationSeconds ?? null,
      });
      if (achado) {
        guardar(k, achado);
        void guardarNoCatalogo({ source: t.source, sourceId: t.sourceId }, achado);
        resolvidas++;
      } else {
        semResposta.add(k);
        falhadas++;
      }
      seguidas = 0;
    } catch {
      // Sem resposta: não se conta como "não existe", e às cinco seguidas pára e di-lo.
      if (++seguidas >= 5) throw new Error(CATALOGO_SEM_RESPOSTA);
    }
    aoProgredir(i + 1, porResolver.length);
  }

  return { resolvidas, semResposta: falhadas };
}

/**
 * A frase depois de identificar a biblioteca, igual no iPhone e no PC. O que
 * não se encontra é quase sempre unreleased, que não existe em catálogo
 * nenhum; dizê-lo evita parecer uma falha.
 */
export function resumoDoVarrimento(r: { resolvidas: number; semResposta: number }): string {
  return r.resolvidas || r.semResposta
    ? `${r.resolvidas} identified · ${r.semResposta} not in any catalogue (usually unreleased).`
    : 'Everything was already identified.';
}

/** Quantas faixas desta lista já estão identificadas. */
export function quantasIdentificadas(faixas: readonly Track[]): number {
  const { porFaixa } = useCatalogoDeFaixas.getState();
  let n = 0;
  for (const t of faixas) {
    if (t.sourceId && t.source && porFaixa[chaveDoCatalogo(t.source, t.sourceId)]) n++;
  }
  return n;
}

export function limparCatalogoDeFaixas(): void {
  semResposta.clear();
  aResolver.clear();
  useCatalogoDeFaixas.setState({ porFaixa: {}, versao: 0 });
}
