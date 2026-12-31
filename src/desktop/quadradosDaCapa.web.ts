import { recorteDaCapa } from './glitch/renderer.web';

/**
 * As capas do acrílico do PC, já cortadas ao quadrado (31/12, "dar skip ou retroceder também causa lag").
 * Descodificar e encolher uma capa levava-se no instante do skip; agora a seguinte e a anterior
 * fazem-se com tudo parado, e no skip só falta dá-la à placa gráfica.
 */
export const LADO_DA_IMAGEM = 1024;
const feitos = new Map<string, Promise<ImageBitmap>>();

/** A capa num quadrado, com o mesmo corte da face. */
async function fazer(uri: string): Promise<ImageBitmap> {
  const img = new window.Image();
  img.crossOrigin = 'anonymous';
  img.src = uri;
  await img.decode();
  const { x, y, lado } = recorteDaCapa(img.naturalWidth, img.naturalHeight);
  return createImageBitmap(img, Math.round(x), Math.round(y), Math.max(1, Math.round(lado)), Math.max(1, Math.round(lado)),
    { resizeWidth: LADO_DA_IMAGEM, resizeHeight: LADO_DA_IMAGEM, resizeQuality: 'high' });
}

/** A de um endereço: a que já está feita, ou faz-se agora. É de todos: ninguém a fecha senão o `ficarCom`. */
export function quadradoDaCapa(uri: string): Promise<ImageBitmap> {
  const sabido = feitos.get(uri);
  if (sabido) return sabido;
  const novo = fazer(uri);
  feitos.set(uri, novo);
  // Uma falha (sem rede) não fica guardada: tenta-se outra vez quando for precisa.
  novo.catch(() => { if (feitos.get(uri) === novo) feitos.delete(uri); });
  return novo;
}

/** Larga todas menos estas: 4 MB cada uma. */
export function ficarCom(uris: readonly (string | null)[]): void {
  for (const [uri, p] of [...feitos]) {
    if (uris.includes(uri)) continue;
    feitos.delete(uri);
    void p.then((b) => b.close(), () => {});
  }
}
