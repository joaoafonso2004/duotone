/**
 * Os atalhos dentro da janela do PC (src/lib/atalhosDaJanela.ts).
 *
 * Correr: node --experimental-strip-types scripts/test-atalhos-da-janela.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acaoDaJanela, ATALHOS_DA_JANELA, type AcaoDaJanela, type TeclaDaJanela } from '../src/lib/atalhosDaJanela.ts';

const tecla = (key: string, extra: Partial<TeclaDaJanela> = {}): TeclaDaJanela => ({
  key, ctrl: false, alt: false, shift: false, meta: false,
  repetida: false, editavel: false, deslizador: false, ...extra,
});

let n = 0;
const caso = (nome: string, f: () => void) => { f(); n++; console.log(`  ok - ${nome}`); };

caso('o Espaço toca e pausa', () => {
  assert.equal(acaoDaJanela(tecla(' ')), 'tocar-pausa');
});
caso('manter o Espaço não repete', () => {
  assert.equal(acaoDaJanela(tecla(' ', { repetida: true })), null);
});
caso('num campo de texto o Espaço e as setas são de quem escreve', () => {
  assert.equal(acaoDaJanela(tecla(' ', { editavel: true })), null);
  assert.equal(acaoDaJanela(tecla('ArrowRight', { editavel: true })), null);
  assert.equal(acaoDaJanela(tecla('l', { ctrl: true, editavel: true })), null);
});
caso('Ctrl+F e Ctrl+K vão à pesquisa, também de dentro de um campo', () => {
  assert.equal(acaoDaJanela(tecla('f', { ctrl: true })), 'pesquisar');
  assert.equal(acaoDaJanela(tecla('K', { ctrl: true })), 'pesquisar');
  assert.equal(acaoDaJanela(tecla('f', { ctrl: true, editavel: true })), 'pesquisar');
});
caso('Ctrl+L gosta da faixa, e só uma vez por toque', () => {
  assert.equal(acaoDaJanela(tecla('l', { ctrl: true })), 'gostar');
  assert.equal(acaoDaJanela(tecla('l', { ctrl: true, repetida: true })), null);
});
caso('as setas andam 10 s; com Ctrl mudam de faixa', () => {
  assert.equal(acaoDaJanela(tecla('ArrowRight')), 'avancar-10');
  assert.equal(acaoDaJanela(tecla('ArrowLeft')), 'recuar-10');
  assert.equal(acaoDaJanela(tecla('ArrowRight', { ctrl: true })), 'seguinte');
  assert.equal(acaoDaJanela(tecla('ArrowLeft', { ctrl: true })), 'anterior');
});
caso('numa barra de setas (a velocidade) as setas são dela', () => {
  assert.equal(acaoDaJanela(tecla('ArrowRight', { deslizador: true })), null);
  assert.equal(acaoDaJanela(tecla(' ', { deslizador: true })), 'tocar-pausa');
});
caso('Alt (AltGr) e a tecla Windows nunca são nossos', () => {
  assert.equal(acaoDaJanela(tecla('f', { ctrl: true, alt: true })), null);
  assert.equal(acaoDaJanela(tecla(' ', { meta: true })), null);
  assert.equal(acaoDaJanela(tecla('ArrowRight', { alt: true })), null);
});
caso('Shift e teclas sem atalho não fazem nada', () => {
  assert.equal(acaoDaJanela(tecla(' ', { shift: true })), null);
  assert.equal(acaoDaJanela(tecla('ArrowRight', { shift: true })), null);
  assert.equal(acaoDaJanela(tecla('a')), null);
  assert.equal(acaoDaJanela(tecla('p', { ctrl: true })), null);
});

caso('a lista das Definições (19/12) diz o que o teclado faz: cada tecla dá a sua ação', () => {
  for (const a of ATALHOS_DA_JANELA) {
    assert.ok(a.teclas.length > 0, a.nome);
    for (const t of a.teclas) assert.equal(acaoDaJanela(tecla(t.key, { ctrl: !!t.ctrl })), a.acao, `${t.rotulo} (${a.nome})`);
  }
});

caso('nenhuma ação da janela fica de fora da lista, nem aparece duas vezes', () => {
  const todas: AcaoDaJanela[] = ['tocar-pausa', 'pesquisar', 'gostar', 'avancar-10', 'recuar-10', 'seguinte', 'anterior'];
  assert.deepEqual([...ATALHOS_DA_JANELA.map((a) => a.acao)].sort(), [...todas].sort());
});

caso('a secção Shortcuts aparece sempre no PC, com a lista; os globais só com a ponte', () => {
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const definicoes = ler('src/desktop/paginas/SettingsPage.web.tsx');
  assert.ok(!/s\.id !== 'atalhos' \|\| temAtalhos/.test(definicoes), 'a secção já não depende do lerAtalhos');
  assert.ok(/\{aberta === 'atalhos' && <SettingsCard title=\{ROTULOS\.atalhos\}>\n\s+<AtalhosDaJanela \/>/.test(definicoes), 'a lista da janela, sempre');
  assert.ok(/\{aberta === 'atalhos' && temAtalhos && <SettingsCard title="Global shortcuts">\n\s+<AtalhosDoTeclado \/>/.test(definicoes), 'os globais só com a ponte');
  const cartao = ler('src/desktop/AtalhosDoTeclado.web.tsx');
  assert.ok(/ATALHOS_DA_JANELA\.map\(/.test(cartao), 'a lista sai do módulo do teclado');
  assert.ok(!/Inside the Duotone window:/.test(cartao), 'a frase corrida deu lugar à lista');
  const fr = ler('src/i18n/fr.ts');
  for (const texto of ['Global shortcuts', 'While Duotone is in front. Nothing to set up.', ...ATALHOS_DA_JANELA.map((a) => a.nome), 'Space']) {
    assert.ok(fr.includes(`"${texto}":`), `fr.ts: ${texto}`);
  }
});

console.log(`\nAtalhos da janela: ${n} casos passaram.`);
