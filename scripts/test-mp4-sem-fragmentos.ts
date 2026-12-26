/**
 * O tradutor do stream (26/12): um m4a em fragmentos servido ao AVPlayer como um mp4 normal
 * (`src/lib/mp4SemFragmentos.ts`, e o par dele em Swift, que o CI compara com este).
 *
 * O que se prova: cada amostra sai no sítio que a cabeça diz, igual à do ficheiro; a cabeça
 * não muda enquanto o download anda; nunca se dá um byte que ainda não chegou; e um ficheiro
 * estragado dá `nao` ou `partido`, nunca som errado. E que a música não pára sozinha quando
 * os bytes faltam (o João, 26/12), nos sítios do leitor que tratam disso.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-mp4-sem-fragmentos.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { casosDeM4a, criarAcaso, m4aInventado, type Opcoes } from './m4aInventado.ts';
const { Mp4SemFragmentos, TAMANHO_FIXO, AMOSTRAS_POR_BLOCO } = await import('../src/lib/mp4SemFragmentos.ts');
const { fixMp4Duration } = await import('../src/lib/mp4Fixer.ts');

let falhas = 0;
const caso = (nome: string, fn: () => void) => {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
};
const texto = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

type Caixa = { tipo: string; corpo: number; fim: number };
const num = (b: Uint8Array, o: number) => new DataView(b.buffer, b.byteOffset).getUint32(o);
const caixas = (b: Uint8Array, de = 0, ate = b.length): Caixa[] => {
  const l: Caixa[] = [];
  for (let o = de; o + 8 <= ate; o += num(b, o)) l.push({ tipo: String.fromCharCode(...b.subarray(o + 4, o + 8)), corpo: o + 8, fim: o + num(b, o) });
  return l;
};
const dentro = (b: Uint8Array, ...nomes: string[]): Caixa => nomes.reduce<Caixa>((c, n) => {
  const x = caixas(b, c.corpo, c.fim).find((y) => y.tipo === n);
  assert.ok(x, `sem ${n}`);
  return x!;
}, { tipo: '', corpo: 0, fim: b.length });

/** Lê o ficheiro virtual como um leitor de mp4: pelas tabelas da cabeça. */
function amostrasDe(v: Uint8Array) {
  const t = ['moov', 'trak', 'mdia', 'minf', 'stbl'];
  const stsz = dentro(v, ...t, 'stsz'), stco = dentro(v, ...t, 'stco'), stsc = dentro(v, ...t, 'stsc'), stts = dentro(v, ...t, 'stts');
  const n = num(v, stsz.corpo + 8), blocos = num(v, stco.corpo + 4), entradas = num(v, stsc.corpo + 4);
  const onde: number[] = [];
  for (let b = 1, e = 0; b <= blocos; b++) {
    if (e + 1 < entradas && num(v, stsc.corpo + 8 + (e + 1) * 12) === b) e++;
    const comeco = num(v, stco.corpo + 8 + (b - 1) * 4);
    for (let i = 0; i < num(v, stsc.corpo + 12 + e * 12); i++) onde.push(comeco + i * num(v, stsz.corpo + 4));
  }
  let duracao = 0, contadas = 0;
  for (let i = 0; i < num(v, stts.corpo + 4); i++) { contadas += num(v, stts.corpo + 8 + i * 8); duracao += num(v, stts.corpo + 8 + i * 8) * num(v, stts.corpo + 12 + i * 8); }
  return { n, onde, duracao, contadas };
}
const leitorDe = (b: Uint8Array) => (d: number, q: number) => b.subarray(d, d + q);
function inteiro(b: Uint8Array) {
  const t = new Mp4SemFragmentos(b.length);
  t.preparar(b.length, leitorDe(b));
  return t;
}

const formas: Array<[string, Opcoes]> = [
  ['como o itag 140', {}], ['mono', { canais: 1 }], ['amostras até ao limite', { maior: 1536 }], ['uma amostra', { fragmentos: [1] }],
  ['blocos à justa', { fragmentos: [43, 43] }], ['dois truns', { doisTruns: true }], ['tamanho por omissão', { tamanhoFixo: true }],
  ['mdat de 64 bits', { mdatDe64: true }], ['base no tfhd', { baseNoTfhd: true }], ['última mais curta', { ultimaMaisCurta: 300 }],
];
for (const [nome, o] of formas) caso(`${nome}: cada amostra no sítio que a cabeça diz, igual, e a duração certa`, () => {
  const { bytes, amostras } = m4aInventado(o);
  const t = inteiro(bytes);
  assert.equal(t.estado, 'sim', t.motivo);
  const v = t.ler(0, t.totalVirtual, leitorDe(bytes))!;
  assert.equal(v.length, t.totalVirtual);
  const l = amostrasDe(v);
  assert.equal(l.n, amostras.length);
  assert.equal(l.onde.length, amostras.length);
  assert.equal(l.contadas, amostras.length);
  amostras.forEach((a, i) => {
    assert.deepEqual(v.subarray(l.onde[i], l.onde[i] + a.length), a, `amostra ${i}`);
    assert.ok(v.subarray(l.onde[i] + a.length, l.onde[i] + TAMANHO_FIXO).every((x) => x === 0), 'o resto é enchimento');
  });
  const esperada = amostras.length * 1024 - (o.ultimaMaisCurta ?? 0);
  assert.equal(l.duracao, esperada);
  assert.equal(num(v, dentro(v, 'moov', 'trak', 'mdia', 'mdhd').corpo + 16), esperada);
  const ms = Math.round(esperada / 44.1);
  assert.equal(num(v, dentro(v, 'moov', 'mvhd').corpo + 16), ms);
  assert.equal(num(v, dentro(v, 'moov', 'trak', 'tkhd').corpo + 20), ms);
  assert.ok(!caixas(v, ...(({ corpo, fim }) => [corpo, fim] as const)(dentro(v, 'moov'))).some((c) => c.tipo === 'mvex'), 'sem fragmentos');
  assert.equal(caixas(v).map((c) => c.tipo).join(), 'ftyp,moov,mdat');
});
caso('depois do corretor da duração (que apaga o nome do índice) traduz-se na mesma', () => {
  const { bytes } = m4aInventado({ indice: 'sidx' });
  fixMp4Duration(bytes, 2.4);
  assert.equal(inteiro(bytes).estado, 'sim');
});
caso('a crescer: a cabeça não muda, só se dá o que já chegou, e os pedaços juntos são o ficheiro', () => {
  const ao = criarAcaso(5);
  for (let volta = 0; volta < 30; volta++) {
    const { bytes } = m4aInventado({ fragmentos: [50, 50, 50, 20], doisTruns: volta % 2 === 0 }, 40 + volta);
    const certo = inteiro(bytes);
    const v = certo.ler(0, certo.totalVirtual, leitorDe(bytes))!;
    let seguidos = 4000 + ao(9000);
    // O que não chegou não se pode ler: dá erro aqui, e daria lixo no telemóvel.
    const ler = (d: number, q: number) => { assert.ok(d + q <= seguidos, `leu ${d + q} com ${seguidos} no disco`); return bytes.subarray(d, d + q); };
    const t = new Mp4SemFragmentos(bytes.length);
    assert.ok(t.preparar(seguidos, ler), t.motivo);
    assert.equal(t.totalVirtual, certo.totalVirtual);
    let antes = 0;
    for (;;) {
      assert.ok(t.prontoAte >= antes, 'nunca anda para trás');
      const r = t.ler(antes, 1e9, ler)!;
      assert.deepEqual(r, v.subarray(antes, t.prontoAte));
      antes = t.prontoAte;
      const de = ao(t.totalVirtual), q = ao(5000);
      assert.deepEqual(t.ler(de, q, ler), v.subarray(de, Math.max(de, Math.min(de + q, t.prontoAte))));
      if (seguidos === bytes.length) break;
      seguidos = Math.min(bytes.length, seguidos + 1 + ao(30_000));
      t.avancar(seguidos, ler);
    }
    assert.equal(antes, t.totalVirtual);
  }
});
caso('o que não se reconhece recusa-se com o motivo, e toca-se pelo caminho de hoje', () => {
  const motivos: Array<[Opcoes, string]> = [
    [{ indice: 'nenhum' }, 'sem-indice'], [{ indice: 'de-outro-ficheiro' }, 'sem-indice'], [{ canais: 6 }, 'canais'], [{ codec: 'ac-3' }, 'codec'],
    [{ comecaEm: 4096 }, 'inicio'], [{ maior: 9000 }, 'amostra'], [{ duasFaixas: true }, 'sem-trak'], [{ semMvex: true }, 'sem-mvex'],
  ];
  for (const [o, motivo] of motivos) {
    const t = inteiro(m4aInventado(o).bytes);
    assert.equal(`${t.estado} ${t.motivo}`, `nao ${motivo}`);
  }
  const { bytes } = m4aInventado();
  const curto = new Mp4SemFragmentos(bytes.length);
  assert.equal(curto.preparar(100, leitorDe(bytes)), false);
  assert.equal(curto.motivo, 'por-chegar');
  assert.equal(curto.preparar(bytes.length, leitorDe(bytes)), false, 'a decisão é uma só: o AVPlayer já leu o tamanho');
});
caso('o índice arredondado no fim resolve-se; muito errado, parte e passa para o ficheiro', () => {
  const poucas = inteiro(m4aInventado({ amostrasAMais: 3 }).bytes);
  assert.equal(poucas.estado, 'sim');
  assert.equal(poucas.prontas, poucas.amostras);
  assert.equal(inteiro(m4aInventado({ amostrasAMais: 40 }).bytes).estado, 'partido');
});
caso('ficheiros estragados: nunca rebenta, nunca fica à espera do que não vem', () => {
  for (const { nome, bytes } of casosDeM4a()) {
    const t = inteiro(bytes);
    assert.ok(['sim', 'nao', 'partido'].includes(t.estado), nome);
    if (t.estado === 'sim') assert.equal(t.prontoAte, t.totalVirtual, `${nome}: prometeu mais do que tem`);
    if (t.estado !== 'nao') assert.equal(t.ler(0, 1e9, leitorDe(bytes))!.length, t.prontoAte, nome);
  }
});

// --- o Swift ----------------------------------------------------------------------
const puro = texto('modules/duotone-stream/ios/Puro/Mp4SemFragmentos.swift');
const sessao = texto('modules/duotone-stream/ios/DuotoneStreamSession.swift');
caso('o Swift usa os mesmos números, e o CI compara os dois', () => {
  assert.match(puro, new RegExp(`tamanhoFixo = ${TAMANHO_FIXO}\\n`));
  assert.match(puro, new RegExp(`amostrasPorBloco = ${AMOSTRAS_POR_BLOCO}\\n`));
  assert.match(texto('scripts/swift/gerar-casos-stream.ts'), /casosDeM4a\(\)/);
  // O Swift aninha comentários: um caminho com asterisco num comentário abre outro, e o teste não compila (26/12).
  const teste = texto('scripts/swift/teste-stream.swift');
  assert.equal(teste.split('/*').length, teste.split('*/').length, 'comentários por fechar no teste Swift');
  assert.match(texto('scripts/swift/teste-stream.swift'), /compararTraducoes\(/);
  assert.match(texto('.github/workflows/swift-puro.yml'), /src\/lib\/mp4SemFragmentos\.ts/);
});
caso('a sessão decide no primeiro pedido, e um fragmento estragado dá erro em vez de espera', () => {
  const pedido = sessao.slice(sessao.indexOf('shouldWaitForLoadingOfRequestedResource'));
  assert.ok(pedido.indexOf('tradutor.preparar(') < pedido.indexOf('info.contentLength = totalParaOMotor'), 'antes de dizer o tamanho');
  assert.match(sessao, /if tradutor\.estado == \.partido \{\n\s*pedido\.finishLoading\(with: /);
  for (const f of ['cresceu(bytes)', 'chegou(inicio, fim)', 'concluir()']) assert.ok(sessao.includes(`self.pedacos.${f}\n      self.avancarTradutor()`), f);
});

// --- a música não pára sozinha ------------------------------------------------------
const leitor = texto('src/components/YouTubePlayerView.tsx');
const bloco = (inicio: string, n: number) => { const i = leitor.indexOf(inicio); assert.ok(i >= 0, inicio); return leitor.slice(i, i + n); };
caso('a falta de bytes mede-se no instante da paragem, e não só 0,7 s depois', () => {
  const b = bloco('const verSeFoiDeFora = ', 5200);
  assert.ok(b.indexOf('semDadosNoEvento = !!emStream') < b.indexOf('setTimeout('));
  assert.match(b, /semDadosAFrente = !!emStream && \(semDadosNoEvento \|\| paradoSemDados\(/);
});
caso('sem bytes a meio, a app segura-se acordada: com o ecrã bloqueado o download parava com ela', () => {
  assert.match(bloco('const segurarSemDados = ', 400), /emStream\.inteiro \|\| !wantsPlayRef\.current[\s\S]*segurarNoArranque\(\);/);
  assert.match(leitor, /if \(status === 'loading' && backend === 'native'[^\n]*segurarSemDados\(\);/);
});
caso('a troca para o ficheiro retoma onde a música já vai, e não onde ia quando se pediu', () => {
  const b = bloco('const runDownloadFallback = ', 6500);
  assert.ok(b.indexOf('acertarOndeVai();') < b.indexOf('await trocarFonte('));
  assert.ok(b.indexOf('acertarOndeVai();') > b.indexOf('await downloadProgressiveAudio('));
  assert.match(b, /m\.currentTime > 0 && \(m\.playing \|\| retomarEm == null\)/);
});
caso('o módulo de áudio volta a olhar quando o item fica pronto', () => {
  const audio = texto('modules/duotone-audio/ios/DuotoneAudioModule.swift');
  assert.match(audio, /motor\.noPronto = item\?\.observe\(\\\.status[\s\S]{0,260}tocarSeJaChega/);
});

console.log(falhas ? `\n  ${falhas} caso(s) a falhar.\n` : '\n  Todos os casos passaram.\n');
process.exit(falhas ? 1 : 0);
