/**
 * O PNG do vidro desenhado (24/12): o Liquid Glass de um botão redondo, para o leitor o mostrar enquanto
 * sobe, que é quando o verdadeiro não se desenha (`VidroQueSeForma`, `components/BotoesDeVidro.tsx`).
 *
 * As contas saíram do vidro verdadeiro, medido no vídeo da 9.3.1 do João (a 3x, anel a anel): um claro por
 * igual, o rebordo aceso em cima e em baixo que se apaga para os lados, um brilho curto por dentro dele e um
 * fio escuro por fora, só dos lados. Correr depois de mexer nelas:
 *   node --experimental-strip-types scripts/gerar-vidro.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { png } from './gerar-metal.mjs';

/** O botão e a margem para o fio de fora, em pontos: as medidas do `VidroDesenhado`. */
export const BOTAO = 44, MARGEM = 2;
const ESCALA = 3;
const entre = (v) => Math.min(1, Math.max(0, v));

/** Quanto branco e quanto preto num ponto, a `r` px do centro e com `v` = |seno| do ângulo (1 em cima, 0 dos lados). */
export function luzDoVidro(r, v) {
  const borda = (BOTAO * ESCALA) / 2;
  const dentro = entre(borda - 0.5 - r);
  const brilho = 0.19 * v ** 8 * Math.exp((r - borda) / 5);
  const rebordo = (0.27 * v + 0.23 * v ** 24) * entre(1.5 - Math.abs(r - (borda - 1.1)));
  const branco = entre((0.1 + brilho) * dentro + rebordo);
  const preto = 0.7 * (1 - v) ** 1.2 * entre(1.35 - Math.abs(r - (borda + 0.5)));
  return { branco, preto };
}

export function pintarVidro() {
  const lado = (BOTAO + MARGEM * 2) * ESCALA, meio = lado / 2, dados = Buffer.alloc(lado * lado * 4);
  for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
    let b = 0, p = 0;
    for (const dy of [0.25, 0.75]) for (const dx of [0.25, 0.75]) {
      const X = x + dx - meio, Y = y + dy - meio, r = Math.hypot(X, Y);
      const luz = luzDoVidro(r, r > 0 ? Math.abs(Y) / r : 0);
      b += luz.branco / 4; p += luz.preto / 4;
    }
    const a = b + p * (1 - b), o = (y * lado + x) * 4;
    const cor = a > 0 ? Math.round((b / a) * 255) : 0;
    dados[o] = cor; dados[o + 1] = cor; dados[o + 2] = cor; dados[o + 3] = Math.round(a * 255);
  }
  return { largura: lado, altura: lado, dados };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pasta = new URL('../assets/vidro/', import.meta.url);
  mkdirSync(pasta, { recursive: true });
  const b = png(pintarVidro());
  writeFileSync(new URL('botao@3x.png', pasta), b);
  console.log(`botao@3x.png, ${b.length} bytes`);
}
