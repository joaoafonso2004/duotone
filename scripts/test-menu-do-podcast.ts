/**
 * Tirar um podcast da Library (14/12, o João: "não tem como remover um podcast da
 * library nem no iOS nem no Windows, no Windows não tem como fazer botão direito").
 * O menu de um seguido (src/lib/menuDoPodcast.ts), o botão direito e o "…" no PC,
 * segurar no iPhone, e o aviso com "Undo".
 *
 * Correr: node --experimental-strip-types scripts/test-menu-do-podcast.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FRASES_DO_PODCAST, menuDoPodcast } from '../src/lib/menuDoPodcast.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

console.log('\no menu');
caso('abrir e tirar, o tirar num grupo à parte e a vermelho', () => {
  const l = menuDoPodcast();
  assert.deepEqual(l.map((x) => x.id), ['abrir', 'tirar']);
  assert.equal(l[0].rotulo, 'Go to podcast');
  assert.equal(l[1].rotulo, 'Remove from library');
  assert.equal(l[1].perigo, true);
  assert.equal(l[1].inicioDeGrupo, true);
});
caso('as palavras são as de tirar um álbum ou uma playlist da biblioteca', () => {
  assert.equal(FRASES_DO_PODCAST.tirado, 'Removed from your library');
});

console.log('\ntirar');
caso('deixa de seguir já, com o aviso e um Undo que o volta a seguir', () => {
  const h = ler('src/hooks/usePodcast.ts');
  const f = h.slice(h.indexOf('export function tirarDaBiblioteca'));
  assert.match(f, /void alternarSeguir\(podcast\)\.catch\(\(e\) => avisarErro\(mensagemDeErro\(e, FRASES_DO_PODCAST\.falhou\)\)\);/);
  assert.match(f, /avisarRemocao\(\{\n\s+tipo: 'feito', texto: FRASES_DO_PODCAST\.tirado, detalhe: p\.titulo,/);
  assert.match(f, /desfazer: \(\) => \{ if \(!usePodcasts\.getState\(\)\.seguidos\.some\(\(x\) => x\.id === p\.id\)\) seguirOPodcast\(podcast\); \}/);
  // Um que já não se segue (dois toques) não faz nada: o alternar voltava a segui-lo.
  assert.match(f, /if \(!usePodcasts\.getState\(\)\.seguidos\.some\(\(x\) => x\.id === p\.id\)\) return;/);
});

console.log('\no PC');
caso('o botão direito e o "…" num seguido abrem o menu, onde está o rato', () => {
  const p = ler('src/desktop/paginas/PodcastPages.web.tsx');
  assert.match(p, /<View \{\.\.\.marcar\('podcast-seguido'\)\} \{\.\.\.\(\{ onContextMenu: aoMenu \} as any\)\}/);
  assert.match(p, /<IconButton name="ellipsis-horizontal" label=\{`More options for \$\{p\.titulo\}`\} onPress=\{\(\) => aoMenu\(\)\} foraDoTab \/>/);
  assert.match(p, /setMenu\(\{ p, ponto: pontoDoEvento\(ev\) \}\)/);
  assert.match(p, /linhas=\{menuDoPodcast\(\)\}/);
  assert.match(p, /else if \(id === 'tirar'\) tirar\(p\);/);
});
caso('a linha fecha-se antes de sair, e a que volta (o Undo) abre-se', () => {
  const p = ler('src/desktop/paginas/PodcastPages.web.tsx');
  assert.match(p, /<LinhaQueChega key=\{p\.id\} chegou=\{aberta\.current\} sai=\{aSair\.has\(p\.id\)\}>/);
  assert.match(p, /return <Revelar aberto=\{montada && !sai\}>\{children\}<\/Revelar>;/);
  assert.match(p, /tirarDaBiblioteca\(p\);[\s\S]{0,120}\}, FECHAR_A_LINHA_MS\);/);
});
caso('o "…" aparece no hover e a linha acende, pelo CSS', () => {
  const css = ler('src/desktop/casca.web.tsx');
  assert.match(css, /\[data-dt~="podcast-seguido"\]:hover\{ background-color/);
  assert.match(css, /\[data-dt~="podcast-seguido"\]:hover \[data-dt~="episodio-mais"\], \[data-dt~="podcast-seguido"\]:focus-within \[data-dt~="episodio-mais"\]\{ opacity: 1; \}/);
});

console.log('\no iPhone');
caso('segurar um seguido abre o menu junto da linha; a ação corre com o menu fora do ecrã', () => {
  const i = ler('src/components/PodcastsDaBiblioteca.tsx');
  assert.match(i, /onLongPress=\{\(\) => abrirMenu\(item\)\}/);
  assert.match(i, /v\.measureInWindow\(\(x, y, width, height\) => \{ if \(width > 0 && height > 0\) setMenu\(\{ p, ancora: \{ x, y, width, height \} \}\); \}\);/);
  assert.match(i, /<MenuFlutuante visivel=\{!!menu\}/);
  assert.match(i, /aoFechado=\{\(\) => \{\n\s+const e = escolha\.current;\n\s+escolha\.current = null;\n\s+if \(e\) fazer\(e\.id, e\.p\);/);
  assert.match(i, /else tirarDaBiblioteca\(p\);/);
  // Com o VoiceOver, o menu está nas ações da linha.
  assert.match(i, /accessibilityActions=\{\[\{ name: 'longpress', label: 'Options' \}\]\}/);
});
caso('tirar (ou o Undo) não é um salto: a lista desliza', () => {
  assert.match(ler('src/components/PodcastsDaBiblioteca.tsx'), /useSemSalto\(seguidos\.length\);/);
});

console.log('\no francês');
caso('as frases novas têm entrada', () => {
  const fr = ler('src/i18n/fr.ts');
  for (const k of ['Go to podcast', 'Remove from library', 'Removed from your library', 'More options for {0}', 'Options for {0}']) {
    assert.ok(fr.includes(`  "${k}": `), k);
  }
});

if (falhas) { console.error(`\n${falhas} falharam`); process.exit(1); }
console.log('\nOK');
