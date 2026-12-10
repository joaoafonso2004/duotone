/**
 * A Home do PC: o Palco (8/12, `docs/home-pc-palco-maquete.html`, "Sim, faz" do João).
 * O primeiro ecrã é o que toca em grande por cima da sala (a tinta com as cores dele,
 * sem batida), com as fichas e a pesquisa presas em cima; por baixo, o "Made for you
 * today", o Jump back in e as prateleiras de sempre. E a Library na lateral (os Artists
 * e os álbuns passam a fichas dela, como no iPhone).
 *
 * As contas são puras (`lib/salaDoPalco.ts`, `lib/entradasDaHome.ts`); o resto lê o
 * código como TEXTO, como os outros testes do PC.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-home-pc.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resumoDasOutras } from '../src/lib/entradasDaHome.ts';
import {
  FPS_DA_SALA, PALETA_NEUTRA, PASSO_DA_COR, ESPERA_DO_REFRAO_MS, letraDoTitulo, paletaDaSala, paraOShader, rolarDoPalco,
} from '../src/lib/salaDoPalco.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
// Os finais de linha do Windows (o CI faz checkout com CRLF): tudo em LF.
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const semComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const PAGINA = ler('src/desktop/paginas/BibliotecaPages.web.tsx');
const PALCO = ler('src/desktop/PalcoDaHome.web.tsx');
const SALA = ler('src/desktop/SalaDoPalco.web.tsx');
const FICHAS = ler('src/desktop/FichasDaBiblioteca.web.tsx');
const NAVEGADOR = ler('src/navigation/RootNavigator.web.tsx');
const CASCA = ler('src/desktop/casca.web.tsx');
const UI = ler('src/desktop/ui.web.tsx');
const home = PAGINA.slice(PAGINA.indexOf('export function SearchPage('), PAGINA.indexOf('export function SongsPage('));

const hsl = ({ r, g, b }: { r: number; g: number; b: number }) => {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? ((G - B) / d + (G < B ? 6 : 0)) / 6 : max === G ? ((B - R) / d + 2) / 6 : ((R - G) / d + 4) / 6;
  return { h, s, l };
};
const distanciaDoTom = (a: number, b: number) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };

console.log('\na sala: as cores');
caso('sem células não há paleta (quem desenha fica na que tinha)', () => {
  assert.equal(paletaDaSala(null), null);
  assert.equal(paletaDaSala([]), null);
});
// Uma capa laranja com um canto azul, como a "Ondas" da maquete.
const LARANJA = { r: 230, g: 120, b: 40 };
const AZUL = { r: 40, g: 90, b: 200 };
const ESCURO = { r: 60, g: 30, b: 20 };
const capa = [...Array(10).fill(LARANJA), ...Array(3).fill(ESCURO), ...Array(3).fill(AZUL)];
caso('a viva é a cor da capa, num brilho que se vê sobre o preto sem queimar o título', () => {
  const [viva] = paletaDaSala(capa)!;
  const v = hsl(viva);
  assert.ok(distanciaDoTom(v.h, hsl(LARANJA).h) < 0.03, `o tom da viva (${v.h.toFixed(3)}) é o da capa`);
  assert.ok(v.l >= 0.45 && v.l <= 0.63, `luz ${v.l}`);
  assert.ok(v.s >= 0.4, `saturação ${v.s}`);
});
caso('o fundo é escuro, e o acento é o outro tom da capa', () => {
  const [, base, acento] = paletaDaSala(capa)!;
  const b = hsl(base);
  assert.ok(b.l >= 0.13 && b.l <= 0.31, `luz do fundo ${b.l}`);
  assert.ok(distanciaDoTom(hsl(acento).h, hsl(AZUL).h) < 0.05, 'o acento é o azul');
});
caso('uma capa de um tom só ganha um acento vizinho (nunca igual à viva)', () => {
  const [viva, , acento] = paletaDaSala(Array(16).fill(LARANJA))!;
  assert.ok(distanciaDoTom(hsl(viva).h, hsl(acento).h) >= 0.06);
});
caso('uma capa cinzenta dá uma sala cinzenta (é a cor dela), e não inventa cor', () => {
  const cinza = paletaDaSala(Array(16).fill({ r: 128, g: 128, b: 128 }))!;
  for (const c of cinza) assert.ok(hsl(c).s < 0.05, JSON.stringify(c));
});
caso('a neutra e o shader: nove componentes de 0 a 1', () => {
  const n = paraOShader(PALETA_NEUTRA);
  assert.equal(n.length, 9);
  assert.ok(n.every((x) => x >= 0 && x <= 1));
});

console.log('\na sala: sem piscar');
caso('uma cor nova demora mais de um segundo a chegar', () => {
  let falta = 1;
  let fotogramas = 0;
  while (falta > 0.002) { falta *= 1 - PASSO_DA_COR; fotogramas++; }
  assert.ok(fotogramas / FPS_DA_SALA > 1, `${(fotogramas / FPS_DA_SALA).toFixed(2)} s`);
});
caso('nada da sala depende do som: nem a batida, nem a energia, nem o compasso', () => {
  for (const f of [SALA, ler('src/lib/salaDoPalco.ts'), ler('src/state/salaDoPalco.ts')]) {
    assert.doesNotMatch(semComentarios(f), /compasso|batida|energia|ritmo|Compasso|analisador|AnalyserNode/);
  }
});
caso('o shader é o da maquete aprovada, só com o tempo lento (sem uniform de batida)', () => {
  assert.match(SALA, /float t=uT\*\.035;/);
  assert.match(SALA, /const UNIFORMES = \['uRes', 'uRato', 'uT', 'uVeu', 'uC1', 'uC2', 'uC3'\] as const;/);
});

console.log('\na sala: o custo');
caso('30 fps a meia resolução, e com a janela escondida não desenha', () => {
  assert.equal(FPS_DA_SALA, 30);
  assert.match(SALA, /Math\.round\(canvas\.clientWidth \/ 2\)/);
  assert.match(SALA, /if \(document\.hidden\) \{ ultimo = 0; return; \}/);
});
caso('com o Reduce Motion do Windows fica parada, e só se redesenha quando a cor ou o véu mudam', () => {
  assert.match(SALA, /prefers-reduced-motion: reduce/);
  assert.match(SALA, /if \(parado && !mudou && !precisa\) return;/);
  assert.match(SALA, /if \(!parado\) tempo \+= dt;/);
});
caso('"Home background: Still" para a sala ao vivo, sem refazer o WebGL; Moving de origem', () => {
  // A opção lê-se a cada fotograma (as Definições mudam-na ao vivo), e não é dependência do efeito.
  assert.match(SALA, /const estaParada = \(\) => reduzido \|\| useSalaDoPalco\.getState\(\)\.parada;/);
  assert.match(SALA, /const agoraParada = estaParada\(\);\n\s+if \(agoraParada !== parado\) \{ parado = agoraParada; precisa = true; \}/);
  // Parada, a luz do rato fica onde está.
  assert.match(SALA, /const mexer = \(e: PointerEvent\) => \{\n\s+if \(parado\) return;/);
  const loja = ler('src/state/salaDoPalco.ts');
  assert.match(loja, /\(\) => \(\{ foco: null, veu: 0, parada: false \}\)/);
  assert.match(ler('src/lib/prefs.ts'), /return \(await AsyncStorage\.getItem\(KEY_SALA_PARADA\)\) === '1';/);
  // A casca lê-a ao arrancar e quando as preferências da conta chegam depois.
  assert.equal(NAVEGADOR.match(/getSalaParada\(\)\.then\(definirSalaParada\)/g)?.length, 2);
  const definicoes = ler('src/desktop/paginas/SettingsPage.web.tsx');
  assert.match(definicoes, /label="Home background"/);
  assert.match(definicoes, /choices=\{\[\['a-andar', 'Moving'\], \['parada', 'Still'\]\]\}/);
  assert.match(definicoes, /definirSalaParada\(parada\); void setSalaParada\(parada\);/);
  const fr = ler('src/i18n/fr.ts');
  for (const k of ['Home background', 'Moving', 'Still']) assert.ok(fr.includes(`  "${k}": `), k);
});
caso('nenhum pedido: a cor sai das células da capa que já está no ecrã, guardadas por capa', () => {
  assert.doesNotMatch(semComentarios(SALA), /fetch\(|supabase|innertube|ytmusic/i);
  assert.match(SALA, /paletaDaSala\(await lerCelulasDaCapa\(uri\)\)/);
  assert.match(SALA, /if \(PALETAS\.size > 80\)/);
});
caso('ao desmontar larga o contexto do WebGL, e sem WebGL fica um degradê com as mesmas cores', () => {
  assert.match(SALA, /gl\.getExtension\('WEBGL_lose_context'\)\?\.loseContext\(\);/);
  assert.match(SALA, /<View style=\{\[styles\.salaSemGl/);
  assert.match(SALA, /\{semGl \? null : <canvas ref=\{tela\}/);
});
// 10/12, o João: voltar do Now Playing para o Discover deixava o fundo preto uns segundos.
caso('ao voltar não fica preto: o degradê por baixo até ao primeiro fotograma, sem prender a página a compilar', () => {
  assert.doesNotMatch(SALA, /\{semGl\n\s+\? <View/, 'o degradê já não é só sem WebGL');
  assert.match(SALA, /data-dt="sala-tela" data-espera=\{pronta \? undefined : ''\}/);
  assert.match(SALA, /if \(desenhou && !avisou\) \{ avisou = true; setPronta\(true\); \}/);
  assert.match(SALA, /getExtension\('KHR_parallel_shader_compile'\)/);
  assert.match(SALA, /if \(paralelo && !gl\.getProgramParameter\(prog, paralelo\.COMPLETION_STATUS_KHR\)\) return;/);
  assert.doesNotMatch(SALA, /COMPILE_STATUS/, 'perguntar pelo estado de cada shader prendia a página');
  assert.match(SALA, /const pal = \[\.\.\.\(ultimaCor \?\? alvo\.current\)\];/, 'a cor começa na última desenhada');
  assert.match(ler('src/desktop/casca.web.tsx'), /\[data-dt~="sala-tela"\]\[data-espera\]\{ opacity: 0; \}/);
});
caso('só com a Home (ou o Discover, 9/12) à frente: na janela com "Whole window", fora do Now Playing, e apaga-se como as outras cores', () => {
  assert.match(NAVEGADOR, /const salaDaHome = useSaida\(corDoLeitor === 'janela' && \(route\.name === 'search' \|\| route\.name === 'discover'\) && !leitorAberto, SAIDA_DO_LEITOR_MS\);/);
  assert.match(NAVEGADOR, /\{salaMontada && <SalaDoPalco onde="janela" aApagar=\{salaApaga\} \/>\}/);
  assert.match(NAVEGADOR, /<SearchPage navigate=\{navigate\} salaNaPagina=\{corDoLeitor !== 'janela'\}/);
  assert.match(home, /\{salaNaPagina \? <SalaDoPalco onde="pagina" \/> : null\}/);
});

console.log('\no palco');
caso('o topo preso: as fichas All · Your 2026 · Mixes · New e a pesquisa com o Ctrl F', () => {
  assert.match(PALCO, /\{ficha\('tudo', 'All'\)\}[\s\S]*`Your \$\{ano\}`[\s\S]*\{ficha\('misturas', 'Mixes'\)\}\n\s+\{ficha\('novo', 'New'\)\}/);
  assert.match(home, /\{semPesquisa \? <FichasDoPalco valor=\{ficha\} aoEscolher=\{escolherFicha\} \/>/);
  assert.match(home, /<Field ref=\{input\} pilula atalho="Ctrl F" icon="search"/);
  assert.match(home, /window\.addEventListener\('duotone:focus-search', focus\)/);
  assert.match(PAGINA, /let fichaDaHome: FichaDaHome = 'tudo';/, 'a ficha fica entre visitas');
});
caso('o que toca em grande; com o rato numa música, essa ("Chorus preview"); sem nada, a Daily mix', () => {
  assert.match(PALCO, /const faixa = emFoco \?\? atual;/);
  assert.match(PALCO, /if \(emFoco\) estado = 'Chorus preview';/);
  // A etiqueta em pedaços, como no Now Playing: cada um traduz-se sozinho (o francês).
  assert.match(PALCO, /\{estado\}\{deOnde \? <>\{' · '\}<Text>\{deOnde\.antes\}<\/Text>/);
  assert.match(PALCO, /const titulo = faixa \? tituloDaFaixa\(faixa\) : 'Your Daily mix';/);
  assert.match(home, /\{semPesquisa \? <HeroiDoPalco misturaDoDia=\{misturaDoDiaFaixas\} \/> : null\}/);
});
caso('a capa inclina-se com o rato fora do React, e nunca com o Reduce Motion', () => {
  assert.match(PALCO, /el\.style\.transform = `perspective\(900px\) rotateY\(\$\{dx \* 12\}deg\) rotateX\(\$\{-dy \* 10\}deg\)`;/);
  assert.match(PALCO, /if \(semMovimento\(\)\) return;/);
  assert.match(CASCA, /\[data-dt~="palco-heroi"\]\{ transform: none !important; \}/);
});
caso('o título do palco encolhe num nome comprido', () => {
  assert.equal(letraDoTitulo('Ondas'), 56);
  assert.ok(letraDoTitulo('A Very Long Song Title (feat. Someone Else)') < letraDoTitulo('Ondas'));
});
caso('ao rolar: o palco apaga-se e a sala escurece', () => {
  assert.deepEqual(rolarDoPalco(0), { veu: 0, heroi: 1, subida: 0 });
  const longe = rolarDoPalco(2000);
  assert.equal(longe.veu, 1);
  assert.equal(longe.heroi, 0);
  // O topo sem a faixa escura meio transparente (8/12, o João: "sombras feias"): via-se
  // o texto das prateleiras a passar por baixo. O rolo apaga-se antes de lá chegar.
  assert.doesNotMatch(CASCA + ler('src/desktop/paginas/BibliotecaPages.web.tsx'), /palco-topo-fundo|--palco-topo\b/);
  assert.match(CASCA, /\[data-dt~="palco"\] \[data-dt~="rolo-da-pagina"\]\{\n\s+-webkit-mask-image: linear-gradient\(180deg, transparent 52px, #000 76px, #000 calc\(100% - 40px\), transparent\);/);
  for (let y = 0; y < 600; y += 40) assert.ok(rolarDoPalco(y + 40).veu >= rolarDoPalco(y).veu);
  assert.match(PALCO, /el\.style\.setProperty\('--palco-heroi', String\(r\.heroi\)\);/);
});

console.log('\nas prateleiras');
caso('a primeira linha é o "Made for you today": a Daily mix, o Discover daily e os lançamentos novos', () => {
  assert.match(PALCO, /rotulo="Daily mix" nome="Your Daily mix"/);
  assert.match(PALCO, /rotulo="Mix" nome="Discover daily"/);
  assert.match(PALCO, /lancamentos\.slice\(0, LANCAMENTOS_NA_LINHA\)/);
  const i = home.indexOf('<FeitoParaHojeDoPc');
  assert.ok(i > 0 && i < home.indexOf('<VoltarAOuvir />'), 'antes do Jump back in');
});
caso('as menos usadas ficam atrás do botão (no All), e as Mixes mostram todas as misturas', () => {
  for (const t of ['Radio', 'Your genres', 'Playlists']) {
    assert.ok(home.includes(`{atras || soMisturas ? <PrateleiraDeMisturas titulo="${t}"`), t);
  }
  for (const t of ["Your friends' favourites", 'Heavy rotation', 'Forgotten favourites']) {
    assert.ok(new RegExp(`\\{atras \\? <Shelf titulo="${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(home), t);
  }
  assert.match(home, /const atras = tudo && outras;/);
});
caso('o botão diz o que há lá dentro, abre e fecha, e a escolha fica entre visitas à Home', () => {
  assert.match(home, /\{tudo && outrasPrateleiras \? <Pressable \{\.\.\.marcar\('premir'\)\} accessibilityRole="button" accessibilityState=\{\{ expanded: outras \}\}/);
  assert.match(home, /\{outras \? 'Show fewer shelves' : outrasPrateleiras\.texto\}/);
  assert.match(PAGINA, /let outrasPrateleirasAbertas = false;/);
});
caso('o botão das outras: os quatro primeiros nomes com conteúdo e um +N; as vazias não contam', () => {
  const todas = [{ nome: 'Radio', quantas: 3 }, { nome: 'Your genres', quantas: 5 }, { nome: 'Playlists', quantas: 2 },
    { nome: "Friends' favourites", quantas: 9 }, { nome: 'Heavy rotation', quantas: 20 }, { nome: 'Forgotten favourites', quantas: 12 }];
  assert.equal(resumoDasOutras(todas)!.texto, "Radio · Your genres · Playlists · Friends' favourites  +2");
  assert.equal(resumoDasOutras([{ nome: 'Radio', quantas: 0 }, { nome: 'Heavy rotation', quantas: 8 }])!.texto, 'Heavy rotation');
  assert.equal(resumoDasOutras([{ nome: 'Radio', quantas: 0 }]), null);
  // A Daily mix saiu do botão: é o primeiro cartão do "Made for you today".
  assert.doesNotMatch(home, /\{ nome: 'Daily mix', quantas/);
});
caso('o Heavy rotation é um top: o lugar de cada uma em grande, em contorno, por trás da capa', () => {
  assert.match(home, /<Shelf titulo="Heavy rotation" numeros /);
  assert.match(UI, /\{numeros \? <Text aria-hidden style=\{ui\.numeroDoTop\}>\{i \+ 1\}<\/Text> : null\}/);
  assert.match(UI, /numeroDoTop: \{[^}]*color: 'transparent',\n\s+WebkitTextStroke: '1\.5px rgba\(233,234,238,\.55\)'/);
});

console.log('\no rato nas capas');
caso('passar pinta a sala; parado 0,9 s toca o refrão; sair cala o que o rato começou', () => {
  assert.equal(ESPERA_DO_REFRAO_MS, 900);
  assert.match(PALCO, /useSalaDoPalco\.setState\(\{ foco: \{ capa, faixa: comRefrao \} \}\);/);
  assert.match(PALCO, /espera = setTimeout\(\(\) => \{[\s\S]{0,160}ouvirRefrao\(comRefrao\);/);
  assert.match(PALCO, /if \(doRato && useRefrao\.getState\(\)\.faixa\?\.sourceId === doRato\) pararRefrao\(\);/);
  assert.match(home, /useRatoNasCapas\(raiz, faixaDoId\);/);
});
caso('um ouvinte só, na raiz da Home: as capas não sabem disto', () => {
  assert.match(PALCO, /el\.addEventListener\('pointerover', entrar\);/);
  assert.match(PALCO, /closest\?\.\('\[data-dt~="cartao"\]'\)/);
});

console.log('\na Library');
caso('a lateral: sem Artists, e "Library" vai para a ficha onde se estava', () => {
  const rotas = ler('src/desktop/rotas.ts');
  assert.doesNotMatch(rotas, /\{ id: 'artists', label/);
  assert.match(rotas, /\{ id: 'playlists', label: 'Library',/);
  assert.match(CASCA, /onPress=\{\(\) => navigate\(item\.id === 'playlists' \? rotaDaBiblioteca\(\) : \{ name: item\.id \}\)\}/);
  assert.match(CASCA, /\|\| route\.name === 'artists' \|\| route\.name === 'artist' (?:\|\| route\.name === 'podcasts' \|\| route\.name === 'podcast' )?\? 'playlists'/, 'acende nas páginas dos artistas (e dos podcasts, 9/12)');
});
caso('as três páginas têm as fichas Playlists · Artists · Albums, e a escolhida fica no aparelho', () => {
  assert.match(ler('src/desktop/paginas/PlaylistPages.web.tsx'), /fichas=\{pasta \? undefined : <FichasDaBiblioteca valor="playlists" navigate=\{navigate\} \/>\}/);
  assert.match(PAGINA, /fichas=\{<FichasDaBiblioteca valor="artistas" navigate=\{navigate\} \/>\}/);
  assert.match(PAGINA, /fichas=\{<FichasDaBiblioteca valor="albuns" navigate=\{navigate\} \/>\}/);
  assert.match(FICHAS, /void setFichaDaBiblioteca\(ficha\)/);
  assert.match(FICHAS, /void getFichaDaBiblioteca\(\)\.then\(\(f\) => \{ if \(!escolheu\) useFicha\.setState\(\{ ficha: f \}\); \}\)/);
  assert.match(UI, /\{fichas \? <View style=\{\{ marginTop: ESP\.md \}\}>\{fichas\}<\/View> : null\}/);
});

caso('nada de className nem de backdrop-filter nos ficheiros novos', () => {
  for (const f of [PALCO, SALA, FICHAS]) {
    assert.ok(!/className\s*[=:]/.test(semComentarios(f)));
    assert.ok(!/backdrop-?[fF]ilter/.test(f));
  }
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
