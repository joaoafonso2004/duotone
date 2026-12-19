/**
 * Os atalhos globais do lado da página (src/lib/atalhosGlobais.ts, 19/12): a
 * mesma lógica do electron/atalhos.cjs, que ficou com o Electron. Os casos do
 * test-atalhos.mjs passam pelos dois, e uma bateria de entradas tem de dar o
 * mesmo nos dois. E a página: grava pelo módulo e manda à casca o atalho feito.
 *
 * Correr: node --experimental-strip-types scripts/test-atalhos-globais.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as ts from '../src/lib/atalhosGlobais.ts';

const require = createRequire(import.meta.url);
const cjs = require('../electron/atalhos.cjs');
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

let n = 0;
const caso = (nome: string, f: () => void) => { f(); n++; console.log(`  ok - ${nome}`); };

caso('a mesma lista de ações, e as mesmas da casca', () => {
  assert.deepEqual([...ts.ACOES_GLOBAIS], [...cjs.ACOES]);
  assert.deepEqual([...ts.DA_CASCA], [...cjs.DO_PROCESSO_PRINCIPAL]);
});

caso('normalizar, validar e o AltGr dão o mesmo nos dois', () => {
  const entradas: unknown[] = [
    'shift+ctrl+p', 'Control+Shift+P', 'CommandOrControl+Alt+Right', 'Ctrl+Plus', 'F24', 'F25', 'F13', 'Shift+F14',
    'Ctrl+Alt+7', 'ctrl+alt+e', 'Ctrl+Alt+=', 'AltGr+P', 'Ctrl+Esc', 'Ctrl+Return', 'Ctrl+pageup', 'Win+Space',
    'P', 'Shift+P', 'Ctrl+P+Q', '', '+', 'Ctrl+', 'Ctrl+\\', "Alt+'", 'Super+`', 'Ctrl+Alt+Shift+Super+Home',
    'x'.repeat(61), null, 42, 'Ctrl+F1', 'Alt+0', 'Meta+Option+Command+X',
  ];
  for (const e of entradas) {
    assert.equal(ts.normalizar(e), cjs.normalizar(e), `normalizar(${String(e)})`);
    assert.deepEqual(ts.validar(e), cjs.validar(e), `validar(${String(e)})`);
    assert.equal(ts.avisoDeAltGr(e), cjs.avisoDeAltGr(e), `avisoDeAltGr(${String(e)})`);
  }
});

caso('a tecla carregada dá o mesmo atalho nos dois', () => {
  const codes = ['KeyA', 'KeyZ', 'Digit0', 'Numpad7', 'F1', 'F24', 'F25', 'ArrowUp', 'ArrowLeft', 'Space', 'Tab', 'Backspace', 'Delete',
    'Insert', 'Enter', 'NumpadEnter', 'Home', 'End', 'PageUp', 'PageDown', 'Comma', 'Period', 'Slash', 'Semicolon', 'Quote',
    'BracketLeft', 'BracketRight', 'Backslash', 'Minus', 'Equal', 'Backquote', 'NumpadAdd', 'NumpadSubtract', 'ControlLeft', 'Escape', 'IntlBackslash'];
  for (const code of codes) {
    for (const [ctrlKey, altKey, shiftKey, metaKey] of [[false, false, false, false], [true, false, false, false], [true, true, true, true], [false, true, false, true]]) {
      const e = { code, ctrlKey, altKey, shiftKey, metaKey };
      assert.equal(ts.doEvento(e), cjs.doEvento(e), `doEvento(${JSON.stringify(e)})`);
    }
  }
  assert.equal(ts.doEvento(null), null);
});

caso('ler, conflitos e definir dão o mesmo nos dois', () => {
  const guardados = [
    { 'tocar-pausa': 'ctrl+alt+p', seguinte: 'Ctrl+Alt+P', anterior: 'P', inventada: 'Ctrl+Alt+X', guardar: 'Ctrl+Shift+S' },
    null, 'texto', { 'mini-leitor': 'F13' },
  ];
  for (const g of guardados) assert.deepEqual(ts.lerAtalhos(g), cjs.lerAtalhos(g));
  const base = { 'tocar-pausa': 'Ctrl+Alt+P', guardar: 'Ctrl+Shift+S' };
  const pedidos: [string, string | null][] = [
    ['seguinte', 'Ctrl+Alt+P'], ['seguinte', 'Ctrl+Alt+N'], ['tocar-pausa', 'ctrl+alt+p'], ['tocar-pausa', null], ['tocar-pausa', ''],
    ['inventada', 'Ctrl+Alt+N'], ['seguinte', 'N'], ['seguinte', 'Ctrl+Alt+Q+Z'],
  ];
  for (const [acao, texto] of pedidos) assert.deepEqual(ts.definir(base, acao, texto), cjs.definir(base, acao, texto), `definir(${acao}, ${texto})`);
  assert.equal(ts.conflito(base, 'seguinte', 'ctrl+alt+p'), 'tocar-pausa');
});

caso('a página grava pelo módulo e manda o atalho feito; o aviso do AltGr também é dela', () => {
  const c = ler('src/desktop/AtalhosDoTeclado.web.tsx');
  assert.ok(/const accelerator = doEvento\(/.test(c), 'a tecla vira atalho na página');
  assert.ok(/const pedido = definir\(atalhos, acao, accelerator\);/.test(c), 'valida e vê os conflitos antes de pedir à casca');
  assert.ok(/accelerator: pedido\.accelerator/.test(c), 'manda o atalho já feito');
  assert.ok(/avisoDeAltGr\(pedido\.accelerator\)/.test(c));
  assert.ok(/ACOES_GLOBAIS/.test(c) || /ACOES: \{ id: AcaoGlobal/.test(c), 'as linhas são as ações da lista fechada');
});

caso('a casca (atalhos.rs) e a ponte do Tauri: os mesmos nomes do Electron, e só na Duotone', () => {
  const ponte = ler('desktop/src/ponte.js');
  assert.ok(/lerAtalhos: comAtalhos \? \(\) => pedir\('atalhos_ler', \{\}\) : undefined,/.test(ponte));
  assert.ok(/definirAtalho: comAtalhos \? \(acao, tecla\) => pedir\('atalhos_definir'/.test(ponte));
  assert.ok(/aGravarAtalho: comAtalhos \? \(sim\) => pedir\('atalhos_a_gravar'/.test(ponte));
  assert.ok(/const comAtalhos = '__ATALHOS_GLOBAIS__' === 'sim';/.test(ponte), 'por substituir, sem atalhos');
  assert.ok(/\.replace\("__ATALHOS_GLOBAIS__", if crate::canal::E_A_PREVIEW \{ "nao" \} else \{ "sim" \}\)/.test(ler('desktop/src/ponte.rs')), 'a Preview não os tem');
  const rust = ler('desktop/src/atalhos.rs');
  // A lista fechada do Rust é a mesma, pela mesma ordem.
  const lista = /pub const ACOES: \[&str; 13\] = \[([\s\S]*?)\];/.exec(rust)?.[1] ?? '';
  assert.deepEqual([...lista.matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]), [...ts.ACOES_GLOBAIS]);
  // As teclas com nome e a pontuação do Rust são as da página.
  const nomes = /const TECLAS_COM_NOME: \[&str; \d+\] = \[([\s\S]*?)\];/.exec(rust)?.[1] ?? '';
  assert.deepEqual([...nomes.matchAll(/"(\w+)"/g)].map((m) => m[1]), [...ts.TECLAS_COM_NOME]);
});

console.log(`\nAtalhos globais: ${n} casos passaram.`);
