/**
 * A receita do resolvedor (3/12, plano da resiliência ao YouTube): um JSON do
 * portfólio muda a ordem e os valores dos clientes InnerTube sem build.
 * `src/lib/receitaDoResolvedor.ts` (validar e aplicar), `src/api/receitaDoResolvedor.ts`
 * (ir buscar e guardar) e a cascata do `src/api/ytstream.ts` a usá-la.
 *
 * O portfólio e o YouTube são um `fetch` falso. Nenhum pedido sai daqui.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-duplos.mjs scripts/test-receita-do-resolvedor.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { aplicarReceita, lerReceita, NOMES_DOS_CLIENTES, ORDEM_DE_ORIGEM } from '../src/lib/receitaDoResolvedor.ts';
import {
  atualizarReceita, esquecerReceitaEmMemoria, pedirReceitaNova, receitaAtual, URL_DA_RECEITA,
} from '../src/api/receitaDoResolvedor.ts';
import { CLIENTES_DE_ORIGEM, clearStreamMemo, clearVisitorData, resolveYouTubeStream } from '../src/api/ytstream.ts';

let falhas = 0;
async function caso(nome: string, fn: () => void | Promise<void>): Promise<void> {
  try { await fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

// ---------------------------------------------------------------- o fetch falso
let ficheiro: { status: number; corpo?: unknown } = { status: 404 };
let pedidosAoPortfolio = 0;
const players: { cliente: string; versao: string; cabecalho: string; ua?: string }[] = [];
(globalThis as any).fetch = async (entrada: string, init: any = {}) => {
  const url = String(entrada);
  if (url === URL_DA_RECEITA) {
    pedidosAoPortfolio++;
    return new Response(ficheiro.corpo === undefined ? '' : JSON.stringify(ficheiro.corpo), { status: ficheiro.status });
  }
  if (url.includes('/youtubei/v1/visitor_id')) {
    return new Response(JSON.stringify({ responseContext: { visitorData: 'vd' } }), { status: 200 });
  }
  if (url.includes('/youtubei/v1/player')) {
    const corpo = JSON.parse(init.body);
    const c = corpo.context.client;
    players.push({ cliente: c.clientName, versao: c.clientVersion, cabecalho: init.headers['X-YouTube-Client-Name'], ua: init.headers['User-Agent'] });
    return new Response(JSON.stringify({
      playabilityStatus: { status: 'OK' },
      streamingData: {
        expiresInSeconds: '21540',
        adaptiveFormats: [{ itag: 140, mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130000, contentLength: '2413615', url: `https://cdn.test/v?c=${c.clientName}` }],
      },
    }), { status: 200 });
  }
  if (url.startsWith('https://cdn.test/')) return new Response(new Uint8Array(2), { status: 206 });
  return new Response('', { status: 404 });
};

const ORIGEM_NO_FICHEIRO = {
  formato: 1,
  revisao: '2026-12-03',
  ordem: [...ORDEM_DE_ORIGEM],
  hls: ['VISIONOS', 'IOS'],
  renovacao: 'VISIONOS',
  clientes: Object.fromEntries(NOMES_DOS_CLIENTES.map((n) => {
    const { clientName: _n, clientNumber: _c, apiKey: _k, ...campos } = CLIENTES_DE_ORIGEM[n] as any;
    return [n, campos];
  })),
};

console.log('\nler o ficheiro');
await caso('os valores de hoje passam todos (o ficheiro publicado é este)', () => {
  const r = lerReceita(ORIGEM_NO_FICHEIRO)!;
  assert.ok(r);
  for (const n of NOMES_DOS_CLIENTES) {
    const { clientName: _n, clientNumber: _c, apiKey: _k, ...campos } = CLIENTES_DE_ORIGEM[n] as any;
    assert.deepEqual(r.clientes[n], campos, n);
  }
  assert.deepEqual(r.ordem, ORDEM_DE_ORIGEM);
  assert.equal(r.revisao, '2026-12-03');
});

await caso('o ficheiro do portfólio é uma receita válida com os valores de hoje', () => {
  let publicado: unknown;
  try { publicado = JSON.parse(readFileSync('../Portfolio-main/public/ota/resolvedor.json', 'utf8')); }
  catch { console.log('        (o portfólio não está ao lado: salta)'); return; }
  const r = lerReceita(publicado)!;
  assert.ok(r, 'é uma receita');
  const a = aplicarReceita(CLIENTES_DE_ORIGEM, r), o = aplicarReceita(CLIENTES_DE_ORIGEM, null);
  assert.deepEqual(a.clientes, o.clientes, 'publicar não muda nada até o João mudar um valor');
  assert.deepEqual(a.ordem.map((c) => c.clientName), o.ordem.map((c) => c.clientName));
});

await caso('outro formato, lixo ou uma lista não são receitas: fica tudo como está', () => {
  for (const mau of [null, 'x', 3, [], { formato: 2, ordem: ['IOS'] }, { ordem: ['IOS'] }]) assert.equal(lerReceita(mau), null, JSON.stringify(mau));
});

await caso('só valores: o que não tem a forma certa fica com o de origem', () => {
  const r = lerReceita({
    formato: 1,
    revisao: '<script>',
    ordem: ['WEB', 'IOS', 'IOS', 'TVHTML5', 'ANDROID'],
    renovacao: 'WEB',
    clientes: {
      VISIONOS: { clientVersion: '1.03', userAgent: 'Mozilla/5.0\r\nX-Evil: 1', osVersion: 'a'.repeat(41), deviceModel: 'RealityDevice18,1' },
      IOS: { clientVersion: '20.10.4; drop', clientNumber: '999', apiKey: 'AIzaXXXX', url: 'https://mau.test' },
      WEB: { clientVersion: '2.0' },
      ANDROID: { androidSdkVersion: 1e9, playerParams: 'CgIQBg==' },
    },
  })!;
  assert.equal(r.revisao, null, 'uma revisão com < > não entra');
  assert.deepEqual(r.ordem, ['IOS', 'ANDROID'], 'os desconhecidos saem, sem repetidos');
  assert.equal(r.renovacao, null);
  assert.deepEqual(r.clientes.VISIONOS, { clientVersion: '1.03', deviceModel: 'RealityDevice18,1' }, 'nada de quebras de linha num cabeçalho, nem campos compridos');
  assert.equal(r.clientes.IOS, undefined, 'o número e a chave ficam no código');
  assert.equal((r.clientes as any).WEB, undefined, 'só os clientes da lista');
  assert.deepEqual(r.clientes.ANDROID, { playerParams: 'CgIQBg==' });
});

await caso('aplicar: sem receita, os de origem tal e qual; com ela, por cima, e o número fica', () => {
  const o = aplicarReceita(CLIENTES_DE_ORIGEM, null);
  assert.equal(o.revisao, null);
  assert.equal(o.ordem[0], CLIENTES_DE_ORIGEM.VISIONOS);
  assert.deepEqual(o.hls.map((c) => c.clientName), ['VISIONOS', 'IOS']);
  assert.equal(o.renovacao.clientName, 'VISIONOS');
  const r = aplicarReceita(CLIENTES_DE_ORIGEM, lerReceita({ formato: 1, ordem: ['ANDROID_VR'], renovacao: 'IOS', clientes: { ANDROID_VR: { clientVersion: '1.70.1' } } }));
  assert.deepEqual(r.ordem.map((c) => `${c.clientName} ${c.clientVersion} ${c.clientNumber}`), ['ANDROID_VR 1.70.1 28']);
  assert.equal(r.renovacao.clientName, 'IOS');
  assert.equal(r.revisao, 'remota', 'sem revisão no ficheiro, o relatório diz na mesma que é remota');
  assert.equal(CLIENTES_DE_ORIGEM.ANDROID_VR.clientVersion, '1.65.10', 'a origem não é mexida');
});

console.log('\nir buscar e guardar');
await caso('sem receita a cascata é a de sempre, e uma música não espera pelo portfólio', async () => {
  esquecerReceitaEmMemoria(); clearStreamMemo(); await clearVisitorData();
  ficheiro = { status: 404 }; players.length = 0;
  const s = await resolveYouTubeStream('a1', 'high');
  assert.equal(players[0].cliente, 'VISIONOS');
  assert.equal(s.client, 'VISIONOS+vd', 'sem receita, o relatório como sempre');
});

await caso('uma receita nova chega para todos: a ordem, a versão e o User-Agent mudam, o número não', async () => {
  esquecerReceitaEmMemoria(); clearStreamMemo();
  ficheiro = { status: 200, corpo: { formato: 1, revisao: 'r2', ordem: ['ANDROID_VR', 'VISIONOS'], clientes: { ANDROID_VR: { clientVersion: '1.70.1', userAgent: 'com.google.android.apps.youtube.vr.oculus/1.70.1 (Linux; U; Android 14)' } } } };
  await atualizarReceita(0); // o arranque de há pouco já tinha ido ver: forçar
  players.length = 0;
  const s = await resolveYouTubeStream('a2', 'high');
  assert.deepEqual(players[0], { cliente: 'ANDROID_VR', versao: '1.70.1', cabecalho: '28', ua: 'com.google.android.apps.youtube.vr.oculus/1.70.1 (Linux; U; Android 14)' });
  assert.equal(s.client, 'ANDROID_VR+vd@r2', 'o relatório diz que receita tocou');
});

await caso('guarda-se no aparelho: no arranque seguinte vale sem rede', async () => {
  esquecerReceitaEmMemoria();
  ficheiro = { status: 500 };
  const r = await receitaAtual();
  assert.equal(r?.revisao, 'r2');
});

await caso('só se vai ver de 2 em 2 horas (e um falhanço sem rede não repete a cada música)', async () => {
  const antes = pedidosAoPortfolio;
  await atualizarReceita(); await atualizarReceita(); await receitaAtual();
  assert.equal(pedidosAoPortfolio, antes, 'acabada de ver: nada');
});

await caso('um ficheiro estragado não apaga a que estava a funcionar', async () => {
  esquecerReceitaEmMemoria();
  await AsyncStorage.setItem('duotone:receita-do-resolvedor', JSON.stringify({ verificadaEm: 0, bruto: { formato: 1, revisao: 'boa', ordem: ['IOS'] } }));
  ficheiro = { status: 200, corpo: { formato: 99 } };
  await atualizarReceita();
  assert.equal((await receitaAtual())?.revisao, 'boa');
});

await caso('um 404 (o ficheiro tirado do portfólio) volta aos valores de origem', async () => {
  esquecerReceitaEmMemoria();
  await AsyncStorage.setItem('duotone:receita-do-resolvedor', JSON.stringify({ verificadaEm: 0, bruto: { formato: 1, revisao: 'velha', ordem: ['IOS'] } }));
  ficheiro = { status: 404 };
  await atualizarReceita();
  assert.equal(await receitaAtual(), null);
});

await caso('depois de a cascata falhar toda vai ver se há receita nova, no máximo a cada 10 min', async () => {
  esquecerReceitaEmMemoria();
  await AsyncStorage.setItem('duotone:receita-do-resolvedor', JSON.stringify({ verificadaEm: Date.now() - 11 * 60 * 1000, bruto: null }));
  ficheiro = { status: 404 };
  await receitaAtual();
  const antes = pedidosAoPortfolio;
  pedirReceitaNova(); pedirReceitaNova();
  await new Promise((r) => setTimeout(r, 20));
  pedirReceitaNova();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(pedidosAoPortfolio, antes + 1);
});

console.log('\no código');
await caso('a cascata, o HLS e a renovação leem os clientes da receita; os de origem ficam como recurso', () => {
  const y = ler('src/api/ytstream.ts');
  assert.match(y, /const \{ ordem, clientes, revisao \} = await clientesDeAgora\(\);\n\s+for \(const client of ordem\) \{/);
  assert.match(y, /const \{ hls, revisao \} = await clientesDeAgora\(\);\n\s+for \(const client of hls\) \{/);
  assert.match(y, /requestPlayer\(videoId, \(await clientesDeAgora\(\)\)\.renovacao, identidade\)/);
  assert.match(y, /requestPlayer\(videoId, clientes\.IOS, visitorData\)/);
  assert.doesNotMatch(y, /for \(const client of \[VISIONOS_CLIENT/, 'nenhuma lista fixa de clientes');
  assert.equal((y.match(/pedirReceitaNova\(\);/g) ?? []).length, 2, 'a cascata e o HLS, quando falham todos');
});
await caso('o iPhone e o PC vão ver a receita ao aquecer o resolvedor', () => {
  assert.match(ler('src/hooks/useAquecerResolvedor.ts'), /import\('\.\.\/api\/receitaDoResolvedor'\)\n\s+\.then\(\(m\) => m\.atualizarReceita\(\)\)/);
  assert.match(ler('src/hooks/useAquecerResolvedor.web.ts'), /void atualizarReceita\(\);/);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
