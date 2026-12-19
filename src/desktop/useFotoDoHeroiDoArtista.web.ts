import { useEffect, useState } from 'react';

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

  return { fotoDoHeroi: escolha?.foto ?? null, imediata: escolha?.imediata ?? false };
}
