/**
 * O fade-in de 1 s só onde serve -- src/lib/fadeDeEntrada.ts.
 *
 * Correr: node --experimental-strip-types scripts/test-fade-de-entrada.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { curvaDoFade, duracaoDoFade, entraSemFade, FADE_DA_PAUSA_MS, FADE_DE_ARRANQUE_MS, FADE_DE_RETOMA_MS, FADE_DO_PLAY_MS, JANELA_DO_FIM_NATURAL_MS } from '../src/lib/fadeDeEntrada.ts';

const agora = 1_000_000;
const fim = { de: 'a', em: agora - 800 };

assert.equal(entraSemFade(fim, 'b', agora, null), true, 'a anterior acabou sozinha: a seguinte entra inteira');
assert.equal(entraSemFade(fim, 'b', agora, 0), true, 'a partir do início, também');
assert.equal(entraSemFade(null, 'b', agora, null), false, 'escolhida à mão (toque, skip): fica o fade');
assert.equal(entraSemFade(fim, 'a', agora, null), false, 'a mesma faixa outra vez não é passagem');
assert.equal(entraSemFade(fim, 'b', agora, 90_000), false, 'a retomar a meio: fica o fade');
assert.equal(entraSemFade({ de: 'a', em: agora - JANELA_DO_FIM_NATURAL_MS - 1 }, 'b', agora, null), false,
  'um fim antigo não decide por uma música escolhida muito depois');
assert.equal(entraSemFade({ de: 'a', em: agora - JANELA_DO_FIM_NATURAL_MS + 1 }, 'b', agora, null), true,
  'dá tempo para descarregar a seguinte');
assert.equal(entraSemFade({ de: 'a', em: agora + 5000 }, 'b', agora, null), false, 'um relógio que andou para trás não conta');

// O motor marca o fim natural nos TRÊS sítios onde a faixa acaba sozinha, e
// consome-o no arranque. O terceiro (1/12) é o fim marcado à mão numa faixa sem
// duração conhecida, que não pode saltar para o fim do ficheiro e acaba ali.
const motor = readFileSync(new URL('../src/components/YouTubePlayerView.tsx', import.meta.url), 'utf8');
assert.equal(motor.match(/fimNaturalRef\.current = \{ de: track\.sourceId/g)?.length, 3,
  'fim do motor (playToEnd), fim silencioso e fim marcado sem duração');
assert.match(motor, /entraSemFade\(fimNaturalRef\.current/, 'o arranque pergunta à regra');
assert.match(motor, /fimNaturalRef\.current = null;/, 'e consome o fim, para não decidir pela seguinte');

console.log('Fade de entrada: passou.');

// Quanto dura o fade quando fica (4/10): curto numa música escolhida à mão,
// o segundo inteiro a retomar a meio.
assert.equal(duracaoDoFade(null), FADE_DE_ARRANQUE_MS, 'um skip entra em 250 ms');
assert.equal(duracaoDoFade(0), FADE_DE_ARRANQUE_MS);
assert.equal(duracaoDoFade(1500), FADE_DE_ARRANQUE_MS, 'até 1,5 s ainda é o início');
assert.equal(duracaoDoFade(90_000), FADE_DE_RETOMA_MS, 'a meio da música, o segundo inteiro');
assert.ok(FADE_DE_ARRANQUE_MS <= 300, 'mais do que isto e o skip volta a parecer lento');
{
  const leitor = (await import('node:fs')).readFileSync('src/components/YouTubePlayerView.tsx', 'utf8');
  assert.match(leitor, /fadeIn\(duracaoDoFade\(resumeMs\)\)/, 'o arranque usa a duração curta');
}
console.log('fade de entrada: a duração passou.');

// Pausar e retomar com o som gradual (8/12): desce ao 0 e só então pára; sobe do 0.
assert.equal(curvaDoFade(0), 0);
assert.equal(curvaDoFade(1), 1);
assert.equal(curvaDoFade(0.5), 0.5);
assert.equal(curvaDoFade(-1), 0, 'fora do intervalo fica nas pontas');
assert.equal(curvaDoFade(2), 1);
assert.ok(curvaDoFade(0.1) < 0.1 && curvaDoFade(0.9) > 0.9, 'devagar nas pontas, sem degrau');
assert.ok(FADE_DA_PAUSA_MS <= 400 && FADE_DO_PLAY_MS <= 600, 'mais do que isto e o botão parece não responder');
{
  const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  const ios = ler('src/components/YouTubePlayerView.tsx');
  assert.match(ios, /deslizarMotor\(0, FADE_DA_PAUSA_MS\);\n\s+pausaPendenteRef\.current = setTimeout\(\(\) => \{/, 'iPhone: desce e só no prazo pára');
  assert.match(ios, /if \(wantsPlayRef\.current \|\| nativeTrackIdRef\.current !== faixaDaPausa\) return;/, 'um play ou outra música a meio desiste da pausa');
  assert.match(ios, /try \{ player\.pause\(\); player\.volume = volumeDeSempre\(\); \}/, 'parado, o volume volta (um play de fora não retoma calado)');
  assert.match(ios, /if \(gradual\) deslizarMotor\(volumeDeSempre\(\), FADE_DO_PLAY_MS\);/, 'iPhone: a retoma sobe');
  assert.match(ios, /const gradual = !passagemRef\.current && !mantidoVivoRef\.current && !usePlayer\.getState\(\)\.closing;/, 'nunca numa passagem nem no fecho');
  const pc = ler('src/desktop/motorDeAudio.web.tsx');
  assert.match(pc, /rampaDoFader\(v, v\.fader\.gain\.value, 0, FADE_DA_PAUSA_MS\);/, 'PC: o fader desce');
  assert.match(pc, /if \(!passagemRef\.current && \(aMeioDaPausa \|\| v\.audio\.paused\)\) rampaDoFader\(v, aMeioDaPausa \? v\.fader\.gain\.value : 0, 1, FADE_DO_PLAY_MS\);/, 'PC: sobe do 0 só se estava parada');
  assert.match(pc, /if \(v\.id !== id \|\| usePlayer\.getState\(\)\.isPlaying\) \{ if \(!passagemRef\.current\) faderEm\(g, v, 1\); return; \}/);
}
console.log('pausa e retoma graduais: passou.');

