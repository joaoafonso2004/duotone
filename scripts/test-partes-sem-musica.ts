/**
 * Saltar as partes que não são música (7/12, src/lib/partesSemMusica.ts): as regras
 * puras (que marcas se aceitam, o início e o fim que dão), o guardado no aparelho, e
 * como o leitor, as Definições e a folha "Start and end" as usam.
 *
 * Correr: node --experimental-strip-types scripts/test-partes-sem-musica.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  aparar, corteDasPartes, enderecoDoPedido, lerGuardado, MUSICA_MINIMA_S, partesDaResposta, precisaDePedir,
  prefixoDoPedido, VALIDADE_COM_MARCAS_MS, VALIDADE_SEM_MARCAS_MS, type EntradaSemMusica, type Parte,
} from '../src/lib/partesSemMusica.ts';
import { corteDaLinha } from '../src/lib/corteDaFaixa.ts';
import { efeitoDasPartesSemMusica } from '../src/lib/efeitoDasDefinicoes.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e: any) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.message}`); }
}

// O "Thriller" como a API o devolve (7/12): uma intro de 4:13, uma parte a meio e outra perto do fim.
const THRILLER = [
  { videoID: 'outroVideo1', segments: [{ category: 'music_offtopic', actionType: 'skip', segment: [0, 30], videoDuration: 200, votes: 3 }] },
  {
    videoID: 'sOnqjkJTMaA',
    segments: [
      { category: 'music_offtopic', actionType: 'skip', segment: [0, 253.179], videoDuration: 821.901, locked: 1, votes: 11 },
      { category: 'music_offtopic', actionType: 'skip', segment: [481.784, 508.178], videoDuration: 821.901, locked: 1, votes: 9 },
      { category: 'music_offtopic', actionType: 'skip', segment: [650.331, 726.469], videoDuration: 821.901, locked: 1, votes: 6 },
    ],
  },
];

console.log('\no pedido');
caso('só o prefixo do hash, só a categoria das partes sem música, só as de saltar', () => {
  assert.equal(prefixoDoPedido('6DB9ABCDEF'), '6db9');
  const url = enderecoDoPedido('6db9');
  assert.ok(url.startsWith('https://sponsor.ajay.app/api/skipSegments/6db9?'));
  assert.ok(url.includes(`categories=${encodeURIComponent('["music_offtopic"]')}`));
  assert.ok(url.includes(`actionTypes=${encodeURIComponent('["skip"]')}`));
  assert.ok(!url.includes('videoID'), 'o id do vídeo nunca sai do aparelho');
});

console.log('\nas marcas que se aceitam');
caso('da resposta com vários vídeos, só as deste', () => {
  const partes = partesDaResposta(THRILLER, 'sOnqjkJTMaA');
  assert.equal(partes.length, 3);
  assert.deepEqual(partes[0], [0, 253.179, 821.901]);
  assert.deepEqual(partesDaResposta(THRILLER, 'naoExiste00'), []);
});
caso('outras categorias, outras ações, votadas contra e partes ao contrário saem', () => {
  const partes = partesDaResposta([{ videoID: 'abc', segments: [
    { category: 'sponsor', actionType: 'skip', segment: [0, 10] },
    { category: 'music_offtopic', actionType: 'mute', segment: [0, 10] },
    { category: 'music_offtopic', actionType: 'skip', segment: [0, 10], votes: -1 },
    { category: 'music_offtopic', actionType: 'skip', segment: [0, 10], votes: -1, locked: 1 },
    { category: 'music_offtopic', actionType: 'skip', segment: [20, 10] },
    { category: 'music_offtopic', actionType: 'skip', segment: ['a', 10] },
  ] }], 'abc');
  assert.deepEqual(partes, [[0, 10, 0]], 'só a bloqueada pela moderação, apesar dos votos');
});
caso('uma resposta estranha não dá nada nem rebenta', () => {
  for (const r of [null, {}, 'texto', [null], [{ videoID: 'abc' }], [{ videoID: 'abc', segments: 'x' }]]) {
    assert.deepEqual(partesDaResposta(r, 'abc'), []);
  }
});

console.log('\no início e o fim que dão');
caso('o Thriller começa aos 4:13 e acaba no fim (as partes do meio ficam)', () => {
  const partes = partesDaResposta(THRILLER, 'sOnqjkJTMaA');
  assert.deepEqual(corteDasPartes(partes, 822), { inicioMs: 253_179, fimMs: null });
  assert.deepEqual(corteDaLinha(corteDasPartes(partes, 822), 822), { inicioS: 253.179, fimS: null });
});
caso('uma cena no fim passa a ser o fim', () => {
  assert.deepEqual(corteDasPartes([[200, 239.5, 240]], 240), { inicioMs: 0, fimMs: 200_000 });
});
caso('partes coladas juntam-se, nas duas pontas', () => {
  const partes: Parte[] = [[0, 12, 300], [12.5, 30, 300], [250, 280, 300], [280.4, 299.5, 300]];
  assert.deepEqual(corteDasPartes(partes, 300), { inicioMs: 30_000, fimMs: 250_000 });
  // Com um buraco de mais de 1 s, a segunda já é música pelo meio: não se junta.
  assert.deepEqual(corteDasPartes([[0, 12, 300], [20, 30, 300]], 300), { inicioMs: 12_000, fimMs: null });
});
caso('uma parte que não começa no zero não é intro', () => {
  assert.equal(corteDasPartes([[5, 40, 300]], 300), null);
  assert.deepEqual(corteDasPartes([[1.2, 40, 300]], 300), { inicioMs: 40_000, fimMs: null }, 'até 1,5 s conta como do início');
});
caso('marcas de outra versão do vídeo (outra duração) não servem', () => {
  assert.equal(corteDasPartes([[0, 40, 300]], 250), null);
  assert.deepEqual(corteDasPartes([[0, 40, 302]], 300), { inicioMs: 40_000, fimMs: null }, 'uns segundos de diferença servem');
});
caso('sem a nossa duração, usa a marcada; sem nenhuma, não há fim', () => {
  assert.deepEqual(corteDasPartes([[250, 300, 300]], null), { inicioMs: 0, fimMs: 250_000 });
  assert.equal(corteDasPartes([[250, 300, 0]], null), null);
  assert.deepEqual(corteDasPartes([[0, 40, 0]], null), { inicioMs: 40_000, fimMs: null });
});
caso(`a sobrar menos de ${MUSICA_MINIMA_S} s de música, as marcas estão erradas: toca tudo`, () => {
  assert.equal(corteDasPartes([[0, 280, 300]], 300), null);
  assert.equal(corteDasPartes([[0, 150, 300], [150.5, 300, 300]], 300), null, 'o vídeo todo marcado');
  assert.equal(corteDasPartes([[0, 100, 300], [120, 300, 300]], 300), null);
});
caso('sem partes nas pontas, nada', () => {
  assert.equal(corteDasPartes([], 300), null);
  assert.equal(corteDasPartes(null, 300), null);
  assert.equal(corteDasPartes([[100, 120, 300]], 300), null);
});

console.log('\no guardado no aparelho');
caso('com marcas vale 30 dias, sem marcas 7', () => {
  const agora = 1_000_000_000_000;
  assert.equal(precisaDePedir(undefined, agora), true);
  assert.equal(precisaDePedir({ p: [[0, 10, 100]], t: agora - VALIDADE_COM_MARCAS_MS + 1 }, agora), false);
  assert.equal(precisaDePedir({ p: [[0, 10, 100]], t: agora - VALIDADE_COM_MARCAS_MS - 1 }, agora), true);
  assert.equal(precisaDePedir({ p: [], t: agora - VALIDADE_SEM_MARCAS_MS + 1 }, agora), false);
  assert.equal(precisaDePedir({ p: [], t: agora - VALIDADE_SEM_MARCAS_MS - 1 }, agora), true);
});
caso('acima do teto ficam os vistos mais recentemente', () => {
  const entradas: Record<string, EntradaSemMusica> = { a: { p: [], t: 1 }, b: { p: [], t: 3 }, c: { p: [], t: 2 } };
  assert.deepEqual(Object.keys(aparar(entradas, 2)).sort(), ['b', 'c']);
  assert.equal(aparar(entradas, 5), entradas);
});
caso('o lido do disco só traz o que tem a forma certa', () => {
  const texto = JSON.stringify({ a: { p: [[0, 10, 100], [5, 2, 0], 'x'], t: 5 }, b: { p: 'x', t: 1 }, c: { t: 2 } });
  assert.deepEqual(lerGuardado(texto), { a: { p: [[0, 10, 100]], t: 5 } });
  assert.deepEqual(lerGuardado('{nao é json'), {});
  assert.deepEqual(lerGuardado(null), {});
});

console.log('\nas Definições');
caso('a frase diz quando salta na música que toca', () => {
  assert.equal(efeitoDasPartesSemMusica({ ligado: false, nestaMusica: true }), null);
  assert.match(efeitoDasPartesSemMusica({ ligado: true, nestaMusica: true }) ?? '', /this song/);
  assert.match(efeitoDasPartesSemMusica({ ligado: true, nestaMusica: false }) ?? '', /community/);
});
caso('a interface não nomeia o serviço (nem o vídeo de onde vem a música)', () => {
  const textos = [
    ler('src/lib/efeitoDasDefinicoes.ts'), ler('src/screens/SettingsScreen.tsx'), ler('src/desktop/paginas/SettingsPage.web.tsx'),
    ler('src/components/FolhaDoCorte.tsx'), ler('src/components/FolhaDoCorte.web.tsx'), ler('src/lib/rotulosDasDefinicoes.ts'),
  ].join('\n');
  for (const [, frase] of textos.matchAll(/'([^'\n]*(?:non-music|aren’t music)[^'\n]*)'/g)) {
    assert.doesNotMatch(frase, /SponsorBlock|YouTube/i, frase);
  }
  const fr = ler('src/i18n/fr.ts');
  for (const chave of ['Skip non-music parts', 'Start songs after spoken intros and stop before outros that aren’t music.',
    'Skipping the parts of this song that aren’t music', 'Intros and outros marked by the community · a start and end you set yourself wins',
    'The parts that aren’t music are skipped for you. Reset plays the whole song.']) {
    assert.ok(fr.includes(`"${chave}":`), `falta em fr.ts: ${chave}`);
  }
});
caso('o interruptor existe nas duas, com o mesmo nome', () => {
  assert.match(ler('src/lib/rotulosDasDefinicoes.ts'), /semMusica: 'Skip non-music parts',/);
  assert.match(ler('src/screens/SettingsScreen.tsx'), /<LinhaInterruptor icone="cut-outline" rotulo=\{ROTULOS\.semMusica\} valor=\{semMusica\}/);
  assert.match(ler('src/desktop/paginas/SettingsPage.web.tsx'), /<ToggleLine label=\{ROTULOS\.semMusica\}[^\n]*onChange=\{saltarPartesSemMusica\}/);
  assert.match(ler('src/lib/prefs.ts'), /export async function getSaltarPartesSemMusica\(\): Promise<boolean> \{\n\s+return getBool\(KEY_SALTAR_PARTES_SEM_MUSICA, true\);/, 'ligada de origem');
});

console.log('\no leitor');
caso('o corte à mão ganha sempre (o Reset incluído); sem ele, as marcas', () => {
  const player = ler('src/state/player.ts');
  // (Um episódio de podcast, 9/12, tem o seu corte antes: onde ficou, sem marcas.)
  assert.match(player, /if \(!faixa \|\| ouvirJuntos\(\) \|\| seguindoAmigo\(\)\) return null;\n(?:\s+\/\/[^\n]+\n\s+if \(faixa\.source === 'podcast'\) return corteDoEpisodio\(faixa\);\n)?\s+const linha = [^\n]+\n\s+\/\/[^\n]+\n\s+if \(!linha\) return corteSemMusica\(faixa, duracaoS \?\? faixa\.durationSeconds\);/,
    'na Jam e a seguir um amigo continua a não haver corte nenhum');
  const estado = ler('src/state/partesSemMusica.ts');
  assert.match(estado, /if \(usePlayer\.getState\(\)\.ajustesPorFaixa\[chaveDoCorte\(faixa\)\]\) return null;/);
  // A store do leitor não importa quem vai buscar as marcas: regista-se no arranque.
  assert.doesNotMatch(player, /from '\.\/partesSemMusica'/);
  assert.match(estado, /registarCorteSemMusica\(corteSemMusica\);/);
  assert.match(ler('App.tsx'), /ligarPartesSemMusica\(\);/);
});
caso('os motores não mudam: leem o corte pelo corteAoTocar, como o à mão', () => {
  for (const f of ['src/components/YouTubePlayerView.tsx', 'src/desktop/motorDeAudio.web.tsx', 'src/components/YouTubePlayerView.web.tsx']) {
    assert.doesNotMatch(ler(f), /partesSemMusica|corteSemMusica/, f);
  }
});
caso('o pedido: só sem rede não, um por vídeo, com prazo, e falhas em pausa', () => {
  const estado = ler('src/state/partesSemMusica.ts');
  assert.match(estado, /if \(useConnectivity\.getState\(\)\.offline\) return;/);
  assert.match(estado, /aPedir\.has\(id\)/);
  assert.match(estado, /setTimeout\(\(\) => controlo\.abort\(\), ESPERA_DO_PEDIDO_MS\)/);
  assert.match(estado, /falhou\.set\(id, Date\.now\(\)\)/);
  assert.match(estado, /resposta\.status === 404 \? \[\]/, 'o 404 é "sem marcas", não uma falha');
  // A seguinte vê-se logo a seguir à que toca: quando chega a vez dela, já se sabe.
  assert.match(estado, /if \(eDoYouTube\(atual\)\) await verFaixa\(atual\);\n\s+if \(eDoYouTube\(seguinte\)\) await verFaixa\(seguinte\);/);
});
caso('marcas que chegam tarde só puxam nos primeiros segundos da intro', () => {
  const estado = ler('src/state/partesSemMusica.ts');
  assert.match(estado, /if \(inicio <= 0 \|\| p\.positionMs > 10_000 \|\| p\.positionMs >= inicio - 1000\) return;/);
  assert.match(estado, /if \(p\.activeBackend === 'resolving'\) return;/);
});
caso('a folha "Start and end" mostra o que se salta sozinho, e o Reset desliga-o nessa música', () => {
  for (const f of ['src/components/FolhaDoCorte.tsx', 'src/components/FolhaDoCorte.web.tsx']) {
    const folha = ler(f);
    assert.match(folha, /const corte = corteDaLinha\(linha, duracaoS\) \?\? automatico;/, f);
    assert.match(folha, /automatico \? 'The parts that aren’t music are skipped for you\. Reset plays the whole song\.'/, f);
  }
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam`); process.exit(1); }
console.log('\nPartes sem música: todos os casos passaram.');
