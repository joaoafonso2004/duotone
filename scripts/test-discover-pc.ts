/**
 * O Discover do PC (9/12, a A · Palco de docs/discover-pc-maquete.html, escolhida pelo
 * João): as contas da caixa, da roda e das teclas (lib/discoverNoPc.ts), e as ligações
 * da página (a rota, a lateral, a sala, as teclas da janela e o francês).
 *
 * Correr: node --experimental-strip-types scripts/test-discover-pc.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  acaoDoDiscover, ADIANTAR_A_CARTA_MS, ALCANCE_DO_RATO, CENA_DO_DISCOVER, ESPERA_DA_CARTA_MS, ESPESSURA_DA_CAIXA, inclinacaoDaCaixa,
  ladoDaCapa, LARGURA_DO_TEXTO, letraDoNome, passoDaRoda,
  passoDaCaixa, POSE_DA_CAIXA, ratoNaCaixa, SUAVIDADE_DA_CAIXA, transformDaCaixa, type TeclaNoDiscover,
} from '../src/lib/discoverNoPc.ts';
import { FR } from '../src/i18n/fr.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}

console.log('\na caixa da capa');
// 10/12, o João: "sem a 3D cover não deve haver 3D nenhum"; com ela, o que fazia a desligada.
caso('com a 3D cover desligada, plana: nem o rato a inclina', () => {
  assert.deepEqual(inclinacaoDaCaixa(false, 0, 0), { rotateY: 0, rotateX: 0 });
  assert.deepEqual(inclinacaoDaCaixa(false, 1, 1), { rotateY: 0, rotateX: 0 });
  assert.equal(transformDaCaixa(false, -1, 0.5), 'rotateY(0.00deg) rotateX(0.00deg)');
});
caso('com a 3D cover ligada, de frente parada, e o canto do lado do rato cai para trás, até 18° e 14°', () => {
  assert.deepEqual(inclinacaoDaCaixa(true, 0, 0), { rotateY: 0, rotateX: 0 });
  // Rato em baixo à direita: o lado direito vai para trás (Y positivo) e o de baixo também (X negativo).
  assert.deepEqual(inclinacaoDaCaixa(true, 1, 1), { rotateY: 7, rotateX: -5.6 });
  assert.deepEqual(inclinacaoDaCaixa(true, -1, -1), { rotateY: -7, rotateX: 5.6 });
  // Fora do alcance, não passa do máximo.
  assert.deepEqual(inclinacaoDaCaixa(true, 5, -7), { rotateY: 7, rotateX: 5.6 });
  assert.deepEqual(POSE_DA_CAIXA, { ry: 7, rx: 5.6 }, 'quase nada (19/12): 7°, e 0,8 disso em cima e baixo');
  // O passo até ao rato: o da maquete a 60 Hz, e o mesmo andamento a 120 Hz.
  assert.equal(SUAVIDADE_DA_CAIXA, 0.06);
  assert.ok(Math.abs(passoDaCaixa(0, 1, 1 / 60) - 0.06) < 1e-9);
  assert.ok(Math.abs(passoDaCaixa(passoDaCaixa(0, 1, 1 / 120), 1, 1 / 120) - 0.06) < 1e-9);
  assert.equal(passoDaCaixa(0.9995, 1, 1 / 60), 1, 'perto do fim chega, e o ciclo pára');
  assert.equal(passoDaCaixa(0, 1, 10), 1, 'depois de uma pausa longa, salta para o rato');
  let x = 0; for (let i = 0; i < 60; i++) x = passoDaCaixa(x, 1, 1 / 60);
  assert.ok(x > 0.95 && x < 1, 'num segundo está quase lá');
});
caso('o rato conta a partir do centro da capa, até 400 por 280 px', () => {
  assert.deepEqual(ratoNaCaixa({ x: 500, y: 300 }, { x: 500, y: 300 }), { dx: 0, dy: 0 });
  assert.deepEqual(ratoNaCaixa({ x: 500 + ALCANCE_DO_RATO.x / 2, y: 300 - ALCANCE_DO_RATO.y }, { x: 500, y: 300 }), { dx: 0.5, dy: -1 });
  assert.deepEqual(ratoNaCaixa({ x: -9999, y: 9999 }, { x: 0, y: 0 }), { dx: -1, dy: 1 });
});
caso('as arestas são grossas: 10 % do lado (o Now Playing tem 7,8 %, mas lá vê-se de lado)', () => {
  assert.equal(ESPESSURA_DA_CAIXA, 0.1);
});
// 10/12, a A · Capa grande de docs/discover-pc-melhor-maquete.html ("a capa está pequena").
caso('a capa grande: quase a altura do corpo e 55 % da largura, sem empurrar o texto nem as setas', () => {
  assert.deepEqual([LARGURA_DO_TEXTO, CENA_DO_DISCOVER], [380, { espaco: 52, esquerda: 40, direita: 120 }]);
  // Uma janela de 1920 por 1080: o corpo com uns 1688 por 918.
  assert.equal(ladoDaCapa(1688, 918), Math.round((1688 - 170) * 0.55));
  // A janela da maquete (1280 por 720).
  assert.equal(ladoDaCapa(1048, 558), Math.round((1048 - 170) * 0.55));
  assert.equal(ladoDaCapa(1700, 600), 600 - 64, 'baixa: pela altura');
  assert.equal(ladoDaCapa(900, 800), 900 - 40 - 52 - 380 - 80, 'estreita: o texto e as setas cabem');
  assert.equal(ladoDaCapa(500, 300), 220);
});
caso('o nome a 42, e 34 acima de 22 letras (a maquete); os muito longos, menos', () => {
  assert.equal(letraDoNome('Espresso'), 42);
  assert.equal(letraDoNome('Die With A Smile (feat. Bruno Mars)'), 34);
  assert.ok(letraDoNome('x'.repeat(80)) < letraDoNome('x'.repeat(50)));
});

console.log('\na roda e as teclas');
caso('a roda: uma música por gesto, para baixo a seguinte, e o fim da inércia não conta', () => {
  assert.equal(passoDaRoda(0, 120), 1);
  assert.equal(passoDaRoda(0, -3.5), 0);
  assert.equal(passoDaRoda(0, -40), -1);
  assert.equal(passoDaRoda(60, 10), 1, 'o trackpad de lado também passa');
});
const tecla = (key: string, o: Partial<TeclaNoDiscover> = {}): TeclaNoDiscover => ({
  key, ctrl: false, alt: false, shift: false, meta: false, repetida: false,
  editavel: false, emBotao: false, comDialogo: false, comRefrao: true, ...o,
});
caso('↑ ↓ passam de música, e a segurar continuam a passar', () => {
  assert.equal(acaoDoDiscover(tecla('ArrowDown')), 'seguinte');
  assert.equal(acaoDoDiscover(tecla('ArrowUp')), 'anterior');
  assert.equal(acaoDoDiscover(tecla('ArrowDown', { repetida: true })), 'seguinte');
});
caso('as setas para os lados ficam com a janela (±10 s na que toca)', () => {
  assert.equal(acaoDoDiscover(tecla('ArrowLeft')), null);
  assert.equal(acaoDoDiscover(tecla('ArrowRight')), null);
});
caso('o Espaço cala a pré-escuta; sem refrão, volta a ser tocar e pausar', () => {
  assert.equal(acaoDoDiscover(tecla(' ')), 'calar');
  assert.equal(acaoDoDiscover(tecla(' ', { comRefrao: false })), null);
  assert.equal(acaoDoDiscover(tecla(' ', { repetida: true })), null);
});
caso('o Enter toca a música inteira, menos num botão (que é dele)', () => {
  assert.equal(acaoDoDiscover(tecla('Enter')), 'inteira');
  assert.equal(acaoDoDiscover(tecla('Enter', { emBotao: true })), null);
});
caso('L guarda, Q põe na fila; com Ctrl nada é do Discover (o Ctrl+L gosta da que toca)', () => {
  assert.equal(acaoDoDiscover(tecla('l')), 'guardar');
  assert.equal(acaoDoDiscover(tecla('Q')), 'fila');
  assert.equal(acaoDoDiscover(tecla('l', { ctrl: true })), null);
  assert.equal(acaoDoDiscover(tecla('ArrowDown', { alt: true })), null);
});
caso('a escrever, ou com um diálogo ou um menu abertos, nada', () => {
  assert.equal(acaoDoDiscover(tecla('ArrowDown', { editavel: true })), null);
  assert.equal(acaoDoDiscover(tecla(' ', { comDialogo: true })), null);
});

console.log('\nas ligações');
const pagina = ler('src/desktop/paginas/DescobrirPage.web.tsx');
caso('a rota e a lateral: Discover entre as Liked Songs e a Library', () => {
  const r = ler('src/desktop/rotas.ts');
  assert.match(r, /\| 'search' \| 'songs' \| 'discover' \|/);
  const ordem = [...r.matchAll(/\{ id: '(\w+)', label: '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(ordem, ['search', 'songs', 'discover', 'playlists', 'social']);
  assert.match(r, /\{ id: 'discover', label: 'Discover', icon: `\$\{ICONES\.descobrir\}-outline` \}/);
  assert.match(ler('src/lib/voltarPara.ts'), /discover: 'Discover'/);
});
caso('o RootNavigator monta a página, cala-a por baixo do leitor e do Jam, e a sala fica', () => {
  const n = ler('src/navigation/RootNavigator.web.tsx');
  assert.match(n, /case 'discover': page = <DescobrirPage salaNaPagina=\{corDoLeitor !== 'janela'\} visivel=\{!leitorAberto && !jamOpen\} aoAdicionarAPlaylist=\{abrirPlaylistsSozinhas\} \{\.\.\.common\} \/>;/);
  // A sala da janela (21/12, a Seda na app toda): o Discover entra nela (`sedaNaJanela`, test-home-pc).
  assert.match(n, /const sedaAVista = sedaNaJanela\(\{ janela: corDoLeitor === 'janela', rota: route\.name, leitorAberto, leitorComFotoOuCinema \}\);/);
});
caso('a capa é a caixa do Now Playing (as mesmas laterais), com a pose da 3D cover', () => {
  const c = ler('src/desktop/CaixaDaCapa.web.tsx');
  assert.match(c, /import \{ FaixaDaCapa, lateral, NO_IPHONE, PARA_TRAS \} from '\.\/CapaMetal3D\.web';/);
  assert.match(c, /el\.style\.transform = transformDaCaixa\(capa3D, 0, 0\);\n\s+if \(!capa3D \|\| menosMovimento\(\)\) return;/, 'sem a 3D cover ou com o Reduce Motion, só o repouso');
  assert.match(c, /requestAnimationFrame\(aplicar\)/, 'fora do React');
  assert.match(c, /atual\.dx = passoDaCaixa\(atual\.dx, alvo\.dx, dt\);/, 'vai até ao rato aos poucos');
  assert.match(c, /if \(atual\.dx !== alvo\.dx \|\| atual\.dy !== alvo\.dy\) pedido = requestAnimationFrame\(aplicar\);/, 'parada, não pede fotogramas');
  assert.doesNotMatch(ler('src/desktop/casca.web.tsx'), /dc-caixa"\]\{[^}]*transition/, 'sem a transição do CSS por cima do passo');
  assert.match(pagina, /const capa3D = useCapaMetal\(\);/);
  assert.match(pagina, /<CaixaDaCapa uri=\{uri\} lado=\{lado\} capa3D=\{capa3D\}>/);
});
caso('a página toma as teclas só à frente, e a casca dá-lhas antes dos atalhos', () => {
  const a = ler('src/desktop/useAtalhosDaJanela.web.ts');
  assert.match(a, /if \(pausados \|\| e\.defaultPrevented\) return;\n\s+if \(dono\?\.\(e\)\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); return; \}/);
  assert.match(pagina, /if \(!focado \|\| n === 0\) return;\n\s+return tomarTeclasDaJanela\(/);
});
caso('a pré-escuta: só parada à frente e na carta em que se pára, e calada ao sair', () => {
  assert.match(pagina, /const assente = useAssente\(focado, ASSENTAR_NO_PC_MS\);/);
  assert.match(pagina, /if \(!assente \|\| calada \|\| musicaATocar \|\| !faixa \|\| !temRefrao\(faixa\)\) return;/, 'com uma música a tocar, calado (10/12)');
  assert.match(pagina, /const musicaATocar = usePlayer\(\(s\) => s\.isPlaying\);/);
  assert.match(pagina, /\}, ESPERA_DA_CARTA_MS\);/);
  assert.match(pagina, /if \(f && f\.sourceId === doFeed\.current\) pararRefrao\(\);\n\s+prepararRefrao\(null\);/);
});
// 10/12: o Play song demorava 5 a 6 s (o motor começava do zero ao clicar).
caso('a carta parada à frente fica pronta para o Play song: o motor adianta-a, no teto do rato parado', () => {
  assert.ok(ADIANTAR_A_CARTA_MS > ESPERA_DA_CARTA_MS, 'depois da pré-escuta: passar cartas não pede nada');
  assert.match(pagina, /if \(!assente \|\| !faixa \|\| faixa\.source !== 'youtube'\) return;\n\s+const t = setTimeout\(\(\) => adiantarACartaDoDiscover\(faixa\.sourceId\), ADIANTAR_A_CARTA_MS\);\n\s+return \(\) => clearTimeout\(t\);/);
  const motor = ler('src/desktop/motorDeAudio.web.tsx');
  assert.match(motor, /export function adiantarACartaDoDiscover\(id: string\): void \{\n\s+if \(!haMotorSoDeAudio\(\) \|\| typeof document === 'undefined'\) return;\n\s+adiantarAntesDoClique\(id, 'com a carta do Discover à frente'\);/);
  // Um teto só para o rato e o Discover (o IP de casa, 16/10), uma vez por música.
  assert.match(motor, /if \(feitasAntesDoClique\.length >= RESOLUCOES_DO_RATO_POR_MINUTO\) return;/);
  assert.match(motor, /const RESOLUCOES_DO_RATO_POR_MINUTO = 4;/);
  assert.match(motor, /adiantarAntesDoClique\(id, 'com o rato parado'\);/);
  assert.match(motor, /await ponte\(\)\?\.adiantarAudio\?\.\(id, s\.url, s\.contentLength, mime\);/);
});
caso('o topo 1 · Separadores: as abas em texto com o risco de aço, o refresh discreto, e as teclas nas dicas', () => {
  assert.match(pagina, /\{ABAS_DO_FEED\.map\(\(a\) => <AbaDoTopo key=\{a\.id\} on=\{a\.id === aba\}/);
  assert.match(pagina, /marcar\('premir', 'dc-aba', on \? 'on' : ''\)/);
  assert.doesNotMatch(pagina, /FichaDoPc|dc-teclas|<Tecla /, 'sem as fichas nem as teclas no topo');
  assert.match(pagina, /rotulo="Previous song" tecla="↑"/);
  assert.match(pagina, /rotulo="Next song" tecla="↓"/);
  assert.match(pagina, /dataSet: \{ \.\.\.comDica\('Play the whole song', 'Enter'\)\.dataSet, \.\.\.marcar\('premir', 'pilula-metal'\)\.dataSet \}/, 'a legenda e as marcas juntas');
  const casca = ler('src/desktop/casca.web.tsx');
  assert.match(casca, /\[data-dt~="dc-aba"\]\[data-dt~="on"\]::after\{ opacity: 1; transform: none; \}/);
  assert.doesNotMatch(casca, /dc-teclas/);
});
caso('a A · Capa grande: a capa e o texto juntos ao centro, e a letra pendurada por baixo dos botões', () => {
  assert.match(pagina, /justifyContent: 'center',\n\s+gap: CENA_DO_DISCOVER\.espaco/);
  assert.match(pagina, /info: \{ width: LARGURA_DO_TEXTO, flexShrink: 0/);
  // Chegar ou faltar a letra não mexe no nome: fora da conta do centro.
  assert.match(pagina, /letraPorBaixo: \{ position: 'absolute', top: '100%'/);
  assert.ok(pagina.indexOf('<View pointerEvents="none" style={estilos.letraPorBaixo}>') > pagina.indexOf("label=\"Share\""), 'a letra por baixo dos botões');
});
caso('tocar a música inteira é o tocarMusica (respeita o Radio), com o contexto da prateleira', () => {
  assert.match(pagina, /tocarMusica\(faixa, \[faixa\], contextoDaPrateleira\(carta\?\.lancamento \? 'nuncaLancado' : 'descobrir'\)\)/);
  assert.match(pagina, /alternarGuardada\(f\)\.catch\(\(e\) => avisarErro\(mensagemDeErro\(e, "Couldn't update your library\."\)\)\)/);
});
caso('as letras das cartas não vão ao YouTube (o fetchLyrics sem videoId)', () => {
  assert.match(pagina, /fetchLyrics\(id\.title, id\.artist, t\.durationSeconds \?\? undefined\)/);
});
caso('o Play song de metal (a M1 do iPhone, 9/12): só transform e opacity a andar, sem sombra no que anda', () => {
  const casca = ler('src/desktop/casca.web.tsx');
  // As camadas por ordem, dentro do bisel: o polido que enche e o trilho do fio, e o texto por cima.
  const ordem = ['dc-dentro', 'dc-enche', 'dc-trilho'].map((m) => pagina.indexOf(`marcar('${m}')`));
  assert.ok(ordem.every((i, k) => i > 0 && (k === 0 || i > ordem[k - 1]!)), 'as camadas por ordem');
  assert.match(pagina, /<View ref=\{trilho\} \{\.\.\.marcar\('dc-trilho'\)\} pointerEvents="none"><View \{\.\.\.marcar\('dc-fio'\)\} \/><\/View>/);
  assert.match(pagina, /fio\.style\.transition = `transform \$\{falta\}ms linear, opacity 200ms linear`;/);
  assert.match(pagina, /fio\.style\.transform = 'translateX\(100%\)';/, 'o trilho anda pela própria largura');
  assert.match(pagina, /el\.style\.transform = 'scaleX\(1\)';/);
  assert.match(pagina, /color: TINTA_NO_METAL/, 'a tinta do metal');
  const regra = (m: string) => { const i = casca.indexOf(`[data-dt~="${m}"]`); assert.ok(i > 0, m); return casca.slice(i, casca.indexOf('}', i)); };
  assert.match(regra('dc-dentro'), /inset: 2px; border-radius: 999px; overflow: hidden;/, 'cortado pela curva do bisel');
  assert.match(regra('dc-enche'), /will-change: transform/);
  for (const m of ['dc-enche', 'dc-trilho', 'dc-fio']) assert.doesNotMatch(regra(m), /box-shadow|filter|backdrop/, `${m} anda: sem sombra nem filtro`);
});
caso('a letra desliza como a do iPhone (9/12): a coluna e as linhas por transição, sem trocar o bloco nem máscara', () => {
  const casca = ler('src/desktop/casca.web.tsx');
  const verso = ler('src/desktop/paginas/LetraDoDiscover.web.tsx');
  assert.match(pagina, /\{semLetra \? null : <LetraDoDiscover linhas=\{letra\.linhas\} inicioS=\{inicioS\} ate=\{ate\} \/>\}/);
  assert.match(verso, /const novas = useMemo\(\(\) => linhasDoVerso\(linhas, inicioS\), \[linhas, inicioS\]\);/);
  assert.match(verso, /const ativa = useLinhaQueSoa\(novas, inicioS, ate\);/);
  assert.match(verso, /const salta = visivel && !estavaVisivel\.current;/, 'a primeira de cada pré-escuta salta para o sítio');
  assert.match(casca, /\[data-dt~="dc-coluna"\]\[data-dt~="salta"\]\{ transition: none; \}/);
  assert.match(verso, /\{\.\.\.marcar\('dc-coluna', salta \? 'salta' : ''\)\} style=\{\[estilos\.colunaDaLetra, \{ transform: \[\{ translateY: -coluna\.current\.y \}\] \}\]\}/);
  assert.match(verso, /\{\.\.\.marcar\('dc-linha', luz === 0 \? 'apagada' : ''\)\}/);
  assert.match(verso, /const luz = m \? luzDoVerso\(k, novas\.length \? ativa : -1, cabe\) : 0;/, 'por medir, apagada: a luz chega por transição');
  assert.match(verso, /if \(novas\.length\) guardadas\.current = novas;/, 'ao acabar, apaga-se em vez de sumir');
  assert.doesNotMatch(verso, /key=\{indice\}|dc-acende|useRelogio/, 'o bloco já não se troca inteiro');
  assert.doesNotMatch(casca, /dc-acende|\[data-dt~="dc-letra"\]\{ -webkit-mask-image/, 'sem a máscara nem a entrada do bloco');
  const regra = (m: string) => { const i = casca.indexOf(`[data-dt~="${m}"]{`); assert.ok(i > 0, m); return casca.slice(i, casca.indexOf('}', i)); };
  assert.match(regra('dc-coluna'), /transition: transform 480ms var\(--dt-curva\) 120ms;/, 'na mola de entrada, depois de a que sai se apagar');
  assert.match(regra('dc-linha'), /transition: opacity 360ms/);
  for (const m of ['dc-coluna', 'dc-linha']) assert.doesNotMatch(regra(m), /box-shadow|filter|backdrop|height|top|margin/, `${m}: só transform e opacity`);
  assert.match(casca, /@media \(prefers-reduced-motion: reduce\)\{[^@]*\[data-dt~="dc-coluna"\]\{ transition: none; \}/, 'com o Reduce Motion a coluna salta, as linhas só se apagam');
  assert.match(verso, /linhaDaLetra: \{ fontFamily: FONT\.body, fontSize: 21, lineHeight: 30, fontWeight: '700', color: COR\.texto, marginBottom: 6 \}/, 'todas do mesmo tamanho, como no iPhone');
});
caso('os textos novos têm francês', () => {
  for (const k of ['Discover', 'For you', 'New', 'Friends', 'Play song', 'New picks', 'Next song', 'Previous song',
    'Next', 'Play the whole song', 'Play chorus preview', 'Stop chorus preview', 'No new songs right now', 'Nothing new yet',
    'Add to playlist', 'Add to queue', 'Share', 'Save', 'Saved', 'Next: {0}']) {
    assert.ok(FR[k], `sem francês: ${k}`);
  }
});

console.log(falhas ? `\n${falhas} falharam` : '\ntudo bem');
process.exit(falhas ? 1 : 0);
