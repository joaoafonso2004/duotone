/**
 * Menos pedidos repetidos ao Supabase (23/10, os logs: 1,59 GB num ciclo de 1).
 *
 * - Os perfis públicos ficam 30 min em memória (`api/profiles.ts`): cada
 *   atualização do Social pedia outra vez o nome e a fotografia das mesmas
 *   pessoas. Uma mudança num perfil (Realtime) e sair da conta esquecem-nos.
 * - O catálogo das faixas pergunta à tabela partilhada UMA vez por faixa em
 *   cada sessão (`state/catalogoDeFaixas.ts`): as que ficavam por resolver
 *   voltavam todas à tabela a cada leitura da biblioteca.
 *
 * Correr: node scripts/test-menos-pedidos-repetidos.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('typescript');
const { createStore } = require('zustand/vanilla');

let agora = 1_000_000;
const DataFalsa = class extends Date { static now() { return agora; } };
const carregar = (nome, mocks) => {
  const modulo = { exports: {} };
  const ficheiro = path.resolve(__dirname, '..', nome);
  const codigo = ts.transpileModule(fs.readFileSync(ficheiro, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(codigo, { module: modulo, exports: modulo.exports, Date: DataFalsa, console, Promise, Map, Set,
    require: (n) => { if (!(n in mocks)) throw Error(`${nome}: ${n}`); return mocks[n]; } }, { filename: ficheiro });
  return modulo.exports;
};

async function main() {
  // --- os perfis ---
  const pedidos = [];
  const perfis = carregar('src/api/profiles.ts', { '../lib/capaLocal': { capaDaqui: (c) => c ?? null },
    '../lib/supabase': { supabase: { rpc: async (nome, args) => {
      pedidos.push([nome, [...args.p_ids]]);
      return { data: args.p_ids.filter((id) => id !== 'apagado').map((id) => ({ id, name: id, username: id, avatar_url: null })), error: null };
    } } },
    '../lib/frasesDosEstados': { FRASES_DOS_ESTADOS: { perfilMudou: 'Your profile changed on another device. Close and reopen the editor.' } },
  });
  const ids = (lista) => lista.map((p) => p.id).join(',');

  assert.equal(ids(await perfis.getPublicProfiles(['a', 'b', 'a', ''])), 'a,b', 'sem repetidos nem vazios');
  assert.equal(JSON.stringify(pedidos), JSON.stringify([['get_public_profiles', ['a', 'b']]]));
  assert.equal(ids(await perfis.getPublicProfiles(['b', 'c', 'a'])), 'b,c,a', 'pela ordem pedida');
  assert.equal(JSON.stringify(pedidos[1]), JSON.stringify(['get_public_profiles', ['c']]), 'só o que faltava');
  await perfis.getPublicProfiles(['a', 'b', 'c']);
  assert.equal(pedidos.length, 2, 'tudo em memória: nenhum pedido');

  agora += 30 * 60_000;
  await perfis.getPublicProfiles(['a']);
  assert.equal(JSON.stringify(pedidos[2]), JSON.stringify(['get_public_profiles', ['a']]), 'passados 30 min, relê');

  perfis.esquecerPerfisPublicos();
  await perfis.getPublicProfiles(['b']);
  assert.equal(JSON.stringify(pedidos[3]), JSON.stringify(['get_public_profiles', ['b']]), 'depois de esquecer, relê');

  assert.equal(ids(await perfis.getPublicProfiles(['apagado', 'b'])), 'b', 'quem não existe não vem');
  assert.equal(JSON.stringify(pedidos[4]), JSON.stringify(['get_public_profiles', ['apagado']]));
  assert.equal((await perfis.getPublicProfiles([])).length, 0);
  assert.equal(pedidos.length, 5, 'uma lista vazia não pede');

  // E quem os esquece: o Realtime dos perfis e sair da conta.
  const ler = (f) => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
  assert.match(ler('src/state/social.ts'), /table: 'profiles' \}, \(\)=>\{esquecerPerfisPublicos\(\);/);
  assert.match(ler('src/state/auth.ts'), /esquecerPerfisPublicos\(\);\n(?:\s+\/\/[^\n]*\n)*\s+const saiu=await supabase\.auth\.signOut/);

  // --- as músicas de um perfil (14/12): 10 min em memória, partilhadas ---
  const pedidosDeMusicas = [];
  let falhar = false;
  const musicas = carregar('src/api/profiles.ts', { '../lib/capaLocal': { capaDaqui: (c) => c ?? null },
    '../lib/supabase': { supabase: { rpc: async (nome, args) => {
      pedidosDeMusicas.push(`${args.target_user_id}|${args.p_recent}|${args.p_offset}`);
      if (falhar) return { data: null, error: { message: 'rede' } };
      return { data: [{ source: 'youtube', source_id: 'x', title: 't', artist: 'a', play_count: 3, max_played_at: '2026-12-14T10:00:00Z' }], error: null };
    } } },
    '../lib/frasesDosEstados': { FRASES_DOS_ESTADOS: { perfilMudou: '' } },
  });
  const [m1, m2] = await Promise.all([musicas.getSocialProfileTracks('amigo'), musicas.getSocialProfileTracks('amigo')]);
  assert.equal(m1[0].sourceId, 'x');
  assert.equal(m2.length, 1);
  assert.deepEqual(pedidosDeMusicas, ['amigo|false|0'], 'duas leituras ao mesmo tempo: um pedido');
  await musicas.getSocialProfileTracks('amigo', true);
  await musicas.getSocialProfileTracks('amigo', false, 20);
  assert.equal(pedidosDeMusicas.length, 3, 'as recentes e a segunda página são outras chaves');
  await musicas.getSocialProfileTracks('amigo');
  assert.equal(pedidosDeMusicas.length, 3, 'dentro dos 10 min: da memória');
  await musicas.getSocialProfileTracks('amigo', false, 0, { fresco: true });
  assert.equal(pedidosDeMusicas.length, 4, 'o perfil lê sempre fresco');
  agora += 10 * 60_000;
  await musicas.getSocialProfileTracks('amigo');
  assert.equal(pedidosDeMusicas.length, 5, 'passados 10 min, relê');
  falhar = true;
  await assert.rejects(musicas.getSocialProfileTracks('outro'));
  falhar = false;
  assert.equal((await musicas.getSocialProfileTracks('outro')).length, 1, 'uma falha não fica guardada');
  assert.equal(pedidosDeMusicas.length, 7);
  musicas.esquecerPerfisPublicos();
  await musicas.getSocialProfileTracks('outro');
  assert.equal(pedidosDeMusicas.length, 8, 'sair da conta esquece as músicas');
  assert.match(ler('src/api/profileSections.ts'), /getSocialProfileTracks\(userId,false,0,\{fresco:true\}\)/);
  assert.match(ler('src/state/ouvidasDosAmigos.ts'), /getSocialProfileTracks\(a\.friendId, true, 0, \{ fresco: forcar \}\)/);

  // --- o catálogo ---
  const lidas = [];
  const catalogo = carregar('src/state/catalogoDeFaixas.ts', {
    react: { useEffect: () => {}, useMemo: (f) => f() },
    zustand: { create: (f) => createStore(f) },
    '../api/catalogo': { resolverFaixa: async () => null },
    '../api/catalogoDeFaixas': {
      chaveDoCatalogo: (s, id) => `${s}:${id}`,
      lerCatalogoDeFaixas: async (faixas) => { lidas.push(faixas.map((f) => f.sourceId)); return new Map(); },
      guardarNoCatalogo: async () => {}, marcarSemEdicao: async () => {},
    },
    '../lib/artistName': {
      displayArtist: (t) => t.artist, chaveDeArtista: (n) => String(n).toLowerCase(),
      nomesDeConfianca: () => new Set(), tituloDaFaixa: (t) => t.title, nomeDeFonteFiavel: () => null,
    },
    '../lib/catalogoDaFaixa': { achadoServe: () => true, artistasCompativeis: () => true },
  });
  const faixa = (id) => ({ source: 'youtube', sourceId: id, title: id, artist: 'X', durationSeconds: 200 });
  const biblioteca = Array.from({ length: 30 }, (_, i) => faixa(`f${i}`));
  await catalogo.garantirCatalogo(biblioteca);
  assert.equal(lidas.length, 1);
  assert.equal(lidas[0].length, 30, 'a primeira leitura pergunta pelas 30');
  await catalogo.garantirCatalogo(biblioteca);
  assert.equal(lidas.length, 1, 'a segunda não volta à tabela (eram 18 por resolver, perguntadas outra vez)');
  await catalogo.garantirCatalogo([...biblioteca, faixa('nova')]);
  assert.equal(JSON.stringify(lidas[1]), JSON.stringify(['nova']), 'uma faixa nova pergunta-se, só ela');

  // --- sem o Realtime (o relatório de um PC: 62 releituras da inbox por hora) ---
  const inbox = carregar('src/lib/recuperacaoDaInbox.ts', {});
  const momento = (o) => ({ aoVivo: false, visivel: true, podeLer: true, tiques: 0, ...o });
  assert.equal(inbox.deveRelerAInbox(momento({ tiques: 4 })), true, 'à vista e sem canal: de minuto a minuto');
  assert.equal(inbox.deveRelerAInbox(momento({ visivel: false, tiques: 4 })), false, 'escondida: não de minuto a minuto');
  assert.equal(inbox.deveRelerAInbox(momento({ visivel: false, tiques: 20 })), true, 'escondida e sem canal: de 5 em 5 min');
  assert.equal(inbox.deveRelerAInbox(momento({ aoVivo: true, visivel: false, tiques: 999 })), false, 'com o canal e escondida, nunca');
  assert.match(ler('src/lib/connectSync.ts'), /intervaloComAppVisivel\(\(\) => \{ if \(!aoVivo\) varrer\(\); \}, 60_000\)/, 'o Connect sem canal, de minuto a minuto');

  // O batimento do Realtime num worker no PC, e o relatório diz como ele está.
  const cliente = ler('src/lib/supabase.ts');
  assert.match(cliente, /worker: typeof window !== 'undefined' && Platform\.OS === 'web' && typeof \(globalThis as any\)\.Worker === 'function',/);
  assert.match(cliente, /heartbeatCallback: \(estado: string\) => \{\n\s+if \(estado === 'timeout' \|\| estado === 'disconnected' \|\| estado === 'error'\) registarQuedaDoRealtime\(\);/);
  const contador = carregar('src/lib/pedidosAoSupabase.ts', {});
  contador.definirEstadoDoRealtime(() => 'connected, 5/5 channels joined');
  contador.registarQuedaDoRealtime(agora - 2 * 60 * 60_000);
  contador.registarQuedaDoRealtime(agora - 60_000);
  assert.match(contador.textoDoSupabase(agora), /realtime: connected, 5\/5 channels joined \| drops: 1 last hour, 2 in 24 h/);

  console.log('Menos pedidos repetidos: os perfis em memória 30 min, o catálogo uma vez por faixa, a inbox e o Connect sem canal, e o Realtime no relatório passaram.');
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
