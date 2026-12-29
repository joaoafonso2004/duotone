/**
 * As versões clean que já estavam na biblioteca (23/12).
 *
 * O João: as playlists importadas antes de a app saber distinguir as duas
 * versões ficaram com as censuradas, e "quero que não haja clean versions". A
 * pesquisa e a importação já as evitam (`lib/versoesClean.ts`); isto trata das
 * que lá estão, em segundo plano e sem ninguém carregar em nada.
 *
 * A regra é a mesma de sempre: só se troca com PROVA. A nossa não é explícita,
 * e existe no YouTube Music uma marcada como explícita com o mesmo título, o
 * mesmo artista e a mesma duração. Sem isso a música fica como está.
 *
 * Como se poupa o YouTube. A maior parte das músicas não tem palavrões, e
 * perguntar por cada uma era uma pesquisa por música. Por isso, por esta ordem:
 *
 *   1. as fichas de 50 músicas num pedido só (`music/get_queue`): dizem quais já
 *      são explícitas, e essas ficam vistas;
 *   2. das outras, o catálogo (Deezer, que não tem este limite) diz se a música
 *      tem uma versão explícita. Quase nenhuma tem;
 *   3. só as que têm vão à pesquisa do YouTube Music.
 *
 * O resultado fica no aparelho, e a mesma música nunca se vê duas vezes. Aqui só
 * as regras e a volta, com quem fala com a rede dado por fora
 * (`state/cleanNaBiblioteca.ts`): `scripts/test-clean-na-biblioteca.ts`.
 */

/** O que o YouTube Music diz de um vídeo. `cancao`: é a faixa da editora, não um videoclipe. */
export type Ficha = {
  videoId: string; titulo: string; artistas: string[]; duracaoSec: number | null; explicita: boolean; cancao: boolean;
};
/** Uma canção da pesquisa do YouTube Music (`CancaoDoYtMusic`). */
export type Cancao = { videoId: string; titulo: string; artista: string; duracaoSec: number | null; explicita: boolean };
/** Um resultado do catálogo; `conteudo` é o `explicit_content_lyrics` do Deezer. */
export type DoCatalogo = { titulo: string; artista: string; duracaoSec: number | null; conteudo: number };
/** A música que se procura: um título, quem a canta e quanto dura. */
export type Alvo = { titulo: string; artistas: string[]; duracaoSec: number | null };

export const FICHAS_POR_PEDIDO = 50;
/** Pesquisas ao YouTube Music por dia e por aparelho, e o intervalo entre pedidos. */
export const PESQUISAS_POR_DIA = 200;
export const ENTRE_PESQUISAS_MS = 5000;
export const ENTRE_FICHAS_MS = 3000;
export const ENTRE_CATALOGO_MS = 400;
/** O catálogo sem responder tantas vezes seguidas: a volta pára. */
const FALHAS_SEGUIDAS = 3;
/** A clean corta uma palavra, não muda a música. */
const FOLGA_SEG = 2;
/** Entre fontes diferentes, e no vídeo de outra pessoa, há mais folga. */
const FOLGA_LARGA_SEG = 4;

/** Sem acentos, maiúsculas nem pontuação, em qualquer alfabeto. */
const norma = (s: string) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** "(Clean)", "[Clean Version]", "(Censored)", " - Clean", "Last Resort Censored Version": só como marca, nunca uma palavra do nome. */
const MARCA_CLEAN = /\s*(?:[([]\s*(?:super\s+)?(?:clean|censored)(?:\s+(?:version|edit|audio|lyrics))?\s*[)\]]|\s[-–]\s*(?:clean|censored)(?:\s+(?:version|edit))?\s*$|\s(?:clean|censored)\s+version\s*$)/i;
const MARCA_EXPLICIT = /\s*[([]\s*explicit(?:\s+(?:version|audio))?\s*[)\]]/i;
const CONVIDADOS = /\s*[([]\s*(?:feat|ft|featuring|with)\b\.?[^)\]]*[)\]]/gi;

export const dizClean = (titulo: string): boolean => MARCA_CLEAN.test(titulo);
export const semMarcaClean = (titulo: string): string => titulo.replace(MARCA_CLEAN, '').trim() || titulo;

/** O título para comparar: sem a marca de clean/explicit e sem os convidados. O resto ("(Remix)", "(Live)") conta. */
function tituloLiso(titulo: string): string {
  return norma(semMarcaClean(titulo).replace(MARCA_EXPLICIT, '').replace(CONVIDADOS, ''));
}

const nomes = (texto: string): string[] =>
  String(texto ?? '').split(/\s*(?:,|&|\bfeat\.?\s|\bft\.?\s|\sx\s)\s*/i).map(norma).filter(Boolean);

/** O artista principal da nossa está entre os da outra. */
function mesmoArtista(nossos: readonly string[], outro: string): boolean {
  const principal = norma(nossos[0] ?? '');
  const inteiro = norma(outro);
  if (!principal || !inteiro) return false;
  return inteiro === principal || inteiro === norma(nossos.join(' ')) || inteiro.startsWith(`${principal} `)
    || nomes(outro).includes(principal);
}

const perto = (a: number | null, b: number | null, folga: number): boolean =>
  a != null && b != null && Math.abs(a - b) <= folga;

const mesma = (alvo: Alvo, c: { titulo: string; artista: string; duracaoSec: number | null }, folga: number): boolean => {
  const t = tituloLiso(alvo.titulo);
  return !!t && t === tituloLiso(c.titulo) && mesmoArtista(alvo.artistas, c.artista) && perto(alvo.duracaoSec, c.duracaoSec, folga);
};

/** As fichas de uma resposta do `music/get_queue`. O que não se percebe fica de fora. */
export function lerFichas(resposta: unknown): Ficha[] {
  const fora: Ficha[] = [];
  const texto = (t: any): string => (Array.isArray(t?.runs) ? t.runs.map((r: any) => r?.text ?? '').join('') : '');
  for (const q of ((resposta as any)?.queueDatas ?? []) as any[]) {
    const v = q?.content?.playlistPanelVideoRenderer
      ?? q?.content?.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer;
    if (typeof v?.videoId !== 'string') continue;
    const runs: any[] = v.longBylineText?.runs ?? [];
    const artistas = runs.filter((r) => /^UC/.test(r?.navigationEndpoint?.browseEndpoint?.browseId ?? '')).map((r) => String(r.text ?? ''));
    const primeiro = texto(v.longBylineText).split('•')[0]?.trim();
    const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(texto(v.lengthText).trim());
    fora.push({
      videoId: v.videoId,
      titulo: texto(v.title).trim(),
      artistas: artistas.length ? artistas : primeiro ? [primeiro] : [],
      duracaoSec: m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null,
      explicita: JSON.stringify(v.badges ?? []).includes('MUSIC_EXPLICIT_BADGE'),
      cancao: v.navigationEndpoint?.watchEndpoint?.watchEndpointMusicSupportedConfigs
        ?.watchEndpointMusicConfig?.musicVideoType === 'MUSIC_VIDEO_TYPE_ATV',
    });
  }
  return fora;
}

/**
 * O catálogo conhece esta música em versão explícita? O Deezer marca a explícita
 * com 1 e a editada com 3, e uma editada só existe porque há uma explícita.
 * `nao-sei` = não a encontrou: aí pergunta-se ao YouTube Music.
 */
export function temExplicita(alvo: Alvo, resultados: readonly DoCatalogo[]): 'sim' | 'nao' | 'nao-sei' {
  const iguais = resultados.filter((r) => mesma(alvo, r, FOLGA_LARGA_SEG));
  if (!iguais.length) return 'nao-sei';
  return iguais.some((r) => r.conteudo === 1 || r.conteudo === 3) ? 'sim' : 'nao';
}

/** A explícita desta música entre as canções da pesquisa, a de duração mais próxima; `null` sem prova. */
export function explicitaDe(alvo: Alvo, cancoes: readonly Cancao[], folga = FOLGA_SEG): Cancao | null {
  const provadas = cancoes.filter((c) => c.explicita && c.videoId && mesma(alvo, c, folga));
  const longe = (c: Cancao) => Math.abs((c.duracaoSec ?? 0) - (alvo.duracaoSec ?? 0));
  return provadas.sort((a, b) => longe(a) - longe(b))[0] ?? null;
}

/**
 * A faixa de áudio desta música, para o Radio partir dela (29/12): a do mesmo título e artista, a
 * explícita à frente e depois a de duração mais próxima (um videoclipe dura mais do que a gravação,
 * por isso a duração só desempata). Sem ela, a primeira canção do mesmo artista: o rádio dela é
 * parecido. `null` se nenhuma é dele.
 */
export function faixaDeAudioDe(alvo: Alvo, cancoes: readonly Cancao[]): Cancao | null {
  const dele = cancoes.filter((c) => c.videoId && !dizClean(c.titulo) && mesmoArtista(alvo.artistas, c.artista));
  const titulo = tituloLiso(alvo.titulo);
  const longe = (c: Cancao) => Math.abs((c.duracaoSec ?? 0) - (alvo.duracaoSec ?? 0));
  const iguais = dele.filter((c) => titulo && tituloLiso(c.titulo) === titulo)
    .sort((a, b) => Number(b.explicita) - Number(a.explicita) || longe(a) - longe(b));
  return iguais[0] ?? dele[0] ?? null;
}

/** O que se pergunta ao catálogo: o artista principal e o título, sem a marca nem os convidados. */
export const perguntaAoCatalogo = (alvo: Alvo): string =>
  `${alvo.artistas[0] ?? ''} ${semMarcaClean(alvo.titulo)}`.replace(CONVIDADOS, '');

/** Uma música da biblioteca, com o que o ecrã mostra dela (para os vídeos de outras pessoas). */
export type DaBiblioteca<T> = { id: string; faixa: T; titulo: string; artista: string; duracaoSec: number | null };
export type Troca<T> = { de: DaBiblioteca<T>; para: string; cancao: Cancao | null };

export type Dependencias<T> = {
  biblioteca: () => Promise<DaBiblioteca<T>[]>;
  /** Os pares `clean -> explícita` que o aparelho já conhece. */
  conhecidas: () => Promise<Readonly<Record<string, string>>>;
  /** Já vista, sem nada para trocar (ou a pessoa quis ficar com ela). */
  vista: (id: string) => boolean;
  marcarVistas: (ids: string[]) => void;
  /** `null` = o pedido falhou. */
  fichas: (ids: string[]) => Promise<Ficha[] | null>;
  catalogo: (pergunta: string) => Promise<DoCatalogo[] | null>;
  pesquisar: (pergunta: string) => Promise<Cancao[] | null>;
  /** Troca na base de dados. Só devolve as que mudaram alguma coisa. */
  trocar: (trocas: Troca<T>[]) => Promise<number>;
  podeAgora: () => boolean;
  /** Gasta uma pesquisa do dia; `false` se já não há. */
  gastarPesquisa: () => boolean;
  esperar: (ms: number) => Promise<void>;
};

/**
 * Uma volta à biblioteca. Pára (e a próxima continua de onde esta ficou) quando a
 * app sai da vista, a rede cai, o YouTube recusa ou se acabam as pesquisas do dia.
 * As trocas fazem-se a cada 50 músicas vistas. Devolve quantas trocou.
 */
export async function darVolta<T>(d: Dependencias<T>): Promise<number> {
  const todas = await d.biblioteca();
  const pares = await d.conhecidas();
  let trocadas = 0;

  // As que já se sabem, sem pedido nenhum ao YouTube.
  const sabidas = todas.filter((m) => pares[m.id] && !d.vista(m.id)).map((de) => ({ de, para: pares[de.id]!, cancao: null }));
  if (sabidas.length) trocadas += await d.trocar(sabidas);

  const porVer = todas.filter((m) => !pares[m.id] && !d.vista(m.id));
  let falhas = 0;
  for (let i = 0; i < porVer.length; i += FICHAS_POR_PEDIDO) {
    if (!d.podeAgora()) return trocadas;
    const lote = porVer.slice(i, i + FICHAS_POR_PEDIDO);
    const fichas = await d.fichas(lote.map((m) => m.id));
    if (!fichas?.length) return trocadas;
    const porId = new Map(fichas.map((f) => [f.videoId, f]));
    const vistas: string[] = [];
    const trocas: Troca<T>[] = [];
    let parar = false;

    for (const m of lote) {
      const f = porId.get(m.id);
      const marcada = dizClean(m.titulo) || (!!f && dizClean(f.titulo));
      // Um videoclipe sem marca não prova nada; um que se diz "(Clean)" sim.
      if (!f || f.explicita || (!f.cancao && !marcada)) { vistas.push(m.id); continue; }
      const alvo: Alvo = f.cancao
        ? { titulo: f.titulo, artistas: f.artistas, duracaoSec: f.duracaoSec ?? m.duracaoSec }
        : { titulo: m.titulo, artistas: [m.artista], duracaoSec: m.duracaoSec ?? f.duracaoSec };
      if (alvo.duracaoSec == null || !alvo.artistas[0]) { vistas.push(m.id); continue; }
      const pergunta = `${alvo.artistas[0]} ${semMarcaClean(alvo.titulo)}`;

      if (!marcada) {
        await d.esperar(ENTRE_CATALOGO_MS);
        if (!d.podeAgora()) { parar = true; break; }
        const r = await d.catalogo(pergunta.replace(CONVIDADOS, ''));
        if (!r) { if (++falhas >= FALHAS_SEGUIDAS) { parar = true; break; } continue; }
        falhas = 0;
        if (temExplicita(alvo, r) === 'nao') { vistas.push(m.id); continue; }
      }

      await d.esperar(ENTRE_PESQUISAS_MS);
      if (!d.podeAgora() || !d.gastarPesquisa()) { parar = true; break; }
      const cancoes = await d.pesquisar(pergunta);
      if (!cancoes) { parar = true; break; }
      const cancao = explicitaDe(alvo, cancoes, f.cancao ? FOLGA_SEG : FOLGA_LARGA_SEG);
      if (cancao && cancao.videoId !== m.id) trocas.push({ de: m, para: cancao.videoId, cancao });
      else vistas.push(m.id);
    }

    if (vistas.length) d.marcarVistas(vistas);
    if (trocas.length) trocadas += await d.trocar(trocas);
    if (parar) return trocadas;
    if (i + FICHAS_POR_PEDIDO < porVer.length) await d.esperar(ENTRE_FICHAS_MS);
  }
  return trocadas;
}
