import { EXTENSOES, LADO_DA_CAPA, MAXIMO_DA_CAPA, type Extensao } from './ficheirosLocais';
import type { Escolhido, RespostaDoServidor, SessaoDosFicheiros } from './discoDosFicheirosTipos';

/**
 * PC: os ficheiros da pessoa no disco, e a conversa com o servidor deles (24/12, "Your
 * files"), por cima da casca (`desktop/src/ficheiros.rs`). O par do iPhone é o
 * `discoDosFicheiros.ts`. A página não fala com o servidor: ele não tem CORS, de propósito.
 */
const ponte = (): any => (typeof window === 'undefined' ? null : (window as any).duotoneDesktop ?? null);
/** A casca de antes da 9.3.0 não os guarda. */
export const PODE_ESCOLHER: boolean = !!ponte()?.entradaDeFicheiro;

export const doDom = (f: globalThis.File): Escolhido => ({ nome: f.name, tamanho: f.size, ler: async () => new Uint8Array(await f.arrayBuffer()) });

/** A janela de escolher do Windows. Sem escolha, nada. */
export function escolherFicheiros(): Promise<Escolhido[]> {
  return new Promise((resolver) => {
    const campo = document.createElement('input');
    campo.type = 'file';
    campo.multiple = true;
    campo.accept = EXTENSOES.map((e) => `.${e}`).join(',');
    campo.style.display = 'none';
    const acabar = (r: Escolhido[]) => { campo.remove(); resolver(r); };
    campo.addEventListener('change', () => acabar([...(campo.files ?? [])].map(doDom)));
    campo.addEventListener('cancel', () => acabar([]));
    document.body.appendChild(campo);
    campo.click();
  });
}

export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
}

/** A capa em JPEG, com 320 de lado no máximo; `null` se não se lê. */
export async function capaPequena(capa: { mime: string; bytes: Uint8Array }): Promise<Uint8Array | null> {
  try {
    const imagem = await createImageBitmap(new Blob([capa.bytes as Uint8Array<ArrayBuffer>], { type: capa.mime }));
    const escala = Math.min(1, LADO_DA_CAPA / Math.max(imagem.width, imagem.height));
    const tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(imagem.width * escala));
    tela.height = Math.max(1, Math.round(imagem.height * escala));
    const ctx = tela.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imagem, 0, 0, tela.width, tela.height);
    imagem.close();
    const blob = await new Promise<Blob | null>((r) => tela.toBlob(r, 'image/jpeg', 0.82));
    return blob && blob.size <= MAXIMO_DA_CAPA ? new Uint8Array(await blob.arrayBuffer()) : null;
  } catch { return null; }
}

export async function guardar(id: string, extensao: Extensao, bytes: Uint8Array, capa: Uint8Array | null): Promise<void> {
  const caminho = String(await ponte().entradaDeFicheiro(id, extensao, capa?.length ?? 0, bytes.length));
  const partes = (capa ? [capa, bytes] : [bytes]) as Uint8Array<ArrayBuffer>[];
  const r = await fetch(caminho, { method: 'POST', body: new Blob(partes) });
  if (!r.ok) throw new Error(`guardar: ${r.status}`);
}

export async function noDisco(): Promise<{ audios: string[]; capas: string[] }> {
  const r = await ponte()?.ficheirosNoDisco?.();
  return { audios: r?.audios ?? [], capas: r?.capas ?? [] };
}
export async function tirar(id: string, tudo: boolean): Promise<void> { await ponte().tirarFicheiro(id, tudo); }

/** Os avisos de percentagem chegam a todos: cada pedido ouve só os do seu id. */
async function aAvancar<T>(id: string, aoAvancar: (pct: number) => void, f: () => Promise<T>): Promise<T> {
  const largar = ponte().onAvancoDoFicheiro((d: { id: string; pct: number }) => { if (d?.id === id) aoAvancar(d.pct); });
  try { return await f(); } finally { largar(); }
}
export const enviar = (id: string, comCapa: boolean, s: SessaoDosFicheiros, aoAvancar: (pct: number) => void): Promise<RespostaDoServidor> =>
  aAvancar(id, aoAvancar, () => ponte().enviarFicheiro(id, comCapa, s));
export const baixar = (id: string, extensao: Extensao | 'jpg', bytes: number, s: SessaoDosFicheiros, aoAvancar: (pct: number) => void): Promise<RespostaDoServidor> =>
  aAvancar(id, aoAvancar, () => ponte().baixarFicheiro(id, extensao, bytes, s));
export const apagarNoServidor = (id: string, s: SessaoDosFicheiros): Promise<RespostaDoServidor> => ponte().apagarFicheiro(id, s);
