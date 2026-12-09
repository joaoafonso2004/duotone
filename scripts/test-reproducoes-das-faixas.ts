/**
 * As reproduções de cada música (9/12, feedback de utilizadores: "number of views
 * per song" no álbum, no Newest e no About) -- src/lib/reproducoesDasFaixas.ts e
 * quem as mostra.
 *
 * Correr: node --experimental-strip-types scripts/test-reproducoes-das-faixas.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  anotarReproducoes, definirAoAnotar, juntarReproducoesGuardadas, MAXIMO_DE_REPRODUCOES, ouvirReproducoes,
  reproducoesDaFaixa, reproducoesParaGuardar, reporReproducoesParaTestes, versaoDasReproducoes,
} from '../src/lib/reproducoesDasFaixas.ts';
import { numeroDasReproducoes, textoDasReproducoes } from '../src/lib/ordemDoArtista.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const A = 'aaaaaaaaaaa', B = 'bbbbbbbbbbb';

// O índice.
reporReproducoesParaTestes();
anotarReproducoes(A, 2_431_906);
assert.equal(reproducoesDaFaixa(A), 2_431_906);
anotarReproducoes(A, '2500000');
assert.equal(reproducoesDaFaixa(A), 2_500_000, 'o viewCount da resposta vem em texto');
anotarReproducoes(B, null);
anotarReproducoes(B, -3);
anotarReproducoes(B, 'muitas');
anotarReproducoes('curto', 5);
assert.equal(reproducoesDaFaixa(B), null, 'o que não é um número não entra');
assert.equal(reproducoesDaFaixa('curto'), null, 'nem um id que não é de um vídeo');
assert.equal(reproducoesDaFaixa(null), null);

// Quem mostra ouve as mudanças; o mesmo número não acorda ninguém.
let acordou = 0;
const largar = ouvirReproducoes(() => { acordou++; });
const antes = versaoDasReproducoes();
anotarReproducoes(A, 2_500_000);
assert.equal(acordou, 0, 'o mesmo número não muda nada');
anotarReproducoes(B, 10);
assert.equal(acordou, 1);
assert.ok(versaoDasReproducoes() > antes);
largar();

// Guardar e ler do aparelho: o desta sessão fica por cima do guardado.
let gravou = 0;
definirAoAnotar(() => { gravou++; });
anotarReproducoes(B, 11);
assert.equal(gravou, 1, 'quem guarda é avisado');
juntarReproducoesGuardadas([[A, 1], ['ccccccccccc', 7], ['x', 1], 'lixo', [B, 'nao']]);
assert.equal(reproducoesDaFaixa(A), 2_500_000, 'o guardado não passa por cima do desta sessão');
assert.equal(reproducoesDaFaixa('ccccccccccc'), 7);
assert.equal(reproducoesParaGuardar().length, 3);
juntarReproducoesGuardadas('{lixo');
assert.equal(reproducoesParaGuardar().length, 3, 'lixo guardado não apaga nada');

// O teto: ficam as mais recentes.
reporReproducoesParaTestes();
for (let n = 0; n < MAXIMO_DE_REPRODUCOES + 5; n++) anotarReproducoes(`v${String(n).padStart(10, '0')}`, n);
assert.equal(reproducoesParaGuardar().length, MAXIMO_DE_REPRODUCOES);
assert.equal(reproducoesDaFaixa('v0000000000'), null, 'a mais antiga saiu');
assert.equal(reproducoesDaFaixa(`v${String(MAXIMO_DE_REPRODUCOES + 4).padStart(10, '0')}`), MAXIMO_DE_REPRODUCOES + 4);
reporReproducoesParaTestes();

// Os números como se mostram.
assert.equal(numeroDasReproducoes(2_431_906), '2.4M');
assert.equal(numeroDasReproducoes(1), '1');
assert.equal(numeroDasReproducoes(null), null);
assert.equal(textoDasReproducoes(812_340), '812K plays');

// De onde vêm: as respostas que já se liam, sem pedidos novos.
const ytMusic = ler('src/api/ytMusic.ts');
assert.match(ytMusic, /const reproducoes = lerReproducoes\(c\.reproducoes\);\n\s+anotarReproducoes\(c\.videoId, reproducoes\);/, 'as linhas de um álbum');
assert.match(ytMusic, /\.\.\.\(reproducoes != null \? \{ reproducoes \} : \{\}\)/, 'e vão no item, para a cópia do álbum');
assert.match(ler('src/api/youtube.ts'), /for \(const i of cached\.items\) anotarReproducoes\(i\.videoId, i\.reproducoes\);/, 'também da cópia');
assert.match(ler('src/api/albunsDoArtista.ts'), /for \(const c of cancoes\) anotarReproducoes\(c\.videoId, lerReproducoes\(c\.reproducoes\)\);/, 'as músicas de um artista');
assert.match(ler('src/api/ytstream.ts'), /anotarReproducoes\(videoId, data\?\.videoDetails\?\.viewCount\);/, 'a resposta que dá o som');
assert.match(ler('App.tsx'), /void instalarReproducoesGuardadas\(\);/, 'guardadas no aparelho desde o arranque');

// Quem mostra: o álbum (as duas), o About (as duas), pelo mesmo hook.
assert.match(ler('src/screens/AlbumScreen.tsx'), /contextLabel=\{reproducoes\.get\(item\.sourceId\)\}/, 'no iPhone, ao lado do artista (a A)');
const albumPc = ler('src/desktop/paginas/AlbumPage.web.tsx');
assert.match(albumPc, /caraDaLinha=\{comReproducoes \? reproducoesDaLinha : undefined\} larguraDaCara=\{96\} rotuloDaCara="Plays"/, 'no PC, a coluna Plays');
assert.match(ler('src/hooks/useSobreAMusica.ts'), /useSyncExternalStore\(ouvirReproducoes, \(\) => reproducoesDaFaixa\(idDoVideo\)\)/);
assert.match(ler('src/components/FolhaSobreAMusica.tsx'), /if \(reproducoes\) linhas\.push\(\{ rotulo: 'Plays', valor: reproducoes \}\);/);
assert.match(ler('src/desktop/SobreAMusica.web.tsx'), /d\.reproducoes != null \? \{ rotulo: 'Plays', valor: numeroDasReproducoes\(d\.reproducoes\)! \} : null/);

console.log('Reproduções: o índice, de onde vêm, e o álbum, o Newest e o About das duas.');
