/**
 * Reconhecer a música que toca à volta (7/12/2026): a impressão digital do som.
 *
 * Como o Metrolist (cliente de YouTube Music no GitHub): uns segundos do
 * microfone dão uma "assinatura" (os picos do espectro, por bandas), que o
 * serviço do Shazam compara com o catálogo dele. O ShazamKit oficial da Apple
 * não serve: precisa de um serviço ativado no identificador da app, e no
 * sideload cada pessoa assina a IPA com a sua conta.
 *
 * O algoritmo é o do SongRec (Rust, GPL-3, github.com/marin-m/songrec), que o
 * vibra e o shazamio também seguem, passado a TypeScript tal e qual: as
 * mesmas janelas, os mesmos vizinhos, os mesmos arredondamentos (um `as u16`
 * do Rust satura em 0 e 65535, e aqui também). Mexer num número parte o
 * reconhecimento sem dar erro nenhum: o serviço só deixa de encontrar.
 *
 * Entra som mono a 16 kHz em inteiros de 16 bits (o módulo nativo grava assim).
 * Funções puras e sem imports: `scripts/test-assinatura-do-som.ts` corre em Node.
 */

export const TAXA_HZ = 16000;
/** Quanto se grava: o que o Metrolist e o SongRec mandam (o serviço não quer mais). */
export const SEGUNDOS_A_GRAVAR = 12;

const N = 2048;
const PASSO = 128;
const BINS = N / 2 + 1; // 1025
const HISTORICO = 256;

/** As quatro bandas onde se procuram picos (o número é o do formato). */
export const Banda = { B250_520: 0, B520_1450: 1, B1450_3500: 2, B3500_5500: 3 } as const;
export type Banda = (typeof Banda)[keyof typeof Banda];

export type Pico = { passo: number; magnitude: number; bin: number };

export type Assinatura = {
  taxaHz: number;
  amostras: number;
  picos: Map<Banda, Pico[]>;
};

// A janela de Hanning de 2050 pontos sem as pontas (os zeros): a do shazamio.
const JANELA = new Float64Array(N);
for (let i = 0; i < N; i++) JANELA[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 1)) / (N + 1));

// A FFT de 2048 pontos: a ordem dos bits trocada e os fatores, calculados uma vez.
const INVERTIDO = new Uint16Array(N);
for (let i = 0, bits = Math.log2(N); i < N; i++) {
  let r = 0;
  for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
  INVERTIDO[i] = r;
}
const COS = new Float64Array(N / 2);
const SEN = new Float64Array(N / 2);
for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos((2 * Math.PI * i) / N); SEN[i] = -Math.sin((2 * Math.PI * i) / N); }

/** A FFT no lugar (re, im), sem normalizar, como o rustfft. */
function fft(re: Float64Array, im: Float64Array): void {
  for (let i = 0; i < N; i++) {
    const j = INVERTIDO[i];
    if (j > i) { const t = re[i]; re[i] = re[j]; re[j] = t; const u = im[i]; im[i] = im[j]; im[j] = u; }
  }
  for (let tamanho = 2; tamanho <= N; tamanho <<= 1) {
    const metade = tamanho >> 1;
    const salto = N / tamanho;
    for (let inicio = 0; inicio < N; inicio += tamanho) {
      for (let k = 0; k < metade; k++) {
        const wr = COS[k * salto], wi = SEN[k * salto];
        const a = inicio + k, b = a + metade;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}

/** O `as u16` do Rust: trunca, e satura em 0 e 65535 (NaN dá 0). */
function u16(v: number): number {
  if (!(v > 0)) return 0;
  return v >= 65535 ? 65535 : Math.trunc(v);
}

/** A banda de uma frequência, como o `match frequency_hz as i32` do SongRec. */
export function bandaDe(hz: number): Banda | null {
  const f = Math.trunc(hz);
  if (f >= 250 && f <= 519) return Banda.B250_520;
  if (f >= 520 && f <= 1449) return Banda.B520_1450;
  if (f >= 1450 && f <= 3499) return Banda.B1450_3500;
  if (f >= 3500 && f <= 5500) return Banda.B3500_5500;
  return null;
}

const VIZINHOS_NA_FREQUENCIA = [-10, -7, -4, -3, 1, 2, 5, 8];
const VIZINHOS_NO_TEMPO = [-53, -45, 165, 172, 179, 186, 193, 200, 214, 221, 228, 235, 242, 249];

/** A assinatura de um bocado de som (mono, 16 kHz, inteiros de 16 bits). */
export function gerarAssinatura(som: Int16Array): Assinatura {
  const amostras = new Float64Array(N); // o anel das últimas 2048
  let posAmostras = 0;
  const ffts: Float64Array[] = Array.from({ length: HISTORICO }, () => new Float64Array(BINS));
  const espalhadas: Float64Array[] = Array.from({ length: HISTORICO }, () => new Float64Array(BINS));
  let posFfts = 0;
  let posEspalhadas = 0, escritasEspalhadas = 0;
  const re = new Float64Array(N), im = new Float64Array(N);
  const picos = new Map<Banda, Pico[]>();
  const anel = (pos: number, desvio: number) => (((pos + desvio) % HISTORICO) + HISTORICO) % HISTORICO;

  const blocos = Math.floor(som.length / PASSO);
  for (let bloco = 0; bloco < blocos; bloco++) {
    // 1. A FFT das últimas 2048 amostras, com a janela.
    for (let i = 0; i < PASSO; i++) amostras[posAmostras + i] = som[bloco * PASSO + i];
    posAmostras = (posAmostras + PASSO) % N;
    for (let i = 0; i < N; i++) { re[i] = amostras[(i + posAmostras) & (N - 1)] * JANELA[i]; im[i] = 0; }
    fft(re, im);
    const saida = ffts[posFfts];
    for (let i = 0; i < BINS; i++) saida[i] = Math.max((re[i] * re[i] + im[i] * im[i]) / (1 << 17), 0.0000000001);
    posFfts = (posFfts + 1) % HISTORICO;

    // 2. Espalhar os picos: na frequência (dois bins à frente) e no tempo (1, 3 e 6 para trás).
    const espalhada = espalhadas[posEspalhadas];
    espalhada.set(saida);
    for (let p = 0; p <= BINS - 3; p++) espalhada[p] = Math.max(espalhada[p], espalhada[p + 1], espalhada[p + 2]);
    for (const atras of [1, 3, 6]) {
      const anterior = espalhadas[anel(posEspalhadas, -atras)];
      for (let p = 0; p < BINS; p++) if (espalhada[p] > anterior[p]) anterior[p] = espalhada[p];
    }
    posEspalhadas = (posEspalhadas + 1) % HISTORICO;
    escritasEspalhadas++;

    // 3. Reconhecer os picos, 46 passos atrás (para haver vizinhos dos dois lados).
    if (escritasEspalhadas < 46) continue;
    const f46 = ffts[anel(posFfts, -46)];
    const e49 = espalhadas[anel(posEspalhadas, -49)];
    for (let bin = 10; bin <= 1014; bin++) {
      const v = f46[bin];
      if (!(v >= 1 / 64 && v >= e49[bin - 1])) continue;
      let maximo = 0;
      for (const d of VIZINHOS_NA_FREQUENCIA) maximo = Math.max(maximo, e49[bin + d]);
      if (!(v > maximo)) continue;
      for (const d of VIZINHOS_NO_TEMPO) maximo = Math.max(maximo, espalhadas[anel(posEspalhadas, d)][bin - 1]);
      if (!(v > maximo)) continue;
      const mag = (x: number) => Math.max(Math.log(x), 1 / 64) * 1477.3 + 6144;
      const m = mag(v), antes = mag(f46[bin - 1]), depois = mag(f46[bin + 1]);
      const variacao1 = m * 2 - antes - depois;
      if (!(variacao1 > 0)) continue;
      const variacao2 = ((depois - antes) * 32) / variacao1;
      const binCorrigido = (bin * 64 + u16(variacao2)) & 0xffff;
      const banda = bandaDe(binCorrigido * (TAXA_HZ / 2 / 1024 / 64));
      if (banda == null) continue;
      const lista = picos.get(banda) ?? [];
      lista.push({ passo: escritasEspalhadas - 46, magnitude: u16(m), bin: binCorrigido });
      picos.set(banda, lista);
    }
  }
  return { taxaHz: TAXA_HZ, amostras: blocos * PASSO, picos };
}

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** CRC-32 (IEEE), o do cabeçalho. */
export function crc32(bytes: Uint8Array, desde = 0): number {
  let c = 0xffffffff;
  for (let i = desde; i < bytes.length; i++) c = TABELA_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const ID_DA_TAXA: Record<number, number> = { 8000: 1, 11025: 2, 16000: 3, 32000: 4, 44100: 5, 48000: 6 };

/** A assinatura no formato binário do serviço (o `encode_to_binary` do SongRec). */
export function codificarAssinatura(a: Assinatura): Uint8Array {
  const bytes: number[] = [];
  const u32 = (v: number) => { bytes.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff); };
  u32(0xcafe2580); // magic1
  u32(0); // crc32, no fim
  u32(0); // tamanho sem o cabeçalho, no fim
  u32(0x94119c00); // magic2
  u32(0); u32(0); u32(0);
  u32((ID_DA_TAXA[a.taxaHz] ?? 3) << 27);
  u32(0); u32(0);
  u32(a.amostras + Math.trunc(a.taxaHz * 0.24));
  u32((15 << 19) + 0x40000);
  u32(0x40000000);
  u32(0); // tamanho sem o cabeçalho, outra vez
  for (const banda of [...a.picos.keys()].sort((x, y) => x - y)) {
    const corpo: number[] = [];
    let passo = 0;
    for (const p of a.picos.get(banda) ?? []) {
      if (p.passo - passo >= 255) {
        corpo.push(0xff, p.passo & 0xff, (p.passo >>> 8) & 0xff, (p.passo >>> 16) & 0xff, (p.passo >>> 24) & 0xff);
        passo = p.passo;
      }
      corpo.push((p.passo - passo) & 0xff, p.magnitude & 0xff, (p.magnitude >>> 8) & 0xff, p.bin & 0xff, (p.bin >>> 8) & 0xff);
      passo = p.passo;
    }
    u32(0x60030040 + banda);
    u32(corpo.length);
    bytes.push(...corpo);
    for (let i = 0; i < (4 - (corpo.length % 4)) % 4; i++) bytes.push(0);
  }
  const out = Uint8Array.from(bytes);
  const vista = new DataView(out.buffer);
  vista.setUint32(8, out.length - 48, true);
  vista.setUint32(52, out.length - 48, true);
  vista.setUint32(4, crc32(out, 8), true);
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function paraBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    s += B64[a >> 2] + B64[((a & 3) << 4) | ((b ?? 0) >> 4)]
      + (b === undefined ? '=' : B64[((b & 15) << 2) | ((c ?? 0) >> 6)])
      + (c === undefined ? '=' : B64[c & 63]);
  }
  return s;
}

/** O som que o módulo nativo devolve (base64 de inteiros de 16 bits little-endian). */
export function deBase64ParaSom(texto: string): Int16Array {
  const limpo = texto.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor((limpo.length * 3) / 4));
  let n = 0;
  for (let i = 0; i < limpo.length; i += 4) {
    const v = (B64.indexOf(limpo[i]) << 18) | (B64.indexOf(limpo[i + 1]) << 12)
      | ((i + 2 < limpo.length ? B64.indexOf(limpo[i + 2]) : 0) << 6) | (i + 3 < limpo.length ? B64.indexOf(limpo[i + 3]) : 0);
    if (n < bytes.length) bytes[n++] = (v >> 16) & 0xff;
    if (n < bytes.length && i + 2 < limpo.length) bytes[n++] = (v >> 8) & 0xff;
    if (n < bytes.length && i + 3 < limpo.length) bytes[n++] = v & 0xff;
  }
  const som = new Int16Array(Math.floor(n / 2));
  for (let i = 0; i < som.length; i++) {
    const v = bytes[2 * i] | (bytes[2 * i + 1] << 8);
    som[i] = v >= 0x8000 ? v - 0x10000 : v;
  }
  return som;
}

/**
 * O pedido ao serviço (o `recognize_song_from_signature` do SongRec). A
 * localização e o fuso são fixos: não se manda onde a pessoa está.
 */
export function pedidoDoReconhecimento(a: Assinatura, agora: number, id1: string, id2: string): { url: string; corpo: string } {
  const quando = agora >>> 0;
  const consulta = 'sync=true&webv3=true&sampling=true&connected=&shazamapiversion=v3&sharehub=true&hubv5minorversion=v5.1&hidelb=true&video=v3';
  const url = `https://amp.shazam.com/discovery/v5/en/US/android/-/tag/${id1.toUpperCase()}/${id2.toLowerCase()}?${consulta}`;
  const corpo = JSON.stringify({
    geolocation: { altitude: 300, latitude: 45, longitude: 2 },
    signature: {
      samplems: Math.trunc((a.amostras / a.taxaHz) * 1000),
      timestamp: quando,
      uri: `data:audio/vnd.shazam.sig;base64,${paraBase64(codificarAssinatura(a))}`,
    },
    timestamp: quando,
    timezone: 'Europe/Paris',
  });
  return { url, corpo };
}

export type MusicaReconhecida = { titulo: string; artista: string; capa: string | null };

/** O que se encontrou, ou `null` (sem correspondência, ou uma resposta estranha). */
export function lerResposta(json: unknown): MusicaReconhecida | null {
  const r = json as { matches?: unknown; track?: { title?: unknown; subtitle?: unknown; images?: { coverarthq?: unknown; coverart?: unknown } } } | null;
  if (!r || !Array.isArray(r.matches) || r.matches.length === 0 || !r.track) return null;
  const titulo = typeof r.track.title === 'string' ? r.track.title.trim() : '';
  const artista = typeof r.track.subtitle === 'string' ? r.track.subtitle.trim() : '';
  if (!titulo) return null;
  const capa = r.track.images?.coverarthq ?? r.track.images?.coverart;
  return { titulo, artista, capa: typeof capa === 'string' && /^https:\/\//.test(capa) ? capa : null };
}

/** Um UUID v4 qualquer (o caminho do pedido leva dois). */
export function uuidQualquer(aleatorio: () => number = Math.random): string {
  const h = Array.from({ length: 32 }, () => Math.floor(aleatorio() * 16).toString(16));
  h[12] = '4';
  h[16] = ((parseInt(h[16], 16) & 3) | 8).toString(16);
  const s = h.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
