/**
 * O vidro do Windows na janela do PC (1/12, o C4 do PLANO-FEEDBACK; a maquete é a
 * docs/janela-do-pc-maquete.html): "Window effect" (Off / Mica / Acrylic) e a força,
 * com o Off de origem e igual a hoje. src/lib/vidroDaJanela.ts e as ligações à casca.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CHAVE_DA_FORCA, CHAVE_DO_EFEITO, FORCA_DE_ORIGEM, FORCAS, FRASES_DO_VIDRO, SUPERFICIE_SEM_VIDRO, brilhoDoPapel, camadas, fraseDoEfeito, lerEfeito, lerForca, opcoesDoEfeito,
} from '../src/lib/vidroDaJanela.ts';
import { DE_FORA } from '../src/lib/prefsFusao.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

console.log('\nas contas');
caso('Off é o de hoje: sem vidro e a superfície a 72%, seja qual for a força', () => {
  for (const [f] of FORCAS) assert.deepEqual(camadas('off', Number(f), true), { vidro: false, superficie: SUPERFICIE_SEM_VIDRO, capa: 1 });
  assert.equal(SUPERFICIE_SEM_VIDRO, 0.72);
});
caso('com vidro, a força vai para a superfície e para a cor da música', () => {
  assert.deepEqual(camadas('mica', 0.65, true), { vidro: true, superficie: 0.65, capa: 0.65 });
  assert.deepEqual(camadas('acrylic', 0.5, true), { vidro: true, superficie: 0.5, capa: 0.5 });
});
caso('com a janela ainda opaca (nasceu sem o efeito), nada muda até reiniciar', () => {
  assert.deepEqual(camadas('mica', 0.5, false), { vidro: false, superficie: SUPERFICIE_SEM_VIDRO, capa: 1 });
});
caso('as quatro forças da maquete, e o que não é uma delas é a de origem', () => {
  assert.deepEqual(FORCAS.map(([v, n]) => `${n} ${v}`), ['Solid 0.92', 'Default 0.8', 'Translucent 0.65', 'Clear 0.5']);
  assert.equal(FORCA_DE_ORIGEM, 0.8);
  assert.equal(lerForca('0.65'), 0.65);
  assert.equal(lerForca('0.72'), FORCA_DE_ORIGEM, 'a opção antiga não passa');
  assert.equal(lerForca(null), FORCA_DE_ORIGEM);
  assert.equal(lerEfeito('mica'), 'mica');
  assert.equal(lerEfeito('glass'), 'off');
  assert.equal(lerEfeito(undefined), 'off');
});
caso('as escolhas: o Off sempre, e só o que este Windows tem', () => {
  assert.deepEqual(opcoesDoEfeito(['mica', 'acrylic']), [['off', 'Off'], ['mica', 'Mica'], ['acrylic', 'Acrylic']]);
  assert.deepEqual(opcoesDoEfeito(['acrylic']), [['off', 'Off'], ['acrylic', 'Acrylic']], 'no Windows 10 não há Mica');
});
caso('a frase diz primeiro que falta reiniciar, depois o que faz', () => {
  const v = { efeito: 'acrylic' as const, transparente: true, suportados: ['mica', 'acrylic'] };
  assert.equal(fraseDoEfeito(v), FRASES_DO_VIDRO.efeito);
  assert.equal(fraseDoEfeito({ ...v, suportados: ['acrylic'] }), FRASES_DO_VIDRO.soAcrylic);
  assert.equal(fraseDoEfeito({ ...v, transparente: false }), FRASES_DO_VIDRO.reiniciar);
  assert.equal(fraseDoEfeito({ ...v, efeito: 'off', transparente: false }), FRASES_DO_VIDRO.efeito);
});
caso('o papel de parede do Mica: um claro escurece, um quase preto sobe, e nunca some', () => {
  assert.equal(brilhoDoPapel(1), 0.5);
  assert.equal(brilhoDoPapel(0.3), 1);
  assert.equal(brilhoDoPapel(0.045), 2.4, 'o do João a 13/12');
  assert.equal(brilhoDoPapel(0), 1);
  assert.equal(brilhoDoPapel(NaN), 1);
});
caso('é do aparelho: as duas chaves não vão para a conta', () => {
  assert.ok(DE_FORA.has(CHAVE_DO_EFEITO) && DE_FORA.has(CHAVE_DA_FORCA));
});

console.log('\nquem o pinta');
caso('a casca do Tauri: a janela só nasce transparente com um efeito guardado', () => {
  const main = ler('desktop/src/main.rs');
  assert.match(main, /construtor = match vidro::ao_criar\(app\.handle\(\)\) \{\n\s*(?:\s*\/\/.*\n)*\s*Some\(efeitos\) => construtor\.transparent\(true\)\.theme\(Some\(tauri::Theme::Dark\)\)\.effects\(efeitos\),\n\s*None => construtor\.background_color\(tauri::window::Color\(9, 9, 13, 255\)\),/);
  assert.match(main, /vidro::vidro_ler, vidro::vidro_definir, vidro::vidro_reiniciar, vidro::vidro_papel,/);
  const vidro = ler('desktop/src/vidro.rs');
  assert.match(vidro, /Efeito::Mica => Some\(EffectsBuilder::new\(\)\.effect\(Effect::MicaDark\)\.build\(\)\)/, 'o Mica escuro');
  assert.match(vidro, /if build >= PRIMEIRO_BUILD_DO_11 \{ vec!\["mica", "acrylic"\] \} else \{ vec!\["acrylic"\] \}/, 'o Mica só no 11');
  assert.match(vidro, /if !TRANSPARENTE\.load\(Ordering::SeqCst\) \{\n\s*return Ok\(json!\(\{ "aplicado": efeito == Efeito::Off \}\)\);/, 'com a janela opaca, pede reiniciar');
});
// 13/12, o João: "faz com que a app ignore as definições do windows".
caso('com a transparência do Windows desligada, quem pinta é a app', () => {
  const vidro = ler('desktop/src/vidro.rs');
  assert.match(vidro, /Efeito::Off => Pintor::Ninguem,\n\s*_ if transparencia => Pintor::Windows,\n\s*Efeito::Acrylic if ha_desfoque => Pintor::Desfoque,\n\s*_ => Pintor::Papel,/);
  assert.match(vidro, /"papel": PAPEL_PELA_PAGINA\.load\(Ordering::SeqCst\)\.then\(marca_do_papel\),/);
  const main = ler('desktop/src/main.rs');
  assert.equal(main.match(/vidro::conferir\(&j(?:anela)?\);/g)?.length, 2, 'ao abrir e ao ganhar o foco');
  // Por baixo do WebView2, e com o pincel que o Windows não pinta de cor lisa.
  const desfoque = ler('desktop/src/desfoque.rs');
  assert.match(desfoque, /CreateDesktopWindowTarget\(janela, false\)/);
  assert.match(desfoque, /compositor\.CreateBackdropBrush\(\)/);
  // O papel de parede vai pela ponte, nunca pelo servidor local.
  assert.doesNotMatch(ler('desktop/src/servidor.rs'), /TranscodedWallpaper|vidro/);
  for (const c of ['preview', 'producao']) assert.match(ler(`desktop/capabilities/${c}/default.json`), /"allow-vidro-papel"/);
  const nav = ler('src/navigation/RootNavigator.web.tsx');
  assert.match(nav, /\{camada\.vidro && vidro\.papel && <PapelDoWindows marca=\{vidro\.papel\} \/>\}/);
});
// 13/12, o João: "a app não se lembra da posição em que foi desligada nem do tamanho da janela".
caso('a janela: o Windows diz se está maximizada, e ao sair guarda-se logo', () => {
  const janela = ler('desktop/src/janela.rs');
  const mudou = janela.slice(janela.indexOf('pub fn mudou'), janela.indexOf('pub fn guardar_ja'));
  assert.match(mudou, /let maximizada = unsafe \{ IsZoomed\(h\) \}\.as_bool\(\);/);
  assert.doesNotMatch(mudou, /is_maximized\(/, 'o tao só o sabe depois do Moved');
  assert.match(mudou, /janela\.is_fullscreen\(\)\.unwrap_or\(false\)/, 'o ecrã ambiente não é o tamanho da janela');
  assert.match(ler('desktop/src/main.rs'), /if let tauri::RunEvent::Exit = evento \{\n\s*crate::janela::guardar_ja\(app\);/);
});
caso('a página: larga o fundo com o vidro à vista, antes do primeiro desenho também', () => {
  const casca = ler('src/desktop/casca.web.tsx');
  assert.match(casca, /html\[data-vidro\],html\[data-vidro\] body,html\[data-vidro\] #root\{background:transparent\}/);
  assert.match(casca, /if \(window\.duotoneDesktop\?\.definirVidro && localStorage\.getItem\(CHAVE_DO_VIDRO_NA_PAGINA\) === '1'\) \{/);
  assert.doesNotMatch(casca, /backdrop-filter\s*:|backdropFilter/, 'o vidro é do Windows, nunca da página');
  // 13/12 (relato: "fica exatamente igual, com o logo da app atrás"): a raiz opaca e a imagem
  // do logo desfocada ficavam por cima do vidro. Com ele, saem as duas.
  assert.match(casca, /html\[data-vidro\] \[data-dt~="raiz-da-app"\]\{background-color:transparent!important\}/);
  assert.match(casca, /html\[data-vidro\] \[data-dt~="raiz-da-app"\]>\[data-dt~="fundo-da-app"\]\{display:none!important\}/);
  const nav = ler('src/navigation/RootNavigator.web.tsx');
  assert.match(nav, /<View style=\{styles\.root\} \{\.\.\.marcar\(session \? 'raiz-da-app' : ''\)\}><View pointerEvents="none" style=\{StyleSheet\.absoluteFill\} \{\.\.\.marcar\('fundo-da-app'\)\}><Image source=\{require\('\.\.\/\.\.\/assets\/wallpaper\.png'\)\}/);
  assert.match(nav, /const camada = camadas\(vidro\.efeito, vidro\.forca, vidro\.transparente\);/);
  assert.match(nav, /<View pointerEvents="none" style=\{\[StyleSheet\.absoluteFill, \{ opacity: camada\.capa \}\]\}>\{corNaJanela && <FundoDaCapa/, 'a cor da música com a força');
  assert.doesNotMatch(nav, /pref:panelOpacity|duotone:panel-opacity/, 'a opção antiga saiu');
});
caso('as Definições: "Window effect" e, com ele ligado, "Window strength"; e o Restart', () => {
  const defs = ler('src/desktop/paginas/SettingsPage.web.tsx');
  assert.match(defs, /\{vidro \? <ChoiceLine label="Window effect"/, 'só com a casca do Tauri');
  assert.match(defs, /<Revelar aberto=\{!!vidro && vidro\.efeito !== 'off'\}>\{\(\) => <ChoiceLine label="Window strength"/);
  assert.match(defs, /description=\{fraseDoEfeito\(vidro\)\}/);
  assert.match(defs, /window\.duotoneDesktop\?\.reiniciarParaOVidro\?\.\(\)/);
  assert.doesNotMatch(defs, /label="Window" /, 'a linha antiga saiu');
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  O vidro da janela: todos os casos passaram.\n');
