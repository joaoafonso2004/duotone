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
 */

export const PRAZO_DA_FOTO_DO_ARTISTA_MS = 1500;

type FontesDaFoto = {
  catalogo: string | null | undefined;
  aProcurarCanal: boolean;
  canalProvado: boolean;
  avatar: string | null | undefined;
  fotoDoCanal: string | null | undefined;
  capaDaBiblioteca: string | null | undefined;
  capaDaBusca: string | null | undefined;
  capaDaMusica: string | null | undefined;
  aProcurarCapa: boolean;
};

type Foto = { url: string; doCatalogo: boolean };

/** `undefined` ainda espera por uma fonte. `null` é uma decisão sem imagem. */
export function resolverFotoDoHeroi(fontes: FontesDaFoto, noPrazo = false): Foto | null | undefined {
  const { catalogo, aProcurarCanal, canalProvado, avatar, fotoDoCanal, capaDaBiblioteca, capaDaBusca, capaDaMusica, aProcurarCapa } = fontes;
  if (catalogo) return { url: catalogo, doCatalogo: true };
  if (!noPrazo && (catalogo === undefined || aProcurarCanal || (canalProvado && avatar === undefined))) return undefined;

  const fotoProvada = canalProvado ? avatar ?? fotoDoCanal : null;
  const url = fotoProvada ?? capaDaBiblioteca ?? fotoDoCanal ?? capaDaBusca;
  if (url) return { url, doCatalogo: false };
  if (aProcurarCapa && !noPrazo) return undefined;
  return capaDaMusica ? { url: capaDaMusica, doCatalogo: false } : null;
}

const fotosDaSessao = new Map<string, Foto>();
type Escolha = { foto: Foto | null; imediata: boolean };

/** A página monta por identidade. A primeira escolha fica nela até se sair. */
export function useFotoDoHeroiDoArtista(chave: string, fontes: FontesDaFoto) {
  const candidata = resolverFotoDoHeroi(fontes);
  const [escolha, setEscolha] = useState<Escolha | null>(() => {
    const conhecida = fontes.catalogo ? candidata : fotosDaSessao.get(chave) ?? candidata;
    return conhecida === undefined ? null : { foto: conhecida, imediata: true };
  });
  const [prazoAtingido, setPrazoAtingido] = useState(false);

  useEffect(() => {
    if (escolha) return;
    const prazo = setTimeout(() => setPrazoAtingido(true), PRAZO_DA_FOTO_DO_ARTISTA_MS);
    return () => clearTimeout(prazo);
  }, [escolha]);

  if (!escolha && (candidata !== undefined || prazoAtingido)) {
    setEscolha({ foto: candidata === undefined ? resolverFotoDoHeroi(fontes, true) ?? null : candidata, imediata: false });
  }

  const url = candidata?.url;
  const doCatalogo = candidata?.doCatalogo ?? false;
  useEffect(() => {
    // O que chegou depois do prazo só vale na abertura seguinte.
    if (url && (doCatalogo || !fotosDaSessao.has(chave))) fotosDaSessao.set(chave, { url, doCatalogo });
  }, [chave, url, doCatalogo]);

  // `decidida`: já há escolha (uma foto, ou nenhuma). Antes disso o topo espera.
  return { fotoDoHeroi: escolha?.foto ?? null, imediata: escolha?.imediata ?? false, decidida: escolha !== null };
}
