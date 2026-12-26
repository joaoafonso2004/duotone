#!/usr/bin/env node
/**
 * Dá nome aos "Duotone+0xe4740" de um relatório do iPhone (26/12).
 *
 * O binário vai sem símbolos, e o relatório só sabe a distância ao início dele. Cada
 * build guarda os nomes no artefacto `Duotone-simbolos-<sha>` (build-ios.yml), e o
 * <sha> é o da linha "version:" do relatório: o mapa de outra build dá nomes errados.
 *
 *   gh run download <run> -n Duotone-simbolos-<sha>
 *   node scripts/traduzir-enderecos.mjs simbolos.txt relatorio.txt
 *   node scripts/traduzir-enderecos.mjs simbolos.txt 0xe4740 0x16b180
 */
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Onde o binário de uma app começa, se o mapa não o disser. */
const INICIO = 0x100000000;

/** `nm -n`: "0000000100005490 t nome", por ordem de endereço. */
export function lerMapa(texto) {
  const funcoes = [];
  let inicio = INICIO;
  for (const linha of texto.split(/\r?\n/)) {
    const m = /^([0-9a-f]+) [tT] (.+)$/.exec(linha);
    if (!m) continue;
    const em = Number.parseInt(m[1], 16);
    if (/^_{1,2}mh_execute_header$/.test(m[2])) { inicio = em; continue; }
    funcoes.push({ em, nome: m[2] });
  }
  funcoes.sort((a, b) => a.em - b.em);
  return { inicio, funcoes };
}

/** A função onde o endereço cai: a última que começa antes dele. `null` fora do mapa. */
export function nomeEm({ inicio, funcoes }, distancia) {
  const alvo = inicio + distancia;
  let a = 0, b = funcoes.length - 1, achado = -1;
  while (a <= b) {
    const meio = (a + b) >> 1;
    if (funcoes[meio].em <= alvo) { achado = meio; a = meio + 1; } else b = meio - 1;
  }
  return achado < 0 ? null : funcoes[achado].nome;
}

export function traduzir(mapa, texto) {
  return texto.replace(/\bDuotone\+0x([0-9a-f]+)/g, (tudo, hex) => {
    const nome = nomeEm(mapa, Number.parseInt(hex, 16));
    return nome ? `${nome} [0x${hex}]` : tudo;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [ficheiro, ...resto] = process.argv.slice(2);
  if (!ficheiro || !resto.length) {
    console.error('uso: node scripts/traduzir-enderecos.mjs <simbolos.txt> <relatório | 0x… 0x…>');
    process.exit(1);
  }
  const mapa = lerMapa(readFileSync(ficheiro, 'utf8'));
  if (!mapa.funcoes.length) { console.error('O mapa não tem funções.'); process.exit(1); }
  if (existsSync(resto[0])) process.stdout.write(traduzir(mapa, readFileSync(resto[0], 'utf8')));
  else for (const e of resto) console.log(`${e}  ${nomeEm(mapa, Number.parseInt(e, 16)) ?? '?'}`);
}
