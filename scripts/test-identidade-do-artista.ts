/**
 * Quem é o artista de uma página aberta a partir de uma música (15/12, o João:
 * "isto nao reconhece diferentes isaks"). O "Isak" de "Goodbye To A Lover Again",
 * que um amigo ouvia, abria a página do Isak português da biblioteca: a página só
 * conhecia o nome. Fase 1: o ID do artista do catálogo (o Deezer) guarda-se por
 * música (`supabase/artista-do-catalogo.sql`). Fase 2: o link do artista de uma
 * música leva a música, e a página decide por ela (`lib/identidadeDoArtista.ts`,
 * `hooks/useIdentidadeDoArtista.ts`).
 *
 * Correr: node --experimental-strip-types scripts/test-identidade-do-artista.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decidirPelosCanais, decidirPelosIds, provasDaPagina } from '../src/lib/identidadeDoArtista.ts';
import { rotaNoIphone, rotaNoPc } from '../src/lib/destinos.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

type F = { source: string; sourceId: string; titulo: string; id: number | null };
const f = (sourceId: string, id: number | null, titulo = sourceId): F => ({ source: 'youtube', sourceId, titulo, id });
const idDe = (t: F) => t.id;
const PT = 1001; // o Isak português (o da biblioteca)
const OUTRO = 2002; // o Isak de "Goodbye To A Lover Again"

console.log('decidirPelosIds');

caso('o Isak de um amigo: outro ID, a página é a dele e sem as músicas do da biblioteca', () => {
  const biblioteca = [f('calipo', PT), f('jon', PT), f('a3', null)];
  const d = decidirPelosIds(OUTRO, biblioteca, idDe, false);
  assert.deepEqual(d, { pelaMusica: true, faixas: [] });
});

caso('o mesmo artista: a página de sempre, sem as que se sabe serem de outro', () => {
  const biblioteca = [f('calipo', PT), f('jon', PT), f('sem-id', null), f('de-outro', OUTRO)];
  const d = decidirPelosIds(PT, biblioteca, idDe, false)!;
  assert.equal(d.pelaMusica, false);
  assert.deepEqual(d.faixas.map((t) => t.sourceId), ['calipo', 'jon', 'sem-id']);
});

caso('uma biblioteca com os dois: a página do da música só com as dele', () => {
  const biblioteca = [f('calipo', PT), f('jon', PT), f('goodbye', OUTRO)];
  const d = decidirPelosIds(OUTRO, biblioteca, idDe, true)!;
  assert.equal(d.pelaMusica, true);
  assert.deepEqual(d.faixas.map((t) => t.sourceId), ['goodbye']);
});

caso('num empate ganha o da música', () => {
  const d = decidirPelosIds(OUTRO, [f('a', PT), f('b', OUTRO)], idDe, true)!;
  assert.equal(d.pelaMusica, false);
  assert.deepEqual(d.faixas.map((t) => t.sourceId), ['b']);
});

caso('sem IDs na biblioteca: a música que lá está é deste nome; a de fora vai aos canais', () => {
  const biblioteca = [f('a', null), f('b', null)];
  assert.deepEqual(decidirPelosIds(OUTRO, biblioteca, idDe, true), { pelaMusica: false, faixas: biblioteca });
  assert.equal(decidirPelosIds(OUTRO, biblioteca, idDe, false), null);
});

caso('sem o ID da música: a da biblioteca fica; a de fora vai aos canais', () => {
  const biblioteca = [f('a', PT)];
  assert.deepEqual(decidirPelosIds(null, biblioteca, idDe, true), { pelaMusica: false, faixas: biblioteca });
  assert.equal(decidirPelosIds(null, biblioteca, idDe, false), null);
});

caso('ninguém com este nome na biblioteca: a página é a do artista da música', () => {
  assert.deepEqual(decidirPelosIds(null, [], idDe, false), { pelaMusica: true, faixas: [] });
  assert.deepEqual(decidirPelosIds(OUTRO, [], idDe, false), { pelaMusica: true, faixas: [] });
});

console.log('decidirPelosCanais');

caso('dois canais diferentes são dois artistas', () => {
  assert.deepEqual(decidirPelosCanais('UCoutro', 'UCdaBiblioteca', [f('a', null)]), { pelaMusica: true, faixas: [] });
});

caso('o mesmo canal, ou sem um deles (sem rede): a página de sempre', () => {
  const b = [f('a', null)];
  assert.deepEqual(decidirPelosCanais('UCx', 'UCx', b), { pelaMusica: false, faixas: b });
  assert.deepEqual(decidirPelosCanais(null, 'UCx', b), { pelaMusica: false, faixas: b });
  assert.deepEqual(decidirPelosCanais('UCx', undefined, b), { pelaMusica: false, faixas: b });
});

console.log('provasDaPagina');

caso('pela música: ela primeiro, sem se repetir', () => {
  const musica = f('goodbye', OUTRO);
  const p = provasDaPagina({ pelaMusica: true, faixas: [f('goodbye', OUTRO), f('outra', OUTRO)] }, musica);
  assert.deepEqual(p.map((t) => t.sourceId), ['goodbye', 'outra']);
});

caso('a de sempre: as da biblioteca; sem nenhuma, a música', () => {
  const b = [f('calipo', PT)];
  assert.deepEqual(provasDaPagina({ pelaMusica: false, faixas: b }, f('calipo', PT)), b);
  assert.deepEqual(provasDaPagina({ pelaMusica: false, faixas: [] }, f('x', null)).map((t) => t.sourceId), ['x']);
});

console.log('as rotas levam a música');

caso('o destino do artista com e sem a música', () => {
  const musica = {
    id: 'na-base', source: 'youtube' as const, sourceId: 'goodbye', title: 'Goodbye To A Lover Again', artist: 'Isak',
    album: null, artworkUrl: 'https://i.ytimg.com/x.jpg', durationSeconds: 200,
  };
  assert.deepEqual(rotaNoPc({ tipo: 'artista', nome: 'Isak' }), { name: 'artist', value: 'Isak' });
  const pc = rotaNoPc({ tipo: 'artista', nome: 'Isak', musica }) as any;
  assert.equal(pc.musica.sourceId, 'goodbye');
  assert.equal('id' in pc.musica, false, 'só o que a identifica: a rota compara-se por JSON');
  const ios = rotaNoIphone({ tipo: 'artista', nome: 'Isak', musica }) as any;
  assert.equal(ios.params.musica.sourceId, 'goodbye');
  assert.deepEqual(rotaNoIphone({ tipo: 'artista', nome: 'Isak' }), { onde: 'pilha', ecra: 'LibraryGroup', params: { type: 'artist', name: 'Isak' } });
});

console.log('os links do artista de uma música levam-na');

caso('PC: a barra, o Now Playing, o menu, o About, o Discover e as linhas das tabelas', () => {
  assert.match(ler('src/desktop/casca.web.tsx'), /irPara\(\{ tipo: 'artista', nome: n, \.\.\.\(m \? \{ musica: m \} : \{\}\) \}\)/);
  const np = ler('src/desktop/paginas/NowPlayingPage.web.tsx');
  assert.equal((np.match(/name: 'artist', value: [^}]*musica: musicaDoLink\(track\)/g) ?? []).length, 3, 'os três links do Now Playing');
  assert.match(ler('src/navigation/RootNavigator.web.tsx'), /case 'ver-artista':[^\n]*musica: musicaDoLink\(t\)/);
  assert.match(ler('src/desktop/SobreAMusica.web.tsx'), /irPara\(\{ tipo: 'artista', nome: d\.nome, musica: track \}\)/);
  assert.match(ler('src/desktop/paginas/DescobrirPage.web.tsx'), /aoArtista=\{\(\) => irPara\(\{ tipo: 'artista', nome: carta\.artista, \.\.\.\(faixa \? \{ musica: faixa \} : \{\}\) \}\)\}/);
  const ui = ler('src/desktop/ui.web.tsx');
  assert.match(ui, /<ArtistasLigados [^>]*musica=\{track\}/, 'a coluna do artista nas tabelas');
  assert.match(ui, /irPara\(\{ tipo: 'artista', nome: n, \.\.\.\(musica \? \{ musica \} : \{\}\) \}\)/);
  const pagina = ler('src/navigation/RootNavigator.web.tsx').match(/<ArtistPage\b[^>]*>/)?.[0] ?? '';
  assert.match(pagina, /name=\{route\.value\} musica=\{route\.musica\}/);
  assert.match(pagina, /key=\{chaveDaIdentidade\(route\.value, route\.musica\)\}/,
    'cada identidade tem o seu próprio estado, mesmo entre artistas com o mesmo nome');
});

caso('iPhone: o leitor, o menu, o About, a folha do amigo e o Discover', () => {
  assert.match(ler('src/components/PlayerRoot.tsx'), /irParaNoIphone\(\{ tipo: 'artista', nome, \.\.\.\(current \? \{ musica: current \} : \{\}\) \}\)/);
  assert.match(ler('src/components/TrackActionsSheet.tsx'), /tipo: 'artista', nome: artistasDoNome\(nomeDoArtista\)\[0\] \?\? nomeDoArtista, musica: t \}/);
  assert.match(ler('src/components/FolhaSobreAMusica.tsx'), /\.\.\.\(nome === d\.nome \? \{ musica: track \} : \{\}\)/, 'um parecido vai pelo nome');
  assert.match(ler('src/components/FolhaDoAmigo.tsx'), /tipo: 'artista', nome: displayArtist\(faixa\), musica: faixa \}/);
  assert.match(ler('src/screens/DescobrirScreen.tsx'), /irPara\(\{ tipo: 'artista', nome: c\.artista, \.\.\.\(f \? \{ musica: f \} : \{\}\) \}\)/);
});

console.log('as páginas decidem pela identidade');

caso('as duas páginas: o canal pelas provas da identidade, e nada pelo nome num homónimo', () => {
  for (const ficheiro of ['src/desktop/paginas/BibliotecaPages.web.tsx', 'src/screens/LibraryGroupScreen.tsx']) {
    const s = ler(ficheiro);
    assert.match(s, /useIdentidadeDoArtista\(name, /, ficheiro);
    assert.match(s, /paginaDoArtista\(name, identidade\.provas\)/, ficheiro);
    assert.match(s, /useVizinhancaDoArtista\(name, tracks, [^)]*!pelaMusica\)/, `${ficheiro}: sem os parecidos do nome num homónimo`);
    assert.match(s, /pelaMusica \? SEM_FAIXAS : /, `${ficheiro}: sem a pesquisa pelo nome num homónimo`);
    assert.match(s, /identidade\.doCatalogo\?\.foto/, `${ficheiro}: a foto pelo ID`);
  }
  assert.match(ler('src/screens/LibraryGroupScreen.tsx'), /if \(fotoDoCanal && !pelaMusica\) lembrarFotoDoCanal/,
    'a foto do canal de um homónimo não fica como a do da biblioteca');
  const navegador = ler('src/navigation/RootNavigator.web.tsx');
  assert.match(navegador, /const fotoDaCor = useFotoDaIdentidade\(\(s\) => \(s\.chave === chaveDaCor \? s\.foto : null\)\);/,
    'a janela recebe a foto decidida pela página com a mesma chave');
  assert.doesNotMatch(navegador, /useFotoDoArtista\(/, 'a janela usa a escolha da página também quando ela abre pelo nome');
});

console.log('fase 1: o ID do artista no catálogo');

caso('o Deezer dá o ID e ele guarda-se, lê-se e completa as linhas antigas', () => {
  const cat = ler('src/api/catalogo.ts');
  assert.match(cat, /artistaId: typeof d\.artist\?\.id === 'number' && d\.artist\.id > 0 \? d\.artist\.id : null/);
  assert.match(cat, /artistaId: candidato\.artistaId \?\? null/);
  const api = ler('src/api/catalogoDeFaixas.ts');
  assert.match(api, /\.\.\.\(temArtistaId \? \['artista_id'\] : \[\]\)/, 'lê a coluna');
  assert.match(api, /artista_id: idValido\(faixa\.artistaId\) \? faixa\.artistaId! : null/, 'escreve-a');
  assert.match(api, /if \(temArtistaId\) temArtistaId = false;\n\s+else temGeneroEAno = false;/, 'sem o SQL, a leitura desliga-a e repete');
  assert.match(api, /const semId = linhas\.map\(\(\{ artista_id: _id, \.\.\.resto \}\) => resto\);/, 'sem o SQL, a escrita repete sem ela');
  assert.match(api, /supabase\.rpc\('completar_artistas_do_catalogo', \{ linhas \}\)/);
  const estado = ler('src/state/catalogoDeFaixas.ts');
  assert.match(estado, /const IDS_POR_VEZ = 6;/);
  assert.match(estado, /if \(!porConhecer\.length\) \{ void completarIdsDosArtistas\(uteis\); return; \}/, 'aos poucos, mesmo sem nada novo');
});

caso('o SQL: uma coluna, e a função só preenche um ID vazio da mesma linha e do mesmo nome', () => {
  const sql = ler('supabase/artista-do-catalogo.sql');
  assert.match(sql, /add column if not exists artista_id bigint/);
  assert.match(sql, /where t\.artista_id is null/);
  assert.match(sql, /and t\.artist = l->>'artist'/);
  assert.match(sql, /jsonb_array_length\(linhas\) > 100/);
  assert.match(sql, /revoke all on function public\.completar_artistas_do_catalogo\(jsonb\) from public, anon;/);
  assert.match(sql, /security definer\nset search_path = public, pg_catalog/);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntodos os casos passaram');
