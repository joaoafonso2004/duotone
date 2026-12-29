// O Discover (8/12): as cartas do feed e a passagem à seguinte (lib/feedDescobrir.ts),
// e o separador no lugar dos Artists, com os artistas na Library.
import { corteDasBarras, FAIXAS_DA_LEITURA } from '../src/lib/barrasDaCapa.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { capaQuadradaGrande } from '../src/lib/capaGrande.ts';
import {
  ABAS_DO_FEED, acabouPorSi, cartaoDepoisDoGesto, cartasDoNovo, cartasDosAmigos, cartasParaTi, ESPACO_DO_ARTISTA, faixaDaCarta, MAX_CARTAS,
  CARTAS_ANTES_DO_FIM, chaveDaCartaDaFaixa, musicaDoLancamento, continuarOFeed, fonteDaSessao, POUCAS_POR_VER_NO_FIM, lerVistasGuardadas, MAXIMO_DE_VISTAS, POUCAS_POR_VER_AO_ABRIR, VISTAS_LEMBRADAS_MS,
  lugarNaAba, nadaDeNovo, naoVistasPrimeiro, PADRAO_PARA_TI, partesDoTitulo, posicaoDoRefraoMs, PUXAR_PARA_REFRESCAR, puxouParaRefrescar, textoDaContagem, tituloDoCartao, variar,
} from '../src/lib/feedDescobrir.ts';
import { jaTens } from '../src/lib/jaTens.ts';
import { FICHAS_DA_BIBLIOTECA } from '../src/lib/fichasDaBiblioteca.ts';
import { LINHAS_DO_VERSO, LUZ_DAS_QUE_VEM, linhaQueSoa, linhasDoVerso, luzDoVerso } from '../src/lib/versoDoDescobrir.ts';

const ler = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const t = (id: string, artist = 'A') => ({ source: 'youtube' as const, sourceId: id, title: `T ${id}`, artist, album: null, artworkUrl: null, durationSeconds: 200 });
const nome = { titulo: (x: { title: string }) => x.title, artista: (x: { artist: string | null }) => x.artist ?? '' };

console.log('as cartas');
caso('For you: as fontes pelo padrão, sem repetir, e uma vazia passa a vez', () => {
  const c = cartasParaTi({ descobrir: [t('a'), t('b'), t('c'), t('d')], amigos: [t('f1'), t('b')], raros: [t('r1'), t('r2')] }, nome);
  assert.deepEqual(c.map((x) => x.faixa?.sourceId), ['a', 'b', 'f1', 'c', 'r1', 'd', 'r2']);
  assert.equal(c[2].porque, 'Loved by your friends');
  assert.equal(c[4].porque, 'Rare find · new to you');
  assert.equal(c[0].porque, 'Close to artists you play');
});
caso('For you: as que nunca ouviste dos teus artistas entram duas vezes em cada oito (10/12)', () => {
  assert.deepEqual([...PADRAO_PARA_TI], ['descobrir', 'dosTeus', 'amigos', 'descobrir', 'raros', 'dosTeus', 'descobrir', 'amigos']);
  const c = cartasParaTi({ descobrir: [t('a'), t('b'), t('c')], dosTeus: [t('u1'), t('u2')], amigos: [t('f1')], raros: [t('r1')] }, nome);
  assert.deepEqual(c.map((x) => x.faixa?.sourceId), ['a', 'u1', 'f1', 'b', 'r1', 'u2', 'c']);
  assert.equal(c[1].porque, 'Not heard yet · from your artists');
  assert.equal(c[1].tipo, 'dosTeus');
});
caso('For you tem teto e salta o que já é teu', () => {
  const muitas = Array.from({ length: 100 }, (_, i) => t(`x${i}`));
  assert.equal(cartasParaTi({ descobrir: muitas, amigos: muitas, raros: muitas }, nome).length, MAX_CARTAS);
  const pistas = { generoDe: () => null, artistaDe: (x: { sourceId: string }) => x.sourceId, guardada: (x: { sourceId: string }) => x.sourceId === 'b' };
  const c = cartasParaTi({ descobrir: [t('a'), t('b'), t('c')], amigos: [], raros: [] }, nome, pistas);
  assert.deepEqual(c.map((x) => x.faixa?.sourceId), ['a', 'c']);
});

console.log('\na variedade (8/12: não só um tipo de música)');
const comGenero = (id: string, artista: string, genero: string | null) => ({ ...t(id, artista), genero });
const pistasDe = { generoDe: (x: any) => x.genero ?? null, artistaDe: (x: any) => x.artist ?? '' };
const cartasDe = (xs: any[]) => xs.map((x) => ({ chave: x.sourceId, porque: '', titulo: x.title, artista: x.artist, capa: null, faixa: x }));
caso('o mesmo artista nunca a menos de seis cartas, quando há alternativa', () => {
  const xs = [comGenero('1', 'A', null), comGenero('2', 'A', null), comGenero('3', 'B', null), comGenero('4', 'C', null),
    comGenero('5', 'D', null), comGenero('6', 'E', null), comGenero('7', 'F', null), comGenero('8', 'G', null)];
  const r = variar(cartasDe(xs), pistasDe).map((c) => c.faixa!.artist);
  const i = r.indexOf('A'), j = r.lastIndexOf('A');
  assert.ok(j - i >= ESPACO_DO_ARTISTA, `A em ${i} e ${j}: ${r.join(',')}`);
});
caso('nunca três do mesmo género seguidas, quando há outro', () => {
  const xs = ['1', '2', '3', '4', '5'].map((id) => comGenero(id, `t${id}`, 'trap')).concat([comGenero('6', 'r', 'rnb'), comGenero('7', 's', 'rock')]);
  const r = variar(cartasDe(xs), pistasDe).map((c) => (c.faixa as any).genero);
  for (let i = 2; i < 5; i++) assert.ok(!(r[i] === 'trap' && r[i - 1] === 'trap' && r[i - 2] === 'trap'), r.join(','));
});
caso('nenhum género passa de metade do feed: o que sobra vai para o fim', () => {
  const xs = Array.from({ length: 8 }, (_, i) => comGenero(`t${i}`, `a${i}`, 'trap'))
    .concat(Array.from({ length: 4 }, (_, i) => comGenero(`o${i}`, `b${i}`, i % 2 ? 'rnb' : 'drill')));
  const r = variar(cartasDe(xs), pistasDe).map((c) => (c.faixa as any).genero);
  const primeiras = r.slice(0, 8);
  assert.ok(primeiras.filter((g) => g === 'trap').length <= 6, r.join(','));
  assert.deepEqual(r.slice(-2), ['trap', 'trap'], 'o excesso vai para o fim, sem se perder');
  assert.equal(r.length, 12);
});
caso('New: uma carta por lançamento, sem música até chegar à frente', () => {
  const l = { id: 'OLAK1', titulo: 'Disco', tipo: 'Album', ano: '2026', capa: 'c.jpg', artista: 'Yeat', chave: 'yeat' };
  const [c] = cartasDoNovo([{ lancamento: l, novo: true }]);
  assert.equal(c.faixa, null);
  assert.equal(c.porque, 'New from Yeat');
  assert.equal(c.lancamento, l);
});
caso('Friends: o que estão a ouvir, uma carta por música', () => {
  const m = { source: 'youtube' as const, sourceId: 'z', title: 'Patek', artist: 'Future', artworkUrl: null, durationSeconds: null };
  const c = cartasDosAmigos([{ friendId: '1', nome: 'RATON', musica: m }, { friendId: '2', nome: 'Outro', musica: m }], nome);
  assert.equal(c.length, 1);
  assert.equal(c[0].porque, 'RATON is playing this');
});
caso('a música de um lançamento é a do artista dele', () => {
  const fs = [t('1', 'Convidado'), t('2', 'Yeat')];
  assert.equal(faixaDaCarta(fs, 'Yeat', (x) => x.artist ?? '')?.sourceId, '2');
  assert.equal(faixaDaCarta(fs, 'Ninguém', (x) => x.artist ?? '')?.sourceId, '1');
  assert.equal(faixaDaCarta([], 'x', () => ''), null);
});
// 13/12, relato: "a app recomendou-me uma música que eu já tenho favoritada na aba New".
caso('New: um single que já é teu não entra, e um álbum espera por se lhe lerem as músicas', () => {
  const l = (id: string, titulo: string, tipo = 'Single') => ({ id, titulo, tipo, ano: '2026', capa: null, artista: '2hollis', chave: '2hollis' });
  const itens = [l('1', 'Spring (Love Me)'), l('2', 'Outra'), l('3', 'Disco', 'Album')].map((lancamento) => ({ lancamento, novo: true }));
  assert.deepEqual(cartasDoNovo(itens, (x) => x.id === '1').map((c) => c.chave), ['l:2', 'l:3']);
  assert.equal(cartasDoNovo(itens).length, 3);
});
caso('New: do disco fica a primeira que ainda não é tua; com todas guardadas, a carta sai', () => {
  const fs = [t('1', 'Yeat'), t('2', 'Convidado'), t('3', 'Yeat')];
  const de = (guardadas: string[]) => musicaDoLancamento(fs, 'Yeat', (x) => x.artist ?? '', (x) => guardadas.includes(x.sourceId));
  assert.deepEqual([de([]).faixa?.sourceId, de([]).tua], ['1', false]);
  assert.deepEqual([de(['1']).faixa?.sourceId, de(['1']).tua], ['3', false]);
  assert.deepEqual([de(['1', '3']).faixa?.sourceId, de(['1', '3']).tua], ['2', false]);
  assert.deepEqual([de(['1', '2', '3']).faixa?.sourceId, de(['1', '2', '3']).tua], ['1', true]);
  assert.deepEqual(musicaDoLancamento([], 'Yeat', () => '', () => true), { faixa: null, tua: false }, 'um disco que veio vazio não é teu');
});
caso('já a tens: a mesma música noutro upload conta, um remix ou outra música não', () => {
  const com = (title: string, artist: string) => ({ ...t('g', artist), title });
  const gostadas = [com('2hollis - Spring (Love Me) (Official Video)', '2hollis'), com('Forever Ever', 'Trippie Redd - Topic'), com('猫を抱いてるマドモワゼル', 'Kazuhiko Kato')];
  assert.equal(jaTens(gostadas, { titulo: 'Spring (Love Me)', artista: '2hollis' }), true);
  assert.equal(jaTens(gostadas, { titulo: 'Forever Ever', artista: 'Trippie Redd' }), true);
  assert.equal(jaTens(gostadas, { titulo: 'Forever Ever (Remix)', artista: 'Trippie Redd' }), false, 'outra versão é novidade');
  assert.equal(jaTens(gostadas, { titulo: 'Forever Ever', artista: 'Outro' }), false, 'de outro artista');
  assert.equal(jaTens(gostadas, { titulo: 'アルカンシェル', artista: 'Kazuhiko Kato' }), false, 'sem letras latinas não se adivinha');
  assert.equal(jaTens([], { titulo: 'Spring', artista: '2hollis' }), false);
});
caso('New: as duas páginas filtram, e a carta só sai se ainda não se viu', () => {
  for (const [f, passar] of [['src/desktop/paginas/DescobrirPage.web.tsx', 'ir'], ['src/screens/DescobrirScreen.tsx', 'mudarPara']]) {
    const p = ler(f);
    assert.ok(p.includes('novas = cartasDoNovo(lancamentos, lancamentoJaGuardado);'), f);
    assert.ok(p.includes('musicaDoLancamento(fs, l.chave, chaveDoArtistaPrincipal, jaGuardada);'), f);
    assert.ok(p.includes("if (novas.length && vistasLidas && focado && (aba !== 'novo' || guardadasLidas)) fixas.set(aba, novas);"), f);
    assert.ok(p.includes(`if (p > indiceRef.current || (p === 0 && n === 1)) setSaltadas((s) => new Set(s).add(chave));\n    else if (p === indiceRef.current) ${passar}(p + 1 < n ? p + 1 : p - 1);`), f);
  }
});
caso('cada carta sabe de onde vem (o círculo da pílula), e a do amigo leva a cara dele', () => {
  const c = cartasParaTi({ descobrir: [t('a')], amigos: [t('f1')], raros: [t('r1')] }, nome);
  const tipoDe = (id: string) => c.find((x) => x.faixa?.sourceId === id)?.tipo;
  assert.deepEqual([tipoDe('a'), tipoDe('f1'), tipoDe('r1')], ['descobrir', 'amigos', 'raros']);
  const l = { id: 'OLAK1', titulo: 'Disco', tipo: 'Album', ano: '2026', capa: null, artista: 'Yeat', chave: 'yeat' };
  assert.equal(cartasDoNovo([{ lancamento: l, novo: true }])[0].tipo, 'novo');
  const m = { source: 'youtube' as const, sourceId: 'z', title: 'Patek', artist: 'Future', artworkUrl: null, durationSeconds: null };
  const [a] = cartasDosAmigos([{ friendId: '1', nome: 'RATON', avatarUrl: 'emoji:🎧:0', musica: m }], nome);
  assert.equal(a.tipo, 'amigo');
  assert.equal(a.avatar, 'emoji:🎧:0');
  assert.equal(a.quem, 'RATON');
});
caso('a contagem ao lado da barra e a posição para o verso', () => {
  assert.equal(textoDaContagem(null, 0, 15), '0:15', 'antes de soar');
  assert.equal(textoDaContagem(10_000, 0, 15), '0:10');
  assert.equal(textoDaContagem(10_000, 9_100, 15), '0:01');
  assert.equal(textoDaContagem(10_000, 12_000, 15), '0:00');
  assert.equal(textoDaContagem(99_000, 0, 15), '0:15', 'nunca acima do total');
  assert.equal(posicaoDoRefraoMs(40, 1000, 1000), 40_000);
  assert.equal(posicaoDoRefraoMs(40, 1000, 3500), 42_500);
  assert.equal(posicaoDoRefraoMs(40, 5000, 1000), 40_000, 'nunca antes do refrão');
});
caso('só passa à seguinte quando os 15 s acabaram por si', () => {
  assert.equal(acabouPorSi(1000, 1000), true);
  assert.equal(acabouPorSi(10_000, 2000), false, 'parou antes (Play the whole song, outra música)');
  assert.equal(acabouPorSi(null, 5000), false, 'nunca chegou a soar');
});
caso('as abas e as fichas', () => {
  assert.deepEqual(ABAS_DO_FEED.map((a) => a.rotulo), ['For you', 'New', 'Friends']);
  // Os Podcasts entraram a 9/12 (3cf1f80c).
  assert.deepEqual(FICHAS_DA_BIBLIOTECA.map((f) => f.rotulo), ['Playlists', 'Artists', 'Albums', 'Podcasts']);
});

console.log('\no separador');
caso('o Discover no lugar dos Artists, e as Playlists dizem Library', () => {
  const nav = ler('src/navigation/RootNavigator.tsx');
  assert.match(nav, /<Tab\.Screen name="Discover" component=\{PilhaDoDiscover\} \/>/);
  assert.doesNotMatch(nav, /<Tab\.Screen name="Artists"/);
  const barra = ler('src/navigation/BarraDeSeparadores.tsx');
  assert.match(barra, /Discover: ICONES\.descobrir/);
  assert.match(barra, /Playlists: 'Library'/);
  assert.match(ler('src/lib/vidroDaBase.ts'), /Discover: \['safari', 'safari\.fill'\]/);
});
caso('o destino "artistas" abre a Library na ficha Artists', () => {
  assert.match(ler('src/lib/destinos.ts'), /artistas: \(\) => \(\{ onde: 'separador', ecra: 'Playlists', params: \{ screen: 'Playlists', params: \{ ficha: 'artistas' \} \} \}\)/);
  const bib = ler('src/screens/PlaylistsScreen.tsx');
  assert.match(bib, /title=\{pastaAberta \?\? 'Library'\}/);
  assert.match(bib, /<ArtistasDaBiblioteca cab=\{cab\} topo=\{topo\}/);
  assert.match(bib, /<GrelhaDosAlbuns cab=\{cab\} topo=\{topo\} \/>/);
});
caso('a Library lembra-se da ficha onde se estava, mesmo depois de fechar a app', () => {
  const bib = ler('src/screens/PlaylistsScreen.tsx');
  assert.match(bib, /getFichaDaBiblioteca\(\)\.then\(\(f\) => \{ if \(vivo && !escolheuFicha\.current\) setFicha\(f\); \}\)/, 'lê ao abrir, sem passar por cima de uma escolha');
  assert.equal(bib.match(/void setFichaDaBiblioteca\(/g)?.length, 2, 'guarda ao tocar numa ficha e quando um destino a pede');
  assert.match(ler('src/lib/prefs.ts'), /return v === 'artistas' \|\| v === 'albuns' \|\| v === 'podcasts' \? v : 'playlists';/, 'um valor estranho volta às Playlists');
});
caso('o feed só soa à frente: cala-se ao sair, com a app escondida e com o leitor aberto', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /const focado = useIsFocused\(\) && !leitorAberto;/);
  assert.match(ecra, /if \(focado && ativa\) return;\n\s+const f = useRefrao\.getState\(\)\.faixa;\n\s+if \(f && f\.sourceId === doFeed\.current\) pararRefrao\(\);/);
  assert.match(ecra, /if \(acabouPorSi\(era\.ate, Date\.now\(\)\)\) seguinte\.current\(\);/);
  // As músicas de um lançamento só com o separador parado à frente (a da frente e as duas seguintes, 8/12).
  assert.match(ecra, /if \(!assente\) return;\n\s+for \(const c of \[carta, cartaSeguinte, depoisDaSeguinte\]\)/);
  // A variedade com o género do catálogo, o artista principal e sem as guardadas.
  // As fontes por abertura da app (10/12): baralhadas pela semente, as vistas no fim.
  assert.match(ecra, /cartasParaTi\(\{\n\s+descobrir: fonteDaSessao\(descobrir, vistas, SEMENTE_DA_SESSAO\),\n\s+amigos: fonteDaSessao\(dosAmigos, vistas, SEMENTE_DA_SESSAO \+ 1\),\n\s+raros: fonteDaSessao\(raros, vistas, SEMENTE_DA_SESSAO \+ 2\),\n\s+dosTeus: fonteDaSessao\(dosTeus, vistas, SEMENTE_DA_SESSAO \+ 3\),\n\s+\}, NOMES, \{\n\s+generoDe: generoDaFaixa,/);
});
caso('a seguinte vem preparada (8/12): depois de a da frente soar, e larga-se ao sair', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /const podePreparar = assente && \(somAFrente \|\| calada \|\| !faixa \|\| !temRefrao\(faixa\)\);/);
  assert.match(ecra, /if \(!focado \|\| !ativa\) \{ prepararRefrao\(null\); return; \}\n\s+if \(!podePreparar\) return;/, 'entre cartas fica: é ela que vai tocar');
  assert.match(ecra, /if \(cartaSeguinte\?\.lancamento && !faixaSeguinte\) \{ lerLancamento\(cartaSeguinte\); return; \}\n\s+prepararRefrao\(faixaSeguinte\);/);
});
caso('o verso da letra só do lrclib: nenhum pedido ao YouTube por carta', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /await fetchLyrics\(id\.title, id\.artist, t\.durationSeconds \?\? undefined\);/, 'sem o videoId não vai ao YouTube Music');
  // A da frente e a de trás (8/12, A1): a de trás chega à frente já arrumada, com ou sem letra.
  assert.match(ecra, /if \(!ler \|\| !faixa \|\| !k \|\| letrasDasCartas\.has\(k\)\) return;/, 'só quando se pede');
  assert.match(ecra, /lerLetra=\{focado && \(k === indice \|\| k === indice \+ 1\)\}/, 'a da frente e a de trás');
});
caso('o verso que desliza (9/12): as linhas da pré-escuta, a que soa e a luz de cada uma', () => {
  const L = (timeMs: number, text: string) => ({ timeMs, text });
  const letra = [L(10_000, 'antes'), L(40_000, 'um'), L(42_000, ''), L(43_000, 'dois'), L(46_000, '♪'), L(47_000, 'três')];
  const v = linhasDoVerso(letra, 41);
  assert.deepEqual(v.map((l) => l.texto), ['um', 'dois', 'três'], 'desde a do ponto, sem as vazias');
  assert.deepEqual(v.map((l) => l.i), [1, 3, 5]);
  assert.deepEqual(linhasDoVerso(letra, 5).map((l) => l.texto), ['antes', 'um', 'dois', 'três'], 'antes da primeira: desde o princípio');
  assert.deepEqual(linhasDoVerso(null, 41), []);
  assert.deepEqual(linhasDoVerso(letra, null), [], 'sem o ponto do refrão, nada');
  // O fim de um verso antes de um instrumental não fica aceso no refrão.
  const comPausa = [L(10_000, 'fim do verso'), L(30_000, 'refrão')];
  assert.deepEqual(linhasDoVerso(comPausa, 25).map((l) => l.texto), ['refrão']);
  assert.deepEqual(linhasDoVerso(comPausa, 14).map((l) => l.texto), ['fim do verso', 'refrão'], 'ainda a soar');
  assert.equal(linhasDoVerso(Array.from({ length: 40 }, (_, i) => L(i * 1000, `l${i}`)), 0).length, LINHAS_DO_VERSO);
  // A que soa fica acesa nas pausas; o prazo é até à seguinte.
  assert.deepEqual(linhaQueSoa(v, 39_000), { ativa: -1, proximaEmMs: 1000 });
  assert.deepEqual(linhaQueSoa(v, 41_000), { ativa: 0, proximaEmMs: 2000 });
  assert.deepEqual(linhaQueSoa(v, 46_500), { ativa: 1, proximaEmMs: 500 }, 'no ♪ fica a de antes');
  assert.deepEqual(linhaQueSoa(v, 60_000), { ativa: 2, proximaEmMs: null });
  // A luz: a que soa inteira, as seguintes a apagar, as que saíram e as que não cabem a zero.
  assert.equal(luzDoVerso(2, 2, true), 1);
  assert.deepEqual([3, 4, 5, 6].map((k) => luzDoVerso(k, 2, true)), [...LUZ_DAS_QUE_VEM, 0]);
  assert.equal(luzDoVerso(3, 2, false), 0, 'a que não cabe inteira não se vê cortada');
  assert.equal(luzDoVerso(1, 2, true), 0, 'a que já soou');
  assert.equal(luzDoVerso(0, -1, true), 0, 'antes de soar, nenhuma');
});
caso('o cartão (22/12): a capa enche-o, e por baixo o nome, o artista, de onde vem, a letra, o Play song e quatro de seda', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  const ordem = ['<View style={[styles.foto, pano && styles.semFundo,', 'style={[styles.titulo, ', 'style={[styles.artista, ', 'style={styles.porque}',
    '<Verso linhas={letra.linhas}', '>Play song</Text>', '<View style={styles.botoes}>'].map((x) => ecra.indexOf(x));
  assert.ok(ordem.every((v, i) => v > 0 && (!i || v > ordem[i - 1]!)), `a ordem da maquete: ${ordem}`);
  assert.match(ecra, /const foto = Math\.round\(Math\.max\(largura \* 0\.6, alto - ABAIXO_DA_FOTO\)\);/);
  assert.match(ecra, /borderCurve: 'continuous'/, 'os cantos contínuos');
  // A capa dissolve-se à altura do nome, e não pela altura do cartão: com a letra, o nome sobe.
  assert.match(ecra, /dissolver: \{[^}]*top: SOLIDO_AOS - 250, height: 250 \}/);
  // Sem as barras pretas: a imagem fica mais alta do que a janela, com elas de fora.
  assert.match(ecra, /const corte = useCorteDasBarras\(quadrada \? null : pequena\);\n\s+const altoDaImagem = foto \/ \(1 - 2 \* corte\);\n\s+useSemSalto\(corte\);/);
  assert.match(ecra, /height: altoDaImagem, top: \(foto - altoDaImagem\) \/ 2/);
  // O nome vai até duas linhas, com o "(feat. …)" apagado; nunca cortado a meio.
  assert.match(ecra, /<Text numberOfLines=\{2\} maxFontSizeMultiplier=\{ESCALA_MAXIMA\.fixa\} style=\{\[styles\.titulo, pano && styles\.naSeda\]\}>/);
  assert.match(ecra, /\{partes\.convidado \? <Text style=\{styles\.convidado\}>/);
  // A letra: linhas inteiras (sem numberOfLines), a que se canta e até quatro das seguintes.
  const versoSrc = ecra.slice(ecra.indexOf('function Verso('), ecra.indexOf('function Abas('));
  assert.doesNotMatch(versoSrc, /numberOfLines/, 'sem reticências');
  // A coluna que desliza (9/12, "stuttery" e "uma sombra que forma uma caixa"): nada por cima da letra,
  // a coluna sobe no nativo e cada linha acende sozinha; um prazo só até à linha seguinte.
  assert.doesNotMatch(versoSrc, /LinearGradient|MaskedView/, 'nada por cima da letra');
  assert.doesNotMatch(versoSrc, /key=\{indice\}|useRelogio/, 'o bloco já não se troca inteiro, nem a 4 por segundo');
  assert.match(versoSrc, /const novas = useMemo\(\(\) => linhasDoVerso\(linhas, inicioS\), \[linhas, inicioS\]\);/);
  assert.match(versoSrc, /transform: \[\{ translateY: sobe \}\]/);
  assert.match(versoSrc, /delay: ATRASO_DA_SUBIDA, easing: Easing\.inOut\(Easing\.cubic\), useNativeDriver: true/);
  assert.match(versoSrc, /style=\{\[styles\.textoDoVerso, \{ opacity: v \}\]\}/);
  assert.match(versoSrc, /const ativa = useLinhaQueSoa\(novas, inicioS, ate\);/);
  assert.match(ler('src/hooks/useLinhaQueSoa.ts'), /setTimeout\(\(\) => tique\(\(n\) => n \+ 1\), falta \+ 8\)/, 'um prazo só, até à linha seguinte');
  assert.match(versoSrc, /if \(novas\.length\) guardadas\.current = novas;/, 'ao acabar, apaga-se em vez de sumir');
  assert.match(ecra, /verso: \{ height: 72,/, 'duas linhas da letra');
  assert.match(ecra, /const semLetra = \(letra\.lida && !letra\.linhas\) \|\| altura < ALTO_COM_LETRA;\n\s+useSemSalto\(semLetra\);/);
  // Os quatro cortes de seda, do mesmo tamanho; o metal é só do Play song.
  assert.match(ecra, /\{deSeda\('add', 'Add to playlist', aoPlaylist\)\}\n\s+\{deSeda\('list', 'Add to queue', aoFila\)\}\n\s+\{deSeda\('paper-plane-outline', 'Send to friends', aoPartilhar\)\}/);
  assert.match(ecra, /quarto: \{ flex: 1, width: undefined \}/);
  assert.match(ecra, /accessibilityLabel="Play the whole song"/);
  assert.doesNotMatch(ecra, /rotuloDoBotao|CHORUS/, 'sem rótulos nem a linha do CHORUS');
  assert.doesNotMatch(ecra, /Swipe up for the next one/, 'o cartão de trás já diz que há mais');
  assert.doesNotMatch(ecra, /pagingEnabled|FlatList/, 'uma pilha, e não uma lista que rola');
  assert.match(ler('src/i18n/fr.ts'), /"Play song": "/);
  assert.match(ler('src/i18n/fr.ts'), /"Add to queue": "/);
});
caso('as barras pretas de uma capa: só iguais dos dois lados, e nunca uma imagem escura', () => {
  const faixas = (cima: number, baixo: number, cor = 120) => Array.from({ length: FAIXAS_DA_LEITURA }, (_, i) => {
    const v = i < cima || i >= FAIXAS_DA_LEITURA - baixo ? 2 : cor;
    return { r: v, g: v, b: v };
  });
  assert.equal(corteDasBarras(faixas(0, 0)), 0);
  assert.ok(Math.abs(corteDasBarras(faixas(2, 2)) - 2.7 / 36) < 1e-9, 'um vídeo a 2:1');
  assert.ok(corteDasBarras(faixas(4, 4)) > 0.12, 'um vídeo a 2,35:1');
  assert.equal(corteDasBarras(faixas(4, 0)), 0, 'só o céu é preto: é a imagem');
  assert.equal(corteDasBarras(faixas(3, 9)), 0);
  assert.equal(corteDasBarras(faixas(0, 0, 3)), 0, 'uma capa toda preta fica inteira');
  assert.equal(corteDasBarras(null), 0, 'sem leitura, sem corte');
});
caso('o nome em duas partes: o "(feat. …)" do fim fica à parte', () => {
  assert.deepEqual(partesDoTitulo('Forever Ever (ft. Young Thug & Reese LaFlare)'), { nome: 'Forever Ever', convidado: '(ft. Young Thug & Reese LaFlare)' });
  assert.deepEqual(partesDoTitulo('Paper Planes in June (feat. Isla Moreau)'), { nome: 'Paper Planes in June', convidado: '(feat. Isla Moreau)' });
  assert.deepEqual(partesDoTitulo('Dreams [with Ana]'), { nome: 'Dreams', convidado: '[with Ana]' });
  assert.deepEqual(partesDoTitulo('Picheleiro'), { nome: 'Picheleiro', convidado: null });
  assert.deepEqual(partesDoTitulo('Feather (Remix)'), { nome: 'Feather (Remix)', convidado: null }, 'só os convidados');
});
caso('as abas: centradas, só a palavra, sem a risca (a T1, 9/12)', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.doesNotMatch(ecra, /marginHorizontal: '20%'/, 'a percentagem saía da linha inteira');
  assert.match(ecra, /filaDasAbas: \{ flexDirection: 'row', gap: 34 \}/);
  assert.doesNotMatch(ecra, /RISCA_BASE|styles\.risca/, 'a risca disputava o topo com a aresta do cartão');
  // 17 e 15 desde a escala de 20/12 (eram 18 e 16).
  assert.match(ecra, /aba: \{ fontSize: 17,[^}]*color: '#fff'/, 'desenhada a 17 e a encolher: escalar texto para cima deixava-o baço');
  assert.match(ecra, /const ESCALA_DA_ABA = 15 \/ 17;/);
  assert.match(ecra, /Animated\.timing\(onde, \{ toValue: indice, duration: 300, easing: Easing\.bezier\(0\.2, 0\.8, 0\.2, 1\), useNativeDriver: true \}\)/, 'um valor só, no driver nativo');
  assert.match(ecra, /<Abas aba=\{aba\} aoEscolher=\{escolherAba\}/);
});
caso('a pilha: o de trás espreita, o da frente sai por cima, e o dedo na horizontal é do pager', () => {
  // Para cima, o seguinte; para baixo, o anterior; nas pontas fica.
  assert.equal(cartaoDepoisDoGesto(0, 5, -200, 0, 700), 1);
  assert.equal(cartaoDepoisDoGesto(2, 5, 200, 0, 700), 1);
  assert.equal(cartaoDepoisDoGesto(2, 5, -60, 0, 700), 2, 'pouco caminho e devagar: volta');
  assert.equal(cartaoDepoisDoGesto(2, 5, -40, -900, 700), 3, 'um empurrão rápido chega');
  assert.equal(cartaoDepoisDoGesto(2, 5, 30, -900, 700), 2, 'a velocidade só conta no sentido em que o dedo andou');
  assert.equal(cartaoDepoisDoGesto(4, 5, -400, -2000, 700), 4, 'o último não tem seguinte');
  assert.equal(cartaoDepoisDoGesto(0, 5, 400, 2000, 700), 0, 'o primeiro não tem anterior');
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /activeOffsetY=\{\[-10, 10\]\} failOffsetX=\{\[-14, 14\]\}/, 'na horizontal falha, e os separadores deslizam');
  // Cada cartão só pela distância à frente: trocar o da frente não mexe no ecrã.
  assert.match(ecra, /const rel = Animated\.subtract\(pos, k\);/);
  assert.match(ecra, /base\.setValue\(alvo\);\n\s+arrasto\.setValue\(0\);/);
  assert.match(ecra, /if \(g !== geracao\.current\) return;/, 'o fim de uma passagem interrompida não mexe na pilha');
  assert.match(ecra, /seguinte\.current = \(\) => mudarPara\(indice \+ 1\);/, 'no fim dos 15 s passa como num gesto');
  assert.match(ecra, /accessibilityElementsHidden=\{!naFrenteDaPilha\}/, 'o VoiceOver só lê o da frente');
  assert.match(ecra, /\{ name: 'seguinte', label: 'Next song' \}, \{ name: 'anterior', label: 'Previous song' \}/, 'e passa pelas ações');
});
caso('os 15 s vivem no Play: o botão enche-se (saiu a luz que dava a volta)', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.doesNotMatch(ecra, /LuzDaVolta/, 'partia-se nos cantos redondos');
  assert.doesNotMatch(ecra, /from 'react-native-svg'/, 'um módulo nativo novo pedia outra build');
  assert.match(ecra, /<Animated\.View pointerEvents="none" style=\{\[styles\.encheDoPlay, \{ transform: \[\{ scaleX: enche \}\] \}\]\} \/>/);
  assert.match(ecra, /encheDoPlay: \{[^}]*transformOrigin: 'left' \}/, 'enche da esquerda para a direita');
  assert.match(ecra, /Animated\.timing\(enche, \{ toValue: 1, duration: falta, easing: Easing\.linear, useNativeDriver: true \}\)/, 'por um prazo absoluto, no driver nativo');
  // A 120 Hz enquanto enche, e larga no fim ou quando a pré-escuta muda.
  assert.match(ecra, /const largar = segurarFluidez\(100\);\n\s+const t = setTimeout\(largar, falta\);\n\s+return \(\) => \{ clearTimeout\(t\); largar\(\); \};/);
});
caso('o Play song de metal: o que já tocou fica polido, com um fio de luz à frente (a M1, 9/12)', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /const metal = useAparencia\(\(s\) => s\.play\) === 'metal';/, 'segue o "Play button" do Customise');
  assert.match(ecra, /<FundoDaPilulaDeMetal altura=\{ALTURA_DO_PLAY\} toques=\{toquesNoPlay\} barra>/, 'o metal do play');
  assert.match(ecra, /colors=\{tintaDoMetal\.polido\}/, 'o polido do metal escolhido (22/12)');
  assert.match(ecra, /styles\.encheDoPlay, styles\.encheDeMetal, \{ transform: \[\{ scaleX: enche \}\] \}/, 'o polido enche com o mesmo valor');
  assert.match(ecra, /translateX: Animated\.add\(Animated\.multiply\(enche, larguraDoPlay\), -LARGURA_DO_FIO \/ 2\)/, 'o fio anda no nativo');
  const fio = ecra.slice(ecra.indexOf('fio: { position'), ecra.indexOf('},', ecra.indexOf('fioDentro: {')));
  assert.doesNotMatch(fio, /shadow/, 'sem sombra a andar');
  // Sem recortes (9/12): a aura do fio de ponta a ponta e o que já tocou, cortados pela curva
  // de dentro do bisel (22/12: o metal e as arestas são do FundoDaPilulaDeMetal).
  assert.match(ler('src/components/DiscoDeMetal.tsx'), /styles\.dentro, \{ borderRadius: raio - LARGURA_DO_BISEL \}\]\}>\{children\}</);
  assert.match(ecra, /fio: \{ position: 'absolute', left: 0, top: 0, bottom: 0, width: LARGURA_DO_FIO \}/);
  assert.doesNotMatch(ecra, /borderTopColor: 'rgba\(255,255,255,0\.35\)'/, 'sem uma cor por lado');
  assert.match(ecra, /<PlayOuRoda aCarregar=\{aCarregar\} cor=\{metal \? tintaDoMetal\.cor : NO_BRANCO\}/, 'o ícone com a tinta do metal');
});
caso('o Play song diz que está a carregar: a roda no lugar do símbolo, sem piscar (22/12)', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /const aCarregar = naFrenteDaPilha && \(!lido \|\| \(minha && ate == null\) \|\| inteiraACarregar\);/, 'o disco, a pré-escuta e a música inteira');
  assert.match(ecra, /s\.buffering && s\.current\?\.sourceId === faixa\.sourceId/);
  assert.match(ecra, /delay: aCarregar \? ANTES_DA_RODA_MS : 0, useNativeDriver: true/, 'a preparada entra logo, sem roda');
  assert.match(ecra, /busy: aCarregar/, 'o VoiceOver também sabe');
});
caso('dois toques na capa só guardam, com o coração; um toque espera a janela do duplo', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /if \(!deveGuardar\(useSaved\.getState\(\)\.keys\.has\(savedKey\(f\)\)\)\) \{ hapticImpact\(\); return; \}/, 'já guardada: nada sai');
  assert.match(ecra, /useSaved\.getState\(\)\.markSaved\(f, true\);\n\s+void saveToLibrary\(f\)/);
  assert.match(ecra, /umToque\.current = setTimeout\(\(\) => \{ umToque\.current = null; aoTocarNaCapa\(\); \}, JANELA_DO_DUPLO_TOQUE_MS\);/);
  assert.match(ecra, /const estiloDoCoracao = reduzido/, 'com Reduce Motion, só a aparecer e a sumir');
});
caso('Friends: quem ouve agora primeiro, e depois o que os amigos tocaram, a alternar entre eles', () => {
  const m = { source: 'youtube' as const, sourceId: 'agora', title: 'Agora', artist: 'X', artworkUrl: null, durationSeconds: 200 };
  const o = (friendId: string, nomeDele: string, id: string, quando: number) => ({ friendId, nome: nomeDele, quando, faixa: t(id) });
  const recentes = [
    o('1', 'Rui', 'r1', 100), o('1', 'Rui', 'r2', 300), o('1', 'Rui', 'r3', 200),
    o('2', 'Ana', 'a1', 250), o('2', 'Ana', 'agora', 400), o('2', 'Ana', 'guardada', 500),
    o('9', 'Ex', 'e1', 999),
  ];
  const c = cartasDosAmigos([{ friendId: '1', nome: 'Rui', musica: m }], nome, recentes, {
    amigosDeAgora: new Set(['1', '2']),
    guardada: (x) => x.sourceId === 'guardada',
  });
  // A da presença; depois a Ana (o último play dela é o mais recente) e o Rui à vez,
  // cada um do mais recente para o mais antigo; sem a repetida, a tua e a de quem já não é amigo.
  assert.deepEqual(c.map((x) => x.faixa?.sourceId), ['agora', 'r2', 'a1', 'r3', 'r1']);
  assert.equal(c[0].porque, 'Rui is playing this');
  assert.equal(c[1].porque, 'Rui played this');
  assert.equal(c[2].porque, 'Ana played this');
  assert.equal(c[2].quem, 'Ana');
  assert.equal(c[2].tipo, 'amigo');
  assert.equal(cartasDosAmigos([], nome, Array.from({ length: 80 }, (_, i) => o('1', 'Rui', `x${i}`, i))).length, MAX_CARTAS);
});
caso('Friends: as recentes só com a aba aberta, um pedido por amigo (até 8) e guardadas 15 min', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /if \(aba !== 'amigos' \|\| !assente\) return;\n\s+void lerOuvidasDosAmigos\(/);
  assert.match(ecra, /if \(!ouvidasLidas\) return naoVistasPrimeiro\(novas, vistas\);/, 'a aba só fica fixa com as recentes lidas');
  const st = ler('src/state/ouvidasDosAmigos.ts');
  assert.match(st, /getSocialProfileTracks\(a\.friendId, true, 0, \{ fresco: forcar \}\)/, 'o mesmo RPC da página do amigo, pelo último play (o refresh passa à frente da memória)');
  assert.match(st, /amigos\.slice\(0, AMIGOS_A_CONSULTAR\)/);
  assert.match(st, /const VALIDADE_MS = 15 \* 60_000;/);
  assert.doesNotMatch(ecra, /No friends listening right now/, 'o vazio já não diz "a ouvir agora"');
});
caso('passar pelo Discover a deslizar entre separadores não mexe na música: só soa parado', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /export const ASSENTAR_MS = 900;/);
  assert.match(ecra, /const assente = useAssente\(focado && ativa, ASSENTAR_MS\);/);
  // E com o leitor parado (10/12): com uma música a tocar, o feed passa calado.
  assert.match(ecra, /if \(!assente \|\| calada \|\| musicaATocar \|\| !faixa \|\| !temRefrao\(faixa\)\) return;\n\s+if \(useRefrao\.getState\(\)\.faixa\?\.sourceId === faixa\.sourceId\) return;\n\s+doFeed\.current = faixa\.sourceId;\n\s+ouvirRefrao\(faixa\);/);
  // Calar continua a ser logo (com o separador ou a app a sair).
  assert.match(ecra, /if \(focado && ativa\) return;\n\s+const f = useRefrao\.getState\(\)\.faixa;/);
});
caso('a capa das cartas em HD: a grande do leitor, ou o disco quadrado a 1080', () => {
  assert.equal(capaQuadradaGrande('https://lh3.googleusercontent.com/abc=w120-h120-l90-rj'), 'https://lh3.googleusercontent.com/abc=w1080-h1080-l90-rj');
  assert.equal(capaQuadradaGrande('https://lh3.googleusercontent.com/abc=s120'), 'https://lh3.googleusercontent.com/abc=s1080');
  // A fotografia de um artista vem do yt3 (29/12: ficava a 120 px, desfocada no cartão da pesquisa).
  assert.equal(capaQuadradaGrande('https://yt3.googleusercontent.com/abc=w120-h120-p-l90-rj', 720), 'https://yt3.googleusercontent.com/abc=w720-h720-p-l90-rj');
  assert.equal(capaQuadradaGrande('https://yt3.ggpht.com/abc=s120-c-k', 720), 'https://yt3.ggpht.com/abc=s720-c-k');
  assert.equal(capaQuadradaGrande('https://i.ytimg.com/vi/abc/mqdefault.jpg'), null);
  assert.equal(capaQuadradaGrande(null), null);
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /const capa = quadrada \?\? grande \?\? pequena;/);
  assert.match(ecra, /useSyncExternalStore\(ouvirCapasGrandes, \(\) => \(!quadrada && faixa\?\.source === 'youtube' \? capaGrande\(faixa\) : null\)\)/);
  assert.match(ecra, /preCarregarCapasGrandes\(\[\.\.\.doVideo\(carta, faixa\), \.\.\.doVideo\(cartaSeguinte, faixaSeguinte\)\]\);/, 'a da frente e a seguinte');
  assert.doesNotMatch(ecra, /hqdefault/, 'nunca a 4:3 com barras');
});

console.log('depois do vídeo de 8/12');
caso('o nome de um lançamento não troca ao chegar à frente: o single é o do lançamento, o álbum espera pela música', () => {
  const l = (tipo: string) => ({ id: 'p', titulo: 'O Porta Voz da Favela', tipo, ano: null, capa: null, artista: 'MC Meno K', chave: 'mc meno k' });
  const musica = { ...t('s'), title: 'Sagitariana' };
  const nomeDe = (x: { title: string }) => x.title;
  assert.equal(tituloDoCartao({ titulo: 'O Porta Voz da Favela', lancamento: l('Album') }, null, false, nomeDe), null, 'a ler: o lugar fica, sem o nome do disco');
  assert.equal(tituloDoCartao({ titulo: 'O Porta Voz da Favela', lancamento: l('Album') }, musica, true, nomeDe), 'Sagitariana');
  assert.equal(tituloDoCartao({ titulo: 'O Porta Voz da Favela', lancamento: l('EP') }, null, true, nomeDe), 'O Porta Voz da Favela', 'lido sem música: o do disco');
  assert.equal(tituloDoCartao({ titulo: '3:55', lancamento: l('Single') }, null, false, nomeDe), '3:55', 'o single nunca espera');
  assert.equal(tituloDoCartao({ titulo: '3:55', lancamento: l('Single') }, { ...musica, title: '3:55 (Official Audio)' }, true, nomeDe), '3:55', 'nem troca');
  assert.equal(tituloDoCartao({ titulo: 'T a', lancamento: null }, t('a'), true, nomeDe), 'T a');
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /const titulo = tituloDoCartao\(carta, faixa, lido, tituloDaFaixa\);/);
  assert.match(ecra, /for \(const c of \[carta, cartaSeguinte, depoisDaSeguinte\]\) if \(c\?\.lancamento && !resolvidas\.has\(c\.chave\)\) lerLancamento\(c\);/, 'os discos das duas seguintes leem-se já');
});
caso('a seguinte aquece os pedidos logo que a da frente assenta, sem abrir o leitor', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /const t = setTimeout\(\(\) => aquecerPreEscuta\(faixaSeguinte\), AQUECER_DEPOIS_MS\);/);
  const pre = ler('src/components/PreEscutaDoRefrao.tsx');
  const aquecer = pre.slice(pre.indexOf('export function aquecerPreEscuta'), pre.indexOf('type Motor = {'));
  assert.match(aquecer, /pontoDoRefrao\(track\.sourceId, track\.durationSeconds\)/);
  assert.match(aquecer, /enderecoDoHls\(track\.sourceId\)/);
  assert.doesNotMatch(aquecer, /createVideoPlayer/, 'o leitor só abre depois de a da frente soar');
});
caso('o refresh: puxar o primeiro para baixo, o separador outra vez, ou a aba onde já se está', () => {
  assert.equal(puxouParaRefrescar(0, PUXAR_PARA_REFRESCAR + 1, 0), true);
  assert.equal(puxouParaRefrescar(0, 30, 0), false, 'pouco: volta');
  assert.equal(puxouParaRefrescar(0, PUXAR_PARA_REFRESCAR / 2 + 1, 1200), true, 'um puxão rápido chega');
  assert.equal(puxouParaRefrescar(1, 400, 2000), false, 'só no primeiro: nos outros é voltar ao anterior');
  assert.equal(puxouParaRefrescar(0, -400, -2000), false, 'para cima é a seguinte');
  const c = (chave: string) => ({ chave });
  assert.deepEqual(naoVistasPrimeiro([c('a'), c('b'), c('c'), c('d')], new Set(['a', 'c'])).map((x) => x.chave), ['b', 'd', 'a', 'c']);
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /topoDaPilha\.current\.scrollToTop = \(\) => \{ void refrescar\(\); \};/, 'carregar no Discover já no Discover');
  assert.match(ecra, /if \(a === aba\) \{ void refrescar\(\); return; \}/);
  assert.match(ecra, /if \(state === State\.END && puxouParaRefrescar\(de, translationY, velocityY\)\)/);
  assert.match(ecra, /qual === 'paraTi' && porVer < POUCAS_POR_VER\n\s+\? refrescarDescobertas\(vistas\)/, 'só vai à rede com poucas por ver: cada descoberta é uma pesquisa');
  assert.match(ecra, /novas = naoVistasPrimeiro\(novas, vistas\);/);
  assert.match(ler('src/i18n/fr.ts'), /"No new songs right now": "/);
  const recs = ler('src/state/recomendacoes.ts');
  assert.match(recs, /const novas = await descobertasDoDia\(DESCOBERTAS_POR_DIA, lib, true, ja\);/, 'só a prateleira das descobertas, sem o que já se viu');
  assert.match(recs, /if \(aRefrescarDescobertas\) return aRefrescarDescobertas;/, 'uma de cada vez');
});
caso('o aviso de nada novo só sai quando não há mesmo (25/12, saía sempre)', () => {
  const c = (chave: string) => ({ chave });
  const vivas = new Set(['a', 'b']);
  const antes = new Set(vivas);
  const cartas = naoVistasPrimeiro([c('a'), c('nova'), c('b')], vivas);
  vivas.add(cartas[0].chave); // a carta nova chega à frente e marca-se logo
  assert.equal(nadaDeNovo(cartas, antes), false, 'chegou uma nova: não se avisa');
  assert.equal(nadaDeNovo([c('a'), c('b')], antes), true, 'tudo visto');
  assert.equal(nadaDeNovo([], antes), true, 'sem cartas');
  for (const f of ['src/screens/DescobrirScreen.tsx', 'src/desktop/paginas/DescobrirPage.web.tsx']) {
    const ecra = ler(f);
    assert.match(ecra, /vistasNoRefresh\.current = new Set\(vistas\);/, `${f}: uma cópia, e não o conjunto vivo`);
    assert.match(ecra, /if \(nadaDeNovo\(cartas, antes\)\) avisarInfo\('No new songs right now'\);/, f);
  }
});
caso('trocar de aba e voltar fica na mesma carta (25/12)', () => {
  const c = (chave: string) => ({ chave });
  assert.equal(lugarNaAba([c('a'), c('b'), c('c')], 'c'), 2);
  assert.equal(lugarNaAba([c('a'), c('c')], 'c'), 1, 'a carta, e não o número: uma saiu da pilha');
  assert.equal(lugarNaAba([c('x')], 'c'), 0, 'depois de um refresh, a primeira');
  assert.equal(lugarNaAba([c('x')], undefined), 0, 'a primeira vez na aba');
  assert.equal(lugarNaAba(undefined, 'c'), 0);
  for (const f of ['src/screens/DescobrirScreen.tsx', 'src/desktop/paginas/DescobrirPage.web.tsx']) {
    const ecra = ler(f);
    assert.match(ecra, /if \(carta\) ondeEstava\.set\(aba, carta\.chave\);\n\s+setAba\(a\);\n\s+porAFrente\(lugarNaAba\(fixas\.get\(a\)/, f);
    assert.match(ecra, /vistasNoRefresh\.current = new Set\(vistas\);\n\s+porAFrente\(0\);/, `${f}: um refresh volta ao princípio`);
  }
});
caso('o Save muda no toque, com o coração a encher (e dois toques na capa também o enchem)', () => {
  const ecra = ler('src/screens/DescobrirScreen.tsx');
  assert.match(ecra, /const coracaoDoSave = useCoracaoAoCarregar\(guardada, /);
  assert.match(ecra, /<CoracaoAnimado guardada=\{coracaoDoSave\.mostrada\} pulso=\{coracaoDoSave\.pulso \+ pulsoDoDuplo\}/);
  assert.match(ecra, /if \(!guardada\) setPulsoDoDuplo\(\(p\) => p \+ 1\);/);
  assert.doesNotMatch(ecra, /botao\(guardada \? 'heart'/, 'o ícone de antes só mudava com o servidor');
  // E em toda a app: a marca muda antes da pergunta ao servidor, e uma falha repõe-na.
  const guardar = ler('src/lib/guardarFaixa.ts');
  const marca = guardar.indexOf('useSaved.getState().markSaved(track, quer);');
  const pergunta = guardar.indexOf('await checkIsSaved(track.source, track.sourceId)');
  assert.ok(marca > 0 && marca < pergunta, 'o estado muda no toque');
  assert.match(guardar, /\} catch \(e\) \{\n\s+marcar\(antes\);\n\s+throw e;/, 'uma falha volta atrás');
  assert.match(guardar, /const tirar = !quer && r\.saved && !!r\.trackId;/, 'faz-se o que se pediu, não o contrário do servidor');
});

// 10/12, o João: "sempre que reinicio a app, volta o mesmo feed ao discover e ao new to
// you! Isto é gravíssimo". E de um utilizador: "when a song is played and I scroll both
// songs play at the same time".
caso('as vistas vão para o fim pela ordem em que se viram, a mais antiga primeiro', () => {
  const c = (chave: string) => ({ chave });
  // O Set guarda a ordem em que se viram: 'c' antes de 'a'.
  assert.deepEqual(naoVistasPrimeiro([c('a'), c('b'), c('c'), c('d')], new Set(['c', 'a'])).map((x) => x.chave), ['b', 'd', 'c', 'a']);
  // Com outra chave (as faixas de uma fonte).
  assert.deepEqual(naoVistasPrimeiro([t('1'), t('2'), t('3')], new Set(['youtube:1']), chaveDaCartaDaFaixa).map((x) => x.sourceId), ['2', '3', '1']);
});
caso('cada abertura baralha as fontes de outra maneira, sempre com as por ver à frente', () => {
  const lista = Array.from({ length: 30 }, (_, i) => t(`v${i}`, `A${i}`));
  const vistas = new Set(['youtube:v0', 'youtube:v1', 'youtube:v2']);
  const a = fonteDaSessao(lista, vistas, 111).map((x) => x.sourceId);
  const b = fonteDaSessao(lista, vistas, 222).map((x) => x.sourceId);
  assert.deepEqual(fonteDaSessao(lista, vistas, 111).map((x) => x.sourceId), a, 'a mesma abertura, a mesma ordem');
  assert.notDeepEqual(a, b, 'outra abertura, outra ordem');
  assert.deepEqual(a.slice(-3).sort(), ['v0', 'v1', 'v2'], 'as vistas no fim');
  assert.equal(new Set(a).size, 30, 'nenhuma se perde');
  // As do dia que não cabiam nas quarenta do feed passam a entrar.
  const muitas = Array.from({ length: 80 }, (_, i) => t(`m${i}`, `B${i}`));
  const vistasMuitas = new Set(muitas.slice(0, 40).map(chaveDaCartaDaFaixa));
  const cartas = cartasParaTi({ descobrir: fonteDaSessao(muitas, vistasMuitas, 5), amigos: [], raros: [] }, nome);
  assert.equal(cartas.length, MAX_CARTAS);
  assert.ok(cartas.every((x) => !vistasMuitas.has(x.chave)), 'quarenta por ver, nenhuma das vistas');
});
caso('as vistas guardadas: sem as velhas nem as estranhas, da mais antiga para a mais recente, com teto', () => {
  const agora = 1_000_000_000_000;
  const lidas = lerVistasGuardadas({ a: agora - 1000, b: agora - 5000, velha: agora - VISTAS_LEMBRADAS_MS - 1, x: 'não', futuro: agora + 86_400_000 }, agora);
  assert.deepEqual(lidas.map(([k]) => k), ['b', 'a']);
  assert.deepEqual(lerVistasGuardadas(null, agora), []);
  assert.deepEqual(lerVistasGuardadas(['a'], agora), []);
  const muitas = Object.fromEntries(Array.from({ length: MAXIMO_DE_VISTAS + 50 }, (_, i) => [`k${i}`, agora - 100_000 + i]));
  const cortadas = lerVistasGuardadas(muitas, agora);
  assert.equal(cortadas.length, MAXIMO_DE_VISTAS);
  assert.equal(cortadas.at(-1)![0], `k${MAXIMO_DE_VISTAS + 49}`, 'ficam as mais recentes');
});
caso('as vistas lembram-se entre aberturas, por conta, e com quase tudo visto vêm outras ao abrir', () => {
  const v = ler('src/state/vistasDoDescobrir.ts');
  assert.match(v, /const CHAVE = \(id: string\) => `duotone:descobrir:vistas:\$\{id\}`;/);
  assert.match(v, /if \(porVer < POUCAS_POR_VER_AO_ABRIR && porVer < faixas\.length\) void refrescarDescobertas\(vistas\);/, 'só depois de se verem, e uma vez');
  assert.ok(POUCAS_POR_VER_AO_ABRIR > 0);
  assert.doesNotMatch(v, /supabase/, 'no aparelho: nem pedidos nem linhas de log');
  assert.match(ler('App.tsx'), /const pararVistas = iniciarVistasDoDescobrir\(userId\);/);
  // As descobertas da cópia não contam: num dia novo seriam as de ontem.
  assert.match(ler('src/state/recomendacoes.ts'), /if \(!forcar && atual === geracao\) avisarDasDescobertas\(v\);/);
  for (const f of ['src/screens/DescobrirScreen.tsx', 'src/desktop/paginas/DescobrirPage.web.tsx']) {
    const e = ler(f);
    assert.match(e, /const vistas = vistasDoDescobrir\(\);/, f);
    assert.match(e, /useEffect\(\(\) => \{ if \(carta && focado\) marcarVista\(carta\.chave\); \}, \[carta, focado\]\);/, f);
    assert.match(e, /if \(novas\.length && vistasLidas && focado && \(aba !== 'novo' \|\| guardadasLidas\)\) fixas\.set\(aba, novas\);/, `${f}: fixas só com as vistas lidas e à vista`);
    assert.doesNotMatch(e, /vistas\.add\(/, `${f}: marca-se por marcarVista, que guarda`);
  }
});
caso('com uma música a tocar, o feed passa calado nas duas plataformas (tocar na capa ouve)', () => {
  for (const f of ['src/screens/DescobrirScreen.tsx', 'src/desktop/paginas/DescobrirPage.web.tsx']) {
    const e = ler(f);
    assert.match(e, /const musicaATocar = usePlayer\(\(s\) => s\.isPlaying\);/, f);
    assert.match(e, /if \(!assente \|\| calada \|\| musicaATocar \|\| !faixa \|\| !temRefrao\(faixa\)\) return;/, f);
    assert.match(e, /\[assente, calada, musicaATocar, faixa\]\);/, f);
  }
  // O toque na capa continua a ouvir o refrão (a pré-escuta, com a música por baixo).
  assert.match(ler('src/screens/DescobrirScreen.tsx'), /else \{ setCalada\(false\); doFeed\.current = f\.sourceId; ouvirRefrao\(f\); \}/);
});

// 10/12, o João, com um vídeo: "A app demora a transicionar a cor de fundo e a começar
// o som quando dou swipe down". Medido no vídeo: os dois só mudavam ~0,7 s depois de a
// carta parar (o fim da passagem, o ecrã a redesenhar-se, o desfoque e os 450 ms).
caso('ao passar de carta, a cor de fundo segue o dedo e o som começa ao largar', () => {
  const e = ler('src/screens/DescobrirScreen.tsx');
  // Uma camada já desfocada por carta à volta da frente, acesa pela posição da pilha.
  assert.match(e, /const opacity = i === 0 \? 1 : pos\.interpolate\(\{ inputRange: \[k - 1, k\], outputRange: \[0, 1\], extrapolate: 'clamp' \}\);/);
  assert.match(e, /for \(let k = Math\.max\(0, indice - 1\); k <= Math\.min\(n - 1, indice \+ 1\); k\+\+\) ks\.push\(k\);/, 'três camadas, não mais');
  assert.match(e, /\{camadasDoFundo\.map\(\(l\) => \(\n\s+<Animated\.View key=\{l\.chave\} pointerEvents="none" style=\{\[StyleSheet\.absoluteFill, \{ opacity: l\.opacity \}\]\}>/);
  assert.doesNotMatch(e, /transition=\{450\}/, 'já não troca a desvanecer no fim');
  // O som da carta para onde se vai, logo depois de a passagem seguir para o nativo.
  assert.match(e, /\}\);\n\s+\/\/ Depois de a passagem seguir para o driver nativo: o som não a atrasa\.\n\s+if \(alvo !== de\) somAoLargar\.current\(alvo\);/);
  assert.match(e, /if \(!assente \|\| usePlayer\.getState\(\)\.isPlaying \|\| !f \|\| !temRefrao\(f\)\) return;\n\s+if \(useRefrao\.getState\(\)\.faixa\?\.sourceId === f\.sourceId\) return;\n\s+doFeed\.current = f\.sourceId;\n\s+ouvirRefrao\(f\);/, 'as mesmas regras do efeito: parado à frente e sem música');
  assert.match(ler('src/components/PreEscutaDoRefrao.tsx'), /const ENTRAR_MS = 250;/);
});

console.log('\no For you do PC não acaba (10/12, o "7 of 40")');
{
  const c = (k: string) => ({ chave: k, porque: '', tipo: 'descobrir', titulo: k, artista: '', capa: null, faixa: null }) as any;
  const atuais = ['a', 'b', 'c', 'd', 'e'].map(c);
  caso('o lote novo entra sem as que se viram há pouco nem repetidas', () => {
    const lote = ['d', 'e', 'f', 'g', 'f', 'h', 'a', 'i', 'j', 'k'].map(c);
    // Janela de 6 (60 % do lote): as últimas 5 do feed são recentes; o "a" também.
    assert.deepEqual(continuarOFeed(atuais, lote).map((x) => x.chave), ['f', 'g', 'h', 'i', 'j', 'k']);
  });
  caso('com poucas descobertas, as vistas há mais tempo voltam (a janela encolhe com o lote)', () => {
    // Um lote de 3 só afasta as 1 últimas: o feed continua com as outras.
    assert.deepEqual(continuarOFeed(atuais, ['a', 'b', 'e'].map(c)).map((x) => x.chave), ['a', 'b']);
  });
  caso('um lote vazio não junta nada', () => assert.deepEqual(continuarOFeed(atuais, []), []));
  caso('junta-se a três do fim, e vai buscar novas com menos de dez por ver', () => {
    assert.equal(CARTAS_ANTES_DO_FIM, 3);
    assert.equal(POUCAS_POR_VER_NO_FIM, 10);
    const pc = ler('src/desktop/paginas/DescobrirPage.web.tsx');
    assert.match(pc, /if \(aba !== 'paraTi' \|\| !focado \|\| n === 0 \|\| indice < n - CARTAS_ANTES_DO_FIM\) return;/);
    assert.match(pc, /const mais = continuarOFeed\(atuais, loteParaTi\(SEMENTE_DA_SESSAO \+ atuais\.length\)\);/, 'cada lote com outra semente');
    assert.match(pc, /pediuNoFim\.current !== atuais\.length\) \{\n\s+pediuNoFim\.current = atuais\.length;\n\s+void refrescarDescobertas\(vistas\)/, 'um pedido por fim, não um por carta');
    assert.match(pc, /fixas\.set\('paraTi', \[\.\.\.atuais, \.\.\.mais\]\);/);
    assert.doesNotMatch(pc, /of \$\{n\}|estilos\.contagem\b/, 'e o "7 of 40" saiu');
  });
}

console.log(falhas ? `\n${falhas} falharam` : '\ntudo bem');
process.exit(falhas ? 1 : 0);
