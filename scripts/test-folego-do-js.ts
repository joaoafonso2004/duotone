/**
 * O fôlego do JavaScript -- src/lib/folegoDoJs.ts (1/10).
 *
 * Correr: node --experimental-strip-types scripts/test-folego-do-js.ts
 */
import { contarDesenho, instalarContadorDoReact, juntarAoEcra, quemDesenhou, textoDeQuemTrabalha, trabalharEm } from '../src/lib/quemTrabalha.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  dadosDoEventoLento, JANELA_MS, juntarAmostra, juntarMarca, lerAmostra, lerHermes, MAXIMO_DE_AMOSTRAS, MAXIMO_DE_MARCAS,
  MAXIMO_DE_TRAVOES, registarTravao, resumoDoFolego, ritmoDosPares, tarefasNaJanela, textoDaMemoria, textoDoFolego,
  TRAVAO_MINIMO_MS, TRAVAO_SENTIDO_MS, type AmostraDaMemoria, type Contexto, type MarcaDeTarefa, type Travao,
} from '../src/lib/folegoDoJs.ts';
import { medirTrabalho, msDeTrabalho } from '../src/lib/trabalhoLocal.ts';

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}

const T0 = 1_800_000_000_000;
const ctx: Contexto = { abertaHaMin: 95, fila: 812, avisoDoLeitorMs: 14, linhasMontadas: 240, heapMB: 180, recolhas: 900, recolhasMs: 41_000 };

caso('um fotograma perdido não é um travão, e sem nada a mudar a lista é a mesma', () => {
  const lista: Travao[] = [{ em: T0, ms: 300, visivel: true }];
  const depois = registarTravao(lista, { em: T0 + 500, ms: TRAVAO_MINIMO_MS - 1, visivel: true });
  assert.equal(depois, lista, 'sem lixo a cada meio segundo');
});

caso('um travão entra; os velhos saem; há teto', () => {
  let lista: readonly Travao[] = [{ em: T0, ms: 300, visivel: true }];
  lista = registarTravao(lista, { em: T0 + 1000, ms: 1500, visivel: true });
  assert.equal(lista.length, 2);
  lista = registarTravao(lista, { em: T0 + JANELA_MS + 500, ms: 200, visivel: true });
  assert.deepEqual(lista.map((t) => t.ms), [1500, 200], 'o de há mais de 15 min saiu');
  let muitos: readonly Travao[] = [];
  for (let i = 0; i < MAXIMO_DE_TRAVOES + 50; i++) muitos = registarTravao(muitos, { em: T0 + i, ms: 150, visivel: true });
  assert.equal(muitos.length, MAXIMO_DE_TRAVOES);
});

caso('o resumo conta só com a app à frente', () => {
  const r = resumoDoFolego([
    { em: T0, ms: 1800, visivel: true },
    { em: T0 + 1, ms: 200, visivel: true },
    { em: T0 + 2, ms: 9000, visivel: false },
  ]);
  assert.deepEqual(r, { travoes: 2, sentidos: 1, maiorMs: 1800, presoMs: 2000 });
});

caso('as estatísticas do Hermes, com o que faltar a null', () => {
  assert.deepEqual(lerHermes({ js_heapSize: 188_743_680, js_numGCs: 900, js_gcTime: 41.2 }), { heapMB: 180, recolhas: 900, recolhasMs: 41_200 });
  assert.deepEqual(lerHermes(undefined), { heapMB: null, recolhas: null, recolhasMs: null });
  assert.deepEqual(lerHermes({ js_heapSize: 'x' }), { heapMB: null, recolhas: null, recolhasMs: null });
});

caso('o texto diz o que cresce, e os piores com a hora', () => {
  const texto = textoDoFolego([{ em: T0 - 30_000, ms: 1800, visivel: true }, { em: T0 - 5_000, ms: 120, visivel: true }], ctx, T0);
  assert.match(texto, /stalls: 2 over 100 ms, 1 over 500 ms, longest 1800 ms/);
  assert.match(texto, /app open for 95 min · queue 812 songs · list rows mounted 240 · one player update reaches everyone in 14 ms/);
  assert.match(texto, /memory 180 MB · garbage collections 900 \(41000 ms in total\)/);
  assert.match(texto, /  1800 ms, 30 s ago/);
  assert.ok(!/120 ms, /.test(texto), `só se listam os que se sentem (>= ${TRAVAO_SENTIDO_MS} ms)`);
});

console.log('\no que corria num travão (8/12, T7)');
caso('as tarefas da janela, sem repetir e pela ordem; fora dela não contam', () => {
  const marcas: MarcaDeTarefa[] = [
    { em: T0 - 900, tarefa: 'voltar' },
    { em: T0 + 10, tarefa: 'separador' },
    { em: T0 + 20, tarefa: 'biblioteca' },
    { em: T0 + 30, tarefa: 'separador' },
    { em: T0 + 2000, tarefa: 'tocar' },
  ];
  assert.deepEqual(tarefasNaJanela(marcas, T0, T0 + 1500), ['separador', 'biblioteca']);
  const vazia = tarefasNaJanela(marcas, T0 + 3000, T0 + 4000);
  assert.deepEqual(vazia, []);
  assert.equal(vazia, tarefasNaJanela([], 0, 1), 'sem marcas não faz lixo (a mesma lista vazia)');
  let l: readonly MarcaDeTarefa[] = [];
  for (let i = 0; i < MAXIMO_DE_MARCAS + 10; i++) l = juntarMarca(l, { em: T0 + i, tarefa: 'home' });
  assert.equal(l.length, MAXIMO_DE_MARCAS);
});
caso('o relatório diz o que corria, e o evento leva uma chave por tarefa (só números)', () => {
  const texto = textoDoFolego([{ em: T0 - 4_000, ms: 1700, visivel: true, tarefas: ['separador', 'abrir-leitor'] }], ctx, T0);
  assert.match(texto, /  1700 ms, 4 s ago · while: separador, abrir-leitor/);
  const d = dadosDoEventoLento(1700, ctx, ['separador', 'abrir-leitor']);
  assert.equal(d.em_separador, 1);
  assert.equal(d.em_abrir_leitor, 1);
  assert.ok(Object.values(d).every((v) => typeof v === 'number'));
});
caso('o medidor marca o leitor, a biblioteca, a Home e o regresso; os separadores marcam-se na barra', () => {
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const folego = ler('src/state/folego.ts');
  assert.match(folego, /if \(s\.current !== p\.current\) marcarTarefa\('tocar'\);/);
  assert.match(folego, /if \(s\.expanded && !p\.expanded\) marcarTarefa\('abrir-leitor'\);/);
  assert.match(folego, /ouvirFaixas\(\(\) => marcarTarefa\('biblioteca'\)\)/);
  assert.match(folego, /if \(estado === 'active'\) marcarTarefa\('voltar'\);/);
  // Só a partir do travão mínimo: o passo de meio segundo não faz lixo.
  assert.match(folego, /conta && atraso >= TRAVAO_MINIMO_MS \? tarefasNaJanela\(marcas, esperado - PASSO_MS, agora\) : undefined/);
  assert.match(folego, /dadosDoEventoLento\(atraso, contexto\(true\), tarefas, \{/);
});

caso('o evento diz quanto do travão foi a ler artistas (26/12)', () => {
  const antes = Date.now();
  const gastar = (ms: number) => { const t = performance.now(); while (performance.now() - t < ms); };
  medirTrabalho('artists.history', () => gastar(20));
  medirTrabalho('library.merge', () => gastar(20));
  medirTrabalho('artists.library', () => gastar(1));
  const artistasMs = msDeTrabalho('artists.', antes, Date.now()), medidoMs = msDeTrabalho('', antes, Date.now());
  assert.ok(artistasMs >= 20 && medidoMs >= artistasMs + 20, `${artistasMs} de ${medidoMs}`);
  assert.equal(msDeTrabalho('artists.', antes - 5000, antes - 1000), 0, 'fora da janela não conta');
  const d = dadosDoEventoLento(900, ctx, [], { artistasMs, medidoMs });
  assert.equal(d.artistas_ms, artistasMs);
  assert.equal(d.medido_ms, medidoMs);
});

caso('o evento leva só números', () => {
  const d = dadosDoEventoLento(1234.6, { ...ctx, avisoDoLeitorMs: null });
  assert.deepEqual(d, { ms: 1235, aberta_min: 95, fila: 812, linhas: 240, heap_mb: 180, gcs: 900, gc_ms: 41_000 });
  assert.ok(Object.values(d).every((v) => typeof v === 'number'));
});

console.log('\na memória por minuto (4/10)');
const am = (min: number, recolhas: number, mb: number | null, visivel = true): AmostraDaMemoria =>
  ({ em: T0 + min * 60_000, recolhas, recolhasMs: recolhas * 2, alocadoMB: mb, visivel });
caso('lê as estatísticas do Hermes; sem as recolhas não há amostra', () => {
  assert.deepEqual(lerAmostra({ js_numGCs: 10, js_gcTime: 0.5, js_totalAllocatedBytes: 3 * 1_048_576 }, T0, true),
    { em: T0, recolhas: 10, recolhasMs: 500, alocadoMB: 3, visivel: true });
  assert.equal(lerAmostra({ js_gcTime: 0.5 }, T0, true), null);
  assert.equal(lerAmostra(undefined, T0, true)?.alocadoMB ?? null, null);
});
caso('o arranque e o resto ficam separados', () => {
  const lista = [am(0, 0, 0), am(1, 600, 90), am(2, 660, 100), am(3, 720, 110)];
  const linhas = textoDaMemoria(lista);
  assert.match(linhas[0], /first minute after opening: 600 collections\/min, 1200 ms\/min, 90 MB allocated\/min/);
  assert.match(linhas[1], /last minutes with the app open: 60 collections\/min, 120 ms\/min, 10 MB allocated\/min \(over 2 min\)/);
});
caso('o tempo em segundo plano não entra (o par que o atravessa fica de fora)', () => {
  const lista = [am(0, 0, 0), am(1, 100, 10), am(2, 160, 16, false), am(30, 200, 20), am(31, 220, 22)];
  const r = ritmoDosPares(lista.slice(1));
  assert.equal(r?.minutos, 2, 'o 1-2 acaba na saída (à frente até ao fim) e o 30-31; o 2-30 atravessa o segundo plano');
  assert.equal(ritmoDosPares([am(0, 0, 0), am(0.2, 5, 1)]), null, 'menos de meio minuto não diz nada');
});
caso('a app a ir e voltar de 1 em 4 min mede na mesma (29/10)', () => {
  // Visitas: volta (T) -> sai (F), sem nenhuma amostra de minuto no meio.
  const lista = [
    am(0, 0, 0), am(8, 700, 100, false),
    am(10, 710, 101), am(13, 1000, 700, false),
    am(14, 1010, 701), am(18, 1500, 1400, false),
  ];
  const r = ritmoDosPares(lista.slice(1));
  assert.equal(r?.minutos, 7, '3 + 4 min à frente; os troços em segundo plano não entram');
  assert.equal(r?.mbPorMin, 185.4, '(599 + 699) MB em 7 min');
  assert.match(textoDaMemoria(lista)[1], /MB allocated\/min \(over 7 min\)/);
});
caso('uma app suspensa sem aviso (dois minutos seguidos muito afastados) não conta', () => {
  const lista = [am(0, 0, 0), am(1, 60, 6), am(20, 900, 900), am(21, 960, 906)];
  const r = ritmoDosPares(lista.slice(1));
  assert.equal(r?.minutos, 1, 'só o 20-21; o 1-20 passou-se com a app suspensa');
});
caso('sem o alocado, diz só as recolhas; e a lista tem teto', () => {
  assert.doesNotMatch(textoDaMemoria([am(0, 0, null), am(1, 60, null), am(2, 90, null)])[1], /allocated/);
  let l: readonly AmostraDaMemoria[] = [];
  for (let i = 0; i < MAXIMO_DE_AMOSTRAS + 5; i++) l = juntarAmostra(l, am(i, i, i));
  assert.equal(l.length, MAXIMO_DE_AMOSTRAS);
  assert.match(textoDoFolego([], ctx, T0, [am(0, 0, 0), am(1, 60, 6)]), /first minute after opening: 60 collections/);
});

// Um React a fingir: cada fibra com a anterior (`alternate`) e, se foi clonada, filhos novos.
const fibra = (nome: string, desenhou: boolean, filhos: any[] = [], tag = 0): any => {
  const antes: any = { child: {} };
  const f: any = { tag, flags: desenhou ? 1 : 0, type: { name: nome }, child: filhos[0] ?? null, sibling: null, alternate: antes };
  filhos.forEach((c, i) => { c.sibling = filhos[i + 1] ?? null; });
  return f;
};
caso('quem começou o desenho: o de cima, sem os que foram por arrasto nem os ramos em que o React não entrou', () => {
  const parado = fibra('Parado', false, [fibra('MarcaAntiga', true)]);
  parado.alternate.child = parado.child;
  const novo = fibra('Montado', true);
  novo.alternate = null;
  const raiz = fibra('raiz', false, [fibra('App', false, [fibra('Relogio', true, [fibra('Texto', true)]), parado, novo, fibra('View', false, [fibra('Barra', true)], 5)])], 3);
  assert.deepEqual(quemDesenhou(raiz), ['Relogio', 'Barra']);
  assert.deepEqual(quemDesenhou(null), []);
  trabalharEm('Search, idle');
  for (let i = 0; i < 40; i++) contarDesenho({ current: raiz }, 1000 + i * 100);
  juntarAoEcra('Search, idle', 60_000, 500);
  trabalharEm(null);
  contarDesenho({ current: raiz }, 99_000);
  const texto = textoDeQuemTrabalha().join('\n');
  assert.match(texto, /Search, idle: 1\.0 min, 40 redraws\/min, 500 MB\/min \| Relogio \d+, Barra \d+/, 'escondida não conta');
});
caso('o gancho do React só entra onde não há outro, e nunca no PC', () => {
  const g: any = {};
  assert.equal(instalarContadorDoReact(g), true);
  assert.equal(g.__REACT_DEVTOOLS_GLOBAL_HOOK__.inject(), 1);
  assert.equal(instalarContadorDoReact(g), false, 'o das ferramentas do React fica');
  assert.equal(instalarContadorDoReact({ document: {} }), false);
  assert.match(readFileSync(new URL('../index.ts', import.meta.url), 'utf8'), /^import '\.\/src\/lib\/instalarQuemTrabalha';/, 'antes de o React carregar');
});

caso('a ligação: só no iPhone, no relatório, e cada linha conta-se', () => {
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(ler('App.tsx'), /if \(Platform\.OS !== 'web'\) iniciarMedidorDoFolego\(\);/);
  assert.match(ler('src/lib/relatorioDeReproducao.ts'), /\$\{textoDoFolegoAgora\(\)\}/);
  assert.match(ler('src/components/TrackRow.tsx'), /useEffect\(\(\) => contarLinhaMontada\(\), \[\]\);/);
  assert.match(ler('src/state/folego.ts'), /const conta = !saltar && atraso <= 20_000;/, 'a app suspensa não conta');
  // Com o ecrã desligado não acorda o iPhone (1/10): só se agenda à frente.
  assert.match(ler('src/state/folego.ts'), /if \(AppState\.currentState !== 'background'\) agendar\(\);\r?\n  \};/, 'o passo pára em segundo plano');
  assert.match(ler('src/state/folego.ts'), /clearTimeout\(timer\);\r?\n    if \(vivo && estado !== 'background'\) agendar\(\);/, 'e volta ao voltar');
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam`); process.exit(1); }
console.log('\nFôlego do JavaScript: todos os casos passaram.');
