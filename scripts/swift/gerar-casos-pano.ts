/**
 * Os casos do `teste-pano.swift`, tirados do TypeScript: as contas do pano do perfil
 * (`modules/duotone-pano/ios/Puro/FisicaDoPano.swift`) têm de dar o mesmo que
 * `scripts/swift/pano-referencia.ts`, fotograma a fotograma.
 *
 * Correr: node --experimental-strip-types scripts/swift/gerar-casos-pano.ts <pasta>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { aEnrolar, caraEm, Fisica, forcaDaGota, Mola, nomeEm, porDesenrolar, seloEm, type Sitios } from './pano-referencia.ts';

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
writeFileSync(path.join(pasta, 'pano.json'), JSON.stringify({ sitios, passos, lugares, tempos, puxoes }));
console.log(`${passos.length} passos, ${lugares.length} lugares, ${tempos.length} tempos`);
