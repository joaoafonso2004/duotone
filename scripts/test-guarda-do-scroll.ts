/**
 * Um toque dado numa página a rolar não muda nada (31/12, lib/guardaDoScroll.ts).
 * As contas, com um relógio a fingir, e as ligações, lidas como texto.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarGuardaDoScroll, foiToqueParado, INERCIA_MAXIMA_MS, PAUSA_DEPOIS_DO_SCROLL_MS, RESTO_DO_TOQUE_MS } from '../src/lib/guardaDoScroll.ts';

let t = 10_000;
const novo = () => criarGuardaDoScroll(() => t);
const toque = (g: ReturnType<typeof novo>, ms = 80) => { g.pousou(); t += ms; g.levantou(); return g.valeu(); };

{ // Parada: tudo responde, e uma ação sem toque (o VoiceOver) também.
  const g = novo();
  assert.equal(g.aMexer(), false);
  assert.equal(g.valeu(), true);
  assert.equal(toque(g), true);
}
{ // O dedo que pára a página não muda nada, nem que demore a levantar.
  for (const ms of [20, 80, 900]) {
    const g = novo();
    g.comecouArrasto(); t += 300; g.acabouArrasto(); g.comecouInercia(); t += 400;
    assert.equal(g.aMexer(), true);
    assert.equal(toque(g, ms), false, `o toque de ${ms} ms que parou a página`);
    // E o seguinte, já com ela parada, conta.
    t += RESTO_DO_TOQUE_MS;
    assert.equal(toque(g), true);
  }
}
{ // O fim da inércia pode chegar antes do toque: a pausa cobre-o.
  const g = novo();
  g.comecouInercia(); t += 500; g.acabouInercia(); t += PAUSA_DEPOIS_DO_SCROLL_MS - 50;
  assert.equal(toque(g, 300), false);
  t += 1000;
  g.comecouInercia(); t += 500; g.acabouInercia(); t += PAUSA_DEPOIS_DO_SCROLL_MS;
  assert.equal(toque(g), true, 'parada há tempo que chegue');
}
{ // O dedo pousou num interruptor e a página começou a rolar com ele.
  const g = novo();
  g.pousou(); t += 40; g.comecouArrasto(); g.levantou();
  assert.equal(g.valeu(), false);
  t += 300; g.acabouArrasto();
  assert.equal(g.valeu(), false, 'nem ao largar');
  t += PAUSA_DEPOIS_DO_SCROLL_MS;
  assert.equal(toque(g), true);
}
{ // Um fim que nunca chegou não tranca a página.
  const g = novo();
  g.comecouInercia(); t += INERCIA_MAXIMA_MS;
  assert.equal(g.aMexer(), false);
  const h = novo();
  h.comecouInercia(); t += 100;
  assert.equal(toque(h), false);
  t += 1000;
  assert.equal(toque(h), true, 'um toque basta para a destrancar');
}
{ // Um segundo dedo a meio de um scroll não o dá por acabado.
  const g = novo();
  g.comecouArrasto(); g.pousou(2);
  assert.equal(g.valeu(), false);
}
assert.equal(foiToqueParado({ translationX: 1, translationY: -2 }), true);
assert.equal(foiToqueParado({ translationX: 0, translationY: 9 }), false);

const ler = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
for (const f of ['screens/SettingsScreen.tsx', 'screens/PersonalizarScreen.tsx']) {
  assert.match(ler(f), /<RoloProtegido/, `${f} rola protegida`);
  assert.doesNotMatch(ler(f), /<Animated\.ScrollView/, `${f} não tem outra página a rolar sem guarda`);
}
assert.match(ler('components/Interruptor.tsx'), /!guarda \|\| guarda\.valeu\(\)/);
for (const f of ['BarraVelocidade', 'BarraDoLimite', 'Deslizador']) {
  assert.match(ler(`components/${f}.tsx`), /ARRASTO_NA_PAGINA/, `${f}: numa página, o dedo só é da barra na horizontal`);
  assert.match(ler(`components/${f}.tsx`), /guarda\.valeu\(\)/);
}
// O toque fica com a View de dentro: uma à volta travava o scroll do iOS.
assert.match(ler('components/RoloProtegido.tsx'), /<Animated\.ScrollView[^>]*>\s*<View [^>]*onStartShouldSetResponderCapture/);
console.log('✓ um toque numa página a rolar não muda nada');
