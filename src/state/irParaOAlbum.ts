import { albumDaFaixa } from '../api/albumDaFaixa';
import { avisarErro, avisarInfo, avisos } from '../lib/avisoDeRemocao';
import type { Destino } from '../lib/destinos';
import { mensagemDeErro } from '../lib/mensagemDeErro';
import type { Track } from '../types';

/** Só se diz que se está à procura quando demora: o que já se sabe abre logo. */
const DEMORA_MS = 350;
let pedido = 0;

/**
 * O "Go to album" (31/12), igual no iPhone e no PC: procura o álbum da música e abre a página
 * dele. Um segundo toque noutra música deixa cair o primeiro.
 */
export async function irParaOAlbum(t: Track, ir: (d: Destino) => unknown): Promise<void> {
  const este = ++pedido;
  let aviso: number | null = null;
  const relogio = setTimeout(() => { if (este === pedido) aviso = avisarInfo('Finding the album…'); }, DEMORA_MS);
  const calar = () => { clearTimeout(relogio); if (aviso !== null) avisos.fechar(aviso); };
  try {
    const a = await albumDaFaixa(t);
    calar();
    if (este !== pedido) return;
    if (!a) { avisarInfo("Couldn't find an album for this song"); return; }
    ir({ tipo: 'disco', id: a.id, titulo: a.titulo, capa: a.capa, artista: a.artista, ano: a.ano, formato: a.tipo });
  } catch (e) {
    calar();
    if (este === pedido) avisarErro(mensagemDeErro(e, "Couldn't open the album."));
  }
}
