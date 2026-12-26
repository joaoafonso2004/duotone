/**
 * Ensaio (26/12): o que e preciso no cabecalho de um m4a em fragmentos para o AVFoundation
 * saber a duracao sem ler o ficheiro todo. Gera som inventado (nada do YouTube) com a forma
 * de um itag 140 -- ftyp, moov com a duracao, sidx, e fragmentos de ~10 s -- e as variantes.
 * Uso: node gerar.mjs <pasta>   (precisa do ffmpeg no PATH)
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const pasta = process.argv[2];
const SEGUNDOS = 188;
mkdirSync(pasta, { recursive: true });
const cru = join(pasta, 'cru.mp4');
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `anoisesrc=d=${SEGUNDOS}:a=0.2:c=pink:r=44100:seed=7`, '-ac', '2',
  '-c:a', 'aac', '-b:a', '128k', '-movflags', '+dash+global_sidx', '-frag_duration', '10000000', '-bitexact', cru]);

const b = readFileSync(cru);
const caixas = (buf, de = 0, ate = buf.length) => {
  const l = [];
  for (let o = de; o + 8 <= ate;) {
    let n = buf.readUInt32BE(o), h = 8;
    if (n === 1) { n = Number(buf.readBigUInt64BE(o + 8)); h = 16; } else if (n === 0) n = ate - o;
    l.push({ tipo: buf.toString('latin1', o + 4, o + 8), o, n, h });
    o += n;
  }
  return l;
};
const caixa = (tipo, ...p) => { const c = Buffer.concat(p); const k = Buffer.alloc(8); k.writeUInt32BE(c.length + 8); k.write(tipo, 4, 'latin1'); return Buffer.concat([k, c]); };
const u32 = (v) => { const k = Buffer.alloc(4); k.writeUInt32BE(v); return k; };

const topo = caixas(b);
const pedaco = (c) => Buffer.from(b.subarray(c.o, c.o + c.n));
const ftyp = pedaco(topo.find((c) => c.tipo === 'ftyp'));
const moovDe = topo.find((c) => c.tipo === 'moov');
const sidx = pedaco(topo.find((c) => c.tipo === 'sidx'));
const primeiro = topo.find((c) => c.tipo === 'moof').o;
const fragmentos = b.subarray(primeiro, topo.filter((c) => c.tipo === 'mdat').at(-1).o + topo.filter((c) => c.tipo === 'mdat').at(-1).n);

let escalaDoFilme = 1000;
/** O moov outra vez: a duracao nos cabecalhos (ou zero), sem edts, com ou sem mehd. */
function moov({ duracao, mehd }) {
  const refazer = (de, ate, dentro) => Buffer.concat(caixas(b, de, ate).flatMap((c) => {
    const corpo = Buffer.from(b.subarray(c.o + c.h, c.o + c.n));
    if (c.tipo === 'edts' || c.tipo === 'mehd' || c.tipo === 'udta') return [];
    if (['trak', 'mdia', 'mvex'].includes(c.tipo)) {
      const filhos = refazer(c.o + c.h, c.o + c.n, c.tipo);
      const m = c.tipo === 'mvex' && mehd ? [caixa('mehd', u32(0), u32(Math.round(SEGUNDOS * escalaDoFilme)))] : [];
      return [caixa(c.tipo, ...m, filhos)];
    }
    const v0 = corpo[0] === 0;
    if (c.tipo === 'mvhd' || c.tipo === 'mdhd') {
      const escala = corpo.readUInt32BE(v0 ? 12 : 20);
      if (c.tipo === 'mvhd') escalaDoFilme = escala;
      if (!v0) throw new Error('cabecalho v1: nao esperado');
      corpo.writeUInt32BE(duracao ? Math.round(SEGUNDOS * escala) : 0, 16);
    }
    if (c.tipo === 'tkhd') { if (!v0) throw new Error('tkhd v1'); corpo.writeUInt32BE(duracao ? Math.round(SEGUNDOS * escalaDoFilme) : 0, 20); }
    return [caixa(c.tipo, corpo)];
  }));
  return caixa('moov', refazer(moovDe.o + moovDe.h, moovDe.o + moovDe.n));
}
const livre = (n) => { const f = Buffer.alloc(n); f.writeUInt32BE(n); f.write('free', 4, 'latin1'); return f; };
const semIndice = livre(sidx.length);

/**
 * `fixo`: o mesmo som SEM fragmentos. Um mp4 normal precisa do tamanho de cada amostra logo
 * na cabeca, e num ficheiro que ainda esta a chegar nao se sabem. Mas uma amostra AAC pode
 * levar enchimento depois do fim, e nunca passa de 768 bytes por canal: todas com 1536, e a
 * cabeca fica completa so com a duracao (que o sidx ja da). A app nao gravava isto: a sessao
 * servia-o ao AVPlayer a partir do ficheiro de sempre.
 */
const FIXO = 1536;
const amostras = []; // [offset em b, tamanho]
for (const c of topo.filter((x) => x.tipo === 'moof')) {
  const traf = caixas(b, c.o + 8, c.o + c.n).find((x) => x.tipo === 'traf');
  const dentro = caixas(b, traf.o + 8, traf.o + traf.n);
  const tfhd = dentro.find((x) => x.tipo === 'tfhd');
  const fh = b.readUInt32BE(tfhd.o + 8) & 0xffffff;
  let p = tfhd.o + 16;
  if (fh & 1) p += 8; if (fh & 2) p += 4; if (fh & 8) p += 4;
  const deOrigem = fh & 0x10 ? b.readUInt32BE(p) : 0;
  for (const trun of dentro.filter((x) => x.tipo === 'trun')) {
    const f = b.readUInt32BE(trun.o + 8) & 0xffffff;
    const n = b.readUInt32BE(trun.o + 12);
    let q = trun.o + 16, onde = c.o;
    if (f & 1) { onde = c.o + b.readInt32BE(q); q += 4; }
    if (f & 4) q += 4;
    for (let i = 0; i < n; i++) {
      if (f & 0x100) q += 4;
      let t = deOrigem;
      if (f & 0x200) { t = b.readUInt32BE(q); q += 4; }
      if (f & 0x400) q += 4; if (f & 0x800) q += 4;
      if (t > FIXO) throw new Error(`amostra de ${t}`);
      amostras.push([onde, t]); onde += t;
    }
  }
}
const corpoFixo = Buffer.alloc(amostras.length * FIXO);
amostras.forEach(([o, t], i) => b.copy(corpoFixo, i * FIXO, o, o + t));
function moovFixo(inicioDoSom) {
  const total = amostras.length * 1024;
  const refazer = (de, ate) => Buffer.concat(caixas(b, de, ate).flatMap((c) => {
    const corpo = Buffer.from(b.subarray(c.o + c.h, c.o + c.n));
    if (['edts', 'mvex', 'udta'].includes(c.tipo)) return [];
    if (['trak', 'mdia', 'minf'].includes(c.tipo)) return [caixa(c.tipo, refazer(c.o + c.h, c.o + c.n))];
    if (c.tipo === 'stbl') {
      const stsd = pedaco(caixas(b, c.o + 8, c.o + c.n).find((x) => x.tipo === 'stsd'));
      const POR_BLOCO = 43; // ~1 s
      const blocos = Math.ceil(amostras.length / POR_BLOCO), resto = amostras.length % POR_BLOCO;
      const stsc = [[1, POR_BLOCO], ...(resto && blocos > 1 ? [[blocos, resto]] : [])];
      return [caixa('stbl', stsd,
        caixa('stts', u32(0), u32(1), u32(amostras.length), u32(1024)),
        caixa('stsc', u32(0), u32(stsc.length), ...stsc.map(([p1, n]) => Buffer.concat([u32(p1), u32(n), u32(1)]))),
        caixa('stsz', u32(0), u32(FIXO), u32(amostras.length)),
        caixa('stco', u32(0), u32(blocos), ...Array.from({ length: blocos }, (_, i) => u32(inicioDoSom + i * POR_BLOCO * FIXO))))];
    }
    if (c.tipo === 'mvhd') corpo.writeUInt32BE(Math.round(total / 44100 * corpo.readUInt32BE(12)), 16);
    if (c.tipo === 'mdhd') corpo.writeUInt32BE(total, 16);
    if (c.tipo === 'tkhd') corpo.writeUInt32BE(Math.round(total / 44100 * escalaDoFilme), 20);
    return [caixa(c.tipo, corpo)];
  }));
  return caixa('moov', refazer(moovDe.o + moovDe.h, moovDe.o + moovDe.n));
}
const cabecaFixa = ftyp.length + moovFixo(0).length + 8;

const variantes = {
  original: [ftyp, moov({ duracao: true, mehd: false }), sidx, fragmentos],          // o que o YouTube da
  atual: [ftyp, moov({ duracao: false, mehd: false }), semIndice, fragmentos],       // o que o fixMp4Duration faz hoje
  mehd: [ftyp, moov({ duracao: false, mehd: true }), livre(sidx.length - 16), fragmentos], // mais o mehd, no lugar de 16 bytes do sidx
  sidx: [ftyp, moov({ duracao: false, mehd: false }), sidx, fragmentos],
  mehdsidx: [ftyp, moov({ duracao: false, mehd: true }), sidx, fragmentos],
  fixo: [ftyp, moovFixo(cabecaFixa), caixa('mdat', corpoFixo)],
};
const tamanhos = {};
for (const [nome, partes] of Object.entries(variantes)) {
  const f = Buffer.concat(partes);
  writeFileSync(join(pasta, `${nome}.m4a`), f);
  tamanhos[nome] = f.length;
}
if (tamanhos.atual !== tamanhos.original || tamanhos.mehd !== tamanhos.atual) throw new Error(`o tamanho mudou: ${JSON.stringify(tamanhos)}`);
// Quanto do `fixo` se pode servir com os primeiros 256 KB do ficheiro de sempre no disco.
const servivel = cabecaFixa + amostras.filter(([o, t]) => o + t <= 262_144).length * FIXO;
writeFileSync(join(pasta, 'fixo.inicio'), String(servivel));
console.log(JSON.stringify({ servivel, cabecaFixa, amostras: amostras.length, maior: Math.max(...amostras.map((x) => x[1])), tamanhos, sidx: sidx.length, cabeca: primeiro, fragmentos: topo.filter((c) => c.tipo === 'moof').length, forma: caixas(readFileSync(join(pasta, 'mehd.m4a'))).slice(0, 5).map((c) => `${c.tipo}:${c.n}`) }));
