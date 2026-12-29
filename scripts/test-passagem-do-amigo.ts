/**
 * A passagem do AutoMix de quem se segue no Listen along (29/12, o João: "a pessoa que se
 * juntou para ouvir não ouve as transições do automix"): src/lib/passagemDoAmigo.ts, a
 * decisão em src/lib/seguirAmigo.ts, e as ligações nos dois motores.
 * O que passa pelo canal e pela loja de quem segue está no test-escuta-ao-vivo.cjs.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-passagem-do-amigo.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planoDoAutomix, type PlanoDoAutomix } from '../src/lib/automix.ts';
import { lerPassagem, mesmaPassagem, passagemParaEnviar, type PassagemDoAmigo } from '../src/lib/passagemDoAmigo.ts';
import { decidir, DESVIO_GRANDE_MS, ESPERA_PELA_PASSAGEM_DELE_MS, type Olhar, type PassagemEmCurso } from '../src/lib/seguirAmigo.ts';

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}
const faixa = (id: string) => ({ source: 'youtube' as const, sourceId: id, title: id, artist: 'X', artworkUrl: null, durationSeconds: 200 });

// Um ritmo certo a `bpm`, com som e batida do princípio ao fim da janela.
const ritmo = (bpm: number, de: number, ate: number): any => {
  const periodoS = 60 / bpm;
  const temposFortesS: number[] = [];
  for (let t = de; t <= ate; t += periodoS * 4) temposFortesS.push(t);
  return { bpm, periodoS, temposFortesS, confianca: 9, estabilidade: 1 };
};
function planos(): PlanoDoAutomix[] {
  const fora: PlanoDoAutomix[] = [];
  for (const [bpmSai, bpmEntra, batidaSai, batidaEntra] of [[120, 122, null, null], [120, 87, null, null], [120, 87, 190, null], [120, 87, null, 12]] as const) {
    const p = planoDoAutomix({
      sai: { ...ritmo(bpmSai, 150, 199), somS: 199, batidaS: batidaSai },
      entra: { ...ritmo(bpmEntra, batidaEntra ?? 0.4, 45), somS: 0.4, batidaS: batidaEntra },
      fimMusicalS: null, duracaoSaiS: 200, suaveS: 6, podeAcertar: true, podeDobrar: true,
    });
    if (p) fora.push(p);
  }
  return fora;
}
const passagem = (plano: PlanoDoAutomix): PassagemDoAmigo =>
  ({ de: 'a', para: faixa('b'), plano, taxaEntra: 1, taxaDepois: plano.acertoEntra, ganhos: Array(10).fill(2) });

console.log('\nO que viaja');
caso('os planos a sério passam pelo canal (JSON) e chegam iguais no que o motor usa', () => {
  const todos = planos();
  assert.ok(new Set(todos.map((p) => p.tipo)).size >= 3, `quero vários tipos de passagem, saíram ${todos.map((p) => p.tipo)}`);
  for (const plano of todos) {
    const mandada = passagemParaEnviar(passagem(plano));
    const texto = JSON.stringify(mandada);
    assert.ok(texto.length < 4000, `${texto.length} caracteres`);
    const lida = lerPassagem(JSON.parse(texto));
    assert.ok(lida, plano.tipo);
    assert.equal(lida.plano.tipo, plano.tipo);
    for (const k of ['inicioS', 'entraEmS', 'acertoEntra'] as const) assert.ok(Math.abs(lida.plano[k] - plano[k]) < 0.001, k);
    assert.equal(lida.plano.duracaoS, plano.duracaoS);
    assert.deepEqual(lida.plano.curva, JSON.parse(JSON.stringify(mandada.plano.curva)));
    assert.equal(lida.para.sourceId, 'b');
  }
});
caso('o que vem do aparelho de outra pessoa fora dos limites não entra', () => {
  const boa = JSON.parse(JSON.stringify(passagemParaEnviar(passagem(planos()[0]))));
  assert.ok(lerPassagem(boa));
  const com = (mexer: (p: any) => void) => { const p = structuredClone(boa); mexer(p); return lerPassagem(p); };
  assert.equal(lerPassagem(undefined), null, 'uma versão antiga não a manda');
  assert.equal(com((p) => { p.plano.curva.volEntra = [[0, 9]]; }), null, 'volume acima do teto');
  assert.equal(com((p) => { p.plano.curva.gravesSai = [[0, 20]]; }), null, 'um corte nunca sobe os graves');
  assert.equal(com((p) => { p.plano.curva.volSai = [[2, 1], [1, 0]]; }), null, 'pontos fora de ordem');
  assert.equal(com((p) => { p.plano.curva.volSai = Array(500).fill([0, 1]); }), null, 'pontos a mais');
  assert.equal(com((p) => { delete p.plano.curva.agudosSai; }), null);
  assert.equal(com((p) => { p.plano.duracaoS = 600; }), null);
  assert.equal(com((p) => { p.plano.inicioS = null; }), null);
  assert.equal(com((p) => { p.plano.acertoEntra = 3; }), null);
  assert.equal(com((p) => { p.taxaEntra = 0; }), null);
  assert.equal(com((p) => { p.ganhos = [1, 2]; }), null);
  assert.equal(com((p) => { p.para.source = 'local'; }), null, 'um ficheiro só dele não se pode tocar aqui');
  assert.equal(com((p) => { p.para.sourceId = p.de; }), null);
});
caso('a mesma passagem mandada outra vez não é uma nova (um toque no EQ dele não recomeça o motor)', () => {
  const a = lerPassagem(JSON.parse(JSON.stringify(passagemParaEnviar(passagem(planos()[0])))));
  const b = lerPassagem(JSON.parse(JSON.stringify(passagemParaEnviar(passagem(planos()[0])))));
  assert.notEqual(a, b);
  assert.ok(mesmaPassagem(a, b));
  assert.ok(!mesmaPassagem(a, null));
  assert.ok(!mesmaPassagem(a, { ...a!, taxaEntra: 1.1 }));
});

console.log('\nQuem acaba primeiro');
const AGORA = 1_000_000;
const emCurso: PassagemEmCurso = { de: 'youtube:a', para: 'youtube:b', aPassar: true, entregueEm: null };
const base: Olhar = {
  dele: faixa('a'), ondeEle: 190_000, semFaixaDesde: null, agora: AGORA,
  minha: { chave: 'youtube:a', posicaoMs: 188_500, aTocar: true, pronta: true },
  pausadoPorMim: false, ultimoAcerto: 0, afinacoes: 0, passagem: emCurso,
};
caso('a meio da passagem não se acerta um desvio pequeno, que a desfazia', () => {
  assert.equal(decidir({ ...base, passagem: null }).tipo, 'acertar');
  assert.equal(decidir(base).tipo, 'nada');
});
caso('se ele arrastou a barra para longe, segue-se', () => {
  assert.equal(decidir({ ...base, ondeEle: 188_500 - DESVIO_GRANDE_MS - 1 }).tipo, 'acertar');
});
caso('ele acaba primeiro: a nossa passagem vai até ao fim', () => {
  assert.equal(decidir({ ...base, dele: faixa('b'), ondeEle: 9_000 }).tipo, 'nada');
  assert.equal(decidir({ ...base, dele: faixa('b'), ondeEle: 9_000, passagem: null }).tipo, 'tocar', 'sem passagem, troca-se já');
  assert.equal(decidir({ ...base, dele: faixa('c'), ondeEle: 0 }).tipo, 'tocar', 'escolheu outra: vai-se atrás');
});
caso('nós acabamos primeiro: não se volta à música que acabou, mas só durante uns segundos', () => {
  const o: Olhar = { ...base, minha: { ...base.minha, chave: 'youtube:b', posicaoMs: 8_000 },
    passagem: { ...emCurso, aPassar: false, entregueEm: AGORA - 500 } };
  assert.equal(decidir(o).tipo, 'nada');
  assert.equal(decidir({ ...o, dele: faixa('b'), ondeEle: 8_200 }).tipo, 'nada');
  assert.equal(decidir({ ...o, agora: AGORA - 500 + ESPERA_PELA_PASSAGEM_DELE_MS }).tipo, 'tocar', 'ele afinal ficou na antiga');
  assert.equal(decidir({ ...o, dele: faixa('c') }).tipo, 'tocar');
});

console.log('\nNos motores');
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ios = ler('src/components/YouTubePlayerView.tsx');
const pc = ler('src/desktop/motorDeAudio.web.tsx');
caso('os dois mandam o plano que calcularam, e retiram-no quando já não o vão fazer', () => {
  for (const [nome, c] of [['iPhone', ios], ['PC', pc]] as const) {
    assert.ok(c.includes("anunciarAosAmigos(plano && seguinte.source === 'youtube' ? {"), nome);
    assert.match(c, /a\.estado = 'falhou';\n\s+anunciarAosAmigos\(null\);/, nome);
  }
});
caso('os dois usam o plano dele, também com o AutoMix desligado aqui, e nunca um crossfade em vez dele', () => {
  for (const c of [ios, pc]) assert.ok(c.includes("estado: 'pronto', plano: dele.plano };"));
  assert.ok(ios.includes('if ((!st.automix && !dele) || !temAutomixNativo) return false;'));
  assert.ok(ios.includes('naHoraDoCrossfade && !useSeguirAmigo.getState().seguindo) comecarPassagem(seguinte);'));
  assert.match(pc, /if \(useSeguirAmigo\.getState\(\)\.seguindo\) \{ cuidarDaPassagemDele\([^\n]+ return; \}/);
  assert.ok(ler('src/components/YouTubePlayerView.web.tsx').includes('emJam || ritmoDeQuemSigo() != null ? null : st.proximaFaixaParaOMotor()'));
});
caso('a que entra vem à velocidade e com o EQ dele', () => {
  assert.ok(ios.includes('const ajuste = dele ? { rate: dele.taxaEntra, ganhos: dele.ganhos } : ajusteAoTocar('));
  assert.ok(pc.includes('if (dele?.para.sourceId === t.sourceId) return dele.taxaEntra;'));
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.`); process.exit(1); }
console.log('\nA passagem de quem se segue: ok');
