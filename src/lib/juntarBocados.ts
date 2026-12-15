/**
 * Juntar o vídeo da story do ano que chega aos bocados (15/12, lib/partilharImagem.ts).
 *
 * A WebView do iPhone só passa texto: o vídeo (uns 8 MB) vem em bocados de base64, cada
 * um com um tamanho múltiplo de 4, para se descodificar sozinho. Cada bocado acrescenta-se
 * ao ficheiro pela ordem; no último, a partilha. Um bocado fora de ordem (ou que não seja
 * base64) estraga o vídeo todo, e os que vêm a seguir desse vídeo ignoram-se, para o aviso
 * de erro aparecer uma vez só.
 *
 * Sem imports: quem escreve o ficheiro e partilha é quem chama.
 */
export type DestinoDoVideo = {
  abrir(nome: string): { acrescentar(b64: string): void; uri: string };
  partilhar(uri: string): Promise<void>;
};
export type BocadoDoVideo = { id?: unknown; i?: unknown; n?: unknown; dados?: unknown; nome: string };

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

export function criarJuntador(destino: DestinoDoVideo): (m: BocadoDoVideo) => Promise<void> {
  let emCurso: { id: string; proximo: number; acrescentar(b64: string): void; uri: string } | null = null;
  let estragado: string | null = null;
  return async (m) => {
    const { id, i, n, dados } = m;
    if (typeof id !== 'string' || typeof i !== 'number' || typeof n !== 'number' || typeof dados !== 'string') throw new Error('bocado inválido');
    if (id === estragado) return;
    try {
      if (!BASE64.test(dados) || dados.length % 4 !== 0) throw new Error('bocado inválido');
      if (i === 0) emCurso = { id, proximo: 0, ...destino.abrir(m.nome) };
      if (!emCurso || emCurso.id !== id || emCurso.proximo !== i) throw new Error('bocado fora de ordem');
      emCurso.acrescentar(dados);
      emCurso.proximo++;
    } catch (e) {
      estragado = id;
      emCurso = null;
      throw e;
    }
    if (i < n - 1) return;
    const { uri } = emCurso;
    emCurso = null;
    await destino.partilhar(uri);
  };
}
