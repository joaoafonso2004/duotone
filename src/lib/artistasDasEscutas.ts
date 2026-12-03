import { chaveDeArtista, criarLeitorDeArtistas, type FaixaParaLer } from './artistName';
import type { PlayRow } from './listeningStats';

/** O artista que conta numa escuta, ou `null` (não se sabe: o canal de quem pôs o vídeo não é artista). */
export type ArtistaDaEscuta = (r: PlayRow) => string | null;

/** O que o catálogo partilhado diz de uma faixa (o `FaixaResolvida` do `api/catalogo.ts`, só o que se usa). */
export type DoCatalogo = { artista: string; titulo: string; prova: 'artista' | 'duracao' };

/**
 * O artista que conta em cada escuta (3/12): o leitor aprende com o histórico todo (o
 * título e o canal de cada faixa, `PlayRow.canal`) e, quando o canal não prova nada, usa
 * o artista que o catálogo deu à faixa. Sem o canal guardado (o histórico de antes de
 * 3/12, até à releitura), lê o artista mostrado.
 */
export function artistaDasEscutas(rows: readonly PlayRow[], catalogo?: ReadonlyMap<string, DoCatalogo>): ArtistaDaEscuta {
  const faixas = new Map<string, FaixaParaLer>();
  for (const r of rows) {
    const k = `${r.source}:${r.sourceId}`;
    if (!faixas.has(k)) faixas.set(k, { source: r.source, sourceId: r.sourceId, title: r.title, artist: r.canal ?? r.artist });
  }
  const doCatalogo = (t: FaixaParaLer): string | null => {
    const c = catalogo?.get(`${t.source}:${t.sourceId}`);
    if (!c?.artista) return null;
    if (c.prova === 'artista') return c.artista;
    // Achada só pela duração: o título do catálogo tem de estar no do vídeo (ou ao contrário).
    const a = chaveDeArtista(c.titulo), b = chaveDeArtista(t.title);
    return a && b && (b.includes(a) || a.includes(b)) ? c.artista : null;
  };
  const ler = criarLeitorDeArtistas([...faixas.values()], { artistaDoCatalogo: catalogo ? doCatalogo : undefined });
  const memoria = new Map<string, string | null>();
  return (r) => {
    const k = `${r.source}:${r.sourceId}`;
    const sabido = memoria.get(k);
    if (sabido !== undefined) return sabido;
    const l = ler(faixas.get(k) ?? { source: r.source, sourceId: r.sourceId, title: r.title, artist: r.canal ?? r.artist });
    const nome = l.conta ? l.nomes[0] ?? null : null;
    memoria.set(k, nome);
    return nome;
  };
}

