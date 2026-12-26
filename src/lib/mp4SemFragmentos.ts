/**
 * Um m4a em fragmentos, servido ao AVPlayer como um mp4 normal (26/12).
 *
 * O AVFoundation só dá uma faixa em fragmentos como pronta depois de ler o ficheiro
 * inteiro, seja qual for o cabeçalho (ensaio no macOS, ver `audio-ios.md`): tocar enquanto
 * descarrega esperava na mesma pelo download todo. Num mp4 normal a cabeça diz tudo, mas
 * precisa do tamanho de cada amostra, e esses só chegam com os fragmentos.
 *
 * A saída: uma amostra AAC pode levar enchimento depois do fim, e nunca passa de 768 bytes
 * por canal. Com todas a `TAMANHO_FIXO`, a cabeça fica completa só com a duração, que o
 * `sidx` traz (o `mp4Fixer` muda-lhe o nome para `free`, mas o conteúdo fica). No disco
 * continua o ficheiro de sempre; isto é só o que o AVPlayer vê.
 *
 * Tudo o que não se reconhece dá `nao`, com o motivo, e a sessão serve o ficheiro como
 * dantes. Um fragmento estragado DEPOIS de começar dá `partido`: o motor leva um erro e o
 * leitor passa para o ficheiro no mesmo ponto.
 *
 * Quem serve o som é o Swift (`modules/duotone-stream/ios/Puro/Mp4SemFragmentos.swift`),
 * que faz exatamente esta conta; o CI corre os dois sobre os mesmos casos
 * (`scripts/swift/gerar-casos-stream.ts`). Mexer aqui é mexer lá. Sem imports.
 */

export const TAMANHO_FIXO = 1536;
/** Amostras por bloco do `stco` (cerca de 1 s), como no ensaio. */
export const AMOSTRAS_POR_BLOCO = 43;
/** Faltarem até tantas no fim (o `sidx` arredondado) resolve-se a repetir a última. */
export const FALTAS_NO_FIM = 8;
const SOBRA_NO_FIM = 4096;
const MAX_CABECA = 1024 * 1024;
const MAX_MOOF = 4 * 1024 * 1024;
const MAX_CAIXAS = 64;
const MAX_VIRTUAL = 0x7fffffff;

/** Lê do disco. Menos bytes do que os pedidos é um erro de leitura. */
export type Ler = (desde: number, quantos: number) => Uint8Array;
type Caixa = { tipo: string; inicio: number; corpo: number; fim: number };

class Recusa extends Error {}
const recusar = (motivo: string): never => { throw new Recusa(motivo); };

function u32(b: Uint8Array, o: number): number {
  if (o < 0 || o + 4 > b.length) recusar('curto');
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}
const u16 = (b: Uint8Array, o: number): number => u32(b, o) >>> 16;
/** 64 bits, só com a metade de cima a zero. */
function u64(b: Uint8Array, o: number): number {
  if (u32(b, o) !== 0) recusar('64-bits');
  return u32(b, o + 4);
}
const tipoEm = (b: Uint8Array, o: number): string => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

/** As caixas de [de, ate), que têm de o encher à justa. */
function caixas(b: Uint8Array, de: number, ate: number): Caixa[] {
  const lista: Caixa[] = [];
  let o = de;
  while (o < ate) {
    if (lista.length >= MAX_CAIXAS || o + 8 > ate) recusar('caixas');
    const n = u32(b, o);
    if (n < 8 || o + n > ate) recusar('caixas');
    lista.push({ tipo: tipoEm(b, o + 4), inicio: o, corpo: o + 8, fim: o + n });
    o += n;
  }
  return lista;
}
function uma(lista: Caixa[], tipo: string): Caixa {
  const certas = lista.filter((c) => c.tipo === tipo);
  if (certas.length !== 1) recusar(`sem-${tipo}`);
  return certas[0];
}

function junto(partes: Uint8Array[]): Uint8Array {
  const tudo = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of partes) { tudo.set(p, o); o += p.length; }
  return tudo;
}
function numeros(valores: number[]): Uint8Array {
  const b = new Uint8Array(valores.length * 4);
  valores.forEach((v, i) => {
    b[i * 4] = (v >>> 24) & 0xff; b[i * 4 + 1] = (v >>> 16) & 0xff; b[i * 4 + 2] = (v >>> 8) & 0xff; b[i * 4 + 3] = v & 0xff;
  });
  return b;
}
const letras = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));
function caixa(tipo: string, ...partes: Uint8Array[]): Uint8Array {
  const n = partes.reduce((s, p) => s + p.length, 8);
  return junto([numeros([n]), letras(tipo), ...partes]);
}
/** A caixa tal e qual, com um número de 32 bits trocado. */
function comNumero(b: Uint8Array, c: Caixa, noCorpo: number, valor: number): Uint8Array {
  if (c.corpo + noCorpo + 4 > c.fim) recusar('curto');
  const copia = b.slice(c.inicio, c.fim);
  copia.set(numeros([valor]), 8 + noCorpo);
  return copia;
}

type Fragmento = { inicios: number[]; tamanhos: number[]; duracao: number; base: number };

/** As amostras de um `moof` (`b`, que no ficheiro está em `onde`). `depoisDe`: o fim da última que já se tinha. */
function lerMoof(b: Uint8Array, onde: number, total: number, trexDuracao: number, trexTamanho: number, depoisDe: number): Fragmento {
  const traf = uma(caixas(b, 8, b.length), 'traf');
  const dentro = caixas(b, traf.corpo, traf.fim);
  const tfhd = uma(dentro, 'tfhd');
  const f = u32(b, tfhd.corpo) & 0xffffff;
  let p = tfhd.corpo + 8;
  let base = onde;
  let duracao = trexDuracao;
  let tamanho = trexTamanho;
  if (f & 0x1) { base = u64(b, p); p += 8; }
  if (f & 0x2) p += 4;
  if (f & 0x8) { duracao = u32(b, p); p += 4; }
  if (f & 0x10) { tamanho = u32(b, p); p += 4; }
  if (p > tfhd.fim) recusar('curto');
  let tempo = 0;
  const tfdt = dentro.filter((c) => c.tipo === 'tfdt');
  if (tfdt.length) tempo = b[tfdt[0].corpo] === 1 ? u64(b, tfdt[0].corpo + 4) : u32(b, tfdt[0].corpo + 4);

  const inicios: number[] = [];
  const tamanhos: number[] = [];
  let cursor = -1;
  let ultimo = Math.max(depoisDe, onde + b.length);
  for (const trun of dentro) {
    if (trun.tipo !== 'trun') continue;
    const g = u32(b, trun.corpo) & 0xffffff;
    const quantas = u32(b, trun.corpo + 4);
    let q = trun.corpo + 8;
    if (g & 0x1) { cursor = base + (u32(b, q) | 0); q += 4; }
    if (g & 0x4) q += 4;
    if (cursor < 0) recusar('sem-offset');
    const porAmostra = (g & 0x100 ? 4 : 0) + (g & 0x200 ? 4 : 0) + (g & 0x400 ? 4 : 0) + (g & 0x800 ? 4 : 0);
    // Sem nada por amostra, a contagem não tem limite no próprio `trun`: o do ficheiro chega.
    if (quantas > total || q + quantas * porAmostra > trun.fim) recusar('trun');
    for (let i = 0; i < quantas; i++) {
      let n = tamanho;
      if (g & 0x100) q += 4;
      if (g & 0x200) { n = u32(b, q); q += 4; }
      if (g & 0x400) q += 4;
      if (g & 0x800) q += 4;
      if (n < 1 || n > TAMANHO_FIXO) recusar('amostra');
      if (cursor < ultimo || cursor + n > total) recusar('fora');
      inicios.push(cursor);
      tamanhos.push(n);
      cursor += n;
      ultimo = cursor;
    }
  }
  if (!inicios.length) recusar('vazio');
  return { inicios, tamanhos, duracao, base: tempo };
}

/** A duração que o `sidx` soma, ou `null` se esta caixa não é o índice do ficheiro inteiro. */
function duracaoDoIndice(b: Uint8Array, c: Caixa, escala: number, primeiroMoof: number, total: number): number | null {
  if (c.fim - c.corpo < 36) return null;
  const v = b[c.corpo];
  if (v > 1 || u32(b, c.corpo + 8) !== escala) return null;
  // O avanço até ao primeiro fragmento: 32 bits na versão 0, 64 na 1.
  if (v === 1 && u32(b, c.corpo + 20) !== 0) return null;
  const avanco = u32(b, c.corpo + (v === 0 ? 16 : 24));
  const conta = c.corpo + (v === 0 ? 20 : 28);
  const quantas = u32(b, conta);
  if (quantas < 1 || quantas > 0xffff || conta + 4 + quantas * 12 !== c.fim) return null;
  let bytes = c.fim + avanco;
  if (bytes !== primeiroMoof) return null;
  let duracao = 0;
  for (let i = 0; i < quantas; i++) {
    const n = u32(b, conta + 4 + i * 12);
    if (n >= 0x80000000) return null;
    bytes += n;
    duracao += u32(b, conta + 8 + i * 12);
  }
  // Uma caixa pequena depois do último fragmento (o `mfra`) não é som.
  return bytes <= total && total - bytes <= SOBRA_NO_FIM && duracao > 0 && duracao <= 0xffffffff ? duracao : null;
}

export type EstadoDoTradutor = 'por-ver' | 'sim' | 'nao' | 'partido';

export class Mp4SemFragmentos {
  readonly total: number;
  estado: EstadoDoTradutor = 'por-ver';
  /** Porque é que não se traduz, ou o que partiu. */
  motivo = '';
  /** Quantas amostras a cabeça promete. */
  amostras = 0;
  /** Quantas delas já estão inteiras no disco. */
  prontas = 0;
  /** O tamanho do ficheiro que o AVPlayer vê. */
  totalVirtual = 0;
  private cabeca: Uint8Array = new Uint8Array(0);
  private inicios: number[] = [];
  private tamanhos: number[] = [];
  /** A próxima caixa de topo por ver. */
  private cursor = 0;
  private trexDuracao = 0;
  private trexTamanho = 0;

  constructor(total: number) { this.total = total; }

  /** Decide, com o que já está seguido no disco, se este ficheiro se traduz. Uma vez só. */
  preparar(seguidos: number, ler: Ler): boolean {
    if (this.estado !== 'por-ver') return this.estado === 'sim';
    try {
      this.montar(seguidos, ler);
      this.estado = 'sim';
    } catch (e) {
      this.estado = 'nao';
      this.motivo = e instanceof Recusa ? e.message : 'erro';
      return false;
    }
    this.avancar(seguidos, ler);
    return true;
  }

  /** Mais bytes seguidos no disco: lê os fragmentos que chegaram e conta as amostras prontas. */
  avancar(seguidos: number, ler: Ler): void {
    if (this.estado !== 'sim') return;
    try {
      this.indexar(seguidos, ler);
    } catch (e) {
      this.estado = 'partido';
      this.motivo = e instanceof Recusa ? e.message : 'erro';
    }
    while (this.prontas < this.inicios.length && this.inicios[this.prontas] + this.tamanhos[this.prontas] <= seguidos) this.prontas++;
    if (this.estado !== 'sim' || seguidos < this.total || this.prontas === this.amostras) return;
    if (this.prontas > 0 && this.amostras - this.prontas <= FALTAS_NO_FIM) this.prontas = this.amostras;
    else { this.estado = 'partido'; this.motivo = 'faltam'; }
  }

  /** Até onde o ficheiro virtual se pode ler, a contar do 0. */
  get prontoAte(): number {
    return this.cabeca.length + this.prontas * TAMANHO_FIXO;
  }

  /** Os bytes [desde, desde + quantos) do ficheiro virtual, até ao `prontoAte`; `null` se o disco não os deu. */
  ler(desde: number, quantos: number, ler: Ler): Uint8Array | null {
    const ate = Math.min(desde + quantos, this.prontoAte);
    if (desde < 0 || ate <= desde) return new Uint8Array(0);
    const saida = new Uint8Array(ate - desde);
    const c = this.cabeca.length;
    if (desde < c) saida.set(this.cabeca.subarray(desde, Math.min(ate, c)), 0);
    if (ate <= c) return saida;
    let k = Math.floor((Math.max(desde, c) - c) / TAMANHO_FIXO);
    const fim = Math.ceil((ate - c) / TAMANHO_FIXO);
    while (k < fim) {
      // As amostras seguidas no disco leem-se de uma vez.
      const primeira = Math.min(k, this.inicios.length - 1);
      let ultima = primeira;
      while (ultima + 1 < this.inicios.length && ultima + 1 - primeira + k < fim
        && this.inicios[ultima + 1] === this.inicios[ultima] + this.tamanhos[ultima]) ultima++;
      const de = this.inicios[primeira];
      const n = this.inicios[ultima] + this.tamanhos[ultima] - de;
      const lido = ler(de, n);
      if (lido.length !== n) return null;
      for (let i = primeira; i <= ultima; i++, k++) {
        const v = c + k * TAMANHO_FIXO;
        const a = Math.max(v, desde);
        const b = Math.min(v + this.tamanhos[i], ate);
        if (b > a) saida.set(lido.subarray(this.inicios[i] - de + a - v, this.inicios[i] - de + b - v), a - desde);
      }
    }
    return saida;
  }

  private indexar(seguidos: number, ler: Ler): void {
    while (this.inicios.length < this.amostras && this.cursor < this.total) {
      const o = this.cursor;
      if (o + 8 > seguidos) return;
      const c = lerTudo(ler, o, 8);
      let n = u32(c, 0);
      const tipo = tipoEm(c, 4);
      let h = 8;
      if (n === 1) {
        if (o + 16 > seguidos) return;
        n = u64(lerTudo(ler, o + 8, 8), 0);
        h = 16;
      } else if (n === 0) n = this.total - o;
      if (n < h || o + n > this.total) recusar('caixas');
      if (tipo === 'moof') {
        if (h !== 8 || n > MAX_MOOF) recusar('moof');
        if (o + n > seguidos) return;
        this.juntarMoof(lerTudo(ler, o, n), o);
      }
      this.cursor = o + n;
    }
  }

  private juntarMoof(b: Uint8Array, onde: number): Fragmento {
    const u = this.inicios.length - 1;
    const f = lerMoof(b, onde, this.total, this.trexDuracao, this.trexTamanho, u < 0 ? 0 : this.inicios[u] + this.tamanhos[u]);
    const cabem = Math.min(f.inicios.length, this.amostras - this.inicios.length);
    for (let i = 0; i < cabem; i++) { this.inicios.push(f.inicios[i]); this.tamanhos.push(f.tamanhos[i]); }
    return f;
  }

  private montar(seguidos: number, ler: Ler): void {
    // 1. A cabeça: tudo até ao primeiro moof, que tem de estar inteiro no disco.
    const topo: Caixa[] = [];
    let moof = -1;
    let fimDoMoof = 0;
    for (let o = 0; moof < 0;) {
      if (topo.length >= MAX_CAIXAS || o > MAX_CABECA) recusar('cabeca');
      if (o + 8 > seguidos) recusar('por-chegar');
      const c = lerTudo(ler, o, 8);
      const n = u32(c, 0);
      const tipo = tipoEm(c, 4);
      if (n < 8 || tipo === 'mdat') recusar('cabeca');
      if (tipo === 'moof') {
        if (n > MAX_MOOF) recusar('moof');
        moof = o;
        fimDoMoof = o + n;
      } else topo.push({ tipo, inicio: o, corpo: o + 8, fim: o + n });
      o += n;
    }
    if (moof > MAX_CABECA) recusar('cabeca');
    if (fimDoMoof > seguidos) recusar('por-chegar');
    const b = lerTudo(ler, 0, moof);

    // 2. O moov: uma faixa de som em AAC, e as escalas.
    const moov = uma(topo, 'moov');
    const noMoov = caixas(b, moov.corpo, moov.fim);
    const mvhd = uma(noMoov, 'mvhd');
    const trak = uma(noMoov, 'trak');
    const mvex = uma(noMoov, 'mvex');
    const trex = uma(caixas(b, mvex.corpo, mvex.fim), 'trex');
    const noTrak = caixas(b, trak.corpo, trak.fim);
    const tkhd = uma(noTrak, 'tkhd');
    const mdia = uma(noTrak, 'mdia');
    const noMdia = caixas(b, mdia.corpo, mdia.fim);
    const mdhd = uma(noMdia, 'mdhd');
    const hdlr = uma(noMdia, 'hdlr');
    const minf = uma(noMdia, 'minf');
    const noMinf = caixas(b, minf.corpo, minf.fim);
    const smhd = uma(noMinf, 'smhd');
    const dinf = uma(noMinf, 'dinf');
    const stbl = uma(noMinf, 'stbl');
    const stsd = uma(caixas(b, stbl.corpo, stbl.fim), 'stsd');
    if (b[mvhd.corpo] !== 0 || b[tkhd.corpo] !== 0 || b[mdhd.corpo] !== 0) recusar('versao');
    const escalaDoFilme = u32(b, mvhd.corpo + 12);
    const escala = u32(b, mdhd.corpo + 12);
    if (!escalaDoFilme || !escala) recusar('escala');
    if (stsd.fim - stsd.corpo < 36 || u32(b, stsd.corpo + 4) !== 1 || tipoEm(b, stsd.corpo + 12) !== 'mp4a') recusar('codec');
    const canais = u16(b, stsd.corpo + 32);
    if (canais < 1 || canais > 2) recusar('canais');
    this.trexDuracao = u32(b, trex.corpo + 12);
    this.trexTamanho = u32(b, trex.corpo + 16);

    // 3. Quanto dura: o índice, que tem de bater certo com o ficheiro inteiro.
    let duracao = 0;
    for (const c of topo) {
      if (c.tipo !== 'sidx' && c.tipo !== 'free') continue;
      duracao = duracaoDoIndice(b, c, escala, moof, this.total) ?? duracao;
    }
    if (!duracao) recusar('sem-indice');

    // 4. O primeiro fragmento: a duração de cada amostra, e se começa no 0.
    this.amostras = Number.MAX_SAFE_INTEGER;
    const primeiro = this.juntarMoof(lerTudo(ler, moof, fimDoMoof - moof), moof);
    if (primeiro.base !== 0) recusar('inicio');
    const cada = primeiro.duracao;
    if (!cada) recusar('duracao');
    const n = Math.ceil(duracao / cada);
    if (this.inicios.length > n) recusar('duracao');
    this.amostras = n;
    this.cursor = fimDoMoof;

    // 5. A cabeça nova.
    const doFilme = Math.floor((2 * duracao * escalaDoFilme + escala) / (2 * escala));
    if (doFilme > 0xffffffff) recusar('escala');
    const ultima = duracao - (n - 1) * cada;
    const ritmo = ultima === cada ? [[n, cada]] : n === 1 ? [[1, ultima]] : [[n - 1, cada], [1, ultima]];
    const blocos = Math.ceil(n / AMOSTRAS_POR_BLOCO);
    const resto = n % AMOSTRAS_POR_BLOCO;
    const porBloco = blocos === 1 ? [[1, n, 1]] : resto ? [[1, AMOSTRAS_POR_BLOCO, 1], [blocos, resto, 1]] : [[1, AMOSTRAS_POR_BLOCO, 1]];
    const comeco = (som: number): Uint8Array => {
      const onde = Array.from({ length: blocos }, (_, i) => som + i * AMOSTRAS_POR_BLOCO * TAMANHO_FIXO);
      const tabela = caixa('stbl', b.slice(stsd.inicio, stsd.fim),
        caixa('stts', numeros([0, ritmo.length, ...ritmo.flat()])),
        caixa('stsc', numeros([0, porBloco.length, ...porBloco.flat()])),
        caixa('stsz', numeros([0, TAMANHO_FIXO, n])),
        caixa('stco', numeros([0, blocos, ...onde])));
      return junto([
        caixa('ftyp', letras('M4A '), numeros([0]), letras('M4A mp42isom')),
        caixa('moov', comNumero(b, mvhd, 16, doFilme),
          caixa('trak', comNumero(b, tkhd, 20, doFilme),
            caixa('mdia', comNumero(b, mdhd, 16, duracao), b.slice(hdlr.inicio, hdlr.fim),
              caixa('minf', b.slice(smhd.inicio, smhd.fim), b.slice(dinf.inicio, dinf.fim), tabela)))),
        numeros([8 + n * TAMANHO_FIXO]), letras('mdat'),
      ]);
    };
    if (n * TAMANHO_FIXO > MAX_VIRTUAL - MAX_CABECA * 4) recusar('longa');
    this.cabeca = comeco(comeco(0).length);
    this.totalVirtual = this.cabeca.length + n * TAMANHO_FIXO;
  }
}

function lerTudo(ler: Ler, desde: number, quantos: number): Uint8Array {
  const b = ler(desde, quantos);
  if (b.length !== quantos) recusar('leitura');
  return b;
}
