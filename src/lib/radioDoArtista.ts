/**
 * O Radio só de um artista (30/12, o João: "uma opção do radio que é tipo só deste
 * artista, e vai buscar as do mesmo estilo da que tá a tocar do mesmo artista").
 *
 * Nenhum serviço diz o "estilo" de uma música. O que se sabe:
 *  - **o rádio dela no YouTube Music**: umas 50 parecidas com ESTA música, por ordem, e uma
 *    parte é do próprio artista (medido: 13 em 50 no Drake, 8 em 50 nos Drowning Pool). É o
 *    sinal mais forte: são as dele que soam a esta;
 *  - **o rádio das primeiras dessas**: as dele que aparecem lá também são da família;
 *  - **o ano**: quem muda de som muda com os discos. Sem prova nenhuma, a do mesmo disco ou do
 *    ano ao lado está mais perto do que a de há dez anos;
 *  - **as reproduções**, só para desempatar.
 * Uma versão ao vivo, acústica ou acelerada vai para o fim, a não ser que a que toca também o seja.
 *
 * Puro: `scripts/test-radio-do-artista.ts`. Quem pede é `api/radioDoArtista.ts`.
 */

/** O que valem as dele no rádio desta música: a primeira 100, a última 50. */
const DO_RADIO_DELA = 100;
/** E no rádio de uma parecida com ela. */
const DO_RADIO_DE_UMA_PARECIDA = 45;
/** O mesmo ano; cada ano de distância tira 7. */
const DO_MESMO_ANO = 28;
const POR_ANO = 7;
const OUTRA_VERSAO = 60;

const VERSAO = /[([\-–|][^()[\]]*\b(?:live|ao vivo|en vivo|acoustic|ac[uú]stic[ao]|unplugged|instrumental|karaoke|a ?cappella|sped[ -]?up|speed up|slowed|nightcore|8d|remix|commentary|demo|orchestral)\b/i;
/** Uma versão ao vivo, acústica, acelerada, remistura... */
export const eOutraVersao = (titulo: string): boolean => VERSAO.test(titulo ?? '');

export type SinaisDoEstilo<T> = {
  /** Os rádios lidos, pela ordem deles: o primeiro é o da música de onde se parte. */
  radios: readonly (readonly T[])[];
  /** As outras músicas dele (a página, a biblioteca). */
  outras: readonly T[];
  /** Todas as identidades de uma música (o upload e as variantes contam como a mesma). */
  identidade: (t: T) => readonly string[];
  /** Só as dele entram. */
  eDele: (t: T) => boolean;
  titulo: (t: T) => string;
  ano: (t: T) => number | null;
  reproducoes: (t: T) => number | null;
};
export type ComEstilo<T> = { faixa: T; nota: number; /** Veio de um rádio: há prova de que é do estilo. */ provada: boolean };

/** As músicas do artista, da mais parecida com `semente` para a menos. Sem ela, e sem repetidas. */
export function porEstilo<T>(semente: T, s: SinaisDoEstilo<T>): ComEstilo<T>[] {
  type Linha = { faixa: T; nota: number; provada: boolean; i: number };
  const daSemente = new Set(s.identidade(semente));
  const porChave = new Map<string, Linha>();
  const linhas: Linha[] = [];
  const linhaDe = (t: T): Linha | null => {
    if (!s.eDele(t)) return null;
    const chaves = s.identidade(t);
    if (!chaves.length || chaves.some((k) => daSemente.has(k))) return null;
    let linha = chaves.map((k) => porChave.get(k)).find((l) => !!l);
    if (!linha) {
      linha = { faixa: t, nota: 0, provada: false, i: linhas.length };
      linhas.push(linha);
    }
    for (const k of chaves) if (!porChave.has(k)) porChave.set(k, linha);
    return linha;
  };
  s.radios.forEach((radio, r) => {
    const vistas = new Set<Linha>();
    radio.forEach((t, i) => {
      const linha = linhaDe(t);
      if (!linha || vistas.has(linha)) return;
      vistas.add(linha);
      linha.provada = true;
      linha.nota += (r === 0 ? DO_RADIO_DELA : DO_RADIO_DE_UMA_PARECIDA) * (1 - (0.5 * i) / radio.length);
    });
  });
  for (const t of s.outras) linhaDe(t);

  const anoDela = s.ano(semente), versaoDela = eOutraVersao(s.titulo(semente));
  for (const linha of linhas) {
    const ano = s.ano(linha.faixa);
    if (anoDela != null && ano != null) linha.nota += Math.max(0, DO_MESMO_ANO - POR_ANO * Math.abs(ano - anoDela));
    const n = s.reproducoes(linha.faixa);
    if (n != null && n > 0) linha.nota += Math.log10(n);
    if (eOutraVersao(s.titulo(linha.faixa)) !== versaoDela) linha.nota -= OUTRA_VERSAO;
  }
  return linhas.sort((a, b) => b.nota - a.nota || a.i - b.i).map(({ faixa, nota, provada }) => ({ faixa, nota, provada }));
}

/**
 * O lote: as que ainda não passaram há pouco, por estilo; faltando, as que passaram, as de há
 * mais tempo primeiro. Um artista tem poucas músicas: aqui repetir a de ontem é melhor do que parar.
 */
export function loteDoEstilo<T>(
  ordenadas: readonly ComEstilo<T>[], recente: (t: T) => boolean, quando: (t: T) => number, limite: number,
): T[] {
  const faixas = ordenadas.map((x) => x.faixa);
  const frescas = faixas.filter((t) => !recente(t)).slice(0, limite);
  if (frescas.length >= limite) return frescas;
  const passadas = faixas.filter(recente).map((t, i) => ({ t, i, q: quando(t) })).sort((a, b) => a.q - b.q || a.i - b.i).map((x) => x.t);
  return [...frescas, ...passadas.slice(0, limite - frescas.length)];
}
