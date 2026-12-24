/**
 * A app acordada enquanto uma música arranca (21/12): carregar numa música e
 * bloquear logo o iPhone deixava-a parada até voltar a abrir. Testa a regra
 * (src/lib/acordadaNoArranque.ts) e, como texto, que o leitor, a ponte e o
 * Swift a usam.
 *
 * Correr: node --experimental-strip-types scripts/test-acordada-no-arranque.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { criarAcordadaNoArranque, PRAZO_DO_ARRANQUE_MS } from '../src/lib/acordadaNoArranque.ts';

const ler = (f: string) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try {
    fn();
    console.log(`  ok - ${nome}`);
  } catch (e) {
    falhas++;
    console.log(`  FALHOU - ${nome}\n    ${(e as Error).message}`);
  }
}

function montar() {
  const chamadas: string[] = [];
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let proximo = 1;
  const relogio = {
    setTimeout: (fn: () => void, ms: number) => {
      const id = proximo++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout: (id: unknown) => { timers.delete(id as number); },
  };
  const a = criarAcordadaNoArranque({ segurar: () => chamadas.push('segurar'), largar: () => chamadas.push('largar') }, relogio);
  const disparar = () => { for (const [id, t] of [...timers]) { timers.delete(id); t.fn(); } };
  return { a, chamadas, timers, disparar };
}

caso('segurar pede ao nativo, e largar devolve', () => {
  const { a, chamadas } = montar();
  a.segurar();
  assert.equal(a.segura, true);
  a.largar();
  assert.equal(a.segura, false);
  assert.deepEqual(chamadas, ['segurar', 'largar']);
});

caso('largar sem ter segurado não chama o nativo (corre a cada avanço da posição)', () => {
  const { a, chamadas } = montar();
  for (let i = 0; i < 50; i++) a.largar();
  assert.deepEqual(chamadas, []);
});

caso('segurar duas vezes (faixa nova, depois o ficheiro) pede outra vez e larga uma vez', () => {
  const { a, chamadas, timers } = montar();
  a.segurar();
  a.segurar();
  assert.equal(timers.size, 1, 'um só prazo');
  a.largar();
  a.largar();
  assert.deepEqual(chamadas, ['segurar', 'segurar', 'largar']);
});

caso('o prazo larga sozinho antes dos ~30 s do iOS', () => {
  const { a, chamadas, timers, disparar } = montar();
  a.segurar();
  const [t] = [...timers.values()];
  assert.equal(t.ms, PRAZO_DO_ARRANQUE_MS);
  assert.ok(PRAZO_DO_ARRANQUE_MS < 30_000 && PRAZO_DO_ARRANQUE_MS >= 15_000);
  disparar();
  assert.equal(a.segura, false);
  assert.deepEqual(chamadas, ['segurar', 'largar']);
});

caso('largar cancela o prazo', () => {
  const { a, timers } = montar();
  a.segurar();
  a.largar();
  assert.equal(timers.size, 0);
});

caso('sem módulo no binário não faz nada nem rebenta', () => {
  const a = criarAcordadaNoArranque(null);
  a.segurar();
  a.largar();
  assert.equal(a.segura, false);
});

caso('um nativo que atira não parte o leitor', () => {
  const a = criarAcordadaNoArranque({ segurar: () => { throw new Error('x'); }, largar: () => { throw new Error('y'); } }, {
    setTimeout: () => 1,
    clearTimeout: () => {},
  });
  a.segurar();
  a.largar();
});

caso('o leitor segura ao pedir uma faixa e ao trocar para o ficheiro', () => {
  const v = ler('src/components/YouTubePlayerView.tsx');
  assert.match(v, /import \{[^}]*segurarNoArranque[^}]*\} from '\.\.\/\.\.\/modules\/duotone-stream'/);
  assert.match(v, /comecarArranque\(track\.sourceId\);[\s\S]{0,300}segurarNoArranque\(\);/, 'ao pedir a faixa');
  const fallback = v.slice(v.indexOf('const runDownloadFallback = async'));
  assert.ok(fallback.slice(0, 900).includes('segurarNoArranque();'), 'ao trocar para o ficheiro');
});

caso('o leitor larga quando a posição anda a tocar, na pausa, ao desistir e ao desmontar', () => {
  const v = ler('src/components/YouTubePlayerView.tsx');
  const tempo = v.slice(v.indexOf("useEventListener(player, 'timeUpdate'"));
  assert.match(tempo.slice(0, 2500), /currentTime > lastProgressRef\.current\.time[\s\S]{0,200}player\.playing[\s\S]{0,80}largarNoArranque\(\)/, 'no avanço com o motor a tocar');
  assert.match(v, /pause: \(\) => \{\n\s+wantsPlayRef\.current = false;\n\s+mantidoVivoRef\.current = null;\n\s+largarNoArranque\(\);/, 'na pausa');
  assert.match(v, /registarEvento\('desistiu_de_arrancar'\);\n\s+largarNoArranque\(\);/, 'ao desistir');
  assert.match(v, /useEffect\(\(\) => \(\) => largarNoArranque\(\), \[\]\);/, 'ao desmontar');
});

caso('a ponte só usa as funções se o binário as tiver', () => {
  const p = ler('modules/duotone-stream/index.ts');
  assert.match(p, /typeof nativo\?\.segurarArranque === 'function' && typeof nativo\?\.largarArranque === 'function'/);
  assert.match(p, /export function segurarNoArranque\(\)/);
  assert.match(p, /export function largarNoArranque\(\)/);
});

caso('o Swift abre a tarefa do iOS fora da thread principal e fecha-a no fim do prazo', () => {
  const s = ler('modules/duotone-stream/ios/DuotoneStreamModule.swift');
  assert.match(s, /^import UIKit$/m);
  assert.match(s, /AsyncFunction\("segurarArranque"\)[\s\S]{0,120}\}\.runOnQueue\(AcordadaNoArranque\.fila\)/, 'na principal prendia a abertura do leitor (24/12)');
  assert.match(s, /AsyncFunction\("largarArranque"\)[\s\S]{0,120}\}\.runOnQueue\(AcordadaNoArranque\.fila\)/);
  assert.match(s, /beginBackgroundTask\(withName: "duotone-arranque"\) \{ \[weak self\] in\n[^\n]*\n\s+self\?\.acabarTarefa\(\)\n\s+AcordadaNoArranque\.fila\.async \{ self\?\.desligarSilencio\(\) \}/, 'o fim do prazo larga, e a tarefa acaba logo ali');
  assert.match(s, /endBackgroundTask\(id\)/);
  assert.match(s, /let jaHa = tarefa != \.invalid[\s\S]{0,60}if !jaHa \{/, 'uma de cada vez');
  assert.equal(s.match(/trinco\.lock\(\)/g)?.length, 4 + (s.slice(s.indexOf('final class DuotoneStreamSessoes')).match(/trinco\.lock\(\)/g)?.length ?? 0), 'a tarefa só se toca com o trinco');
  // O Swift aninha comentários: um "/" seguido de "*" dentro de um comentário abre outro.
  const semStrings = s.replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
  assert.equal((semStrings.match(/\/\*/g) ?? []).length, (semStrings.match(/\*\//g) ?? []).length, 'comentários equilibrados');
});

caso('desde o toque até soar, a sessão fica ativa a tocar silêncio, e nunca se desativa (21/12)', () => {
  // Na 9.0.2 a tarefa só não chegou: com o ecrã bloqueado o stream descarregava em 1 a 4 s
  // e o AVPlayer não começava até a app voltar à frente (o João: "continua a não tocar").
  const s = ler('modules/duotone-stream/ios/DuotoneStreamModule.swift');
  assert.match(s, /^import AVFoundation$/m);
  const classe = s.slice(s.indexOf('final class AcordadaNoArranque'), s.indexOf('final class DuotoneStreamProvider'));
  assert.match(classe, /func segurar\(\) -> Bool \{[\s\S]{0,900}?\n    ligarSilencio\(\)/, 'o silêncio liga logo no toque, com a app à frente');
  assert.match(classe, /contains\(where: \{ \$0\.portType == \.airPlay \}\) \{ return \}[\s\S]*setCategory/, 'numa coluna AirPlay não há silêncio nenhum (22/12)');
  assert.match(classe, /func largar\(\) \{\n\s+desligarSilencio\(\)/, 'e desliga quando a música soa, na pausa ou ao desistir');
  assert.match(classe, /try sessao\.setCategory\(\.playback, mode: \.default, options: opcoes\)/, 'a categoria do expo-video, para ele não a mudar');
  // O modo do expo-video é o do plugin (22/12, a ilha que não abria a app): os dois iguais.
  const { patchAudioMode } = createRequire(import.meta.url)('../plugins/velocidade-expo-video.js');
  const gestor: string = patchAudioMode(ler('node_modules/expo-video/ios/VideoManager.swift'));
  assert.equal(gestor.split('.moviePlayback').length, 1, 'nenhum modo de filme');
  assert.match(gestor, /audioSession\.mode != \.default \{/, 'só escreve quando muda');
  assert.match(gestor, /setCategory\(\.playback, mode: \.default, options: audioSessionCategoryOptions\)/);
  assert.equal(patchAudioMode(gestor), gestor, 'aplicar outra vez não muda nada');
  assert.match(classe, /subtracting\(\[\.mixWithOthers, \.duckOthers\]\)/);
  assert.match(classe, /try sessao\.setActive\(true\)/);
  assert.doesNotMatch(classe, /setActive\(false/, 'a sessão é da música a seguir: nunca se desativa aqui');
  assert.match(classe, /scheduleBuffer\(bocado, at: nil, options: \.loops/);
  assert.match(classe, /\} catch \{\n[^\n]*\n\s+desligarSilencio\(\)/, 'se a sessão recusar, fica a tarefa (o mesmo que a 9.0.2)');
});
caso('o vigia diz se a app estava escondida e em que estado estava o motor', () => {
  const p = ler('src/components/YouTubePlayerView.tsx');
  assert.match(p, /registarEvento\('trocou_para_ficheiro', \{ app: AppState\.currentState, motor: estado \}\);/);
});

if (falhas) {
  console.log(`\n${falhas} caso(s) falharam.`);
  process.exit(1);
}
console.log('\nTodos os casos passaram.');
