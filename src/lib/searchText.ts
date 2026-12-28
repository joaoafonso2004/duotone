/** Texto comparável para pesquisas locais: caixa e acentos não contam. */
export function normalizarPesquisa(valor: string | null | undefined): string {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // O NFD também parte o が em か e uma marca, que não é um acento: é outra letra. Volta a juntar-se.
    .replace(/[\u3040-\u30ff][\u3099\u309a]/g, (c) => c.normalize('NFC'))
    .toLocaleLowerCase()
    .trim();
}

/**
 * Um texto pronto a comparar numa pesquisa, em que a pontuação também não conta (28/12, o
 * João: "Don't" tem de aparecer a quem escreve "dont"). São duas leituras, porque quem
 * escreve faz das duas maneiras: "JAY-Z" procura-se por "jay z" e por "jayz".
 */
export interface TextoDaPesquisa {
  /** Só sem caixa nem acentos: serve para uma pesquisa que é SÓ pontuação ("?", um emoji). */
  bruto: string;
  /** A pontuação é um espaço ("jay z", "ac dc"); o apóstrofo desaparece ("dont"). */
  separado: string;
  /** A pontuação desaparece ("jayz", "acdc", "pimp"). */
  junto: string;
}

/** As letras que o Unicode não separa do risco ou da ligação delas. */
const LETRAS: Record<string, string> = { ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };
const APOSTROFOS = /['’‘‛`´ʼʹ′＇]/g;
// As marcas (\p{M}) ficam: noutros alfabetos são vogais, e não acentos.
const PONTUACAO = /[^\p{L}\p{N}\p{M}\s]+/gu;
const SO_SIMPLES = /^[a-z0-9 ]*$/;

/**
 * O que já se preparou: uma lista de 2700 músicas volta a ler-se a cada letra escrita, e só
 * a primeira a paga. As notas de um podcast, compridas, ficam de fora. Cheia, recomeça.
 */
const preparados = new Map<string, TextoDaPesquisa>();
const MAXIMO_DE_PREPARADOS = 15_000, TEXTO_CURTO = 200;

export function prepararTexto(valor: string | null | undefined): TextoDaPesquisa {
  const texto = String(valor ?? '');
  const guardado = preparados.get(texto);
  if (guardado) return guardado;
  const pronto = preparar(texto);
  if (texto.length <= TEXTO_CURTO) {
    if (preparados.size >= MAXIMO_DE_PREPARADOS) preparados.clear();
    preparados.set(texto, pronto);
  }
  return pronto;
}

function preparar(valor: string): TextoDaPesquisa {
  const bruto = normalizarPesquisa(valor).replace(/\s+/g, ' ');
  if (SO_SIMPLES.test(bruto)) return { bruto, separado: bruto, junto: bruto };
  const letras = bruto
    .replace(/[øæœßłđðþı]/g, (c) => LETRAS[c])
    // O cifrão a fazer de "s": A$AP, Joey Bada$$, Ke$ha.
    .replace(/(\p{L})(\$+)|(\$+)(?=\p{L})/gu, (_, letra = '', depois = '', antes = '') => letra + 's'.repeat((depois + antes).length))
    .replace(APOSTROFOS, '');
  const limpar = (por: string) => letras.replace(PONTUACAO, por).replace(/\s+/g, ' ').trim();
  return { bruto, separado: limpar(' '), junto: limpar('') };
}

/** Vários campos num só texto: a pesquisa nunca apanha o fim de um com o princípio do outro. */
export function prepararCampos(...campos: Array<string | null | undefined>): TextoDaPesquisa {
  const todos = campos.map(prepararTexto);
  return {
    bruto: todos.map((t) => t.bruto).join('\n'),
    separado: todos.map((t) => t.separado).join('\n'),
    junto: todos.map((t) => t.junto).join('\n'),
  };
}

const compara = (texto: TextoDaPesquisa, agulha: TextoDaPesquisa, serve: (t: string, a: string) => boolean): boolean =>
  (agulha.junto
    ? serve(texto.separado, agulha.separado) || serve(texto.junto, agulha.junto)
    : !!agulha.bruto && serve(texto.bruto, agulha.bruto));

export const textoIgual = (texto: TextoDaPesquisa, agulha: TextoDaPesquisa) => compara(texto, agulha, (t, a) => t === a);
export const textoComeca = (texto: TextoDaPesquisa, agulha: TextoDaPesquisa) => compara(texto, agulha, (t, a) => t.startsWith(a));
export const textoContem = (texto: TextoDaPesquisa, agulha: TextoDaPesquisa) => compara(texto, agulha, (t, a) => t.includes(a));
/** Uma palavra do texto a começar pelo que se escreveu. */
export const palavraComeca = (texto: TextoDaPesquisa, agulha: TextoDaPesquisa) => compara(texto, agulha, (t, a) => ` ${t}`.includes(` ${a}`));
/** Todas as palavras escritas, por qualquer ordem. */
export const temAsPalavras = (texto: TextoDaPesquisa, agulha: TextoDaPesquisa) =>
  compara(texto, agulha, (t, a) => a.split(' ').every((p) => t.includes(p)));

export function correspondeAPesquisa(
  pesquisa: string,
  ...campos: Array<string | null | undefined>
): boolean {
  const agulha = prepararTexto(pesquisa);
  return !agulha.bruto || campos.some((campo) => textoContem(prepararTexto(campo), agulha));
}
