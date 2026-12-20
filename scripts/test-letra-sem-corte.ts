/**
 * Nenhuma letra cortada em cima nem em baixo no iPhone (20/12, o João: "odeio
 * quando as letras ficam cortadas quer seja embaixo ou em cima").
 *
 * No iOS, um `lineHeight` mais baixo do que a altura da letra (a SF pede cerca
 * de 1,19 vezes o tamanho) prende a linha à altura pedida, e o React Native não
 * compensa (`RCTAttributedTextUtils.mm`: com a linha mais baixa do que a letra,
 * não há `baselineOffset`). O que passa da caixa do texto não se desenha: vão-se
 * primeiro os acentos das maiúsculas e as hastes. O nome do artista estava a 58
 * com linha 56.
 *
 * Este teste lê o código do iPhone como TEXTO e falha com um objeto de estilo
 * que tenha `fontSize` e `lineHeight` e a linha abaixo de 1,2 vezes o tamanho.
 * Para uma linha mais justa, tira-se o `lineHeight` (fica a da letra).
 *
 * Correr: node --experimental-strip-types scripts/test-letra-sem-corte.ts
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MINIMO = 1.2;

function ficheiros(pasta: string): string[] {
  const saida: string[] = [];
  for (const e of readdirSync(pasta, { withFileTypes: true })) {
    const p = join(pasta, e.name).replace(/\\/g, '/');
    if (e.isDirectory()) { if (e.name !== 'desktop') saida.push(...ficheiros(p)); }
    else if (/\.tsx?$/.test(p) && !/\.web\.tsx?$/.test(p)) saida.push(p);
  }
  return saida;
}

const errados: string[] = [];
let vistos = 0;
for (const f of ficheiros('src')) {
  // O CI do Windows faz checkout com CRLF.
  const texto = readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  // Os objetos sem chavetas lá dentro: os do StyleSheet e os estilos em linha.
  for (const m of texto.matchAll(/\{[^{}]*\}/g)) {
    const tamanho = m[0].match(/fontSize:\s*(\d+(?:\.\d+)?)/);
    const linha = m[0].match(/lineHeight:\s*(\d+(?:\.\d+)?)/);
    if (!tamanho || !linha) continue;
    vistos++;
    const fs = Number(tamanho[1]);
    const lh = Number(linha[1]);
    if (lh < fs * MINIMO) {
      const n = texto.slice(0, m.index).split('\n').length;
      errados.push(`${f}:${n}  fontSize ${fs} com lineHeight ${lh} (precisa de ${Math.ceil(fs * MINIMO)})`);
    }
  }
}

if (vistos < 40) {
  console.error(`  FALHOU - só ${vistos} estilos com fontSize e lineHeight: a procura deixou de os encontrar`);
  process.exit(1);
}
if (errados.length) {
  console.error(`  FALHOU - letras que o iPhone corta (lineHeight abaixo de ${MINIMO}x o tamanho):\n    ${errados.join('\n    ')}`);
  process.exit(1);
}
console.log(`  ok - ${vistos} estilos com linha de pelo menos ${MINIMO}x o tamanho`);
