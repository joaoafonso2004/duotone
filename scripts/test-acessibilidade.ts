/**
 * Acessibilidade do iPhone (23/12, a auditoria): o que todos os textos e botões levam
 * por omissão, e as páginas escondidas que o VoiceOver não pode ler.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { porOmissao } from '../src/i18n/porOmissao.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const c = { Text: 'T', TextoAnimado: 'TA', TextInput: 'I', Pressable: 'P' };
const f = () => {};

// O limite da letra: em todos, e quem diz outro ganha.
for (const t of ['T', 'TA', 'I']) assert.equal(porOmissao(t, {}, c, 1.4).maxFontSizeMultiplier, 1.4);
assert.equal(porOmissao('T', { maxFontSizeMultiplier: 1.2 }, c, 1.4).maxFontSizeMultiplier, 1.2);
assert.equal(porOmissao('T', { allowFontScaling: false }, c, 1.4).maxFontSizeMultiplier, undefined);
// Um Pressable com ação é um botão; sem ação, com papel próprio ou calado de propósito, não se toca.
assert.equal(porOmissao('P', { onPress: f }, c, 1.4).accessibilityRole, 'button');
assert.equal(porOmissao('P', { onLongPress: f }, c, 1.4).accessibilityRole, 'button');
assert.equal(porOmissao('P', {}, c, 1.4).accessibilityRole, undefined);
assert.equal(porOmissao('P', { onPress: f, accessibilityRole: 'link' }, c, 1.4).accessibilityRole, 'link');
assert.equal(porOmissao('P', { onPress: f, accessible: false }, c, 1.4).accessibilityRole, undefined);
// Um componente da app não leva nada, e quem não muda sai o mesmo objeto.
const p = { onPress: f }; assert.equal(porOmissao(f, p, c, 1.4), p);

// B8 (23/12): um botão mudo responde ao dedo, e só ele.
const cheio = {}; const cc = { ...c, cheio }; const est = { padding: 4 };
const mudo = porOmissao('P', { onPress: f, children: 'x', style: est }, cc, 1.4);
assert.equal(mudo.style({ pressed: false }), est);
assert.deepEqual(mudo.style({ pressed: true }), [est, { opacity: 0.7 }]);
assert.equal(porOmissao('P', { onPress: f, children: 'y', style: est }, cc, 1.4).style, mudo.style, 'a mesma função para o mesmo estilo');
assert.equal(porOmissao('P', { onPress: f, children: 'x', style: f }, cc, 1.4).style, f, 'quem já responde fica');
assert.equal(porOmissao('P', { onPress: f, children: f, style: est }, cc, 1.4).style, est);
assert.equal(porOmissao('P', { onPress: f, style: est }, cc, 1.4).style, est, 'o fundo de fechar não pisca');
assert.equal(porOmissao('P', { onPress: f, children: 'x', style: cheio }, cc, 1.4).style, cheio, 'nem o que enche tudo');

// Ligado nos dois runtimes do JSX.
for (const g of ['src/i18n/jsx-runtime.ts', 'src/i18n/jsx-dev-runtime.ts']) assert.match(ler(g), /propsDaApp/, g);

// O que não se vê não se lê: a página por trás do leitor, e o leitor fechado.
assert.match(ler('src/navigation/RootNavigator.tsx'), /accessibilityElementsHidden=\{tapada/);
const leitor = ler('src/components/PlayerRoot.tsx');
assert.match(leitor, /accessibilityElementsHidden=\{!aberto/);
assert.match(leitor, /onAccessibilityEscape/, 'o gesto de sair (o Z de dois dedos) fecha o leitor');

console.log('✓ letra com limite e botões com papel por omissão, e nada escondido é lido');
