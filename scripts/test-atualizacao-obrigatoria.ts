/**
 * Atualização obrigatória (11/11). Com a app pública, uma versão antiga pode
 * ficar instalada para sempre: o aviso tinha "Not now". Agora uma linha nas notas
 * da versão (o texto da release no GitHub, que o portfólio copia para o
 * `versions.json`) torna-a obrigatória para quem estiver abaixo:
 *
 *     Minimum version: 5.8.7
 *
 * E a versão vai num cabeçalho dos pedidos à API, para um dia o Supabase poder
 * deixar de servir as que não o mandam.
 *
 * O `checkForUpdate` verdadeiro corre numa vm, com o `versions.json` e o disco falsos.
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-atualizacao-obrigatoria.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CABECALHO_DA_VERSAO, criarFetchDoSupabase, definirAparelhoDosPedidos, definirVersaoDosPedidos } from '../src/lib/fetchDoSupabase.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ler = (f: string) => readFileSync(path.join(raiz, f), 'utf8').replace(/\r\n/g, '\n');

let falhas = 0;
async function caso(nome: string, fn: () => void | Promise<void>): Promise<void> {
  try { await fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}

/** O `lib/updates.ts` verdadeiro, com a versão instalada, o `versions.json` e o disco dados. */
function updates(instalada: string, ios: { version: string; notes: string; install?: string; asset?: object; publishedAt?: string } | null, disco = new Map<string, string>()) {
  const versions = { apps: { duotone: { ios: ios && { tag: `ios-v${ios.version}`, asset: { name: 'Duotone.ipa', size: 1, url: 'x' }, install: 'x', ...ios } } } };
  const stubs: Record<string, unknown> = {
    'react-native': { Platform: { OS: 'ios' } },
    './buildInfo': { APP_VERSION: instalada },
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      getItem: async (k: string) => disco.get(k) ?? null, setItem: async (k: string, v: string) => { disco.set(k, v); },
    } },
  };
  const codigo = ts.transpileModule(ler('src/lib/updates.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} as any };
  vm.runInNewContext(codigo, {
    module, exports: module.exports, require: (p: string) => { if (p in stubs) return stubs[p]; throw Error(`import inesperado: ${p}`); },
    fetch: async () => ({ ok: true, json: async () => versions }), AbortController, setTimeout, clearTimeout,
  });
  return { m: module.exports, disco };
}

console.log('\na versão mínima nas notas');
{
  const { m } = updates('5.8.6', null);
  await caso('lê a linha, em inglês ou em português, com ou sem v e marcador', () => {
    assert.equal(m.versaoMinimaDasNotas('- Fix\nMinimum version: 5.8.7\n- Outra'), '5.8.7');
    assert.equal(m.versaoMinimaDasNotas('- minimum version:  v5.9'), '5.9');
    assert.equal(m.versaoMinimaDasNotas('Versão mínima: 6.0.0'), '6.0.0');
    assert.equal(m.versaoMinimaDasNotas('- Melhor: a versão mínima do iOS é 17'), null, 'uma frase não é a linha');
    assert.equal(m.versaoMinimaDasNotas(''), null);
  });
  await caso('a linha não aparece nas notas mostradas', () => {
    assert.equal(m.notasSemMinima('- Fix\nMinimum version: 5.8.7\n- Outra'), '- Fix\n- Outra');
  });
}

console.log('\no aviso');
await caso('abaixo da mínima é obrigatória, mesmo depois de um "Not now" a essa versão', async () => {
  const disco = new Map([['update:dismissed:ios', '5.8.7']]);
  const { m } = updates('5.8.6', { version: '5.8.7', notes: '- Menos pedidos\nMinimum version: 5.8.7' }, disco);
  const info = await m.checkForUpdate();
  assert.equal(info?.obrigatoria, true);
  assert.equal(info?.notes, '- Menos pedidos');
});
await caso('sem a linha é o aviso de sempre, e o "Not now" cala-o', async () => {
  const { m } = updates('5.8.6', { version: '5.8.7', notes: '- Menos pedidos' }, new Map([['update:dismissed:ios', '5.8.7']]));
  assert.equal(await m.checkForUpdate(), null);
  const semDispensa = await updates('5.8.6', { version: '5.8.7', notes: '- Menos pedidos' }).m.checkForUpdate();
  assert.equal(semDispensa?.obrigatoria, false);
});
await caso('já na mínima (ou acima), a versão nova é só um aviso', async () => {
  const info = await updates('5.8.7', { version: '5.8.8', notes: 'Minimum version: 5.8.7' }).m.checkForUpdate();
  assert.equal(info?.obrigatoria, false);
});
await caso('sem versão nova não há aviso nenhum, nem com uma mínima acima', async () => {
  assert.equal(await updates('5.8.7', { version: '5.8.7', notes: 'Minimum version: 5.9.0' }).m.checkForUpdate(), null);
});
await caso('obrigatória não se fecha: sem "Not now", sem arrastar, e os passos à vista', () => {
  const folha = ler('src/components/UpdateSheet.tsx');
  assert.match(folha, /const close = \(\) => \{\n    if \(ocupada \|\| update\.obrigatoria\) return;/);
  assert.match(folha, /<BottomSheet visible onClose=\{close\} gestureBlocked=\{update\.obrigatoria\}>/);
  assert.equal((folha.match(/!update\.obrigatoria && <PillButton label="Not now"/g) ?? []).length, 2, 'nem no PC nem no iPhone');
  assert.match(folha, /if \(info\?\.obrigatoria\) setAjuda\(true\);/);
  assert.match(folha, /\{update\.obrigatoria \? 'Update required' : 'New version available'\}/);
  // No PC o aviso cala-se (a atualização é automática), menos a obrigatória.
  assert.match(folha, /if \(ponte\?\.atualizacaoAutomatica && !update\?\.obrigatoria\) return null;/);
});
console.log('\na contagem até obrigar (19/12)');
{
  const { m } = updates('8.8.0', null);
  await caso('a linha com prazo lê-se, e as horas contam desde a publicação', () => {
    const notas = '- X\nMinimum version: 8.9.0 in 5 hours';
    assert.equal(m.versaoMinimaDasNotas(notas), '8.9.0');
    assert.equal(m.versaoMinimaDasNotas('Minimum version: 8.9.0 in 1h'), '8.9.0');
    assert.equal(m.prazoDaMinima(notas, '2026-12-19T20:00:00Z'), Date.parse('2026-12-20T01:00:00Z'));
    assert.equal(m.prazoDaMinima('Minimum version: 8.9.0', '2026-12-19T20:00:00Z'), null, 'sem prazo obriga já');
    assert.equal(m.prazoDaMinima(notas, undefined), null, 'sem data obriga já');
    assert.equal(m.notasSemMinima(notas), '- X', 'a linha com prazo também sai das notas');
  });
}
await caso('antes do prazo: o aviso normal, com a hora a que obriga', async () => {
  const daqui = new Date(Date.now() - 60 * 60_000).toISOString();
  const info = await updates('8.8.0', { version: '8.9.0', notes: 'Minimum version: 8.9.0 in 5 hours', publishedAt: daqui }).m.checkForUpdate();
  assert.equal(info?.obrigatoria, false);
  assert.ok(Math.abs(info!.obrigatoriaEm! - (Date.parse(daqui) + 5 * 60 * 60_000)) < 1000);
  assert.equal(info?.adiada, false);
});
await caso('passado o prazo: obrigatória, como a linha sem prazo', async () => {
  const ha6h = new Date(Date.now() - 6 * 60 * 60_000).toISOString();
  const info = await updates('8.8.0', { version: '8.9.0', notes: 'Minimum version: 8.9.0 in 5 hours', publishedAt: ha6h }).m.checkForUpdate();
  assert.equal(info?.obrigatoria, true);
  assert.equal(info?.obrigatoriaEm, null);
});
await caso('o "Not now" na contagem esconde o aviso, mas guarda o prazo para obrigar', async () => {
  const agora = new Date().toISOString();
  const disco = new Map([['update:dismissed:ios', '8.9.0']]);
  const info = await updates('8.8.0', { version: '8.9.0', notes: 'Minimum version: 8.9.0 in 5 hours', publishedAt: agora }, disco).m.checkForUpdate();
  assert.equal(info?.adiada, true);
  assert.ok(info?.obrigatoriaEm);
});
await caso('já na mínima, o prazo não conta: é só um aviso', async () => {
  const info = await updates('8.9.0', { version: '8.9.1', notes: 'Minimum version: 8.9.0 in 5 hours', publishedAt: new Date().toISOString() }).m.checkForUpdate();
  assert.equal(info?.obrigatoria, false);
  assert.equal(info?.obrigatoriaEm, null);
});
await caso('a folha mostra a contagem, esconde-se no "Not now" e obriga quando o prazo chega', () => {
  const folha = ler('src/components/UpdateSheet.tsx');
  assert.match(folha, /\{!update\.obrigatoria && update\.obrigatoriaEm != null && <ContagemParaObrigar ate=\{update\.obrigatoriaEm\} \/>\}/);
  assert.match(folha, /if \(update\.adiada && !update\.obrigatoria\) return null;/);
  assert.match(folha, /if \(update\.obrigatoriaEm != null\) setUpdate\(\{ \.\.\.update, adiada: true \}\);/);
  assert.match(folha, /\{ \.\.\.u, obrigatoria: true, obrigatoriaEm: null, adiada: false \}/);
  assert.match(folha, /if \(estado === 'active'\) armar\(\);/, 'ao voltar à frente vê o prazo');
  assert.doesNotMatch(folha, /setInterval/);
  const fr = ler('src/i18n/fr.ts');
  assert.ok(fr.includes('"Required in":') && fr.includes('"After that, this version stops working.":'));
});
await caso('a contagem lê-se em horas, minutos e segundos', async () => {
  const { contagemAteObrigar } = await import('../src/lib/avisoDeVersao.ts');
  assert.equal(contagemAteObrigar(5 * 60 * 60_000), '5:00:00');
  assert.equal(contagemAteObrigar(5 * 60 * 60_000 - 1), '5:00:00', 'arredonda para cima: nunca mostra 0 antes de tempo');
  assert.equal(contagemAteObrigar(4 * 3600_000 + 59 * 60_000 + 7_000), '4:59:07');
  assert.equal(contagemAteObrigar(12 * 60_000 + 7_000), '12:07');
  assert.equal(contagemAteObrigar(-5), '0:00');
});
await caso('o build-ios.yml tira o prazo no fim das horas, para as versões que não o leem', () => {
  const wf = ler('.github/workflows/build-ios.yml');
  assert.match(wf, /obrigar-no-prazo:/);
  assert.match(wf, /needs: build\n    if: startsWith\(github\.ref, 'refs\/tags\/ios-v'\)/);
  assert.match(wf, /timeout-minutes: 35\d/);
  assert.match(wf, /run: node scripts\/obrigar-no-prazo\.mjs/);
  // A espera em jobs seguidos (21/12, a 9.1.0 com 10 h; 24/12, a 9.3.1 com 15 h): só o último falha se o prazo não chegou.
  assert.match(wf, /obrigar-no-prazo-2:\n    needs: obrigar-no-prazo\n    if: startsWith\(github\.ref, 'refs\/tags\/ios-v'\)/);
  assert.match(wf, /obrigar-no-prazo-3:\n    needs: obrigar-no-prazo-2\n    if: startsWith\(github\.ref, 'refs\/tags\/ios-v'\)/);
  assert.match(wf.slice(wf.indexOf('  obrigar-no-prazo-3:')), /PLATAFORMA: ios\n          ULTIMO: '1'\n        run: node scripts\/obrigar-no-prazo\.mjs/);
  assert.equal(wf.match(/ULTIMO: '1'/g)?.length, 1, 'um do meio com ULTIMO falhava a espera');
});
await caso('o Windows também tira o prazo no fim das horas (21/12, a 9.1.0)', () => {
  const wf = ler('.github/workflows/release-windows-tauri.yml');
  assert.match(wf, /obrigar-no-prazo:\n    needs: release\n    if: startsWith\(github\.ref, 'refs\/tags\/win-v'\)/);
  assert.match(wf, /obrigar-no-prazo-2:\n    needs: obrigar-no-prazo\n    if: startsWith\(github\.ref, 'refs\/tags\/win-v'\)/);
  assert.match(wf, /obrigar-no-prazo-3:\n    needs: obrigar-no-prazo-2\n    if: startsWith\(github\.ref, 'refs\/tags\/win-v'\)/);
  const jobs = wf.slice(wf.indexOf('  obrigar-no-prazo:'));
  assert.equal(jobs.match(/PLATAFORMA: windows/g)?.length, 3);
  assert.equal(jobs.match(/timeout-minutes: 35\d/g)?.length, 3);
  assert.ok(jobs.indexOf("ULTIMO: '1'") > jobs.indexOf('  obrigar-no-prazo-3:'));
});
await caso('o script lê o prazo como a app, e tira só o prazo', async () => {
  const { horasDoPrazo, tirarPrazo, MAIOR_PRAZO_HORAS } = await import('./obrigar-no-prazo.mjs');
  const notas = 'Better.\r\n\r\nFixed\r\n- X\r\n\r\nMinimum version: 8.9.0 in 5 hours\r\n\r\nFull changelog: https://x';
  assert.equal(horasDoPrazo(notas), 5);
  assert.equal(horasDoPrazo('Minimum version: 8.9.0'), null);
  assert.equal(horasDoPrazo('- in 5 hours we ship'), null);
  const sem = tirarPrazo(notas);
  assert.match(sem, /^Minimum version: 8\.9\.0$/m);
  assert.ok(sem.includes('Full changelog: https://x') && sem.includes('- X'));
  const { m } = updates('8.8.0', null);
  assert.equal(m.versaoMinimaDasNotas(sem), '8.9.0', 'a app antiga e a nova leem a linha reescrita');
  assert.equal(m.prazoDaMinima(sem, '2026-12-19T20:00:00Z'), null, 'e obriga já');
  assert.equal(horasDoPrazo('Minimum version: 8.9.0 in 1h'), m.prazoDaMinima('Minimum version: 8.9.0 in 1h', '1970-01-01T00:00:00Z') / 3600_000);
  assert.ok(MAIOR_PRAZO_HORAS >= 15, 'as 15 h da 9.3.1 cabem');
});
await caso('cada job espera até 5 h 30: o prazo, ou o fim da espera dele', async () => {
  const { ESPERA_POR_JOB_HORAS, JOBS_DA_ESPERA, MAIOR_PRAZO_HORAS, esperarAte } = await import('./obrigar-no-prazo.mjs');
  assert.ok(ESPERA_POR_JOB_HORAS < 6, 'cabe num job do GitHub');
  assert.equal(MAIOR_PRAZO_HORAS, ESPERA_POR_JOB_HORAS * JOBS_DA_ESPERA);
  const h = 3600_000;
  assert.equal(esperarAte(5 * h, 0), 5 * h, 'um prazo curto acaba no primeiro job');
  assert.equal(esperarAte(10 * h, 0), 5.5 * h, 'um de 10 h passa ao segundo');
  assert.equal(esperarAte(10 * h, 5.6 * h), 10 * h, 'e o segundo chega a ele');
  assert.equal(esperarAte(15 * h, 5.6 * h), 11.1 * h, 'um de 15 h passa ao terceiro');
  assert.equal(esperarAte(15 * h, 11.2 * h), 15 * h, 'e o terceiro chega a ele');
});
await caso('volta a ver ao regressar à frente, no máximo de seis em seis horas', () => {
  const folha = ler('src/components/UpdateSheet.tsx');
  assert.match(folha, /const VER_OUTRA_VEZ_MS = 6 \* 60 \* 60_000;/);
  assert.match(folha, /if \(estado !== 'active' \|\| Date\.now\(\) - verificadoEm < VER_OUTRA_VEZ_MS\) return;/);
});

console.log('\no IPA no iPhone (11/11)');
await caso('o link do IPA é o do portfólio, e sem "install" vale o do ficheiro', async () => {
  const ipa = 'https://github.com/joaoafonso2004/duotone/releases/download/ios-v5.9.3/Duotone.ipa';
  const com = await updates('5.9.2', { version: '5.9.3', notes: '', install: ipa }).m.checkForUpdate();
  assert.equal(com?.install, ipa);
  const sem = await updates('5.9.2', { version: '5.9.3', notes: '', install: '', asset: { name: 'Duotone.ipa', size: 1, url: ipa } }).m.checkForUpdate();
  assert.equal(sem?.install, ipa);
});
await caso('o aviso do iPhone descarrega o IPA, e o Sideloadly fica ao lado', () => {
  const folha = ler('src/components/UpdateSheet.tsx');
  assert.match(folha, /void Linking\.openURL\(update\.install\)\.catch\(\(\) => \{\}\);/);
  assert.match(folha, /update\.platform === 'ios' && !!update\.install \? \(/, 'só no iPhone, e só com link');
  assert.match(folha, /<PillButton label="Download IPA" variant="primary" onPress=\{descarregarIpa\} \/>/);
  assert.match(folha, /<PillButton label="Open Sideloadly" variant="ghost" onPress=\{open\} \/>/);
  assert.match(folha, /SideStore or AltStore/, 'os passos dizem onde abrir o ficheiro');
});

console.log('\na versão nos pedidos');
const REST = 'https://abcdefghijabcdefghij.supabase.co/rest/v1/plays?select=*';
const AUTH = 'https://abcdefghijabcdefghij.supabase.co/auth/v1/token';
async function versaoEnviada(url: string, ponte: boolean): Promise<{ janela: string | null; ponte: string | null }> {
  let janela: string | null = null, pelaPonte: string | null = null;
  const base = (async (_e: RequestInfo | URL, init?: RequestInit) => {
    janela = new Headers(init?.headers).get(CABECALHO_DA_VERSAO);
    return new Response('[]', { status: 200 });
  }) as typeof fetch;
  const p = ponte ? async (x: { headers: [string, string][] }) => {
    pelaPonte = new Map(x.headers).get(CABECALHO_DA_VERSAO) ?? null;
    return { status: 200, statusText: 'OK', headers: [] as [string, string][], corpo: '[]' };
  } : undefined;
  await criarFetchDoSupabase(p, base)(url, { method: 'GET' });
  return { janela, ponte: pelaPonte };
}
await caso('vai em cada pedido à API REST (no iPhone), sem precisar do aparelho', async () => {
  definirAparelhoDosPedidos(null);
  definirVersaoDosPedidos('5.8.7', false);
  assert.equal((await versaoEnviada(REST, false)).janela, '5.8.7');
  assert.equal((await versaoEnviada(AUTH, false)).janela, null);
});
await caso('no PC só pela ponte', async () => {
  definirVersaoDosPedidos('5.8.7', true);
  assert.deepEqual(await versaoEnviada(REST, true), { janela: null, ponte: '5.8.7' });
  definirVersaoDosPedidos(null);
});
await caso('a app manda a sua versão desde o arranque', () => {
  assert.match(ler('src/lib/supabase.ts'), /definirVersaoDosPedidos\(APP_VERSION, Platform\.OS === 'web'\);/);
});

console.log('\no canal do Windows vem da casca (22/11)');
/** O `lib/updates.ts` no PC: a Duotone (windows) com a 6.2.0 obrigatória, e a ponte dada. */
function noPc(ponte: Record<string, unknown> | null) {
  const versions = { apps: { duotone: { windows: { version: '6.2.0', notes: 'Minimum version: 6.2.0', tag: 'win-v6.2.0',
    asset: { name: 'Duotone-Setup.exe', size: 1, url: 'x' }, install: 'x' } } } };
  const stubs: Record<string, unknown> = {
    'react-native': { Platform: { OS: 'web' } },
    './buildInfo': { APP_VERSION: '6.1.1' },
    '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem: async () => null, setItem: async () => {} } },
  };
  const codigo = ts.transpileModule(ler('src/lib/updates.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} as any };
  vm.runInNewContext(codigo, {
    module, exports: module.exports, require: (p: string) => { if (p in stubs) return stubs[p]; throw Error('import inesperado: ' + p); },
    window: ponte ? { duotoneDesktop: ponte } : {}, fetch: async () => ({ ok: true, json: async () => versions }), AbortController, setTimeout, clearTimeout,
  });
  return module.exports;
}
await caso('a Duotone (Electron, sem a chave) lê windows e fica obrigada à 6.2.0', async () => {
  const info = await noPc({ atualizacaoAutomatica: true }).checkForUpdate();
  assert.equal(info?.obrigatoria, true);
});
await caso('a Preview lê windowsPreview: sem ela publicada está atual, não presa no "Update required"', async () => {
  assert.equal(await noPc({ canalDasAtualizacoes: 'windowsPreview' }).checkForUpdate(), null);
});
await caso('um marcador por substituir não conta: volta a windows', () => {
  assert.equal(noPc({ canalDasAtualizacoes: '__CANAL_DAS_ATUALIZACOES__' }).entradaDoCanal('windows'), 'windows');
  assert.equal(noPc({ canalDasAtualizacoes: 'windowsPreview' }).entradaDoCanal('ios'), 'ios');
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam.`); process.exit(1); }
console.log('\nTodos os casos passaram.');
