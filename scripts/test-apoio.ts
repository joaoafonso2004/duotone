// A janela "Enjoying Duotone?" (lib/apoio.ts): uma vez por conta, só na Home e a quem já usava a app.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FRASES_DO_APOIO, podePedirApoio } from '../src/lib/apoio.ts';
import { DA_CONTA } from '../src/lib/prefsFusao.ts';

const base = { visto: false, guardadasAoAbrir: 40, aberturaAFrente: false, semRede: false, naHome: true };
assert.equal(podePedirApoio(base), true, 'quem já usa a app vê-a');
assert.equal(podePedirApoio({ ...base, visto: true }), false, 'uma vez por conta');
assert.equal(podePedirApoio({ ...base, visto: null }), false, 'antes de ler a preferência não aparece');
assert.equal(podePedirApoio({ ...base, guardadasAoAbrir: null }), false, 'nem antes de ler a biblioteca');
assert.equal(podePedirApoio({ ...base, guardadasAoAbrir: 9 }), false, 'nem a quem chegou agora');
assert.equal(podePedirApoio({ ...base, aberturaAFrente: true }), false);
assert.equal(podePedirApoio({ ...base, semRede: true }), false, 'os botões abrem páginas');
assert.equal(podePedirApoio({ ...base, naHome: false }), false);
assert.ok(DA_CONTA.has('pref:apoioVisto'), 'é da conta: não passa para outra no mesmo aparelho');

const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const estado = ler('src/state/apoio.ts');
assert.ok(estado.indexOf('void guardarJaNaConta(setApoioVisto());') < estado.indexOf('setAberta(true)'), 'conta como vista ao aparecer');
for (const f of ['src/components/JanelaDoApoio.tsx', 'src/desktop/JanelaDoApoio.web.tsx']) {
  const t = ler(f);
  assert.match(t, /ENDERECO_DO_APOIO/); assert.match(t, /ENDERECO_DO_PROJETO/);
  // Sem música aberta, o tecido é o cinzento neutro, e as cores não mudam com a janela aberta.
  assert.match(t, /TECIDO_NEUTRO/, f);
  assert.match(t, /coresDoPerfil\(/, 'as cores da capa, menos vivas');
}
const fr = ler('src/i18n/fr.ts');
for (const frase of Object.values(FRASES_DO_APOIO)) assert.ok(fr.includes(`${JSON.stringify(frase)}:`), `falta o francês de "${frase}"`);
console.log('A janela do apoio: passou.');
