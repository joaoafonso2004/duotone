import { avisarFeito } from './avisoDeRemocao';

/**
 * A imagem da story do ano no PC: uma transferência, como a exportação da
 * biblioteca (lib/guardarExportacao.web.ts). No iPhone é a folha de partilha.
 */
export async function partilharImagem(dataUrl: string, nome: string): Promise<void> {
  descarregar(await (await fetch(dataUrl)).blob(), nome);
  avisarFeito('Image saved', nome);
}

/** O vídeo da story do ano (15/12): no PC chega inteiro (um Blob pelo postMessage) e é uma transferência. */
export async function receberVideo(m: { video?: unknown; nome: string }): Promise<void> {
  if (!(m.video instanceof Blob) || !m.video.size) throw new Error('sem vídeo');
  descarregar(m.video, m.nome);
  avisarFeito('Video saved', m.nome);
}

function descarregar(blob: Blob, nome: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revogar só depois do clique: revogar antes cancela a própria transferência.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
