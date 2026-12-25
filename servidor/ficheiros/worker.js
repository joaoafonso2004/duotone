/**
 * O servidor dos ficheiros de cada conta ("Your files", 23/12): um Cloudflare Worker
 * entre a app e o armazém: um canal privado de um bot do Telegram (a escolha do João a
 * 19/12) ou, com a ligação `FICHEIROS`, um balde do R2 da Cloudflare (25/12, porque o
 * Telegram não o deixava entrar). Quem usa a app não o vê, e a app não sabe qual é.
 *
 *   POST   /ficheiros/:id        envia. Corpo: a capa (JPEG, `x-capa` bytes) e logo a
 *                                seguir o áudio. A linha já existe (`registar_ficheiros`).
 *   GET    /ficheiros/:id        o áudio (aceita Range)
 *   GET    /ficheiros/:id/capa   a capa
 *   DELETE /ficheiros/:id        apaga de todos os aparelhos
 *
 * **Quem é o dono** decide-o a base: cada pedido lê a linha com o JWT de quem pede, e a RLS
 * só lhe mostra as suas. A chave de serviço só escreve onde o ficheiro ficou.
 *
 * **Os corpos passam sem parar aqui** (streams): o plano grátis dá 10 ms de processador
 * por pedido, e 20 MB em memória não cabiam nessa conta.
 *
 * **Os erros** levam só um código. O endereço de um ficheiro no Telegram traz o token lá
 * dentro, por isso nenhuma mensagem de erro de um `fetch` sai daqui nem vai para os logs.
 *
 * Segredos (`wrangler secret put`): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY
 * e, só com o Telegram, TELEGRAM_TOKEN e TELEGRAM_CANAL. Testes: `scripts/test-servidor-dos-ficheiros.mjs`.
 */
export const MAXIMO_DE_BYTES = 20_000_000;
/** O que o Telegram aceita numa miniatura (até 320×320). */
export const MAXIMO_DA_CAPA = 200_000;
const ROTA = /^\/ficheiros\/([A-Za-z0-9_-]{11})(\/capa)?$/;
const TIPOS = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg' };

class Falha extends Error {
  constructor(estado, codigo, cabecalhos = {}) { super(codigo); this.estado = estado; this.cabecalhos = cabecalhos; }
}
const json = (corpo, estado = 200, cabecalhos = {}) => new Response(JSON.stringify(corpo), {
  status: estado, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cabecalhos },
});

/** Um pedido para fora: a rede em baixo é um 502 com código, e nunca a mensagem dela. */
async function pedir(codigo, url, opcoes) {
  try { return await fetch(url, opcoes); } catch { throw new Falha(502, codigo); }
}
async function lerJson(r) { try { return await r.json(); } catch { return null; } }

// --- A base ----------------------------------------------------------------------------
/** Com a conta de quem pede. A versão e o aparelho seguem: a base recusa versões antigas e aparelhos banidos. */
async function comoAConta(pedido, env, caminho, opcoes = {}) {
  const autorizacao = pedido.headers.get('authorization') ?? '';
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(autorizacao)) throw new Falha(401, 'sem-sessao');
  const cabecalhos = { apikey: env.SUPABASE_ANON_KEY, authorization: autorizacao, 'content-type': 'application/json' };
  for (const c of ['x-duotone-versao', 'x-duotone-aparelho']) {
    const v = pedido.headers.get(c);
    if (v) cabecalhos[c] = v;
  }
  const r = await pedir('base', `${env.SUPABASE_URL}/rest/v1/${caminho}`, { ...opcoes, headers: cabecalhos });
  // A sessão que acabou, a conta banida e a versão antiga dizem-se à app tal como são.
  if ([401, 403, 426].includes(r.status)) throw new Falha(r.status, r.status === 401 ? 'sem-sessao' : 'recusado');
  if (!r.ok) throw new Falha(502, 'base');
  return lerJson(r);
}
/** Com a chave de serviço: só para dizer onde o ficheiro ficou, e para a fila do que há a apagar. */
async function comoServidor(env, caminho, opcoes = {}, aparelho = null) {
  const chave = env.SUPABASE_SERVICE_KEY;
  const cabecalhos = { apikey: chave, 'content-type': 'application/json', ...opcoes.headers };
  // As chaves novas (sb_secret_…) não são um JWT e vão só no `apikey`.
  if (chave.startsWith('eyJ')) cabecalhos.authorization = `Bearer ${chave}`;
  if (aparelho) cabecalhos['x-duotone-aparelho'] = aparelho;
  const r = await pedir('base', `${env.SUPABASE_URL}/rest/v1/${caminho}`, { ...opcoes, headers: cabecalhos });
  if (!r.ok) throw new Falha(502, 'base');
  return lerJson(r);
}
async function linhaDaConta(pedido, env, id) {
  const linhas = await comoAConta(pedido, env,
    `ficheiros_locais?id=eq.${id}&select=user_id,bytes,extensao,tem_capa,tg_file_id,tg_capa_id&limit=1`);
  if (!Array.isArray(linhas) || !linhas[0]) throw new Falha(404, 'nao-existe');
  return linhas[0];
}

// --- O armazém -------------------------------------------------------------------------
async function aoTelegram(env, metodo, opcoes) {
  const r = await pedir('armazem', `https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/${metodo}`, { method: 'POST', ...opcoes });
  const d = await lerJson(r);
  if (d?.ok) return d.result;
  if (r.status === 429) {
    // Envios a mais de seguida: a app espera o que ele pede e tenta outra vez.
    throw new Falha(429, 'espera', { 'retry-after': String(Math.min(600, Math.max(1, Number(d?.parameters?.retry_after) || 30))) });
  }
  throw new Falha(502, 'armazem');
}
const comJson = (corpo) => ({ headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });

/** Um tubo com o tamanho dito à partida (no Workers), para o pedido sair com Content-Length. */
const tubo = (bytes) => (typeof FixedLengthStream === 'function' ? new FixedLengthStream(bytes) : new TransformStream());

/**
 * O formulário para o Telegram, escrito à mão: os campos, a capa e o áudio, a passar. O
 * nome do ficheiro é só o id: nem o título nem a conta vão para lá.
 */
function formulario(env, id, linha, corpo, capaBytes) {
  const limite = `duotone${crypto.randomUUID().replaceAll('-', '')}`;
  const t = new TextEncoder();
  const parte = (nome, resto = '') => `--${limite}\r\ncontent-disposition: form-data; name="${nome}"${resto}\r\n`;
  const antes = t.encode(`${parte('chat_id')}\r\n${env.TELEGRAM_CANAL}\r\n${parte('disable_notification')}\r\ntrue\r\n`
    + `${parte('disable_content_type_detection')}\r\ntrue\r\n`
    + (capaBytes ? `${parte('thumbnail', '; filename="capa.jpg"')}content-type: image/jpeg\r\n\r\n` : ''));
  const meio = t.encode(`${capaBytes ? '\r\n' : ''}${parte('document', `; filename="${id}.${linha.extensao}"`)}content-type: ${TIPOS[linha.extensao]}\r\n\r\n`);
  const fim = t.encode(`\r\n--${limite}--\r\n`);
  const total = antes.length + capaBytes + meio.length + linha.bytes + fim.length;
  const { readable, writable } = tubo(total);
  const estado = { erro: null };
  const passar = async () => {
    const leitor = corpo.getReader(), escritor = writable.getWriter();
    let faltaCapa = capaBytes, audio = 0;
    try {
      await escritor.write(antes);
      if (!capaBytes) await escritor.write(meio);
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        let resto = value;
        if (faltaCapa) {
          const daCapa = resto.subarray(0, faltaCapa);
          faltaCapa -= daCapa.length;
          await escritor.write(daCapa);
          resto = resto.subarray(daCapa.length);
          if (!faltaCapa) await escritor.write(meio);
        }
        if (!resto.length) continue;
        audio += resto.length;
        // Um ficheiro maior do que o que foi registado não passa.
        if (audio > linha.bytes) throw new Falha(400, 'tamanho');
        await escritor.write(resto);
      }
      if (faltaCapa || audio !== linha.bytes) throw new Falha(400, 'tamanho');
      await escritor.write(fim);
      await escritor.close();
    } catch (e) {
      // O envio para o armazém cai com isto, e nada fica lá a meio. O motivo guarda-se
      // antes: quem espera pelo armazém acorda logo com a queda.
      estado.erro = e;
      await escritor.abort(e).catch(() => {});
      await leitor.cancel().catch(() => {});
    }
  };
  return { readable, passar, estado, tipo: `multipart/form-data; boundary=${limite}`, total };
}

// --- O R2 ------------------------------------------------------------------------------
/**
 * O plano grátis guarda 10 GB, e a partir daí paga-se. Com menos do que isto de folga
 * recusa-se antes de ler o ficheiro: nunca há uma conta à espera do João.
 */
export const TETO_DO_R2 = 9_500_000_000;
const CONTA_VALE_MS = 3_600_000;
let ocupado = null;
/** Uma conta por hora (um pedido por cada 1000 ficheiros); entre elas somam-se os que entram. */
async function haLugar(env, bytes) {
  if (!ocupado || ocupado.balde !== env.FICHEIROS || Date.now() - ocupado.em > CONTA_VALE_MS) {
    let total = 0, cursor;
    do {
      const l = await env.FICHEIROS.list({ limit: 1000, cursor });
      for (const o of l.objects) total += o.size;
      cursor = l.truncated ? l.cursor : undefined;
    } while (cursor);
    ocupado = { balde: env.FICHEIROS, bytes: total, em: Date.now() };
  }
  // 409 e não 5xx: a app não insiste, e o "Retry" fica com a pessoa.
  if (ocupado.bytes + bytes > TETO_DO_R2) throw new Falha(409, 'cheio');
}
/** O nome no balde é só um número ao acaso: nem o título, nem a conta, nem o id. É o que a fila do que há a apagar guarda. */
function numeroNovo() {
  const [a, b] = crypto.getRandomValues(new Uint32Array(2));
  return (a % 2 ** 20) * 2 ** 32 + b + 1;
}
const nomesDo = (n) => [`f/${n}`, `c/${n}`];

async function guardarNoR2(env, linha, corpo, capaBytes) {
  await haLugar(env, linha.bytes + capaBytes);
  const n = numeroNovo(), [doAudio, daCapa] = nomesDo(n);
  const leitor = corpo.getReader();
  const capa = new Uint8Array(capaBytes);
  let lidos = 0, resto = null;
  while (lidos < capaBytes) {
    const { done, value } = await leitor.read();
    if (done) throw new Falha(400, 'tamanho');
    const pedaco = value.subarray(0, capaBytes - lidos);
    capa.set(pedaco, lidos);
    lidos += pedaco.length;
    resto = value.subarray(pedaco.length);
  }
  const { readable, writable } = tubo(linha.bytes);
  let erro = null;
  const passar = async () => {
    const escritor = writable.getWriter();
    let audio = 0;
    const escrever = async (v) => {
      audio += v.length;
      // Um ficheiro maior do que o que foi registado não passa.
      if (audio > linha.bytes) throw new Falha(400, 'tamanho');
      await escritor.write(v);
    };
    try {
      if (resto?.length) await escrever(resto);
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        await escrever(value);
      }
      if (audio !== linha.bytes) throw new Falha(400, 'tamanho');
      await escritor.close();
    } catch (e) {
      // O `put` cai com isto, e nada fica no balde a meio.
      erro = e;
      await escritor.abort(e).catch(() => {});
      await leitor.cancel().catch(() => {});
    }
  };
  const aPassar = passar();
  try {
    await env.FICHEIROS.put(doAudio, readable, { httpMetadata: { contentType: TIPOS[linha.extensao] } });
    await aPassar;
    if (erro) throw erro;
    if (capaBytes) await env.FICHEIROS.put(daCapa, capa, { httpMetadata: { contentType: 'image/jpeg' } });
  } catch (e) {
    await env.FICHEIROS.delete([doAudio, daCapa]).catch(() => {});
    if (erro instanceof Falha) throw erro;
    throw e instanceof Falha ? e : new Falha(502, 'armazem');
  }
  // Um apagar ao mesmo tempo pode ter pedido uma conta nova.
  if (ocupado) ocupado.bytes += linha.bytes + capaBytes;
  return { ficheiro: doAudio, capa: capaBytes ? daCapa : null, numero: n };
}

/** O pedaço pedido: `null` é o ficheiro inteiro. */
function pedacoPedido(cabecalho, total) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(cabecalho ?? '');
  if (!m || (!m[1] && !m[2])) return null;
  const de = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
  const ate = m[1] && m[2] ? Math.min(total - 1, Number(m[2])) : total - 1;
  if (de > ate) throw new Falha(416, 'pedaco', { 'content-range': `bytes */${total}` });
  return { offset: de, length: ate - de + 1 };
}
async function lerDoR2(env, nome, cabecalho, bytes) {
  const pedaco = bytes == null ? null : pedacoPedido(cabecalho, bytes);
  let o;
  try { o = await env.FICHEIROS.get(nome, pedaco ? { range: pedaco } : undefined); } catch { throw new Falha(502, 'armazem'); }
  if (!o) throw new Falha(502, 'armazem');
  const cabecalhos = { 'accept-ranges': 'bytes', 'content-length': String(pedaco ? pedaco.length : o.size) };
  if (pedaco) cabecalhos['content-range'] = `bytes ${pedaco.offset}-${pedaco.offset + pedaco.length - 1}/${bytes}`;
  return new Response(o.body, { status: pedaco ? 206 : 200, headers: cabecalhos });
}

// --- As rotas --------------------------------------------------------------------------
async function enviar(pedido, env, id) {
  const total = Number(pedido.headers.get('content-length')), capa = Number(pedido.headers.get('x-capa') ?? 0);
  if (!pedido.body || !Number.isInteger(total) || total < 1) throw new Falha(411, 'sem-tamanho');
  if (!Number.isInteger(capa) || capa < 0 || capa > MAXIMO_DA_CAPA) throw new Falha(400, 'capa');
  if (total - capa > MAXIMO_DE_BYTES) throw new Falha(413, 'grande');
  const linha = await linhaDaConta(pedido, env, id);
  // O outro aparelho já a tinha enviado, ou a resposta anterior perdeu-se.
  if (linha.tg_file_id) return json({ ok: true, ja: true });
  if (total - capa !== linha.bytes) throw new Falha(400, 'tamanho');
  const g = env.FICHEIROS ? await guardarNoR2(env, linha, pedido.body, capa) : await guardarNoTelegram(pedido, env, id, linha, capa);

  const apagar = () => tirar(env, [g.numero]).catch(() => {});
  let escritas;
  try {
    escritas = await comoServidor(env, `ficheiros_locais?id=eq.${id}&user_id=eq.${linha.user_id}&tg_file_id=is.null&select=id`, {
      method: 'PATCH', headers: { prefer: 'return=representation' },
      // As colunas têm o nome do primeiro armazém; no R2 levam os nomes do balde.
      body: JSON.stringify({ tg_file_id: g.ficheiro, tg_message_id: g.numero, enviado_em: new Date().toISOString(), tg_capa_id: g.capa }),
    }, pedido.headers.get('x-duotone-aparelho'));
  } catch (e) { await apagar(); throw e; }
  if (!escritas?.length) {
    // Apagada, ou enviada pelo outro aparelho, enquanto esta subia: a cópia a mais sai.
    await apagar();
    const agora = await linhaDaConta(pedido, env, id);
    return json({ ok: !!agora.tg_file_id, ja: true });
  }
  return json({ ok: true });
}

/** Tira do armazém os que têm estes números. */
async function tirar(env, numeros) {
  if (!env.FICHEIROS) return aoTelegram(env, 'deleteMessages', comJson({ chat_id: env.TELEGRAM_CANAL, message_ids: numeros }));
  await env.FICHEIROS.delete(numeros.flatMap(nomesDo));
  ocupado = null;
}

async function guardarNoTelegram(pedido, env, id, linha, capa) {
  const f = formulario(env, id, linha, pedido.body, capa);
  const aPassar = f.passar();
  let mensagem;
  try {
    const cabecalhos = { 'content-type': f.tipo, 'content-length': String(f.total) };
    mensagem = await aoTelegram(env, 'sendDocument', { headers: cabecalhos, body: f.readable, duplex: 'half' });
  } catch (e) {
    // Um corpo mau é culpa de quem o mandou (400), não do armazém. Um envio recusado a
    // meio deixa o corpo por ler, e não se espera por ele.
    if (f.estado.erro instanceof Falha) throw f.estado.erro;
    throw e;
  }
  await aPassar;

  const doc = mensagem.document ?? mensagem.audio;
  if (!doc?.file_id) { await tirar(env, [mensagem.message_id]).catch(() => {}); throw new Falha(502, 'armazem'); }
  return { ficheiro: doc.file_id, capa: capa ? (doc.thumbnail ?? doc.thumb)?.file_id ?? null : null, numero: mensagem.message_id };
}

async function lerDoTelegram(env, ficheiro, pedaco) {
  const onde = await aoTelegram(env, 'getFile', comJson({ file_id: ficheiro }));
  if (!onde?.file_path) throw new Falha(502, 'armazem');
  const r = await pedir('armazem', `https://api.telegram.org/file/bot${env.TELEGRAM_TOKEN}/${onde.file_path}`,
    { headers: pedaco ? { range: pedaco } : {} });
  if (r.status !== 200 && r.status !== 206) throw new Falha(502, 'armazem');
  return r;
}

async function descarregar(pedido, env, id, soACapa) {
  const linha = await linhaDaConta(pedido, env, id);
  const ficheiro = soACapa ? linha.tg_capa_id : linha.tg_file_id;
  if (!ficheiro) throw new Falha(404, soACapa ? 'sem-capa' : 'por-enviar');
  const pedaco = soACapa ? null : pedido.headers.get('range');
  const r = env.FICHEIROS ? await lerDoR2(env, ficheiro, pedaco, soACapa ? null : linha.bytes) : await lerDoTelegram(env, ficheiro, pedaco);
  // Só estes cabeçalhos: os outros são do armazém, e não são da conta de ninguém.
  const cabecalhos = { 'content-type': soACapa ? 'image/jpeg' : TIPOS[linha.extensao], 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
  for (const c of ['content-length', 'content-range', 'accept-ranges']) { const v = r.headers.get(c); if (v) cabecalhos[c] = v; }
  return new Response(r.body, { status: r.status, headers: cabecalhos });
}

/** Apaga do armazém o que a base diz que já não é de ninguém: até 100 de cada vez, num pedido. */
export async function limpar(env) {
  const fila = await comoServidor(env, 'ficheiros_a_apagar?select=tg_message_id&order=pedido_em&limit=100');
  const ids = (fila ?? []).map((l) => l.tg_message_id).filter(Number.isInteger);
  if (!ids.length) return 0;
  await tirar(env, ids);
  await comoServidor(env, `ficheiros_a_apagar?tg_message_id=in.(${ids.join(',')})`, { method: 'DELETE' });
  return ids.length;
}

async function apagar(pedido, env, id, contexto) {
  const havia = await comoAConta(pedido, env, 'rpc/apagar_ficheiro', { method: 'POST', body: JSON.stringify({ p_id: id }) });
  // A música já saiu da conta; o ficheiro sai a seguir, e se falhar vai na limpeza do dia.
  if (havia === true) contexto.waitUntil(limpar(env).catch(() => {}));
  return json({ ok: true, havia: havia === true });
}

export default {
  async fetch(pedido, env, contexto) {
    try {
      const rota = ROTA.exec(new URL(pedido.url).pathname);
      if (!rota) throw new Falha(404, 'nao-existe');
      const [, id, capa] = rota;
      if (pedido.method === 'GET') return await descarregar(pedido, env, id, !!capa);
      if (!capa && pedido.method === 'POST') return await enviar(pedido, env, id);
      if (!capa && pedido.method === 'DELETE') return await apagar(pedido, env, id, contexto);
      throw new Falha(405, 'metodo');
    } catch (e) {
      if (e instanceof Falha) return json({ erro: e.message }, e.estado, e.cabecalhos);
      return json({ erro: 'interno' }, 500);
    }
  },
  async scheduled(_evento, env, contexto) { contexto.waitUntil(limpar(env).catch(() => {})); },
};
