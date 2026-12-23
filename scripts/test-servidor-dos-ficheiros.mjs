/**
 * O servidor dos ficheiros (`servidor/ficheiros/worker.js`, 23/12) com um `fetch` falso:
 * nada fala com o Telegram nem com o Supabase. O que se prende aqui: cada conta só chega
 * aos seus, o token nunca sai, o corpo chega inteiro ao armazém, e nada fica lá esquecido.
 *
 * Correr: node scripts/test-servidor-dos-ficheiros.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const fonte = readFileSync(new URL('../servidor/ficheiros/worker.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const { default: worker, limpar } = await import(`data:text/javascript;base64,${Buffer.from(fonte).toString('base64')}`);

const TOKEN = '123:SEGREDO', env = { TELEGRAM_TOKEN: TOKEN, TELEGRAM_CANAL: '-100777', SUPABASE_URL: 'https://base.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'sb_secret_x' };
const ID = 'abcdefghi_-', JWT = 'Bearer a.b.c';
const AUDIO = new Uint8Array(300_000).map((_, i) => (i * 7) % 256), CAPA = new Uint8Array(9000).fill(9);
const j = (c, s = 200, h = {}) => new Response(JSON.stringify(c), { status: s, headers: h });

let base, pedidos, telegram, esperas;
function repor(extra = {}) {
  base = { linha: { user_id: 'conta-1', bytes: AUDIO.length, extensao: 'mp3', tem_capa: true, tg_file_id: null, tg_capa_id: null }, patch: [{ id: ID }], fila: [], havia: true, estado: 200, ...extra };
  telegram = { enviado: null, apagadas: [], resposta: null, range: null };
  pedidos = []; esperas = [];
}
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  const corpo = o.body == null ? null : typeof o.body === 'string' ? o.body : new Uint8Array(await new Response(o.body).arrayBuffer());
  pedidos.push({ url, metodo: o.method ?? 'GET', cabecalhos: o.headers ?? {}, corpo });
  if (url.startsWith('https://base.test/rest/v1/')) {
    const c = url.slice(26);
    if (o.headers.apikey === 'anon' && base.estado !== 200) return j({}, base.estado);
    if (c.startsWith('rpc/apagar_ficheiro')) return j(base.havia);
    if (c.startsWith('ficheiros_a_apagar')) { if (o.method === 'DELETE') { base.fila = []; return new Response(null, { status: 204 }); } return j(base.fila); }
    if (o.method === 'PATCH') { if (base.patch === 'falha') return j({}, 500); return j(base.patch); }
    return j(o.headers.authorization === JWT && base.linha ? [base.linha] : []);
  }
  if (url === `https://api.telegram.org/bot${TOKEN}/sendDocument`) {
    if (telegram.resposta) return telegram.resposta();
    telegram.enviado = await new Response(corpo, { headers: { 'content-type': o.headers['content-type'] } }).formData();
    telegram.tamanhoDito = Number(o.headers['content-length']); telegram.tamanho = corpo.length;
    return j({ ok: true, result: { message_id: 42, document: { file_id: 'F1', thumbnail: { file_id: 'C1' } } } });
  }
  if (url.endsWith('/getFile')) return j({ ok: true, result: { file_path: 'documents/x.mp3' } });
  if (/deleteMessages?$/.test(url)) { const b = JSON.parse(o.body); telegram.apagadas.push(...(b.message_ids ?? [b.message_id])); return j({ ok: true, result: true }); }
  if (url.startsWith('https://api.telegram.org/file/')) return new Response(AUDIO, { status: o.headers.range ? 206 : 200, headers: { 'content-length': String(AUDIO.length), 'x-do-telegram': 'sim', ...(o.headers.range ? { 'content-range': 'bytes 0-9/300000' } : {}) } });
  throw new Error(`rede em baixo: ${url}`);
};
const pedir = async (metodo, { id = ID, capa = '', jwt = JWT, corpo, cabecalhos = {} } = {}) => {
  const r = await worker.fetch(new Request(`https://f.test/ficheiros/${id}${capa}`, { method: metodo, body: corpo, duplex: 'half', headers: { ...(jwt ? { authorization: jwt } : {}), ...cabecalhos } }), env, { waitUntil: (p) => esperas.push(p) });
  const bytes = new Uint8Array(await r.clone().arrayBuffer());
  // Em nenhuma resposta aparece o token, nem o armazém.
  const tudo = `${Buffer.from(bytes).toString('latin1')} ${JSON.stringify([...r.headers])}`;
  assert.ok(!tudo.includes('SEGREDO') && !/telegram/i.test(tudo), 'a resposta fala do armazém');
  return { estado: r.status, r, bytes, dados: r.headers.get('content-type') === 'application/json' ? await r.json() : null };
};
/** O corpo aos bocados desencontrados da fronteira entre a capa e o áudio. */
const emBocados = (tudo, n = 6500) => { let i = 0; return new ReadableStream({ pull(c) { if (i >= tudo.length) { c.close(); return; } c.enqueue(tudo.slice(i, i += n)); } }); };
const junto = (capa, audio) => { const t = new Uint8Array(capa.length + audio.length); t.set(capa); t.set(audio, capa.length); return t; };
const enviar = (capa = CAPA, audio = AUDIO, cabecalhos = {}) => pedir('POST', { corpo: emBocados(junto(capa, audio)), cabecalhos: { 'content-length': String(capa.length + audio.length), 'x-capa': String(capa.length), 'x-duotone-versao': '9.3.0', 'x-duotone-aparelho': 'pc-1234', ...cabecalhos } });

let falhas = 0;
async function caso(nome, fn, extra) {
  repor(extra);
  try { await fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.stack}`); }
}

await caso('envia: a capa e o áudio chegam inteiros, sem título nem conta', async () => {
  const r = await enviar();
  assert.deepEqual([r.estado, r.dados], [200, { ok: true }]);
  const f = telegram.enviado;
  assert.equal(f.get('chat_id'), '-100777');
  assert.equal(f.get('document').name, `${ID}.mp3`);
  assert.deepEqual(new Uint8Array(await f.get('document').arrayBuffer()), AUDIO);
  assert.deepEqual(new Uint8Array(await f.get('thumbnail').arrayBuffer()), CAPA);
  assert.equal(telegram.tamanhoDito, telegram.tamanho, 'o Content-Length é o do corpo');
  assert.ok(!Buffer.from(pedidos.find((p) => p.url.endsWith('sendDocument')).corpo.slice(0, 2000)).includes('conta-1'));
  const p = pedidos.find((x) => x.metodo === 'PATCH');
  assert.match(p.url, /id=eq\.abcdefghi_-&user_id=eq\.conta-1&tg_file_id=is\.null/);
  const e = JSON.parse(p.corpo);
  assert.deepEqual([e.tg_file_id, e.tg_capa_id, e.tg_message_id], ['F1', 'C1', 42]);
  // A chave de serviço só em quem escreve; a versão e o aparelho seguem para a base.
  assert.equal(p.cabecalhos.apikey, 'sb_secret_x');
  assert.equal(p.cabecalhos.authorization, undefined);
  assert.equal(p.cabecalhos['x-duotone-aparelho'], 'pc-1234');
  assert.equal(pedidos[0].cabecalhos.apikey, 'anon');
  assert.equal(pedidos[0].cabecalhos['x-duotone-versao'], '9.3.0');
});
await caso('sem capa também', async () => {
  const r = await enviar(new Uint8Array(0));
  assert.equal(r.estado, 200);
  assert.equal(telegram.enviado.get('thumbnail'), null);
  assert.deepEqual(new Uint8Array(await telegram.enviado.get('document').arrayBuffer()), AUDIO);
  assert.equal(JSON.parse(pedidos.find((x) => x.metodo === 'PATCH').corpo).tg_capa_id, null);
});
await caso('sem sessão, ou com o ficheiro de outra conta: nada chega ao armazém', async () => {
  for (const [jwt, estado] of [[null, 401], ['Bearer lixo', 401], ['Bearer d.e.f', 404]]) {
    for (const m of ['GET', 'POST']) {
      const r = await pedir(m, { jwt, ...(m === 'POST' ? { corpo: emBocados(AUDIO), cabecalhos: { 'content-length': String(AUDIO.length) } } : {}) });
      assert.equal(r.estado, estado, `${m} ${jwt}`);
    }
  }
  assert.ok(!pedidos.some((p) => p.url.includes('telegram')));
});
await caso('já enviado: não sobe outra vez', async () => {
  assert.deepEqual((await enviar()).dados, { ok: true, ja: true });
  assert.ok(!pedidos.some((p) => p.url.includes('telegram')));
}, { linha: { user_id: 'conta-1', bytes: AUDIO.length, extensao: 'mp3', tg_file_id: 'F0' } });
await caso('os tamanhos: grande demais, capa grande demais, sem tamanho, e diferente do registado', async () => {
  assert.equal((await enviar(CAPA, AUDIO, { 'content-length': '20300000' })).estado, 413);
  assert.equal((await enviar(CAPA, AUDIO, { 'x-capa': '200001' })).estado, 400);
  assert.equal((await enviar(CAPA, AUDIO, { 'x-capa': 'x' })).estado, 400);
  assert.equal((await enviar(CAPA, AUDIO, { 'content-length': '' })).estado, 411);
  assert.equal((await enviar(CAPA, AUDIO.slice(5))).estado, 400);
  assert.ok(!pedidos.some((p) => p.url.includes('telegram')));
});
await caso('um corpo que mente no tamanho não fica no armazém', async () => {
  for (const audio of [AUDIO.slice(0, 1000), junto(AUDIO, CAPA)]) {
    const r = await enviar(CAPA, audio, { 'content-length': String(CAPA.length + AUDIO.length) });
    assert.deepEqual([r.estado, r.dados], [400, { erro: 'tamanho' }]);
  }
  assert.equal(telegram.enviado, null);
  assert.ok(!pedidos.some((p) => p.metodo === 'PATCH'));
});
await caso('envios a mais: a app sabe quanto esperar', async () => {
  telegram.resposta = () => j({ ok: false, parameters: { retry_after: 17 } }, 429);
  const r = await enviar();
  assert.deepEqual([r.estado, r.r.headers.get('retry-after')], [429, '17']);
});
await caso('a base falhou, ou a música foi apagada enquanto subia: a cópia sai do armazém', async () => {
  base.patch = 'falha';
  assert.equal((await enviar()).estado, 502);
  assert.deepEqual(telegram.apagadas, [42]);
  repor(); base.patch = [];
  assert.equal((await enviar()).dados.ok, false);
  assert.deepEqual(telegram.apagadas, [42]);
});
await caso('descarrega, com Range, e só com os cabeçalhos que interessam', async () => {
  const r = await pedir('GET');
  assert.equal(r.estado, 200); assert.deepEqual(r.bytes, AUDIO);
  assert.equal(r.r.headers.get('content-type'), 'audio/mpeg');
  assert.equal(r.r.headers.get('x-do-telegram'), null);
  const p = await pedir('GET', { cabecalhos: { range: 'bytes=0-9' } });
  assert.deepEqual([p.estado, p.r.headers.get('content-range')], [206, 'bytes 0-9/300000']);
  assert.equal((await pedir('GET', { capa: '/capa' })).r.headers.get('content-type'), 'image/jpeg');
}, { linha: { user_id: 'conta-1', bytes: AUDIO.length, extensao: 'mp3', tg_file_id: 'F1', tg_capa_id: 'C1' } });
await caso('por enviar, sem capa, versão antiga e conta banida', async () => {
  assert.deepEqual((await pedir('GET')).dados, { erro: 'por-enviar' });
  assert.deepEqual((await pedir('GET', { capa: '/capa' })).dados, { erro: 'sem-capa' });
  for (const s of [401, 403, 426]) { base.estado = s; assert.equal((await pedir('GET')).estado, s); }
});
await caso('apagar: sai da conta, e a fila esvazia-se num pedido', async () => {
  base.fila = [{ tg_message_id: 42 }, { tg_message_id: 43 }];
  assert.deepEqual((await pedir('DELETE')).dados, { ok: true, havia: true });
  await Promise.all(esperas);
  assert.deepEqual(telegram.apagadas, [42, 43]); assert.equal(base.fila.length, 0);
  assert.equal(await limpar(env), 0, 'sem nada na fila não se fala com o armazém');
  base.havia = false; esperas = [];
  assert.equal((await pedir('DELETE')).dados.havia, false); assert.equal(esperas.length, 0);
});
await caso('a limpeza que falha deixa a fila para o dia seguinte', async () => {
  base.fila = [{ tg_message_id: 42 }];
  const velho = globalThis.fetch;
  globalThis.fetch = async (u, o) => (String(u).endsWith('deleteMessages') ? j({ ok: false }, 400) : velho(u, o));
  await assert.rejects(limpar(env)); assert.equal(base.fila.length, 1);
  globalThis.fetch = velho;
});
await caso('outros caminhos e métodos', async () => {
  assert.equal((await pedir('GET', { id: 'curto' })).estado, 404);
  assert.equal((await pedir('PUT', { corpo: 'x' })).estado, 405);
  assert.equal((await pedir('DELETE', { capa: '/capa' })).estado, 405);
});
await caso('a rede em baixo é um código, sem o endereço (que leva o token)', async () => {
  const velho = globalThis.fetch;
  globalThis.fetch = async (u, o) => { if (String(u).includes('telegram')) throw new Error(String(u)); return velho(u, o); };
  assert.deepEqual((await pedir('GET')).dados, { erro: 'armazem' });
  globalThis.fetch = velho;
}, { linha: { user_id: 'conta-1', bytes: 5, extensao: 'mp3', tg_file_id: 'F1' } });
await caso('nada nos logs, e nenhum segredo no repositório', () => {
  assert.doesNotMatch(fonte, /console\./);
  assert.doesNotMatch(fonte + readFileSync(new URL('../servidor/ficheiros/wrangler.toml', import.meta.url), 'utf8'), /\d{8,}:[\w-]{30,}|eyJ[\w-]{20,}|sb_secret_\w{10,}/);
});
if (falhas) process.exit(1);
console.log('\ntest-servidor-dos-ficheiros: tudo certo');
