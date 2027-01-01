/**
 * Sair da conta: as duas plataformas têm a porta, e sair leva a música.
 *
 * O PC ficou três semanas sem "Sign out" (3/9 a 27/9): o botão vivia na página
 * de perfil antiga, e quando ela passou a ser o SocialProfileView partilhado
 * sumiu -- sem erro nenhum, porque ninguém o chamava. E "apagar conta" saía sem
 * fechar o leitor, nas duas plataformas: quem entrasse a seguir encontrava a
 * música e a fila de outra pessoa. Só o "Sign out" do iPhone fechava, à mão.
 *
 * Correr: node scripts/test-sair-da-conta.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Sem os \r: no Windows (e no runner da build de Windows) o checkout vem em CRLF.
const ler = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ECRAS = {
  iPhone: 'src/screens/SettingsScreen.tsx',
  PC: 'src/desktop/paginas/SettingsPage.web.tsx',
};

let falhas = 0;
function verificar(nome, fn) {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}: ${e.message}`); }
}

verificar('o signOut fecha o leitor ANTES de a sessão ir', () => {
  const auth = ler('src/state/auth.ts');
  const corpo = auth.slice(auth.indexOf('signOut: async'));
  const fecha = corpo.indexOf('await antesDeSair()');
  const sai = corpo.indexOf('supabase.auth.signOut(');
  assert.ok(fecha > 0, 'o signOut não chama o que tem de parar antes de sair');
  assert.ok(sai > fecha, 'o leitor tem de fechar antes do supabase.auth.signOut');
  // Sem o leitor importado: a test-personalization-offline carrega esta loja sozinha.
  assert.doesNotMatch(auth, /from '\.\/player'/);
  // E quem o liga é o App.tsx, fora de qualquer ecrã.
  const app = ler('App.tsx');
  const registo = app.slice(app.search(/^registarAntesDeSair\(/m));
  const fechaOLeitor = registo.indexOf('usePlayer.getState().close()');
  const desliga = registo.indexOf('desligarListenBrainz()');
  assert.ok(fechaOLeitor > 0 && fechaOLeitor < 300, 'o App.tsx já não fecha o leitor ao sair');
  // O token do ListenBrainz é de quem sai (23/12): quem entrava a seguir mandava as
  // escutas para o perfil de outra pessoa. Depois do leitor, que ainda pode contar uma.
  assert.ok(desliga > fechaOLeitor && desliga < 300, 'sair não desliga o ListenBrainz');
});

for (const [plataforma, ficheiro] of Object.entries(ECRAS)) {
  const ecra = ler(ficheiro);
  verificar(`${plataforma}: as Definições têm Sign out e Reset password`, () => {
    // O iPhone passou à lista agrupada (4/10): a linha leva `rotulo`.
    // Os nomes vivem em lib/rotulosDasDefinicoes.ts desde 5/10 (iguais nos dois lados).
    assert.match(ecra, /(?:label|rotulo)=\{ROTULOS\.sair\}/);
    assert.match(ecra, /ROTULOS\.reporPassword/);
    const rotulos = fs.readFileSync(new URL('../src/lib/rotulosDasDefinicoes.ts', import.meta.url), 'utf8');
    assert.match(rotulos, /sair: 'Sign out'/);
    assert.match(rotulos, /reporPassword: 'Reset password'/);
    assert.match(ecra, /\.signOut\(\)|signOut\(\);/);
  });
  verificar(`${plataforma}: o ecrã não fecha o leitor por conta própria (é o signOut que o faz)`, () => {
    assert.doesNotMatch(ecra, /usePlayer\.getState\(\)\.close\(\)/);
  });
}

verificar('sair é só deste aparelho, e sai mesmo sem o servidor (23/12)', () => {
  const auth = ler('src/state/auth.ts');
  const corpo = auth.slice(auth.indexOf('signOut: async'), auth.indexOf('pedirCodigoDeRecuperacao: async'));
  assert.match(corpo, /signOut\(\{scope:'local'\}\)/);
  assert.doesNotMatch(corpo, /'global'\}/);
  // O supabase-js deixa a sessão guardada se o pedido falhar: a conta voltava ao reabrir.
  assert.match(corpo, /if\(saiu\.error\)await esquecerSessaoGuardada\(\)/);
  assert.match(ler('src/lib/supabase.ts'), /authStorage\.removeItem\(storageKey\)/);
  assert.match(corpo, /setTimeout\(f,LIMITE_DA_LIMPEZA_MS\)/, 'as limpezas no servidor não podem prender o ecrã');
});

verificar('iPhone: a folha de sair fica a carregar até a sessão ir', () => {
  assert.match(ler(ECRAS.iPhone), /loading=\{aSair\}/);
});

verificar('PC: sair pede confirmação, como no iPhone', () => {
  const pc = ler(ECRAS.PC);
  assert.match(pc, /<Dialog open=\{signOutConfirm\} title="Sign out\?"/);
});

if (falhas > 0) {
  console.error(`\n${falhas} teste(s) falharam`);
  process.exit(1);
}
