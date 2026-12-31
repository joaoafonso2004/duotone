import type { MedidaDoAcrilico } from '../../modules/duotone-pano';
import { registar } from '../lib/eventos';
import { registarNaAbertura } from '../lib/playbackDiagnostics';

/**
 * O que a capa em acrílico custa no iPhone (31/12). Saiu na 9.6.8 sem ninguém a medir, e só o João é
 * que deu por ela ir a metade do ritmo do ecrã. A linha vai para o relatório; os números, até 3 por
 * abertura da app, para o `app_events` (só do aparelho do administrador: não está na lista do servidor).
 */
const MAXIMO_DE_EVENTOS = 3, MAXIMO_DE_LINHAS = 6;
let enviados = 0, linhas = 0;

export function guardarMedidaDoAcrilico(m: MedidaDoAcrilico): void {
  const { imagens, falhadas, hz, gpuMs, gpuMaiorMs, escala, lento, quente, trocaMs } = m;
  if (linhas++ < MAXIMO_DE_LINHAS) registarNaAbertura(`acrylic: ${imagens} frames at ${hz}/s, ${falhadas} dropped, GPU ${gpuMs} ms (worst ${gpuMaiorMs}), scale ${escala}`
    + `${lento ? ', held at 60' : ''}${quente ? ', hot or low power' : ''}${trocaMs >= 0 ? `, new cover in ${trocaMs} ms` : ''}`);
  if (enviados >= MAXIMO_DE_EVENTOS) return;
  enviados++;
  registar('acrilico', { imagens, falhadas, hz, gpuMs, gpuMaiorMs, escala, lento, quente, trocaMs });
}
