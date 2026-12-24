import { File, Directory, Paths } from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import * as Manipulator from 'expo-image-manipulator';
import { LADO_DA_CAPA, MAXIMO_DA_CAPA, SERVIDOR_DOS_FICHEIROS, type Extensao } from './ficheirosLocais';
import { registarCapasLocais } from './capaLocal';
import { registarFicheirosDaPessoa } from './youtubeCache';
import type { Escolhido, RespostaDoServidor, SessaoDosFicheiros } from './discoDosFicheirosTipos';

/**
 * iPhone: os ficheiros da pessoa no disco, e a conversa com o servidor deles (24/12, "Your
 * files"). O par do PC é o `discoDosFicheiros.web.ts`, por cima da casca.
 *
 * `Documents/ficheiros/<id>.<extensão>` e `<id>.jpg`: numa pasta à parte, a limpeza da
 * cache nunca lhe toca. O leitor acha-os pelo `cachedAudioFile` de sempre
 * (`youtubeCache.ts`), e por isso o AutoMix, a onda e tocar sem rede não mudam.
 */
type Legado = typeof import('expo-file-system/legacy');
const legado = (): Legado => require('expo-file-system/legacy');

const pasta = () => new Directory(Paths.document, 'ficheiros');
/** O que há: id → nome do ficheiro. Lido uma vez; depois segue o que se escreve. */
let audios: Map<string, string> | null = null;
let capas = new Map<string, string>();
/** Uma capa trocada por outra com o mesmo nome não existe: o id sai do conteúdo do ficheiro. */
function lerPasta(): Map<string, string> {
  if (audios) return audios;
  const a = new Map<string, string>(), c = new Map<string, string>();
  try {
    const d = pasta();
    if (!d.exists) d.create({ intermediates: true, idempotent: true });
    for (const f of d.list()) {
      const m = f instanceof File ? /^([\w-]{11})\.(\w+)$/.exec(f.name) : null;
      if (m) (m[2] === 'jpg' ? c : a).set(m[1], m[0]);
      // O que ficou a meio quando a app fechou.
      else if (f instanceof File && f.name.endsWith('.parcial')) f.delete();
    }
  } catch { return new Map(); }
  capas = c;
  return (audios = a);
}
const onde = (nome: string) => new File(pasta(), nome);

registarCapasLocais((id) => { lerPasta(); const n = capas.get(id); return n ? onde(n).uri : null; });
registarFicheirosDaPessoa((id) => { const n = lerPasta().get(id); return n ? onde(n) : null; });

export const PODE_ESCOLHER = typeof File.pickFileAsync === 'function';

export async function escolherFicheiros(): Promise<Escolhido[]> {
  const r = await File.pickFileAsync({ multipleFiles: true, mimeTypes: ['audio/*'] });
  if (r.canceled) return [];
  return r.result.map((f) => ({
    nome: f.name, tamanho: f.size ?? 0,
    ler: () => f.bytes(),
    // A cópia que o iOS fez para a app: o ficheiro da pessoa fica onde estava.
    largar: () => { try { if (f.uri.startsWith(Paths.cache.uri) || f.uri.includes('/tmp/')) f.delete(); } catch { /* o iOS limpa */ } },
  }));
}

export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes as Uint8Array<ArrayBuffer>));
}

let conta = 0;
const temporario = (ext: string) => new File(Paths.cache, `ficheiro-${Date.now()}-${++conta}.${ext}`);
const apagar = (f: File) => { try { if (f.exists) f.delete(); } catch { /* fica para o iOS */ } };

/** A capa em JPEG, com 320 de lado no máximo; `null` se não se lê. */
export async function capaPequena(capa: { mime: string; bytes: Uint8Array }): Promise<Uint8Array | null> {
  const de = temporario(capa.mime.split('/')[1] ?? 'jpg');
  let feita: File | null = null;
  try {
    de.write(capa.bytes);
    const r = await Manipulator.manipulateAsync(de.uri, [{ resize: { width: LADO_DA_CAPA } }], { compress: 0.8, format: Manipulator.SaveFormat.JPEG });
    feita = new File(r.uri);
    // Uma capa ao alto passava dos 320 de altura, e o servidor não a aceita.
    if (r.height > LADO_DA_CAPA) {
      const antes = feita;
      feita = new File((await Manipulator.manipulateAsync(r.uri, [{ resize: { height: LADO_DA_CAPA } }], { compress: 0.8, format: Manipulator.SaveFormat.JPEG })).uri);
      apagar(antes);
    }
    const bytes = await feita.bytes();
    return bytes.length <= MAXIMO_DA_CAPA ? bytes : null;
  } catch { return null; } finally { apagar(de); if (feita) apagar(feita); }
}

function escrever(nome: string, bytes: Uint8Array): void {
  const parcial = onde(`${nome}.parcial`), fim = onde(nome);
  apagar(parcial);
  try {
    parcial.write(bytes);
    apagar(fim);
    parcial.moveSync(fim);
  } catch (e) { apagar(parcial); throw e; }
}
export async function guardar(id: string, extensao: Extensao, bytes: Uint8Array, capa: Uint8Array | null): Promise<void> {
  const a = lerPasta();
  if (capa) { escrever(`${id}.jpg`, capa); capas.set(id, `${id}.jpg`); }
  escrever(`${id}.${extensao}`, bytes);
  a.set(id, `${id}.${extensao}`);
}

export async function noDisco(): Promise<{ audios: string[]; capas: string[] }> {
  const a = lerPasta();
  return { audios: [...a.keys()], capas: [...capas.keys()] };
}

export async function tirar(id: string, tudo: boolean): Promise<void> {
  const a = lerPasta(), nome = a.get(id);
  if (nome) { const f = onde(nome); if (f.exists) f.delete(); a.delete(id); }
  if (tudo) { apagar(onde(`${id}.jpg`)); capas.delete(id); }
}

// ------------------------------------------------------------ o servidor

const SEM_REDE: RespostaDoServidor = { estado: 0, erro: 'rede', espera: null };
const cabecalhos = (s: SessaoDosFicheiros) => ({ authorization: `Bearer ${s.token}`, 'x-duotone-versao': s.versao, 'x-duotone-aparelho': s.aparelho });
function resposta(estado: number, corpo: string | null, espera: string | null | undefined): RespostaDoServidor {
  let erro: string | null = null;
  try { erro = JSON.parse(corpo ?? '')?.erro ?? null; } catch { /* sem corpo */ }
  return { estado, erro, espera: Number(espera) || null };
}
const doCabecalho = (h: Record<string, string> | undefined, nome: string) => Object.entries(h ?? {}).find(([k]) => k.toLowerCase() === nome)?.[1];
const pct = (feito: number, total: number) => (total > 0 ? Math.min(100, Math.round((feito / total) * 100)) : 0);

/** O corpo é a capa e logo a seguir o áudio: num ficheiro só, que o iOS envia sem o ler para a memória. */
export async function enviar(id: string, comCapa: boolean, s: SessaoDosFicheiros, aoAvancar: (pct: number) => void): Promise<RespostaDoServidor> {
  const nome = lerPasta().get(id);
  if (!nome) throw new Error('sem ficheiro');
  const audio = onde(nome), capa = comCapa && capas.has(id) ? await onde(capas.get(id)!).bytes() : null;
  let corpo = audio;
  if (capa) {
    corpo = temporario('envio');
    const som = await audio.bytes(), tudo = new Uint8Array(capa.length + som.length);
    tudo.set(capa); tudo.set(som, capa.length);
    corpo.write(tudo);
  }
  try {
    const fs = legado();
    const r = await fs.createUploadTask(`${SERVIDOR_DOS_FICHEIROS}/ficheiros/${id}`, corpo.uri, {
      httpMethod: 'POST', uploadType: fs.FileSystemUploadType.BINARY_CONTENT, sessionType: fs.FileSystemSessionType.FOREGROUND,
      headers: { ...cabecalhos(s), 'content-type': 'application/octet-stream', 'x-capa': String(capa?.length ?? 0) },
    }, (d) => aoAvancar(pct(d.totalBytesSent, d.totalBytesExpectedToSend))).uploadAsync();
    return r ? resposta(r.status, r.body, doCabecalho(r.headers, 'retry-after')) : SEM_REDE;
  } catch { return SEM_REDE; } finally { if (corpo !== audio) apagar(corpo); }
}

export async function baixar(id: string, extensao: Extensao | 'jpg', bytes: number, s: SessaoDosFicheiros, aoAvancar: (pct: number) => void): Promise<RespostaDoServidor> {
  const a = lerPasta(), aCapa = extensao === 'jpg', nome = `${id}.${extensao}`;
  const parcial = onde(`${nome}.${++conta}.parcial`);
  try {
    const fs = legado();
    const r = await fs.createDownloadResumable(`${SERVIDOR_DOS_FICHEIROS}/ficheiros/${id}${aCapa ? '/capa' : ''}`, parcial.uri,
      { headers: cabecalhos(s), sessionType: fs.FileSystemSessionType.FOREGROUND },
      (d) => aoAvancar(pct(d.totalBytesWritten, bytes))).downloadAsync();
    if (!r) return SEM_REDE;
    if (r.status !== 200) {
      let corpo: string | null = null;
      try { corpo = await parcial.text(); } catch { /* sem corpo */ }
      return resposta(r.status, corpo, doCabecalho(r.headers, 'retry-after'));
    }
    // Cortado a meio: não fica, e tenta-se outra vez.
    if (!aCapa && parcial.size !== bytes) return SEM_REDE;
    apagar(onde(nome));
    parcial.moveSync(onde(nome));
    (aCapa ? capas : a).set(id, nome);
    return { estado: 200, erro: null, espera: null };
  } catch { return SEM_REDE; } finally { apagar(onde(parcial.name)); }
}

export async function apagarNoServidor(id: string, s: SessaoDosFicheiros): Promise<RespostaDoServidor> {
  try {
    const r = await fetch(`${SERVIDOR_DOS_FICHEIROS}/ficheiros/${id}`, { method: 'DELETE', headers: cabecalhos(s) });
    return resposta(r.status, await r.text(), r.headers.get('retry-after'));
  } catch { return SEM_REDE; }
}
