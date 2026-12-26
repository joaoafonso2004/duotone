// A capa 3D a montar-se com o download, os dois presos e o relatório.
// Ver src/lib/montagemDaCapa.ts e src/lib/relatorioDoArranque.ts.
import assert from 'node:assert/strict';
import { avisarSomAChegar, ouvirSomAChegar } from '../src/lib/somAChegar.ts';
import { readFileSync } from 'node:fs';
import {
  ARESTA, bocadosPrevistos, curvaDaEspera, estadoPreso, faseDoArranque, ritmoDaAresta, NAO_COMECOU_MS, PRESO_A_MEIO_MS,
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

// --- a aresta: anda sempre, cada bocado apressa-a, nada volta atrás, e só o som a fecha ---
assert.equal(bocadosPrevistos(download(0, 3)), 3);
assert.equal(bocadosPrevistos(null), 0);
for (const total of [1, 2, 3, 4, 5, 9]) {
  const ritmos = [ritmoDaAresta('a-preparar', null)];
  for (let k = 0; k <= total; k++) ritmos.push(ritmoDaAresta('a-descarregar', download(k, total)));
  assert.equal(ritmos[0], ARESTA.ritmoMs);
  assert.equal(ritmos[1], ARESTA.ritmoMs, 'o download começar não a faz saltar');
  for (let k = 2; k < ritmos.length; k++) assert.ok(ritmos[k]! < ritmos[k - 1]!, `${total} bocados: o passo ${k} apressa-a`);
  assert.equal(ritmos.at(-1), ARESTA.ritmoNoFimMs, `${total} bocados: descarregada, só falta o som`);
}
assert.equal(ritmoDaAresta('a-descarregar', download(0, 0, { total: null })), ARESTA.ritmoMs, 'sem o tamanho, anda na mesma');
assert.equal(ritmoDaAresta('a-descarregar', download(9, 3)), ARESTA.ritmoNoFimMs, 'bocados a mais não a passam do fim');
{
  // Onde está aos `ms`, sem notícias do download: é o caso do vídeo da 9.6.0 (10 s em 4G).
  const em = (ms: number) => ARESTA.aEsperaDoSom * curvaDaEspera(Math.min(1, ms / (ARESTA.ritmoMs * ARESTA.ritmos)));
  assert.equal(em(0), 0);
  assert.ok(Math.abs(em(1e9) - ARESTA.aEsperaDoSom) < 1e-9 && ARESTA.aEsperaDoSom < 1, 'só o som a leva a 1');
  for (let s = 0; s < 10; s++) assert.ok(em((s + 1) * 1000) - em(s * 1000) >= 0.01, `no segundo ${s + 1} ainda se vê a andar`);
  assert.ok(em(3000) > ARESTA.canto, 'aos 3 s já corre por baixo: não fica parada no canto');
  assert.ok(1 - em(9800) < 0.15, 'aos 9,8 s falta pouco: o som fecha-a de leve, e não a aresta de baixo inteira');
  assert.ok(ARESTA.ritmoMs * ARESTA.ritmos >= NAO_COMECOU_MS, 'não acaba antes do aviso de que não começou');
}
{
  // A capa nunca desaparece (24/12): foi um `setValue` a apagá-la a meio do voo.
  const gancho = readFileSync('src/hooks/useMontagemDaCapa.ts', 'utf8').replace(/\r\n/g, '\n');
  const semMontarJa = gancho.replace(/const montarJa = \(\) => \{[\s\S]*?\n    \};/, '');
  assert.notEqual(semMontarJa, gancho);
  assert.doesNotMatch(semMontarJa.replace(/if \(Date\.now\(\) - caixa\.abriuEm >= AINDA_PLANA_MS\) return;\n\s*a\.aresta\.stopAnimation\(\);\n\s*a\.aresta\.setValue\(0\);/, ''), /a\.aresta\.setValue|v\.setValue/, 'a aresta parte de onde está, salvo com a capa ainda plana');
  assert.match(gancho, /const contacto = [^\n]*\(1 - ondeVai\(\)\)/, 'o fecho conta de onde a aresta VAI, e não de onde a mandaram');
  // 26/12, o João: "a música ainda começa mais cedo que a animação". O fecho parte do aviso do
  // motor, que nos registos da 9.6.0 veio 77 a 180 ms antes do som, e não espera por mais nada.
  assert.doesNotMatch(gancho, /quandoEstiverLivre/);
  assert.match(gancho, /ouvirSomAChegar\(\(qual\) => \{ if \(qual === id\) \{ somAChegar = true; avaliar\(\); \} \}\)/);
  assert.match(gancho, /pararOuvirLeitor\(\);\n\s*pararOuvirSom\(\);/, 'deixa de ouvir com o resto');
  const fecho = (onde: number) => ARESTA.fecharMs + ARESTA.fecharPorVoltaMs * (1 - onde);
  assert.ok(fecho(0) - 77 <= 250, `${fecho(0) - 77} ms do som à capa fechada, no pior caso`);
  const motor = readFileSync('src/components/YouTubePlayerView.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.match(motor, /fadeIn\(duracaoDoFade\(resumeMs\)\);\n\s*\}\n[^\n]*\n\s*avisarSomAChegar\(track\.sourceId\);\n\s*\} else \{/, 'só avisa quem vai mesmo tocar, e não uma sessão reposta em pausa');
  assert.equal(motor.match(/avisarSomAChegar\(/g)?.length, 1);
  const raiz = readFileSync('src/components/PlayerRoot.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.match(raiz, /const largar = ouvirSomAChegar\([\s\S]{0,220}toValue: 1[\s\S]{0,140}largar\(\); \};/, 'a capa que se fecha não fica escurecida');
  const ouvidos: string[] = [];
  const largar = ouvirSomAChegar((id) => { ouvidos.push(id); largar(); });
  avisarSomAChegar('a'); avisarSomAChegar('b');
  assert.deepEqual(ouvidos, ['a'], 'quem larga a meio de um aviso não ouve o seguinte');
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
