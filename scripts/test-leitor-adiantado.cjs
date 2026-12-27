/**
 * O leitor monta-se às escondidas depois de a app abrir (27/12, hooks/useLeitorAdiantado.ts): corre o
 * hook a sério, com duplos do React, do AppState e da espera, e confere a ligação ao PlayerRoot.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');

function montar({ os = 'ios', app = 'active', naAbertura = true } = {}) {
  const m = { naAbertura, preciso: true, pendentes: [], ouvintes: new Set() };
  let estado = [], efeitos = [], i = 0;
  const duplos = {
    react: {
      useState: (v) => { const k = i++; if (!(k in estado)) estado[k] = v; return [estado[k], (n) => { estado[k] = n; }]; },
      useEffect: (fn, deps) => {
        const k = i++, antes = efeitos[k];
        if (antes && deps.every((d, n) => d === antes.deps[n])) return;
        antes?.limpar?.();
        efeitos[k] = { deps, limpar: fn() };
      },
    },
    'react-native': {
      Platform: { OS: os },
      AppState: { currentState: app, addEventListener: (_e, fn) => { m.ouvintes.add(fn); return { remove: () => m.ouvintes.delete(fn) }; } },
    },
    '../state/abertura': { useAbertura: (s) => s({ aFrente: m.naAbertura }) },
    '../state/fluidez': { depoisDoMovimento: (fn) => { const e = { fn, cancel() { m.pendentes = m.pendentes.filter((p) => p !== e); } }; m.pendentes.push(e); return e; } },
  };
  const js = ts.transpileModule(ler('src/hooks/useLeitorAdiantado.ts'), { compilerOptions: { module: 'commonjs', target: 'es2022' } }).outputText;
  const mod = { exports: {} };
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: (n) => { assert.ok(duplos[n], `import sem duplo: ${n}`); return duplos[n]; } });
  m.desenhar = () => { i = 0; return mod.exports.useLeitorAdiantado(m.preciso); };
  m.sossegar = () => { const p = m.pendentes; m.pendentes = []; p.forEach((e) => e.fn()); };
  m.app = (e) => [...m.ouvintes].forEach((fn) => fn(e));
  m.semMusica = mod.exports.SEM_MUSICA;
  return m;
}

// Com a abertura à frente não pede nada; depois dela espera que nada se mexa, e fica.
let m = montar();
assert.equal(m.desenhar(), false);
assert.equal(m.pendentes.length, 0, 'com a abertura à frente, nada');
m.naAbertura = false;
assert.equal(m.desenhar(), false);
assert.equal(m.pendentes.length, 1);
m.sossegar();
assert.equal(m.desenhar(), true);
assert.equal(m.ouvintes.size, 0, 'larga o AppState');
m.preciso = false;
assert.equal(m.desenhar(), true, 'e fica');

// Uma música tocada (ou a fila guardada) entretanto: já não faz falta.
m = montar({ naAbertura: false });
m.desenhar();
m.preciso = false;
m.desenhar();
assert.equal(m.pendentes.length, 0, 'cancela o pedido');
assert.equal(m.desenhar(), false);

// Em segundo plano espera pela app à frente, e ir para trás cancela.
m = montar({ naAbertura: false, app: 'background' });
m.desenhar();
assert.equal(m.pendentes.length, 0);
m.app('active');
assert.equal(m.pendentes.length, 1);
m.app('background');
assert.equal(m.pendentes.length, 0);
m.app('active');
m.sossegar();
assert.equal(m.desenhar(), true);

// Só no iPhone.
m = montar({ naAbertura: false, os: 'web' });
m.desenhar();
assert.equal(m.pendentes.length, 0);

// Nada que se possa pedir à rede, e sem id não se descarrega.
assert.equal(m.semMusica.sourceId, '');
assert.equal(m.semMusica.artworkUrl, null);

// No leitor: é só o que se desenha escondido, nunca a `current`, e nunca por cima de uma música que já houve.
const leitor = ler('src/components/PlayerRoot.tsx');
assert.match(leitor, /if \(current\) ultimaRef\.current = current;\n\s*const adiantado = useLeitorAdiantado\(!ultimaRef\.current && !sessaoAberta\);\n\s*if \(adiantado && !ultimaRef\.current\) ultimaRef\.current = SEM_MUSICA;/);
assert.equal(leitor.match(/SEM_MUSICA/g).length, 2, 'o import e a semente');
// Escondida, a seda do mini fica parada.
assert.match(leitor, /<SedaDoMini ativo=\{!!current && /);

console.log('O leitor adianta-se depois da abertura, quieto e escondido: ok');
