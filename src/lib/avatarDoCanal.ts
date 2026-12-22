/**
 * A foto do canal oficial de um artista (19/12, o João: "usa a foto do canal
 * oficial do YouTube"), para quem o catálogo diz que não tem foto. O Isak:
 * sem foto no catálogo, e a imagem do canal dele no YouTube Music é a capa do
 * "HOE HOE HOE". A foto do canal (o círculo por cima do nome) é a que o artista
 * escolheu para si.
 *
 * Lê-se do `browse` do canal (cliente WEB), em `api/avatarDoCanal.ts`. O canal
 * é sempre o que as músicas dele provaram (`PaginaDoArtista.provada`), nunca um
 * escolhido só pelo nome.
 *
 * Um canal automático ("Isak - Topic", 22/12) não tem foto: o YouTube põe-lhe a
 * capa do último single. Aí procura-se o canal que o artista fez
 * (`fotoDoCanalProprio`), e sem ele não há foto nenhuma.
 */

/** O lado da foto que se pede: a do topo da página é grande, e o círculo pequeno vem do mesmo endereço. */
const LADO = 900;

/** As imagens dos canais (as do YouTube Music e as fotos): nenhuma é do catálogo. */
const DE_CANAL = /^https:\/\/[a-z0-9.-]*(googleusercontent\.com|ggpht\.com)\//i;

/** A imagem é de um canal (do YouTube ou do YouTube Music), e não do catálogo. */
export function eFotoDeCanal(url: string | null | undefined): boolean {
  return typeof url === 'string' && DE_CANAL.test(url);
}

type Miniatura = { url?: unknown; width?: unknown; height?: unknown };

/** As listas de tamanhos da foto do canal, nas formas que a resposta já teve. */
function listasDaFoto(r: any): unknown[] {
  return [
    r?.metadata?.channelMetadataRenderer?.avatar?.thumbnails,
    r?.header?.pageHeaderRenderer?.content?.pageHeaderViewModel?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources,
    r?.header?.c4TabbedHeaderRenderer?.avatar?.thumbnails,
    r?.microformat?.microformatDataRenderer?.thumbnail?.thumbnails,
  ];
}

/**
 * O canal é dos que o YouTube faz sozinho a partir das editoras ("Isak - Topic").
 * O círculo dele é a capa do último lançamento, e não a cara de ninguém (22/12, o
 * João: "o isak no perfil tem a foto de uma musica em vez de ter da cara dele").
 */
export function eCanalAutomatico(resposta: unknown): boolean {
  const r = resposta as any;
  return [r?.metadata?.channelMetadataRenderer?.title, r?.header?.pageHeaderRenderer?.pageTitle, r?.header?.c4TabbedHeaderRenderer?.title]
    .some((t) => typeof t === 'string' && / - Topic$/.test(t.trim()));
}

/** Um vídeo de uma pesquisa, com o canal que o pôs. */
export type VideoComCanal = { canal: string; fotoDoCanal?: string | null; titulo: string };

/**
 * A foto do canal que o próprio artista fez, numa pesquisa por uma música dele: o
 * canal tem o nome dele (ou esse nome com "VEVO", "Official"...) E o vídeo é o
 * dessa música. Só pelo nome vinha a cara de um homónimo.
 */
export function fotoDoCanalProprio(
  videos: readonly VideoComCanal[], nome: string, titulo: string,
  chaveDoNome: (n: string) => string, chaveDoTitulo: (t: string) => string,
): string | null {
  const alvo = chaveDoNome(nome);
  const musica = chaveDoTitulo(titulo);
  if (!alvo || musica.length < 3) return null;
  for (const v of videos) {
    if (!v.fotoDoCanal || / - Topic$/.test(v.canal.trim())) continue;
    const canal = chaveDoNome(v.canal);
    if (canal !== alvo && canal.replace(/ ?(vevo|official|oficial|music|musica|tv|channel|canal)$/, '') !== alvo) continue;
    if (!chaveDoTitulo(v.titulo).includes(musica)) continue;
    const foto = fotoNoLado(v.fotoDoCanal);
    if (foto) return foto;
  }
  return null;
}

/** O endereço com o esquema (as do YouTube vêm às vezes com "//") e no lado que se pede. */
function noLado(url: string): string {
  const inteiro = url.startsWith('//') ? `https:${url}` : url;
  return inteiro.replace(/=s\d+(?=-|$)/, `=s${LADO}`);
}

/** Uma imagem de canal no lado que se pede; `null` se não for de um canal, ou for a silhueta. */
function fotoNoLado(crua: string): string | null {
  const url = noLado(crua.trim());
  return !eFotoDeCanal(url) || /default-user|no_thumbnail|\/img\/no/i.test(url) ? null : url;
}

/**
 * A foto do canal na resposta do `browse`, a maior que houver; `null` sem
 * nenhuma, ou com a de omissão (a silhueta do YouTube não é a cara de ninguém).
 */
export function avatarNaResposta(resposta: unknown): string | null {
  let melhor: { url: string; lado: number } | null = null;
  for (const lista of listasDaFoto(resposta)) {
    if (!Array.isArray(lista)) continue;
    for (const m of lista as Miniatura[]) {
      if (typeof m?.url !== 'string') continue;
      const url = fotoNoLado(m.url);
      if (!url) continue;
      const lado = typeof m.width === 'number' ? m.width : 0;
      if (!melhor || lado > melhor.lado) melhor = { url, lado };
    }
    // A primeira lista com uma foto boa chega: as outras são a mesma, mais pequena.
    if (melhor) break;
  }
  return melhor?.url ?? null;
}
