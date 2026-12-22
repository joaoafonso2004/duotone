/**
 * O perfil em tecido do iPhone (22/12, `docs/perfil-tecido-maquete.html`): as medidas em cada ecrã, o
 * pano sem saltos (o João: "tudo deve ser smooth e clean"), o que o mantém a 60 fotogramas, e a capa
 * de antes quando o binário não tem o módulo. O desenho vê-se com `scripts/ensaio-do-pano.mjs`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coresDoPano, fotogramasPorSegundo, linhaDoPano, lugaresDoPano } from '../src/lib/panoDoPerfil.ts';
import { aEnrolar, caraEm, Fisica, Mola, nomeEm, percurso, porDesenrolar, valoresDoPano, type Pose } from './swift/pano-referencia.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// --- As medidas, em todos os iPhones ---
for (const [largura, topo] of [[375, 20], [375, 50], [390, 47], [393, 59], [402, 62], [430, 59], [440, 62]] as const) {
  for (const voltar of [false, true]) {
    const l = lugaresDoPano({ largura, topo, voltar, margem: 24, botao: 44, espaco: 10, caraLado: 90 });
    const k = largura / 440, onde = `${largura}/${topo}`;
    assert.ok(l.fim > topo + 8 + 44, `${onde}: a barra de pano cobre os botões`);
    assert.ok(l.barraY >= topo && l.barraY + l.barraLado < l.fim, `${onde}: a cara cabe na barra, abaixo da ilha`);
    assert.ok(l.nomeY > 391 * k + 6, `${onde}: o nome fica abaixo do tecido`);
    assert.ok(l.nomeY >= l.caraY + l.caraLado + 12, `${onde}: a cara não toca no nome`);
    assert.ok(l.altura > (391 + 270) * k, `${onde}: a tela chega para o maior puxão`);
    assert.ok(!voltar || l.barraX >= 24 + 44 + 8, `${onde}: a cara fica ao lado do voltar`);
    // O que se rola até ser barra: a cara chega lá antes de o conteúdo passar por baixo.
    const andar = percurso(l.fim / k) * k;
    assert.ok(andar > 150, `${onde}: há pano para enrolar (${andar})`);
    const o = { ...l, percurso: andar, escala: k };
    const fim = caraEm(o, andar + 60);
    assert.ok(Math.abs(fim.y - l.barraY) < 0.6 && Math.abs(fim.x - l.barraX) < 0.01 && Math.abs(fim.escala * 90 - 42) < 0.01, `${onde}: a cara assenta na barra`);
    assert.equal(nomeEm(o, 0).opacidade, 0, 'sem rolar não há nome na barra');
    assert.equal(nomeEm(o, andar + 60).opacidade, 1, 'e enrolado vê-se');
  }
}

// --- Sem saltos: abrir, rolar, voltar, puxar, tocar, a 60 fotogramas ---
const f = new Fisica();
f.pousar(300);
const caminho = (t: number) => {
  const a = porDesenrolar(t);
  if (a !== null) return a;
  if (t < 2) return 0;
  if (t < 5) return 160 * (1 - Math.cos((t - 2) * Math.PI / 1.5));
  return -140 * Math.sin(Math.min(1, (t - 5) / 1.4) * Math.PI);
};
const LIMITES: Partial<Record<keyof Pose, number>> = { raio: 0.4, angulo: 0.02, mole: 0.05, levantado: 0.05, onda: 0.16, sombra: 0.2, veu: 0.09 };
let antes = f.pose(112), sAntes = 300, faseAntes = f.fase;
for (let i = 1; i < 420; i++) {
  const s = caminho(i / 60);
  f.s = s;
  if (i % 40 === 0) f.gota(200, 150, 15);
  f.passo(1 / 60);
  const p = f.pose(112);
  for (const [nome, limite] of Object.entries(LIMITES)) {
    const d = Math.abs(p[nome as keyof Pose] - antes[nome as keyof Pose]);
    assert.ok(d <= limite!, `${nome} saltou ${d.toFixed(3)} no fotograma ${i}`);
  }
  // A dobra nunca anda mais do que o dedo (com 1 ponto do raio a mudar).
  assert.ok(Math.abs(p.dobra - antes.dobra) <= Math.abs(s - sAntes) + 1, `a dobra saltou no fotograma ${i}`);
  assert.ok(Math.abs(f.fase - faseAntes) < 0.13, `as pregas saltaram no fotograma ${i}`);
  antes = p; sAntes = s; faseAntes = f.fase;
}
// A abertura arranca do zero e pousa devagar; enrolar também.
assert.ok(300 - porDesenrolar(0.09 + 1 / 60)! < 6, 'a abertura arranca sem um puxão');
assert.ok(porDesenrolar(0.09 + 1.16 - 1 / 60)! < 0.01, 'e pousa sem um degrau');
assert.ok(aEnrolar(1 / 60)! < 3 && 300 - aEnrolar(0.42 - 1 / 60)! < 3);
// Três toques à vista: o quarto não apaga um a meio.
const g = new Fisica();
[1, 2, 3, 4].forEach((x) => g.gota(x, 0, 15));
assert.deepEqual(g.gotas.map((o) => o.x), [1, 2, 3]);
// Parado, pára mesmo: é o que deixa o relógio descansar.
let vivo = true;
for (let i = 0; i < 400; i++) { g.s = 0; vivo = g.passo(1 / 60); }
assert.equal(vivo, false, 'parado não desenha');
assert.equal(valoresDoPano(f, 112, 760, 1.5, 4, [1, 2, 3].map(() => ({ r: 10, g: 10, b: 10 }))).length, 52);

// --- O Edit profile (22/12): o tecido desenrola numa mola, sem um puxão, e volta ao sítio ---
const mola = new Mola();
let valorAntes = 0, saltoMaior = 0, mais = 0;
for (let i = 0; i < 300; i++) {
  const ainda = mola.passo(1 / 60, i < 150 ? 128 : 0);
  saltoMaior = Math.max(saltoMaior, Math.abs(mola.valor - valorAntes)); mais = Math.max(mais, mola.valor); valorAntes = mola.valor;
  if (i === 149) assert.equal(mola.valor, 128, 'assenta em dois segundos e meio');
  if (i === 299) assert.deepEqual([mola.valor, ainda], [0, false], 'e volta ao zero, parada');
}
assert.ok(saltoMaior < 13 && mais < 131, `sem puxões nem passar do sítio (${saltoMaior.toFixed(1)}, ${mais.toFixed(1)})`);

// --- O nativo ---
const vista = ler('modules/duotone-pano/ios/DuotonePanoView.swift');
const modulo = ler('modules/duotone-pano/ios/DuotonePanoModule.swift');
const shader = ler('modules/duotone-pano/ios/ShaderDoPano.swift');
const ponte = ler('modules/duotone-pano/index.ts');
assert.match(vista, /presentsWithTransaction = true/, 'o tecido entra no mesmo fotograma do scroll');
assert.match(vista, /waitUntilScheduled\(\)\n\s+quadro\.present\(\)/, 'e é a transação que o mostra');
assert.match(vista, /minimum: 60, maximum: 120, preferred: 120/, 'nunca abaixo de 60, e 120 onde os há');
assert.match(vista, /observe\(\\\.contentOffset/, 'o scroll lê-se no UIKit, e não pelo JavaScript');
assert.match(vista, /if parados > 3 \{ relogio\.descansar\(\) \}/, 'parado, o relógio pára');
assert.match(vista, /if media > 8, nivel </, 'sem folga para os 60, baixa a resolução');
assert.match(vista, /applicationState != \.background/, 'atrás das outras apps não se toca na placa gráfica');
assert.match(vista, /state = \.failed/, 'o toque não rouba nada aos gestos da página');
assert.match(vista, /layer\.sublayerTransform/, 'não se mexe no transform, que é do React Native');
for (const p of ['grupo', 'medidas', 'cores', 'foto', 'semFoto', 'ativo', 'aberto', 'recorte', 'puxado']) {
  assert.match(modulo, new RegExp(`Prop\\("${p}"\\)`), `o módulo tem a prop ${p}`);
  assert.match(ponte, new RegExp(`\\b${p}\\??:`), `e a ponte também`);
}
assert.match(modulo, /OnViewDidUpdateProps \{ \(view: DuotonePanoView\) in\n\s+view\.acertarRecorte\(\)/, 'o recorte acerta-se depois de todas as props');
assert.match(vista, /guard pedidoDaFoto == fotoServida, fotoSeguinte == nil, recorte != recortePedido/, 'o recorte de uma fotografia nova entra com ela, e não na de antes');
const medidas = /struct MedidasDoPano: Record \{([\s\S]*?)\n\}/.exec(vista)![1]!;
for (const p of ['fim', 'caraX', 'caraY', 'caraLado', 'barraX', 'barraY', 'barraLado']) assert.match(medidas, new RegExp(`@Field var ${p}: Double`));
// O corpo do shader é o que o Metal e o GLSL têm em comum: o que é de um só fica na cabeça.
const corpo = /let CORPO_DO_PANO = #"""\n([\s\S]*?)\n"""#/.exec(shader)![1]!;
assert.doesNotMatch(corpo, /\bvec[234]\b|\btexture\(|\bconstant\b|\[\[|gl_|\bsample\(/, 'o corpo só usa o que os dois têm');
assert.equal((corpo.match(/\{/g) ?? []).length, (corpo.match(/\}/g) ?? []).length);
for (const m of corpo.matchAll(/U\[(\d+)/g)) assert.ok(Number(m[1]) < 13, 'só há 13 grupos de valores');

// --- O perfil: com o pano, ou como estava ---
const perfil = ler('src/components/SocialProfileView.tsx');
const heroi = ler('src/components/ProfileHero.tsx');
// Um preto opaco no cabeçalho acabava numa aresta por baixo do nome, sobre o fundo da app (22/12).
assert.match(heroi, /style=\{web&&\{backgroundColor:colors\.bg\}\}/, 'no iPhone o cabeçalho não pinta fundo');
const pano = ler('src/components/PanoDoPerfil.tsx');
assert.match(perfil, /const comPano=TEM_PANO&&!panoFalhou&&!!profile\?\.appearance\?\.cover_path;/, 'sem o módulo, se falhar ou sem fundo, fica a capa de antes');
assert.match(perfil, /aoFalhar=\{\(\)=>setPanoFalhou\(true\)\}/);
assert.match(perfil, /semBarra=\{comPano\}/, 'uma barra só: a de pano');
assert.match(heroi, /\{!lugares&&<CapaDoPerfil /, 'a capa de antes continua lá para quem não tem o pano');
assert.match(ponte, /nativo \? requireNativeView<PropsDoPano>\('DuotonePano'\) : null/);
assert.match(pano, /pointerEvents="none" style=\{StyleSheet\.absoluteFill\}/, 'o pano não apanha toques: os da página passam');
assert.match(pano, /cacheKey: chave/, 'a fotografia vem da cache, e não se descarrega outra vez');
assert.match(ler('src/components/PanoDoPerfil.web.tsx'), /export const TEM_PANO = false;/, 'o PC não muda');

assert.equal(coresDoPano(null), null);
assert.deepEqual(coresDoPano([{ r: 255, g: 0, b: 51 }, { r: 0, g: 0, b: 0 }, { r: 0, g: 0, b: 255 }]), [1, 0, 0.2, 0, 0, 0, 0, 0, 1]);
assert.equal(fotogramasPorSegundo({ fotogramas: 600, falhados: 0, hz: 120, gpuMs: 2, escala: 3 }), 120);
assert.equal(fotogramasPorSegundo({ fotogramas: 300, falhados: 300, hz: 120, gpuMs: 9, escala: 2 }), 60);
assert.match(linhaDoPano({ fotogramas: 600, falhados: 3, hz: 120, gpuMs: 1.9, escala: 3 }), /119 fps de 120/);

console.log('O perfil em tecido: cabe em todos os iPhones, não dá saltos, pára quando está parado, e sem o módulo fica a capa de antes.');
