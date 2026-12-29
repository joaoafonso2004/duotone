/**
 * A app sem internet (10/11, feedback de um utilizador no comboio: o perfil, a
 * Home e o Social desapareciam, e a mensagem a meio de escrever perdeu-se).
 *
 * A causa: perder a rede corria a mesma limpeza que sair da conta. Agora o que é
 * da conta só se limpa ao trocar de conta, os ecrãs não se escondem, e o perfil,
 * o Social, as conversas e a Home ficam também no aparelho.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-duplos.mjs scripts/test-sem-rede.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ultimasMensagens } from '../src/lib/copiaDasConversas.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = ler('App.tsx');

console.log('\nperder a rede não é sair da conta');
caso('o Social, as cópias do perfil e a Home só se limpam ao trocar de conta', () => {
  const daConta = app.slice(app.indexOf('    if (!userId) return;\n    void hidratarPerfilProprio(userId);'));
  assert.match(daConta, /const pararSocial = iniciarSocial\(userId\);\n\s+return \(\) => \{\n\s+pararSocial\(\);\n\s+limparCachePerfil\(\);/);
  assert.match(daConta, /^[\s\S]*?\}, \[userId\]\);/, 'o efeito depende só da conta');
  const daRede = app.slice(app.indexOf('    if (!userId||offline) return;\n    const pararPresenca'), app.indexOf('  }, [userId,offline]);'));
  for (const nao of ['iniciarSocial', 'limparCachePerfil', 'limparPerfisPublicos', 'esquecerCapasAquecidas']) {
    assert.ok(!daRede.includes(nao), `${nao} não corre ao perder a rede`);
  }
  assert.match(app, /const pararCopia = iniciarCopiaDaHome\(userId\);\n[\s\S]{0,120}const pararAprender = iniciarAprenderComAHome\(userId\);\n[\s\S]{0,120}const pararVistas = iniciarVistasDoDescobrir\(userId\);\n[\s\S]{0,120}const pararContador = iniciarContadorDasSeccoes\(userId\);\n\s+return \(\) => \{pararCopia\(\);pararAprender\(\);pararVistas\(\);pararContador\(\);useRecomendacoes\.getState\(\)\.limpar\(\);useMisturaDoDia\.getState\(\)\.limpar\(\);\};\n\s+\}, \[userId\]\);/);
});
caso('ao voltar a rede o Social relê', () => {
  assert.match(app, /if \(!estavaSemRede\.current \|\| !userId\) return;\n\s+estavaSemRede\.current = false;\n\s+void useSocial\.getState\(\)\.refresh\(\);/);
});

console.log('\nos ecrãs ficam, com a faixa');
caso('a Home, o perfil e o Social já não se escondem sem rede', () => {
  const nav = ler('src/navigation/RootNavigator.tsx');
  for (const velho of ['OnlineSearch', 'OnlineProfile', 'OnlineSocial', 'OnlineFriendProfile']) assert.ok(!nav.includes(velho), velho);
  assert.match(nav, /pilhaDoSeparador\('Search', SearchScreen\)/);
  assert.match(nav, /<FaixaSemRede \/>/);
});
caso('a faixa diz "No internet connection", só com sessão, e não apanha toques', () => {
  const f = ler('src/components/FaixaSemRede.tsx');
  assert.match(f, /if \(!offline \|\| !comSessao\) return null;/);
  assert.match(f, /pointerEvents="none"/);
  assert.match(f, />No internet connection</);
});
caso('sem rede, uma leitura falhada não é um erro no ecrã', () => {
  assert.match(ler('src/state/social.ts'), /error: useConnectivity\.getState\(\)\.offline \? null : "Couldn't refresh Social/);
  assert.match(ler('src/components/SocialHub.tsx'), /if\(active&&!useConnectivity\.getState\(\)\.offline\)setError/);
  assert.match(ler('src/components/SocialProfileView.tsx'), /if\(id===request\.current&&!useConnectivity\.getState\(\)\.offline\)setError/);
});

console.log('\no que fica no aparelho');
caso('o próprio perfil: guardado a cada leitura boa, lido ao arrancar, apagado ao sair da conta', () => {
  const c = ler('src/lib/cachePerfil.ts');
  assert.match(c, /if \(userId !== proprio\) return;/, 'só o próprio');
  assert.match(c, /cache\.set\(userId, dados\);\n\s+guardarNoAparelho\(userId, dados\);/);
  assert.match(c, /if \(!texto \|\| cache\.has\(userId\) \|\| proprio !== userId\) return;/, 'a leitura da rede ganha à cópia');
  assert.match(c, /if \(proprio\) AsyncStorage\.removeItem\(COPIA\(proprio\)\)/);
});
caso('o Social: a lista entra só se estiver vazia, e sai com a conta', () => {
  const s = ler('src/state/social.ts');
  assert.match(s, /if \(s\.friends\.length \|\| s\.groups\.length \|\| Object\.keys\(s\.conversationPreviews\)\.length\) return;/);
  assert.match(s, /a\.removeItem\(COPIA_DO_SOCIAL\(userId\)\)/);
});
caso('as conversas: as últimas 60, pela ordem, e a mensagem por enviar não se perde', () => {
  const m = (id: string, em: string) => ({ id, createdAt: em }) as any;
  const lista = Array.from({ length: 70 }, (_, i) => m(`m${i}`, new Date(Date.UTC(2026, 10, 10, 0, i)).toISOString()));
  const ultimas = ultimasMensagens([...lista].reverse());
  assert.equal(ultimas.length, 60);
  assert.equal(ultimas[0]!.id, 'm10');
  assert.equal(ultimas.at(-1)!.id, 'm69');
  const hub = ler('src/components/SocialHub.tsx');
  assert.match(hub, /setMessages\(daMemoria\?\?\[\]\);setHasOlder\(false\);setChatLoading\(!daMemoria\);/);
  assert.match(hub, /if\(myId\)\{guardarCopiaDaConversa\(myId,key,rows\);/);
  // O rascunho vive no `drafts` do Social, que só se limpa ao trocar de conta.
  assert.match(ler('src/state/social.ts'), /conversation:null,drafts:\{\} \}\);\n\s+\/\/ A cópia do aparelho entra já/);
});
caso('a Home: a cópia entra sem mexer no estado, para a rede a substituir', () => {
  const r = ler('src/state/recomendacoes.ts');
  const copia = r.slice(r.indexOf('export function iniciarCopiaDaHome'));
  assert.doesNotMatch(copia, /estado: 'pronto'/);
  // Com a rede já a carregar também (8/12): só ficava com o estado 'vazio', e a Home
  // pede as prateleiras ao montar, antes de a leitura acabar.
  assert.doesNotMatch(copia, /estado !== 'vazio'/);
  assert.match(copia, /if \(!vivo \|\| !texto \|\| atual !== geracao\) return;/);
  // O que a rede já trouxe ganha à cópia; as misturas só se ainda não há.
  assert.match(copia, /if \(rawShelves\[nome\] === undefined && Array\.isArray\(c\[nome\]\)\)/);
  assert.match(copia, /const misturasDaCopia = !useRecomendacoes\.getState\(\)\.misturasProntas/);
});
caso('o New to you (os Rare finds) sai do monte do aparelho: outro lote a cada abertura da app e a refrescar', () => {
  const r = ler('src/state/recomendacoes.ts');
  // O carregar espera pela cópia; o lote sai do monte sem rede, e a rede só enche o monte.
  assert.match(r, /copiaLida\.then\(podarOMonte\)\.then\(\(\) => \{\n\s+if \(atual !== geracao\) return;\n\s+const lote = loteDoMonte\(forcar\);/);
  // 10/12, o João: "sempre que reinicio a app, volta o mesmo ... ao new to you". Era um por dia.
  assert.match(r, /if \(!forcar && monte\.sessaoDoLote === INICIO_DA_SESSAO && monte\.diaDoLote === hoje && monte\.lote\.length\)/, 'o mesmo lote enquanto a app está aberta');
  assert.match(r, /sessaoDoLote: INICIO_DA_SESSAO,/);
  // O lote da abertura sai já ao ler a cópia (sem trocar à vista depois), e guarda-se logo.
  assert.match(r, /if \(rawShelves\.nuncaLancado === undefined && monte\.faixas\.length\) \{\n\s+rawShelves\.nuncaLancado = loteDoMonte\(false\);\n\s+entrou = true;\n\s+guardarDepois\(500\);/);
  assert.match(r, /sessaoDoLote: typeof m\.sessaoDoLote === 'number' \? m\.sessaoDoLote : -1,/);
  assert.match(r, /void encherOMonte\(lib, atual\)/, 'a rede não segura a página nem o refrescar');
  assert.match(r, /copiaLida = \(async \(\) => \{/);
  assert.match(r, /if \(!monte\.faixas\.length\) monte = monteDaCopia\(c\);/);
  assert.match(r, /if \(monte\.faixas\.length\) copia\.monteDosRaros = monte;/);
  // O refrescar a meio de uma carga passa já ao lote seguinte.
  assert.match(r, /if \(emCurso\) \{\n\s+if \(forcar\) \{ voltasDeRefresco\+\+; rodarONovoParaTi\(\); \}\n\s+return emCurso;/);
  // Trocar de conta esquece-o.
  assert.match(r, /emCurso = null;\n\s+monte = MONTE_VAZIO;/);
  // Uma prateleira que não chegou com a carga acabada não fica em "Still loading…".
  assert.match(ler('src/components/PrateleirasDaHome.tsx'), /const acabou = useRecomendacoes\(\(e\) => !data\.length && e\.estado === 'pronto'\);[\s\S]*if \(\(chegou \|\| acabou\) && data\.length === 0\) return null;/);
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam.`); process.exit(1); }
console.log('\nTodos os casos passaram.');
