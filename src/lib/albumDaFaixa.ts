/**
 * O álbum de uma música, para o "Go to album" do menu (31/12, o feedback da stefbhd:
 * "there is no go to album button").
 *
 * A página do álbum abre pela playlist dele (`OLAK5uy_…`), e nenhuma música a traz. O que o
 * YouTube Music dá: a faixa de áudio diz o álbum na linha dela, com a página (`MPREb_…`); um
 * videoclipe não diz nada, e aí conta a canção oficial com o mesmo nome. Com o nome do álbum, a
 * pesquisa de álbuns traz a playlist.
 *
 * Só as leituras e as escolhas; quem pede é `api/albumDaFaixa.ts`. Na dúvida, nenhum: abrir o
 * álbum de outra pessoa é pior do que dizer que não há.
 */
import { chaveDoTitulo } from './albunsDoArtista';
import { artistasCompativeis, mesmaVersao } from './catalogoDaFaixa';
import type { CancaoDoYtMusic } from './cancoesDoYtMusic';
import type { AlbumEncontrado } from './pesquisaPorTipo';

/** O que se sabe do álbum antes de o procurar. `pagina`: o `MPREb_…`, a prova certa. */
export type PistaDoAlbum = { nome: string; pagina: string | null };

/** Para comparar nomes. Um título todo noutro alfabeto ficava vazio na chave, e tudo era igual a tudo. */
const chave = (t: string) => chaveDoTitulo(t) || t.trim().toLowerCase();

/** O álbum que o `next` do vídeo diz (a linha "Drake • Laugh Now Cry Later • 2020"). */
export function albumDoVideo(resposta: unknown, videoId: string): PistaDoAlbum | null {
  let linha: any = null;
  (function andar(o: any, fundo: number): void {
    if (linha || !o || typeof o !== 'object' || fundo > 40) return;
    if (o.playlistPanelVideoRenderer) {
      if (o.playlistPanelVideoRenderer.videoId === videoId) linha = o.playlistPanelVideoRenderer;
      return;
    }
    for (const k of Object.keys(o)) andar(o[k], fundo + 1);
  })(resposta, 0);
  for (const r of linha?.longBylineText?.runs ?? []) {
    const id = r?.navigationEndpoint?.browseEndpoint?.browseId;
    if (typeof id === 'string' && /^MPREb_[\w-]+$/.test(id) && typeof r.text === 'string' && r.text.trim()) {
      return { nome: r.text.trim(), pagina: id };
    }
  }
  return null;
}

type Pessoas = { artista: string; mesmoArtista: (a: string, b: string) => boolean };

/** O álbum da canção oficial: a do próprio vídeo, ou a do mesmo título, versão e artista. */
export function albumDaCancao(cancoes: readonly CancaoDoYtMusic[], f: Pessoas & { videoId: string; titulo: string }): PistaDoAlbum | null {
  const serve = (c: CancaoDoYtMusic) => chave(c.titulo) === chave(f.titulo) && mesmaVersao(c.titulo, f.titulo)
    && artistasCompativeis(c.artista, f.artista, f.mesmoArtista);
  const certa = cancoes.find((c) => c.album && c.videoId === f.videoId) ?? cancoes.find((c) => c.album && serve(c));
  return certa?.album ? { nome: certa.album, pagina: null } : null;
}

/** O álbum da pesquisa que é o da pista: pela página; senão pelo nome e pelo artista, o nome exato primeiro. */
export function escolherAlbum(albuns: readonly AlbumEncontrado[], pista: PistaDoAlbum, p: Pessoas): AlbumEncontrado | null {
  const pelaPagina = pista.pagina ? albuns.find((a) => a.pagina === pista.pagina) : undefined;
  if (pelaPagina) return pelaPagina;
  const doArtista = albuns.filter((a) => chave(a.titulo) === chave(pista.nome) && mesmaVersao(a.titulo, pista.nome)
    && artistasCompativeis(a.artista, p.artista, p.mesmoArtista));
  const exato = pista.nome.trim().toLowerCase();
  return doArtista.find((a) => a.titulo.trim().toLowerCase() === exato) ?? doArtista[0] ?? null;
}
