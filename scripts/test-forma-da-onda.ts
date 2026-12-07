/**
 * A barra de progresso com a forma do som (7/12, item 11 do PLANO-MELHORIAS-2026-11-25).
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-forma-da-onda.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ALTURA_MINIMA, alturasDaOnda, BARRAS, barrasDoRefrao, compactarOnda, descompactarOnda, GAMA_DB, ONDA_DE_EXEMPLO, REFRAO_S,
} from '../src/lib/formaDaOnda.ts';
import { lerAparencia, PADRAO } from '../src/lib/aparencia.ts';

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// Desligada de origem: a linha fina de sempre.
assert.equal(PADRAO.barra, 'fina');
assert.equal(lerAparencia({ barra: 'onda' }).barra, 'onda');

// As alturas: o bocado mais alto é 1, o silêncio a mínima, e o resto na gama.
{
  const db = Array.from({ length: BARRAS }, (_, k) => (k === 0 ? -120 : k === 1 ? -6 : -6 - GAMA_DB / 2));
  const h = alturasDaOnda(db)!;
  assert.equal(h.length, BARRAS);
  assert.equal(h[1], 1);
  assert.ok(Math.abs(h[0]! - ALTURA_MINIMA) < 1 / 34, 'o silêncio ainda se vê');
  assert.ok(Math.abs(h[2]! - (ALTURA_MINIMA + (1 - ALTURA_MINIMA) / 2)) < 0.02, 'a meio da gama, a meio da altura');
  assert.equal(alturasDaOnda(Array(BARRAS).fill(-120)), null, 'sem som, sem onda');
  assert.equal(alturasDaOnda([-6, -10]), null, 'o número de barras é o combinado com o Swift');
  assert.equal(alturasDaOnda([...Array(BARRAS - 1).fill(-6), NaN]), null);
}

// Guardada numa letra por barra, e de volta (a menos de um nível).
{
  const h = alturasDaOnda(Array.from({ length: BARRAS }, (_, k) => -40 + (k % 7) * 5))!;
  const s = compactarOnda(h);
  assert.equal(s.length, BARRAS);
  assert.match(s, /^[0-9a-z]+$/);
  const volta = descompactarOnda(s)!;
  volta.forEach((x, k) => assert.ok(Math.abs(x - h[k]!) < 1 / 34));
  assert.equal(descompactarOnda('abc'), null);
  assert.equal(descompactarOnda(null), null);
  assert.equal(descompactarOnda('#'.repeat(BARRAS)), null);
}

// O refrão: as barras dos 20 s a partir do início dele.
{
  const r = barrasDoRefrao(58, 116);
  // 2 s por barra: o refrão dos 58 aos 78 s são as barras 29 a 38.
  assert.deepEqual(r.flatMap((x, k) => (x ? [k] : [])), Array.from({ length: REFRAO_S / 2 }, (_, i) => 29 + i));
  assert.ok(barrasDoRefrao(null, 200).every((x) => !x), 'sem refrão, nenhuma');
  assert.ok(barrasDoRefrao(300, 200).every((x) => !x));
  assert.equal(barrasDoRefrao(110, 116).filter(Boolean).length, 3, 'perto do fim, até ao fim');
}

assert.equal(ONDA_DE_EXEMPLO.length, BARRAS);
assert.ok(ONDA_DE_EXEMPLO.every((h) => h >= ALTURA_MINIMA && h <= 1));

// O Swift lê o ficheiro inteiro e dá um dB por barra; a ponte devolve [] sem ele.
{
  const swift = ler('modules/duotone-audio/ios/DuotoneAudioModule.swift');
  assert.match(swift, /AsyncFunction\("formaDaOnda"\) \{ \(uri: String, barras: Int\) -> \[Double\] in/);
  assert.match(swift, /private static func formaDaOnda\(_ url: URL, barras: Int\) throws -> \[Double\]/);
  assert.match(swift, /guard leitor\.status == \.completed else \{ return \[\] \}\n    return \(0\.\.<barras\)\.map/, 'uma leitura a meio não passa por onda');
  const ponte = ler('modules/duotone-audio/index.ts');
  assert.match(ponte, /export const temFormaDaOnda = typeof nativo\?\.formaDaOnda === 'function';/);
  assert.match(ponte, /await nativo\.formaDaOnda\(uri, barras\)/);
}

// Guardada no aparelho (nunca no Supabase), lida uma vez e só com a opção.
{
  const estado = ler('src/state/formaDaOnda.ts');
  assert.match(estado, /AsyncStorage\.setItem\(CHAVE, JSON\.stringify\(g\)\)/);
  assert.doesNotMatch(estado, /supabase|yt_cache/);
  assert.match(estado, /if \(quantoPoupar\(estadoDeEnergia\(\)\) === 'tudo'\) return;/, 'quente ou a poupar, não lê');
  assert.match(estado, /if \(!ligada \|\| !temFormaDaOnda\) return;/, 'sem a opção nem se lê o guardado');
}

// O leitor: a onda só com a opção, e a da música antiga não aparece na prévia da nova.
{
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.match(leitor, /grossa=\{ap\.barra === 'grossa'\} emOnda=\{ap\.barra === 'onda'\}/);
  assert.match(leitor, /const onda = useOndaDaFaixa\(faixa, emOnda, aberto\);/);
  assert.match(leitor, /aVista=\{aberto\} refraoS=\{null\} \{\.\.\.props\} \/>;/, 'na prévia, sem onda nem refrão');
  const barra = ler('src/components/ProgressBar.tsx');
  // As acesas andam com o MESMO valor nativo do preenchimento, e não há botão na onda.
  assert.match(barra, /transform: \[\{ translateX: avancoDoPreenchimento \}\] \}\]\}>\s*<Animated\.View style=\{\[styles\.ondaAcesa, \{ width, transform: \[\{ translateX: recuoDaOnda \}\] \}\]\}>/);
  assert.match(barra, /const recuoDaOnda = useMemo\(\(\) => Animated\.multiply\(avancoDoPreenchimento, -1\)/);
  assert.match(barra, /\{!emOnda \? \(\s*<Animated\.View\s*style=\{\[\s*styles\.knob/);
  // A risca de onde se está (2C): o mesmo valor nativo do botão, e só na onda.
  assert.match(barra, /\{emOnda \? \(\s*<Animated\.View pointerEvents="none" style=\{\[styles\.cursorDaOnda, \{ transform: \[\{ translateX: avancoDoBotao \}\] \}\]\} \/>/);
  assert.match(barra, /const ALTURA_DA_ONDA = 4 \+ 2 \* 12;/, 'a onda cabe na área de toque: o leitor não mexe');
  assert.match(ler('src/screens/PersonalizarScreen.tsx'), /nomes: \['Thin', 'Thick', 'Waveform'\], valores: \['fina', 'grossa', 'onda'\]/);
}

console.log('A barra em onda: lida uma vez do ficheiro, guardada no aparelho, o refrão na cor e a linha sem onda.');
