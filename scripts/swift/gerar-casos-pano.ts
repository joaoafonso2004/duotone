/**
 * Os casos do `teste-pano.swift`, tirados do TypeScript: as contas do pano do perfil
 * (`modules/duotone-pano/ios/Puro/FisicaDoPano.swift`) têm de dar o mesmo que
 * `scripts/swift/pano-referencia.ts`, fotograma a fotograma.
 *
 * Correr: node --experimental-strip-types scripts/swift/gerar-casos-pano.ts <pasta>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { acertoDoVideo, aEnrolar, contornosDaImagem, semelhancaDosContornos, caraEm, Fisica, FisicaDoCartao, forcaDaGota, Mola, MovimentoDoVideo, nomeEm, porDesenrolar, recorteNoPano, seloEm, subidaDoCartao, tecidoDoCartao, type Sitios } from './pano-referencia.ts';

const pasta = process.argv[2];
if (!pasta) throw new Error('falta a pasta de saída');
mkdirSync(pasta, { recursive: true });

const f = new Fisica();
f.pousar(300);
const passos: { s: number; dt: number; gota: number[]; saida: number[] }[] = [];
for (let i = 0; i < 700; i++) {
  const t = i / 90;
  const s = porDesenrolar(t) ?? (t < 5 ? 180 * (1 - Math.cos((t - 1.25) * 2.4)) : -150 * Math.sin((t - 5) * 1.1));
  const dt = i % 97 === 0 ? 0.034 : 1 / (i % 2 ? 60 : 120);
  const gota = [120, 124, 130, 133, 400].includes(i) ? [40 + i, 200 - i / 4, 15] : [];
  if (gota.length) f.gota(gota[0]!, gota[1]!, gota[2]!);
  f.s = s;
  const vivo = f.passo(dt), p = f.pose(112);
  passos.push({ s, dt, gota, saida: [vivo ? 1 : 0, f.fase, f.tempo, p.dobra, p.raio, p.angulo, p.mole, p.comprimento, p.alturaDaFoto, p.levantado, p.onda, p.sombra, p.veu, ...f.gotas.flatMap((g) => [g.x, g.y, forcaDaGota(g), g.idade])] });
}
const sitios: Sitios = { caraX: 24, caraY: 284, caraLado: 90, barraX: 78, barraY: 68, barraLado: 42, percurso: 226.4, escala: 393 / 440 };
const lugares = Array.from({ length: 60 }, (_, i) => {
  const s = -160 + i * 11, c = caraEm(sitios, s), n = nomeEm(sitios, s);
  return { s, saida: [c.x, c.y, c.escala, n.opacidade, n.y, seloEm(sitios, s)] };
});
const tempos = Array.from({ length: 40 }, (_, i) => ({ t: i * 0.035, saida: [porDesenrolar(i * 0.035) ?? -1, aEnrolar(i * 0.035) ?? -1] }));
const mola = new Mola();
const puxoes = Array.from({ length: 400 }, (_, i) => {
  const alvo = i < 170 ? 128 : i < 200 ? 0 : 79, dt = i % 3 ? 1 / 120 : 1 / 60, vivo = mola.passo(dt, alvo);
  return { alvo, dt, saida: [vivo ? 1 : 0, mola.valor, mola.velocidade] };
});
// O cartão do Discover (24/12): passa para cima, volta, e um toque a meio.
const c = new FisicaDoCartao();
const cartao = Array.from({ length: 300 }, (_, i) => {
  const lugar = i < 40 ? 0 : i < 90 ? (i - 40) / 50 : i < 130 ? 1 - (i - 90) / 40 : 0, dt = i % 5 ? 1 / 120 : 1 / 60;
  const gota = i === 20 || i === 150 ? [100 + i, 80, 9] : [];
  if (gota.length) c.gota(gota[0]!, gota[1]!, gota[2]!);
  const vivo = c.passo(dt, lugar);
  return { lugar, dt, gota, saida: [vivo ? 1 : 0, c.onda, c.tempo, c.fase, c.levantado, ...c.gotas.flatMap((g) => [g.x, g.y, forcaDaGota(g), g.idade])] };
});
const formas = Array.from({ length: 40 }, (_, i) => {
  const escala = 0.9 + i * 0.003, aspeto = 0.6 + i * 0.05, corte = (i % 4) * 0.06, falta = -2 + i * 0.1;
  const t = tecidoDoCartao(600 + i * 5, 300 + i * 3, subidaDoCartao(escala)), v = acertoDoVideo(falta);
  return { escala, janela: 0.3 + i * 0.02, altura: 600 + i * 5, bainha: 300 + i * 3, aspeto, corte, falta, saida: [subidaDoCartao(escala), t.dobra, t.comprimento, ...recorteNoPano(aspeto, corte, 0.3 + i * 0.02), v.saltar ? 1 : 0, v.ritmo] };
});
const videos = [0, 1, 2].map((tipo) => {
  const m = new MovimentoDoVideo();
  return Array.from({ length: 16 }, (_, i) => {
    const pontos = Array.from({ length: 144 }, (_, k) => (tipo === 2 && i < 5 ? 1 : 60 + (k % 9) * 12 + (tipo === 0 ? (i % 2) * 0.8 : k < 20 ? i * 14 : 0)));
    return { pontos, saida: [m.ver(pontos)] };
  });
});
// A capa por cima do vídeo (25/12): sempre lá, só às vezes, e nunca.
const capas = [0, 1, 2].map((tipo) => {
  const m = new MovimentoDoVideo();
  return Array.from({ length: 16 }, (_, i) => {
    const pontos = Array.from({ length: 144 }, (_, k) => 60 + (k % 9) * 12 + (k < 40 ? (i % 2) * 40 : 0));
    const parecido = tipo === 0 ? 0.5 + (i % 3) * 0.1 : tipo === 1 ? (i % 4 === 3 ? 0.44 : 0.9) : 0.1;
    return { pontos, parecido, saida: [m.ver(pontos, parecido)] };
  });
});
const luzDeTeste = (semente: number) => (x: number, y: number) => ((x * 7 + y * 13 + ((x * y) >> 3) * semente) % 251);
const contornos = [[384, 216, 0, 16 / 9, 1], [640, 360, 0.12, 1, 3], [384, 384, 0, 1, 1], [360, 640, 0, 0.5625, 2]].map((c) => {
  const [largura, altura, corte, aspeto, semente] = c as [number, number, number, number, number];
  const a = contornosDaImagem(largura, altura, corte, aspeto, luzDeTeste(semente)), b = contornosDaImagem(384, 384, 0, 1, luzDeTeste(1));
  return { largura, altura, corte, aspeto, semente, saida: [...a, semelhancaDosContornos(a, b)] };
});
writeFileSync(path.join(pasta, 'pano.json'), JSON.stringify({ sitios, passos, lugares, tempos, puxoes, cartao, formas, videos, capas, contornos }));
console.log(`${passos.length} passos, ${lugares.length} lugares, ${tempos.length} tempos`);
