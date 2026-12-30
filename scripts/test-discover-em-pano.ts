/**
 * O cartão do Discover em pano e o videoclipe na pré-escuta (24/12, a C de docs/discover-seda-maquete.html).
 * As contas do tecido comparam-se com o Swift no CI (`teste-pano.swift`); aqui prova-se o que elas prometem,
 * a escolha da lista de imagem, e que o que falta deixa o cartão de antes.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { semVideoclipe, videoDoMaster } from '../src/lib/videoDoHls.ts';
import { acertoDoVideo, contornosDaImagem, FisicaDoCartao, MovimentoDoVideo, recorteNoPano, semelhancaDosContornos, subidaDoCartao, tecidoDoCartao, valoresDoCartao } from './swift/pano-referencia.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const perto = (a: number, b: number, d = 1e-6) => assert.ok(Math.abs(a - b) < d, `${a} devia ser ${b}`);

// A lista de imagem: H.264, a mais perto de 360, a mais leve das iguais.
const inf = (r: string, codec: string, ritmo: number, uri: string) => `#EXT-X-STREAM-INF:BANDWIDTH=${ritmo},AVERAGE-BANDWIDTH=9,CODECS="${codec},mp4a.40.2",RESOLUTION=${r},FRAME-RATE=25\n${uri}`;
const master = ['#EXTM3U', '#EXT-X-MEDIA:URI="https://m/itag/233/a",TYPE=AUDIO,GROUP-ID="233"',
  inf('426x240', 'avc1.4D4015', 300694, 'https://m/240'), inf('640x360', 'avc1.4D401E', 710616, 'https://m/360b'), inf('640x360', 'avc1.4D401E', 610616, 'https://m/360'),
  inf('640x360', 'vp09.00.21.08', 440085, 'https://m/vp9'), inf('1920x1080', 'avc1.640028', 4688074, 'https://m/1080')].join('\n');
assert.equal(videoDoMaster(master), 'https://m/360');
assert.equal(videoDoMaster(master.replace(/\n/g, '\r\n')), 'https://m/360');
assert.equal(videoDoMaster(inf('360x640', 'avc1.4D401E', 1, 'https://m/alto')), 'https://m/alto', 'um vídeo ao alto conta pelo lado menor');
assert.equal(videoDoMaster(inf('1920x1080', 'avc1.640028', 1, 'https://m/1080')), null, 'nunca o grande: gastava dados à toa');
assert.equal(videoDoMaster(inf('640x360', 'vp09.00.21.08', 1, 'https://m/vp9')), null);
assert.equal(videoDoMaster(inf('640x360', 'avc1.4D401E', 1, 'v/360.m3u8'), 'https://m/a/master.m3u8'), 'https://m/a/v/360.m3u8');
assert.equal(videoDoMaster('#EXTM3U'), null);
assert.ok(semVideoclipe('Kid Cudi - Topic') && !semVideoclipe('KidCudiVEVO') && !semVideoclipe(undefined));

// O que se imprime: enche a parte à vista, sem esticar, com o meio no meio, e sem as barras.
for (const [aspeto, corte, janela] of [[1, 0, 1], [16 / 9, 0, 1], [16 / 9, 0.12, 0.6], [1, 0, 0.6], [0.56, 0, 0.8]] as const) {
  const [x, y, l, a] = recorteNoPano(aspeto, corte, janela) as [number, number, number, number];
  perto((l * aspeto) / a, 1);
  const cima = y - a / 2, visto = a * janela;
  perto(x, 0.5); perto(cima + visto / 2, 0.5);
  assert.ok(l <= 1 + 1e-9 && cima >= corte - 1e-9 && cima + visto <= 1 - corte + 1e-9, 'nada fora da imagem à vista');
}
assert.deepEqual(recorteNoPano(1, 0, 1), [0.5, 0.5, 1, 1], 'uma capa quadrada vai inteira');

// O tecido: a ponta fica na bainha à frente, e mais abaixo no cartão de trás; a dobra é fora do cartão.
const ponta = (t: { dobra: number; comprimento: number }) => t.dobra - (t.comprimento - t.dobra - Math.PI * 12);
perto(subidaDoCartao(1), 1); perto(subidaDoCartao(0.93), 0.55);
perto(ponta(tecidoDoCartao(695, 400, 1)), 400);
assert.ok(ponta(tecidoDoCartao(695, 400, 0.55)) > 500 && tecidoDoCartao(695, 400, 1).dobra > 695);
const f = new FisicaDoCartao();
assert.equal(f.passo(1 / 60, 0), false, 'parado não desenha');
let lugar = 0;
for (let i = 0; i < 20; i++) f.passo(1 / 60, (lugar += 0.03));
assert.ok(f.onda > 0.2, 'a passar, ondula');
let n = 0; while (f.passo(1 / 60, lugar) && n < 400) n++;
assert.ok(n > 5 && n < 240, `e pára sozinho (${n} fotogramas)`);
const cor = { r: 200, g: 60, b: 70 };
assert.equal(valoresDoCartao(f, 695, 400, 1, 0, 4, [cor, cor, cor]).length, 52, 'U[13]');

// O vídeo: anda atrás do som, e uma capa parada não o substitui.
assert.deepEqual(acertoDoVideo(3), { saltar: true, ritmo: 1 });
assert.ok(acertoDoVideo(0.3).ritmo > 1 && acertoDoVideo(0.3).ritmo <= 1.08 && acertoDoVideo(-0.3).ritmo < 1);
const parado = new MovimentoDoVideo(), pontos = Array.from({ length: 144 }, (_, i) => 60 + (i % 9) * 10);
const ditos = Array.from({ length: 14 }, (_, i) => parado.ver(pontos.map((p) => p + (i % 2) * 0.7)));
assert.ok(!ditos.includes(1) && ditos.at(-1) === 2, 'o ruído da compressão não é movimento');

// Um vídeo com a capa por cima (25/12, o João): mexe, mas os contornos dela estão sempre lá.
const ver = (parecido: (i: number) => number | null) => {
  const m = new MovimentoDoVideo();
  return Array.from({ length: 14 }, (_, i) => m.ver(pontos.map((p, k) => p + (k < 40 ? (i % 2) * 40 : 0)), parecido(i)));
};
const comCapa = ver(() => 0.53), aSerio = ver(() => 0.2);
assert.ok(!comCapa.includes(1) && comCapa.includes(3), 'fica a capa, limpa');
assert.equal(aSerio[1], 1, 'um videoclipe a sério passa logo na segunda imagem');
assert.equal(ver(() => null)[1], 1, 'sem saber da capa, conta só o movimento');
assert.ok(ver((i) => (i < 3 ? 0.9 : 0.1)).includes(1), 'a miniatura é uma imagem do vídeo: parecer-se no princípio não chega');
// A capa desenhada por cima de um fundo que muda, contra o mesmo fundo sem ela.
const fundo = (f: number) => (x: number, y: number) => 90 + 50 * Math.sin(x / (30 + f * 9) + f) + 40 * Math.cos(y / (22 + f * 5) - f);
const riscas = (x: number, y: number) => ((x - 192) ** 2 + (y - 108) ** 2 < 80 ** 2 && Math.floor(x / 14) % 2 === 0 ? 1 : 0);
const imagem = (f: number, capa: boolean) => contornosDaImagem(384, 216, 0, 16 / 9, (x, y) => (capa && riscas(x, y) ? 250 : fundo(f)(x, y)));
const daCapa = imagem(0, true);
for (let q = 1; q < 6; q++) {
  assert.ok(semelhancaDosContornos(daCapa, imagem(q, true)) > 0.45, 'com ela por cima reconhece-se');
  assert.ok(semelhancaDosContornos(daCapa, imagem(q, false)) < 0.45, 'sem ela não');
}
// Uma capa quadrada compara-se com o meio do vídeo.
const quadrada = contornosDaImagem(216, 216, 0, 1, (x, y) => riscas(x + 84, y) * 250);
assert.ok(semelhancaDosContornos(quadrada, contornosDaImagem(384, 216, 0, 1, (x, y) => riscas(x, y) * 250)) > 0.99);

// A ligação: sem o módulo, ou se falhar, o cartão de antes.
const ponte = ler('modules/duotone-pano/index.ts'), ecra = ler('src/screens/DescobrirScreen.tsx'), pano = ler('src/components/PanoDoCartao.tsx');
assert.match(ponte, /PANO_NO_DISCOVER: boolean = Number\(nativo\?\.versao \?\? 0\) >= 4/);
assert.match(ler('modules/duotone-pano/ios/DuotonePanoModule.swift'), /"versao"[\s\S]{0,40}[4-9]\n/);
assert.match(ecra, /useState\(TEM_PANO_NO_CARTAO\)/);
assert.match(ecra, /aoFalharOPano=\{\(\) => setEmPano\(false\)\}/);
assert.match(ecra, /\{pano \? null : <View pointerEvents="none" style=\{styles\.solido\} \/>\}/, 'sem pano, a capa dissolve-se como dantes');
assert.match(ecra, /useSemSalto\(trocasAVista\.vezes\);/, 'a capa pequena entra sem salto');
assert.match(pano, /dadosMoveis && \(await getAudioQuality\(\)\) === 'saver'\) \{ anotarVideoclipe\(videoId, 'data saver'\); return; \}/, 'o Data saver não gasta dados com imagem');
// Preparado no cartão de trás (25/12, a A de docs/discover-videos-maquete.html): chega à frente já em vídeo.
assert.match(ecra, /useVideoDoCartao\(faixa, pano && aVista && !escondido, naFrenteDaPilha, calada\)/);
assert.match(pano, /\(minha \|\| segura \|\| \(preparada && !naFrente\)\)/, 'à frente, só com a pré-escuta dela');
assert.match(ecra, /if \(naFrenteDaPilha\) trocasAVista\.vezes\+\+;/, 'atrás, o nome vai para o sítio sem se mexer nada à vista');
// Cada prop da ponte existe no nativo, e vice-versa.
const swift = ler('modules/duotone-pano/ios/DuotonePanoModule.swift'), doCartao = swift.slice(swift.indexOf('View(DuotonePanoCartaoView.self)'), swift.indexOf('View(DuotoneAcrilicoView.self)'));
const doTs = ponte.slice(ponte.indexOf('export type PropsDoPanoDoCartao'), ponte.indexOf('/** A capa do leitor em acrílico'));
const props = [...doCartao.matchAll(/Prop\("(\w+)"\)/g)].map((m) => m[1]!).sort();
assert.deepEqual([...doTs.matchAll(/^  (\w+)\??:/gm)].map((m) => m[1]!).filter((p) => !p.startsWith('on')).sort(), props);
for (const p of props) assert.match(pano, new RegExp(`\\b${p}=\\{`), `falta passar ${p}`);
// O vídeo é mudo e não sai do telefone: o som continua a ser o da pré-escuta.
const video = ler('modules/duotone-pano/ios/VideoDoCartao.swift');
assert.match(video, /leitor\.isMuted = true/);
assert.match(video, /allowsExternalPlayback = false/);
const vista = ler('modules/duotone-pano/ios/DuotonePanoCartaoView.swift');
assert.match(vista, /if let tentado = videoTentado, tentado\.mesmoVideo\(videoPedido\)[\s\S]{0,400}video\?\.comecar\(em: videoPedido\.comecou\)/, 'o som a começar não abre o vídeo outra vez');
assert.match(vista, /video\?\.precisaDoRelogio == true \? 0/, 'preparado e parado, o relógio descansa');
assert.match(video, /if veredicto == \.mexe \{ return !pousado \}/);
assert.match(video, /capa != nil \|\| aSoar/, 'a preparar, não decide sem a capa');
assert.match(vista, /guard UIAccessibility\.isVideoAutoplayEnabled else \{/);
assert.doesNotMatch(vista, /isLowPowerModeEnabled/, 'em poupança de energia e com Reduce Motion também passa (24/12, o João)');
assert.match(vista, /if parados > 3 \{ relogio\.descansar\(\) \}/, 'parado não gasta');
console.log('O cartão do Discover em pano e o videoclipe: certo.');
