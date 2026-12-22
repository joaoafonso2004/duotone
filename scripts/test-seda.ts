/**
 * Os botões de seda (22/12, `lib/seda.ts`): cortes do tecido da Seda nas duas plataformas, na
 * cor da capa ou num cinzento neutro; ligados sem contorno; e a letra que se lê em cima deles.
 *
 *   node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-seda.ts
 */
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { coresDoTecido, corteDoNome, FITA_DO_IPHONE, lerSedaLigada, LIGADA_DE_ORIGEM, NOMES_DA_SEDA_LIGADA, pedacoDaFita, SEDAS_LIGADAS, TECIDO_NEUTRO, TROCAS_DO_TECIDO } from '../src/lib/seda.ts';
import { lerAparencia } from '../src/lib/aparencia.ts';

const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
const caso = (nome: string, f: () => void) => {
  try { f(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}\n    ${(e as Error).message.slice(0, 400)}`); }
};
const pc = ler('src/desktop/sedaDosBotoes.web.ts'), ui = ler('src/desktop/ui.web.tsx'), ios = ler('src/components/Seda.tsx');

caso('o shader dos botões é o da Seda: cada troca encontra a sua linha, uma vez', () => {
  const sala = ler('src/desktop/SalaDoPalco.web.tsx');
  let fs = sala.slice(sala.indexOf('FS_DA_SEDA = `'), sala.indexOf('`;', sala.indexOf('FS_DA_SEDA = `')));
  for (const [de, para] of TROCAS_DO_TECIDO) {
    assert.equal(fs.split(de).length, 2, de);
    fs = fs.replace(de, para);
  }
  assert.doesNotMatch(fs.replace(/\/\/.*$/gm, ''), /uCaixa/, 'a caixa é fixa');
});
caso('sem "Follow the cover" é cinzento: nenhuma das três cores puxa para um tom', () => {
  for (const c of TECIDO_NEUTRO) assert.ok(Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) <= 6);
  assert.match(pc, /useTheme\.getState\(\)\.mode === 'cover'/);
  assert.match(ler('src/state/theme.ts'), /mode === 'cover' \? \{\} : \{ tecido: TECIDO_NEUTRO \}/);
});
caso('o tecido é mais escuro do que a Seda do fundo, e o lado claro é mesmo claro', () => {
  const p = [{ r: 240, g: 240, b: 30 }, { r: 60, g: 60, b: 20 }, { r: 200, g: 60, b: 60 }] as const;
  assert.ok(coresDoTecido(p)[0].r <= p[0].r * 0.5);
  for (const c of coresDoTecido(p, true)) assert.ok(Math.min(c.r, c.g, c.b) >= 118);
});
caso('ligado: a luz por trás de origem, o cetim à escolha, e contorno nenhum', () => {
  assert.equal(LIGADA_DE_ORIGEM, 'luz');
  assert.equal(lerSedaLigada('cetim'), 'cetim');
  assert.equal(lerSedaLigada('outra'), 'luz');
  assert.equal(lerAparencia({}).sedaLigada, 'luz');
  assert.equal(lerAparencia({ sedaLigada: 'cetim' }).sedaLigada, 'cetim');
  assert.match(ui, /marcado \? 'seda-ligada' : ''/);
  assert.doesNotMatch(pc.slice(pc.indexOf('export function cssDaSeda')), /border(-color)?:|inset 0 0 0 /);
  assert.doesNotMatch(ios, /borderWidth|borderColor/);
});
caso('a preferência do PC lê-se com a chave com que se guarda', () => {
  const chave = /CHAVE_DA_SEDA = '([^']+)'/.exec(pc)?.[1];
  assert.ok(chave && ler('src/lib/prefs.ts').includes(`KEY_SEDA_LIGADA = '${chave}'`));
});
caso('o PC: uma fita para todos os botões, só com um à vista, e parada com "Still"', () => {
  assert.match(pc, /IntersectionObserver/);
  assert.match(pc, /if \(mudaCor \|\| \(!quieta && aVista\.length\)\) pedido = requestAnimationFrame\(laco\);/);
  assert.match(pc, /if \(document\.hidden\) return;/);
  assert.doesNotMatch(pc, /setInterval|MutationObserver/);
});
caso('o iPhone: as cinco imagens, leves, e a fita cobre qualquer botão', () => {
  let total = 0;
  for (const n of ['fita', 'viva', 'acento', 'clara', 'luz']) {
    assert.ok(ios.includes(`assets/seda/${n}.png`), n);
    const b = readFileSync(`assets/seda/${n}.png`);
    if (n !== 'luz') assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [FITA_DO_IPHONE.largura, FITA_DO_IPHONE.altura], n);
    total += statSync(`assets/seda/${n}.png`).size;
  }
  assert.ok(total < 600_000, `${Math.round(total / 1024)} KB`);
  for (const altura of [38, 40, 44, 48]) for (const corte of [0, 0.5, 1]) {
    const p = pedacoDaFita(altura, corte);
    assert.ok(p.cima <= 0 && p.cima + p.altura >= altura, 'na altura');
    assert.ok(p.esquerda <= 0 && p.esquerda + p.largura >= altura * 3, 'na largura');
  }
  assert.match(ios, /right: 0, [^}]*minWidth: p\.largura/, 'um botão comprido estica a fita');
});
caso('o iPhone: só a opacidade anda, no driver nativo, a 120 Hz, e respeita o Reduce Motion', () => {
  assert.match(ios, /pedirFluidez\(480\);\s+Animated\.timing\(aceso, \{[^}]*useNativeDriver: true \}\)/);
  assert.match(ios, /if \(reduzido\) \{ aceso\.setValue/);
});
caso('dois vizinhos não saem cortados do mesmo sítio', () => {
  const nomes = ['Shuffle', 'Save', 'In your library', 'Mix', 'More', 'Cancel', 'Follow'];
  assert.equal(new Set(nomes.map((n) => corteDoNome(n).toFixed(2))).size, nomes.length);
});
caso('os textos têm francês', () => {
  const fr = ler('src/i18n/fr.ts');
  for (const n of ['Buttons that are on', ...SEDAS_LIGADAS.map((s) => NOMES_DA_SEDA_LIGADA[s])]) assert.ok(fr.includes(`"${n}": "`), n);
});

console.log(falhas ? `\n${falhas} falharam` : '\nA seda: um tecido só, legível, e ligado sem contorno.');
process.exit(falhas ? 1 : 0);
