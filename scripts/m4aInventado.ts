/**
 * m4a em fragmentos inventados, com a forma de um itag 140 (ftyp, moov, índice, moof/mdat),
 * para o tradutor do stream (`src/lib/mp4SemFragmentos.ts` e o par dele em Swift). As
 * amostras são bytes ao acaso: aqui prova-se onde vai cada byte, e não o som.
 */
export type Opcoes = {
  fragmentos?: number[];
  canais?: number;
  duracaoDaAmostra?: number;
  /** Quanto falta à última amostra para durar o mesmo que as outras. */
  ultimaMaisCurta?: number;
  maior?: number;
  indice?: 'free' | 'sidx' | 'nenhum' | 'v1' | 'de-outro-ficheiro';
  /** Mais (ou menos) amostras no índice do que no ficheiro. */
  amostrasAMais?: number;
  tamanhoFixo?: boolean;
  baseNoTfhd?: boolean;
  duracoesNoTrun?: boolean;
  doisTruns?: boolean;
  codec?: string;
  comecaEm?: number;
  mfra?: number;
  semMvex?: boolean;
  duasFaixas?: boolean;
  mdatDe64?: boolean;
  versaoDoMvhd?: number;
};

export function criarAcaso(semente: number) {
  let s = semente;
  const acaso = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return (n: number) => Math.floor(acaso() * n);
}

const junto = (p: Uint8Array[]) => {
  const t = new Uint8Array(p.reduce((s, x) => s + x.length, 0));
  let o = 0;
  for (const x of p) { t.set(x, o); o += x.length; }
  return t;
};
const u32 = (...v: number[]) => {
  const b = new Uint8Array(v.length * 4);
  const d = new DataView(b.buffer);
  v.forEach((x, i) => d.setUint32(i * 4, x >>> 0));
  return b;
};
const letras = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const caixa = (tipo: string, ...p: Uint8Array[]) => {
  const corpo = junto(p);
  return junto([u32(corpo.length + 8), letras(tipo), corpo]);
};

/** O ficheiro, e as amostras que lá vão dentro, por ordem. */
export function m4aInventado(o: Opcoes = {}, semente = 7): { bytes: Uint8Array; amostras: Uint8Array[] } {
  const inteiro = criarAcaso(semente);
  const porFragmento = o.fragmentos ?? [40, 40, 25];
  const cada = o.duracaoDaAmostra ?? 1024;
  const maior = o.maior ?? 700;
  const amostras: Uint8Array[] = [];
  const pedacos: Uint8Array[] = [];
  const indice: number[][] = [];
  const fixo = 200 + inteiro(300);
  let posicaoNoCorpo = 0;

  const moov = () => {
    const stsd = caixa('stsd', u32(0, 1), caixa(o.codec ?? 'mp4a', u32(0, 1, 0, 0), u32(((o.canais ?? 2) << 16) | 16, 0, 44100 << 16), caixa('esds', u32(0, 1, 2, 3))));
    const vazia = (t: string, n = 2) => caixa(t, u32(...Array(n).fill(0)));
    const trak = caixa('trak', caixa('tkhd', u32(7, 0, 0, 1, 0, 0), u32(...Array(15).fill(0))),
      caixa('free', u32(9, 9)),
      caixa('mdia', caixa('mdhd', u32(0, 0, 0, 44100, 0, 0)), caixa('hdlr', u32(0, 0), letras('soun'), u32(0, 0, 0)),
        caixa('minf', vazia('smhd'), caixa('dinf', caixa('dref', u32(0, 0))),
          caixa('stbl', stsd, vazia('stts'), vazia('stsc'), vazia('stsz', 3), vazia('stco')))));
    return caixa('moov', caixa('mvhd', u32((o.versaoDoMvhd ?? 0) << 24, 0, 0, 1000, 0), u32(...Array(20).fill(0))),
      ...(o.semMvex ? [] : [caixa('mvex', caixa('trex', u32(0, 1, 1, cada, o.tamanhoFixo ? fixo : 0, 0)))]),
      trak, ...(o.duasFaixas ? [trak] : []), caixa('udta', u32(1)));
  };
  const cabeca = [caixa('ftyp', letras('dash'), u32(0), letras('iso6mp41')), moov()];
  const tamanhoDaCabeca = junto(cabeca).length;
  const v1 = o.indice === 'v1';
  const tamanhoDoIndice = o.indice === 'nenhum' ? 0 : 8 + (v1 ? 32 : 24) + porFragmento.length * 12;
  const comeco = tamanhoDaCabeca + tamanhoDoIndice;

  porFragmento.forEach((quantas, f) => {
    const minhas = Array.from({ length: quantas }, () => {
      const n = o.tamanhoFixo ? fixo : 1 + inteiro(maior);
      return Uint8Array.from({ length: n }, () => inteiro(256));
    });
    const antes = amostras.length;
    amostras.push(...minhas);
    const ultimo = f === porFragmento.length - 1;
    const duracoes = minhas.map((_, i) => (ultimo && i === quantas - 1 ? cada - (o.ultimaMaisCurta ?? 0) : cada));
    const bandeiras = (o.baseNoTfhd ? 0x1 : 0x20000) | 0x8 | (o.tamanhoFixo ? 0x10 : 0);
    const montar = (tamanhoDoMoof: number) => {
      const h = o.mdatDe64 ? 16 : 8;
      const relativo = tamanhoDoMoof + h;
      const partes = o.doisTruns && quantas > 1 ? [[0, quantas >> 1], [quantas >> 1, quantas]] : [[0, quantas]];
      let dentro = 0;
      const truns = partes.map(([a, b], i) => {
        const g = (i === 0 ? 0x5 : 0) | (o.tamanhoFixo ? 0 : 0x200) | (o.duracoesNoTrun ? 0x100 : 0);
        const linhas: number[] = [];
        for (let k = a; k < b; k++) { if (g & 0x100) linhas.push(duracoes[k]); if (g & 0x200) linhas.push(minhas[k].length); dentro += minhas[k].length; }
        return caixa('trun', u32(g, b - a, ...(i === 0 ? [relativo, 0] : []), ...linhas));
      });
      return caixa('moof', caixa('mfhd', u32(0, f + 1)), caixa('traf',
        caixa('tfhd', u32(bandeiras, 1, ...(o.baseNoTfhd ? [0, comeco + posicaoNoCorpo] : []), cada, ...(o.tamanhoFixo ? [fixo] : []))),
        caixa('tfdt', u32(0, (o.comecaEm ?? 0) + antes * cada)), ...truns));
    };
    const moof = montar(montar(0).length);
    const som = junto(minhas);
    const mdat = o.mdatDe64 ? junto([u32(1), letras('mdat'), u32(0, som.length + 16), som]) : caixa('mdat', som);
    pedacos.push(moof, mdat);
    posicaoNoCorpo += moof.length + mdat.length;
    const aMais = ultimo ? (o.amostrasAMais ?? 0) * cada : 0;
    indice.push([moof.length + mdat.length, duracoes.reduce((s, d) => s + d, 0) + aMais, 0x90000000]);
  });

  if (o.indice === 'de-outro-ficheiro') indice[0][0] += 5000;
  const sidx = o.indice === 'nenhum' ? new Uint8Array(0)
    : caixa(o.indice === 'sidx' ? 'sidx' : 'free', u32(v1 ? 1 << 24 : 0, 1, 44100, ...(v1 ? [0, 0, 0, 0] : [0, 0]), indice.length, ...indice.flat()));
  const fim = o.mfra ? caixa('mfra', new Uint8Array(o.mfra)) : new Uint8Array(0);
  return { bytes: junto([...cabeca, sidx, ...pedacos, fim]), amostras };
}

/** Os casos que o CI corre nos dois lados: os do costume, os esquisitos e os estragados ao acaso. */
export function casosDeM4a(): Array<{ nome: string; bytes: Uint8Array }> {
  const com = (nome: string, o: Opcoes, semente?: number) => ({ nome, bytes: m4aInventado(o, semente).bytes });
  const casos = [
    com('como o itag 140', {}),
    com('o índice ainda com o nome dele', { indice: 'sidx' }),
    com('índice da versão 1', { indice: 'v1' }),
    com('sem índice', { indice: 'nenhum' }),
    com('índice que não bate certo', { indice: 'de-outro-ficheiro' }),
    com('mono', { canais: 1 }),
    com('seis canais', { canais: 6 }),
    com('a última amostra mais curta', { ultimaMaisCurta: 300 }),
    com('uma amostra só', { fragmentos: [1], ultimaMaisCurta: 10 }),
    com('blocos à justa', { fragmentos: [43, 43] }),
    com('tamanho por omissão', { tamanhoFixo: true }),
    com('base no tfhd', { baseNoTfhd: true }),
    com('durações no trun', { duracoesNoTrun: true }),
    com('dois truns', { doisTruns: true }),
    com('mdat de 64 bits', { mdatDe64: true }),
    com('com mfra', { mfra: 60 }),
    com('sobra a mais no fim', { mfra: 9000 }),
    com('amostra grande de mais', { maior: 4000 }),
    com('outro codec', { codec: 'ac-3' }),
    com('não começa no 0', { comecaEm: 4096 }),
    com('sem mvex', { semMvex: true }),
    com('duas faixas', { duasFaixas: true }),
    com('mvhd da versão 1', { versaoDoMvhd: 1 }),
    com('o índice promete 3 a mais', { amostrasAMais: 3 }),
    com('o índice promete 40 a mais', { amostrasAMais: 40 }),
    com('o índice promete 5 a menos', { amostrasAMais: -5 }),
  ];
  const inteiro = criarAcaso(23);
  for (let n = 0; n < 25; n++) {
    casos.push(com(`ao acaso ${n + 1}`, {
      fragmentos: Array.from({ length: 1 + inteiro(6) }, () => 1 + inteiro(90)), canais: 1 + inteiro(2), maior: 1 + inteiro(1536),
      doisTruns: inteiro(2) === 1, baseNoTfhd: inteiro(2) === 1, tamanhoFixo: inteiro(4) === 0, duracaoDaAmostra: [1024, 2048, 960][inteiro(3)],
      indice: (['free', 'v1', 'sidx'] as const)[inteiro(3)], ultimaMaisCurta: inteiro(900),
    }, 100 + n));
  }
  // Estragados: uns bytes trocados na cabeça ou nos fragmentos, ou o ficheiro cortado.
  for (let n = 0; n < 150; n++) {
    const { bytes } = m4aInventado({ fragmentos: [30, 30, 30] }, 500 + (n % 5));
    const moofs: number[] = [];
    for (let i = 0; i + 4 < bytes.length; i++) if (bytes[i] === 109 && bytes[i + 1] === 111 && bytes[i + 2] === 111 && bytes[i + 3] === 102) moofs.push(i - 4);
    const onde = n % 3 === 0 ? inteiro(moofs[0]) : moofs[n % 3] + inteiro(200);
    for (let k = 0; k <= inteiro(3); k++) bytes[Math.min(bytes.length - 1, onde + k)] = inteiro(2) ? inteiro(256) : 255;
    casos.push({ nome: `estragado ${n + 1}`, bytes: n % 10 === 9 ? bytes.slice(0, inteiro(bytes.length)) : bytes });
  }
  return casos;
}
