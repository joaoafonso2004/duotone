// O que cada comando da Siri faz ao leitor.
//
// A regra que isto protege: os comandos da Siri são idempotentes. Dizer
// "tocar" com a música já a tocar não pode pausá-la -- e pausaria, se isto
// estivesse ligado ao togglePlay que os botões da app usam.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accaoParaComando } from '../src/lib/comandosDaSiri.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const aTocar = { aTocar: true, temFaixa: true };
const emPausa = { aTocar: false, temFaixa: true };
const semFaixa = { aTocar: false, temFaixa: false };

let falhas = 0;
function verificar(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}

console.log('Comandos da Siri:');

verificar('"tocar" em pausa retoma', () => {
  assert.equal(accaoParaComando('tocar', emPausa), 'tocar');
});

verificar('"tocar" já a tocar não faz nada', () => {
  assert.equal(accaoParaComando('tocar', aTocar), 'nada', 'dizer tocar pausou a música');
});

verificar('"pausar" a tocar pausa', () => {
  assert.equal(accaoParaComando('pausar', aTocar), 'pausar');
});

verificar('"pausar" já em pausa não faz nada', () => {
  assert.equal(accaoParaComando('pausar', emPausa), 'nada', 'dizer pausar voltou a tocar');
});

verificar('saltar funciona nos dois estados', () => {
  assert.equal(accaoParaComando('seguinte', aTocar), 'seguinte');
  assert.equal(accaoParaComando('seguinte', emPausa), 'seguinte');
  assert.equal(accaoParaComando('anterior', aTocar), 'anterior');
  assert.equal(accaoParaComando('anterior', emPausa), 'anterior');
});

verificar('sem faixa aberta, pausar e saltar não fazem nada', () => {
  for (const c of ['pausar', 'seguinte', 'anterior', 'saltarSeguinte'] as const) {
    assert.equal(accaoParaComando(c, semFaixa), 'nada', `${c} agiu sem faixa`);
  }
});

verificar('"tocar" sem faixa retoma a sessão guardada (a app arrancada escondida, 7/12)', () => {
  assert.equal(accaoParaComando('tocar', semFaixa), 'continuar');
});

verificar('a Daily mix e as Liked Songs tocam haja o que houver (7/12)', () => {
  for (const estado of [aTocar, emPausa, semFaixa]) {
    assert.equal(accaoParaComando('misturaDoDia', estado), 'mistura-do-dia');
    assert.equal(accaoParaComando('baralharGostadas', estado), 'baralhar-gostadas');
  }
});

verificar('o botão do cartão tira a seguinte, a tocar ou em pausa (7/12)', () => {
  assert.equal(accaoParaComando('saltarSeguinte', aTocar), 'saltar-seguinte');
  assert.equal(accaoParaComando('saltarSeguinte', emPausa), 'saltar-seguinte');
});

verificar('um comando desconhecido é ignorado', () => {
  assert.equal(accaoParaComando('inventado' as never, aTocar), 'nada');
});

verificar('o Swift e o JavaScript conhecem os mesmos comandos', () => {
  const nativo = ler('modules/duotone-intents/ios/DuotoneIntentsModule.swift');
  const enumerado = nativo.slice(nativo.indexOf('public enum ComandoDeIntent'), nativo.indexOf('\n}\n'));
  const doSwift = [...enumerado.matchAll(/^\s+case (\w+)$/gm)].map((m) => m[1]);
  const ponte = ler('modules/duotone-intents/index.ts');
  const doJs = [...(/const COMANDOS: ComandoDeIntent\[\] = \[([^\]]+)\]/.exec(ponte)?.[1] ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual(doSwift, doJs);
  // A ponte liga quando o JavaScript ouve (7/12), não quando o módulo nasce: o guardado
  // para uma app a abrir saía para ninguém.
  assert.match(nativo, /OnStartObserving \{\n\s*PonteDeIntents\.partilhada\.ligar/);
  assert.doesNotMatch(nativo, /OnCreate/);
});

verificar('tocar pela Siri não abre a app (7/12): o sistema sabe que começa música', () => {
  const atalhos = ler('plugins/ios/AtalhosDoDuotone.swift');
  for (const [tipo, comando] of [['TocarNoDuotone', 'tocar'], ['TocarMisturaDoDiaNoDuotone', 'misturaDoDia'], ['BaralharGostadasNoDuotone', 'baralharGostadas']]) {
    const inicio = atalhos.indexOf(`struct ${tipo}: `);
    assert.ok(inicio >= 0, tipo);
    const corpo = atalhos.slice(inicio, atalhos.indexOf('\n}\n', inicio));
    assert.match(corpo, new RegExp(`struct ${tipo}: AudioStartingIntent`), tipo);
    assert.match(corpo, /static var openAppWhenRun: Bool = false/, tipo);
    assert.ok(corpo.includes(`tocarSemAbrir(.${comando})`), tipo);
    assert.match(atalhos, new RegExp(`AppShortcut\\(\\n\\s*intent: ${tipo}\\(\\)`), `${tipo} nas frases da Siri`);
  }
  // A app fechada: espera que o JavaScript ouça, com o comando guardado até lá.
  assert.match(atalhos, /enviar\(comando, guardarSeFechado: true\)/);
  assert.match(atalhos, /esperarLigacao\(segundos: ESPERA_PELA_APP_S\)/);
  assert.doesNotMatch(atalhos, /openAppWhenRun: Bool = true/);
  // Até 10 atalhos por app.
  assert.ok((atalhos.match(/AppShortcut\(\n/g) ?? []).length <= 10);
});

if (falhas > 0) { console.error(`\n${falhas} teste(s) falharam`); process.exit(1); }
console.log('\nComandos da Siri: todos os casos passaram.');
