/**
 * O New to you da Home (9/12): um monte do aparelho que roda (outro lote a cada dia e
 * a cada refrescar, sem rede), a rede só a encher o monte com outros artistas e
 * outras faixas, e o que se guarda da Home a ensinar as descobertas. Também a ordem
 * nova da Home do iPhone: o New to you no topo e o Made for you onde estavam os
 * Rare finds.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  artistasAprendidos, artistasParaEncher, baralharComSemente, DESCANSO_MS, escutasComAprendidos, juntarAoMonte,
  JANELA_DOS_ACEITES_MS, lerAceites, limparMostradas, marcarMostradas, porMostrar, POR_LOTE, proximoLote,
  TAMANHO_DO_MONTE, type Aceite,
} from '../src/lib/novoParaTi.ts';

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU  ${nome}\n${(e as Error).message}`); }
}
const DIA = 24 * 60 * 60 * 1000;
const id = (t: { k: string }) => t.k;
const faixas = (n: number, de = 0) => Array.from({ length: n }, (_, i) => ({ k: `f${de + i}` }));

caso('cada dia e cada refrescar mostram o lote seguinte, primeiro as nunca vistas', () => {
  const monte = faixas(40);
  let mostradas = {};
  const agora = 1_000 * DIA;
  const vistas = new Set<string>();
  for (let volta = 0; volta < 3; volta++) {
    const lote = proximoLote(monte, mostradas, agora + volta, id);
    assert.equal(lote.length, POR_LOTE);
    for (const t of lote) { assert.ok(!vistas.has(t.k), `${t.k} repetida antes de acabarem as novas`); vistas.add(t.k); }
    mostradas = marcarMostradas(mostradas, lote, agora + volta, id);
  }
  // Com as novas a acabar, vêm as que descansaram mais (e as de há pouco só no fim).
  const quase = proximoLote(monte, mostradas, agora + 10, id);
  assert.deepEqual(quase.slice(0, 4).map(id), ['f36', 'f37', 'f38', 'f39'], 'as quatro que faltavam primeiro');
  assert.deepEqual(quase.slice(4).map(id), ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7'], 'depois as mostradas há mais tempo');
});

caso('uma mostrada descansa 21 dias antes de contar outra vez como por mostrar', () => {
  const monte = faixas(3);
  const agora = 2_000 * DIA;
  const m = marcarMostradas({}, monte.slice(0, 2), agora - DESCANSO_MS - DIA, id);
  const m2 = marcarMostradas(m, monte.slice(2), agora - DIA, id);
  assert.equal(porMostrar(monte, m2, agora, id), 2, 'as duas antigas descansaram, a de ontem não');
  assert.equal(porMostrar(monte, m2, agora, id, (t) => t.k !== 'f0'), 1, 'a que entretanto se guardou não conta');
});

caso('o que se guardou ou ocultou sai do lote', () => {
  const lote = proximoLote(faixas(5), {}, 0, id, (t) => t.k !== 'f1');
  assert.deepEqual(lote.map(id), ['f0', 'f2', 'f3', 'f4']);
});

caso('o monte não repete e corta as mais antigas', () => {
  const m = juntarAoMonte(faixas(TAMANHO_DO_MONTE - 2), [...faixas(5, TAMANHO_DO_MONTE - 4)], id);
  assert.equal(m.length, TAMANHO_DO_MONTE);
  assert.equal(new Set(m.map(id)).size, m.length, 'sem repetidas');
  assert.equal(m[0]!.k, 'f1', 'a mais antiga saiu');
  assert.equal(m.at(-1)!.k, `f${TAMANHO_DO_MONTE}`);
});

caso('as mostradas esquecem-se depois de 60 dias, e o lixo não entra', () => {
  const agora = 3_000 * DIA;
  const m = limparMostradas({ a: agora - 59 * DIA, b: agora - 61 * DIA, c: 'x', d: NaN }, agora);
  assert.deepEqual(Object.keys(m), ['a']);
  assert.deepEqual(limparMostradas(null, agora), {});
});

caso('os artistas rodam a cada enchida, com os aprendidos à frente', () => {
  const nomes = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const chave = (n: string) => n.toLowerCase();
  assert.deepEqual(artistasParaEncher(nomes, [], 0, 3, chave).slice(0, 3), ['A', 'B', 'C']);
  assert.deepEqual(artistasParaEncher(nomes, [], 1, 3, chave).slice(0, 3), ['D', 'E', 'F'], 'a volta seguinte começa noutro sítio');
  assert.deepEqual(artistasParaEncher(nomes, [], 2, 3, chave).slice(0, 3), ['G', 'A', 'B'], 'e dá a volta');
  const comAprendido = artistasParaEncher(nomes, ['E', 'Z'], 1, 3, chave);
  assert.deepEqual(comAprendido.slice(0, 2), ['E', 'Z'], 'o que se guardou da Home vai primeiro');
  assert.equal(comAprendido.filter((n) => n === 'E').length, 1, 'sem repetidos');
  assert.equal(comAprendido.length, 8);
});

caso('as faixas de um artista baralham pela semente: a mesma volta dá a mesma ordem, outra volta outra', () => {
  const l = Array.from({ length: 20 }, (_, i) => i);
  assert.deepEqual(baralharComSemente(l, 5), baralharComSemente(l, 5));
  assert.notDeepEqual(baralharComSemente(l, 5), baralharComSemente(l, 6));
  assert.deepEqual([...baralharComSemente(l, 9)].sort((a, b) => a - b), l, 'só muda a ordem');
});

caso('aprender: cada música guardada da Home sobe o artista nas âncoras', () => {
  const agora = 4_000 * DIA;
  const aceite = (artista: string, faixa: string, diasAtras = 1): Aceite => ({ artista, nome: artista.toUpperCase(), faixa, em: agora - diasAtras * DIA });
  const lidos = lerAceites([
    aceite('x', 'yt:1'), aceite('x', 'yt:2'), aceite('y', 'yt:3'),
    aceite('x', 'yt:1', 2), // a mesma faixa outra vez: conta uma
    aceite('z', 'yt:4', JANELA_DOS_ACEITES_MS / DIA + 1), // fora do prazo
    { artista: '', nome: 'a', faixa: 'yt:5', em: agora }, 'lixo',
  ], agora);
  assert.equal(lidos.length, 3);
  assert.deepEqual(artistasAprendidos(lidos).map((a) => [a.chave, a.vezes]), [['x', 2], ['y', 1]]);
  const escutas = new Map([['a', 300], ['b', 120], ['c', 80], ['y', 5]]);
  const r = escutasComAprendidos(escutas, new Map(), lidos);
  assert.equal(r.escutas.get('x'), 160, 'duas vezes as escutas do terceiro mais ouvido');
  assert.equal(r.escutas.get('y'), 85, 'quem já lá estava soma');
  assert.equal(r.externos.get('x'), 'X', 'um artista novo pode ser âncora');
  assert.ok(!r.externos.has('y'));
  assert.equal(escutas.get('y'), 5, 'o perfil de origem não muda (o Smart Shuffle lê-o)');
  assert.equal(escutasComAprendidos(new Map(), new Map(), lidos).escutas.get('y'), 10, 'sem histórico, 10 por vez');
});

caso('a Home do iPhone: o New to you no topo, o Jump back in, e o Made for you onde estavam os Rare finds', () => {
  const home = ler('src/screens/SearchScreen.tsx');
  const topo = home.indexOf("secoesDaHome.includes('raros') ? blocoDaHome('raros')");
  const voltar = home.indexOf("secoesDaHome.includes('voltar') ? blocoDaHome('voltar')");
  const feito = home.indexOf('<FeitoParaHoje mostrar={oQueHoje} />');
  const resto = home.indexOf('{secoesAbaixo.map(');
  assert.ok(topo > 0 && topo < voltar && voltar < feito && feito < resto, 'a ordem pedida');
  assert.match(home, /\(ficha === 'tudo' \|\| ficha === 'novo'\) && secoesDaHome\.includes\('raros'\)/, 'o New to you também na ficha New');
  assert.match(home, /const NA_PRIMEIRA_LINHA = new Set<SecaoDaHome>\(\['raros', 'voltar', 'misturaDoDia', 'descobrir', 'lancamentos'\]\);/);
  assert.match(home, /case 'raros': return <PrateleiraDeFaixas nome="nuncaLancado" title="New to you" data=\{nuncaLancado\} chegou=\{jaChegou\('nuncaLancado'\)\} aoAbrirAcoes=\{abrirAcoes\} largura=\{LADO_DE_HOJE\} \/>;/, 'sem o selo: o título já o diz');
  assert.doesNotMatch(home, /'Rare finds'/);
  assert.match(ler('src/components/FeitoParaHoje.tsx'), />Made for you<\/Text>/);
  assert.match(ler('src/lib/aparencia.ts'), /raros: 'New to you',/, 'o Customise chama-lhe o mesmo');
  // O lote troca sem salto: o desenho anima, e a fila nova tem a chave do lote.
  assert.match(home, /loteDoNovoParaTi\(nuncaLancado\),\n(?:\s+\/\/.*\n\s+ficha === 'novo'.*\n)?\s+\]\.join\('\|'\);\n\s+useSemSalto\(desenhoDasPrateleiras\);/);
  assert.match(ler('src/components/PrateleirasDaHome.tsx'), /key=\{nome === 'nuncaLancado' \? loteDoNovoParaTi\(data\) : undefined\}/);
  // O puxar não espera pelas descobertas.
  assert.match(home, /Promise\.race\(\[\n\s+Promise\.all\(\[recs\.carregar\(true\), useSocial\.getState\(\)\.refresh\(\)\]\),\n\s+new Promise<void>\(\(r\) => setTimeout\(r, PUXAR_ATE_MS\)\),/);
  const fr = ler('src/i18n/fr.ts');
  for (const k of ['Made for you', 'New to you', 'New every day', 'Close to what you play and like lately']) {
    assert.ok(fr.includes(`  "${k}":`), `o francês de "${k}"`);
  }
});

caso('a rede só enche o monte: outros artistas, outras faixas, e o que se aprendeu primeiro', () => {
  const nl = ler('src/api/naoLancado.ts');
  // Desde 28/12 os do momento, com o peso a mandar; sem histórico, a roda de antes.
  assert.match(nl, /const nomes = await artistasDeInteresse\(biblioteca, volta\);/);
  assert.match(nl, /return ordemPeloPeso\(lista, volta\)\.map\(\(a\) => a\.name\);/);
  assert.match(nl, /artistasParaEncher\(nomes, artistasAprendidos\(aceitesDaHome\(\)\)\.map\(\(a\) => a\.nome\), volta, ARTISTAS, chaveDeArtista\)/);
  assert.match(nl, /\.filter\(\(f\) => !evitarMusicas\?\.has\(chaveDaMusica\(alvo, f\.titulo\)\)\)/, 'o que já está no monte não se volta a procurar');
  assert.match(nl, /baralharComSemente\(faltam, volta \* 7919 \+ alvo\.length\)/, 'e não as primeiras dez da folha');
  const r = ler('src/state/recomendacoes.ts');
  assert.match(r, /if \(monte\.deQuem && porMostrar\(monte\.faixas, monte\.mostradas, agora, trackKey, aindaNova\) >= ENCHER_ABAIXO_DE\) return Promise\.resolve\(false\);/, 'só com poucas por mostrar');
  assert.match(r, /volta: monte\.volta \+ 1,/);
  const d = ler('src/api/descoberta.ts');
  assert.match(d, /const \{ escutas, externos \} = escutasComAprendidos\(perfil\.escutas, perfil\.externos, aceitesDaHome\(\)\);/, 'as descobertas aprendem');
  assert.doesNotMatch(ler('src/api/perfilDeRecomendacoes.ts'), /aceites/i, 'o perfil do Smart Shuffle fica como estava');
});

caso('aprender: só o que tocou a partir da Home e se guardou a seguir, e por conta', () => {
  const a = ler('src/state/aprenderComAHome.ts');
  assert.match(a, /const DA_HOME = new Set<TipoDeOrigem>\(\['prateleira', 'mistura'\]\);/);
  assert.match(a, /if \(!s\.keys\.has\(k\) \|\| p\.keys\.has\(k\)\) continue;/, 'só quando passa a guardada');
  assert.match(a, /for \(const \[k, t\] of tocadas\)/, 'olha para as lembradas, nunca para a biblioteca inteira');
  const s = ler('src/state/aceitesDaHome.ts');
  assert.match(s, /const CHAVE = \(id: string\) => `duotone:aceites-da-home:\$\{id\}`;/, 'no aparelho e por conta');
  assert.doesNotMatch(s, /^import .*(supabase|react-native|\.\/player|\.\/saved)/m, 'leve: as descobertas importam-no');
  assert.match(ler('App.tsx'), /const pararAprender = iniciarAprenderComAHome\(userId\);/);
});

caso('a cada abertura da app: outro lote do New to you e outra ordem nas prateleiras que são um conjunto (10/12)', () => {
  // O João: "sempre que reinicio a app, volta o mesmo ... ao new to you"; "parecem sempre as mesmas músicas".
  assert.match(ler('src/lib/sessao.ts'), /export const INICIO_DA_SESSAO = Date\.now\(\);/);
  const r = ler('src/state/recomendacoes.ts');
  assert.match(r, /const daSessao = nome === 'amigos' \|\| nome === 'esquecidas'\n\s+\? baralharComSemente\(unicas\[nome\], SEMENTE_DA_SESSAO \+ nome\.length\)\n\s+: unicas\[nome\];/);
  // As que têm uma ordem que é a promessa delas (a mais recente, a mais tocada) ficam.
  assert.doesNotMatch(r, /nome === 'ouvirDeNovo' \|\| nome === 'maisTocadas'/);
});

console.log(falhas ? `\n${falhas} falharam` : '\ntudo bem');
process.exit(falhas ? 1 : 0);
