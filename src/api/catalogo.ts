import AsyncStorage from '@react-native-async-storage/async-storage';
import { cacheGet, cacheSet, DIA_MS } from './cache';
import { artistasDaFaixa, chaveDeArtista, tituloNoLeitor, type FaixaParaAprender } from '../lib/artistName';
import type { DoCatalogo } from '../lib/cleanNaBiblioteca';
import { cederParaInterface, medirTrabalho } from '../lib/trabalhoLocal';
import { eFotoDeCanal } from '../lib/avatarDoCanal';
import { escolher, type Candidato, type FaixaLocal } from '../lib/catalogoDaFaixa';
import {
  candidatoInequivoco, candidatosPlausiveis, candidatosProvados, chaveDeCatalogo,
  PROVAS_POR_ARTISTA, tituloProva, type ArtistaDoCatalogo,
  donoDaMusica, fotoDoCatalogo, fotoSemProvas, type FotoDecidida,
} from '../lib/catalogo';

/**
 * O catálogo de música que responde a "quem se parece com este artista".
 *
 * **Porque é preciso alguém de fora.** Estas faixas vêm do YouTube, que não dá
 * género nem características de áudio, e não passam pelo Spotify. Dentro da app
 * o único sinal de semelhança é a co-ocorrência nas playlists do próprio
 * utilizador — bom, mas fechado: nunca sai da biblioteca dele, e é da natureza
 * de "descobrir" ter de sair. Falta o que só se sabe vendo milhões de pessoas a
 * ouvir: que quem ouve Dillaz também ouve Bispo.
 *
 * **Porquê o Deezer.** Foi escolhido depois de medir três hipóteses:
 *
 *  - **Deezer** — `/artist/{id}/related`, sem chave e sem registo, e a
 *    qualidade aguenta fora do mainstream americano, que era o receio real:
 *    Dillaz → Bispo, 9 Miller, Regula, Plutónio, Wet Bed Gang, ProfJam;
 *    Amália → Mariza, Ana Moura, Dulce Pontes, Carlos do Carmo.
 *  - **ListenBrainz** — também sem chave e com CORS aberto, mas indexado por
 *    MBID: obriga a passar pelo MusicBrainz para traduzir o nome, que é
 *    limitado a um pedido por segundo e respondeu 503 no teste. Fica como
 *    reserva se o Deezer fechar, não como primeira escolha.
 *  - **Last.fm** — bom, mas exige chave e registo.
 *
 * **CORS.** O Deezer não manda `Access-Control-Allow-Origin` -- confirmado com
 * um pedido a sério: vêm o `Allow-Headers`, o `Allow-Methods` e o
 * `Allow-Credentials`, e não vem o que conta.
 *
 * Esta nota dizia que a janela do Electron corria com `webSecurity: false` e
 * que por isso não era problema. **Não é verdade, e talvez nunca tenha sido:**
 * o `electron/main.cjs` tem `webSecurity: true`. Foi esta frase que fez o
 * problema passar despercebido -- no Windows a resposta era deitada fora pelo
 * browser e a descoberta inteira ficava vazia, em silêncio.
 *
 * O que resolve é a ponte: no Electron o pedido sai do processo principal, que
 * não tem CORS (ver o `buscar` aqui em baixo e o `catalogo:pedir` no
 * `main.cjs`). No iOS o `fetch` é nativo e vai directo, como sempre foi.
 *
 * **O que isto NÃO é.** Não é a fonte do áudio nem entra na biblioteca: o
 * Deezer diz só nomes e títulos. A música continua a vir do YouTube.
 */

const BASE = 'https://api.deezer.com';

/** Quem se parece com quem não muda de semana para semana. */
const VALIDADE = 30 * DIA_MS;

/**
 * O Deezer aceita 50 pedidos por 5 segundos por IP. Isto serializa-os com uma
 * folga, o que também os torna previsíveis: a descoberta faz um punhado de
 * chamadas e não vale a pena ser esperto com elas.
 */
const INTERVALO_MS = 120;
let fila: Promise<unknown> = Promise.resolve();
let ultimo = 0;

const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));

function emFila<T>(tarefa: () => Promise<T>): Promise<T> {
  const proximo = fila.then(async () => {
    const espera = INTERVALO_MS - (Date.now() - ultimo);
    if (espera > 0) await dorme(espera);
    ultimo = Date.now();
    return tarefa();
  });
  // A fila não pode morrer com um erro de uma chamada.
  fila = proximo.catch(() => undefined);
  return proximo;
}

/**
 * O pedido em si, pelo caminho que a plataforma deixa.
 *
 * No iOS o `fetch` fala directamente com o catálogo. **No Windows não pode:** a
 * app corre dentro de um renderer do Electron com `webSecurity: true`, e daí
 * isto é cross-origin — e a resposta da Deezer traz `Access-Control-Allow-`
 * Headers, Methods e Credentials mas **não traz `Allow-Origin`**, por isso o
 * browser deita-a fora.
 *
 * E a falha era invisível: o `pedir()` lê-a como «não encontrei nada», o
 * `consultarVizinhanca` transforma-a em «Catalogue unavailable», e o
 * `descoberta.ts` engole isso com um `.catch(() => null)`. Resultado no PC: o
 * "Discover new" vazio, as misturas sem vizinhos, e o shuffle inteligente a
 * acender o botão sem nunca meter nada na fila.
 *
 * É o mesmo acidente que o `api/ytSearchFree.ts` já tinha apanhado com o
 * YouTube, e a saída é a mesma: no Electron o pedido sai do processo
 * principal, que não tem CORS. O caminho vai daqui, mas o ENDEREÇO fica do
 * outro lado e só as formas que esta app usa passam — isto é o catálogo e
 * mais nada, nunca um proxy por onde o renderer alcance o que lhe apetecer.
 */
async function buscar(caminho: string): Promise<any> {
  const ponte = typeof window !== 'undefined' ? window.duotoneDesktop?.pedirAoCatalogo : undefined;
  if (ponte) return ponte(caminho);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let res: Response;
  try { res = await fetch(`${BASE}${caminho}`, { signal: controller.signal }); }
  finally { clearTimeout(timeout); }
  if (!res.ok) return null;
  return res.json();
}

/** Um GET ao catálogo, em fila, com uma tentativa extra se bater no limite. */
async function pedir<T>(caminho: string): Promise<T | null> {
  return emFila(async () => {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      try {
        const corpo: any = await buscar(caminho);
        if (corpo === null || corpo === undefined) return null;
        // O Deezer responde 200 com {error:{code:4}} quando se excede o ritmo.
        if (corpo?.error?.code === 4) {
          await dorme(1200);
          continue;
        }
        if (corpo?.error) return null;
        return corpo as T;
      } catch {
        return null; // sem rede: quem chama tem de saber seguir sem isto
      }
    }
    return null;
  });
}

/**
 * As versões de uma música que o catálogo tem, com a marca de cada uma (1
 * explícita, 3 editada), para `lib/cleanNaBiblioteca.ts` (23/12). `null` se o
 * catálogo não respondeu. Sem cache: cada música só se pergunta uma vez.
 */
export async function versoesNoCatalogo(pergunta: string): Promise<DoCatalogo[] | null> {
  const r = await pedir<{ data?: any[] }>(`/search?q=${encodeURIComponent(pergunta.slice(0, 120))}&limit=25`);
  if (!r || !Array.isArray(r.data)) return null;
  return r.data.map((f) => ({
    titulo: String(f?.title ?? ''), artista: String(f?.artist?.name ?? ''),
    duracaoSec: typeof f?.duration === 'number' ? f.duration : null,
    conteudo: f?.explicit_lyrics === true ? 1 : Number(f?.explicit_content_lyrics) || 0,
  }));
}

export type Vizinhanca = {
  artista: ArtistaDoCatalogo;
  semelhantes: ArtistaDoCatalogo[];
};

const paraArtista = (a: any): ArtistaDoCatalogo => ({
  id: a.id, nome: a.name ?? '', fas: a.nb_fan ?? 0,
});

/**
 * Este nome é um artista, e quem se parece com ele?
 *
 * **É aqui que mora a defesa contra o "999 Music".** Não basta o nome existir
 * no catálogo — esse existe lá, com zero fãs. O que se exige é que tenha
 * **vizinhança**: que o catálogo saiba dizer com quem ele se parece. Um canal
 * agregador não tem, porque ninguém o ouve ao lado de nada.
 *
 * Medido antes de escrever isto, com 15 nomes de canal e 18 artistas: os
 * canais deram todos 0 semelhantes e os artistas deram todos 20. A única
 * excepção foi o "Topic" — que dá 20, e com razão, porque além de ser o sufixo
 * dos canais automáticos do YouTube é também um DJ alemão a sério.
 *
 * Percorre os candidatos por audiência até um ter vizinhança, em vez de julgar
 * só o primeiro: procurar "Xutos e Pontapes" devolve o homónimo de 1732 fãs à
 * frente da banda de 70 mil, e desistir no primeiro perdia a banda.
 */
const emCurso = new Map<string, Promise<Vizinhanca | null>>();

export function vizinhancaDe(nome: string): Promise<Vizinhanca | null> {
  const chave = chaveDeCatalogo(nome);
  const pendente = emCurso.get(chave);
  if (pendente) return pendente;
  const pedido = consultarVizinhanca(nome)
    .then((v) => { conhecerParecidos(v); return v; })
    .finally(() => emCurso.delete(chave));
  emCurso.set(chave, pedido);
  return pedido;
}

async function consultarVizinhanca(nome: string): Promise<Vizinhanca | null> {
  const limpo = (nome ?? '').trim();
  if (!limpo) return null;

  // v2 invalida os negativos antigos que também podiam significar «sem rede».
  const chaveCache = `deezer:vizinhanca:v2:${chaveDeCatalogo(limpo)}`;
  const guardado = await cacheGet<Vizinhanca | { nao: true }>(chaveCache, VALIDADE, { memoria: true });
  if (guardado) return 'nao' in guardado ? null : guardado;

  const busca = await pedir<{ data?: any[] }>(
    `/search/artist?q=${encodeURIComponent(limpo)}&limit=8`,
  );
  // Sem resposta não há evidência para guardar um resultado negativo.
  if (!busca || !Array.isArray(busca.data)) throw new Error('Catalogue unavailable.');
  const candidatos = busca.data.map(paraArtista);

  for (const candidato of candidatosPlausiveis(limpo, candidatos)) {
    const rel = await pedir<{ data?: any[] }>(`/artist/${candidato.id}/related?limit=25`);
    if (!rel || !Array.isArray(rel.data)) throw new Error('Catalogue unavailable.');
    const semelhantes = (rel?.data ?? []).map(paraArtista).filter((a) => a.nome);
    if (semelhantes.length === 0) continue; // <- o crivo
    const achado: Vizinhanca = { artista: candidato, semelhantes };
    await cacheSet(chaveCache, achado);
    return achado;
  }

  // Guardar o "não é artista" é metade da poupança: os nomes maus repetem-se
  // faixa após faixa, e sem isto pagavam-se duas chamadas de cada vez.
  await cacheSet(chaveCache, { nao: true });
  return null;
}

/**
 * Este nome é um artista -- e é O artista que esta pessoa ouve?
 *
 * A `vizinhancaDe` responde à primeira pergunta e fica com o homónimo de mais
 * fãs. Chega para nomes grandes e inequívocos, e falha exatamente no gosto dos
 * amigos do João: o rapper "Cold" virava a banda de nu-metal Cold, o canal
 * "Ryan" um grupo de rock argentino, e o Smart Shuffle trazia os semelhantes
 * DESSES -- o "música horrível que nem faz sentido" de 25/9. Aqui o homónimo
 * só serve se tiver no catálogo uma das músicas que a pessoa guardou dele
 * (`provas`, títulos já limpos). Sem prova, só um nome inequívoco passa
 * (`candidatoInequivoco`); o resto não é âncora de nada.
 *
 * Sem provas (artistas do Spotify ou das escolhas do primeiro dia, que não têm
 * faixas na biblioteca) é a `vizinhancaDe` de sempre: esses nomes vieram de uma
 * fonte que já sabe quem é quem.
 *
 * A decisão fica em cache 30 dias; a negativa só 7 -- a biblioteca cresce, e a
 * próxima música guardada pode ser a prova que faltava.
 */
const confirmadasEmCurso = new Map<string, Promise<Vizinhanca | null>>();
/** O que já se decidiu nesta sessão, para quem precisa da mesma resposta. */
const decididas = new Map<string, Vizinhanca | null>();
const VALIDADE_DA_NEGATIVA = 7 * DIA_MS;

export function vizinhancaConfirmada(nome: string, provas: readonly string[]): Promise<Vizinhanca | null> {
  if (provas.length === 0) return vizinhancaDe(nome);
  const chave = chaveDeCatalogo(nome);
  const pendente = confirmadasEmCurso.get(chave);
  if (pendente) return pendente;
  const pedido = consultarConfirmada(nome, provas)
    .then((v) => { decididas.set(chave, v); conhecerParecidos(v); return v; })
    .finally(() => confirmadasEmCurso.delete(chave));
  confirmadasEmCurso.set(chave, pedido);
  return pedido;
}

/**
 * A resposta da `vizinhancaConfirmada` para este nome, se já foi dada nesta
 * sessão (`undefined` se não). As misturas usam-na para não voltarem a ir ao
 * homónimo por outro caminho.
 */
export function vizinhancaJaDecidida(nome: string): Vizinhanca | null | undefined {
  const chave = chaveDeCatalogo(nome);
  return decididas.has(chave) ? decididas.get(chave)! : undefined;
}

async function consultarConfirmada(nome: string, provas: readonly string[]): Promise<Vizinhanca | null> {
  const limpo = (nome ?? '').trim();
  if (!limpo) return null;
  const chaveCache = `deezer:confirmada:v1:${chaveDeCatalogo(limpo)}`;
  const guardado = await cacheGet<Vizinhanca | { nao: true; em: number }>(chaveCache, VALIDADE, { memoria: true });
  if (guardado) {
    if (!('nao' in guardado)) return guardado;
    if (Date.now() - (guardado.em ?? 0) < VALIDADE_DA_NEGATIVA) return null;
  }

  const busca = await pedir<{ data?: any[] }>(
    `/search/artist?q=${encodeURIComponent(limpo)}&limit=8`,
  );
  if (!busca || !Array.isArray(busca.data)) throw new Error('Catalogue unavailable.');
  const candidatos = candidatosPlausiveis(limpo, busca.data.map(paraArtista));

  // Quem tem, no catálogo, uma das músicas dele. A pesquisa avançada
  // (`artist:"..." track:"..."`) não devolve nada nesta API -- medido a 25/9
  // --, por isso vai a pesquisa simples e o título confere-se aqui.
  const donos = new Set<number>();
  // O dono com o mesmo nome que a pesquisa por nome não trouxe entre os oito
  // (14/12): a Eve japonesa do "Kaikai Kitan" atrás das outras Eve.
  const deFora: ArtistaDoCatalogo[] = [];
  if (candidatos.length > 0) {
    for (const titulo of provas.slice(0, PROVAS_POR_ARTISTA)) {
      const r = await pedir<{ data?: any[] }>(
        `/search?q=${encodeURIComponent(`${limpo} ${titulo}`)}&limit=10`,
      );
      if (!r || !Array.isArray(r.data)) throw new Error('Catalogue unavailable.');
      for (const f of r.data) {
        if (typeof f?.artist?.id === 'number' && tituloProva(f?.title ?? '', titulo)) donos.add(f.artist.id);
      }
      const dono = donoDaMusica(r.data, limpo, titulo);
      if (dono && !candidatos.some((c) => c.id === dono.id) && !deFora.some((c) => c.id === dono.id)) {
        deFora.push({ id: dono.id, nome: String(dono.name), fas: Number(dono.nb_fan) || 0 });
      }
      if (candidatos.some((c) => donos.has(c.id)) || deFora.length > 0) break;
    }
  }

  const provados = candidatosProvados([...candidatos, ...deFora], donos);
  const inequivoco = provados.length === 0 ? candidatoInequivoco(candidatos) : null;
  for (const candidato of provados.length > 0 ? provados : inequivoco ? [inequivoco] : []) {
    const rel = await pedir<{ data?: any[] }>(`/artist/${candidato.id}/related?limit=25`);
    if (!rel || !Array.isArray(rel.data)) throw new Error('Catalogue unavailable.');
    const semelhantes = rel.data.map(paraArtista).filter((a) => a.nome);
    if (semelhantes.length === 0) continue;
    const achado: Vizinhanca = { artista: candidato, semelhantes };
    await cacheSet(chaveCache, achado);
    return achado;
  }
  await cacheSet(chaveCache, { nao: true, em: Date.now() });
  return null;
}

/**
 * Confirma uma grafia corrigida pelo catálogo com a música exata desse artista.
 * Ex.: o Deezer sugere 2hollis para Zhollis, mas só aceitamos a sugestão se
 * houver também uma faixa chamada «poster boy», com o mesmo id de artista.
 * Não funde artistas apenas por semelhança entre os nomes.
 */
const faixasEmCurso = new Map<string, Promise<string | null>>();

export function artistaDaFaixa(titulo: string, nome: string): Promise<string | null> {
  const chave = `deezer:artista-faixa:v1:${chaveDeArtista(titulo)}:${chaveDeCatalogo(nome)}`;
  const emCurso = faixasEmCurso.get(chave);
  if (emCurso) return emCurso;
  const pedido = consultarArtistaDaFaixa(titulo, nome, chave).finally(() => faixasEmCurso.delete(chave));
  faixasEmCurso.set(chave, pedido);
  return pedido;
}

async function consultarArtistaDaFaixa(titulo: string, nome: string, chave: string): Promise<string | null> {
  const guardado = await cacheGet<{ nome: string | null }>(chave, VALIDADE, { memoria: true });
  if (guardado) return guardado.nome;
  const busca = await pedir<{ data?: any[] }>(`/search/artist?q=${encodeURIComponent(nome)}&limit=3`);
  if (!busca || !Array.isArray(busca.data)) throw new Error('Catalogue unavailable.');
  const confirmados = new Set<string>();
  for (const candidato of busca.data) {
    // Pesquisa simples: a avançada (`artist:"..." track:"..."`) devolve sempre
    // zero nesta API (medido a 25/9), e esta confirmação nunca acontecia. A
    // prova continua a ser o id do artista e o título exato, logo abaixo.
    const query = `${String(candidato.name)} ${titulo}`;
    const faixas = await pedir<{ data?: any[] }>(`/search?q=${encodeURIComponent(query)}&limit=10`);
    if (!faixas || !Array.isArray(faixas.data)) throw new Error('Catalogue unavailable.');
    const exata = faixas.data.some((f) => f.artist?.id === candidato.id
      && chaveDeArtista(f.title) === chaveDeArtista(titulo));
    if (!exata) continue;
    const vizinhanca = await vizinhancaDe(candidato.name);
    if (vizinhanca && vizinhanca.artista.id === candidato.id) confirmados.add(vizinhanca.artista.nome);
  }
  const achado = confirmados.size === 1 ? [...confirmados][0] : null;
  await cacheSet(chave, { nome: achado });
  return achado;
}

/** Uma faixa como o catálogo a conhece: título a sério e duração a sério. */
export type FaixaDoCatalogo = {
  titulo: string;
  artista: string;
  duracaoS: number | null;
};

/**
 * As faixas mais ouvidas de um artista.
 *
 * É o que transforma a recomendação de um palpite numa procura: em vez de
 * pesquisar o nome do artista no YouTube e aceitar o que vier — que foi como o
 * catálogo de um canal aleatório entrou na prateleira — passa-se a saber o
 * título exacto e a duração exacta, e a pesquisa vai buscar uma coisa que já se
 * sabe que existe. A duração também resolve de graça o "isto é música ou um
 * vídeo de duas horas?".
 */
export async function topDoArtista(id: number, quantas = 5): Promise<FaixaDoCatalogo[]> {
  const chaveCache = `deezer:top:v1:${id}:${quantas}`;
  const guardado = await cacheGet<FaixaDoCatalogo[]>(chaveCache, VALIDADE, { memoria: true });
  if (guardado) return guardado;

  const r = await pedir<{ data?: any[] }>(`/artist/${id}/top?limit=${quantas}`);
  const faixas: FaixaDoCatalogo[] = (r?.data ?? [])
    .map((t: any) => ({
      titulo: t?.title ?? '',
      artista: t?.artist?.name ?? '',
      duracaoS: typeof t?.duration === 'number' && t.duration > 0 ? t.duration : null,
    }))
    .filter((t: FaixaDoCatalogo) => t.titulo && t.artista);

  if (faixas.length > 0) await cacheSet(chaveCache, faixas);
  return faixas;
}

// ---------------------------------------------------------------------------
// Resolver uma faixa: quem é, como se chama, de que álbum, e a capa
// ---------------------------------------------------------------------------

export type FaixaResolvida = {
  artista: string;
  titulo: string;
  album: string | null;
  /** Do Deezer, e grosso: "Rap/Hip Hop". Null quando nao se sabe. */
  genero: string | null;
  /**
   * O Deezer nao conhece esta faixa -- ou seja, ela nao tem edicao comercial.
   *
   * O Deezer tem o mesmo catalogo licenciado que o Spotify: as mesmas
   * editoras, os mesmos distribuidores. Se ele nao a tem, ela nao esta la.
   */
  semEdicao?: boolean;
  /** O ano do album. Null quando nao se sabe. */
  ano: number | null;
  /** Capa QUADRADA. É a que resolve as barras pretas do YouTube na origem. */
  capa: string | null;
  prova: 'artista' | 'duracao';
  /**
   * O id do artista principal no Deezer (15/12, `supabase/artista-do-catalogo.sql`):
   * é ele, e não o nome, que diz quem é o artista (os dois Isak). Um número: sabe-se;
   * `null` ou ausente: ainda não se sabe; `0`: só no aparelho, já se procurou e não
   * há (não se volta a procurar).
   */
  artistaId?: number | null;
};

type FaixaDeezer = {
  title?: string; duration?: number;
  artist?: { id?: number; name?: string };
  album?: { id?: number; title?: string; cover_big?: string; cover_xl?: string };
};

const paraCandidato = (d: FaixaDeezer): Candidato => ({
  titulo: d.title ?? '',
  artista: d.artist?.name ?? '',
  album: d.album?.title ?? null,
  // O id do album vinha aqui desde sempre e era deitado fora. E ele que abre a
  // porta ao genero e ao ano -- ver `detalhesDoAlbum`.
  albumId: d.album?.id ?? null,
  // O do artista também vinha e era deitado fora (15/12): é o que separa os homónimos.
  artistaId: typeof d.artist?.id === 'number' && d.artist.id > 0 ? d.artist.id : null,
  capa: d.album?.cover_xl || d.album?.cover_big || null,
  duracao: d.duration ?? null,
});

/**
 * O genero e o ano de um album.
 *
 * **Uma chamada por ALBUM, e nao por faixa.** Um album tem dez faixas, os
 * albuns repetem-se muito dentro de uma biblioteca, e o resultado fica na
 * cache partilhada. Na pratica e uma ida a rede por cada cinco a dez faixas
 * novas, uma vez.
 *
 * O genero do Deezer e grosso -- "Rap/Hip Hop", nao "Trap". Serve para
 * agrupar; para as palavras que as pessoas usam mesmo era preciso outra fonte
 * de etiquetas.
 *
 * Falha em silencio: sem album, sem rede, ou com uma resposta estranha, a
 * faixa fica sem genero e sem ano -- que e a verdade, e melhor do que inventar.
 */
export async function detalhesDoAlbum(
  id: number | null | undefined,
): Promise<{ genero: string | null; ano: number | null }> {
  const vazio = { genero: null, ano: null };
  if (!id || !Number.isFinite(id)) return vazio;

  const chaveCache = `deezer:album:v1:${id}`;
  const guardado = await cacheGet<{ genero: string | null; ano: number | null }>(chaveCache, VALIDADE, { memoria: true });
  if (guardado) return guardado;

  const r = await pedir<{ genres?: { data?: { name?: string }[] }; release_date?: string }>(
    `/album/${id}`,
  );
  if (!r) return vazio;

  const genero = r.genres?.data?.find((g) => g?.name)?.name ?? null;
  // O `release_date` vem como "2019-05-17". Um ano fora do plausivel e um erro
  // de leitura, e nao um album antigo.
  const ano = Number.parseInt(String(r.release_date ?? '').slice(0, 4), 10);
  const detalhes = {
    genero: genero ? genero.slice(0, 60) : null,
    ano: Number.isFinite(ano) && ano >= 1900 && ano <= 2100 ? ano : null,
  };
  if (detalhes.genero || detalhes.ano) await cacheSet(chaveCache, detalhes);
  return detalhes;
}

export const CATALOGO_SEM_RESPOSTA = 'O catálogo não respondeu';

/**
 * O que o catálogo confirma sobre uma faixa nossa, ou null.
 *
 * Duas buscas, e a segunda só existe por causa das faixas cujo artista a app
 * não conseguiu adivinhar — que são precisamente as que mais precisam disto.
 * As regras de aceitação estão em `lib/catalogoDaFaixa.ts`, com a medição que
 * as justifica: aceitar o primeiro resultado por título dava um erro em cada
 * quatro, e um metadado errado é pior do que nenhum.
 */
export async function resolverFaixa(local: FaixaLocal): Promise<FaixaResolvida | null> {
  const titulo = local.titulo.trim();
  if (!titulo) return null;

  const mesmaChave = (a: string, b: string) =>
    !!chaveDeArtista(a) && chaveDeArtista(a) === chaveDeArtista(b);

  const tentar = async (procura: string) => {
    const r = await pedir<{ data?: FaixaDeezer[] }>(`/search?limit=5&q=${encodeURIComponent(procura)}`);
    // Sem resposta não é "não existe" (24/12): quem chama grava o "não existe" na tabela
    // de TODA a gente, e um catálogo em baixo dava músicas por perdidas para sempre.
    if (!r) throw new Error(CATALOGO_SEM_RESPOSTA);
    const candidatos = (r.data ?? []).map(paraCandidato);
    return escolher(local, candidatos, mesmaChave);
  };

  let achado = local.artistaFiavel ? await tentar(`${local.artista} ${titulo}`) : null;
  // Sem artista fiável, ou com ele a não dar nada, procura-se só pelo título.
  // A aceitação por duração é o que impede um `So What` de virar P!nk.
  if (!achado) achado = await tentar(titulo);
  if (!achado) return null;

  const { candidato, prova } = achado;
  // O album so se pede DEPOIS de haver vencedor: pedi-lo para cada candidato
  // multiplicava as chamadas por cinco para deitar fora quatro.
  const { genero, ano } = await detalhesDoAlbum(candidato.albumId).catch(() => ({ genero: null, ano: null }));
  return {
    artista: candidato.artista,
    titulo: candidato.titulo,
    album: candidato.album ?? null,
    genero,
    ano,
    capa: candidato.capa ?? null,
    prova,
    artistaId: candidato.artistaId ?? null,
  };
}

/** O que a página de um artista aberto pelo id mostra do catálogo (15/12). */
export type ArtistaPorId = { foto: string | null; fas: number | null; semelhantes: ArtistaDoCatalogo[] };
const porIdEmMemoria = new Map<number, Promise<ArtistaPorId | null>>();

/**
 * Um artista pelo id do catálogo (15/12): a foto, os fãs e os parecidos, sem
 * adivinhar pelo nome. É o caminho da página de um homónimo (o outro Isak), onde
 * o nome daria o da biblioteca. Dois pedidos ao Deezer, guardados em memória pela
 * sessão: um id é sempre o mesmo artista, e é raro abrir-se uma página assim.
 */
export function artistaPorId(id: number): Promise<ArtistaPorId | null> {
  if (!Number.isInteger(id) || id <= 0) return Promise.resolve(null);
  let pedido = porIdEmMemoria.get(id);
  if (!pedido) {
    pedido = (async () => {
      const [a, rel] = await Promise.all([
        pedir<any>(`/artist/${id}`),
        pedir<{ data?: any[] }>(`/artist/${id}/related?limit=25`),
      ]);
      if (!a || typeof a !== 'object') return null;
      return {
        foto: fotoDoCatalogo(a),
        fas: Number(a.nb_fan) || null,
        semelhantes: Array.isArray(rel?.data) ? rel.data.map(paraArtista).filter((x) => x.nome) : [],
      };
    })().catch(() => null);
    porIdEmMemoria.set(id, pedido);
    // Uma falha (sem rede) não fica guardada.
    void pedido.then((r) => { if (!r) porIdEmMemoria.delete(id); });
  }
  return pedido;
}

/**
 * O id do artista de uma faixa que o catálogo já resolveu sem ele (15/12): as
 * linhas de antes da coluna `artista_id`. Uma pesquisa ao Deezer, e só vale o
 * dono da MESMA música com o MESMO nome (`donoDaMusica`): o que se guardou na
 * linha não muda. `null`: o catálogo não respondeu (sem rede); `0`: respondeu
 * e não há.
 */
export async function idDoArtistaResolvido(achado: Pick<FaixaResolvida, 'artista' | 'titulo'>): Promise<number | null> {
  const nome = (achado.artista ?? '').trim();
  const titulo = (achado.titulo ?? '').trim();
  if (!nome || !titulo) return 0;
  const r = await pedir<{ data?: any[] }>(`/search?q=${encodeURIComponent(`${nome} ${titulo}`)}&limit=10`);
  if (!r || !Array.isArray(r.data)) return null;
  return donoDaMusica(r.data, nome, titulo)?.id ?? 0;
}

/**
 * Os vizinhos de varios artistas teus, em chaves canonicas.
 *
 * E o sinal de que o `lib/estilos.ts` precisa para agrupar: dois artistas que
 * partilham vizinhos sao do mesmo estilo. Nao pede nada de novo -- o
 * `vizinhancaDe` ja foi chamado pela descoberta para estes mesmos artistas, e
 * a resposta vive na cache partilhada (`deezer:vizinhanca:v2:*`) e no mapa de
 * pedidos em curso. Com a cache quente isto nao vai a rede uma unica vez.
 *
 * Quem o catalogo nao conhecer simplesmente nao entra no mapa, e o agrupamento
 * deixa-o de fora -- que e o correcto: sem vizinhos nao ha como saber com quem
 * ele se parece.
 */
export async function vizinhosPorArtista(
  nomes: readonly string[],
): Promise<Map<string, string[]>> {
  const saida = new Map<string, string[]>();
  await Promise.all(nomes.map(async (nome) => {
    const vizinhanca = await vizinhancaDe(nome).catch(() => null);
    if (!vizinhanca) return;
    saida.set(
      chaveDeCatalogo(nome),
      vizinhanca.semelhantes.map((a) => chaveDeCatalogo(a.nome)).filter(Boolean),
    );
  }));
  return saida;
}

/**
 * Procura artistas pelo nome, para quem esta a escolher.
 *
 * Usa a MESMA forma de pesquisa que a `vizinhancaDe` ja usa -- nao ha caminho
 * novo a acrescentar a ponte do Electron. Ordena por audiencia, que e o que
 * poe o artista a serio a frente do homonimo com mil fas.
 */
/**
 * Os artistas mais ouvidos no catálogo agora, para o questionário da primeira
 * vez ter caras à escolha antes de alguém escrever (26/9). Um pedido só.
 */
export async function artistasEmAlta(quantos = 18): Promise<{ nome: string; capa: string | null }[]> {
  const r = await pedir<{ data?: any[] }>(`/chart/0/artists?limit=${Math.min(50, Math.max(1, quantos))}`);
  return (r?.data ?? [])
    .filter((a) => a?.name)
    .slice(0, quantos)
    .map((a) => ({ nome: String(a.name), capa: a.picture_medium ?? a.picture ?? null }));
}

export async function procurarArtistas(
  nome: string,
  quantos = 12,
): Promise<{ nome: string; capa: string | null }[]> {
  const limpo = (nome ?? '').trim();
  if (limpo.length < 2) return [];
  const r = await pedir<{ data?: any[] }>(
    `/search/artist?q=${encodeURIComponent(limpo)}&limit=${Math.min(25, Math.max(1, quantos))}`,
  );
  return (r?.data ?? [])
    .filter((a) => a?.name)
    .sort((a, b) => (b?.nb_fan ?? 0) - (a?.nb_fan ?? 0))
    .slice(0, quantos)
    .map((a) => ({ nome: String(a.name), capa: a.picture_medium ?? a.picture ?? null }));
}

/**
 * A foto de um artista, para a página dele (27/9), as grelhas, as capas da Home e
 * o leitor do PC. Só a de QUEM se sabe que é (14/12, o "KoRn" com a cara de um
 * duo tailandês de 108 fãs): escolhia-se pelo nome, o homónimo com mais fãs, e
 * quando o artista a sério não estava no catálogo (ou estava escrito de outra
 * maneira, "KoЯn") ficava a cara de um desconhecido, guardada 30 dias. Agora:
 *
 * 1. As músicas dele na biblioteca provam quem é (`donoDaMusica`): a foto é a
 *    do dono delas no catálogo, com o mesmo nome.
 * 2. Sem músicas (um artista da Home ou do Discover que não é teu): o que o
 *    próprio catálogo deu como parecido, ou um nome sem dúvidas (`fotoSemProvas`).
 * 3. Nada disso: nenhuma foto, e quem a desenha mostra a capa dele.
 *
 * Uma decisão sem músicas é fraca: quando a biblioteca as tiver, decide-se outra
 * vez. Não passa pelo Supabase: são pedidos ao catálogo, e o resultado fica no
 * aparelho.
 */
const fotos = new Map<string, Promise<string | null>>();

/**
 * As fotos que já se sabem, no APARELHO (23/10). A grelha dos Artists passou a
 * mostrar a foto de cada um, a mesma da página dele ("as imagens continuam
 * diferentes de fora para dentro"), e sem isto eram até dois pedidos ao
 * catálogo por artista a cada sessão. Uma foto vale 30 dias; "não tem foto"
 * (o catálogo respondeu, e não havia) vale 7; uma falha de rede não fica. É o
 * AsyncStorage, e não o `yt_cache` do Supabase: nenhum pedido a mais lá.
 *
 * v2 (14/12): as da v1 foram escolhidas só pelo nome, e algumas são de outra
 * pessoa. Cada aparelho escolhe-as todas outra vez, com a regra nova.
 */
const CHAVE_DAS_FOTOS = 'duotone:fotos-dos-artistas:v2';
const CHAVES_ANTIGAS_DAS_FOTOS = ['duotone:fotos-dos-artistas:v1'];
const VALIDADE_DA_FOTO = 30 * DIA_MS;
const VALIDADE_SEM_FOTO = 7 * DIA_MS;
type FotoConhecida = FotoDecidida & {
  em: number;
  /** O artista é o maior com este nome no catálogo (o Poster precisa disto). */
  semRival?: boolean;
  /** A foto do canal dele (`lembrarFotoDoCanal`). Uma de canal sem esta marca é de antes de 22/12. */
  doCanal?: boolean;
};
const conhecidas = new Map<string, FotoConhecida>();
let fotosLidas: Promise<void> | null = null;
let gravarFotos: ReturnType<typeof setTimeout> | undefined;

function lerFotosDoDisco(): Promise<void> {
  if (!fotosLidas) {
    fotosLidas = AsyncStorage.getItem(CHAVE_DAS_FOTOS).then((texto) => {
      if (!texto) return;
      for (const [k, v] of JSON.parse(texto) as [string, FotoConhecida][]) {
        if (conhecidas.has(k) || !v || typeof v.em !== 'number') continue;
        // As de canal guardadas até 22/12 podem ser a capa de uma música (a do Isak): fica "sem foto".
        conhecidas.set(k, v.url && !v.doCanal && eFotoDeCanal(v.url) ? { ...v, url: null } : v);
      }
    }).catch(() => {});
    for (const k of CHAVES_ANTIGAS_DAS_FOTOS) void AsyncStorage.removeItem(k).catch(() => {});
  }
  return fotosLidas;
}
const aindaVale = (f: FotoConhecida | undefined): f is FotoConhecida =>
  !!f && Date.now() - f.em < (f.url ? VALIDADE_DA_FOTO : VALIDADE_SEM_FOTO);
function lembrarFoto(chave: string, f: FotoDecidida & { semRival?: boolean; doCanal?: boolean }, em = Date.now()) {
  conhecidas.set(chave, { ...f, em });
  // Uma escrita por rajada (uma grelha pede várias de seguida), e não uma por foto.
  clearTimeout(gravarFotos);
  gravarFotos = setTimeout(() => {
    void AsyncStorage.setItem(CHAVE_DAS_FOTOS, JSON.stringify([...conhecidas])).catch(() => {});
  }, 1500);
}

/**
 * As músicas de cada artista, para provar quem ele é (14/12). Chegam com a
 * biblioteca (`conhecerAsMusicas`, chamado ao lê-la); o índice só se faz quando
 * uma foto precisa dele, uma vez por lista, e não por artista.
 */
let ultimaLista: readonly FaixaParaAprender[] = [];
let maiorLista: readonly FaixaParaAprender[] = [];
/** O índice pronto (o da lista anterior, enquanto o novo se faz). */
let musicasPorArtista: Map<string, string[]> | null = null;
let indiceAFazer: Promise<void> | null = null;
let geracaoDoIndice = 0;
/** Quantas músicas por bocado: 5000 de seguida são ~100 ms no PC, mais no iPhone. */
const BOCADO_DO_INDICE = 250;

export function conhecerAsMusicas(faixas: readonly FaixaParaAprender[]): void {
  if (!faixas.length || faixas === ultimaLista) return;
  // A última e a maior: as gostadas, lidas mais vezes, não tiram do índice as
  // músicas das playlists (a biblioteca alargada).
  ultimaLista = faixas;
  if (faixas.length >= maiorLista.length) maiorLista = faixas;
  indiceAFazer = null;
  geracaoDoIndice++;
}

/** O índice das músicas, feito aos bocados, a ceder à interface entre eles. */
function indiceDasMusicas(): Promise<void> {
  if (!indiceAFazer) {
    const geracao = geracaoDoIndice;
    const listas = ultimaLista === maiorLista ? [ultimaLista] : [ultimaLista, maiorLista];
    indiceAFazer = (async () => {
      const principais = new Map<string, string[]>();
      const outras = new Map<string, string[]>();
      for (const lista of listas) {
        for (let i = 0; i < lista.length; i += BOCADO_DO_INDICE) {
          if (i > 0) await cederParaInterface();
          medirTrabalho('fotos.indice', () => {
            for (const faixa of lista.slice(i, i + BOCADO_DO_INDICE)) {
              const titulo = tituloNoLeitor(faixa);
              if (!titulo) continue;
              artistasDaFaixa(faixa).forEach((n, j) => {
                const k = chaveDeCatalogo(n);
                if (!k) return;
                const mapa = j === 0 ? principais : outras;
                const ja = mapa.get(k) ?? [];
                if (ja.length < PROVAS_POR_ARTISTA && !ja.includes(titulo)) mapa.set(k, [...ja, titulo]);
              });
            }
          });
        }
      }
      // Chegou outra lista entretanto: este índice já não é o dela.
      if (geracao !== geracaoDoIndice) return;
      const indice = new Map<string, string[]>();
      for (const k of new Set([...principais.keys(), ...outras.keys()])) {
        indice.set(k, [...(principais.get(k) ?? []), ...(outras.get(k) ?? [])].slice(0, PROVAS_POR_ARTISTA));
      }
      musicasPorArtista = indice;
    })().catch(() => {});
  }
  return indiceAFazer;
}

/**
 * Os títulos que provam quem é este artista: primeiro os dele, depois aqueles em
 * que entra. Do índice que já está pronto; sem ele, nenhum (e começa a fazer-se).
 */
function musicasDoArtista(nome: string): string[] {
  void indiceDasMusicas();
  return musicasPorArtista?.get(chaveDeCatalogo(nome)) ?? [];
}

/**
 * Os artistas que o próprio catálogo deu como parecidos com outro: esses nomes já
 * dizem quem são (o id), e um "Fans also like" abre a página do certo.
 */
const parecidosConhecidos = new Map<string, number>();
function conhecerParecidos(v: Vizinhanca | null) {
  for (const a of v?.semelhantes ?? []) {
    const k = chaveDeCatalogo(a.nome);
    if (k && typeof a.id === 'number' && !parecidosConhecidos.has(k)) parecidosConhecidos.set(k, a.id);
  }
}

/** Os nomes cuja foto fraca já se decidiu outra vez nesta sessão, com as músicas. */
const revistas = new Set<string>();
/** Uma foto fraca com músicas que a podem provar: decide-se outra vez. */
const porRever = (chave: string, f: FotoConhecida, nome: string) =>
  !f.forte && !revistas.has(chave) && musicasDoArtista(nome).length > 0;

/**
 * A foto de um artista se já se souber, sem esperar: a grelha e a página
 * desenham-na logo, em vez de passarem pela capa. `undefined`: ainda não se
 * sabe (e começa-se a ler o disco); `null`: sabe-se que não tem.
 */
export function fotoJaConhecida(nome: string): string | null | undefined {
  const minha = fotosDaPessoa.escolhida(nome);
  if (minha) return minha;
  const f = fotoOficialJaConhecida(nome);
  return f === null ? fotosDaPessoa.deVideo(nome) : f;
}

/**
 * As fotos que não são do catálogo (22/12, `state/fotosDosArtistas.ts`): a que a pessoa
 * escolheu ganha a tudo, e a de um vídeo dele só entra quando não há nenhuma. Ligadas
 * por quem as guarda, para o catálogo não conhecer a conta.
 */
let fotosDaPessoa: { escolhida: (nome: string) => string | null; deVideo: (nome: string) => string | null } = { escolhida: () => null, deVideo: () => null };
export function ligarFotosDaPessoa(ler: typeof fotosDaPessoa): void { fotosDaPessoa = ler; }

export async function fotoDoArtista(nome: string): Promise<string | null> {
  return fotosDaPessoa.escolhida(nome) ?? await fotoOficialDoArtista(nome) ?? fotosDaPessoa.deVideo(nome);
}

/** Só a do catálogo (ou a do canal dele): a que a página de um artista mostra como original. */
export function fotoOficialJaConhecida(nome: string): string | null | undefined {
  void lerFotosDoDisco();
  const chave = chaveDeCatalogo(nome ?? '');
  const f = conhecidas.get(chave);
  return aindaVale(f) && !porRever(chave, f, nome) ? f.url : undefined;
}

export function fotoOficialDoArtista(nome: string): Promise<string | null> {
  const chave = chaveDeCatalogo(nome ?? '');
  if (!chave) return Promise.resolve(null);
  const jaVem = fotos.get(chave);
  if (jaVem) return jaVem;
  const pedido = (async () => {
    await lerFotosDoDisco();
    const forte = conhecidas.get(chave);
    if (aindaVale(forte) && forte.forte) return forte.url;
    await indiceDasMusicas();
    const guardada = conhecidas.get(chave);
    if (aindaVale(guardada) && !porRever(chave, guardada, nome)) return guardada.url;
    const provas = musicasDoArtista(nome);
    const decidida = await decidirFoto(nome.trim(), chave, provas);
    // Sem resposta (rede, limite): não se sabe, e a próxima vez pergunta outra vez.
    if (!decidida) return aindaVale(guardada) ? guardada.url : null;
    if (provas.length) revistas.add(chave);
    lembrarFoto(chave, decidida);
    return decidida.url;
  })().catch(() => null);
  fotos.set(chave, pedido);
  // Só uma decisão forte fica para a sessão: a fraca, ou nenhuma, volta a ver-se
  // na próxima vez (sem pedidos, se as músicas ainda não a puderem provar).
  void pedido.then(() => { if (!conhecidas.get(chave)?.forte) fotos.delete(chave); });
  return pedido;
}

/**
 * A foto do canal dele quando o catálogo não tem nenhuma (15/12, o João: o Isak
 * ficava com a capa de uma música). O catálogo provou quem é e que esse não tem
 * foto (a silhueta); o canal foi escolhido pelas mesmas músicas, por isso a cara
 * é a dele. Fica no lugar do "sem foto", para a grelha, a Home e o About
 * mostrarem a mesma da página. Só o iPhone a guarda: no PC estas imagens só se
 * pedem sem Referer (`CapaSemReferer`) e não se leem num canvas.
 *
 * É sempre a foto que o artista pôs no canal dele (`api/avatarDoCanal.ts`), e
 * nunca a imagem do canal no YouTube Music nem a de um canal automático, que são
 * a capa de uma música (22/12). Não troca uma foto do catálogo nem uma ausência
 * fraca.
 */
export function lembrarFotoDoCanal(nome: string, url: string): void {
  const chave = chaveDeCatalogo(nome ?? '');
  const f = conhecidas.get(chave);
  if (!chave || !eFotoDeCanal(url) || !aindaVale(f) || !f.forte || f.url === url) return;
  if (f.url !== null && !f.doCanal) return;
  lembrarFoto(chave, { url, forte: true, doCanal: true });
  fotos.delete(chave);
}

/** `null`: o catálogo não respondeu, e nada se decide. */
async function decidirFoto(nome: string, chave: string, provas: readonly string[]): Promise<(FotoDecidida & { semRival?: boolean }) | null> {
  // A decisão das recomendações, com as mesmas provas: o artista já se sabe.
  const decidida = vizinhancaJaDecidida(nome);
  if (decidida?.artista?.id) {
    const a = await pedir<any>(`/artist/${decidida.artista.id}`);
    if (a) return { url: fotoDoCatalogo(a), forte: true, id: decidida.artista.id };
  }
  for (const titulo of provas) {
    const r = await pedir<{ data?: any[] }>(`/search?q=${encodeURIComponent(`${nome} ${titulo}`)}&limit=10`);
    if (!r || !Array.isArray(r.data)) return null;
    const dono = donoDaMusica(r.data, nome, titulo);
    if (dono) return { url: fotoDoCatalogo(dono), forte: true, id: dono.id };
  }
  const parecido = provas.length ? undefined : parecidosConhecidos.get(chave);
  if (parecido) {
    const a = await pedir<any>(`/artist/${parecido}`);
    if (a) return { url: fotoDoCatalogo(a), forte: false, id: parecido };
  }
  const busca = await pedir<{ data?: any[] }>(`/search/artist?q=${encodeURIComponent(nome)}&limit=8`);
  if (!busca || !Array.isArray(busca.data)) return null;
  const semProvas = fotoSemProvas(busca.data, nome);
  // As músicas não provaram nenhum com este nome (estão só no YouTube, ou o
  // catálogo tem-nas de outro): só um nome sem dúvidas serve, e "não tem foto"
  // é uma resposta.
  if (provas.length && !semProvas.forte) return { url: null, forte: true };
  return semProvas.forte ? { ...semProvas, semRival: true } : semProvas;
}

/**
 * Pode procurar-se a cara deste artista NOUTRO sítio só pelo nome (o Poster do
 * leitor, no TheAudioDB)? Só quando se sabe quem é e é o maior com este nome:
 * com a Eve japonesa ou o Isak das músicas, o nome no TheAudioDB dava a rapper
 * e outro Isak. Uma pergunta ao catálogo por artista, guardada com a foto.
 */
export async function nomeSemConfusao(nome: string): Promise<boolean> {
  const chave = chaveDeCatalogo(nome ?? '');
  if (!chave || !(await fotoOficialDoArtista(nome))) return false;
  const f = conhecidas.get(chave);
  if (!f?.forte || typeof f.id !== 'number') return false;
  if (typeof f.semRival === 'boolean') return f.semRival;
  const busca = await pedir<{ data?: any[] }>(`/search/artist?q=${encodeURIComponent(nome.trim())}&limit=8`);
  if (!busca || !Array.isArray(busca.data)) return false;
  const maior = candidatosPlausiveis(nome, busca.data.map(paraArtista))[0];
  const semRival = maior?.id === f.id;
  lembrarFoto(chave, { url: f.url, forte: f.forte, id: f.id, semRival }, f.em);
  return semRival;
}
