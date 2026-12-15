import { File, Paths } from 'expo-file-system';
import { Share } from 'react-native';
import { criarJuntador } from './juntarBocados';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 → bytes, sem depender de `atob` (não existe em todos os motores). */
export function bytesDeBase64(b64: string): Uint8Array {
  const limpo = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((limpo.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < limpo.length; i += 4) {
    const a = B64.indexOf(limpo[i]!), b = B64.indexOf(limpo[i + 1]!);
    const c = i + 2 < limpo.length ? B64.indexOf(limpo[i + 2]!) : -1;
    const d = i + 3 < limpo.length ? B64.indexOf(limpo[i + 3]!) : -1;
    out[o++] = (a << 2) | (b >> 4);
    if (c >= 0) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0) out[o++] = ((c & 3) << 6) | d;
  }
  return out.subarray(0, o);
}

/**
 * A imagem da story do ano (um data URL) na folha de partilha do iPhone: as
 * Stories do Instagram, as Mensagens, Guardar imagem. É o mesmo gesto da
 * exportação (lib/guardarExportacao.ts). No PC é uma transferência
 * (partilharImagem.web.ts).
 */
export async function partilharImagem(dataUrl: string, nome: string): Promise<void> {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const ficheiro = new File(Paths.cache, nome);
  if (ficheiro.exists) ficheiro.delete();
  ficheiro.create();
  ficheiro.write(bytesDeBase64(b64));
  await Share.share({ url: ficheiro.uri });
}

/**
 * O vídeo da story do ano (15/12), que a WebView manda aos bocados de base64 (a ponte só
 * leva texto, e um de 8 MB de uma vez prendia-a): cada bocado junta-se ao ficheiro,
 * descodificado pelo nativo (lib/juntarBocados.ts), e no último abre-se a folha de
 * partilha (Guardar vídeo, as Stories do Instagram).
 */
export const receberVideo = criarJuntador({
  abrir(nome) {
    const ficheiro = new File(Paths.cache, nome);
    if (ficheiro.exists) ficheiro.delete();
    ficheiro.create();
    return { acrescentar: (b64) => ficheiro.write(b64, { encoding: 'base64', append: true }), uri: ficheiro.uri };
  },
  partilhar: async (uri) => { await Share.share({ url: uri }); },
});
