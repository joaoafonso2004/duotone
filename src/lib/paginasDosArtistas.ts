import type { AlbumDoArtista, CancaoComArtistas, MixDoArtista } from './albunsDoArtista';

/**
 * As páginas de artista guardadas no aparelho (26/12, o João: "os artistas demoram
 * muito a carregar, ou melhor as músicas e os álbuns"). A página faz três idas à rede
 * em fila (quem é o canal, a página dele, a lista das músicas), e só ficava em memória:
 * cada vez que a app abria pagava-se tudo outra vez.
 *
 * Aqui vive a parte pura: o que se guarda, durante quanto tempo e quantas. O disco está
 * em `api/paginasGuardadas.ts`. Só tipos: `scripts/test-pagina-do-artista-rapida.ts`.
 */

/** O que se leu da rede, antes de virar a página: refaz-se com a mesma função. */
export type LidoDoCanal = {
  canal: string;
  discos: AlbumDoArtista[];
  cancoes: CancaoComArtistas[];
  mix: MixDoArtista | null;
};
export type PaginaGuardada = LidoDoCanal & { em: number };

/** Até aqui serve tal como está, sem pedido nenhum. */
export const FRESCA_MS = 12 * 60 * 60_000;
/** Até aqui mostra-se logo e relê-se por baixo; depois, espera-se pela rede. */
export const SERVE_MS = 30 * 24 * 60 * 60_000;

export function estadoDaPagina(p: Pick<PaginaGuardada, 'em'> | null | undefined, agora: number): 'fresca' | 'velha' | 'nao-serve' {
  if (!p || !Number.isFinite(p.em)) return 'nao-serve';
  const idade = agora - p.em;
  // Um relógio que andou para trás não dá uma página eterna.
  if (idade < 0) return 'velha';
  return idade < FRESCA_MS ? 'fresca' : idade < SERVE_MS ? 'velha' : 'nao-serve';
}

/** O que se lê do disco, ou `null` se não tem a forma certa. */
export function lerPaginaGuardada(valor: unknown, canal: string): PaginaGuardada | null {
  const p = valor as PaginaGuardada | null;
  if (!p || typeof p !== 'object' || p.canal !== canal || typeof p.em !== 'number') return null;
  if (!Array.isArray(p.discos) || !Array.isArray(p.cancoes)) return null;
  if (!p.cancoes.every((c) => c && typeof c.videoId === 'string' && typeof c.titulo === 'string' && Array.isArray(c.artistas))) return null;
  if (!p.discos.every((d) => d && typeof d.id === 'string' && typeof d.titulo === 'string' && typeof d.tipo === 'string')) return null;
  return p;
}

/**
 * A relida traz alguma coisa que se veja? As reproduções mudam todos os dias, e trocar
 * a página por causa delas era a lista a reordenar-se à frente de quem a lê (27/11).
 */
export function mudouAPagina(antes: LidoDoCanal, agora: LidoDoCanal): boolean {
  const iguais = (a: readonly string[], b: readonly string[]) => {
    if (a.length !== b.length) return false;
    const la = new Set(a);
    return b.every((x) => la.has(x));
  };
  return antes.canal !== agora.canal
    || !iguais(antes.discos.map((d) => d.id), agora.discos.map((d) => d.id))
    || !iguais(antes.cancoes.map((c) => c.videoId), agora.cancoes.map((c) => c.videoId));
}

/**
 * Que canais saem do disco, do que se abriu há mais tempo para o mais recente
 * (`ordem`), para ficarem no máximo `ate`.
 */
export function aSairDoDisco(ordem: readonly string[], ate: number): string[] {
  return ordem.slice(0, Math.max(0, ordem.length - ate));
}
