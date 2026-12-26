// O que se tentou depois de um corte, e a causa de um "desconhecido" (26/12):
//   node --experimental-strip-types scripts/test-renovacoes.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contasDasRenovacoes, textoDasRenovacoes, type Renovacao } from '../src/lib/renovacoes.ts';
import { causaDaFalha } from '../src/lib/playbackDiagnostics.ts';

const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
const caso = (nome: string, corre: () => void) => {
  try { corre(); console.log(`  ok     ${nome}`); } catch (e: any) { falhas++; console.error(`  FALHA  ${nome}\n    ${e.message}`); }
};

const lista: Renovacao[] = [
  { byte: 262144, qual: 'nova', http: 403 },
  { byte: 262144, qual: 'mesma', http: 206 },
  { byte: 1012144, qual: 'nova', http: 403 },
  { byte: 1012144, qual: 'nenhuma', http: null },
];
caso('as contas dizem quantas passaram, por tipo', () => {
  assert.deepEqual(contasDasRenovacoes(lista), { renovacoes: 4, novas: 2, novas_ok: 0, mesmas: 1, mesmas_ok: 1 });
});
caso('sem cortes não acrescenta nada ao evento', () => {
  assert.deepEqual(contasDasRenovacoes([]), {});
  assert.deepEqual(contasDasRenovacoes(undefined), {});
});
caso('o relatório diz o byte, a identidade e a resposta', () => {
  assert.equal(textoDasRenovacoes(lista),
    '@262144 new identity -> 403, @262144 app identity -> 206, @1012144 new identity -> 403, @1012144 no link');
});

caso('as mensagens da app têm etiqueta', () => {
  const de = (m: string) => causaDaFalha(new Error(m));
  assert.equal(de('resolucao sem resposta'), 'resolver-sem-resposta');
  assert.equal(de('troca de fonte sem resposta'), 'motor-sem-resposta');
  assert.equal(de('Sem resposta do servidor'), 'cdn-sem-resposta');
  assert.equal(de('Download sem resposta dentro do prazo'), 'download-fora-do-prazo');
  assert.equal(de('Download sem progresso no corpo'), 'download-parado');
  assert.equal(de('Chunk incompleto (10/20 bytes) @0'), 'download-incompleto');
  assert.equal(de('Chunk download failed (HTTP 403) at byte 1012144'), 'cdn-http');
  assert.equal(de('todos os clientes falharam: VISIONOS: x'), 'clientes-todos');
});
caso('uma mensagem que não se conhece nunca sai crua: só o código nativo, ou "outra"', () => {
  const erro = Object.assign(new Error('falhou em https://exemplo.test/a?id=segredo'), { code: 'ERR_PLAYER_ITEM' });
  assert.equal(causaDaFalha(erro), 'ERR_PLAYER_ITEM');
  assert.equal(causaDaFalha(new Error('falhou em https://exemplo.test/a?id=segredo')), 'outra');
  assert.equal(causaDaFalha(Object.assign(new Error('x'), { code: 'um texto qualquer' })), 'outra');
  assert.equal(causaDaFalha(null), 'sem-mensagem');
});

caso('as etiquetas cobrem as constantes que o código usa', () => {
  for (const [ficheiro, nome] of [
    ['src/lib/trocaDeFonte.ts', 'TROCA_SEM_RESPOSTA'], ['src/lib/lerCorpoDoAudio.ts', 'CORPO_SEM_PROGRESSO'],
    ['src/lib/publicarDownload.ts', 'AUDIO_INCOMPLETO'], ['src/lib/resolverEDescarregar.ts', 'RESOLUCAO_SEM_RESPOSTA'],
    ['src/lib/webmOpus.ts', 'OPUS_INVALIDO'], ['src/components/YouTubePlayerView.tsx', 'RESOLUCAO_DEMOROU'],
  ]) {
    const m = ler(ficheiro).match(new RegExp(`const ${nome} = '([^']+)'`));
    assert.ok(m, `${nome} mudou de sítio`);
    assert.notEqual(causaDaFalha(new Error(m[1])), 'outra', nome);
  }
});
caso('as quedas no HLS e as falhas levam a causa e as contas', () => {
  const v = ler('src/components/YouTubePlayerView.tsx');
  assert.match(v, /const causa = \{ causa: causaDaFalha\(e\), \.\.\.contasDasRenovacoes\(e\?\.renovacoes\) \};/);
  assert.match(v, /'faixa_falhou', \{ tipo, fase: 'resolver', \.\.\.causa \}/);
  assert.match(v, /'caiu_no_hls', \{ motivo: tipo, fase: 'resolver', \.\.\.causa \}/);
  assert.match(v, /'caiu_no_hls', \{ motivo: tipo, fase: 'download', causa: causaDaFalha\(e\), \.\.\.contasDasRenovacoes/);
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  Todos os casos passaram.\n');
