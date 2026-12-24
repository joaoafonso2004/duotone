/**
 * As etiquetas de um ficheiro de áudio: título, artista, álbum, duração e capa (24/12,
 * "Your files"). O mesmo leitor nas duas plataformas, em vez de uma biblioteca em Rust e o
 * `AVAsset` no iPhone, que davam nomes diferentes à mesma música. Lê só os cabeçalhos: o
 * som nunca se descodifica. Um ficheiro estranho ou cortado dá o que se conseguiu ler, e
 * nunca rebenta nem fica em ciclo. Puro (`scripts/test-etiquetas-do-audio.ts`).
 */
export type Etiquetas = {
  titulo: string | null; artista: string | null; album: string | null;
  duracaoS: number | null;
  capa: { mime: string; bytes: Uint8Array } | null;
  /** Apple Lossless: o Windows não o toca. */
  semPerdasDaApple?: boolean;
};

const nada = (): Etiquetas => ({ titulo: null, artista: null, album: null, duracaoS: null, capa: null });
const ascii = (b: Uint8Array, i: number, n: number) => { let s = ''; for (let k = i; k < Math.min(i + n, b.length); k++) s += String.fromCharCode(b[k]); return s; };
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u32le = (b: Uint8Array, i: number) => ((b[i + 3] << 24) | (b[i + 2] << 16) | (b[i + 1] << 8) | b[i]) >>> 0;
const sete = (b: Uint8Array, i: number) => ((b[i] & 127) << 21) | ((b[i + 1] & 127) << 14) | ((b[i + 2] & 127) << 7) | (b[i + 3] & 127);

/** UTF-8 à mão: o Hermes nem sempre teve o TextDecoder, e um byte mau não pode rebentar. */
function utf8(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length;) {
    const c = b[i++];
    if (c < 0x80) { s += String.fromCharCode(c); continue; }
    const n = c >= 0xf0 && c < 0xf8 ? 3 : c >= 0xe0 && c < 0xf0 ? 2 : c >= 0xc2 && c < 0xe0 ? 1 : 0;
    if (!n || i + n > b.length) { s += '\ufffd'; continue; }
    let p = c & (0x3f >> n), k = 0;
    for (; k < n && (b[i + k] & 0xc0) === 0x80; k++) p = (p << 6) | (b[i + k] & 0x3f);
    if (k < n) { s += '\ufffd'; continue; }
    i += n;
    s += p <= 0x10ffff ? String.fromCodePoint(p) : '\ufffd';
  }
  return s;
}
function utf16(b: Uint8Array, grande: boolean): string {
  let i = 0;
  if (b[0] === 0xff && b[1] === 0xfe) { grande = false; i = 2; } else if (b[0] === 0xfe && b[1] === 0xff) { grande = true; i = 2; }
  let s = '';
  for (; i + 1 < b.length; i += 2) s += String.fromCharCode(grande ? (b[i] << 8) | b[i + 1] : (b[i + 1] << 8) | b[i]);
  return s;
}
const latim = (b: Uint8Array) => ascii(b, 0, b.length);
/** O texto limpo, só o primeiro valor se houver vários, e nada se for vazio. */
function limpo(s: string): string | null {
  const t = s.split('\u0000').map((x) => x.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()).filter(Boolean)[0] ?? '';
  return t.slice(0, 500) || null;
}
const tipoDaImagem = (b: Uint8Array): string | null =>
  b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png'
    : ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP' ? 'image/webp' : ascii(b, 0, 3) === 'GIF' ? 'image/gif' : null;
function imagem(bytes: Uint8Array): Etiquetas['capa'] {
  const mime = bytes.length > 100 ? tipoDaImagem(bytes) : null;
  return mime ? { mime, bytes: bytes.slice() } : null;
}
const segundos = (s: number): number | null => (Number.isFinite(s) && s > 0 && s < 86_400 ? s : null);

// ------------------------------------------------------------ ID3 (mp3, e às vezes aac, wav e flac)

function semSincronia(b: Uint8Array): Uint8Array {
  const s = new Uint8Array(b.length); let n = 0;
  for (let i = 0; i < b.length; i++) { s[n++] = b[i]; if (b[i] === 0xff && b[i + 1] === 0) i++; }
  return s.subarray(0, n);
}
function textoDoId3(b: Uint8Array): string | null {
  if (b.length < 2) return null;
  const r = b.subarray(1);
  return limpo(b[0] === 1 ? utf16(r, false) : b[0] === 2 ? utf16(r, true) : b[0] === 3 ? utf8(r) : latim(r));
}
function capaDoId3(b: Uint8Array, v2: boolean): Etiquetas['capa'] {
  let i = 1;
  if (v2) i = 4; else { while (i < b.length && b[i]) i++; i++; }
  i++; // o tipo da imagem
  // A descrição acaba num zero (dois em UTF-16).
  if (b[0] === 1 || b[0] === 2) { while (i + 1 < b.length && (b[i] || b[i + 1])) i += 2; i += 2; } else { while (i < b.length && b[i]) i++; i++; }
  return i < b.length ? imagem(b.subarray(i)) : null;
}
/** Lê o ID3v2 em `de`, e diz onde acaba. */
function lerId3v2(b: Uint8Array, de: number, e: Etiquetas): number {
  if (ascii(b, de, 3) !== 'ID3' || de + 10 > b.length) return de;
  const versao = b[de + 3], bandeiras = b[de + 5], fim = de + 10 + sete(b, de + 6);
  if (versao < 2 || versao > 4) return Math.min(fim, b.length);
  let corpo = b.subarray(de + 10, Math.min(fim, b.length));
  if (bandeiras & 0x80 && versao < 4) corpo = semSincronia(corpo);
  let i = 0;
  if (bandeiras & 0x40 && versao > 2) i = versao === 4 ? sete(corpo, 0) : u32(corpo, 0) + 4;
  const cab = versao === 2 ? 6 : 10;
  while (i + cab <= corpo.length && corpo[i]) {
    const id = ascii(corpo, i, versao === 2 ? 3 : 4);
    const n = versao === 2 ? (corpo[i + 3] << 16) | (corpo[i + 4] << 8) | corpo[i + 5] : versao === 4 ? sete(corpo, i + 4) : u32(corpo, i + 4);
    if (n <= 0 || i + cab + n > corpo.length) break;
    let q = corpo.subarray(i + cab, i + cab + n);
    const b2 = versao === 4 ? corpo[i + 9] : 0;
    if (b2 & 1) q = q.subarray(4);
    if (b2 & 2) q = semSincronia(q);
    if (id === 'TIT2' || id === 'TT2') e.titulo ??= textoDoId3(q);
    else if (id === 'TPE1' || id === 'TP1') e.artista ??= textoDoId3(q);
    else if (id === 'TALB' || id === 'TAL') e.album ??= textoDoId3(q);
    else if (id === 'TLEN' || id === 'TLE') e.duracaoS ??= segundos(Number(textoDoId3(q)) / 1000);
    else if (id === 'APIC' || id === 'PIC') e.capa ??= capaDoId3(q, versao === 2);
    i += cab + n;
  }
  return Math.min(fim + (bandeiras & 0x10 ? 10 : 0), b.length);
}
function lerId3v1(b: Uint8Array, e: Etiquetas): number {
  const i = b.length - 128;
  if (i < 0 || ascii(b, i, 3) !== 'TAG') return b.length;
  e.titulo ??= limpo(ascii(b, i + 3, 30)); e.artista ??= limpo(ascii(b, i + 33, 30)); e.album ??= limpo(ascii(b, i + 63, 30));
  return i;
}

const KBPS = {
  v1: [[0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448], [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384], [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]],
  v2: [[0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]],
};
type Trama = { bytes: number; hz: number; amostras: number; kbps: number; v1: boolean; mono: boolean };
function tramaMpeg(b: Uint8Array, i: number): Trama | null {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
  const v = (b[i + 1] >> 3) & 3, camada = (b[i + 1] >> 1) & 3, k = b[i + 2] >> 4, h = (b[i + 2] >> 2) & 3;
  if (v === 1 || !camada || !k || k === 15 || h === 3) return null;
  const v1 = v === 3, c = 3 - camada;
  const kbps = (v1 ? KBPS.v1 : KBPS.v2)[c][k], hz = [44100, 48000, 32000][h] >> (v1 ? 0 : v === 2 ? 1 : 2), cheio = (b[i + 2] >> 1) & 1;
  const amostras = c === 0 ? 384 : c === 1 || v1 ? 1152 : 576;
  const bytes = c === 0 ? (Math.floor((12_000 * kbps) / hz) + cheio) * 4 : Math.floor((amostras / 8) * 1000 * kbps / hz) + cheio;
  return bytes > 4 ? { bytes, hz, amostras, kbps, v1, mono: b[i + 3] >> 6 === 3 } : null;
}
function duracaoDoMp3(b: Uint8Array, de: number, ate: number): number | null {
  for (let i = de, fim = Math.min(ate, de + 200_000); i < fim; i++) {
    const t = tramaMpeg(b, i);
    // Duas seguidas: um 0xFF perdido numa capa parece uma trama.
    if (!t || (i + t.bytes + 4 < ate && !tramaMpeg(b, i + t.bytes))) continue;
    const x = i + 4 + (t.v1 ? (t.mono ? 17 : 32) : t.mono ? 9 : 17), marca = ascii(b, x, 4);
    if ((marca === 'Xing' || marca === 'Info') && u32(b, x + 4) & 1) return segundos((u32(b, x + 8) * t.amostras) / t.hz);
    if (ascii(b, i + 36, 4) === 'VBRI') return segundos((u32(b, i + 50) * t.amostras) / t.hz);
    // Sem a contagem: contam-se as tramas (um VBR sem cabeçalho dava uma duração errada).
    let n = 0, p = i;
    for (let q = tramaMpeg(b, p); q && p < ate; q = tramaMpeg(b, p)) { n++; p += q.bytes; }
    return segundos((n * t.amostras) / t.hz);
  }
  return null;
}
function duracaoDoAac(b: Uint8Array, de: number): number | null {
  const HZ = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
  let n = 0, hz = 0;
  for (let i = de; i + 7 <= b.length && b[i] === 0xff && (b[i + 1] & 0xf6) === 0xf0;) {
    hz = HZ[(b[i + 2] >> 2) & 15] ?? 0;
    const t = ((b[i + 3] & 3) << 11) | (b[i + 4] << 3) | (b[i + 5] >> 5);
    if (t < 7 || !hz) break;
    n += (b[i + 6] & 3) + 1; i += t;
  }
  return hz ? segundos((n * 1024) / hz) : null;
}

// ------------------------------------------------------------ comentários Vorbis (flac, ogg, opus)

function imagemDoFlac(q: Uint8Array): Etiquetas['capa'] {
  let i = 4; const mime = u32(q, i); i += 4 + mime; const desc = u32(q, i); i += 4 + desc + 16;
  const n = u32(q, i); i += 4;
  return i + n <= q.length && n > 0 ? imagem(q.subarray(i, i + n)) : null;
}
function deBase64(s: string): Uint8Array {
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const r = new Uint8Array(Math.floor((s.length * 3) / 4)); let n = 0, a = 0, k = 0;
  for (const c of s) { const v = L.indexOf(c); if (v < 0) continue; a = ((a << 6) | v) & 0xffffff; k += 6; if (k >= 8) { k -= 8; r[n++] = (a >> k) & 255; } }
  return r.subarray(0, n);
}
function comentarios(b: Uint8Array, e: Etiquetas): void {
  let i = 4 + u32le(b, 0);
  const quantos = Math.min(u32le(b, i), 2000); i += 4;
  for (let k = 0; k < quantos && i + 4 <= b.length; k++) {
    const n = u32le(b, i); i += 4;
    if (i + n > b.length) return;
    const linha = b.subarray(i, i + n); i += n;
    const igual = linha.indexOf(61);
    if (igual < 1) continue;
    const nome = ascii(linha, 0, igual).toUpperCase(), valor = linha.subarray(igual + 1);
    if (nome === 'TITLE') e.titulo ??= limpo(utf8(valor));
    else if (nome === 'ARTIST') e.artista ??= limpo(utf8(valor));
    else if (nome === 'ALBUM') e.album ??= limpo(utf8(valor));
    else if (nome === 'METADATA_BLOCK_PICTURE') e.capa ??= imagemDoFlac(deBase64(latim(valor)));
  }
}
function lerFlac(b: Uint8Array, de: number, e: Etiquetas): void {
  for (let i = de + 4, ultimo = false; !ultimo && i + 4 <= b.length;) {
    ultimo = !!(b[i] & 0x80);
    const tipo = b[i] & 0x7f, n = (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3], q = b.subarray(i + 4, i + 4 + n);
    if (tipo === 0 && q.length >= 18) {
      const hz = (q[10] << 12) | (q[11] << 4) | (q[12] >> 4);
      e.duracaoS = hz ? segundos(((q[13] & 15) * 4294967296 + u32(q, 14)) / hz) : null;
    } else if (tipo === 4) comentarios(q, e);
    else if (tipo === 6 && q.length > 32) e.capa ??= imagemDoFlac(q);
    i += 4 + n;
  }
}
/** Ogg: os dois primeiros pacotes (o que é, e os comentários) e o relógio da última página. */
function lerOgg(b: Uint8Array, e: Etiquetas): void {
  const pacotes: Uint8Array[] = []; let partes: Uint8Array[] = [], hz = 0, salto = 0;
  for (let i = 0; i + 27 <= b.length && ascii(b, i, 4) === 'OggS' && pacotes.length < 2;) {
    const n = b[i + 26]; let p = i + 27 + n;
    for (let k = 0; k < n; k++) {
      const t = b[i + 27 + k]; partes.push(b.subarray(p, p + t)); p += t;
      if (t < 255) {
        const tudo = new Uint8Array(partes.reduce((s, x) => s + x.length, 0)); let o = 0;
        for (const x of partes) { tudo.set(x, o); o += x.length; }
        pacotes.push(tudo); partes = [];
        if (pacotes.length === 2) break;
      }
    }
    i = p;
  }
  const [cabeca, texto] = pacotes;
  if (!cabeca) return;
  const opus = ascii(cabeca, 0, 8) === 'OpusHead', vorbis = ascii(cabeca, 1, 6) === 'vorbis';
  if (opus) { hz = 48000; salto = cabeca[10] | (cabeca[11] << 8); } else if (vorbis) hz = u32le(cabeca, 12);
  if (texto) comentarios(texto.subarray(opus ? 8 : 7), e);
  if (!hz) return;
  for (let i = b.length - 27; i >= 0; i--) {
    if (b[i] !== 79 || ascii(b, i, 4) !== 'OggS') continue;
    e.duracaoS = segundos((u32le(b, i + 10) * 4294967296 + u32le(b, i + 6) - salto) / hz);
    return;
  }
}

// ------------------------------------------------------------ mp4 e wav

function lerMp4(b: Uint8Array, e: Etiquetas): void {
  let doFilme: number | null = null;
  const DENTRO = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'udta', 'ilst']);
  const andar = (de: number, ate: number, nivel: number): void => {
    for (let i = de; i + 8 <= ate;) {
      let n = u32(b, i), cab = 8; const tipo = ascii(b, i + 4, 4);
      if (n === 1) { n = u32(b, i + 8) * 4294967296 + u32(b, i + 12); cab = 16; } else if (n === 0) n = ate - i;
      if (n < cab || i + n > ate) return;
      const a = i + cab, z = i + n;
      if (nivel < 8 && DENTRO.has(tipo)) andar(a, z, nivel + 1);
      else if (tipo === 'meta' && nivel < 8) andar(ascii(b, a + 4, 4) === 'hdlr' ? a : a + 4, z, nivel + 1);
      else if (tipo === 'mvhd' || tipo === 'mdhd') {
        const longo = b[a] === 1, escala = u32(b, a + (longo ? 20 : 12));
        const valor = longo ? u32(b, a + 24) * 4294967296 + u32(b, a + 28) : u32(b, a + 16);
        const s = escala ? segundos(valor / escala) : null;
        if (tipo === 'mvhd') doFilme = s; else e.duracaoS ??= s;
      } else if (tipo === 'stsd' && ascii(b, a + 12, 4) === 'alac') e.semPerdasDaApple = true;
      else if (tipo === '\u00a9nam' || tipo === '\u00a9ART' || tipo === '\u00a9alb' || tipo === 'covr') {
        if (ascii(b, a + 4, 4) === 'data') {
          const q = b.subarray(a + 16, Math.min(a + u32(b, a), z));
          if (tipo === 'covr') e.capa ??= imagem(q);
          else if (tipo === '\u00a9nam') e.titulo ??= limpo(utf8(q));
          else if (tipo === '\u00a9ART') e.artista ??= limpo(utf8(q));
          else e.album ??= limpo(utf8(q));
        }
      }
      i += n;
    }
  };
  andar(0, b.length, 0);
  e.duracaoS = doFilme ?? e.duracaoS;
}
function lerWav(b: Uint8Array, e: Etiquetas): void {
  let porSegundo = 0;
  for (let i = 12; i + 8 <= b.length;) {
    const id = ascii(b, i, 4), n = u32le(b, i + 4), a = i + 8;
    if (id === 'fmt ') porSegundo = u32le(b, a + 8);
    // O tamanho pode vir a zeros de um programa que não voltou atrás a escrevê-lo.
    else if (id === 'data' && porSegundo) e.duracaoS = segundos(Math.min(n || Infinity, b.length - a) / porSegundo);
    else if (id === 'id3 ' || id === 'ID3 ') lerId3v2(b, a, e);
    else if (id === 'LIST' && ascii(b, a, 4) === 'INFO') {
      for (let k = a + 4; k + 8 <= Math.min(a + n, b.length);) {
        const q = u32le(b, k + 4), t = limpo(utf8(b.subarray(k + 8, k + 8 + q))), nome = ascii(b, k, 4);
        if (nome === 'INAM') e.titulo ??= t; else if (nome === 'IART') e.artista ??= t; else if (nome === 'IPRD') e.album ??= t;
        k += 8 + q + (q & 1);
      }
    }
    i = a + n + (n & 1);
  }
}

/** Que ficheiro é, pelos bytes (o nome pode mentir), e o que diz de si. `null`: não é áudio que se conheça. */
export function lerEtiquetas(b: Uint8Array): Etiquetas | null {
  const e = nada();
  try {
    if (ascii(b, 4, 4) === 'ftyp') { lerMp4(b, e); return e; }
    if (ascii(b, 0, 4) === 'OggS') { lerOgg(b, e); return e; }
    if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE') { lerWav(b, e); return e; }
    const de = lerId3v2(b, 0, e);
    if (ascii(b, de, 4) === 'fLaC') { lerFlac(b, de, e); return e; }
    if (b[de] === 0xff && (b[de + 1] & 0xf6) === 0xf0) { e.duracaoS = duracaoDoAac(b, de) ?? e.duracaoS; return e; }
    const ate = lerId3v1(b, e), d = duracaoDoMp3(b, de, ate);
    if (d === null) return null;
    e.duracaoS = d;
    return e;
  } catch {
    return e;
  }
}
