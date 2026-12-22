import { useEffect, useState } from 'react';

/**
 * A imagem do topo da página de um artista, nas duas plataformas: espera pela
 * fonte que vem antes, entra uma vez e fica até se sair da página.
 *
 * Nasceu no PC (19/12, `a7f14417`: o Lil Uzi Vert abria com a capa de uma música e
 * trocava logo para a foto). Passou a ser também a do iPhone a 21/12 (o João, num
 * vídeo: "repara quantas imagens do artista aparecem ... pouco profissional"): a
 * silhueta, a capa de uma música, a imagem do canal e só depois a foto, quatro em
 * dois segundos. Sem nada do PC nem do iPhone: só React.
 *
 * Só fotos do artista (22/12, o João, com o Isak outra vez com a capa do "HOE HOE
 * HOE"): a do catálogo, ou a do canal dele, e sem nenhuma a imagem de um vídeo dele
 * (`lib/fotoDoArtista.ts`, no mesmo dia). A capa de uma música nunca, nem a
 * imagem do canal no YouTube Music, que nos pequenos é uma capa. Sem foto, o topo
 * fica sem imagem. Sem capas a que recorrer, o prazo de 1,5 s deixou de fazer
 * falta: a foto acende quando chegar, sem nada para trocar.
 */

type FontesDaFoto = {
  catalogo: string | null | undefined;
  aProcurarCanal: boolean;
  canalProvado: boolean;
  avatar: string | null | undefined;
  /** A imagem de um vídeo dele, só se não houver mais nenhuma; e se ainda se está à procura dela. */
  deVideo?: string | null;
  aProcurarVideos?: boolean;
  /** A que já ficou como de origem noutra visita: não espera pelo canal. */
  deOrigem?: string | null;
};

type Foto = { url: string; doCatalogo: boolean; deVideo?: true };

/** `undefined` ainda espera por uma fonte. `null` é uma decisão sem imagem. */
export function resolverFotoDoHeroi({ catalogo, aProcurarCanal, canalProvado, avatar, deVideo, aProcurarVideos, deOrigem }: FontesDaFoto): Foto | null | undefined {
  if (catalogo) return { url: catalogo, doCatalogo: true };
  if (catalogo === null && deOrigem) return { url: deOrigem, doCatalogo: false, deVideo: true };
  if (catalogo === undefined || aProcurarCanal || (canalProvado && avatar === undefined)) return undefined;
  if (canalProvado && avatar) return { url: avatar, doCatalogo: false };
  // Só com todos os vídeos à vista: o primeiro a chegar podia não ser o melhor, e a foto não se troca.
  if (aProcurarVideos) return undefined;
  return deVideo ? { url: deVideo, doCatalogo: false, deVideo: true } : null;
}

const fotosDaSessao = new Map<string, Foto>();
type Escolha = { foto: Foto | null; imediata: boolean };

/** A página monta por identidade. A primeira foto fica nela até se sair. */
export function useFotoDoHeroiDoArtista(chave: string, fontes: FontesDaFoto) {
  const candidata = resolverFotoDoHeroi(fontes);
  const [escolha, setEscolha] = useState<Escolha | null>(() => {
    const conhecida = fontes.catalogo ? candidata : fotosDaSessao.get(chave) ?? candidata;
    return conhecida === undefined ? null : { foto: conhecida, imediata: true };
  });

  // Uma decisão sem foto ainda dá lugar a uma (a biblioteca releu-se); uma foto nunca se troca.
  if (candidata !== undefined && (!escolha || (candidata && !escolha.foto))) setEscolha({ foto: candidata, imediata: false });

  const url = candidata?.url;
  const doCatalogo = candidata?.doCatalogo ?? false;
  const deVideo = candidata?.deVideo;
  useEffect(() => {
    if (url && (doCatalogo || !fotosDaSessao.has(chave))) fotosDaSessao.set(chave, { url, doCatalogo, ...(deVideo ? { deVideo } : {}) });
  }, [chave, url, doCatalogo, deVideo]);

  // `decidida`: já há escolha (uma foto, ou nenhuma). Antes disso o topo espera.
  return { fotoDoHeroi: escolha?.foto ?? null, imediata: escolha?.imediata ?? false, decidida: escolha !== null };
}
