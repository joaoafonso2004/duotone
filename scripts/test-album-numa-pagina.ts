/**
 * Os álbuns abrem numa página (26/11, item 15 do plano de melhorias): era uma
 * folha. A página entra pelo quadrado quando há um cartão, a capa pousa no
 * `AlvoDoVoo`, as músicas entram em cascata e o voltar encolhe até ao cartão.
 *
 * Correr: node --experimental-strip-types scripts/test-album-numa-pagina.ts (com o registar-resolver)
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tituloDoDisco } from '../src/lib/albunsGuardados.ts';
import { menuDaPaginaDoAlbum } from '../src/lib/menuDoLancamento.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

caso('a página está nas pilhas e abre pelo quadrado', () => {
  const nav = ler('src/navigation/RootNavigator.tsx');
  assert.match(nav, /<Stack\.Screen name="Album" component=\{OnlineAlbum\} options=\{abrePorUmQuadrado\} \/>/);
  assert.match(nav, /Album: ParametrosDoAlbum;/);
  const abrir = ler('src/navigation/abrirAlbum.ts');
  assert.match(abrir, /entrarPeloQuadrado\(no as View, \{\n\s+capas: album\.capa \? \[album\.capa\] : \[\], raio: 12, destino: 'centro', navegar,/);
  assert.match(abrir, /if \(!no\) \{ navegar\(undefined\); return; \}/, 'sem cartão, entra como as outras');
});

caso('a página: a capa pousa, a cascata, o voltar ao cartão, o play de metal e o coração', () => {
  const p = ler('src/screens/AlbumScreen.tsx');
  assert.match(p, /<AlvoDoVoo style=\{\[styles\.capa, \{ width: lado, height: lado \}\]\}>/);
  assert.match(p, /const lado = Math\.min\(240, Math\.round\(width \* 0\.52\)\);/, 'o mesmo lado que a camada prevê');
  assert.match(p, /<LinhaEmCascata indice=\{index\}>/);
  assert.match(p, /const voltar = useVoltarDaPagina\(\);/);
  assert.match(p, /<PlayDeMetal lado=\{LADO_DO_PLAY\}/);
  assert.match(p, /alternarAlbumGuardado\(/);
  assert.match(p, /\(\{ tipo: 'album', nome: titulo, id: p\.id, capa: p\.capa \}\)/, 'o topo do leitor diz de onde vem, e o "Jump back in" volta cá');
});

caso('os quatro sítios que abriam a folha abrem a página', () => {
  const home = ler('src/screens/SearchScreen.tsx');
  assert.match(home, /const abrirLancamento = useCallback\(\(l: Lancamento\) => abrirAlbum\(navigation, \{ id: l\.id, titulo: l\.titulo, capa: l\.capa \}\)/);
  assert.doesNotMatch(home, /setAlbumAberto\(/);
  assert.match(ler('src/screens/LibraryGroupScreen.tsx'), /const abrirDisco = [\s\S]{0,120}abrirAlbum\(navigation, \{/);
  assert.match(ler('src/screens/AlbunsGuardadosScreen.tsx'), /onPress=\{\(e\) => abrirAlbum\(navigation, \{[^}]*\}, e\.currentTarget\)\}/, 'a sair do cartão');
  assert.match(ler('src/screens/ConversaScreen.tsx'), /aoAbrirAlbum=\{\(a\)=>abrirAlbum\(navigation,/);
});

caso('o ••• no lugar do "+" que parecia guardar o álbum (22/12)', () => {
  const p = ler('src/screens/AlbumScreen.tsx');
  assert.doesNotMatch(p, /name="add"/);
  assert.match(p, /icone="ellipsis-horizontal" label="More options"/);
  assert.match(p, /if \(!faixas\?\.length \|\| aGuardarLista\) return;/, 'um segundo toque não cria outra');
  const album = menuDaPaginaDoAlbum({ canal: false, semRede: false });
  assert.deepEqual(album.map((l) => l.rotulo), ['Add to queue', 'Save as playlist', 'Send to friends']);
  assert.deepEqual(menuDaPaginaDoAlbum({ canal: true, semRede: false }).map((l) => l.id), ['fila', 'guardar'], 'um canal não é um álbum que se mande');
  assert.deepEqual(menuDaPaginaDoAlbum({ canal: false, semRede: true }).map((l) => !!l.motivo), [false, true, true], 'pôr na fila não precisa da rede');
});

caso('um canal não deixa um círculo vazio no lugar do coração (22/12)', () => {
  assert.match(ler('src/screens/AlbumScreen.tsx'), /\{!eCanal \? <BotaoDeSeda [\s\S]{0,420}\/> : null\}/);
});

caso('o nome sem o tipo à frente ("Album - Whole Lotta Red")', () => {
  assert.equal(tituloDoDisco('Album - Whole Lotta Red'), 'Whole Lotta Red');
  assert.equal(tituloDoDisco('EP – Noite'), 'Noite');
  assert.equal(tituloDoDisco('Album'), 'Album');
  assert.equal(tituloDoDisco('Singles - 1994'), 'Singles - 1994');
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
