import { useConnectivity } from '../state/connectivity';
import { feedbackReady,filterSuggestions } from '../state/recommendationFeedback';
import { chaveDeArtista, displayArtist } from '../lib/artistName';
import { pareceMusica } from '../lib/musica';
import {
  filterRadioCandidates,
  JANELA_DAS_OUVIDAS_MS,
  limitarMesmoArtista,
  loteSemRepetir,
  ouvidaEm,
  onlyPlausibleMusic,
  porPopularidade,
  RADIO_BATCH,
  seedArtists,
  shuffleCandidates,
} from '../lib/radio';
import { chavesDaMusica, chavesDeTodas } from '../lib/identidadeDaMusica';
import { foiSugeridaRecentemente } from '../lib/smartShuffle';
import { trackKey } from '../lib/shuffle';
import { getLibrary } from './library';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { paginaDoArtista } from './albunsDoArtista';
import { lerRadioPeloYtMusic, radioJaLido, reproducoesConhecidas } from './ytMusic';
import { emRecuo } from '../lib/pedidosAoYouTube';
import type { Track } from '../types';
import { misturarPorFamiliaridade } from '../lib/contextoDaDescoberta';
import { candidatasParaDescoberta } from './descoberta';
import { lerPerfilDeRecomendacoes, type PerfilDeRecomendacoes } from './perfilDeRecomendacoes';
import { idDaConta } from '../lib/idDaConta';
import { filtroDeExplicitas } from '../state/versoesClean';
import { eCensurada, procurarCensuradas, versaoDeAudio } from './versaoDeAudio';

/**
 * O perfil de escuta (uma RPC ao Supabase) guardado 10 min, por conta (16/10,
 * logs): era pedido em CADA tentativa de cada lote -- até sete quando as
 * parecidas secam. Uma falha não fica guardada.
 */
const PERFIL_VALE_MS = 10 * 60 * 1000;
let perfilGuardado: { conta: string | null; ate: number; pedido: Promise<PerfilDeRecomendacoes | null> } | null = null;
async function perfilDoRadio(): Promise<PerfilDeRecomendacoes | null> {
  const conta = await idDaConta().catch(() => null);
  const agora = Date.now();
  if (perfilGuardado && perfilGuardado.conta === conta && perfilGuardado.ate > agora) return perfilGuardado.pedido;
  const pedido = lerPerfilDeRecomendacoes().catch(() => null);
  const este = { conta, ate: agora + PERFIL_VALE_MS, pedido };
  perfilGuardado = este;
  void pedido.then((p) => { if (!p && perfilGuardado === este) perfilGuardado = null; });
  return pedido;
}

/** O rádio de UMA música no YouTube Music (`RDAMVM<id>`). */
const mistura = (videoId: string) => ({ playlistId: `RDAMVM${videoId}`, videoId, params: null });
const temRadio = (t: Track) => t.source === 'youtube' && /^[\w-]{11}$/.test(t.sourceId);

/**
 * As parecidas com estas músicas, para o Smart Shuffle quando o catálogo não conhece
 * os artistas (24/12): os rádios já lidos (2 h, sem pedidos) e, no máximo, UM novo.
 * Alternadas entre as sementes, duas por artista, cada uma com a música que a trouxe.
 */
export async function radioDasMusicas(sementes: readonly Track[]): Promise<{ track: Track; semente: Track }[]> {
  const comVideo = sementes.filter(temRadio);
  // De cada uma, o rádio da faixa de áudio (29/12, `versaoDeAudio`): o do videoclipe traz censuradas.
  const deOnde = new Map<Track, string>();
  for (const t of comVideo) deOnde.set(t, await versaoDeAudio(t, false) ?? t.sourceId);
  const daqui = (t: Track) => mistura(deOnde.get(t) ?? t.sourceId);
  const porLer = comVideo.find((t) => !radioJaLido(daqui(t)));
  if (porLer && !emRecuo() && !useConnectivity.getState().offline) {
    try {
      deOnde.set(porLer, await versaoDeAudio(porLer, true) ?? porLer.sourceId);
      if (!radioJaLido(daqui(porLer))) await lerRadioPeloYtMusic(daqui(porLer));
    } catch { /* ficam os já lidos */ }
  }
  const semExplicitas = await filtroDeExplicitas();
  // A faixa de áudio da própria semente é ela mesma, com outro id.
  const aMesma = (a: Track, b: Track) => trackKey(a) === trackKey(b) || chavesDaMusica(a).some((k) => chavesDaMusica(b).includes(k));
  const listas = comVideo.map((semente) => semExplicitas(radioJaLido(daqui(semente)) ?? [])
    .filter((t) => pareceMusica(t) && !eCensurada(t.sourceId) && !aMesma(t, semente)).map((track) => ({ track, semente })));
  const porArtista = new Map<string, number>(), vistas = new Set<string>();
  const saida: { track: Track; semente: Track }[] = [];
  for (let i = 0; listas.some((l) => i < l.length); i++) for (const lista of listas) {
    const c = lista[i];
    if (!c || vistas.has(trackKey(c.track))) continue;
    const a = chaveDeArtista(displayArtist(c.track)), n = porArtista.get(a) ?? 0;
    if (n >= 2) continue;
    porArtista.set(a, n + 1); vistas.add(trackKey(c.track));
    saida.push(c);
  }
  return saida.slice(0, 24);
}

export type PedidoDoRadio = {
  /** Alguém carregou no Radio: mesmo com o YouTube a recusar (`emRecuo`), pergunta uma vez. */
  aMao?: boolean;
  /**
   * Quantos rádios NOVOS se podem ler, e os vídeos que não o têm (um upload): partilhado entre
   * as tentativas de um pedido, para cada uma ir a outra semente em vez de repetir a pergunta.
   */
  leituras?: { restam: number; semRadio?: Set<string> };
};

/**
 * De onde sai a música do rádio, por ordem de preferência.
 *
 * 1. A biblioteca, pelos mesmos artistas. 2. O rádio da própria música no YouTube
 * Music (primeiro desde 29/12). 3. Os SEMELHANTES do catálogo (a descoberta do Smart
 * Shuffle, estrita: parte só do que está a tocar). 4. A página musical do artista,
 * confirmado pelas músicas dele. 5. O rádio de outras dele e das parecidas.
 *
 * **Nunca o Flow geral do perfil** (15/10). Era a segunda fonte até 25/9, e era
 * ele que fazia a fila "nunca ser parecida" (João: "se clico em Morad deve ser
 * desse género"): são as favoritas de sempre mais 30% ao acaso -- o gosto
 * geral, e não o da música que se ouvia. Depois ficou como último recurso do
 * autoplay do fim da fila, e era por aí que a fila saltava do Isak para a Katy
 * Perry: bastava o lote parecido não chegar às dez (a memória de 30 dias vai
 * gastando as parecidas de um artista) para o resto vir do gosto geral. Um
 * lote curto e parecido é melhor; o autoplay volta a encher na faixa seguinte.
 *
 * `jaDescobertas`: as identidades das músicas descobertas nos últimos 30 dias
 * (a memória do Smart Shuffle, que o rádio também passou a alimentar -- 28/9).
 * Sem elas o rádio repunha sempre as mesmas novas; ver `loteSemRepetir`.
 *
 * `ouvidas` (15/10): identidade -> quando se ouviu pela última vez (o
 * histórico de escutas do aparelho, que viaja entre os dois). O que se ouviu
 * nas últimas 24 h não volta, as tuas incluídas; e quando repetir é a única
 * saída, vão as ouvidas há mais tempo.
 */
export async function fetchRadioTracks(
  seeds: Track[],
  exclude: Track[],
  limit: number = RADIO_BATCH,
  jaDescobertas: ReadonlySet<string> = new Set(),
  context: 'automatic' | 'session' = 'automatic',
  ouvidas: ReadonlyMap<string, number> = new Map(),
  { aMao = false, leituras = { restam: 1 } }: PedidoDoRadio = {},
): Promise<Track[]> {
  if(useConnectivity.getState().offline)return [];
  await feedbackReady();
  // "Allow explicit content" desligado (1/12): a clean no lugar da explícita
  // conhecida, e as marcadas saltam-se. Ligado (29/12): ao contrário, e sem as censuradas.
  const semExplicitas = await filtroDeExplicitas();
  const artists = seedArtists(seeds, displayArtist);
  const pool: Track[] = [];
  let library:Track[]=[];
  // Da cache partilhada: cada lote do rádio relia a biblioteca inteira (30/9).
  try{library=await lerFaixas(getLibrary);}catch{/* O rádio ainda pode sair do histórico. */}
  // Pela identidade, e não só pelo vídeo (29/12): o rádio traz a faixa de áudio de músicas que ele
  // tem em videoclipe, e contavam como novas.
  const knownKeys=new Set(library.map(trackKey));
  const daBiblioteca=chavesDeTodas(library);
  const tenho=(t:Track)=>knownKeys.has(trackKey(t))||chavesDe(t).some(k=>daBiblioteca.has(k));
  // As identidades de cada faixa, uma vez por pedido: o lote refaz-se várias
  // vezes, e no iPhone isto corre no JavaScript da interface.
  const chavesMemo=new Map<Track,string[]>();
  const chavesDe=(t:Track)=>{let c=chavesMemo.get(t);if(!c){c=chavesDaMusica(t);chavesMemo.set(t,c);}return c;};
  const excludedIdentities=new Set(exclude.flatMap(chavesDe));
  const desdeQueSeOuviu=Date.now()-JANELA_DAS_OUVIDAS_MS;
  const recente=(t:Track)=>{
    const chaves=chavesDe(t);
    return foiSugeridaRecentemente(chaves,jaDescobertas)||ouvidaEm(chaves,ouvidas)>desdeQueSeOuviu;
  };
  const quando=(t:Track)=>ouvidaEm(chavesDe(t),ouvidas);
  // Os êxitos do género primeiro (16/10, `porPopularidade`): os números que se
  // sabem (a página do artista, os vídeos do rádio) e os tops do catálogo.
  const reproducoesDaPagina=new Map<string,number>();
  const doCatalogo=new Set<string>();
  const reproducoes=(t:Track)=>reproducoesDaPagina.get(t.sourceId)??reproducoesConhecidas(t.sourceId);
  // `comRepetidas` só no fim: antes disso, faltarem novas é razão para ir à
  // fonte seguinte, e não para repetir.
  const harvest = (comRepetidas = false) => {
    // Filtra-se antes da proporção, mas sem truncar demasiado cedo: se o
    // primeiro lote for todo conhecido, as três novas por cada tua nunca
    // chegariam às candidatas novas que estão logo a seguir.
    // E antes disso, fora o que não é música (ver `onlyPlausibleMusic`).
    const musica=onlyPlausibleMusic(filterSuggestions(semExplicitas(pool)).filter((t)=>!eCensurada(t.sourceId)),tenho,pareceMusica);
    // O mesmo artista é tempero: no máximo um quarto do lote. O resto vem de
    // artistas com um tom parecido (ver `limitarMesmoArtista`).
    const variadas=limitarMesmoArtista(musica,artists,displayArtist,chaveDeArtista,limit);
    const seen=new Set(excludedIdentities);
    const candidatas=filterRadioCandidates(variadas,exclude,trackKey,Math.max(limit*4,limit)).filter(t=>{
      const keys=chavesDe(t);
      if(keys.some(k=>seen.has(k)))return false;
      keys.forEach(k=>seen.add(k));
      return true;
    });
    const conhecidas=candidatas.filter(tenho);
    const novas=porPopularidade(candidatas.filter((t)=>!tenho(t)),reproducoes,(t)=>doCatalogo.has(trackKey(t)));
    return loteSemRepetir(conhecidas,novas,recente,limit,comRepetidas,
      (c,n,l)=>misturarPorFamiliaridade(c,n,l,'radio'),quando);
  };

  // Um lote cheio só das tuas não chega (29/12, um amigo do João: "só me dá músicas que
  // já tenho em vez de encontrar coisas novas"): metade tem de ser nova, ou vai-se à fonte seguinte.
  const chega = () => {
    const lote = harvest();
    return lote.length >= limit && lote.filter((t) => !tenho(t)).length >= Math.ceil(limit / 2);
  };

  // O que se entrega: as faixas de áudio sem marca confirmam-se no catálogo, e o lugar de uma
  // censurada vai para a seguinte (29/12). Quem carregou está à espera: 1,5 s ao todo.
  const entregar = async (comRepetidas = false) => {
    const ate = Date.now() + (aMao ? 1500 : 4000);
    while (await procurarCensuradas(harvest(comRepetidas), ate - Date.now())) { /* as que entraram no lugar delas */ }
    return harvest(comRepetidas);
  };

  // 1. A própria biblioteca, pelos artistas que se estava a ouvir. Custo zero
  //    e é garantidamente música que ele gosta.
  if (artists.length > 0) {
    try {
      // Pela chave canonica e nao por toLowerCase(): a semente pode vir
      // escrita "Juice WRLD" e a faixa na biblioteca "Juice Wrld", e o radio
      // saltava-a so por causa da grafia.
      const wanted = new Set(artists.map((a) => chaveDeArtista(a)));
      pool.push(
        ...shuffleCandidates(
          library.filter((t) => wanted.has(chaveDeArtista(displayArtist(t))))
        )
      );
    } catch {
      // biblioteca indisponível — seguir para a fonte seguinte
    }
  }
  // Não se pára aqui mesmo com a biblioteca cheia dele: sem as parecidas o
  // lote era só o mesmo artista.

  // 2. O rádio da PRÓPRIA música no YouTube Music (`RDAMVM<id>`, 10/10): o "Start
  //    radio" de lá, pelo mesmo `next` do Mix do artista. É música parecida com ESTA.
  //    Era a última fonte, atrás do catálogo; passou a primeira a 29/12 (o João): é UM
  //    pedido com umas cinquenta, e o catálogo são até duas dúzias de pesquisas por lote,
  //    que faziam o YouTube recusar pedidos e deixavam o Radio só com a biblioteca.
  //    16/10: um rádio lido vale 2 h (`radioJaLido`) e entra de graça nos lotes seguintes;
  //    a semente seguinte (até três) só se lê quando a anterior se esgota.
  const passadas = new Set<string>();
  const juntarRadios = async (sementes: readonly Track[]) => {
    for (const s of sementes) {
      if (chega()) return;
      if (!temRadio(s) || passadas.has(s.sourceId)) continue;
      passadas.add(s.sourceId);
      const podeLer = leituras.restam > 0 && !leituras.semRadio?.has(s.sourceId);
      // Parte-se da faixa de áudio (29/12): o rádio de um videoclipe traz as censuradas.
      const daqui = mistura(await versaoDeAudio(s, podeLer && !emRecuo()) ?? s.sourceId);
      const lido = radioJaLido(daqui);
      if (lido) { pool.push(...lido); continue; }
      // Em recuo só pergunta quem carregou no Radio, e uma vez: não é trabalho de fundo.
      if (emRecuo()) leituras.restam = aMao ? Math.min(leituras.restam, 1) : 0;
      if (leituras.restam <= 0 || leituras.semRadio?.has(s.sourceId)) continue;
      leituras.restam--;
      const faixas = await lerRadioPeloYtMusic(daqui).catch(() => []);
      if (faixas.length) pool.push(...faixas);
      else (leituras.semRadio ??= new Set()).add(s.sourceId);
    }
  };
  await juntarRadios(seeds.filter(temRadio).slice(0, 3));
  if (chega()) return entregar();

  // 3. Os semelhantes do catálogo: artistas parecidos com o que está a tocar,
  //    e músicas do próprio que ele ainda não tem. Estrito: parte SÓ das
  //    sementes (o perfil ordena, não escolhe), e cada artista é confirmado
  //    pelas músicas dele (ver `vizinhancaConfirmada`).
  try {
    const perfil = await perfilDoRadio();
    const jaLa = new Set([...exclude, ...pool].map(trackKey));
    // Cada uma é uma pesquisa: só o dobro do que falta (era sempre o dobro do lote).
    const quantas = Math.min(limit * 2, Math.max(Math.ceil(limit / 2), (limit - harvest().length) * 2));
    // Com a memória, como no Smart Shuffle: a descoberta salta-as ANTES de
    // pesquisar e vai mais fundo no catálogo em vez de devolver as de sempre.
    const doCatalogoAgora = await candidatasParaDescoberta(
      seeds.slice(0, 3), jaLa, jaDescobertas, quantas, 3,
      perfil?.escutas, undefined, perfil?.externos, 'estrito',
    );
    for (const t of doCatalogoAgora) doCatalogo.add(trackKey(t));
    pool.push(...doCatalogoAgora);
  } catch {
    // sem catálogo: segue para a pesquisa
  }
  if (chega()) return entregar();

  // 4. As músicas do canal confirmado no YouTube Music, com a cache da página
  //    do artista. Pesquisar só "Isak" no YouTube trazia o futebolista Alexander
  //    Isak: quatro minutos e o nome no título não provam que seja música.
  // O YouTube está a recusar pedidos desta ligação (16/10,
  // lib/pedidosAoYouTube.ts): o Radio fica com o que já tem (a biblioteca, o
  // catálogo guardado) e não insiste -- era a insistência que piorava.
  let musicasDaPagina: readonly Track[] = [];
  if (artists[0] && !emRecuo()) {
    try {
      const alvo = chaveDeArtista(artists[0]);
      const dele = (t: Track) => chaveDeArtista(displayArtist(t)) === alvo;
      const guardadas = library.filter(dele);
      const pagina = await paginaDoArtista(artists[0], guardadas.length ? guardadas : seeds.filter(dele));
      for (const [id, info] of Object.entries(pagina.info?.porVideo ?? {})) {
        if (info?.reproducoes != null) reproducoesDaPagina.set(id, info.reproducoes);
      }
      musicasDaPagina = pagina.musicas;
      pool.push(...musicasDaPagina);
    } catch {
      // Sem canal confirmado ou sem rede: segue para o Flow, sem adivinhar.
    }
  }
  if (chega()) return entregar();

  // 5. Ainda não chega (29/12: uma semente sem rádio, ou com as parecidas todas já
  //    sugeridas, deixava o lote em duas músicas da mesma banda): o rádio de outras do
  //    MESMO artista (a versão oficial desta primeiro) e depois o das parecidas que já
  //    apareceram, dentro das `leituras`.
  const desteArtista = artists[0] ? chaveDeArtista(artists[0]) : '';
  if (desteArtista) {
    const daSemente = new Set(seeds.slice(0, 1).flatMap(chavesDe));
    const irmas = [...musicasDaPagina, ...library.filter((t) => chaveDeArtista(displayArtist(t)) === desteArtista)];
    const aMesma = (t: Track) => chavesDe(t).some((k) => daSemente.has(k));
    await juntarRadios([...irmas.filter(aMesma), ...irmas.filter((t) => !aMesma(t))].slice(0, 4));
  }
  await juntarRadios(harvest(true).filter((t) => chaveDeArtista(displayArtist(t)) !== desteArtista).slice(0, 4));
  if (chega()) return entregar();

  // O modo escolhido na fila mantém as âncoras da sessão, e tem as suas
  // próprias tentativas (`tentativasDoRadio`): um lote curto é preferível a
  // voltar às mesmas sugestões. Inclui a continuação do Smart Shuffle.
  if (context === 'session') return entregar();

  // O autoplay do fim da fila tenta uma vez só (e o Radio na última
  // tentativa): o que faltar sai das parecidas que a memória guardava --
  // repetidas, as ouvidas há mais tempo primeiro, mas do mesmo género. Nada
  // parecido, a fila acaba (nunca o gosto geral, ver em cima).
  return entregar(true);
}
