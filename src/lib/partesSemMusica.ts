/**
 * Saltar as partes que não são música (7/12/2026).
 *
 * Um videoclipe começa muitas vezes com um minuto de conversa e acaba com
 * créditos ou uma cena: no "Thriller" a música só começa aos 4:13. Outras apps
 * do género (o SimpMusic, o Namida) leem as marcas que a comunidade do
 * SponsorBlock põe nesses bocados (a categoria `music_offtopic`, dados CC BY-NC-SA
 * 4.0, sponsor.ajay.app) e saltam-nos. Aqui fazemos o mesmo, mas só nas pontas:
 * uma parte marcada que começa no início passa a ser o início da música, e uma
 * que acaba no fim passa a ser o fim. Por baixo é o corte de início e fim que já
 * existe (`lib/corteDaFaixa.ts`): os três motores já o sabem tocar, e nada neles muda.
 *
 * As partes do meio ficam (saltá-las era mexer nos motores).
 *
 * ## Quem ganha
 *
 * Um início e fim escolhidos à mão ganham sempre, mesmo o "Reset" (do início ao
 * fim): é a forma de dizer "nesta música, não". Na Jam e a seguir um amigo não
 * vale, como o corte à mão.
 *
 * ## O que se pede e quanto custa
 *
 * Só os 4 primeiros caracteres do SHA-256 do vídeo (o pedido com privacidade da
 * API: o servidor não sabe qual dos vídeos com esse prefixo se está a ouvir), e
 * só a categoria `music_offtopic`: uns KB por pedido. Um pedido por música nova
 * (a que toca e a seguinte), guardado no aparelho 30 dias (7 quando não há
 * marcas, que podem aparecer). Nenhum pedido ao Supabase nem ao YouTube.
 *
 * Funções puras e sem imports: `scripts/test-partes-sem-musica.ts` corre em Node.
 */

export const ENDERECO_DA_API = 'https://sponsor.ajay.app/api/skipSegments/';
export const CATEGORIA = 'music_offtopic';
/** 4 caracteres: o que a API recomenda para o pedido com privacidade. */
export const TAMANHO_DO_PREFIXO = 4;
/** Uma parte que começa até aqui conta como "do início". */
export const ENCOSTADA_AO_INICIO_S = 1.5;
/** Duas partes seguidas com menos do que isto entre elas juntam-se. */
export const JUNTAR_S = 1;
/** Uma parte que acaba a menos disto do fim do vídeo conta como "até ao fim". */
export const ENCOSTADA_AO_FIM_S = 2;
/** Uma duração diferente da nossa em mais do que isto é outro corte do vídeo: as marcas não servem. */
export const DIFERENCA_DE_DURACAO_S = 3;
/** Se sobrasse menos música do que isto, as marcas estão erradas: toca-se tudo. */
export const MUSICA_MINIMA_S = 30;
export const VALIDADE_COM_MARCAS_MS = 30 * 24 * 60 * 60 * 1000;
export const VALIDADE_SEM_MARCAS_MS = 7 * 24 * 60 * 60 * 1000;
/** Quantos vídeos se guardam no aparelho; acima disto saem os mais antigos. */
export const MAXIMO_GUARDADO = 3000;

/** Uma parte como a API a devolve (só o que se usa). */
export type SegmentoDaApi = {
  category?: string;
  actionType?: string;
  segment?: unknown;
  videoDuration?: number;
  votes?: number;
  locked?: number;
};

/** O que se guarda de cada parte: [início, fim, duração do vídeo marcado (0 se não se sabe)]. */
export type Parte = [number, number, number];

/** O que se guarda de cada vídeo: as partes (vazio = sem marcas) e quando se viu. */
export type EntradaSemMusica = { p: Parte[]; t: number };

const finito = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** O prefixo que vai no pedido, a partir do SHA-256 do id do vídeo em hexadecimal. */
export function prefixoDoPedido(hashHex: string): string {
  return hashHex.toLowerCase().slice(0, TAMANHO_DO_PREFIXO);
}

/** O endereço do pedido: só a categoria das partes sem música, e só as de saltar. */
export function enderecoDoPedido(prefixo: string): string {
  const categorias = encodeURIComponent(JSON.stringify([CATEGORIA]));
  const acoes = encodeURIComponent(JSON.stringify(['skip']));
  return `${ENDERECO_DA_API}${prefixo}?categories=${categorias}&actionTypes=${acoes}`;
}

/**
 * As partes deste vídeo, de uma resposta que traz todos os vídeos com o mesmo
 * prefixo. Só as que se aceitam: da categoria certa, de saltar, com início antes
 * do fim, e sem mais votos contra do que a favor (as bloqueadas pela moderação
 * valem sempre). Uma resposta estranha dá nenhuma.
 */
export function partesDaResposta(resposta: unknown, videoId: string): Parte[] {
  if (!Array.isArray(resposta)) return [];
  const doVideo = resposta.find((e) => e && typeof e === 'object' && (e as { videoID?: unknown }).videoID === videoId) as
    { segments?: unknown } | undefined;
  if (!doVideo || !Array.isArray(doVideo.segments)) return [];
  const partes: Parte[] = [];
  for (const s of doVideo.segments as SegmentoDaApi[]) {
    if (!s || s.category !== CATEGORIA) continue;
    if (s.actionType != null && s.actionType !== 'skip') continue;
    if (!s.locked && finito(s.votes) && s.votes < 0) continue;
    const seg = s.segment;
    if (!Array.isArray(seg) || !finito(seg[0]) || !finito(seg[1])) continue;
    const inicio = Math.max(0, seg[0]);
    if (seg[1] <= inicio) continue;
    partes.push([inicio, seg[1], finito(s.videoDuration) && s.videoDuration > 0 ? s.videoDuration : 0]);
  }
  return partes.sort((a, b) => a[0] - b[0]);
}

/**
 * O início e o fim que as partes marcadas dão, em ms (a forma do corte à mão,
 * `LinhaDoCorte`), ou `null` quando não há nada a saltar nas pontas.
 *
 *  - As partes marcadas noutra versão do vídeo (outra duração) não servem.
 *  - O início: a parte que começa no zero, e as que se lhe seguem coladas.
 *  - O fim: a parte que acaba no fim, e as que a precedem coladas. Sem saber a
 *    duração não há fim (não se sabe se a parte chega lá).
 *  - Sobrando menos de 30 s de música, as marcas estão erradas: nada.
 */
export function corteDasPartes(
  partes: readonly Parte[] | null | undefined,
  duracaoS: number | null | undefined,
): { inicioMs: number; fimMs: number | null } | null {
  if (!partes || partes.length === 0) return null;
  const nossa = finito(duracaoS) && duracaoS > 0 ? duracaoS : null;
  const validas = partes.filter(([, , marcada]) => !(nossa && marcada > 0 && Math.abs(marcada - nossa) > DIFERENCA_DE_DURACAO_S));
  if (validas.length === 0) return null;
  const duracao = nossa ?? (validas.find((p) => p[2] > 0)?.[2] ?? null);

  const porInicio = [...validas].sort((a, b) => a[0] - b[0]);
  let inicio = 0;
  if (porInicio[0][0] <= ENCOSTADA_AO_INICIO_S) {
    inicio = porInicio[0][1];
    for (const [i, f] of porInicio.slice(1)) {
      if (i > inicio + JUNTAR_S) break;
      inicio = Math.max(inicio, f);
    }
  }

  let fim: number | null = null;
  if (duracao != null) {
    const porFim = [...validas].sort((a, b) => b[1] - a[1]);
    if (porFim[0][1] >= duracao - ENCOSTADA_AO_FIM_S) {
      let cursor = porFim[0][0];
      for (const [i, f] of porFim.slice(1)) {
        if (f < cursor - JUNTAR_S) break;
        cursor = Math.min(cursor, i);
      }
      fim = cursor;
    }
  }

  if (inicio <= 0 && fim == null) return null;
  const ate = fim ?? duracao;
  if (ate != null && ate - inicio < MUSICA_MINIMA_S) return null;
  return { inicioMs: Math.round(inicio * 1000), fimMs: fim == null ? null : Math.round(fim * 1000) };
}

/** Ainda serve o que está guardado, ou é preciso perguntar outra vez. */
export function precisaDePedir(entrada: EntradaSemMusica | null | undefined, agora: number): boolean {
  if (!entrada || !finito(entrada.t)) return true;
  const validade = entrada.p.length > 0 ? VALIDADE_COM_MARCAS_MS : VALIDADE_SEM_MARCAS_MS;
  return agora - entrada.t > validade;
}

/** Corta o guardado ao máximo, ficando os vistos mais recentemente. */
export function aparar(entradas: Record<string, EntradaSemMusica>, maximo = MAXIMO_GUARDADO): Record<string, EntradaSemMusica> {
  const ids = Object.keys(entradas);
  if (ids.length <= maximo) return entradas;
  const ficam = ids.sort((a, b) => entradas[b].t - entradas[a].t).slice(0, maximo);
  const out: Record<string, EntradaSemMusica> = {};
  for (const id of ficam) out[id] = entradas[id];
  return out;
}

/** O guardado, lido do disco: só o que tem a forma certa. */
export function lerGuardado(texto: string | null | undefined): Record<string, EntradaSemMusica> {
  if (!texto) return {};
  try {
    const bruto = JSON.parse(texto) as Record<string, unknown>;
    const out: Record<string, EntradaSemMusica> = {};
    for (const [id, e] of Object.entries(bruto ?? {})) {
      const entrada = e as { p?: unknown; t?: unknown };
      if (!entrada || !finito(entrada.t) || !Array.isArray(entrada.p)) continue;
      const partes = (entrada.p as unknown[]).filter((p): p is Parte =>
        Array.isArray(p) && p.length === 3 && p.every(finito) && p[1] > p[0]);
      out[id] = { p: partes, t: entrada.t };
    }
    return out;
  } catch {
    return {};
  }
}
