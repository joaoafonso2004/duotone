import { faixaDoPedido, pedidosPorOrdem } from '../lib/downloadsExplicitos';
import { pedirDownload, podeDescarregar, situacaoDoDownloadDe } from '../lib/descarregarFaixa';
import { temPedido, useDownloadsFixados } from '../lib/downloadsFixados';
import { useConnectivity } from './connectivity';

/**
 * Os downloads que se pediram e ficaram por acabar (24/12): a app fechou a meio, ou a
 * rede caiu. Ficavam "not downloaded" até se ir à página dos Downloads carregar no
 * botão; agora retomam-se sozinhos quando há Wi-Fi.
 *
 * Um de cada vez, no máximo duas tentativas por música em cada abertura da app (uma que
 * já não existe não se pede para sempre), e pára às três falhas seguidas.
 */
const TENTATIVAS_POR_MUSICA = 2;
const FALHAS_SEGUIDAS = 3;
const tentativas = new Map<string, number>();
let aCorrer = false;

export async function retomarDownloads(): Promise<void> {
  const semCaminho = () => { const r = useConnectivity.getState(); return r.offline || r.dadosMoveis; };
  if (aCorrer || semCaminho() || useDownloadsFixados.getState().carregado !== 'ok') return;
  aCorrer = true;
  try {
    let falhas = 0;
    const registo = useDownloadsFixados.getState().registo;
    for (const id of pedidosPorOrdem(registo)) {
      if (semCaminho() || falhas >= FALHAS_SEGUIDAS) return;
      const t = faixaDoPedido(id, registo.pedidos[id]);
      // Entretanto pode ter-se tirado, ou descarregado por outro lado.
      if (!temPedido(id) || !podeDescarregar(t) || situacaoDoDownloadDe(t) !== 'em-falta') continue;
      const vez = tentativas.get(id) ?? 0;
      if (vez >= TENTATIVAS_POR_MUSICA) continue;
      tentativas.set(id, vez + 1);
      await pedirDownload(t);
      falhas = situacaoDoDownloadDe(t) === 'descarregada' ? 0 : falhas + 1;
    }
  } finally {
    aCorrer = false;
  }
}

/** Só para os testes. */
export function esquecerTentativas(): void { tentativas.clear(); }
