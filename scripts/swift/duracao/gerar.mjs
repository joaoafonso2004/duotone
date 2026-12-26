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

const variantes = {
  original: [ftyp, moov({ duracao: true, mehd: false }), sidx, fragmentos],          // o que o YouTube da
  atual: [ftyp, moov({ duracao: false, mehd: false }), semIndice, fragmentos],       // o que o fixMp4Duration faz hoje
  mehd: [ftyp, moov({ duracao: false, mehd: true }), livre(sidx.length - 16), fragmentos], // mais o mehd, no lugar de 16 bytes do sidx
  sidx: [ftyp, moov({ duracao: false, mehd: false }), sidx, fragmentos],
  mehdsidx: [ftyp, moov({ duracao: false, mehd: true }), sidx, fragmentos],
};
const tamanhos = {};
for (const [nome, partes] of Object.entries(variantes)) {
  const f = Buffer.concat(partes);
  writeFileSync(join(pasta, `${nome}.m4a`), f);
  tamanhos[nome] = f.length;
}
if (tamanhos.atual !== tamanhos.original || tamanhos.mehd !== tamanhos.atual) throw new Error(`o tamanho mudou: ${JSON.stringify(tamanhos)}`);
console.log(JSON.stringify({ tamanhos, sidx: sidx.length, cabeca: primeiro, fragmentos: topo.filter((c) => c.tipo === 'moof').length, forma: caixas(readFileSync(join(pasta, 'mehd.m4a'))).slice(0, 5).map((c) => `${c.tipo}:${c.n}`) }));
