/**
 * A página das licenças de código aberto (23/12): o que vai DENTRO das apps, e não o que
 * serve para as fazer. A MIT, a BSD e a Apache pedem que o aviso acompanhe cada cópia.
 *
 *   npx expo export --platform ios --source-maps --output-dir <a>
 *   npx expo export --platform web --source-maps --output-dir <b>
 *   (em desktop/) cargo metadata --format-version 1 --filter-platform x86_64-pc-windows-msvc > cargo.json
 *   node scripts/gerar-licencas.mjs <página.html> <cargo.json> <mapa.map> [<mapa.map> …]
 *
 * A página vive no portfólio (`public/duotone/licenses.html`), ao lado da privacidade.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [saida, cargo, ...mapas] = process.argv.slice(2);
if (!saida || !cargo || !mapas.length) { console.error('uso: gerar-licencas.mjs <página.html> <cargo.json> <mapas…>'); process.exit(1); }

const htmlSeguro = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** O texto da licença de uma pasta, se o traz. */
function textoDaLicenca(pasta) {
  try {
    const f = readdirSync(pasta).filter((n) => /^(licen[sc]e|copying|notice)/i.test(n) && !/\.(js|ts|json)$/i.test(n));
    return f.map((n) => { try { return readFileSync(join(pasta, n), 'utf8'); } catch { return ''; } }).join('\n');
  } catch { return ''; }
}
/** As linhas "Copyright …" (é o que muda de uma MIT para a outra). */
function direitos(texto) {
  const l = texto.split(/\r?\n/).map((x) => x.trim().replace(/^[*#\s]+/, ''))
    .filter((x) => /^(copyright\b|\(c\)|©)/i.test(x) && /\d{4}|\(c\)|©/i.test(x) && x.length < 200 && !/\[yyyy\]|\{yyyy\}|<year>/i.test(x));
  return [...new Set(l)].slice(0, 4);
}

const pacotes = new Map();
const juntar = (grupo, nome, versao, licenca, pasta, autor) => {
  const k = `${grupo}|${nome}`;
  if (pacotes.has(k)) return;
  const d = direitos(textoDaLicenca(pasta));
  pacotes.set(k, { grupo, nome, versao, licenca: licenca || 'see package', direitos: d.length ? d : autor ? [`Copyright (c) ${autor}`] : [] });
};

// O JavaScript: os pacotes que o Metro pôs mesmo no pacote das apps.
const raizes = new Set();
for (const m of mapas) {
  const mapa = JSON.parse(readFileSync(m, 'utf8'));
  for (const f of mapa.sources ?? []) {
    const i = f.replace(/\\/g, '/').lastIndexOf('node_modules/');
    if (i < 0) continue;
    const p = f.replace(/\\/g, '/').slice(i + 13).split('/');
    raizes.add((f.replace(/\\/g, '/').slice(f.replace(/\\/g, '/').indexOf('node_modules/'), i + 13)) + (p[0].startsWith('@') ? `${p[0]}/${p[1]}` : p[0]));
  }
}
// Os módulos nativos entram pela build, e não pelo Metro.
const proprio = JSON.parse(readFileSync('package.json', 'utf8'));
const SO_PARA_FAZER = /^(@types\/|typescript$|@bacons\/apple-targets$|electron|@expo\/cli$)/;
for (const n of Object.keys(proprio.dependencies ?? {})) if (!SO_PARA_FAZER.test(n)) raizes.add(`node_modules/${n}`);
for (const r of raizes) {
  const f = join(r, 'package.json');
  if (!existsSync(f)) continue;
  const j = JSON.parse(readFileSync(f, 'utf8'));
  if (!j.name) continue;
  const autor = typeof j.author === 'string' ? j.author.replace(/\s*[<(].*$/, '') : j.author?.name;
  juntar('app', j.name, j.version, typeof j.license === 'string' ? j.license : j.license?.type, r, autor);
}

// O Rust da casca do Windows: só o que se liga ao programa (nem testes nem build).
const meta = JSON.parse(readFileSync(cargo, 'utf8').replace(/^\uFEFF/, ''));
const no = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
const vistos = new Set();
const andar = (id) => {
  if (vistos.has(id)) return;
  vistos.add(id);
  for (const d of no.get(id)?.deps ?? []) if (d.dep_kinds.some((k) => k.kind === null)) andar(d.pkg);
};
for (const id of meta.workspace_members) andar(id);
for (const p of meta.packages) {
  if (!vistos.has(p.id) || meta.workspace_members.includes(p.id)) continue;
  juntar('windows', p.name, p.version, p.license, dirname(p.manifest_path), p.authors.map((a) => a.replace(/\s*<.*$/, '')).join(', '));
}

const lista = (g) => [...pacotes.values()].filter((p) => p.grupo === g).sort((a, b) => a.nome.localeCompare(b.nome));
const linhas = (g) => lista(g).map((p) => `    <li><strong>${htmlSeguro(p.nome)}</strong> ${htmlSeguro(p.versao ?? '')} <span>${htmlSeguro(p.licenca)}</span>${p.direitos.length ? `<br><small>${p.direitos.map(htmlSeguro).join('<br>')}</small>` : ''}</li>`).join('\n');
const APACHE = meta.packages.map((p) => { try { return readFileSync(join(dirname(p.manifest_path), 'LICENSE-APACHE'), 'utf8'); } catch { return ''; } }).find((t) => /Apache License\s+Version 2\.0/.test(t) && /END OF TERMS AND CONDITIONS/.test(t)) ?? '';
if (!APACHE) console.warn('! sem o texto da Apache 2.0');

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
const ISC = `Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.`;
const BSD3 = `Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission. (This third condition is not part of the BSD 2-Clause License.)

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`;

const estilo = readFileSync(join(dirname(saida), 'privacy.html'), 'utf8').match(/<style>[\s\S]*?<\/style>/)?.[0] ?? '';
writeFileSync(saida, `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Duotone — Open source licenses</title>
  <meta name="description" content="The open source software and community data Duotone is built with." />
  <meta name="theme-color" content="#090A0C" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap" />
  ${estilo}
  <style>
    ul.pacotes { list-style: none; padding: 0; font-size: 15px; }
    ul.pacotes li { margin: 0 0 12px; overflow-wrap: anywhere; }
    ul.pacotes span, ul.pacotes small { color: var(--muted); }
    ul.pacotes small { font-size: 13px; }
    pre { white-space: pre-wrap; overflow-wrap: anywhere; color: #cfccc5; font: 400 14px/1.6 ui-monospace, Consolas, monospace; }
    summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; font-weight: 500; }
  </style>
</head>
<body>
<main>
  <p class="eyebrow">Duotone</p>
  <h1>Open source licenses</h1>
  <p class="lead">Duotone is built with software and data other people share. Thank you. This is what is inside the apps, with the notice each license asks for.</p>
  <nav class="toc"><a href="#data">Data</a><a href="#fonts">Fonts</a><a href="#app">iPhone and Windows</a><a href="#windows">Windows</a><a href="#texts">License texts</a><a href="/duotone/privacy">Privacy &amp; Terms</a></nav>

  <h2 id="data">Data</h2>
  <ul>
    <li><strong>SponsorBlock:</strong> where the music starts and ends in a video comes from <a href="https://sponsor.ajay.app/">SponsorBlock</a>, under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>.</li>
    <li><strong>AutoEq:</strong> the headphone presets in <em>Recommended</em> come from <a href="https://github.com/jaakkopasanen/AutoEq">AutoEq</a> by Jaakko Pasanen (MIT).</li>
    <li><strong>LRCLIB, Deezer, TheAudioDB and Apple Podcasts</strong> provide lyrics, artist information, photos and podcast listings.</li>
    <li><strong>Unsplash:</strong> the starter profile pictures, under the <a href="https://unsplash.com/license">Unsplash License</a>.</li>
  </ul>
  <h3>Song recognition</h3>
  <p>The way <em>What's playing?</em> turns sound into a fingerprint follows <a href="https://github.com/marin-m/SongRec">SongRec</a> by marin-m (GPL-3.0).</p>

  <h2 id="fonts">Fonts</h2>
  <p>Archivo, Public Sans and JetBrains Mono, under the <a href="https://openfontlicense.org/">SIL Open Font License 1.1</a>.</p>

  <h2 id="app">iPhone and Windows</h2>
  <ul class="pacotes">
${linhas('app')}
  </ul>

  <h2 id="windows">Windows</h2>
  <ul class="pacotes">
${linhas('windows')}
  </ul>

  <h2 id="texts">License texts</h2>
  <details><summary>MIT License</summary><pre>${htmlSeguro(MIT)}</pre></details>
  <details><summary>ISC License</summary><pre>${htmlSeguro(ISC)}</pre></details>
  <details><summary>BSD 2-Clause and 3-Clause Licenses</summary><pre>${htmlSeguro(BSD3)}</pre></details>
  <details><summary>Apache License 2.0</summary><pre>${htmlSeguro(APACHE.trim())}</pre></details>
  <p class="muted">Other licenses named above: <a href="https://www.mozilla.org/MPL/2.0/">MPL 2.0</a>, <a href="https://blueoakcouncil.org/license/1.0.0">Blue Oak 1.0.0</a>, <a href="https://www.unicode.org/license.txt">Unicode 3.0</a>, <a href="https://opensource.org/license/zlib">zlib</a>, <a href="https://unlicense.org/">Unlicense</a> and <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>. The source of each package is on npm or crates.io, under its name.</p>

  <footer><a href="/duotone/privacy">← Privacy &amp; Terms</a></footer>
</main>
</body>
</html>
`);
const contas = {};
for (const p of pacotes.values()) contas[p.licenca] = (contas[p.licenca] ?? 0) + 1;
console.log(`${lista('app').length} da app, ${lista('windows').length} do Windows, ${[...pacotes.values()].filter((p) => !p.direitos.length).length} sem linha de copyright`);
console.log(contas);
