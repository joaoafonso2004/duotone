/**
 * A música que parava a meio no PC e só voltava a saltar (14/12): a vigia do som parado
 * (src/lib/somParado.ts) e as ligações que fazem a casca e o motor recuperar sozinhos.
 * A parte da casca corre contra um googlevideo falso nos testes do `desktop/src/audio.rs`.
 *
 * Correr: node --experimental-strip-types scripts/test-som-parado.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOTIVO_NO_RELATORIO, vigiarOSom, type AmostraDoSom, type EstadoDoSom } from '../src/lib/somParado.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}

const BEM: AmostraDoSom = {
  agora: 0, id: 'a', posicaoS: 44, aTocar: true, contextoACorrer: true, pausado: false, temDados: true, semRede: false,
};
/** Uma amostra por segundo; `como` diz o que muda em cada uma. Devolve `segundo:ação` e o que voltou. */
function correr(segundos: number, como: (s: number) => Partial<AmostraDoSom>) {
  let estado: EstadoDoSom | null = null;
  const acoes: string[] = [];
  const voltas: unknown[] = [];
  for (let s = 0; s <= segundos; s++) {
    const r = vigiarOSom(estado, { ...BEM, agora: s * 1000, ...como(s) });
    estado = r.estado;
    if (r.acao !== 'nada') acoes.push(`${s}:${r.acao}`);
    if (r.voltou) voltas.push(r.voltou);
  }
  return { acoes, voltas, estado };
}

console.log('a vigia');
caso('uma música que anda não leva nada', () => {
  const r = correr(300, (s) => ({ posicaoS: 44 + s }));
  assert.deepEqual([r.acoes, r.voltas], [[], []]);
});
caso('em pausa, a resolver ou a trocar de voz não se vigia', () => {
  assert.deepEqual(correr(60, () => ({ aTocar: false })), { acoes: [], voltas: [], estado: null });
});
caso('a saída de som suspensa: retoma-se quatro vezes e aos 12 s desiste-se', () => {
  assert.deepEqual(correr(40, () => ({ contextoACorrer: false })).acoes, ['1:retomar', '3:retomar', '5:retomar', '8:retomar', '12:desistir']);
});
caso('à espera de dados: outro URL aos 12 s, e um pedido novo aos 45 s', () => {
  assert.deepEqual(correr(120, () => ({ temDados: false })).acoes, ['12:url-novo', '45:recarregar']);
});
caso('sem rede não se gasta nenhuma tentativa, e o tempo não conta', () => {
  assert.deepEqual(correr(600, () => ({ temDados: false, semRede: true })).acoes, []);
  // A rede volta aos 60 s: os 12 s contam a partir daí.
  assert.deepEqual(correr(80, (s) => ({ temDados: false, semRede: s <= 60 })).acoes, ['72:url-novo']);
});
caso('em pausa sem ninguém a pedir, e com tudo e sem andar', () => {
  assert.deepEqual(correr(20, () => ({ pausado: true })).acoes, ['3:retomar', '6:retomar', '12:recarregar']);
  assert.deepEqual(correr(20, () => ({})).acoes, ['4:empurrar', '8:empurrar', '12:recarregar']);
});
caso('um motivo novo começa a contar do princípio', () => {
  const r = correr(20, (s) => (s <= 10 ? { temDados: false } : { contextoACorrer: false }));
  assert.deepEqual(r.acoes, ['11:retomar', '13:retomar', '15:retomar', '18:retomar']);
  assert.equal(r.estado!.paradoMs, 20_000);
});
caso('o PC que adormeceu e outra música não são uma paragem', () => {
  let r = vigiarOSom(null, { ...BEM, contextoACorrer: false });
  r = vigiarOSom(r.estado, { ...BEM, contextoACorrer: false, agora: 8 * 3600_000 });
  assert.deepEqual([r.acao, r.estado!.paradoMs], ['nada', 0]);
  const meio = correr(10, () => ({ temDados: false })).estado;
  const outra = vigiarOSom(meio, { ...BEM, id: 'b', agora: 11_000 });
  assert.deepEqual([outra.acao, outra.voltou, outra.estado!.paradoMs], ['nada', undefined, 0]);
});
caso('quando volta a andar, diz quanto esteve parada; um soluço não se diz', () => {
  const para = (n: number) => correr(n + 3, (s) => ({ temDados: s > n, posicaoS: s > n ? 44 + s : 44 })).voltas;
  assert.deepEqual(para(9), [{ paradoS: 9, porque: 'dados', posicaoS: 44 }]);
  assert.deepEqual(para(2), []);
});
caso('cada motivo tem o nome dele no relatório', () => {
  assert.equal(new Set(Object.values(MOTIVO_NO_RELATORIO)).size, 4);
});

console.log('\nas ligações');
const motor = ler('src/desktop/motorDeAudio.web.tsx');
const casca = ler('desktop/src/audio.rs');
caso('o contexto suspenso a tocar retoma-se logo', () => {
  const b = motor.slice(motor.indexOf("addEventListener('statechange'"));
  assert.match(b.slice(0, 700), /isPlaying\) return;[\s\S]*ctx\.resume\(\)/);
});
caso('o motor vigia a posição uma vez por segundo, e limpa-se ao sair', () => {
  assert.match(motor, /const vigia = setInterval\(/);
  assert.match(motor, /clearInterval\(vigia\)/);
  assert.match(motor, /desligarDoRecusado\?\.\(\)/);
});
caso('o URL recusado: a casca avisa pelo nome que a página ouve, e a página regista outro', () => {
  assert.match(casca, /entregar\([^;]*"audio:recusado"/);
  assert.match(ler('desktop/src/ponte.js'), /onAudioRecusado: \(listener\) => ouvir\('audio:recusado'/);
  assert.match(ler('desktop/src/main.rs'), /audio::ligar\(/);
  assert.match(motor, /onAudioRecusado\?\.\(/);
});
caso('o URL não vai para o diário nem para o relatório (leva o IP de quem ouve)', () => {
  assert.doesNotMatch(motor, /registarNa(?:Casca|Fila)\([^\n]*\$\{url\}/);
  assert.ok(/fn motivo\([\s\S]{0,300}\.split\(" for url"\)/.test(casca), 'a casca corta o URL da mensagem do reqwest');
});
caso('a resposta da rede não promete bytes, e quem precisa do ficheiro inteiro confere', () => {
  assert.match(casca, /const TOTAL: &str = "X-Duotone-Total";/);
  assert.match(ler('src/desktop/automixNoPc.web.ts'), /headers\?\.get\('X-Duotone-Total'\)/);
});
caso('o ensaio de 14/12 não ficou no código', () => assert.doesNotMatch(casca, /mod ensaio/));

if (falhas) { console.error(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
