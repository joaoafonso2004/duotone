/**
 * Os botões de seda (22/12, `lib/seda.ts`): cortes do tecido da Seda nas duas plataformas, na
 * cor da capa ou num cinzento neutro; ligados sem contorno; e a letra que se lê em cima deles.
 *
 *   node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-seda.ts
 */
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { comACorQueHa, comFio, corDaSetaNova, corDoCorpo, CORPO_CHEIO, coresDoPerfil, coresDoTecido, corteDoNome, FITA_DO_IPHONE, TECIDO_DA_JANELA, lerSedaLigada, LIGADA_DE_ORIGEM, NOMES_DA_SEDA_LIGADA, pedacoDaFita, SEDAS_LIGADAS, TECIDO_NEUTRO, TROCAS_DO_TECIDO } from '../src/lib/seda.ts';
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
  assert.match(pc, /if \(semNinguemAVer\(\)\) return;/);
  assert.doesNotMatch(pc, /setInterval|MutationObserver/);
});
caso('com cores próprias, o corpo do tecido também as leva, e lê-se sempre', () => {
  const lum = (c: { r: number; g: number; b: number }) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  const base = (r: number, g: number, b: number) => corDoCorpo([{ r: 1, g: 1, b: 1 }, { r, g, b }, { r: 1, g: 1, b: 1 }]);
  const vermelha = base(66, 20, 16);
  assert.ok(vermelha.r > vermelha.g * 2 && vermelha.r > vermelha.b * 2, 'a cor da fotografia');
  // Quase preta: vê-se o tecido, mas não se inventa uma cor que lá não está.
  const preta = base(6, 2, 2);
  assert.ok(lum(preta) > 100 && Math.max(preta.r, preta.g, preta.b) - Math.min(preta.r, preta.g, preta.b) < 40);
  assert.ok(lum(base(250, 250, 250)) <= 96 * (CORPO_CHEIO / 79) + 1, 'uma fotografia branca não apaga a letra branca');
  assert.match(ios, /\{paleta \? \([\s\S]{0,120}\{ opacity: cor \}/, 'só num corte com cores suas, e acende');
});
caso('o iPhone: as oito imagens, leves, e a fita cobre qualquer botão', () => {
  let total = 0;
  for (const n of ['fita', 'viva', 'acento', 'clara', 'luz', 'fio', 'brilho', 'cor']) {
    assert.ok(ios.includes(`assets/seda/${n}.png`), n);
    const b = readFileSync(`assets/seda/${n}.png`);
    if (n !== 'luz') assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [FITA_DO_IPHONE.largura, FITA_DO_IPHONE.altura], n);
    total += statSync(`assets/seda/${n}.png`).size;
  }
  assert.ok(total < 800_000, `${Math.round(total / 1024)} KB`);
  for (const altura of [38, 40, 44, 48]) for (const corte of [0, 0.5, 1]) {
    const p = pedacoDaFita(altura, corte);
    assert.ok(p.cima <= 0 && p.cima + p.altura >= altura, 'na altura');
    assert.ok(p.esquerda <= 0 && p.esquerda + p.largura >= altura * 3, 'na largura');
  }
  assert.match(ios, /right: 0, [^}]*minWidth: p\.largura/, 'um botão comprido estica a fita');
});
caso('o iPhone: o tecido da janela do apoio são quatro imagens do tamanho certo', () => {
  const janela = readFileSync('src/components/JanelaDoApoio.tsx', 'utf8');
  let total = 0;
  for (const n of ['brilho', 'cor', 'viva', 'acento']) {
    assert.ok(janela.includes(`assets/seda/janela-${n}.png`), n);
    const b = readFileSync(`assets/seda/janela-${n}.png`);
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [TECIDO_DA_JANELA.largura, TECIDO_DA_JANELA.altura], n);
    total += b.length;
  }
  assert.ok(total < 650_000, `${Math.round(total / 1024)} KB`);
});
caso('o iPhone: só andam a opacidade e a translação, no driver nativo, a 120 Hz, e respeita o Reduce Motion', () => {
  assert.doesNotMatch(ios, /useNativeDriver: false|Animated\.loop|setInterval/, 'parada em repouso');
  assert.match(ios, /pedirFluidez\(480\);\s+Animated\.timing\(aceso, \{[^}]*useNativeDriver: true \}\)/);
  assert.match(ios, /if \(reduzido\) \{ aceso\.setValue/);
});
caso('o iPhone: ao toque o tecido cede e assenta de onde saiu, sem saltos (22/12)', () => {
  assert.doesNotMatch(ios, /pressed/, 'nada muda de um fotograma para o outro');
  assert.match(ios, /Animated\.sequence\(\[ir\(1, 90,[^\n]*ir\(0,/, 'um toque curto também faz o caminho todo');
  assert.match(ios, /mexe\(TOQUE_NA_SEDA\.tecido\)/);
  assert.match(ios, /mexe\(TOQUE_NA_SEDA\.luz\)/);
  assert.match(ler('src/components/PillButton.tsx'), /useToqueDaSeda\(\)/, 'os das folhas também');
});
caso('o Smart shuffle: o mesmo tecido, e o fio entra na trama dele (22/12)', () => {
  const sala = ler('src/desktop/SalaDoPalco.web.tsx');
  let fs = sala.slice(sala.indexOf('FS_DA_SEDA = `') + 14, sala.indexOf('`;', sala.indexOf('FS_DA_SEDA = `')));
  for (const [de, para] of TROCAS_DO_TECIDO) fs = fs.replace(de, para);
  assert.ok(comFio(fs).length > fs.length && comFio(fs, true) !== comFio(fs));
  assert.match(ios, /<TecidoDeSeda nome="Shuffle" altura=\{altura\} ligado=\{ligado\} fio=\{inteligente\}/, 'o corte não muda');
  assert.doesNotMatch(ios, /trama\.png/, 'no iPhone são fios soltos, sem riscas');
  assert.match(pc, /fita\.desenhar\([^\n]*, tempo, noCetim \? 'fioClaro' : 'fio'\)/, 'no mesmo instante da fita lisa');
  assert.match(ui, /fio \? 'seda-fiada' : ''/);
  for (const f of ['SongsScreen', 'PlaylistDetailScreen', 'PrateleiraScreen', 'LibraryGroupScreen']) assert.match(ler(`src/screens/${f}.tsx`), /<BotaoDeShuffle /, f);
  for (const f of ['src/components/PlayerRoot.tsx', 'src/components/QueueSheet.tsx', 'src/desktop/FilaArrastavel.web.tsx']) assert.match(ler(f), /<SimboloDoShuffle /, `${f}: onde não cabe tecido`);
});
caso('a seta nova distingue-se da outra, com cor ou sem ela, no escuro e no cetim', () => {
  const rgbDe = (t: string) => t.match(/\d+/g)!.map(Number) as [number, number, number];
  const p = [{ r: 196, g: 40, b: 52 }, { r: 92, g: 20, b: 28 }, { r: 40, g: 120, b: 200 }] as const;
  const [r, , b] = rgbDe(corDaSetaNova(p));
  assert.ok(b! > r!, 'a outra cor da capa');
  assert.equal(corDaSetaNova(TECIDO_NEUTRO), 'rgb(158,160,168)');
  assert.ok(Math.max(...rgbDe(corDaSetaNova(p, true))) < 170, 'escura em cima do claro');
});
caso('a seda de um perfil é a cor da fotografia, menos viva', () => {
  const viva = [{ r: 220, g: 40, b: 40 }, { r: 90, g: 20, b: 20 }, { r: 240, g: 200, b: 60 }] as const;
  const abre = (c: { r: number; g: number; b: number }) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
  // Uma fotografia quase sem cor dá seda prateada; uma com cor fica como estava.
  const cinzas = comACorQueHa(viva, [{ r: 20, g: 24, b: 14 }, { r: 200, g: 201, b: 199 }]);
  assert.ok(cinzas.every((c) => abre(c) < 12), 'a preto e branco não há tom');
  assert.deepEqual(comACorQueHa(viva, [{ r: 90, g: 40, b: 40 }]), viva);
  coresDoPerfil(viva).forEach((c, i) => assert.ok(abre(c) < abre(viva[i]!) && c.r >= c.b));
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
