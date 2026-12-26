import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { paginaDoArtista } from '../api/albunsDoArtista';
import { artistaPorId, type ArtistaPorId } from '../api/catalogo';
import { chaveDeArtista } from '../lib/artistName';
import {
  decidirPelosCanais, decidirPelosIds, provasDaPagina, type DecisaoDaIdentidade,
} from '../lib/identidadeDoArtista';
import { artistaDoCatalogoDe, garantirCatalogo, garantirIdDoArtista, idDoArtistaDaFaixa } from '../state/catalogoDeFaixas';
import type { Track } from '../types';

/** Quantas músicas da biblioteca com este nome ganham já o ID, ao abrir: uma pesquisa ao Deezer cada, uma vez. */
const COM_ID_AO_ABRIR = 3;

export type IdentidadeDoArtista = {
  /** Já se sabe quem é (sem música de origem, é logo a biblioteca). */
  pronta: boolean;
  /** A página é a do artista da música, e não a que o nome dá (`lib/identidadeDoArtista.ts`). */
  pelaMusica: boolean;
  /** As músicas da biblioteca que são dele. */
  faixas: Track[];
  /** As que escolhem o canal (`paginaDoArtista`): a música de onde se veio primeiro, quando é por ela. */
  provas: Track[];
  /**
   * Só com `pelaMusica`: a foto, os fãs e os parecidos pelo ID do catálogo.
   * `undefined`: a caminho; `null`: sem ID, ou o catálogo não respondeu.
   */
  doCatalogo: ArtistaPorId | null | undefined;
};

/** O ID do artista desta faixa, se o catálogo o sabe e for o deste nome (o de um convidado não conta). */
function idDeste(t: Track, alvo: string): number | null {
  const id = idDoArtistaDaFaixa(t);
  return id && chaveDeArtista(artistaDoCatalogoDe(t)) === alvo ? id : null;
}

/**
 * Quem é o artista de uma página aberta a partir de uma música (15/12, os dois
 * Isak). Sem `musica` (a grelha dos Artists, a pesquisa, um atalho) não faz nada:
 * a página é a da biblioteca, como sempre.
 *
 * Com ela: o ID do catálogo da música contra os das músicas da biblioteca com o
 * mesmo nome; sem IDs, o canal que a música prova contra o das da biblioteca.
 *
 * **Quanto custa.** Uma leitura ao `track_catalog` para a música e três da
 * biblioteca (as que o aparelho ainda não sabe), e o Deezer só para o que falta
 * (uma pesquisa por faixa, uma vez: o ID fica no aparelho). Sem IDs, uma página
 * de canal a mais no YouTube Music, a da música (a da biblioteca é a mesma que a
 * página ia pedir, e fica em memória). Por página aberta assim, não por visita.
 */
export function useIdentidadeDoArtista(
  nome: string, musica: Track | null | undefined, doNome: Track[], bibliotecaPronta: boolean,
): IdentidadeDoArtista {
  const alvo = chaveDeArtista(nome);
  const daMusica = musica?.sourceId ? `${musica.source}:${musica.sourceId}` : '';
  const chave = `${alvo}|${daMusica}`;
  const [decisao, setDecisao] = useState<{ chave: string; d: DecisaoDaIdentidade<Track>; id: number | null } | null>(null);
  const [doCatalogo, setDoCatalogo] = useState<{ id: number; a: ArtistaPorId | null } | null>(null);

  useEffect(() => {
    if (!musica || !daMusica || !alvo || !bibliotecaPronta) return;
    let vivo = true;
    void (async () => {
      let d: DecisaoDaIdentidade<Track> = { pelaMusica: false, faixas: doNome };
      let id: number | null = null;
      // A página da biblioteca é quase sempre a certa: pede-se já, e não só depois de se
      // saber quem é (26/12). Fica em memória, e é a que a página pede a seguir.
      void paginaDoArtista(nome, doNome.length ? doNome : [musica]).catch(() => {});
      try {
        // Uma leitura à tabela para todas; o Deezer só para o que ela não sabe.
        await garantirCatalogo([musica, ...doNome.slice(0, COM_ID_AO_ABRIR)]).catch(() => {});
        if (chaveDeArtista(artistaDoCatalogoDe(musica)) === alvo) id = await garantirIdDoArtista(musica);
        if (id) {
          await Promise.all(doNome.slice(0, COM_ID_AO_ABRIR)
            .filter((t) => !idDeste(t, alvo) && chaveDeArtista(artistaDoCatalogoDe(t)) === alvo)
            .map((t) => garantirIdDoArtista(t)));
        }
        const naBiblioteca = doNome.some((t) => `${t.source}:${t.sourceId}` === daMusica);
        const pelosIds = decidirPelosIds(id, doNome, (t) => idDeste(t, alvo), naBiblioteca);
        if (pelosIds) d = pelosIds;
        else {
          const [daPagina, daBiblioteca] = await Promise.all([paginaDoArtista(nome, [musica]), paginaDoArtista(nome, doNome)]);
          d = decidirPelosCanais(daPagina.canal, daBiblioteca.canal, doNome);
        }
      } catch {
        // Sem rede: a página de sempre.
      }
      if (!vivo) return;
      setDecisao({ chave, d, id: d.pelaMusica ? id : null });
      if (d.pelaMusica && id) {
        const a = await artistaPorId(id);
        if (vivo) setDoCatalogo({ id, a });
      }
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `chave` resume o nome e a música
  }, [chave, doNome, bibliotecaPronta]);

  const atual = musica && decisao?.chave === chave ? decisao : null;
  const provas = useMemo(() => (atual ? provasDaPagina(atual.d, musica) : []), [atual, musica]);
  if (!musica) return { pronta: bibliotecaPronta, pelaMusica: false, faixas: doNome, provas: doNome, doCatalogo: undefined };
  if (!atual) return { pronta: false, pelaMusica: false, faixas: [], provas: [], doCatalogo: undefined };
  return {
    pronta: true,
    pelaMusica: atual.d.pelaMusica,
    faixas: atual.d.faixas,
    provas,
    doCatalogo: !atual.d.pelaMusica ? undefined
      : !atual.id ? null
      : doCatalogo?.id === atual.id ? doCatalogo.a : undefined,
  };
}

/**
 * A foto escolhida pela página de um artista (PC, a cor da janela no
 * `RootNavigator.web.tsx`): a cor pelo nome seria a do artista da biblioteca, e
 * num homónimo é a do outro. A página publica a dela aqui, com esta chave.
 */
export const useFotoDaIdentidade = create<{ chave: string; foto: string | null }>(() => ({ chave: '', foto: null }));
export const chaveDaIdentidade = (nome: string, musica: Pick<Track, 'source' | 'sourceId'> | null | undefined) =>
  `${chaveDeArtista(nome)}|${musica ? `${musica.source}:${musica.sourceId}` : ''}`;

