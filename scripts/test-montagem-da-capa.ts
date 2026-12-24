// A capa 3D a montar-se com o download, os dois presos e o relatório.
// Ver src/lib/montagemDaCapa.ts e src/lib/relatorioDoArranque.ts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  alvoDaTampa, bocadosPrevistos, estadoPreso, faseDoArranque, NAO_COMECOU_MS, PRESO_A_MEIO_MS, TAMPA,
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

// --- a tampa: cada bocado baixa a face, nada volta atrás, e só o som a fecha ---
assert.equal(bocadosPrevistos(download(0, 3)), 3);
assert.equal(bocadosPrevistos(null), 0);
for (const total of [1, 2, 3, 4, 5, 9]) {
  const alvos = [alvoDaTampa('a-preparar', null)];
  for (let k = 0; k <= total; k++) alvos.push(alvoDaTampa('a-descarregar', download(k, total)));
  alvos.push(alvoDaTampa('pronta', null));
  for (let k = 1; k < alvos.length; k++) assert.ok(alvos[k]! > alvos[k - 1]!, `${total} bocados: o passo ${k} baixa a face`);
  assert.equal(alvos.at(-2), TAMPA.ateAoSom, `${total} bocados: descarregada, ainda à espera do som`);
  assert.equal(alvos.at(-1), 1, `${total} bocados: com o som, fechada`);
}
assert.equal(alvoDaTampa('a-preparar', download(0, 3)), 0, 'na fila ainda não é download: a face no alto');
assert.equal(alvoDaTampa('em-disco', null), 1, 'em disco aparece montada');
assert.ok(alvoDaTampa('a-descarregar', download(9, 3)) <= TAMPA.ateAoSom, 'bocados a mais não a fecham antes do som');
{
  // A capa nunca desaparece (24/12): foi um `setValue` a apagá-la a meio do voo.
  const gancho = readFileSync('src/hooks/useMontagemDaCapa.ts', 'utf8').replace(/\r\n/g, '\n');
  const semMontarJa = gancho.replace(/const montarJa = \(\) => \{[\s\S]*?\n    \};/, '');
  assert.notEqual(semMontarJa, gancho);
  assert.doesNotMatch(semMontarJa, /a\.tampa\.setValue|v\.setValue/, 'a face parte sempre de onde está');
  assert.match(gancho, /largarFecho = quandoEstiverLivre\(/, 'fecha depois de o arranque do som largar a app');
  const cubo = readFileSync('src/components/ArtworkLyricsCube.tsx', 'utf8').replace(/\r\n/g, '\n');
  const face = cubo.slice(cubo.indexOf('const frontStyle3D='), cubo.indexOf('const corpoStyle='));
  assert.doesNotMatch(face, /opacity:m/, 'a face não muda de opacidade com a montagem');
}
console.log('Montagem da capa: fases, presos e a face que só desce passaram.');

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
