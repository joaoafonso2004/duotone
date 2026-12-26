// A capa 3D a montar-se com o download, os dois presos e o relatório.
// Ver src/lib/montagemDaCapa.ts e src/lib/relatorioDoArranque.ts.
import assert from 'node:assert/strict';
import { intervaloDaPosicao } from '../src/lib/crossfade.ts';
import { readFileSync } from 'node:fs';
import {
  alvoDaAresta, ARESTA, bocadosPrevistos, estadoPreso, faseDoArranque, NAO_COMECOU_MS, PRESO_A_MEIO_MS,
  type LeituraDoDownload,
} from '../src/lib/montagemDaCapa.ts';
import { montarRelatorioDoArranque, type EntradaDoRelatorio } from '../src/lib/relatorioDoArranque.ts';

const MB = 1048576;
const download = (bocados: number, totalBocados: number, extra: Partial<NonNullable<LeituraDoDownload>> = {}): LeituraDoDownload => ({
  fase: 'a-descarregar', bocados, total: totalBocados * MB, bocadoBytes: MB, inicioEm: 0, ultimoBocadoEm: null, ...extra,
});

// --- a fase ---
assert.equal(faseDoArranque({ emDiscoAoComecar: true, pronta: false, download: null }), 'em-disco');
assert.equal(faseDoArranque({ emDiscoAoComecar: false, pronta: true, download: download(1, 3) }), 'pronta');
assert.equal(faseDoArranque({ emDiscoAoComecar: false, pronta: false, download: null }), 'a-preparar');
assert.equal(faseDoArranque({ emDiscoAoComecar: false, pronta: false, download: download(0, 3, { fase: 'na-fila' }) }), 'a-preparar',
  'na fila ainda não é download: é o "não começou"');
assert.equal(faseDoArranque({ emDiscoAoComecar: false, pronta: false, download: download(0, 3) }), 'a-descarregar');

// --- os presos ---
assert.equal(estadoPreso({ fase: 'a-preparar', agora: NAO_COMECOU_MS - 1, pedidoEm: 0, download: null }), null);
assert.equal(estadoPreso({ fase: 'a-preparar', agora: NAO_COMECOU_MS, pedidoEm: 0, download: null }), 'nao-comecou');
assert.equal(estadoPreso({ fase: 'a-descarregar', agora: 20000, pedidoEm: 0, download: download(1, 3, { ultimoBocadoEm: 20000 - PRESO_A_MEIO_MS + 1 }) }), null,
  'conta desde o último bocado, não desde o pedido');
assert.equal(estadoPreso({ fase: 'a-descarregar', agora: 20000, pedidoEm: 0, download: download(1, 3, { ultimoBocadoEm: 20000 - PRESO_A_MEIO_MS }) }), 'preso-a-meio');
assert.equal(estadoPreso({ fase: 'a-descarregar', agora: 9000, pedidoEm: 0, download: download(0, 3, { inicioEm: 9000 - PRESO_A_MEIO_MS }) }), 'preso-a-meio',
  'sem bocado nenhum, conta desde que o download começou');
assert.equal(estadoPreso({ fase: 'pronta', agora: 99999, pedidoEm: 0, download: null }), null);
assert.equal(estadoPreso({ fase: 'em-disco', agora: 99999, pedidoEm: 0, download: null }), null);

// --- a aresta: cada bocado leva-a mais longe, nada volta atrás, e só o som a fecha ---
assert.equal(bocadosPrevistos(download(0, 3)), 3);
assert.equal(bocadosPrevistos(null), 0);
for (const total of [1, 2, 3, 4, 5, 9]) {
  const alvos = [alvoDaAresta('a-preparar', null)];
  for (let k = 0; k <= total; k++) alvos.push(alvoDaAresta('a-descarregar', download(k, total)));
  alvos.push(alvoDaAresta('pronta', null));
  for (let k = 1; k < alvos.length; k++) assert.ok(alvos[k]! > alvos[k - 1]!, `${total} bocados: o passo ${k} leva a aresta mais longe`);
  assert.equal(alvos.at(-2), ARESTA.aEsperaDoSom, `${total} bocados: descarregada, ainda à espera do som`);
  assert.equal(alvos.at(-1), 1, `${total} bocados: com o som, a caixa inteira`);
}
assert.ok(alvoDaAresta('a-preparar', download(0, 3)) > 0, 'antes do download já se vê que está viva');
{
  // 24/12, o vídeo da 9.3.0: 5,7 s à espera do endereço da música com um cantinho parado.
  const em = (ms: number) => ARESTA.aPreparar * (1 - (1 - Math.min(1, ms / ARESTA.prepararMs)) ** 2);
  for (let s = 0; s < 6; s++) assert.ok((em((s + 1) * 1000) - em(s * 1000)) / ARESTA.canto >= 0.05, `no segundo ${s + 1} vê-se a andar pela esquerda abaixo`);
  assert.ok(ARESTA.aPreparar < ARESTA.canto && ARESTA.prepararMs >= NAO_COMECOU_MS, 'não acaba antes do aviso de que não começou');
}
assert.ok(alvoDaAresta('a-descarregar', download(0, 0, { total: null })) >= alvoDaAresta('a-preparar', null), 'sem o tamanho, não volta atrás');
assert.equal(alvoDaAresta('em-disco', null), 1, 'em disco aparece montada');
assert.equal(alvoDaAresta('a-descarregar', download(9, 3)), ARESTA.aEsperaDoSom, 'bocados a mais não a fecham antes do som');
{
  // A capa nunca desaparece (24/12): foi um `setValue` a apagá-la a meio do voo.
  const gancho = readFileSync('src/hooks/useMontagemDaCapa.ts', 'utf8').replace(/\r\n/g, '\n');
  const semMontarJa = gancho.replace(/const montarJa = \(\) => \{[\s\S]*?\n    \};/, '');
  assert.notEqual(semMontarJa, gancho);
  assert.doesNotMatch(semMontarJa.replace(/if \(Date\.now\(\) - caixa\.abriuEm >= AINDA_PLANA_MS\) return;\n\s*a\.aresta\.stopAnimation\(\);\n\s*a\.aresta\.setValue\(0\);/, ''), /a\.aresta\.setValue|v\.setValue/, 'a aresta parte de onde está, salvo com a capa ainda plana');
  assert.match(gancho, /const contacto = [^\n]*\(1 - ondeVai\(\)\)/, 'o fecho conta de onde a aresta VAI, e não de onde a mandaram');
  assert.match(gancho, /largarFecho = quandoEstiverLivre\(/, 'fecha depois de o arranque do som largar a app');
  // 26/12, o João: "a música já começou e a animação ainda está a correr". Da primeira nota à
  // volta fechada, com a aresta só na esquerda: a leitura da posição, os quatro fotogramas e o fecho.
  assert.match(gancho, /\{ tetoMs: ARESTA\.esperaPelaAppMs \}/);
  const leitura = intervaloDaPosicao({ aPassar: false, aEsperaDoSom: true, seguintePronta: false, ativa: true, posicaoSegundos: 0, duracaoSegundos: 200, duracaoDoFade: 6 }) * 1000;
  const fecho = ARESTA.fecharMs + ARESTA.fecharPorVoltaMs * (1 - 0.3);
  assert.ok(leitura + 4 * 17 + fecho <= 500, `${leitura + 4 * 17 + fecho} ms do som à capa fechada`);
  assert.ok(leitura + ARESTA.esperaPelaAppMs + fecho <= 750, 'com a app presa também');
  const motor = readFileSync('src/components/YouTubePlayerView.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.match(motor, /wantsPlayRef\.current = autoplay;\n[^\n]*\n\s*reporIntervaloDeTempo\(\);/, 'a música nova acelera a leitura mal entra no motor');
  const cubo = readFileSync('src/components/ArtworkLyricsCube.tsx', 'utf8').replace(/\r\n/g, '\n');
  const face = cubo.slice(cubo.indexOf('const frontStyle3D='), cubo.indexOf('const lyricsStyle3D='));
  assert.doesNotMatch(face, /montagem|aresta/, 'a face não entra na montagem: está sempre inteira');
}
console.log('Montagem da capa: fases, presos e a aresta que só avança passaram.');

// --- o relatório ---
const base: EntradaDoRelatorio = {
  agora: 100000, gerado: '2026-09-14T10:00:00.000Z', versao: '2.9.4', build: 'abc', plataforma: 'ios 26',
  estado: 'nao-comecou',
  faixa: { titulo: 'NOSTYLIST', artista: 'Destroy Lonely', videoId: 'faixa', duracaoS: 181 },
  leitor: { activeBackend: 'resolving', buffering: true, isPlaying: false, downloadProgress: null, posicaoMs: 0, erro: null, appEstado: 'active' },
  arranque: { videoId: 'faixa', pedidoEm: 90000, resolverInicioEm: 90100, resolverFimEm: 91000, cliente: 'ANDROID_VR', erro: null },
  downloads: [
    { videoId: 'outra', prioridade: 'adiantar', fase: 'a-descarregar', pedidoEm: 20000, inicioEm: 20000, bytes: MB, total: 4 * MB, bocados: 1, bocadoBytes: MB, ultimoBocadoEm: 30000, tentativas: 2, ultimoHttp: null, urlRenovado: false },
    { videoId: 'faixa', prioridade: 'reproducao', fase: 'na-fila', pedidoEm: 91000, inicioEm: null, bytes: 0, total: null, bocados: 0, bocadoBytes: MB, ultimoBocadoEm: null, tentativas: 0, ultimoHttp: null, urlRenovado: false },
  ],
  fila: { aDescarregar: 1, emEspera: 1 },
  rede: { offline: false, dadosMoveis: true },
  ultimoErroDoPoToken: null,
  eventos: [{ tipo: 'teste' }],
};
const r = montarRelatorioDoArranque(base) as any;
assert.equal(r.estado, 'nao-comecou');
assert.equal(r.haQuantoTempoMs, 10000, 'não começou: desde que a faixa foi pedida');
assert.equal(r.resolvedor.acabou, true);
assert.equal(r.resolvedor.cliente, 'ANDROID_VR');
assert.equal(r.download.fase, 'na-fila', 'o download da faixa é o dela, não o que ocupa a vaga');
const quemOcupa = r.filaDeDownloads.downloads.find((d: any) => d.fase === 'a-descarregar');
assert.equal(quemOcupa.videoId, 'outra', 'diz quem tem a vaga');
assert.equal(quemOcupa.ultimoBocadoHaMs, 70000, 'e há quanto tempo não recebe nada');
assert.equal(quemOcupa.daFaixaAtual, false);
assert.equal(r.filaDeDownloads.prazoDaVagaMs, 240000);
assert.deepEqual(r.eventos, [{ tipo: 'teste' }]);
const meio = montarRelatorioDoArranque({
  ...base, estado: 'preso-a-meio',
  downloads: [{ ...base.downloads[1], fase: 'a-descarregar', inicioEm: 92000, bocados: 1, ultimoBocadoEm: 93000 }],
}) as any;
assert.equal(meio.haQuantoTempoMs, 7000, 'preso a meio: desde o último bocado');
const outraFaixa = montarRelatorioDoArranque({ ...base, arranque: { ...base.arranque!, videoId: 'velha' } }) as any;
assert.equal(outraFaixa.resolvedor, null, 'um arranque de outra faixa não entra');
assert.ok(JSON.stringify(r).length > 0, 'o relatório passa a JSON');
console.log('Relatório do arranque: fila, resolvedor e download da faixa certos passaram.');
