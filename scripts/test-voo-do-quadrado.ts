/**
 * As páginas abrem com o deslizar nativo do iOS (8/12, o plano da fluidez; o João
 * escolheu-o depois de comparar com o Spotify). De 24/11 a 8/12 a capa voava do
 * cartão para o topo e a página abria por baixo, sem animação nativa, só quando a
 * cor tapava o ecrã: ~1 s em duas fases, com a página quase vazia a meio.
 *
 * Aqui prende-se que o toque navega JÁ, que nenhuma página pede `animation: 'none'`,
 * e que a camada do voo e o embrulho das páginas saíram.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { entrarPeloQuadrado } from '../src/state/vooDoQuadrado.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const existe = (f: string) => existsSync(new URL(`../${f}`, import.meta.url));

caso('o toque navega no próprio toque, sem medir nem esperar', () => {
  let navegou = 0;
  entrarPeloQuadrado(null, { destino: 'centro', capas: ['a'], navegar: () => { navegou++; } });
  assert.equal(navegou, 1, 'síncrono, uma vez');
  const quadrado = { measureInWindow: () => { throw new Error('não mede'); } };
  entrarPeloQuadrado(quadrado as never, { destino: 'larga', forma: 'circulo', navegar: () => { navegou++; } });
  assert.equal(navegou, 2);
});

caso('nenhuma página abre sem a animação nativa', () => {
  const nav = ler('src/navigation/RootNavigator.tsx');
  assert.doesNotMatch(nav, /abrePorUmQuadrado|animation: 'none'|CamadaDoQuadrado|PaginaDoQuadrado|voo/);
  for (const ecra of ['PlaylistDetail', 'Album', 'PastaDePlaylists', 'LibraryGroup', 'Prateleira']) {
    assert.match(nav, new RegExp(`<Stack\\.Screen name="${ecra}" component=\\{\\w+\\} />`), ecra);
  }
});

caso('a camada do voo e o voltar a deslizar saíram', () => {
  assert.equal(existe('src/components/CamadaDoQuadrado.tsx'), false);
  assert.equal(existe('src/components/VoltaADeslizar.tsx'), false);
  const pagina = ler('src/components/PaginaDoQuadrado.tsx');
  assert.doesNotMatch(pagina, /Animated|pedirFluidez|setOptions/);
  assert.match(pagina, /return \(\) => navigation\.goBack\(\);/);
});

caso('as portas continuam a passar pelo mesmo sítio, sem o voo nos parâmetros', () => {
  for (const f of ['src/screens/PlaylistsScreen.tsx', 'src/screens/ArtistsScreen.tsx', 'src/screens/SearchScreen.tsx', 'src/components/SocialProfileView.tsx']) {
    const s = ler(f);
    assert.match(s, /entrarPeloQuadrado\(/, f);
    assert.doesNotMatch(s, /\(voo\)|\{ voo \}|voo\?\{voo\}/, f);
  }
  assert.doesNotMatch(ler('src/navigation/destinos.tsx'), /voo/);
});

console.log(falhas ? `\n  ${falhas} caso(s) falharam.\n` : '\n  Todos os casos passaram.\n');
process.exit(falhas ? 1 : 0);
