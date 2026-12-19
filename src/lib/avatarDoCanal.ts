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

/** O endereço com o esquema (as do YouTube vêm às vezes com "//") e no lado que se pede. */
function noLado(url: string): string {
  const inteiro = url.startsWith('//') ? `https:${url}` : url;
  return inteiro.replace(/=s\d+(?=-|$)/, `=s${LADO}`);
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
      const url = noLado(m.url.trim());
      if (!eFotoDeCanal(url) || /default-user|no_thumbnail|\/img\/no/i.test(url)) continue;
      const lado = typeof m.width === 'number' ? m.width : 0;
      if (!melhor || lado > melhor.lado) melhor = { url, lado };
    }
    // A primeira lista com uma foto boa chega: as outras são a mesma, mais pequena.
    if (melhor) break;
  }
  return melhor?.url ?? null;
}
