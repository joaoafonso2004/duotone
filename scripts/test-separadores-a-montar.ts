/**
 * Os separadores montam-se depois da abertura, do mais perto ao mais longe
 * (src/lib/separadoresAMontar.ts), e o navegador está ligado assim.
 *
 * Correr: node --experimental-strip-types scripts/test-separadores-a-montar.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { proximoAMontar } from '../src/lib/separadoresAMontar.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}

const rotas = ['Search', 'Songs', 'Artists', 'Playlists', 'Profile', 'Social'].map((name) => ({ key: `${name}-1`, name }));

caso('a partir da Home: as vizinhas já estão, e o resto vai do mais perto ao mais longe', () => {
  const pedidos = new Set<string>();
  const ordem: string[] = [];
  for (let n = proximoAMontar(rotas, 0, pedidos); n; n = proximoAMontar(rotas, 0, pedidos)) {
    ordem.push(n);
    pedidos.add(n);
  }
  assert.deepEqual(ordem, ['Artists', 'Playlists', 'Profile', 'Social']);
});
caso('sem rede abre nas Songs: monta os dois lados por distância', () => {
  const pedidos = new Set<string>();
  const ordem: string[] = [];
  for (let n = proximoAMontar(rotas, 1, pedidos); n; n = proximoAMontar(rotas, 1, pedidos)) { ordem.push(n); pedidos.add(n); }
  assert.deepEqual(ordem, ['Playlists', 'Profile', 'Social']);
});
caso('o que já foi pedido não se pede outra vez', () => {
  assert.equal(proximoAMontar(rotas, 0, new Set(['Artists', 'Playlists', 'Profile', 'Social'])), null);
});

caso('o navegador é lazy com a vizinha pronta, e a barra monta o resto depois da abertura', () => {
  const nav = readFileSync('src/navigation/RootNavigator.tsx', 'utf8');
  assert.match(nav, /lazy: true/);
  assert.match(nav, /lazyPreloadDistance: 1/);
  const barra = readFileSync('src/navigation/BarraDeSeparadores.tsx', 'utf8');
  assert.match(barra, /useAbertura\(\(s\) => s\.aFrente\)/);
  assert.match(barra, /navigation\.preload\(/);
});

caso('cada separador escondido espera que nada se mexa (8/12), e deixa a marca para o medidor', () => {
  const barra = readFileSync('src/navigation/BarraDeSeparadores.tsx', 'utf8').replace(/\r\n/g, '\n');
  // O InteractionManager do React Native 0.86 é um esboço: corre num setImmediate,
  // sem esperar por toques nem pelo leitor a abrir.
  assert.doesNotMatch(barra, /InteractionManager\.runAfterInteractions\(/);
  assert.match(barra, /tarefa = depoisDoMovimento\(\(\) => \{/);
  assert.match(barra, /marcarTarefa\('separador'\);\n\s*navigation\.preload\(nome\);/);
});

caso('o botão de um separador leva sempre à página principal dele (25/10)', () => {
  const barra = readFileSync('src/navigation/BarraDeSeparadores.tsx', 'utf8').replace(/\r\n/g, '\n');
  // Com páginas abertas por cima (um artista, um álbum), a pilha volta à raiz -- aqui ou noutro separador.
  assert.match(barra, /if \(funda && pilha\?\.key && !pilha\.stale\) navigation\.dispatch\(\{ \.\.\.StackActions\.popToTop\(\), target: pilha\.key \}\);/);
  // Já na raiz do separador onde se está, a lista sobe ao topo.
  assert.match(barra, /if \(!funda\) navigation\.emit\(\{ type: 'tabPress'/);
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  Todos os casos passaram.\n');
