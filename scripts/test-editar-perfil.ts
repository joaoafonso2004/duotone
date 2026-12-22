// O Edit profile do iPhone no próprio perfil (22/12): o recorte que se vê é o que se grava, e o tecido puxado.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { imageCrop, RACIO_DA_CAPA, RACIO_DO_AVATAR, recorteEmPartes } from '../src/lib/profileImageCrop.ts';
import { larguraDaCapaPuxada, PUXAR_PARA_AJUSTAR, puxarParaAjustar } from '../src/lib/panoDoPerfil.ts';
import { Fisica, Mola } from './swift/pano-referencia.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
const caso = (nome: string, fn: () => void) => {
  try { fn(); console.log(`ok   ${nome}`); } catch (e: any) { falhas++; console.error(`FALHOU ${nome}\n  ${e?.message ?? e}`); }
};
const EDITOR = ler('src/components/ProfileEditor.tsx'), HOOK = ler('src/hooks/useEditorDoPerfil.ts'), PANO = ler('src/components/PanoDoPerfil.tsx');

caso('o recorte desenhado é o mesmo que se corta, a menos de um pixel', () => {
  for (const [w, h] of [[4032, 3024], [3024, 4032], [1200, 800], [1000, 1000], [500, 2000]] as const) {
    for (const racio of [RACIO_DA_CAPA, RACIO_DO_AVATAR]) for (const [x, y, zoom] of [[0.5, 0.5, 1], [0, 1, 1.7], [0.8, 0.2, 2.4]] as const) {
      const c = imageCrop(w, h, racio, x, y, zoom), [cx, cy, pw, ph] = recorteEmPartes(w, h, racio, x, y, zoom);
      const perto = (a: number, b: number) => assert.ok(Math.abs(a - b) <= 1.01, `${w}x${h} ${racio} ${x},${y},${zoom}: ${a} e ${b}`);
      perto(c.width, pw * w); perto(c.height, ph * h); perto(c.originX, (cx - pw / 2) * w); perto(c.originY, (cy - ph / 2) * h);
      assert.ok(cx - pw / 2 > -1e-9 && cx + pw / 2 < 1 + 1e-9 && cy - ph / 2 > -1e-9 && cy + ph / 2 < 1 + 1e-9, 'nunca sai da fotografia');
    }
  }
  assert.deepEqual(recorteEmPartes(0, 0, 1.5), [0.5, 0.5, 1, 1]);
});
caso('o tecido puxado deixa o painel livre em todos os iPhones', () => {
  for (const [w, h, baixo] of [[440, 956, 34], [402, 874, 34], [390, 844, 34], [375, 667, 16], [320, 568, 16]] as const) {
    const painel = 256 + baixo, p = puxarParaAjustar(w, h, painel);
    assert.ok(p >= 0 && p <= PUXAR_PARA_AJUSTAR);
    if (p > 0) assert.ok((391 + p) * (w / 440) <= h - painel, `${w}x${h}`);
  }
  assert.equal(puxarParaAjustar(440, 956, 290), PUXAR_PARA_AJUSTAR);
});
caso('o dedo arrasta a fotografia à escala a que ela está no tecido', () => {
  for (const puxado of [0, 60, PUXAR_PARA_AJUSTAR]) {
    const f = new Fisica(), m = new Mola();
    for (let i = 0; i < 240; i++) { m.passo(1 / 60, puxado); f.s = -m.valor; f.passo(1 / 60); }
    assert.ok(Math.abs(m.valor - puxado) < 0.01, 'a mola pousa onde se pediu');
    assert.ok(Math.abs(larguraDaCapaPuxada(440, puxado) - f.pose(391).alturaDaFoto * 1.5) < 0.6, `${puxado}: ${larguraDaCapaPuxada(440, puxado)} e ${f.pose(391).alturaDaFoto * 1.5}`);
  }
});
caso('abre já desenrolado, no Modal que as folhas conhecem, e fecha antes de se desmontar', () => {
  assert.match(PANO, /TEM_PANO_PARA_EDITAR = TEM_PANO && PANO_QUE_SE_EDITA/, 'um binário antigo mostra a capa parada');
  assert.match(PANO, /\n\s+aberto ativo recorte=\{recorte\} puxado=\{puxado\}/);
  assert.match(EDITOR, /<DentroDeUmModal\.Provider value>/);
  assert.match(EDITOR, /useModalDoRNAberto\(visivel\)/);
  assert.match(EDITOR, /onClose: \(\) => setVisivel\(false\)/, 'gravar apaga a página, não a arranca');
});
caso('arrastar a fotografia não redesenha a página', () => {
  const memo = EDITOR.slice(EDITOR.indexOf('const conteudo = useMemo'), EDITOR.indexOf('const Conteudo: React.ElementType'));
  assert.ok(memo.length > 500);
  assert.ok(!/coverX|coverZoom|avatarX|avatarZoom/.test(memo));
});
caso('a imagem que já lá estava só se grava outra vez se a mexeram, e sem a descarregar', () => {
  assert.match(HOOK, /if\(image\.gravada&&\(kind==='avatar'\?parada\(avatarX,avatarY,avatarZoom\):parada\(coverX,coverY,coverZoom\)\)\)continue;/);
  assert.match(ler('src/lib/profileImage.ts'), /ImageManipulator\.manipulate\(image\.gravada\)/);
});
caso('uma playlist escondida não se destaca, e três é o limite', () => {
  assert.match(EDITOR, /desligado=\{!visiveis\[p\.id\]\}/);
  assert.match(EDITOR, /destacadas\.length < DESTAQUES/);
  assert.match(EDITOR, /avisarInfo\('Three is the limit'\)/);
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam.`); process.exit(1); }
console.log('\nTodos os casos passaram.');
