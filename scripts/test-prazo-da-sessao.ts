/**
 * O "JWT expired" do Social (14/12): com o relógio do aparelho atrasado, a app
 * mandava um token que para o servidor já tinha acabado.
 *
 * Usa o supabase-js a sério, com um servidor a fingir que tem a hora dele e
 * recusa um token fora de prazo. O relógio do aparelho é o `Date.now`.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-prazo-da-sessao.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { criarFetchDoSupabase } from '../src/lib/fetchDoSupabase.ts';
import { comPrazoDaqui, TRAZ_SESSAO } from '../src/lib/prazoDaSessao.ts';

const HORA = 3600;
const URL_BASE = 'https://abcdefghijklmnopqrst.supabase.co';
const verdadeiro = Date.now;
const INICIO = Math.floor(verdadeiro() / 1000) * 1000;

/** Uma hora e meia de uso, com um pedido de 15 em 15 s. Devolve os recusados e as renovações. */
async function usar(desvioS: number, caminho: 'ponte' | 'direto' | 'antes') {
  let noServidor = INICIO;
  Date.now = () => noServidor + desvioS * 1000;
  let n = 0, renovacoes = 0, recusados = 0, aceites = 0;
  const prazos = new Map<string, number>();
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const servidor = async (url: string, cabecalhos: Headers) => {
    if (TRAZ_SESSAO.test(url)) {
      if (url.includes('refresh_token')) renovacoes++;
      const acaba = Math.floor(noServidor / 1000) + HORA;
      const token = `${b64({ alg: 'HS256' })}.${b64({ sub: 'eu', exp: acaba, n: ++n })}.x`;
      prazos.set(token, acaba);
      return { status: 200, corpo: JSON.stringify({ access_token: token, refresh_token: `r${n}`, token_type: 'bearer',
        expires_in: HORA, expires_at: acaba, user: { id: 'eu', aud: 'authenticated' } }) };
    }
    const acaba = prazos.get((cabecalhos.get('authorization') ?? '').replace('Bearer ', '')) ?? 0;
    if (noServidor / 1000 >= acaba) { recusados++; return { status: 401, corpo: JSON.stringify({ code: 'PGRST303', message: 'JWT expired' }) }; }
    aceites++;
    return { status: 200, corpo: '[]' };
  };
  const json = { 'content-type': 'application/json' };
  const base = (async (entrada: any, init: any) => {
    const r = await servidor(String(entrada), new Headers(init?.headers));
    return new Response(r.corpo, { status: r.status, headers: json });
  }) as typeof fetch;
  const ponte = async (p: any) => {
    const r = await servidor(p.url, new Headers(p.headers));
    return { status: r.status, statusText: '', headers: Object.entries(json) as [string, string][], corpo: r.corpo };
  };
  const guardado = new Map<string, string>();
  const cliente = createClient(URL_BASE, 'sb_publishable_x', {
    auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false,
      storage: { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => { guardado.set(k, v); }, removeItem: (k) => { guardado.delete(k); } } },
    global: { fetch: caminho === 'antes' ? base : criarFetchDoSupabase(caminho === 'ponte' ? ponte : undefined, base) },
  });
  const { error } = await cliente.auth.signInWithPassword({ email: 'a@b.pt', password: 'x' });
  assert.equal(error, null);
  let mensagem = '';
  for (let s = 0; s < 5400; s += 15) {
    noServidor = INICIO + s * 1000;
    const r = await cliente.from('shared_items').select('id');
    if (r.error) mensagem = r.error.message;
  }
  return { recusados, aceites, renovacoes, mensagem };
}

try {
  // O que acontecia: 4 minutos de atraso, e o texto do print.
  const antes = await usar(-240, 'antes');
  assert.ok(antes.recusados >= 9, `sem a correção o servidor recusa durante ~2,5 min (${antes.recusados} pedidos)`);
  assert.equal(antes.mensagem, 'JWT expired');

  // Agora, pela casca do PC e pelo fetch do iPhone, com o relógio atrasado, certo e adiantado.
  for (const caminho of ['ponte', 'direto'] as const) {
    for (const desvio of [-3600 * 5, -240, 0, 240, 3600 * 5]) {
      const r = await usar(desvio, caminho);
      assert.equal(r.recusados, 0, `${caminho}, ${desvio} s: nenhum pedido recusado`);
      assert.equal(r.aceites, 360);
      assert.equal(r.renovacoes, 1, `${caminho}, ${desvio} s: uma renovação por hora, e não uma por pedido`);
    }
  }
} finally {
  Date.now = verdadeiro;
}

// O prazo conta-se de quando o pedido saiu: uma resposta demorada não o estica.
const sessao = { access_token: 'a', refresh_token: 'b', expires_in: 3600, expires_at: 1 };
assert.equal(JSON.parse(comPrazoDaqui(JSON.stringify(sessao), 10_000_900)).expires_at, 10_000 + 3600);
// O que não é uma sessão fica igual, letra por letra.
for (const corpo of ['', 'não é json', '{"id":"eu"}', '{ "access_token": "a", "expires_in": 3600 }', 'null']) assert.equal(comPrazoDaqui(corpo, 1), corpo);
assert.ok(TRAZ_SESSAO.test(`${URL_BASE}/auth/v1/token?grant_type=refresh_token`));
for (const u of ['/auth/v1/user', '/auth/v1/logout', '/rest/v1/token', '/auth/v1/health']) assert.ok(!TRAZ_SESSAO.test(URL_BASE + u), u);

// O Social não escreve o texto do servidor, e o erro de uma leitura sai quando a seguinte chega.
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const hub = ler('src/components/SocialHub.tsx'), perfil = ler('src/components/SocialProfileView.tsx');
for (const [nome, s] of [['SocialHub', hub], ['SocialProfileView', perfil]]) assert.doesNotMatch(s, /setError\(e\??\.message/, nome);
assert.match(hub, /const passou=erroDaLeitura;if\(passou\)\{erroDaLeitura='';setError\(antes=>antes===passou\?'':antes\);\}/);

console.log('O prazo da sessão conta-se pelo relógio do aparelho: atrasado, certo ou adiantado, nenhum pedido sai com o token acabado.');
