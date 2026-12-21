/**
 * A Home do PC: o Palco (8/12, `docs/home-pc-palco-maquete.html`, "Sim, faz" do João).
 * O primeiro ecrã é o que toca em grande por cima da sala (desde 19/12 a Seda com o
 * Cetim, com as cores dele e a pancada dos bombos), com as fichas e a pesquisa presas em cima; por baixo, o "Made for you
 * today", o Jump back in e as secções da Home com vida (10/12, a fase 6,
 * `docs/home-pc-viva-maquete.html`). E a Library na lateral (os Artists e os álbuns
 * passam a fichas dela, como no iPhone).
 *
 * As contas são puras (`lib/salaDoPalco.ts`, `lib/seccoesDaHome.ts`); o resto lê o
 * código como TEXTO, como os outros testes do PC.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-home-pc.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { intercalar, porqueDoAmigo } from '../src/lib/seccoesDaHome.ts';
import { corDoNomeNoPc, PALETA_DO_PC } from '../src/lib/capasDaHome.ts';
import {
  alvoDaPancada, ARREPIO_DA_PANCADA, arrepioDaPancada, caixaDaSeda, FORCA_DA_PANCADA, FUNDO_DA_PANCADA, MEIA_FITA, TORCAO_DA_PANCADA, ESCALA_MINIMA_DA_SALA, estudioDaLuz, FPS_DA_SALA, FPS_SEM_OLHAR,
  fpsDaSala, luzDaSala, MAXIMO_DE_PIXEIS_DA_SALA, medirFotograma, novaPancada, novoRitmo, PALETA_NEUTRA, PANCADA_MAXIMA,
  PASSO_DA_COR, passoDaPancada, passoNoTempo, ESPERA_DO_REFRAO_MS, letraDoTitulo, paletaDaSala, paraOShader,
  rolarDoPalco, tamanhoDaSala,
  BALANCO_DA_VOZ, CETIM_DOS_PRATOS, FLUXO_LIVRE, FLUXO_POR_TEMPO, novasReacoes, passoDasReacoes, passoDoTempo, reacoesEmRepouso,
  RESPIRA_MAXIMA, RESPIRA_MINIMA, type Ouvido,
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
const SECCOES = ler('src/desktop/SeccoesDaHome.web.tsx');
const CAPAS = ler('src/desktop/CapasDaHome.web.tsx');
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
  while (falta > 0.002) { falta *= 1 - passoNoTempo(PASSO_DA_COR, 1 / FPS_DA_SALA); fotogramas++; }
  assert.ok(fotogramas / FPS_DA_SALA > 1, `${(fotogramas / FPS_DA_SALA).toFixed(2)} s`);
});
caso('a 30 e a 60 fps a cor demora o mesmo (o passo conta pelo tempo)', () => {
  const demora = (fps: number) => { let falta = 1, n = 0; while (falta > 0.002) { falta *= 1 - passoNoTempo(PASSO_DA_COR, 1 / fps); n++; } return n / fps; };
  assert.ok(Math.abs(demora(FPS_SEM_OLHAR) - demora(FPS_DA_SALA)) < 0.05, `${demora(FPS_SEM_OLHAR)} ${demora(FPS_DA_SALA)}`);
});

console.log('\na sala: a Seda e a batida (19/12)');
caso('o shader é o Cetim da maquete aprovada: a fita larga, o brilho espalhado e sem estúdio de caixas', () => {
  // A câmara em (0,0,6) e a fita em (1.95,.6,-1.7): no referencial da fita, o raio parte daqui.
  assert.match(SALA, /vec3 ro=vec3\(-1\.95,-\.6,7\.7\)/);
  assert.match(SALA, /ro\.xy\*=rot\(-\.42\);rd\.xy\*=rot\(-\.42\);/);
  assert.match(SALA, /for\(int i=-4;i<=4;i\+\+\)\{float f=float\(i\)\/4\.;float w=exp\(-f\*f\*2\.\);s\+=estudio/);
  // As tiras de luz de arestas duras eram as "manchas brancas".
  assert.doesNotMatch(SALA, /caixa\(vec2/);
  // O pow de uma base negativa não está definido no GLSL: os quadrados vão por q2.
  assert.doesNotMatch(SALA, /pow\(\(/);
});
caso('a batida só dobra a seda: a pancada entra na forma, nunca no brilho', () => {
  const fs = SALA.slice(SALA.indexOf('const FS = `'), SALA.indexOf('`;', SALA.indexOf('const FS = `')));
  // A pancada só se lê dentro de dobrar(), a forma da seda; fora dela nenhuma cor a vê.
  const local = fs.slice(fs.indexOf('vec3 dobrar(vec3 p){'), fs.indexOf('float mapa('));
  assert.match(local, /float t=uFluxo,b=uPancada\.x,a=uPancada\.y,r=uReacoes\.x;/);
  // A pancada e as reações de 21/12 (a respiração, os pratos, a voz) só entram na forma.
  const resto = fs.replace(local, '').replace('uniform vec2 uPancada;', '').replace(/uniform float uFluxo;uniform vec4 uReacoes;/, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(resto, /uPancada|uReacoes|uFluxo/);
  const comB = local.split('\n').filter((l) => /\b[abr]\b|uReacoes/.test(l) && !/^\s*float t=/.test(l) && !/^\s*\/\//.test(l));
  assert.ok(comB.length >= 5);
  for (const l of comB) assert.match(l, /p\.(z|y|yz)/, `uma reação fora da forma: ${l.trim()}`);
  // As ondas de 19/12 saíram: nenhuma conta que viaje pela fita.
  assert.doesNotMatch(SALA, /uOnda|juntarOnda|ondasParaOShader/);
});

// Um bombo como o detetor o dá: sobe num instante e cai em 85 ms (`beat.web.ts`), e a seda
// lê-o no fotograma. Devolve a pancada fotograma a fotograma.
function pancadaDeBombos(fps: number, bombosS: number[], duracaoS: number, forca = 1): number[] {
  const p = novaPancada();
  const fora: number[] = [];
  for (let f = 1; f <= Math.round(duracaoS * fps); f++) {
    const t = f / fps;
    let batida = 0;
    for (const b of bombosS) if (t >= b) batida = Math.max(batida, forca * Math.exp(-(t - b) / 0.085));
    if (batida < 0.055) batida = 0;
    fora.push(passoDaPancada(p, alvoDaPancada(batida, 1), 1 / fps));
  }
  return fora;
}
caso('a pancada chega já, mas nunca de um fotograma para o outro (o "muda num frame")', () => {
  const q = pancadaDeBombos(60, [0], 1.2);
  const pico = Math.max(...q);
  const quando = q.indexOf(pico) / 60;
  assert.ok(pico > 0.9 && pico <= PANCADA_MAXIMA, `pico ${pico}`);
  // Já: o pico chega em ~0,1 s (as ondas chegavam ao meio do ecrã 1 s depois do bombo).
  assert.ok(quando > 0.05 && quando < 0.15, `pico aos ${quando} s`);
  // Sem salto: o primeiro fotograma é um começo, e nenhum passo leva mais de um terço.
  assert.ok(q[0]! / pico < 0.25, `1.º fotograma ${(100 * q[0]! / pico).toFixed(0)} %`);
  let maior = 0;
  for (let i = 1; i < q.length; i++) maior = Math.max(maior, Math.abs(q[i]! - q[i - 1]!));
  assert.ok(maior / pico < 0.34, `${(100 * maior / pico).toFixed(0)} % num fotograma`);
  // E assenta: meio segundo depois do bombo a seda está quase na forma dela, e no fim em repouso exato.
  assert.ok(q[Math.round(0.5 * 60)]! < 0.1 * pico);
  assert.equal(q[q.length - 1], 0);
});
caso('a 30, a 60 e a 144 fps a pancada é a mesma (a mola conta pelo tempo)', () => {
  const pico = (fps: number) => Math.max(...pancadaDeBombos(fps, [0], 0.6));
  for (const fps of [FPS_SEM_OLHAR, 144]) assert.ok(Math.abs(pico(fps) - pico(FPS_DA_SALA)) / pico(FPS_DA_SALA) < 0.15, `${fps} fps: ${pico(fps)}`);
});
caso('um engasgo logo a seguir a um bombo não leva a seda ao teto num salto', () => {
  const normal = Math.max(...pancadaDeBombos(FPS_SEM_OLHAR, [0], 0.6));
  const p = novaPancada();
  // O bombo acaba de bater e o fotograma seguinte chega 100 ms depois, com a batida ainda alta.
  const depois = passoDaPancada(p, alvoDaPancada(0.95, 1), 0.1);
  assert.ok(depois <= normal, `${depois} > ${normal}`);
  assert.ok(depois < PANCADA_MAXIMA);
  // A 1 fps (a janela tapada), a cada fotograma com um bombo a pancada não se vai somando.
  const lenta = novaPancada();
  let maior = 0;
  for (let i = 0; i < 20; i++) maior = Math.max(maior, passoDaPancada(lenta, alvoDaPancada(1, 1), 1));
  assert.ok(maior <= normal, `a 1 fps chegou a ${maior}`);
});
caso('bombos colados não passam do teto, e a 175 BPM cada bombo ainda se lê', () => {
  const colados = pancadaDeBombos(60, [0, 0.072, 0.6, 0.672], 1.5);
  assert.ok(Math.max(...colados) <= PANCADA_MAXIMA);
  // A 175 BPM (343 ms entre bombos), entre dois bombos a seda desce a menos de metade do pico.
  const bombos = Array.from({ length: 8 }, (_, i) => i * (60 / 175));
  const q = pancadaDeBombos(60, bombos, 8 * (60 / 175));
  const pico = Math.max(...q.slice(60));
  const vale = Math.min(...q.slice(Math.round(4 * (60 / 175) * 60) - 3, Math.round(4 * (60 / 175) * 60) + 1));
  assert.ok(vale < 0.5 * pico, `vale ${vale} pico ${pico}`);
});
caso('a força: os graves pesam, um bombo nunca some, e sem batida não há pancada', () => {
  assert.equal(alvoDaPancada(0, 1), 0);
  assert.ok(Math.abs(alvoDaPancada(1, 1) - 1) < 1e-9);
  assert.ok(Math.abs(alvoDaPancada(1, 0) - 0.6) < 1e-9);
  assert.ok(alvoDaPancada(0.82, 0) > 0.45);
  const p = novaPancada();
  for (let i = 0; i < 200; i++) assert.equal(passoDaPancada(p, 0, 1 / 60), 0);
});
caso('o arrepio dos agudos só vem com a pancada, como as riscas da capa só vêm com a batida', () => {
  assert.equal(arrepioDaPancada(0, 1), 0);
  assert.ok(Math.abs(arrepioDaPancada(1, 0.5) - 0.5) < 1e-9);
  assert.ok(arrepioDaPancada(9, 9) <= PANCADA_MAXIMA);
});
caso('a pancada mexe na fita com o peso das ondas de antes, não com um safanão (21/12)', () => {
  // O João, na 9.0.2: "o efeito da seda ficou demasiado forte, antes estava bem".
  assert.ok(FORCA_DA_PANCADA <= 0.5, 'a menos de metade da de 20/12');
  // No teto, o fundo a mais não passa do pico de uma onda de antes (0,17 a ~0,7 da força, só num bocado da fita).
  assert.ok(FUNDO_DA_PANCADA * PANCADA_MAXIMA <= 0.17 * 0.75, `fundo no teto ${FUNDO_DA_PANCADA * PANCADA_MAXIMA}`);
  assert.ok(TORCAO_DA_PANCADA * PANCADA_MAXIMA <= 0.26 * 0.75, `torção no teto ${TORCAO_DA_PANCADA * PANCADA_MAXIMA}`);
  // O shader usa as mesmas medidas que a caixa.
  assert.match(SALA, /p\.z-=\(\.35\*r\+\$\{FUNDO_DA_PANCADA\.toFixed\(4\)\}\*b\)/);
  assert.match(SALA, /\$\{TORCAO_DA_PANCADA\.toFixed\(4\)\}\*b\*sin/);
  assert.match(SALA, /\$\{ARREPIO_DA_PANCADA\.toFixed\(4\)\}\*a\*sin/);
});
caso('a batida é a da música que toca: só a tocar, a andar e com o som do motor (sem pedir o ecrã)', () => {
  assert.match(SALA, /const querBatida = !parado && usePlayer\.getState\(\)\.isPlaying && comSomDoMotor\(\);/);
  assert.match(SALA, /const comSomDoMotor = \(\) => typeof \(window as any\)\.__duotoneMotor\?\.fluxoDoSom === 'function';/);
  assert.match(SALA, /if \(querBatida && !captura\) captura = pedirCaptura\(\);/);
  assert.match(SALA, /else if \(!querBatida\) largar\(\);/);
  // O mesmo que a capa do Now Playing lê, a cada fotograma.
  assert.match(SALA, /if \(captura\) \{\n\s+batida = captura\.batida\(agora\); graves = captura\.nivel\(\); agudos = captura\.agudos\(\);/);
  assert.match(SALA, /const b = parado \? 0 : passoDaPancada\(pancada, alvoDaPancada\(batida, graves\), dt\);/);
  assert.match(SALA, /gl\.uniform2f\(u\.uPancada, b, arrepioDaPancada\(b, agudos\)\);/);
  // Ao desmontar, e com a janela escondida, o detetor sai.
  assert.match(SALA, /const pararCiclo = \(\) => \{\s+cancelAnimationFrame\(raf\);[\s\S]*?largar\(\);/);
  assert.match(SALA, /if \(document\.hidden\) pararCiclo\(\);/);
  // Parada, a pancada sai.
  assert.match(SALA, /if \(parado\) \{ pancada\.x = 0; pancada\.v = 0; reacoesEmRepouso\(reacoes\); \}/);
});

console.log('\na Seda ouve mais (21/12, o João: "faz estes")');
// Um fotograma a 60 fps com o que se ouve; devolve as reações.
function ouvir(segundos: number, ouvido: (t: number) => Ouvido | null, r = novasReacoes()) {
  for (let f = 1; f <= Math.round(segundos * 60); f++) passoDasReacoes(r, ouvido(f / 60), 1 / 60);
  return r;
}
const som = (o: Partial<Ouvido> = {}): Ouvido => ({ volume: 0.2, medios: 0.3, agudos: 0, bpm: null, ataqueMs: null, ...o });
caso('sem música, a Seda de sempre: respira a 1, sem voz nem pratos, e anda ao ritmo de antes', () => {
  const r = ouvir(5, () => null);
  assert.ok(Math.abs(r.respira - 1) < 1e-3 && r.voz < 1e-3 && r.pratos < 1e-3);
  assert.ok(Math.abs(r.fluxo - (4 + 5 * FLUXO_LIVRE)) < 1e-6, 'o andar de sempre (era uT*.2)');
  const parada = ouvir(2, () => som({ volume: 0.3, agudos: 1, medios: 0.8 }));
  reacoesEmRepouso(parada);
  assert.ok(parada.respira === 1 && parada.voz === 0 && parada.pratos === 0);
});
caso('a Respiração: alta na parte alta, baixa na calma, relativa à música e não ao botão', () => {
  const r = ouvir(20, () => som({ volume: 0.3 }));
  assert.ok(r.respira > 1.2, `parte alta ${r.respira}`);
  ouvir(6, () => som({ volume: 0.06 }), r);
  assert.ok(r.respira < 0.95, `parte calma ${r.respira}`);
  // A mesma música mais baixa (o volume do motor já é desfeito no detetor, mas uma música gravada baixo também) respira igual.
  const baixa = ouvir(20, () => som({ volume: 0.03 }));
  assert.ok(Math.abs(baixa.respira - ouvir(20, () => som({ volume: 0.3 })).respira) < 0.02);
  for (const v of [0, 0.5, 9]) { const x = ouvir(3, () => som({ volume: v })); assert.ok(x.respira >= RESPIRA_MINIMA - 1e-9 && x.respira <= RESPIRA_MAXIMA + 1e-9); }
});
caso('o Balanço: sobe quando os médios sobem (a voz entra), assenta quando calam, e a fase só anda com voz', () => {
  const r = ouvir(8, () => som({ medios: 0.2 }));
  ouvir(4, () => som({ medios: 0.6 }), r);
  assert.ok(r.voz > 0.8, `com voz ${r.voz}`);
  const fase = r.vozFase;
  ouvir(4, () => som({ medios: 0.2 }), r);
  assert.ok(r.voz < 0.1, `sem voz ${r.voz}`);
  const parada = r.vozFase;
  ouvir(3, () => som({ medios: 0.2 }), r);
  assert.ok(parada > fase && r.vozFase - parada < 0.1, 'calada, o balanço não anda');
  // Médios sempre iguais (um zumbido) não levantam a fita.
  assert.ok(ouvir(10, () => som({ medios: 0.5 })).voz < 0.05);
});
caso('o Cetim: os pratos tremem enquanto há agudos, e assentam sem eles', () => {
  const r = ouvir(2, () => som({ agudos: 0.8 }));
  assert.ok(r.pratos > 0.75);
  ouvir(3, () => som({ agudos: 0 }), r);
  assert.ok(r.pratos < 0.02);
});
caso('o Passo: com o andamento, a fita avança aos passos, um por tempo, e acerta-se nos bombos', () => {
  // 120 BPM: um tempo a cada 0,5 s. Em 8 s são 16 tempos, e a fita avança 16 passos.
  const bombos = (t: number) => Math.floor(t * 2) * 500;
  const r = ouvir(8, (t) => som({ volume: 0.2, bpm: 120, ataqueMs: bombos(t) }), novasReacoes(0));
  const esperado = 16 * FLUXO_POR_TEMPO * r.respira;
  assert.ok(Math.abs(r.fluxo - esperado) < 0.15 * esperado, `avançou ${r.fluxo}, esperado ~${esperado}`);
  // Dentro de um tempo: anda no começo e pára antes do fim.
  assert.ok(passoDoTempo(0.3) - passoDoTempo(0) > 0.8 && passoDoTempo(0.9) - passoDoTempo(0.6) === 0);
  assert.equal(passoDoTempo(3), 3);
  // Um bombo fora de fase puxa a fase para o tempo mais perto.
  const fora = novasReacoes(0); fora.fase = 4.1;
  passoDasReacoes(fora, som({ bpm: 120, ataqueMs: 1 }), 0);
  assert.ok(Math.abs(fora.fase - 4.05) < 1e-9);
  // Um bombo solto no contratempo não mexe; três seguidos longe de um tempo mudam a fase de vez.
  const solta = novasReacoes(0); solta.fase = 2.5;
  passoDasReacoes(solta, som({ bpm: 120, ataqueMs: 1 }), 0);
  assert.equal(solta.fase, 2.5);
  // A fita arranca a meio tempo dos bombos: em poucos tempos os bombos caem no começo de um passo.
  const desencontrada = novasReacoes(0); desencontrada.fase = 0.45;
  ouvir(4, (t) => som({ bpm: 120, ataqueMs: Math.floor(t * 2) * 500 }), desencontrada);
  const erro = Math.abs(Math.round(desencontrada.fase) - desencontrada.fase);
  assert.ok(erro < 0.05, `ainda desencontrada: ${desencontrada.fase}`);
  // Sem andamento, o andar de sempre.
  assert.ok(Math.abs(ouvir(4, () => som()).fluxo - (4 + 4 * FLUXO_LIVRE)) < 1e-6);
});
caso('a caixa envolve a fita também com a respiração, a voz e os pratos no máximo', () => {
  const [, y0, z0] = caixaDaSeda(0);
  const [, y, z] = caixaDaSeda(PANCADA_MAXIMA, { respira: RESPIRA_MAXIMA, voz: 1, pratos: 1 });
  assert.ok(y >= y0 + ARREPIO_DA_PANCADA * PANCADA_MAXIMA + BALANCO_DA_VOZ + CETIM_DOS_PRATOS + 0.22 * (RESPIRA_MAXIMA - 1) - 1e-9);
  assert.ok(z >= z0 + FUNDO_DA_PANCADA * PANCADA_MAXIMA + 0.35 * (RESPIRA_MAXIMA - 1) - 1e-9);
  assert.deepEqual(caixaDaSeda(0, { respira: 1, voz: 0, pratos: 0 }), caixaDaSeda(0));
  assert.match(SALA, /gl\.uniform3fv\(u\.uCaixa, caixaDaSeda\(b, reacoes\)\);/);
});
caso('o detetor dá os médios e o volume da música; a Seda lê-os depois do nivel() e passa-os ao shader', () => {
  const BEAT = ler('src/desktop/glitch/beat.web.ts');
  assert.match(BEAT, /medios: \(\) => energiaMedia,/);
  assert.match(BEAT, /volume: \(\) => rmsDaMusica,/);
  assert.match(BEAT, /medios: \(\) => viva\(p\)\.medios\(\),/);
  assert.match(SALA, /graves = captura\.nivel\(\);[\s\S]{0,400}captura\.medios\(\)/);
  assert.match(SALA, /if \(!parado\) passoDasReacoes\(reacoes, ouvido, dt\);/);
  assert.match(SALA, /gl\.uniform4f\(u\.uReacoes, reacoes\.respira, reacoes\.pratos, reacoes\.voz, reacoes\.vozFase\);/);
  // O andamento só se pede com um ataque novo, não a cada fotograma.
  assert.match(SALA, /if \(ataque && ataque\.ms !== andamentoDoAtaque\.ms\) andamentoDoAtaque = /);
});

console.log('\na sala: o custo');
// 19/12, o João: "queria q estivesse a 60 fps", "meio serrilhado" e "que nao esteja a trabalhar quando fora do Home page".
caso('60 fps a olhar, 30 sem foco ou com a seda quase tapada pelo véu', () => {
  assert.equal(FPS_DA_SALA, 60);
  assert.equal(fpsDaSala(true, 0), 60);
  assert.equal(fpsDaSala(false, 0), 30);
  assert.equal(fpsDaSala(true, 1), 30);
  assert.equal(fpsDaSala(true, 0.5), 60);
  assert.match(SALA, /const fps = fpsDaSala\(document\.hasFocus\(\), useSalaDoPalco\.getState\(\)\.veu\);/);
});
caso('a tela nos píxeis do ecrã (o navegador já não a estica), até ~1920×1080', () => {
  assert.deepEqual(tamanhoDaSala(1914, 1032, 1, 1), { w: 1914, h: 1032 });
  // O Windows a 125 %: os píxeis do ecrã, não os CSS.
  assert.deepEqual(tamanhoDaSala(1531, 826, 1.25, 1), { w: 1914, h: 1033 });
  const grande = tamanhoDaSala(2560, 1380, 1.5, 1);
  assert.ok(grande.w * grande.h <= MAXIMO_DE_PIXEIS_DA_SALA * 1.01, `${grande.w}×${grande.h}`);
  assert.ok(Math.abs(grande.w / grande.h - 2560 / 1380) < 0.01);
  assert.deepEqual(tamanhoDaSala(1000, 500, 1, 0.6), { w: 600, h: 300 });
  assert.match(SALA, /tamanhoDaSala\(canvas\.clientWidth, canvas\.clientHeight, dpr, ritmo\.escala\)/);
  assert.doesNotMatch(SALA, /RESOLUCAO_DA_SALA|LARGURA_MAXIMA_DA_SALA/);
});
caso('a escala desce com a placa a falhar o compasso, sobe com folga, e não volta logo ao degrau que falhou', () => {
  const r = novoRitmo();
  const segundo = (intervalo: number) => { let mudou = false; for (let i = 0; i < 60; i++) mudou = medirFotograma(r, intervalo, 1000 / 60, 60) || mudou; return mudou; };
  assert.equal(segundo(16.7), false);
  assert.equal(r.escala, 1);
  // Um ecrã de 144 Hz a desenhar a cada três fotogramas não é uma falha.
  const r144 = novoRitmo();
  for (let i = 0; i < 600; i++) medirFotograma(r144, 3 * 1000 / 144, 1000 / 144, 60);
  assert.equal(r144.escala, 1);
  assert.equal(segundo(33.4), true);
  assert.equal(r.escala, 0.9);
  for (let i = 0; i < 10; i++) segundo(33.4);
  assert.equal(r.escala, ESCALA_MINIMA_DA_SALA);
  // Com folga sobe, mas o degrau que falhou (0,7 -> 0,6) espera um minuto.
  for (let i = 0; i < 20; i++) segundo(16.7);
  assert.equal(r.escala, ESCALA_MINIMA_DA_SALA);
  for (let i = 0; i < 60; i++) segundo(16.7);
  assert.ok(r.escala > ESCALA_MINIMA_DA_SALA);
  // Uma paragem (outra janela, o lixo do navegador) não conta.
  const r2 = novoRitmo();
  for (let i = 0; i < 300; i++) medirFotograma(r2, 900, 1000 / 60, 60);
  assert.equal(r2.escala, 1);
  assert.match(SALA, /if \(ultimo && !parado && medirFotograma\(ritmo, agora - ultimo, periodo, fps\)\) medir\(\);/);
});
caso('os píxeis do fundo não procuram a fita: a caixa envolve-a, também com a pancada', () => {
  const [x, y, z] = caixaDaSeda(0);
  assert.ok(x >= MEIA_FITA && y >= 0.62 + 0.22 && z >= 0.62 + 0.35);
  // A ponta da fita fora do ecrã (19/12): com 6 via-se a acabar à esquerda numa janela larga.
  assert.ok(MEIA_FITA >= 10, 'abaixo de 10 as pontas entram no ecrã numa janela larga');
  assert.match(SALA, /caixa3\(dobrar\(p\),vec3\(\$\{MEIA_FITA\.toFixed\(1\)\},LW,\.01\)\)/, 'o shader usa o mesmo comprimento que a caixa');
  // A pancada funda as pregas e arrepia a fita (FUNDO e ARREPIO por unidade): a caixa cresce com elas.
  const [, y2, z2] = caixaDaSeda(1);
  assert.ok(y2 >= y + ARREPIO_DA_PANCADA - 1e-9 && z2 >= z + FUNDO_DA_PANCADA + ARREPIO_DA_PANCADA - 1e-9);
  // Acima do teto não cresce mais (a pancada nunca passa dele).
  assert.deepEqual(caixaDaSeda(99), caixaDaSeda(PANCADA_MAXIMA));
  assert.match(SALA, /if\(tE<tS\)\{/);
  assert.match(SALA, /const float ESC=\.6;/);
});
caso('o estúdio roda com a luz: a matriz é uma rotação (não estica o brilho)', () => {
  const m = estudioDaLuz(luzDaSala(37.2));
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(Math.hypot(m[i * 3]!, m[i * 3 + 1]!, m[i * 3 + 2]!) - 1) < 1e-6);
  assert.ok(Math.abs(m[0]! * m[3]! + m[1]! * m[4]! + m[2]! * m[5]!) < 1e-6);
});
caso('a borda na cor viva da capa, sem o arco-íris, e nunca mais fina do que um píxel', () => {
  assert.doesNotMatch(SALA, /vec3\(0\.,\.33,\.67\)/);
  assert.match(SALA, /return mix\(c,mix\(uC1\*brilho,vec3\(1\.\),\.18\)/);
  assert.match(SALA, /float w=max\(\.016,1\.5\*px\);/);
});
caso('sem o rato: a seda não o segue (as capas com o rato continuam a pintar a sala)', () => {
  assert.doesNotMatch(SALA, /pointermove|uRatoOn|uRato\b/);
  assert.match(SALA, /gl\.uniformMatrix3fv\(u\.uEstudio, false, estudioDaLuz\(luzDaSala\(tela\.tempo\)\)\);/);
});
caso('a sair da Home fica parada no último fotograma, e o detetor sai logo', () => {
  assert.match(SALA, /ativarSeda\.current\?\.\(!aApagar\)/);
  assert.match(SALA, /if \(!ativa\) \{ cancelarArranque\(\); parar\?\.\(\); parar = undefined; return; \}/);
});
caso('com o Reduce Motion do Windows fica parada, e só se redesenha quando a cor ou o tamanho mudam', () => {
  assert.match(SALA, /prefers-reduced-motion: reduce/);
  assert.match(SALA, /if \(parado && !mudou && !precisa\) return;/);
  assert.match(SALA, /if \(!parado\) tela\.tempo \+= dt;/);
});
caso('"Home background: Still" para a sala ao vivo, sem refazer o WebGL; Moving de origem', () => {
  // A opção lê-se a cada fotograma (as Definições mudam-na ao vivo), e não é dependência do efeito.
  assert.match(SALA, /const estaParada = \(\) => reduzido \|\| useSalaDoPalco\.getState\(\)\.parada;/);
  assert.match(SALA, /const agoraParada = estaParada\(\);\n\s+\/\/ .*\n\s+if \(agoraParada !== parado\) \{ parado = agoraParada; precisa = true; if \(parado\) \{ pancada\.x = 0; pancada\.v = 0; reacoesEmRepouso\(reacoes\); \} \}/);
  // Parada, a luz fica onde está: o tempo não anda.
  assert.match(SALA, /\/\/ Parada, a luz fica onde está \(o tempo não anda\)\.\n\s+if \(!parado\) tela\.tempo \+= dt;/);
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
caso('ao desmontar retém apenas o contexto pronto, e sem WebGL fica um degradê com as mesmas cores', () => {
  assert.match(SALA, /tela\.canvas\.remove\(\);\s+if \(tela\.uniformes && !tela\.gl\.isContextLost\(\) && !telasEmRepouso\.has\(onde\)\) \{\s+telasEmRepouso\.set\(onde, tela\);/);
  assert.match(SALA, /gl\.getExtension\('WEBGL_lose_context'\)\?\.loseContext\(\);/);
  assert.match(SALA, /<View style=\{\[styles\.salaSemGl/);
  assert.match(SALA, /if \(!gl\) return null;/);
});
// 10/12, o João: voltar do Now Playing para o Discover deixava o fundo preto uns segundos.
caso('ao voltar não fica preto: o degradê por baixo até ao primeiro fotograma, sem prender a página a compilar', () => {
  assert.doesNotMatch(SALA, /\{semGl\n\s+\? <View/, 'o degradê já não é só sem WebGL');
  assert.match(SALA, /canvas\.setAttribute\('data-espera', ''\)/);
  assert.match(SALA, /if \(desenhou && !visivel\) mostrar\(\);/);
  assert.match(SALA, /getExtension\('KHR_parallel_shader_compile'\)/);
  assert.match(SALA, /if \(paralelo && !gl\.getProgramParameter\(programa, paralelo\.COMPLETION_STATUS_KHR\)\) return;/);
  assert.doesNotMatch(SALA, /COMPILE_STATUS/, 'perguntar pelo estado de cada shader prendia a página');
  assert.match(SALA, /paleta: \[\.\.\.\(ultimaCor \?\? alvo\)\]/, 'a cor começa na última desenhada');
  assert.match(CASCA, /\[data-dt~="sala-tela"\] > canvas\[data-espera\]\{ opacity: 0; \}/);
});
caso('a Home usa o scroll guardado antes de pintar, mesmo enquanto o rolo ainda está a restaurar', () => {
  assert.equal(rolarDoPalco(420).veu, 1);
  const rolar = PALCO.slice(PALCO.indexOf('export function useRolarDoPalco('), PALCO.indexOf('export function useFaixasPorId('));
  assert.match(rolar, /useLayoutEffect\(\(\) =>/);
  assert.match(rolar, /aplicar\(ultimaPosicao\.current \?\? posicaoGuardadaDoScroll\('home'\)\);/);
  assert.doesNotMatch(rolar, /setState\(\{ veu: 0 \}\)/, 'sair não clareia o último fotograma');
});
caso('o degradê e a Seda partilham o véu e a tela preparada volta logo no primeiro fotograma', () => {
  assert.match(SALA, /useLayoutEffect\([\s\S]*aplicar\(useSalaDoPalco\.getState\(\)\.veu\)/);
  assert.match(SALA, /<div ref=\{destino\}[^>]*\/>\s*<div ref=\{escurecimento\}/);
  assert.doesNotMatch(SALA, /uVeu/);
  assert.match(SALA, /if \(tela\) \{ ligar\(\); return; \}[\s\S]*requestIdleCallback\(arrancar/);
  assert.match(SALA, /gl\.drawArrays[\s\S]*?if \(retoma && !visivel\) mostrar\(\);/);
  assert.match(CASCA, /\[data-dt~="sala-tela"\] > canvas\[data-retoma\]\{ transition: none; \}/);
});
caso('voltar durante a saída inverte a transição da sala', () => {
  assert.match(CASCA, /\[data-dt~="sala-do-palco"\]\{ opacity: 1; transition: opacity 450ms/);
  assert.match(CASCA, /\[data-dt~="sala-do-palco"\]\[data-dt~="a-apagar"\]\{ opacity: 0; transition-duration: 420ms;/);
});
caso('voltar à Home reutiliza as prateleiras e evita recalcular o layout para reiniciar a animação', () => {
  // 20/12: o display:none do <Activity> deitava o layout fora (85 ms ao voltar); o
  // content-visibility guarda-o, e os efeitos que só valem à vista leem a visibilidade.
  assert.doesNotMatch(NAVEGADOR, /<Activity\b/);
  assert.match(NAVEGADOR, /\{\.\.\.\(naHome \? \{\} : marcar\('home-fora'\)\)\}>\s*<VisibilidadeDaHome\.Provider value=\{naHome\}>[\s\S]*?<HomeRetida /);
  assert.match(CASCA, /\[data-dt~="home-fora"\]\{ content-visibility: hidden; \}/);
  assert.doesNotMatch(CASCA, /\[data-dt~="home-fora"\][^}]*display:\s*none/);
  assert.match(PAGINA, /const visivel = useContext\(VisibilidadeDaHome\);\s*useRatoNasCapas\(raiz, faixaDoId, visivel\);\s*useRolarDoPalco\(raiz, cheio, visivel\);\s*useVistaDasSeccoes\(raiz, chaveDasSeccoes, visivel\);/);
  assert.equal((PAGINA.match(/raiz\.current\?\.closest\('\[data-dt~="home-fora"\]'\)/g) ?? []).length, 2, 'a Home escondida não apanha o Ctrl F nem a pesquisa da paleta');
  assert.match(NAVEGADOR, /else if \(descartarHome\) setHomeMontada\(false\);/);
  assert.match(PAGINA, /const podeReter = !query && !menuDaMist && !menuDoArtista && !menuDoDisco;/);
  const transicao = ler('src/desktop/TransicaoDePagina.web.tsx');
  assert.doesNotMatch(transicao, /offsetHeight|getBoundingClientRect/);
  assert.match(transicao, /toggleAttribute\('data-entrada-alternada'\)/);
});
caso('só com a Home (ou o Discover, 9/12) à frente: na janela com "Whole window", fora do Now Playing, e apaga-se como as outras cores', () => {
  assert.match(NAVEGADOR, /const salaDaHome = useSaida\(corDoLeitor === 'janela' && \(route\.name === 'search' \|\| route\.name === 'discover'\) && !leitorAberto, SAIDA_DO_LEITOR_MS\);/);
  assert.match(NAVEGADOR, /\{salaMontada && <SalaDoPalco onde="janela" aApagar=\{salaApaga\} \/>\}/);
  assert.match(NAVEGADOR, /<HomeRetida navigate=\{navigate\} salaNaPagina=\{corDoLeitor !== 'janela'\}/);
  assert.match(PAGINA, /return salaNaPagina \? <SalaDoPalco onde="pagina" aApagar=\{!visivel\} \/> : null;/);
});

console.log('\no palco');
caso('o topo preso: All · Your 2026 · Mixes · New (em abas desde 19/12) e a pesquisa com o Ctrl F', () => {
  assert.match(PALCO, /\{ id: 'tudo', rotulo: 'All' \},[\s\S]*`Your \$\{ano\}`[\s\S]*\{ id: 'misturas', rotulo: 'Mixes' \},\n\s+\{ id: 'novo', rotulo: 'New' \},/);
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
caso('a capa fica parada com o rato (15/12, o João), e o palco sem transformar com o Reduce Motion', () => {
  assert.doesNotMatch(PALCO, /pointermove|rotateY|perspective\(/);
  assert.doesNotMatch(CASCA, /palco-capa/);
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
caso('a primeira linha é o "Made for you today": uma Daily mix por modo (F3), o Discover daily e os lançamentos novos', () => {
  assert.match(PALCO, /if \(misturaDoDia\.length && modos\.length >= 2\) \{/);
  assert.match(PALCO, /capaPropria=\{<CapaDoModoDoPc modo=\{m\} numero=\{i \+ 1\} lado=\{lado\} \/>\}/);
  assert.match(PALCO, /aoTocar=\{\(\) => tocar\(m\.faixas, `Daily mix \$\{i \+ 1\}`\)\}/);
  assert.match(PALCO, /rotulo="Daily mix" nome="Your Daily mix"/, 'com um modo só, a Daily mix de sempre');
  assert.match(PALCO, /rotulo="New every day" nome="Discover daily"/);
  assert.match(PALCO, /capaPropria=\{<CapaDoDescobrirDoPc quantas=\{descobrir\.length\} lado=\{lado\} \/>\}/);
  assert.match(PALCO, /etiqueta=\{novo \? \(l\.tipo === 'EP' \? 'NEW EP' : `NEW \$\{l\.tipo\.toUpperCase\(\)\}`\) : undefined\}/);
  assert.match(PALCO, /lancamentos\.slice\(0, LANCAMENTOS_NA_LINHA\)/);
  assert.match(CAPAS, /backgroundColor: corDoNome\(modo\.artistas\[0\] \?\? `Daily mix \$\{numero\}`\)/, 'a risca na cor do artista (a maquete)');
  assert.match(CAPAS, /import \{ corDoNomeNoPc as corDoNome \} from '\.\.\/lib\/capasDaHome';/, 'sem o lilás: o PC não tem roxos');
  assert.ok(!PALETA_DO_PC.includes('#B79CED') && PALETA_DO_PC.length === 5);
  for (const n of ['Future', 'Gunnr', 'Isak', 'Yeat', 'Destroy Lonely', 'Lil Uzi Vert']) assert.ok(PALETA_DO_PC.includes(corDoNomeNoPc(n)), n);
  const i = home.indexOf('<FeitoParaHojeDoPc');
  assert.ok(i > 0 && i < home.indexOf('<VoltarAOuvir />'), 'antes do Jump back in');
});
caso('o meio é a Home com vida: as secções da Home A, pela ordem que aprende (só no All), e nada atrás de um botão', () => {
  assert.match(home, /const NA_PRIMEIRA_LINHA|NA_PRIMEIRA_LINHA\.has\(x\)/);
  assert.match(PAGINA, /const NA_PRIMEIRA_LINHA = new Set<SecaoDaHome>\(\['raros', 'voltar', 'misturaDoDia', 'descobrir', 'lancamentos'\]\);/);
  assert.match(PAGINA, /const DAS_MISTURAS = new Set<SecaoDaHome>\(\['estilos', 'radios', 'decadas'\]\);/);
  assert.match(home, /return tudo && eOrdemDeOrigem\(ordemGuardada\) \? ordenarParaEstaAbertura\(base\) : base;/);
  assert.match(home, /\{doMeio\.map\(\(secao\) => <View key=\{secao\}/);
  assert.doesNotMatch(PAGINA, /outrasPrateleiras|Show fewer shelves|resumoDasOutras/);
  for (const s of ['escolhidas', 'maisComo', 'radios', 'comecar', 'albuns', 'estilos', 'artistas', 'amigos', 'decadas', 'ouvirDeNovo', 'maisTocadas', 'esquecidas']) {
    assert.ok(home.includes(`case '${s}': return`), s);
  }
});
caso('cada secção com a sua forma: S1 com o porquê, More like com a cara, R2, M2, linhas, álbuns e círculos', () => {
  assert.match(home, /prateleira\('escolhidas', 'Picked for today', faixasEscolhidas, \{ porque: \(t\) => porqueDaEscolha\.get\(trackKey\(t\)\) \?\? null \}\)/);
  assert.match(home, /cabecalho: <TituloMaisComoDoPc artista=\{maisComo\.artista\} \/>/);
  assert.match(home, /<MisturasDaHome titulo="Radio"[^>]*forma="radio" misturas=\{radiosAMostrar\}/);
  assert.match(home, /<MisturasDaHome titulo="Your mixes" forma="mistura" misturas=\{asMisturas\}/);
  assert.match(home, /<MisturasDaHome titulo="Decades"[^>]*forma="mistura" misturas=\{decadas\}/);
  assert.match(home, /prateleira\('amigos', "Your friends' favourites", amigosAMostrar, \{ porque: porqueDoAmigo \}\)/);
  assert.match(SECCOES, /\? <CapaDoRadioDoPc artista=\{artista\} vizinhos=\{nomes\.slice\(0, 2\)\} lado=\{LADO\} \/>\n\s+: <CapaDaMisturaDoPc capa=\{capa\} nome=\{m\.nome\} lado=\{LADO\} \/>/);
  assert.match(UI, /\{porque \? <Text numberOfLines=\{1\} style=\{ui\.shelfCardPorque\}>\{porque\(t\) \?\? ' '\}<\/Text> : null\}/);
  assert.match(UI, /\{cabecalho \?\? <>/);
});
caso('o que está no Picked for today sai dos amigos, e o rádio do artista do More like sai dos rádios', () => {
  assert.match(home, /const amigosAMostrar = useMemo\(\(\) => amigos\.filter\(\(t\) => !porqueDaEscolha\.has\(trackKey\(t\)\)\)/);
  assert.match(home, /radios\.filter\(\(m\) => m\.id !== `radio:\$\{chaveDeArtista\(maisComo\.artista\)\}`\)/);
  assert.match(home, /const asMisturas = useMemo\(\(\) => intercalar\(\[estilos, generos, playlists\]\)/);
  assert.deepEqual(intercalar([['e1', 'e2', 'e3'], ['g1'], ['p1', 'p2']]), ['e1', 'g1', 'p1', 'e2', 'p2', 'e3']);
  const amigo = (nomes: string[]) => ({ nomes } as never);
  assert.equal(porqueDoAmigo(amigo(['Rita'])), 'Loved by Rita');
  assert.equal(porqueDoAmigo(amigo(['Rita', 'Tomás', 'Inês'])), 'Loved by Rita +2');
  assert.equal(porqueDoAmigo(amigo([])), null);
});
caso('o contador aprende no PC: as secções que se veem contam, e os álbuns e os artistas contam o toque', () => {
  assert.match(home, /const chaveDasSeccoes = doMeio\.map\(\(x\) => `\$\{x\}\$\{temConteudo\[x\] \? 1 : 0\}`\)\.join\(\);/);
  assert.match(home, /useVistaDasSeccoes\(raiz, chaveDasSeccoes, visivel\);/, 'só conta o que se vê com a Home à frente');
  assert.match(home, /dataSet: temConteudo\[secao\] \? \{ secao \} : \{\}/);
  assert.match(SECCOES, /if \(secao\) marcarVista\(secao as SecaoDaHome\);/);
  assert.match(home, /contar\('albuns', 'tocadas'\);/);
  assert.match(home, /contar\('artistas', 'tocadas'\); navigate\(\{ name: 'artist', value: a\.nome \}\);/);
  assert.match(ler('App.tsx'), /const pararContador = iniciarContadorDasSeccoes\(userId\);/, 'o PC partilha o App.tsx');
});
caso('as músicas das secções novas pintam a sala e tocam o refrão como as outras', () => {
  assert.match(home, /faixasEscolhidas, maisComo\?\.faixas \?\? SEM_FAIXAS, comecar\]\);/);
  assert.match(SECCOES, /dataSet: \{ \.\.\.marcar\('cartao'\)\.dataSet, \.\.\.faixaDoRato\(t\) \}/);
});
caso('o Heavy rotation é um top: o lugar de cada uma em grande, em contorno, por trás da capa', () => {
  assert.match(home, /prateleira\('maisTocadas', 'Heavy rotation', maisTocadas, \{ numeros: true \}\)/);
  assert.match(UI, /\{numeros \? <Text aria-hidden style=\{ui\.numeroDoTop\}>\{i \+ 1\}<\/Text> : null\}/);
  assert.match(UI, /numeroDoTop: \{[^}]*color: 'transparent',\n\s+WebkitTextStroke: '1\.5px rgba\(233,234,238,\.55\)'/);
});

console.log('\no rato nas capas');
caso('passar pinta a sala; parado 0,9 s toca o refrão; sair cala o que o rato começou', () => {
  assert.equal(ESPERA_DO_REFRAO_MS, 900);
  assert.match(PALCO, /useSalaDoPalco\.setState\(\{ foco: \{ capa, faixa: comRefrao \} \}\);/);
  assert.match(PALCO, /espera = setTimeout\(\(\) => \{[\s\S]{0,160}ouvirRefrao\(comRefrao\);/);
  assert.match(PALCO, /if \(doRato && useRefrao\.getState\(\)\.faixa\?\.sourceId === doRato\) pararRefrao\(\);/);
  assert.match(home, /useRatoNasCapas\(raiz, faixaDoId, visivel\);/);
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
  for (const f of [PALCO, SALA, FICHAS, SECCOES, CAPAS]) {
    assert.ok(!/className\s*[=:]/.test(semComentarios(f)));
    assert.ok(!/backdrop-?[fF]ilter/.test(f));
  }
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
