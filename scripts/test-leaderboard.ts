/**
 * A leaderboard (25/12): o que se lê do servidor, a frase da faixa do Social, até onde a
 * seda enche, e as regras que o código tem de cumprir (só o driver nativo, sem intervalos,
 * a privacidade nas duas plataformas).
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-leaderboard.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lerLeaderboard, minutosPorExtenso, PERIODOS_DA_LEADERBOARD, quantoEnche, resumoDaLeaderboard } from '../src/lib/leaderboard.ts';
import { podeIrPara } from '../src/lib/destinos.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const pessoa = (id: string, minutos: number, lugar: number) => ({ id, nome: id, foto: null, minutos, lugar });

// --- a resposta do servidor: o que não faz sentido fica de fora
assert.equal(lerLeaderboard('friends', null), null);
assert.equal(lerLeaderboard('friends', { linhas: 'x' }), null);
const lida = lerLeaderboard('friends', { linhas: [pessoa('ana', 70, 1), { ...pessoa('x', 0, 2) }, null, { nome: 'sem id', minutos: 3, lugar: 1 }, { ...pessoa('eu', 60, 2), nome: null }], entrei: true })!;
assert.deepEqual(lida.pessoas.map((p) => [p.id, p.nome, p.minutos]), [['ana', 'ana', 70], ['eu', 'Someone', 60]]);
assert.equal(lida.entrei, true);
const artistas = lerLeaderboard('artists', { linhas: [{ nome: 'ISAK', minutos: 190, mais: { id: 'ana', nome: 'ana', foto: null } }, { nome: ' ', minutos: 9 }, { nome: 'Yeat', minutos: 12, mais: { id: null } }] })!.artistas;
assert.deepEqual(artistas.map((a) => [a.lugar, a.nome, a.mais?.id ?? null]), [[1, 'ISAK', 'ana'], [2, 'Yeat', null]]);

// --- a frase da faixa
const tres = [pessoa('ana', 1312, 1), pessoa('rui', 200, 2), pessoa('eu', 100, 3)];
assert.deepEqual([resumoDaLeaderboard(tres, 'eu')!.titulo, resumoDaLeaderboard(tres, 'eu')!.frase], [`You're #3 this week`, '100 min behind rui'], 'quem está logo à frente, e não o primeiro');
assert.equal(resumoDaLeaderboard(tres, 'ana')!.frase, '1,112 min ahead of rui');
assert.equal(resumoDaLeaderboard([pessoa('eu', 60, 1), pessoa('rui', 60, 1)], 'eu')!.frase, 'Tied with rui');
assert.deepEqual([resumoDaLeaderboard([pessoa('ana', 60, 1)], 'eu')!.titulo, resumoDaLeaderboard([pessoa('ana', 60, 1)], 'eu')!.frase], ['Leaderboard', 'ana is first this week']);
assert.equal(resumoDaLeaderboard([pessoa('eu', 60, 1)], 'eu'), null, 'uma pessoa só não é uma leaderboard');
assert.equal(resumoDaLeaderboard([], 'eu'), null);

// --- a seda
assert.equal(quantoEnche(100, 100), 1);
assert.equal(quantoEnche(50, 100), 0.7);
assert.equal(quantoEnche(1, 0), 0.4, 'sem maior não há divisão por zero');
assert.equal(minutosPorExtenso(1312), '≈ 1,312 min');
assert.deepEqual(PERIODOS_DA_LEADERBOARD.map((p) => p.id), ['week', 'month', 'all']);

// --- o sítio dela
assert.equal(podeIrPara('ios', 'leaderboard'), true);
assert.equal(podeIrPara('pc', 'leaderboard'), false, 'o PC não tem a página');

const faixa = ler('src/components/FaixaDaLeaderboard.tsx');
assert.doesNotMatch(faixa, /useNativeDriver: false|Animated\.loop|setInterval/);
assert.match(faixa, /if \(reduzido\) \{ v\.setValue\(enche\); return; \}/, 'com o Reduce Motion a seda já está cheia');
assert.match(faixa, /pedirFluidez\(/);
assert.match(faixa, /if \(!aVista \|\| !eu\) return;/, 'só se pergunta com o Social à frente');
assert.match(faixa, /useSemSalto\(!!resumo\);\n\s+if \(!resumo\) return null;/);
assert.doesNotMatch(ler('src/api/leaderboard.ts') + ler('src/screens/LeaderboardScreen.tsx'), /setInterval|\.channel\(/);
assert.match(ler('src/components/SocialOverview.tsx'), /\{!query \? <LeaderboardNoSocial/, 'a pesquisar, só as conversas');

// --- a privacidade: as mesmas duas escolhas no iPhone e no PC, e gravam com o Save
for (const f of ['src/components/ProfileEditor.tsx', 'src/components/ProfileEditor.web.tsx']) {
  const c = ler(f);
  assert.match(c, /Show me to friends on the leaderboard/, f);
  assert.match(c, /Show me to everyone on the leaderboard/, f);
}
assert.match(ler('src/hooks/useEditorDoPerfil.ts'), /await escolhaNaLeaderboard\(leaderboard\)/);
assert.match(ler('src/hooks/useEditorDoPerfil.ts'), /if\(!v\)setLeaderboard\(l=>l&&\{\.\.\.l,todos:false\}\)/, 'esconder os números tira de Everyone, à vista');
assert.match(ler('src/screens/LeaderboardScreen.tsx'), /You're hidden from this list/, 'quem saiu pode voltar');
console.log('A leaderboard: as contas, a frase, a seda e a privacidade.');
