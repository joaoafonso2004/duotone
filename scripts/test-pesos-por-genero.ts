/**
 * Os pesos por género nas descobertas (7/12, D3 e D4 do PLANO-FEEDBACK-2026-12-03).
 *
 * Correr: node --experimental-strip-types scripts/test-pesos-por-genero.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  generosDeTopo, generosDosArtistas, ladoDe, PARTES, pesarPorGenero,
} from '../src/lib/pesosPorGenero.ts';
import { alvosDeProcura } from '../src/lib/afinidade.ts';
import { repartir } from '../src/lib/catalogo.ts';

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// O género de um artista: o mais frequente nas músicas dele; sem catálogo, nenhum.
{
  const faixas = [
    { a: 'drake', g: 'rap/hip hop' }, { a: 'drake', g: 'rap/hip hop' }, { a: 'drake', g: 'r&b' },
    { a: 'adele', g: 'pop' }, { a: 'adele', g: null }, { a: 'sem', g: null },
  ];
  const generos = generosDosArtistas(faixas, (f) => f.a, (f) => f.g);
  assert.equal(generos.get('drake'), 'rap/hip hop');
  assert.equal(generos.get('adele'), 'pop');
  assert.equal(generos.has('sem'), false);
  // Empate: a chave mais pequena, sempre a mesma.
  const empate = generosDosArtistas([{ a: 'x', g: 'rock' }, { a: 'x', g: 'pop' }], (f) => f.a, (f) => f.g);
  assert.equal(empate.get('x'), 'pop');
}

// Os géneros de topo pelas escutas somadas.
{
  const generoDe = new Map([['a', 'rap'], ['b', 'rap'], ['c', 'rock'], ['d', 'pop'], ['e', 'jazz']]);
  const escutas = new Map([['a', 10], ['b', 10], ['c', 15], ['d', 5], ['e', 1], ['sem-genero', 100]]);
  assert.deepEqual(generosDeTopo(escutas, generoDe), ['rap', 'rock']);
  assert.deepEqual(generosDeTopo(new Map(), generoDe), []);
}

// Cada lado soma a sua parte, e o total não muda.
{
  const generoDe = new Map([['a', 'rap'], ['b', 'rap'], ['c', 'rock'], ['v', 'rock'], ['w', 'rap']]);
  const candidatos = [
    { chave: 'a', pontos: 1, doPerfil: true },
    { chave: 'b', pontos: 1, doPerfil: true },
    { chave: 'c', pontos: 6, doPerfil: true },
    { chave: 'v', pontos: 2, doPerfil: false },
  ];
  const novos = pesarPorGenero(candidatos, generoDe, ['rap']);
  const total = novos.reduce((s, p) => s + p, 0);
  assert.ok(Math.abs(total - 10) < 1e-9, 'o total fica');
  assert.ok(Math.abs((novos[0]! + novos[1]!) / total - PARTES.topo) < 1e-9, 'os de topo: 70 %');
  assert.ok(Math.abs(novos[2]! / total - PARTES.vizinhos) < 1e-9, 'os outros que se ouvem: 20 %');
  assert.ok(Math.abs(novos[3]! / total - PARTES.fora) < 1e-9, 'os de fora: 10 %');
  assert.equal(novos[0], novos[1], 'dentro do lado, a proporção de antes');
  // Um vizinho das playlists do género de topo é de topo.
  assert.equal(ladoDe({ chave: 'w', doPerfil: false }, generoDe, ['rap']), 'topo');
  // Sem géneros de topo, os pontos de antes.
  assert.deepEqual(pesarPorGenero(candidatos, generoDe, []), [1, 1, 6, 2]);
  // Um lado vazio reparte a sua parte pelos outros: só topo e fora fica 70/10 → 87,5/12,5.
  const doisLados = pesarPorGenero([candidatos[0]!, candidatos[3]!], generoDe, ['rap']);
  const t2 = doisLados[0]! + doisLados[1]!;
  assert.ok(Math.abs(doisLados[0]! / t2 - 0.875) < 1e-9);
}

// D4: um histórico sintético com 80 % de um género dá 70 % ou mais das descobertas
// nele (o sorteio das âncoras e os lugares de cada uma, como na descoberta).
{
  const generoDe = new Map<string, string>();
  const escutas = new Map<string, number>();
  // 8 artistas de rap e 2 de rock nas escutas; o rock com MAIS escutas por artista,
  // para os pesos de antes lhe darem uma fatia grande.
  for (let i = 0; i < 8; i++) { generoDe.set(`rap${i}`, 'rap/hip hop'); escutas.set(`rap${i}`, 10); }
  generoDe.set('rock0', 'rock'); escutas.set('rock0', 40);
  generoDe.set('rock1', 'rock'); escutas.set('rock1', 40);
  // Vizinhos das playlists: metade de cada.
  const vizinhos = [
    { chave: 'viz-rap', pontos: 3 }, { chave: 'viz-rock', pontos: 3 },
  ];
  generoDe.set('viz-rap', 'rap/hip hop'); generoDe.set('viz-rock', 'rock');
  // Só o rap é de topo com um género: com dois de topo os dois ficavam nos 70 %.
  const topo = generosDeTopo(escutas, generoDe, 1);
  assert.deepEqual(topo, ['rap/hip hop']);
  const retrato = [...escutas].map(([k, n]) => [k, Math.sqrt(n)] as const);
  const candidatos = [
    ...retrato.map(([chave, pontos]) => ({ chave, pontos, doPerfil: true })),
    ...vizinhos.map((v) => ({ ...v, doPerfil: false })),
  ];
  const novos = pesarPorGenero(candidatos, generoDe, topo);
  const peso = new Map(candidatos.map((c, i) => [c.chave, novos[i]!]));

  let semente = 7;
  const aleatorio = () => { semente = (semente * 1103515245 + 12345) % 2 ** 31; return semente / 2 ** 31; };
  let noGenero = 0, todos = 0, antesNoGenero = 0, antesTodos = 0;
  for (let dia = 0; dia < 300; dia++) {
    for (const comPesos of [true, false]) {
      const r = new Map(retrato.map(([k, p]) => [k, comPesos ? peso.get(k)! : p]));
      const v = vizinhos.map((x) => ({ ...x, pontos: comPesos ? peso.get(x.chave)! : x.pontos }));
      const alvos = alvosDeProcura(r, v, 6, aleatorio);
      const original = (k: string) => retrato.find(([c]) => c === k)?.[1] ?? vizinhos.find((x) => x.chave === k)!.pontos;
      // Os lugares das sorteadas com a parte do seu lado (a segunda etapa da descoberta).
      const pesos = comPesos
        ? pesarPorGenero(alvos.map((k) => ({ chave: k, pontos: original(k), doPerfil: escutas.has(k) })), generoDe, topo)
        : alvos.map(original);
      const lugares = repartir(pesos, 10);
      alvos.forEach((k, i) => {
        const doGenero = generoDe.get(k) === 'rap/hip hop';
        if (comPesos) { todos += lugares[i]!; if (doGenero) noGenero += lugares[i]!; }
        else { antesTodos += lugares[i]!; if (doGenero) antesNoGenero += lugares[i]!; }
      });
    }
  }
  const fracao = noGenero / todos;
  assert.ok(fracao >= 0.7, `≥ 70 % das descobertas no género de topo (${(fracao * 100).toFixed(1)} %)`);
  assert.ok(antesNoGenero / antesTodos < fracao, 'e mais do que sem os pesos');
}

// A descoberta usa-os fora de uma sessão, e o género vem registado pelas recomendações.
{
  const d = ler('src/api/descoberta.ts');
  assert.match(d, /const generos = contextoDaSessao \? null : generosDasAncoras\(/);
  assert.match(d, /peso: dosLugares\?\.get\(chave\) \?\? pesoDe\(chave\)/);
  assert.match(ler('src/state/recomendacoes.ts'), /registarGeneroDaFaixa\(generoDaFaixa\);/);
}

console.log('Pesos por género: 70/20/10 nas âncoras e nos lugares, ≥ 70 % no género de topo.');
