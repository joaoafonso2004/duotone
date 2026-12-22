// O link da Live Activity abre o leitor (8/12) e quem o trata; voltar à app pelo ícone
// não o abre (22/12). lib/leitorAoVoltar.ts.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { eLinkDoLeitor, LINK_DO_LEITOR } from '../src/lib/leitorAoVoltar.ts';
import { eLinkDeControlo } from '../src/lib/atalhosDoIcone.ts';

const ler = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}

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
caso('voltar à app fica onde se estava: ninguém abre o leitor pelo AppState (22/12)', () => {
  assert.ok(!existsSync('src/hooks/useLeitorAoVoltar.ts'));
  const nav = ler('src/navigation/RootNavigator.tsx');
  assert.match(nav, /useAtalhosDoIcone\(session\?\.user\.id \?\? null\);/);
  assert.doesNotMatch(nav, /setExpanded\(true\)|LeitorAoVoltar/);
});

console.log(falhas ? `\n${falhas} falharam` : '\nO leitor ao voltar à app: passou.');
if (falhas) process.exitCode = 1;
