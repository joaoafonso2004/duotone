/**
 * A capa de um ficheiro da pessoa (24/12, "Your files"). Na base é um nome, `local:<id>`:
 * a imagem está em cada aparelho.
 *
 *  - **No PC** troca-se ao ler da base (`capaDaqui`) por um endereço do servidor local, que
 *    serve em qualquer `<img>`, e volta ao nome ao escrever (`capaParaABase`).
 *  - **No iPhone** o nome anda na faixa até ao desenho (`capaParaDesenhar`, no
 *    `i18n/jsx-runtime.ts` e em quem lê imagens fora do desenho). O caminho da pasta da app
 *    muda a cada atualização: guardado com a fila ou com uma lista, deixava de existir.
 *
 * Sem imports: entra nas leituras da base, que correm em Node nos testes.
 */
const NOME = /^local:([\w-]{11})$/;
const NO_PC = /^\/ficheiros\/capa\/([\w-]{11})$/;
const noPc = (): boolean => typeof window !== 'undefined' && !!(window as { duotoneDesktop?: unknown }).duotoneDesktop;

export const nomeDaCapa = (id: string): string => `local:${id}`;

export function capaDaqui(capa: string | null | undefined): string | null {
  const id = capa ? NOME.exec(capa)?.[1] : null;
  return id && noPc() ? `/ficheiros/capa/${id}` : capa ?? null;
}
export function capaParaABase(capa: string | null | undefined): string | null {
  const id = capa ? NO_PC.exec(capa)?.[1] : null;
  return id ? nomeDaCapa(id) : capa ?? null;
}

let achar: (id: string) => string | null = () => null;
/** O iPhone diz onde está cada imagem (`lib/discoDosFicheiros.ts`). */
export function registarCapasLocais(f: (id: string) => string | null): void { achar = f; }

export function capaParaDesenhar(capa: string): string | null;
export function capaParaDesenhar(capa: string | null | undefined): string | null;
export function capaParaDesenhar(capa: string | null | undefined): string | null {
  const id = capa ? NOME.exec(capa)?.[1] : null;
  return id ? achar(id) : capa ?? null;
}

/** As props de uma imagem com o nome trocado pelo ficheiro; as mesmas, se não for uma destas. */
export function propsComCapa(props: any): any {
  const s = props?.source;
  if (!s) return props;
  const uri = typeof s === 'string' ? s : s.uri;
  if (typeof uri !== 'string' || !uri.startsWith('local:')) return props;
  const ficheiro = capaParaDesenhar(uri);
  return { ...props, source: ficheiro ? (typeof s === 'string' ? ficheiro : { ...s, uri: ficheiro }) : null };
}
