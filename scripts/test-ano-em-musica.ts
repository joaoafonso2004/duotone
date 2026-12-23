/**
 * "Your 2026" (2/12/2026) -- src/lib/anoEmMusica.ts e a página da story.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-ano-em-musica.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  anoAMostrar, anoDaEstacao, calcularAnoEmMusica, escolherParaCompletar, escutasDoAno, faixasParaCompletar, faixasParaOCatalogo, fotosEmFalta, generosDoAno, idadeMusical, MINIMO_DE_ESCUTAS_DO_ANO,
  paginaComDados, personalidade, type InfoDoCatalogo,
} from '../src/lib/anoEmMusica.ts';
import type { PlayRow } from '../src/lib/listeningStats.ts';
// @ts-expect-error: módulo .mjs sem tipos
import { modulo } from './gerar-historia-do-ano.mjs';

// --- Quando aparece sozinha: dezembro (este ano) e a primeira semana de janeiro (o que acabou), uma vez
assert.equal(anoAMostrar(new Date(2026, 11, 1), null), 2026, '1 de dezembro');
assert.equal(anoAMostrar(new Date(2026, 11, 31, 23), null), 2026);
assert.equal(anoAMostrar(new Date(2027, 0, 7), null), 2026, 'a primeira semana de janeiro é do ano que acabou');
assert.equal(anoAMostrar(new Date(2027, 0, 8), null), null, 'depois, já não');
assert.equal(anoAMostrar(new Date(2026, 10, 30), null), null, 'novembro, ainda não');
assert.equal(anoAMostrar(new Date(2026, 11, 2), '2026'), null, 'uma vez por ano');
assert.equal(anoAMostrar(new Date(2027, 0, 2), '2026'), null, 'vista em dezembro, não volta em janeiro');
assert.equal(anoAMostrar(new Date(2027, 11, 2), '2026'), 2027, 'o ano seguinte volta a mostrar');

// --- O cartão da Home (3/12/2026): em dezembro o ano que acaba, em janeiro o que acabou
assert.equal(anoDaEstacao(new Date(2026, 11, 3)), 2026);
assert.equal(anoDaEstacao(new Date(2027, 0, 31, 23)), 2026, 'janeiro inteiro, e não só a primeira semana');
assert.equal(anoDaEstacao(new Date(2027, 1, 1)), null, 'em fevereiro sai da Home');
assert.equal(anoDaEstacao(new Date(2026, 10, 30)), null, 'novembro, ainda não');

// --- As contas
const linha = (mes: number, dia: number, hora: number, titulo: string, artista: string, ano = 2026, seg = 180): PlayRow => ({
  playedAt: new Date(ano, mes, dia, hora, 7).toISOString(), source: 'youtube', sourceId: `${artista}:${titulo}`,
  title: titulo, artist: artista, artworkUrl: `https://capas/${titulo}.jpg`, durationSeconds: seg,
});
const rows: PlayRow[] = [];
// Dois artistas antigos (de 2025) e muitos novos em 2026; a coruja: quase tudo às 23 h.
rows.push(linha(5, 1, 23, 'Velha', 'Antigo', 2025), linha(5, 2, 23, 'Velha 2', 'Outro Antigo', 2025));
for (let i = 0; i < 40; i++) rows.push(linha(i % 12, 1 + (i % 27), 23, 'Hino', 'Isak'));
for (let i = 0; i < 25; i++) rows.push(linha(i % 12, 2 + (i % 20), 23, 'FOMDJ', 'Playboi Carti'));
for (let i = 0; i < 12; i++) rows.push(linha(3 + (i % 6), 3, 22, 'Outra', 'Antigo'));
for (let i = 0; i < 9; i++) rows.push(linha(7, 4 + i, 2, `Nova ${i}`, `Novo ${i}`));
rows.push(linha(7, 20, 4, 'Tardia', 'Isak'));
rows.push(linha(2, 9, 23, 'Sem nome', 'Unknown Artist'));
const r = calcularAnoEmMusica(rows, 2026, { agora: new Date(2026, 11, 2) });
// (as 2 de 2025 começam o histórico a 1/6/2025: as descobertas de 2026 já estão fora do primeiro mês)
// O cartão decide pela mesma conta que a story (sem ela, mostrava um cartão que não abre nada).
assert.equal(escutasDoAno(rows, 2025), 2);
assert.equal(escutasDoAno(rows, 2025) >= MINIMO_DE_ESCUTAS_DO_ANO, calcularAnoEmMusica(rows, 2025) !== null);
assert.equal(escutasDoAno(rows, 2026) >= MINIMO_DE_ESCUTAS_DO_ANO, true);
assert.ok(r, 'há ano');
const d = r!.dados;
assert.equal(d.plays, rows.filter((x) => x.playedAt.startsWith('2026') || new Date(x.playedAt).getFullYear() === 2026).length);
assert.equal(d.minutos, d.plays * 3, 'os minutos somam a duração de cada escuta, como o computeStats');
assert.equal(d.musicas[0]!.titulo, 'Hino');
assert.equal(d.musicas[0]!.plays, 40);
assert.equal(d.artistas[0]!.nome, 'Isak');
assert.equal(d.artistas[0]!.plays, 41);
assert.ok(!d.artistas.some((a) => a.nome === 'Unknown Artist'), 'o "Unknown Artist" não é artista');
assert.equal(d.descobertas!.total, 2, 'Isak e Carti; os nove novos têm uma escuta cada (3/12), e o Antigo já vinha de 2025');
assert.equal(d.descobertas!.melhor!.nome, 'Isak');
assert.equal(d.personalidade.tipo, 'The Night Owl');
assert.match(d.personalidade.linha, /at 11 pm/);
assert.match(d.personalidade.linha, /4:07 am/, 'a mais tardia da madrugada');
assert.equal(d.meses.reduce((s, m) => s + m, 0), d.minutos, 'os meses somam o ano');
assert.equal(d.mesMaior, d.meses.indexOf(Math.max(...d.meses)));
assert.equal(d.iscas.length, 2, 'as iscas da pergunta do n.º 1 são o 6.º e o 7.º');
assert.ok(!d.iscas.includes(d.artistas[0]!.nome));
assert.equal(d.idade, null, 'sem catálogo não há idade');
assert.equal(d.generos, null, 'nem géneros');
assert.equal(r!.top[0]!.title, 'Hino', 'a playlist começa pela mais ouvida');
assert.match(d.linhaDosMinutos, /days<\/strong>/);
assert.equal(calcularAnoEmMusica(rows.slice(0, MINIMO_DE_ESCUTAS_DO_ANO - 1), 2026), null, 'pouca música, nada');

// --- O catálogo: idade (mediana pesada) e géneros (pelo tempo)
const catalogo = new Map<string, InfoDoCatalogo>();
for (const x of rows) {
  const k = `${x.source}:${x.sourceId}`;
  const ano = x.title === 'Hino' ? 2020 : x.title === 'FOMDJ' ? 2025 : 2018;
  const genero = x.title === 'Hino' ? 'Rap/Hip Hop' : x.title === 'FOMDJ' ? 'Pop' : x.title.startsWith('Nova') ? `G${x.title.slice(-1)}` : 'Electro';
  catalogo.set(k, { ano, genero });
}
const idade = idadeMusical(rows, 2026, catalogo);
assert.deepEqual(idade, { idade: 24, pico: 2020 }, 'metade do tempo é de 2020: quem tinha 18 em 2020 tem 24 em 2026');
const gens = generosDoAno(rows, 2026, catalogo)!;
assert.equal(gens.lista[0]![0], 'Rap/Hip Hop');
assert.equal(gens.lista[gens.lista.length - 1]![0], 'Other', 'mais de cinco: o resto em "Other"');
assert.ok(Math.abs(gens.lista.reduce((s, [, v]) => s + v, 0) - 100) <= 3, 'as partes somam ~100');
assert.equal(gens.total, 12);
const comCatalogo = calcularAnoEmMusica(rows, 2026, { catalogo, agora: new Date(2026, 11, 2) })!;
assert.equal(comCatalogo.dados.idade!.atual, 24);
assert.equal(comCatalogo.dados.idade!.anterior, null, '2025 tem pouco: não há pergunta');
const pedidas = faixasParaOCatalogo(rows, 2026);
assert.ok(pedidas.some((p) => p.sourceId === 'Antigo:Velha'), 'pergunta também pelo ano anterior');
assert.equal(new Set(pedidas.map((p) => `${p.source}:${p.sourceId}`)).size, pedidas.length, 'sem repetidas');

// --- As descobertas (3/12): fora do começo do histórico, e com escutas que cheguem
{
  const h: PlayRow[] = [];
  // O histórico começa a 8/7: o que se ouvia no primeiro mês não é descoberta.
  for (let i = 0; i < 30; i++) h.push(linha(6, 8 + (i % 20), 15, 'Antes', 'Ja Ouvia'));
  for (let i = 0; i < 10; i++) h.push(linha(8, 10 + i, 15, 'Nova a sério', 'Descoberta'));
  for (let i = 0; i < 2; i++) h.push(linha(8, 12, 15, 'Passou no Radio', 'De Passagem'));
  for (let i = 0; i < 12; i++) h.push(linha(9, 1 + i, 15, 'Leak', 'canal de uploads'));
  const semLeitor = calcularAnoEmMusica(h, 2026, { agora: new Date(2026, 11, 2) })!.dados;
  assert.deepEqual([semLeitor.descobertas!.total, semLeitor.descobertas!.melhor!.nome], [2, 'canal de uploads'], 'sem o leitor, o canal conta');
  const comLeitor = calcularAnoEmMusica(h, 2026, {
    agora: new Date(2026, 11, 2), artistaDe: (r) => (r.artist === 'canal de uploads' ? null : r.artist),
  })!.dados;
  assert.deepEqual([comLeitor.descobertas!.total, comLeitor.descobertas!.melhor!.nome], [1, 'Descoberta'], 'com o leitor, só o artista');
  assert.ok(!comLeitor.artistas.some((a) => a.nome === 'canal de uploads'), 'e o canal não é artista do ano');
}

// --- A personalidade, por pontuação (3/12)
const base = {
  hora: 15, ultimaDaNoite: null, parteDoUm: 0.1, nomeDoUm: 'X', novos: 5, artistasUnicos: 100,
  faixaMaisTocada: { titulo: 'T', plays: 20 }, diasComMusica: 100, diasDoAno: 336, parteDaNoite: 0.1, parteDaManha: 0.1,
};
assert.equal(personalidade({ ...base, hora: 7, parteDaManha: 0.35 }).tipo, 'The Early Bird');
assert.equal(personalidade({ ...base, hora: 7 }).tipo, 'The Free Spirit', 'o pico às 7 h com 10 % das escutas de manhã não chega');
assert.equal(personalidade({ ...base, parteDoUm: 0.3 }).tipo, 'The Loyalist');
assert.equal(personalidade({ ...base, novos: 60 }).tipo, 'The Explorer');
assert.equal(personalidade({ ...base, novos: 10, artistasUnicos: 12 }).tipo, 'The Free Spirit', 'poucas descobertas não fazem um Explorer');
// O caso do João: as descobertas já não passam sempre; ganha o que mais se destaca.
assert.equal(personalidade({ ...base, novos: 40, artistasUnicos: 100, faixaMaisTocada: { titulo: 'T', plays: 374 } }).tipo, 'The Replayer');
assert.equal(personalidade({ ...base, novos: 80, artistasUnicos: 100, faixaMaisTocada: { titulo: 'T', plays: 160 } }).tipo, 'The Explorer');
assert.equal(personalidade({ ...base, faixaMaisTocada: { titulo: '<b>', plays: 200 } }).tipo, 'The Replayer');
assert.ok(!personalidade({ ...base, faixaMaisTocada: { titulo: '<b>', plays: 200 } }).linha.includes('<b>'), 'o título vai escapado');
assert.equal(personalidade({ ...base, diasComMusica: 300 }).tipo, 'The Daily Ritual');
assert.equal(personalidade(base).tipo, 'The Free Spirit');

// --- A página: os dados entram num <script> sem o poderem fechar
const html = readFileSync('src/wrapped/historia.html', 'utf8');
assert.ok(html.includes('<!--__DADOS_DO_ANO__-->'), 'a página tem o marcador dos dados');
for (const [, codigo] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  // Um erro de sintaxe na página só se via ao abrir a story: aqui falha logo.
  assert.doesNotThrow(() => new Function(codigo!), 'o script da página compila');
}
const perigoso = { ...d, musicas: [{ ...d.musicas[0]!, titulo: '</script><script>alert(1)</script> $&  ' }] };
const pronta = paginaComDados(html, perigoso);
const inicioDados = pronta.indexOf('<script>window.__ANO__ = ');
assert.ok(inicioDados > 0, 'os dados entraram no lugar do marcador');
const blocoDados = pronta.slice(inicioDados + '<script>'.length, pronta.indexOf('</script>', inicioDados));
assert.ok(!blocoDados.includes('</script'), 'nenhum título fecha a etiqueta');
assert.ok(blocoDados.includes('$&'), 'o "$&" fica como está');
assert.ok(!blocoDados.includes(' '), 'nem parte a linha do JavaScript');
const dentro = JSON.parse(blocoDados.slice(blocoDados.indexOf('=') + 1).trim().replace(/;$/, ''));
assert.equal(dentro.musicas[0].titulo, perigoso.musicas[0]!.titulo, 'e o título chega inteiro');

// --- Completar o género e o ano (3/12): as que pesam mais, sem género nem ano, até ao alvo
{
  const fx = (id: string, peso: number) => ({ source: 'youtube', sourceId: id, peso });
  const faixas = [fx('a', 50), fx('b', 30), fx('c', 10), fx('d', 6), fx('e', 4)];
  const cat = new Map<string, { genero?: string | null; ano?: number | null; semEdicao?: boolean }>([
    ['youtube:b', { genero: 'Rap/Hip Hop', ano: 2024 }],
    ['youtube:c', { genero: null, ano: null, semEdicao: true }],
  ]);
  // Sabe-se 30 de 100. Com o alvo de 60 %, basta a "a" (50): 80 %.
  assert.deepEqual(escolherParaCompletar(faixas, cat).map((f) => f.sourceId), ['a']);
  // Com o alvo a 95 %: a "c" não existe no Deezer (fica de fora), seguem-se a "d" e a "e".
  assert.deepEqual(escolherParaCompletar(faixas, cat, { alvo: 0.95 }).map((f) => f.sourceId), ['a', 'd', 'e']);
  assert.deepEqual(escolherParaCompletar(faixas, cat, { alvo: 0.95, maximo: 2 }).map((f) => f.sourceId), ['a', 'd'], 'o máximo manda');
  assert.deepEqual(escolherParaCompletar(faixas, new Map([['youtube:a', { ano: 2001 }], ['youtube:b', { ano: 2002 }]])), [],
    'já coberto (o ano também conta): nada a fazer');
  assert.deepEqual(escolherParaCompletar([], cat), []);
  const doAno = faixasParaCompletar(rows, 2026);
  assert.ok(doAno.length > 0 && doAno.every((f, i) => i === 0 || doAno[i - 1]!.peso >= f.peso), 'da que pesa mais para a que pesa menos');
  assert.ok(doAno.every((f) => f.sourceId), 'só com id');
}

// --- As fotos que chegam depois (3/12): quem ainda não tem, e de quem é cada cara
{
  const r2 = calcularAnoEmMusica(rows, 2026, { agora: new Date(2026, 11, 2), fotos: new Map([['isak', 'https://f/isak.jpg']]) })!;
  const falta = fotosEmFalta(r2.dados);
  assert.ok(!falta.includes('Isak'), 'quem tem foto não está em falta');
  assert.ok(falta.includes('Playboi Carti'), 'o resto do topo está');
  const desc = r2.dados.descobertas;
  assert.ok(desc && Array.isArray(desc.nomesDasCaras) && desc.nomesDasCaras.length === desc.caras.length, 'cada cara sabe de quem é');
  for (const n of desc!.nomesDasCaras!) assert.ok(falta.includes(n), `a cara de ${n} sem foto está em falta`);
}
{
  const pagina = readFileSync('src/wrapped/historia.html', 'utf8').replace(/\r\n/g, '\n');
  assert.match(pagina, /class="foto ap" data-foto="\$\{esc\(String\(a\.nome\)\.toLowerCase\(\)\)\}"/, 'o n.º 1 diz de quem é a foto');
  assert.match(pagina, /<span data-foto="\$\{esc\(String\(desc\.melhor\.nome\)\.toLowerCase\(\)\)\}"/, 'a melhor descoberta também');
  assert.ok(pagina.includes("return typeof u === 'string' && /^https:\\/\\//.test(u) ? u : null;"), 'só fotos https');
  assert.match(pagina, /else if \(e\.data && e\.data\.duotoneAnoFotos\) window\.historia\.fotos\(e\.data\.duotoneAnoFotos\);/);
  // 8/12: o url() vai para dentro de style="…". Com aspas, o atributo fechava no
  // "url(" e nenhuma foto (nem a capa do disco) entrava ao desenhar a página.
  const linha = (nome: string) => pagina.split('\n').find((l) => l.startsWith(`const ${nome} = `))!;
  const fundoDe = new Function(`${linha('url')}\n${linha('FUNDOS')}\n${linha('fundoDe')}\nreturn fundoDe;`)() as (f: string | null, i: number) => string;
  for (const f of ['https://cdn.exemplo/a.jpg', `https://cdn.exemplo/a"b'c.jpg`]) {
    const estilo = fundoDe(f, 0);
    assert.ok(!estilo.includes('"'), `sem aspas dentro do style: ${estilo}`);
    assert.match(estilo, /^background-image:url\('https:\/\/cdn\.exemplo\/a[^']*\.jpg'\)$/);
  }
  assert.doesNotMatch(pagina, /style="[^"]*url\("/, 'nenhum style com url("…")');
}

// --- O fim (15/12): os títulos limpos e a capa quadrada da música do ano
{
  const sujas: PlayRow[] = [];
  for (let i = 0; i < 60; i++) {
    sujas.push({ ...linha(i % 12, 1 + (i % 27), 21, 'Playboi Carti - @ MEH [Official Video]', 'Playboi Carti'), sourceId: 'meh' });
  }
  const cat = new Map<string, InfoDoCatalogo>([['youtube:meh', { genero: 'Rap/Hip Hop', ano: 2024, capa: 'https://cdn-images.dzcdn.net/images/cover/x/1000x1000.jpg' }]]);
  const r3 = calcularAnoEmMusica(sujas, 2026, { agora: new Date(2026, 11, 2), catalogo: cat })!;
  assert.equal(r3.dados.musicas[0]!.titulo, '@ MEH', 'o título como em todo o lado (tituloDaFaixa)');
  assert.equal(r3.dados.musicas[0]!.artista, 'Playboi Carti');
  assert.equal(r3.dados.musicas[0]!.quadrada, 'https://cdn-images.dzcdn.net/images/cover/x/1000x1000.jpg', 'a capa quadrada vem do catálogo');
  const semCatalogo = calcularAnoEmMusica(sujas, 2026, { agora: new Date(2026, 11, 2) })!;
  assert.equal(semCatalogo.dados.musicas[0]!.quadrada, null, 'uma miniatura 16:9 não é capa quadrada');
  const ytm = sujas.map((x) => ({ ...x, artworkUrl: 'https://lh3.googleusercontent.com/abc=w120-h120-l90-rj' }));
  assert.equal(calcularAnoEmMusica(ytm, 2026, { agora: new Date(2026, 11, 2) })!.dados.musicas[0]!.quadrada,
    'https://lh3.googleusercontent.com/abc=w1000-h1000-l90-rj', 'a quadrada do YouTube Music, pedida grande');
}
{
  const pagina = html.replace(/\r\n/g, '\n');
  // O fim é a imagem que se partilha: o mesmo desenho na página, na imagem e no vídeo.
  assert.match(pagina, /id: 'fim'[\s\S]*?<canvas class="fim-texto"/);
  // 22/12: o ano debaixo de seda. O pano, o resumo e as medidas são os mesmos nos três.
  const corpo = (nome: string) => pagina.slice(pagina.indexOf(`function ${nome}(`), pagina.indexOf('\n}\n', pagina.indexOf(`function ${nome}(`)));
  for (const f of ['avancarOFim', 'desenharQuadro']) for (const g of ['cenaDoPano(', 'desenharResumo(', 'porFoto(']) assert.ok(corpo(f).includes(g), `${f}: ${g}`);
  assert.match(pagina, /class Pano \{/);
  assert.match(corpo('avancarOFim'), /desenharSemPano\(/, 'sem WebGL2 fica a foto direita');
  assert.match(corpo('ir'), /&& !reduz && guardado && guardado\.pano && !guardado\.falhou\) \{ montar\(n, true\)/, 'o pano cai por cima da página de antes');
  assert.match(corpo('avancarOFim'), /if \(calma && \+\+q\.n % 2\) return;/, 'acabado o filme, metade dos quadros');
  // O metal é o da app e só no vídeo (e na pausa); as respostas são seda. Nada do metal de antes.
  assert.doesNotMatch(pagina, /#dfe1e6 0%|#b3b6be|repeating-radial-gradient/, 'o metal de antes');
  assert.match(pagina, /\.disco \{[^}]*var\(--disco\)/);
  for (const m of ['aluminio', 'aco', 'titanio']) for (const k of ['disco', 'barra']) assert.ok(pagina.includes(`url('pecas/${m}-${k}.webp')`), `${m} ${k}`);
  assert.ok(pagina.includes('enter(el) {\n      montarOFim(el);'), 'a página do fim monta o quadro vivo');
  assert.ok(pagina.includes("i.crossOrigin = 'anonymous';"), 'a peça de cima carrega-se com CORS (senão o canvas não dá a imagem)');
  assert.ok(pagina.includes("carregarHeroi('foto', A.artistas && A.artistas[0] && A.artistas[0].foto);"), 'a foto do n.º 1 primeiro');
  assert.ok(pagina.includes("carregarHeroi('capa', A.musicas && A.musicas[0] && A.musicas[0].quadrada);"), 'depois a capa da música do ano');
  assert.ok(pagina.includes("return { tipo: 'ano', img: null };"), 'e só o ano na seda, sem nenhuma');
  assert.ok(pagina.includes('const BOCADO = 512 * 1024;') && (512 * 1024) % 4 === 0, 'os bocados do vídeo descodificam-se sozinhos');
  assert.ok(pagina.includes("if (A.modo === 'pc') tipos.push('video/webm;codecs=vp9', 'video/webm');"), 'o iPhone só grava mp4');
  assert.ok(pagina.includes('if (U && !(quadroVivo && quadroVivo.cobre)) pintar(gl, U, cv.width, cv.height, st);'), 'o fundo da story não se pinta por baixo do fim');
  assert.ok(/largarOFim\(\);\n  if \(velha\)[^\n]*\n  else \{ vestir\(pg\); camada\.innerHTML = html; \}/.test(pagina), 'ao sair do fim, o WebGL dele vai-se');
  // Os Top artists pela ordem deles, as reproduções (15/12): com os minutos, o n.º 2 tinha a barra maior.
  assert.ok(pagina.includes('const barra = (a) => (a.plays / Math.max(1, arts[0].plays)) * MAX_BARRA;'));
  assert.ok(pagina.includes("${tr(`${fmt(a.plays)} ${a.plays === 1 ? 'play' : 'plays'}`)}</div>`;"));
  assert.ok(!/a\.minutos \/ Math\.max\(1, arts\[0\]\.minutos\)/.test(pagina), 'nada de barras pelos minutos');
  assert.ok(d.artistas.every((a, i) => i === 0 || d.artistas[i - 1]!.plays >= a.plays), 'os artistas vêm pelas reproduções');
  // Sem um único "YouTube" à vista na página.
  for (const [, codigo] of pagina.matchAll(/`([^`]*)`/g)) assert.ok(!/youtube/i.test(codigo!), 'a página não fala do YouTube');
}

// --- O gerado está em dia com a página, e não vai à rede
const gerado = readFileSync('src/wrapped/historiaDoAno.gerado.ts', 'utf8');
assert.equal(gerado.replace(/\r\n/g, '\n'), modulo(html), 'historiaDoAno.gerado.ts atrasado: corre node scripts/gerar-historia-do-ano.mjs');
assert.ok(!/url\('pecas/.test(gerado), 'as peças de metal e de seda também vão dentro');
assert.ok(!/https?:\/\//.test(gerado), 'a página embutida não pede nada à rede (as fontes vão dentro)');

console.log('ano em música: ok');
