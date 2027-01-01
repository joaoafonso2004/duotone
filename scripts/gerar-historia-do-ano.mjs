/**
 * Gera src/wrapped/historiaDoAno.gerado.ts a partir de src/wrapped/historia.html, e
 * src/wrapped/resumoDoMes.gerado.ts a partir de src/wrapped/mes.html (o resumo do mês, 1/1/2027).
 *
 * A story do ano ("Your 2026") é uma página HTML com WebGL. O iPhone mostra-a
 * numa WebView e o PC num iframe, e nenhum dos dois pode ir buscar as fontes à
 * rede (a app abre igual sem rede): por isso as três fontes vão embutidas em
 * base64, e a página inteira fica numa string que o bundle leva.
 *
 * Correr depois de mexer na página:  node scripts/gerar-historia-do-ano.mjs
 * O test-ano-em-musica.ts e o test-resumo-do-mes.ts falham se o gerado ficar para trás.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DO_ANO = { fonte: 'historia.html', destino: 'historiaDoAno.gerado.ts', sha: 'ORIGEM_DA_HISTORIA', nome: 'HISTORIA_DO_ANO_HTML' };
export const DO_MES = { fonte: 'mes.html', destino: 'resumoDoMes.gerado.ts', sha: 'ORIGEM_DO_MES', nome: 'RESUMO_DO_MES_HTML' };

/** A página pronta para a app: as fontes e as peças de metal e de seda (src/wrapped/pecas) embutidas, sem um único pedido à rede. */
export function paginaEmbutida(html) {
  return html.replace(/url\('\.\.\/\.\.\/assets\/fonts\/([a-z0-9-]+\.woff2)'\)/g, (_, nome) => {
    const b64 = readFileSync(join(raiz, 'assets/fonts', nome)).toString('base64');
    return `url(data:font/woff2;base64,${b64})`;
  }).replace(/url\('pecas\/([a-z-]+\.webp)'\)/g, (_, nome) => `url(data:image/webp;base64,${readFileSync(join(raiz, 'src/wrapped/pecas', nome)).toString('base64')})`);
}

export function modulo(html, p = DO_ANO) {
  // Um clone com CRLF (o CI do Windows) dá o mesmo módulo que um com LF.
  html = html.replace(/\r\n/g, '\n');
  const sha = createHash('sha1').update(html).digest('hex').slice(0, 12);
  return [
    '// GERADO por scripts/gerar-historia-do-ano.mjs a partir de src/wrapped/' + p.fonte + '.',
    '// Não editar à mão: mexer na página e correr o gerador outra vez.',
    `export const ${p.sha} = '${sha}';`,
    `export const ${p.nome}: string = ${JSON.stringify(paginaEmbutida(html))};`,
    '',
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const p of [DO_ANO, DO_MES]) {
    const texto = modulo(readFileSync(join(raiz, 'src/wrapped', p.fonte), 'utf8'), p);
    writeFileSync(join(raiz, 'src/wrapped', p.destino), texto);
    console.log(`${p.destino}: ${(texto.length / 1024).toFixed(0)} KB`);
  }
}
