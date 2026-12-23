/**
 * O servidor dos ficheiros de cada conta ("Your files", 23/12): um Cloudflare Worker
 * entre a app e o armazém (um canal privado de um bot do Telegram, a escolha do João a
 * 19/12). Quem usa a app não o vê, e a app nunca recebe o token.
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
 * Segredos (`wrangler secret put`): TELEGRAM_TOKEN, TELEGRAM_CANAL, SUPABASE_URL,
 * SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY. Testes: `scripts/test-servidor-dos-ficheiros.mjs`.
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

async function enviar(pedido, env, id) {
  const total = Number(pedido.headers.get('content-length')), capa = Number(pedido.headers.get('x-capa') ?? 0);
  if (!pedido.body || !Number.isInteger(total) || total < 1) throw new Falha(411, 'sem-tamanho');
  if (!Number.isInteger(capa) || capa < 0 || capa > MAXIMO_DA_CAPA) throw new Falha(400, 'capa');
  if (total - capa > MAXIMO_DE_BYTES) throw new Falha(413, 'grande');
  const linha = await linhaDaConta(pedido, env, id);
  // O outro aparelho já a tinha enviado, ou a resposta anterior perdeu-se.
  if (linha.tg_file_id) return json({ ok: true, ja: true });
  if (total - capa !== linha.bytes) throw new Falha(400, 'tamanho');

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

  const apagar = () => aoTelegram(env, 'deleteMessage', comJson({ chat_id: env.TELEGRAM_CANAL, message_id: mensagem.message_id })).catch(() => {});
  const doc = mensagem.document ?? mensagem.audio;
  if (!doc?.file_id) { await apagar(); throw new Falha(502, 'armazem'); }
  let escritas;
  try {
    escritas = await comoServidor(env, `ficheiros_locais?id=eq.${id}&user_id=eq.${linha.user_id}&tg_file_id=is.null&select=id`, {
      method: 'PATCH', headers: { prefer: 'return=representation' },
      body: JSON.stringify({
        tg_file_id: doc.file_id, tg_message_id: mensagem.message_id, enviado_em: new Date().toISOString(),
        tg_capa_id: capa ? (doc.thumbnail ?? doc.thumb)?.file_id ?? null : null,
      }),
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

async function descarregar(pedido, env, id, soACapa) {
  const linha = await linhaDaConta(pedido, env, id);
  const ficheiro = soACapa ? linha.tg_capa_id : linha.tg_file_id;
  if (!ficheiro) throw new Falha(404, soACapa ? 'sem-capa' : 'por-enviar');
  const onde = await aoTelegram(env, 'getFile', comJson({ file_id: ficheiro }));
  if (!onde?.file_path) throw new Falha(502, 'armazem');
  const pedaco = soACapa ? null : pedido.headers.get('range');
  const r = await pedir('armazem', `https://api.telegram.org/file/bot${env.TELEGRAM_TOKEN}/${onde.file_path}`,
    { headers: pedaco ? { range: pedaco } : {} });
  if (r.status !== 200 && r.status !== 206) throw new Falha(502, 'armazem');
  // Só estes cabeçalhos: os outros são do armazém, e não são da conta de ninguém.
  const cabecalhos = { 'content-type': soACapa ? 'image/jpeg' : TIPOS[linha.extensao], 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
  for (const c of ['content-length', 'content-range', 'accept-ranges']) { const v = r.headers.get(c); if (v) cabecalhos[c] = v; }
  return new Response(r.body, { status: r.status, headers: cabecalhos });
}

/** Apaga do canal o que a base diz que já não é de ninguém: até 100 de cada vez, num pedido. */
export async function limpar(env) {
  const fila = await comoServidor(env, 'ficheiros_a_apagar?select=tg_message_id&order=pedido_em&limit=100');
  const ids = (fila ?? []).map((l) => l.tg_message_id).filter(Number.isInteger);
  if (!ids.length) return 0;
  await aoTelegram(env, 'deleteMessages', comJson({ chat_id: env.TELEGRAM_CANAL, message_ids: ids }));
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
