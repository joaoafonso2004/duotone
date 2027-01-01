/**
 * O "Your 2026" da Home em WebGL e a passagem para a story (3/12/2026): o cartão
 * (src/wrapped/cartaoDoAno.ts), o eclipse (PassagemDaHistoria) e a story à
 * espera do "comecar" (src/wrapped/historia.html).
 *
 * Correr: node --experimental-strip-types scripts/test-cartao-do-ano.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  faixaDeLuz, flutuacao, FORMA_PC, FRAG_DO_CARTAO, UNIFORMES,
} from '../src/wrapped/cartaoDoAno.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
console.log('\no sombreador do cartão');
caso('o sombreador não traz crases nem ${}', () => {
  assert.ok(!FRAG_DO_CARTAO.includes('`') && !FRAG_DO_CARTAO.includes('${'));
});
caso('cada uniforme que se escreve existe no sombreador', () => {
  for (const n of UNIFORMES) assert.match(FRAG_DO_CARTAO, new RegExp(`uniform \\w+ ${n};`), n);
});
caso('as medidas são as do cartão', () => {
  assert.deepEqual(FORMA_PC.quadrado, { x: 16, y: 16, lado: 132, raio: 8 });
  assert.equal(FORMA_PC.pc, true);
});
caso('a flutuação é lenta e cabe em -1..1; a faixa de luz atravessa e desaparece', () => {
  for (let t = 0; t < 60; t += 0.7) {
    const [x, y] = flutuacao(t, 0);
    assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.32);
  }
  assert.equal(faixaDeLuz(-1, 2), -9);
  assert.equal(faixaDeLuz(1400, 2), -9);
  assert.ok(faixaDeLuz(0, 2) < 0 && faixaDeLuz(1300, 2) > 0);
});
caso('o holográfico é só das fitas: as luas usam o cromo sem película', () => {
  assert.match(FRAG_DO_CARTAO, /col = mix\(col, holoMetal\(nn, id, q\.x\), a\);/);
  assert.match(FRAG_DO_CARTAO, /vec3 face = tom \* 0\.8 \+ cromo\(n\) \* 0\.26 \+ brilho;/);
  assert.ok(!/purpurina|glitter/i.test(FRAG_DO_CARTAO), 'sem partículas');
});

// Só o do PC: o iPhone deixou de o ter a 22/12 (o "26" do perfil).
console.log('\no cartão na Home');
const pc = ler('src/desktop/CartaoDoAno.web.tsx');
caso('sem WebGL fica o cartão de antes', () => {
  assert.match(pc, /if \(!pintor \|\| !noLugar \|\| !noCartao\) \{ setComGL\(false\); return; \}/);
});
caso('o cartão regista onde está (o eclipse nasce no cartão) e larga ao sair', () => {
  for (const f of [pc]) {
    assert.match(f, /useOrigemDoAno\.setState\(\{ medir \}\);/);
    assert.match(f, /if \(useOrigemDoAno\.getState\(\)\.medir === medir\) useOrigemDoAno\.setState\(\{ medir: null \}\);/);
  }
});
caso('a estreia gasta-se ao montar e só começa com a abertura fora da frente', () => {
  for (const f of [pc]) {
    assert.match(f, /useEffect\(\(\) => \{ if \(estreia\) useAnoNaHome\.setState\(\{ estreia: false \}\); \}, \[estreia\]\);/);
    assert.match(f, /if \(!estreia \|\| entrou\.current \|\|/);
  }
});
caso('PC: pára com a janela escondida ou o cartão fora de vista, e só a flutuar desenha a 30', () => {
  assert.match(pc, /if \(!visivel \|\| semNinguemAVer\(\)\) return;/);
  assert.match(pc, /new IntersectionObserver/);
  assert.match(pc, /agora - ultimo < 32\) return;/);
});

console.log('\na passagem');
const historia = ler('src/components/HistoriaDoAno.tsx');
const passagem = ler('src/components/PassagemDaHistoria.tsx');
const pagina = ler('src/wrapped/historia.html');
caso('a story abre às escuras e espera pelo "comecar" (a intro começa à vista)', () => {
  assert.match(historia, /aguardar: true/);
  assert.match(pagina, /let aComecar = !!A\.aguardar;/);
  assert.match(pagina, /else if \(c === 'comecar'\) comecar\(\);/);
  assert.match(pagina, /!ocupado && !aComecar && idx < PAGINAS\.length - 1/, 'o relógio da primeira página também espera');
});
caso('o palco aparece sem o fade do Modal, e a página fica escondida enquanto o eclipse anda', () => {
  for (const f of ['src/components/PalcoDaHistoria.tsx', 'src/components/PalcoDaHistoria.web.tsx']) {
    const s = ler(f);
    assert.match(s, /animationType="none"/, f);
    assert.match(s, /!visivel && estilos\.escondido/, f);
    assert.match(s, /\{children\}/, f);
  }
  assert.match(historia, /const visivel = fase === 'revelar' \|\| fase === 'aberta' \|\| fase === 'tapar';/);
});
caso('só se destapa com o eclipse completo E a story pronta; uma WebView muda não deixa o ecrã às escuras', () => {
  assert.match(historia, /if \(!coberta\.current \|\| !pronta\.current \|\| aFechar\.current\) return;/);
  assert.match(historia, /PRONTA_NO_MAXIMO_MS/);
});
caso('ao tocar, o eclipse começa já e a story carrega por baixo; se falhar, volta para o cartão', () => {
  assert.match(historia, /setAberta\(\{ ano: qual, estreia: false, n, medir: pedido\.medir \}\);\n    void \(async \(\) => \{/);
  assert.match(historia, /useEffect\(\(\) => \{ if \(falhou\) fechar\(\); \}, \[falhou, fechar\]\);/);
  assert.match(historia, /return f === 'abrir' \? 'fechar' : 'tapar'|setFase\(f === 'abrir' \? 'fechar' : 'tapar'\);/);
});
caso('na estreia, o cartão entra primeiro (só se estiver na Home)', () => {
  assert.match(historia, /const espera = sessao\.estreia \? \(comCartao \? ESTREIA_MS : 250\) : 0;/);
});
caso('o eclipse: um círculo só com cor, escalado no relógio nativo, com a taxa alta durante a passagem; no PC sem roxo', () => {
  assert.match(passagem, /useNativeDriver: NATIVO/);
  assert.match(passagem, /pedirFluidez\(ms \+ 150\);/);
  assert.match(passagem, /const AURA = Platform\.OS === 'web' \? 'rgba\(233,234,238,0\.22\)'/);
});

caso('do disco do perfil (22/12): a story sai dele e volta a ele, só no pedido que ele fez', () => {
  const disco = ler('src/components/DiscoDoAno.tsx');
  assert.match(disco, /abrirHistoriaDoAno\(ano, medir\);/);
  assert.doesNotMatch(disco, /useOrigemDoAno/, 'um separador escondido também se mede: não se regista de vez');
  assert.match(historia, /const medir = sessao\.medir \?\? useOrigemDoAno\.getState\(\)\.medir;/);
  assert.match(passagem, /const pequeno = doDisco \? Math\.min\(origem!\.w, origem!\.h\) \/ D : 0;/, 'do tamanho do disco');
  assert.match(passagem, /toValue: pequeno, duration: ms, easing: curva/, 'e de volta a ele');
  assert.equal(passagem.match(/\{doDisco \? null : <Animated\.View/g)?.length, 2, 'sem a aura roxa');
});

console.log('\nas fotos e o catálogo da story (3/12)');
caso('as fotos que não chegam a tempo entram quando chegarem, pelos dois palcos', () => {
  assert.ok(historia.includes('for (const nome of fotosEmFalta(ano.dados)) {'));
  assert.ok(historia.includes('palco.current?.fotos({ [nome.toLowerCase()]: url })'));
  assert.ok(ler('src/components/PalcoDaHistoria.tsx').includes('window.historia && window.historia.fotos(${JSON.stringify(mapa)})'));
  assert.ok(ler('src/components/PalcoDaHistoria.web.tsx').includes("postMessage({ duotoneAnoFotos: mapa }, '*')"));
  // 15/12: o palco do PC no preto da passagem, sem a Home a aparecer por trás quando o escuro some.
  assert.match(ler('src/components/PalcoDaHistoria.web.tsx'), /fora: \{ flex: 1, backgroundColor: FUNDO_DA_PASSAGEM,/);
  assert.match(ler('src/components/PassagemDaHistoria.tsx'), /const FUNDO = FUNDO_DA_PASSAGEM;/);
});
caso('com o cartão na Home, adianta-se uma vez por sessão, depois do arranque e com a app à frente', () => {
  assert.match(historia, /if \(anoNaHome === null \|\| preparado\) return;\n\s+preparado = true;/);
  assert.ok(historia.includes("prepararAnoEmMusica(anoNaHome, () => AppState.currentState === 'background')"));
  assert.ok(historia.includes('const PREPARAR_DEPOIS_MS = 25_000;'));
});
caso('a story pede o catálogo refrescado e espera pouco pelas fotos; o completar vai aos bocados', () => {
  const api = ler('src/api/anoEmMusica.ts');
  assert.ok(api.includes('lerCatalogoDeFaixas(faixasParaOCatalogo(rows, ano), { refrescarSemGeneroEAno: true })'));
  assert.ok(api.includes('comTempo(fotoDoArtista(nome), 2500, null)'));
  assert.match(api, /if \(i > 0 && i % 5 === 0\) \{\n\s+await new Promise\(\(r\) => setTimeout\(r, 3000\)\);/, 'a fila do Deezer não fica só dele');
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.`); process.exit(1); }
console.log('\ncartão do ano: ok');
