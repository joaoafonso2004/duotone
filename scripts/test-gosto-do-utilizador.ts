/**
 * O perfil de gosto no aparelho (10/12, a Home com vida: o plano
 * `PLANO-HOME-VIVA-2026-12-10.md`, parte 4.1). Os modos de escuta saem das sessões, e
 * foram medidos no histórico do João: Carti/Uzi/Future juntos em 43-48 % das sessões,
 * Destroy Lonely/Yeat e Gunnr/Isak em 38 %, Juice WRLD a 35 % do Uzi e 2hollis a 29 %
 * do Yeat. Os casos montam um histórico com essa forma.
 */
import assert from 'node:assert/strict';
import {
  ARTISTAS_POR_MODO, calcularGosto, DIAS_PARA_CONTAR, janelaDaHora, type LinhaDoGosto, modoDoArtista, modosDeEscuta, pesoDaEscuta,
} from '../src/lib/gostoDoUtilizador.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU  ${nome}\n${(e as Error).message}`); }
}

const DIA = 86_400_000;
const AGORA = Date.parse('2026-12-10T12:00:00Z');
let n = 0;
/** Uma sessão: estes artistas seguidos, 3 min entre cada escuta. */
function sessao(diasAtras: number, artistas: string[], hora = 20): LinhaDoGosto[] {
  const inicio = AGORA - diasAtras * DIA;
  return artistas.map((a, i) => ({ em: inicio + i * 180_000, hora, chave: a.toLowerCase(), nome: a, faixa: `yt:${a}:${n++}` }));
}
/**
 * Muitas sessões, uma por dia nos últimos `vezes` dias. Cada série começa a uma hora
 * sua (`serie` × 2 h): as séries nunca caem na mesma sessão.
 */
function sessoes(serie: number, vezes: number, artistas: string[], hora = 20): LinhaDoGosto[] {
  return Array.from({ length: vezes }, (_, i) => sessao(50 - i - serie / 12, artistas, hora)).flat();
}

const historico: LinhaDoGosto[] = [
  ...sessoes(0, 20, ['Carti', 'Uzi', 'Future']),
  ...sessoes(1, 12, ['Uzi', 'Juice']),
  ...sessoes(2, 10, ['Destroy', 'Yeat']),
  ...sessoes(3, 6, ['Yeat', '2hollis']),
  ...sessoes(4, 8, ['2hollis']),
  ...sessoes(5, 10, ['Gunnr', 'Isak'], 15),
];

console.log('os modos de escuta');
caso('as sessões juntam quem se ouve junto, e quem fica de fora vai para o modo mais perto', () => {
  const g = calcularGosto(historico, AGORA);
  const modos = g.modos.map((m) => [...m.chaves].sort().join('+'));
  assert.equal(g.modos.length, 3);
  assert.ok(modos.includes('carti+future+juice+uzi'), modos.join(' | '));
  assert.ok(modos.includes('2hollis+destroy+yeat'), modos.join(' | '));
  assert.ok(modos.includes('gunnr+isak'), modos.join(' | '));
  assert.equal(modoDoArtista(g, 'juice'), modoDoArtista(g, 'uzi'));
  assert.equal(modoDoArtista(g, 'nada'), -1);
});
caso(`um modo tem no máximo ${ARTISTAS_POR_MODO} artistas, mesmo com todos ligados`, () => {
  const todos = sessoes(0, 20, ['A', 'B', 'C', 'D', 'E', 'F']);
  const g = calcularGosto(todos, AGORA);
  for (const m of g.modos) assert.ok(m.chaves.length <= ARTISTAS_POR_MODO, m.chaves.join('+'));
});
caso(`um artista só entra com escutas em ${DIAS_PARA_CONTAR} dias diferentes`, () => {
  const num = [...sessao(5, ['X', 'Y']), ...sessao(5.01, ['X', 'Y']), ...sessao(4, ['X', 'Y'])];
  assert.deepEqual(calcularGosto(num, AGORA).modos, []);
  const tres = [...num, ...sessao(3, ['X', 'Y'])];
  assert.equal(calcularGosto(tres, AGORA).modos.length, 1);
});
caso('uma pausa de mais de 30 min parte a sessão', () => {
  const separados = Array.from({ length: 6 }, (_, i) => [
    { em: AGORA - (10 - i) * DIA, hora: 20, chave: 'p', nome: 'P', faixa: `p${i}` },
    { em: AGORA - (10 - i) * DIA + 45 * 60_000, hora: 21, chave: 'q', nome: 'Q', faixa: `q${i}` },
  ]).flat();
  const sempre = calcularGosto(separados, AGORA).sempre;
  assert.deepEqual(modosDeEscuta(separados, sempre, new Map(), AGORA), []);
});
caso('uma conta nova não tem modos', () => {
  const g = calcularGosto(sessao(1, ['Solo']), AGORA);
  assert.deepEqual(g.modos, []);
  assert.equal(g.escutas, 1);
});

console.log('o resto do perfil');
caso('o esquecimento: uma escuta de há 21 dias vale metade', () => {
  assert.equal(pesoDaEscuta(0), 1);
  assert.ok(Math.abs(pesoDaEscuta(21 * DIA) - 0.5) < 1e-9);
});
caso('o agora só tem os últimos 14 dias; o sempre tem tudo', () => {
  const g = calcularGosto([...sessao(30, ['Velho']), ...sessao(2, ['Novo'])], AGORA);
  assert.ok(g.sempre.has('velho') && g.sempre.has('novo'));
  assert.ok(!g.agora.has('velho') && g.agora.has('novo'));
});
caso('as horas da pessoa e de cada artista', () => {
  assert.deepEqual([0, 5, 6, 11, 12, 17, 18, 23].map(janelaDaHora), [0, 0, 1, 1, 2, 2, 3, 3]);
  const g = calcularGosto([...sessao(1, ['Noite'], 2), ...sessao(2, ['Noite'], 2), ...sessao(3, ['Tarde'], 14)], AGORA);
  assert.deepEqual(g.horasDoArtista.get('noite'), [1, 0, 0, 0]);
  assert.ok(Math.abs(g.horas[0] - 2 / 3) < 1e-9 && Math.abs(g.horas[2] - 1 / 3) < 1e-9);
});
caso('o apetite de novidade: as músicas ouvidas pela primeira vez nos últimos 30 dias', () => {
  const velha = { em: AGORA - 60 * DIA, hora: 20, chave: 'a', nome: 'A', faixa: 'velha' };
  const deNovo = { ...velha, em: AGORA - 2 * DIA };
  const nova = { em: AGORA - DIA, hora: 20, chave: 'a', nome: 'A', faixa: 'nova' };
  assert.equal(calcularGosto([velha, deNovo, nova], AGORA).apetite, 0.5);
});

if (falhas) { console.error(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntodos passaram');
