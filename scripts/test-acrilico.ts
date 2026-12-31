/**
 * A capa em acrílico com a seda no verso (30/12): a física, as contas do desenho, a opção (desligada de
 * origem) e a regra do João: parada não gasta nada. O shader é um só texto para o PC e para o iPhone.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-acrilico.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ACRILICO, AVISO, coresDoAcrilico, FisicaDoAcrilico, malhaDaSeda, malhaDoBloco, matrizDoAcrilico, ondeNaFace, valoresDoAcrilico, versoAVista,
} from '../src/lib/acrilico.ts';
import { aplicarTema, lerAparencia, PADRAO } from '../src/lib/aparencia.ts';
import { CORPO_DO_ACRILICO } from '../src/lib/shaderDoAcrilico.ts';
import { RitmoDoAcrilico } from '../src/lib/ritmoDoAcrilico.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
/** Anda até assentar. Devolve os segundos, ou NaN se nunca parou. */
function ateParar(f: FisicaDoAcrilico, de = 0, letra = false): number {
  let t = de;
  for (let i = 0; i < 60 * 12; i++) { t += 1 / 60; if (f.avancar(1 / 60, t, letra)) return t - de; }
  return NaN;
}
const nascida = () => { const f = new FisicaDoAcrilico(); f.nasce = 1; return f; };

console.log('A capa em acrílico:');

caso('parada não desenha: assenta depois de cada gesto', () => {
  const f = nascida();
  assert.ok(ateParar(f) < 0.05, 'sem nada, para logo');
  assert.equal(f.acordarDaquiA(1), null, 'e nada a volta a acordar');
  f.virarPara(1, 0);
  assert.ok(ateParar(f) < 5, 'uma volta');
  assert.equal(f.vira, Math.PI);
  f.semLetra = true;
  f.agarrar([0.3, 0.4]); f.puxar([0.3, 0.4], [0.3, 0.8]);
  for (let i = 0; i < 30; i++) f.avancar(1 / 60, 0, false);
  assert.ok(Math.hypot(...f.puxa) > 0.05 && Math.hypot(...f.puxa) < 0.2, 'o pano segue o dedo, e tem fim');
  f.largar(true);
  assert.ok(ateParar(f) < 5, 'o pano largado');
  assert.deepEqual(f.puxa, [0, 0]);
});

caso('com o rato parado em cima dela, também para', () => {
  const f = nascida();
  f.afundar([1, 0], 1);
  assert.ok(ateParar(f) < 1.5);
  assert.ok(Math.abs(f.inclina[1] - ACRILICO.inclinacao) < 1e-9 && Math.abs(f.inclina[0] - ACRILICO.inclinacao) < 1e-9);
});

caso('o aviso mostra-se uma vez, e entre os dois momentos não se desenha', () => {
  const f = nascida();
  f.mudarLetra(true, true, 0);
  f.virarPara(1, 0);
  let t = 0, visto = 0, imagens = 0;
  for (let i = 0; i < 40; i++) {
    let assente = false;
    while (!assente) { t += 1 / 60; imagens++; assente = f.avancar(1 / 60, t, false); visto = Math.max(visto, f.aviso); }
    const falta = f.acordarDaquiA(t);
    if (falta === null) break;
    t += falta + 0.02;
  }
  assert.equal(visto, 1, 'chega a ver-se por inteiro');
  assert.equal(f.aviso, 0, 'e apaga-se');
  assert.ok(t > AVISO.espera + AVISO.dura && t < 9, `acabou aos ${t.toFixed(1)} s`);
  assert.ok(imagens < 60 * 7.5, `${imagens} imagens`);
  f.virarPara(0, t); f.virarPara(1, t);
  assert.equal(f.acordarDaquiA(t), null, 'na mesma música não volta a dizê-lo');
  f.mudarLetra(true, true, t);
  assert.ok(f.acordarDaquiA(t)! > 0, 'noutra, diz');
});

caso('com letra não há aviso nem pano para puxar', () => {
  const f = nascida();
  f.virarPara(1, 0);
  assert.equal(f.acordarDaquiA(0), null);
  f.agarrar([0.5, 0.5]);
  assert.equal(f.preme, 0);
  assert.ok(!Number.isNaN(ateParar(f, 0, true)));
  assert.equal(f.veu, 1, 'a seda escurece por baixo da letra');
});

caso('virar com o dedo: um quinto do caminho vira, menos volta atrás, e um lançamento dá voltas', () => {
  const vira = (voltas: number, v: number) => {
    const f = nascida(); f.agarrar([0.5, 0.5]); f.arrastarParaOLado(voltas);
    for (let i = 0; i < 40; i++) f.avancar(1 / 60, 0, false);
    const lado = f.largarAVolta(voltas, v, 0); return { f, lado };
  };
  assert.equal(vira(0.15, 0).lado, 0);
  assert.equal(vira(0.25, 0).lado, 1);
  assert.equal(vira(-0.25, 0).lado, 1);
  assert.equal(vira(0.1, 4).lado, 1, 'um gesto curto e rápido');
  const { f } = vira(0.6, 9);
  assert.ok(ateParar(f) < 6);
  assert.ok(f.vira === 0 || f.vira === Math.PI, 'as voltas inteiras esquecem-se');
});

caso('menos movimento: nada anda, e o verso aparece na mesma', () => {
  const f = nascida(); f.reduzido = true;
  f.afundar([1, 1], 1);
  assert.deepEqual(f.inclinaAlvo, [0, 0]);
  f.virarPara(1, 0);
  assert.equal(f.vira, Math.PI);
  assert.ok(ateParar(f) < 0.05);
});

caso('a capa nova entra uma vez, e quem desenha é que a fecha', () => {
  const f = nascida(); f.trocar(-1);
  assert.equal(f.sentido, -1);
  for (let i = 0; i < 60; i++) f.avancar(1 / 60, 0, false);
  assert.equal(f.troca, 1);
  f.troca = 0;
  assert.ok(ateParar(f) < 0.1);
});

/** O que o vértice do shader faz. */
const noEcra = (U: Float32Array, p: number[]) => {
  const q = [0, 1, 2].map((i) => U[i * 4]! * p[0]! + U[i * 4 + 1]! * p[1]! + U[i * 4 + 2]! * p[2]! + U[12 + i]!);
  const w = 1 - (q[2]! * U[3]!) / U[7]!;
  return [(U[16]! + q[0]! * U[3]!) / w, (U[17]! + q[1]! * U[3]!) / w];
};
const cena = (pivoNaFrente: boolean) => ({ pivoNaFrente, lod: 0, lodNova: 0 });

caso('o bloco cabe no que se desenha, em todas as voltas e inclinações', () => {
  const { pontos } = malhaDoBloco(), f = nascida();
  let x = 0, y = 0;
  for (const frente of [true, false]) for (const a of [-1, 1]) for (const b of [-1, 1]) for (let v = 0; v < 6.283; v += 0.1) {
    f.vira = v; f.inclina = [a * ACRILICO.inclinacao * 1.7, b * ACRILICO.inclinacao * 1.7];
    const U = valoresDoAcrilico(f, cena(frente), coresDoAcrilico(null));
    for (let i = 0; i < pontos.length; i += 6) { const [px, py] = noEcra(U, [pontos[i]!, pontos[i + 1]!, pontos[i + 2]!]); x = Math.max(x, Math.abs(px!)); y = Math.max(y, Math.abs(py!)); }
  }
  console.log(`        precisa de ${x.toFixed(3)} × ${y.toFixed(3)}`);
  assert.ok(x < ACRILICO.meiaLargura && y < ACRILICO.meiaAltura);
  assert.ok(x > ACRILICO.meiaLargura - 0.06 && y > ACRILICO.meiaAltura - 0.06, 'nem se desenha espaço vazio a mais');
});

caso('o dedo cai onde se vê, dos dois lados', () => {
  const f = nascida(); f.inclina = [0.05, -0.08];
  for (const frente of [true, false]) for (const vira of [0, Math.PI]) {
    f.vira = vira;
    const U = valoresDoAcrilico(f, cena(frente), coresDoAcrilico(null)), T = ACRILICO.meiaEspessura;
    const p = vira ? [0.5 - 0.2, 0.7 - 0.5, -T] : [0.2 - 0.5, 0.7 - 0.5, T];
    const [x, y] = noEcra(U, p), [a, b] = ondeNaFace(x!, y!, f, frente);
    assert.ok(Math.abs(a - 0.2) < 1e-5 && Math.abs(b - 0.7) < 1e-5, `${frente} ${vira}: ${a} ${b}`);
  }
});

caso('a seda só se desenha com o verso à vista', () => {
  const f = nascida();
  assert.equal(versoAVista(matrizDoAcrilico(f).M), false);
  f.vira = Math.PI;
  assert.equal(versoAVista(matrizDoAcrilico(f).M), true);
});

caso('as malhas estão fechadas e cabem em 16 bits', () => {
  for (const [m, por] of [[malhaDoBloco(), 6], [malhaDaSeda(), 2]] as const) {
    const n = m.pontos.length / por;
    assert.ok(n < 65536 && m.indices.every((i) => i < n) && m.pontos.every(Number.isFinite));
  }
});

caso('o shader é o mesmo nas duas, sem palavras de uma só', () => {
  const semNotas = CORPO_DO_ACRILICO.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(semNotas, /\b(vec[234]|mat3|texture|textureLod|sampler2D|mod|inout|uniform)\b/, 'só GLSL');
  assert.doesNotMatch(semNotas, /\b(fmod|saturate|half|constant|thread|sample)\b/, 'só Metal');
  assert.doesNotMatch(semNotas, /\/\//, 'um // no meio de um #define come a linha');
  const max = Math.max(...[...semNotas.matchAll(/U\[(\d+)\]/g)].map((m) => Number(m[1])));
  assert.equal(max, 12);
});

caso('a capa que melhora a meio de uma troca não a corta, e um arrasto lento para o lado vira (não puxa)', () => {
  const pc = ler('src/desktop/CapaAcrilico.web.tsx'), ios = ler('modules/duotone-pano/ios/DuotoneAcrilicoView.swift');
  assert.match(pc, /const aEntrar = f\.troca > 0 && daMusica\.current === chave;/);
  assert.match(ios, /if fisica\.troca > 0 && dela == chaveAVista \{/);
  assert.match(pc, /Math\.hypot\(dx, dy\) > 8 && Math\.abs\(dx\) <= Math\.abs\(dy\) \* 1\.4\) a\.eixo = 'y'/);
  assert.match(ios, /hypot\(dx, dy\) > 8 && abs\(dx\) <= abs\(dy\) \* 1\.4/);
  assert.match(pc, /window\.clearTimeout\(aCompilar\)/, 'a espera pela placa não é a do aviso');
});

caso('o iPhone desenha com o mesmo texto e a mesma física', () => {
  const swift = ler('modules/duotone-pano/ios/ShaderDoAcrilico.swift');
  assert.ok(swift.includes(`let CORPO_DO_ACRILICO = #"""\n${CORPO_DO_ACRILICO}\n"""#`), 'corre scripts/copiar-acrilico.ts');
  const fisica = ler('modules/duotone-pano/ios/Puro/FisicaDoAcrilico.swift');
  for (const [nome, valor] of Object.entries(ACRILICO)) {
    const la = fisica.match(new RegExp(`static let ${nome} = (-?[\\d.]+)`))?.[1];
    assert.equal(Number(la), valor, nome);
  }
  assert.equal(Number(fisica.match(/avisoEspera = ([\d.]+)/)?.[1]), AVISO.espera);
  assert.equal(Number(fisica.match(/avisoDura = ([\d.]+)/)?.[1]), AVISO.dura);
  // Todos os `#define` do corpo têm par nas duas cabeças.
  for (const nome of ['COM_U', 'COM_UV', 'DAR_U', 'DAR_UV', 'COM_T', 'DAR_T', 'CAPA\\(p, l\\)', 'NOVA\\(p, l\\)', 'ALTURA\\(p\\)', 'LETRAS\\(p\\)']) {
    assert.match(swift, new RegExp(`#define ${nome}( |\\n)`), nome);
  }
  const ci = ler('.github/workflows/swift-puro.yml');
  assert.match(ci, /gerar-casos-acrilico\.ts/);
  assert.match(ci, /ShaderDoAcrilico\.swift scripts\/swift\/teste-shader-do-pano\.swift/);
});

caso('no iPhone: a 120 só a mexer, 60 na cauda, quente ou sem folga, a dormir quando assenta, e nada espera na thread que desenha', () => {
  const v = ler('modules/duotone-pano/ios/DuotoneAcrilicoView.swift');
  assert.doesNotMatch(v, /relogio\.sereno = true/, 'presa a 60 ia a metade do ritmo do resto do ecrã (31/12)');
  assert.match(v, /relogio\.sereno = lento \|\| quente \|\| agora - mexeuEm > Self\.cauda/);
  assert.match(v, /isLowPowerModeEnabled \|\| deste\.thermalState == \.serious/);
  assert.match(v, /if !lento \{ lento = true \} else if !leve && relogio\.sereno \{ leve = true \}/, 'primeiro as 60, e só depois os pontos');
  // As vizinhas já na placa: o skip só troca de textura.
  assert.match(v, /if let pronta = prontas\.first\(where: \{ \$0\.foto === foto \}\) \{\n\s+chegou\(pronta\.textura/);
  assert.match(v, /fotoPedida = nil\n\s+prontas = \[\]/, 'fechado o leitor, larga-as');
  assert.match(v, /guard assente else \{ return \}\n[^\n]*\n\s+relogio\.descansar\(\)/);
  assert.match(v, /filaDoDesenho\.async/);
  const antes = v.slice(0, v.indexOf('private struct DesenhoDoAcrilico'));
  assert.doesNotMatch(antes, /nextDrawable|waitUntil|\.commit\(\)/, 'a imagem do ecrã pede-se na fila');
  assert.match(antes, /applicationState != \.background/);
  assert.match(antes, /override func canPrevent\(_ outro: UIGestureRecognizer\) -> Bool \{ false \}/, 'o dedo continua a ser da letra');
  assert.match(antes, /storageMode = \.memoryless/);
  assert.match(antes, /if comLetra && arrasto\?\.eixo != \.lado \{ return \}/, 'rolar a letra não desenha o bloco');
  // As peças da placa só se pedem com o leitor aberto e a opção ligada.
  assert.equal((v.match(/pedirPecas\(\)/g) ?? []).length, 2);
});

caso('no iPhone: a abertura não leva trabalho a mais, e fechar volta à capa lisa', () => {
  const c = ler('src/components/CapaAcrilico.tsx');
  assert.match(c, /depoisDoMovimento\(\(\) => setPousada\(true\)\)/);
  assert.match(c, /useCapasDoVidro\(pousada, artSource, chave\)/, 'nem a imagem se pede antes');
  assert.match(ler('src/hooks/useCapasDoVidro.ts'), /depoisDoMovimento\(preparar\)/, 'as vizinhas só com tudo parado');
  assert.match(ler('src/hooks/useCapasDoVidro.ts'), /if \(!ligado\) \{ lidas\.clear\(\); return; \}/);
  assert.match(c, /aberto=\{pousada\} ativo=\{aVista && pousada\} nascido=\{vidro\}/);
  assert.match(c, /if \(estaPousada\.current\) setVidro\(true\);/, 'um aviso atrasado não esconde a capa lisa');
  assert.match(c, /suave\(arrastoVisto, 0, 0\.14, true\)/, 'ao arrastar para fechar o vidro sai logo');
  assert.match(c, /if \(!aFlutuar \|\| reduzido \|\| !ativa\) return;/);
  assert.doesNotMatch(c, /useNativeDriver: false/);
  // O nativo ouve o dedo na avó dele: uma vista a mais ou a menos e deixava de o ouvir.
  assert.match(c, /<Animated\.View collapsable=\{false\} pointerEvents="none"\n[^\n]*nos\.vidro\]\}>\n\s+\{AcrilicoNativo \? \(/);
  assert.match(ler('modules/duotone-pano/ios/DuotoneAcrilicoView.swift'), /superview\?\.superview/);
});

caso('no PC: ao ritmo do ecrã a mexer, ~80 na cauda, e desce num computador que falha imagens', () => {
  const contar = (hz: number, ms: number, gestos: (t: number) => boolean, r = new RitmoDoAcrilico()) => {
    let n = 0;
    r.mexeu(0);
    for (let t = 1000 / hz; t < ms; t += 1000 / hz) { if (gestos(t)) r.mexeu(t); if (r.desenhar(t)) n++; }
    return { porSegundo: (n * 1000) / ms, degrau: r.degrau };
  };
  assert.ok(contar(165, 1000, () => true).porSegundo > 160, 'era ~55 num ecrã de 165 Hz');
  assert.ok(contar(60, 1000, () => true).porSegundo > 57);
  assert.ok(contar(165, 6000, () => false).porSegundo < 100, 'a cauda não gasta por nada');
  assert.equal(contar(165, 20_000, () => true).degrau, 0, 'um computador que dá conta fica no ritmo do ecrã');
  // Uma imagem em cada três chega atrasada: desce, e não volta a subir.
  const r = new RitmoDoAcrilico();
  let t = 0;
  for (let i = 0; i < 600; i++) { t += i % 3 ? 6 : 20; r.mexeu(t); r.desenhar(t); }
  assert.ok(r.degrau >= 1);
  // Parado e a voltar não é uma falha.
  const p = new RitmoDoAcrilico();
  let q = 0;
  for (let i = 0; i < 400; i++) { q += i % 10 ? 6 : 150; if (i % 10 === 0) p.acordou(); p.mexeu(q); p.desenhar(q); }
  assert.equal(p.degrau, 0);
});

caso('no PC: a capa da seguinte e a da anterior estão feitas antes do skip, e ninguém as fecha a meio', () => {
  const c = ler('src/desktop/CapaAcrilico.web.tsx');
  assert.match(c, /\[p\.proximaFaixa\(\), p\.faixaAnterior\(\)\]/);
  assert.match(c, /ficarCom\(\[capa, \.\.\.uris\]\)/);
  assert.match(c, /useEffect\(\(\) => \(\) => ficarCom\(\[\]\), \[\]\)/, 'ao sair do Now Playing larga-as');
  assert.doesNotMatch(c, /imagem\??\.close\(\)/, 'é partilhada: só o ficarCom a fecha');
  assert.match(c, /if \(raf \|\| aVer\) return;/, 'o rato mede a página uma vez por imagem');
});

caso('cada prop da ponte existe no nativo, e o componente passa-as todas', () => {
  const modulo = ler('modules/duotone-pano/ios/DuotonePanoModule.swift');
  let bloco = modulo.slice(modulo.indexOf('View(DuotoneAcrilicoView.self)'));
  bloco = bloco.slice(0, bloco.indexOf('\n    }\n'));
  const props = [...bloco.matchAll(/Prop\("(\w+)"\)/g)].map((m) => m[1]!).sort();
  const eventos = [...bloco.match(/Events\(([^)]*)\)/)![1]!.matchAll(/"(\w+)"/g)].map((m) => m[1]!).sort();
  const ponte = ler('modules/duotone-pano/index.ts');
  const tipos = ponte.slice(ponte.indexOf('export type PropsDoAcrilico'), ponte.indexOf('const nativo ='));
  const doTs = [...tipos.matchAll(/^  (\w+)\??:/gm)].map((m) => m[1]!);
  assert.deepEqual(doTs.filter((p) => !p.startsWith('on')).sort(), props);
  assert.deepEqual(doTs.filter((p) => p.startsWith('on')).sort(), eventos);
  const c = ler('src/components/CapaAcrilico.tsx');
  for (const p of doTs) assert.match(c, new RegExp(`\\b${p}=\\{`), `falta passar ${p}`);
});

caso('é uma opção, desligada de origem nas duas, e a capa de hoje fica como estava', () => {
  assert.equal(PADRAO.acrilico, false);
  assert.equal(lerAparencia({}).acrilico, false);
  assert.equal(lerAparencia({ acrilico: true }).acrilico, true);
  assert.equal(aplicarTema('minimal', { ...PADRAO, acrilico: true }).acrilico, true, 'um tema não a muda');
  assert.match(ler('src/lib/prefs.ts'), /capaAcrilico/);
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.match(leitor, /const acrilico = useAcrilicoNoLeitor\(\) && capaFlutuante;/);
  assert.match(leitor, /if \(acrilico\) \{\n\s+return \(\n\s+<CapaAcrilico /);
  assert.match(ler('src/components/CapaAcrilico.tsx'), /return ACRILICO_NA_APP && ligado && !semPlaca;/);
  assert.match(ler('modules/duotone-pano/index.ts'), /ACRILICO_NA_APP: boolean = Number\(nativo\?\.versao \?\? 0\) >= 5/);
  assert.match(ler('src/screens/PersonalizarScreen.tsx'), /capa === 'floating' && ACRILICO_NA_APP \? \(\n\s+<LinhaInterruptor [^\n]*rotulo="Acrylic"/);
  for (const f of ['src/components/CapaFlutuante3D.tsx', 'src/components/ArtworkLyricsCube.tsx', 'src/desktop/CapaMetal3D.web.tsx']) {
    assert.doesNotMatch(ler(f), /acrilico/i, f);
  }
});

if (falhas) { console.error(`\n${falhas} a falhar`); process.exit(1); }
