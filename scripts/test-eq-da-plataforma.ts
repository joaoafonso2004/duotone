/**
 * O equalizador de cada plataforma (15/11, src/lib/eqDaPlataforma.ts): o EQ de
 * cada música do iPhone e do PC na mesma tabela, sem se verem. O que passa entre
 * as duas são os presets, a velocidade padrão e, desde 28/12, a velocidade de cada
 * música (o João: "guarde as velocidades … entre dispositivos, mas o equalizador não").
 *
 * Correr: node --experimental-strip-types scripts/test-eq-da-plataforma.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { idDaPlataforma, idNoServidor, PREFIXO_DO_PC } from '../src/lib/eqDaPlataforma.ts';
import {
  aoTocar, daPersistencia, fundirAjustes, mudouNaFaixa, podar, velocidadeDaFaixa, vistoDaEdicao,
  MAX_FAIXAS, PLANO, PREFIXO_DA_VELOCIDADE, VELOCIDADE_PARTILHADA_DESDE, type MemoriaDeAjustes,
} from '../src/lib/equalizer.ts';
import { DE_FORA } from '../src/lib/prefsFusao.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}

console.log('\nos ids');
caso('o iPhone fica com as linhas de sempre; o PC escreve com o prefixo', () => {
  assert.equal(idNoServidor('dQw4w9WgXcQ', false), 'dQw4w9WgXcQ');
  assert.equal(idNoServidor('dQw4w9WgXcQ', true), `${PREFIXO_DO_PC}dQw4w9WgXcQ`);
});
caso('cada um lê só as suas', () => {
  assert.equal(idDaPlataforma('dQw4w9WgXcQ', false), 'dQw4w9WgXcQ');
  assert.equal(idDaPlataforma('pc~dQw4w9WgXcQ', false), null, 'o iPhone não vê as do PC');
  assert.equal(idDaPlataforma('pc~dQw4w9WgXcQ', true), 'dQw4w9WgXcQ');
  assert.equal(idDaPlataforma('dQw4w9WgXcQ', true), null, 'o PC não vê as do iPhone');
});
caso('ida e volta nas duas plataformas', () => {
  for (const noPc of [false, true]) {
    for (const id of ['abc', 'dQw4w9WgXcQ', 'x:y']) assert.equal(idDaPlataforma(idNoServidor(id, noPc), noPc), id);
  }
});

console.log('\na velocidade é das duas');
const K = 'youtube:a', V = PREFIXO_DA_VELOCIDADE + K, D = VELOCIDADE_PARTILHADA_DESDE;
const EQ = PLANO.map((_, i) => (i === 0 ? 5 : 0)), OUTRO = PLANO.map(() => 0);
const padrao = { rate: 1, ganhos: OUTRO };
const linha = (rate: number | null, visto: number, ganhos: number[] | null = null) => ({ rate, ganhos, visto });
caso('a velocidade do outro aparelho toca aqui, com o EQ deste', () => {
  assert.deepEqual(aoTocar({ [V]: linha(1.25, D + 1) }, K, padrao), { rate: 1.25, ganhos: OUTRO, lembrado: true });
  const r = aoTocar({ [K]: linha(1, D + 1, EQ), [V]: linha(1.25, D + 2) }, K, padrao);
  assert.deepEqual([r.rate, r.ganhos], [1.25, EQ]);
});
caso('ganha a última escolhida, e voltar a 1× também passa', () => {
  assert.equal(velocidadeDaFaixa({ [K]: linha(1.5, D + 9), [V]: linha(1.25, D + 2) }, K), 1.5);
  assert.equal(velocidadeDaFaixa({ [K]: linha(1.5, D + 1), [V]: linha(1, D + 2) }, K), 1);
  assert.equal(velocidadeDaFaixa({ [K]: linha(1.5, D), [V]: linha(1.25, D) }, K), 1.5, 'no empate, este aparelho');
  assert.equal(velocidadeDaFaixa({}, K), null);
});
caso('uma linha só de EQ, por mais recente que seja, não apaga a velocidade do outro', () => {
  assert.equal(velocidadeDaFaixa({ [K]: linha(null, D + 9, EQ), [V]: linha(1.25, D) }, K), 1.25);
});
caso('nas linhas de antes, um 1× (podia vir só do EQ) não apaga uma velocidade posta à mão', () => {
  assert.equal(velocidadeDaFaixa({ [K]: linha(1, D - 1, EQ), [V]: linha(1.25, D - 9) }, K), 1.25);
  assert.equal(velocidadeDaFaixa({ [K]: linha(0.9, D - 1), [V]: linha(1.25, D - 9) }, K), 0.9);
});
caso('a edição daqui ganha mesmo com o relógio do outro adiantado', () => {
  assert.equal(vistoDaEdicao({ [V]: linha(1.25, D + 5000) }, K, D), D + 5001);
  assert.equal(vistoDaEdicao({}, K, D), D);
});
caso('a música que toca só se mexe quando algo dela mudou', () => {
  const antes: MemoriaDeAjustes = { [K]: linha(1.25, D, EQ) };
  assert.equal(mudouNaFaixa(antes, { ...antes, [V]: linha(1.25, D + 1) }, K), false);
  assert.equal(mudouNaFaixa(antes, { ...antes, [V]: linha(1.5, D + 1) }, K), true);
  assert.equal(mudouNaFaixa(antes, { ...antes, 'youtube:b': linha(2, D + 1) }, K), false);
});
caso('fica guardada no aparelho, e as do outro não empurram as deste', () => {
  assert.equal(velocidadeDaFaixa(daPersistencia(JSON.stringify({ [V]: linha(1.25, D) })), K), 1.25);
  const m: MemoriaDeAjustes = { [K]: linha(1.1, 1, EQ) };
  for (let i = 0; i < MAX_FAIXAS + 20; i++) m[`${PREFIXO_DA_VELOCIDADE}youtube:x${i}`] = linha(1.2, 100 + i);
  const p = podar(m);
  assert.ok(p[K]);
  assert.equal(Object.keys(p).length, MAX_FAIXAS + 1);
  assert.equal(fundirAjustes({ [V]: linha(1.2, 5) }, { [V]: linha(1.3, 6) })[V]!.rate, 1.3);
});

console.log('\nligado');
const AJUSTES = ler('src/api/ajustes.ts');
caso('os ajustes por faixa: lidos e escritos por plataforma, e as linhas do padrão e do corte são das duas', () => {
  // O corte (1/12, o início e o fim de uma música) é das duas: a intro é a mesma no iPhone e no PC.
  assert.match(AJUSTES, /\[`\$\{PREFIXO_DA_VELOCIDADE\}\$\{row\.source\}:\$\{idSemPlataforma\(row\.source_id\)\}`,\{rate:row\.rate,ganhos:null,visto\}\]/, 'da outra só a velocidade');
  assert.match(AJUSTES, /const id=eDoPadrao\(row\.source\)\|\|eDoCorte\(row\.source\)\?row\.source_id:idDaPlataforma\(row\.source_id\);/);
  assert.match(AJUSTES, /source_id:eDoPadrao\(source\)\?id:idNoServidor\(id\)/);
  assert.match(AJUSTES, /&&!eDoPadrao\(row\.source\)&&!eDoCorte\(row\.source\)&&idDaPlataforma\(row\.source_id\)===null/);
});
caso('o aviso do Realtime de uma linha da outra plataforma não relê nada: junta a velocidade, ou sai', () => {
  assert.match(ler('src/state/trackAdjustments.ts'), /if\(!linha&&payload\.eventType!=='DELETE'&&eDaOutraPlataforma\(payload\.new as any\)\)return;/);
});
caso('mexer só no EQ não grava um 1× que passava por cima da velocidade do outro aparelho', () => {
  assert.match(ler('src/state/player.ts'), /const semVelocidade=ganhos!==null&&playbackRate===st\.padraoRate&&velocidadeDaFaixa\(ajustesPorFaixa,chave\)===null;\n  const value=\{rate:semVelocidade\?null:playbackRate,ganhos,/);
});
caso('os presets passam entre as plataformas (são os mesmos no iPhone e no PC)', () => {
  for (const f of ['src/api/presets.ts', 'src/state/presets.ts']) {
    assert.ok(!/eqDaPlataforma|idDaPlataforma|idNoServidor/.test(ler(f)), `${f} não separa por plataforma`);
  }
  assert.match(ler('src/desktop/GestorDePresets.web.tsx'), /They sync with your phone\./);
});
caso('o padrão de antes e o Recommended não viajam na conta', () => {
  for (const k of ['pref:eqPadrao', 'pref:eqRecomendado', 'pref:eqModelosDasSaidas']) assert.ok(DE_FORA.has(k), k);
  assert.ok(!DE_FORA.has('pref:eqPadrao:ios') && !DE_FORA.has('pref:eqPadrao:windows'),
    'o de cada plataforma continua na conta: reinstalar a mesma plataforma recupera-o');
});

if (falhas) {
  console.error(`\n  ${falhas} caso(s) falharam.\n`);
  process.exit(1);
}
console.log('\n  Todos os casos passaram.\n');
