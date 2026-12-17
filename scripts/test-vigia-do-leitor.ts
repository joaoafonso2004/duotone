/**
 * A vigia do leitor (src/state/vigiaDoLeitor.ts): o que muda na loja vai para a
 * secção "speed" do relatório de reprodução.
 *
 * 17/12, o relato "a musica tinha começado e parou e recomeçou" (PC): a música
 * voltou três vezes à anterior, 1 a 6 s depois de se escolher outra, e o
 * relatório só dizia "track A -> B". Não se sabia se tinha sido o "anterior"
 * (botão, teclas de média do Windows, Connect) ou um toque numa lista. O
 * `prev`/`next` marcam o salto (`saltoDaFaixa`), e a vigia passa a escrevê-lo.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-duplos.mjs scripts/test-vigia-do-leitor.ts
 */
import assert from 'node:assert/strict';

(globalThis as any).fetch = () => { throw new Error('sem rede neste teste'); };
const { usePlayer } = await import('../src/state/player.ts');
const { vigiarOLeitor } = await import('../src/state/vigiaDoLeitor.ts');
const { relatorio } = await import('../src/lib/playbackDiagnostics.ts');

let falhas = 0;
async function caso(nome: string, fn: () => void | Promise<void>): Promise<void> {
  try { await fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}

const faixa = (sourceId: string) => ({ source: 'youtube' as const, sourceId, title: sourceId, artist: 'Artista', durationSeconds: 200, artworkUrl: null, album: null });
const linhasDaVigia = () => relatorio({ versao: 't', build: 't', plataforma: 't', gerado: '2026-12-17T00:00:00.000Z' })
  .split('\n').filter((l) => l.includes('store:'));

const largar = vigiarOLeitor();

console.log('\na vigia diz quem mudou a faixa');

await caso('o "anterior" fica escrito na mesma linha da troca', () => {
  usePlayer.setState({ current: faixa('aaa'), saltoDaFaixa: null } as any);
  usePlayer.setState({ current: faixa('bbb'), saltoDaFaixa: { direcao: -1, em: Date.now() } } as any);
  const ultima = linhasDaVigia().at(-1) ?? '';
  assert.match(ultima, /skip previous \| track aaa -> bbb/, ultima);
});

await caso('o "seguinte" também', () => {
  usePlayer.setState({ current: faixa('ccc'), saltoDaFaixa: { direcao: 1, em: Date.now() } } as any);
  const ultima = linhasDaVigia().at(-1) ?? '';
  assert.match(ultima, /skip next \| track bbb -> ccc/, ultima);
});

await caso('uma troca sem salto (um toque numa lista) fica só com a faixa', () => {
  usePlayer.setState({ current: faixa('ddd') } as any);
  const ultima = linhasDaVigia().at(-1) ?? '';
  assert.match(ultima, /store: track ccc -> ddd$/, ultima);
  assert.doesNotMatch(ultima, /skip/);
});

largar();
if (falhas) {
  console.log(`\n${falhas} falha(s)`);
  process.exit(1);
}
console.log('\nvigia do leitor: ok');
