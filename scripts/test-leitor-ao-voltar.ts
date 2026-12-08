// Tocar na ilha abre o leitor (8/12): lib/leitorAoVoltar.ts, o hook no RootNavigator,
// o link da Live Activity e quem o trata.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarVoltaDoSegundoPlano, eLinkDoLeitor, LINK_DO_LEITOR } from '../src/lib/leitorAoVoltar.ts';
import { eLinkDeControlo } from '../src/lib/atalhosDoIcone.ts';

const ler = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const aTocar = { temMusica: true, aTocar: true, aberto: false };

caso('voltar do segundo plano com uma música a tocar abre o leitor (a ilha, o ecrã bloqueado, o ícone)', () => {
  const v = criarVoltaDoSegundoPlano();
  assert.equal(v('inactive', aTocar), false);
  assert.equal(v('background', aTocar), false);
  assert.equal(v('inactive', aTocar), false, 'pelo meio pode ficar inativa');
  assert.equal(v('active', aTocar), true);
  assert.equal(v('active', aTocar), false, 'só uma vez por volta');
});
caso('não abre pelo Centro de Controlo nem pelo Face ID, nem no arranque', () => {
  const v = criarVoltaDoSegundoPlano();
  assert.equal(v('active', aTocar), false, 'o arranque não é uma volta');
  assert.equal(v('inactive', aTocar), false);
  assert.equal(v('active', aTocar), false, 'inativa e ativa outra vez: o Centro de Controlo');
});
caso('não abre em pausa, sem música, nem com o leitor já aberto', () => {
  for (const leitor of [{ ...aTocar, aTocar: false }, { ...aTocar, temMusica: false }, { ...aTocar, aberto: true }]) {
    const v = criarVoltaDoSegundoPlano();
    v('background', leitor);
    assert.equal(v('active', leitor), false, JSON.stringify(leitor));
  }
});
caso('a Live Activity abre o leitor pelo link, que a navegação deixa passar', () => {
  assert.equal(LINK_DO_LEITOR, 'duotone://controlo/leitor');
  assert.ok(eLinkDoLeitor(LINK_DO_LEITOR) && eLinkDoLeitor(' duotone://controlo/leitor/?x=1 '));
  assert.ok(!eLinkDoLeitor('duotone://') && !eLinkDoLeitor('duotone://controlo/continuar') && !eLinkDoLeitor(null));
  assert.ok(eLinkDeControlo(LINK_DO_LEITOR), 'pelo filtro dos controlos: a navegação não procura um ecrã');
  const swift = ler('targets/controlos/AtividadeDoDuotone.swift');
  assert.equal(swift.match(/\.widgetURL\(URL\(string: "duotone:\/\/controlo\/leitor"\)\)/g)?.length, 2, 'o cartão e a ilha');
  assert.doesNotMatch(swift, /\.widgetURL\(URL\(string: "duotone:\/\/"\)\)/);
  const hook = ler('src/hooks/useAtalhosDoIcone.ts');
  assert.equal(hook.match(/if \(eLinkDoLeitor\(url\)\) abrirLeitorDoLink\(\);/g)?.length, 2, 'no arranque e com a app aberta');
  assert.match(hook, /if \(p\.current\) \{ if \(!p\.expanded\) p\.setExpanded\(true\); return; \}/);
});
caso('o hook vigia o AppState no iPhone e está ligado no RootNavigator', () => {
  const hook = ler('src/hooks/useLeitorAoVoltar.ts');
  assert.match(hook, /if \(Platform\.OS === 'web'\) return;/);
  assert.match(hook, /if \(voltou\(estado, \{ temMusica: !!p\.current, aTocar: p\.isPlaying, aberto: p\.expanded \}\)\) p\.setExpanded\(true\);/);
  assert.match(ler('src/navigation/RootNavigator.tsx'), /useAtalhosDoIcone\(session\?\.user\.id \?\? null\);\n\s+\/\/ .*\n\s+useLeitorAoVoltar\(\);/);
});

console.log(falhas ? `\n${falhas} falharam` : '\nTocar na ilha abre o leitor: passou.');
process.exit(falhas ? 1 : 0);
