/**
 * A ordem das secções do meio da Home aprende com cada pessoa (10/12, a Home A; o plano
 * `PLANO-HOME-VIVA-2026-12-10.md`, parte 4.4). Regras puras: o contador vive em
 * `state/contadorDasSeccoes.ts`, no aparelho (os eventos de recomendação não vão ao
 * servidor), e a Home chama `ordemAprendida` uma vez por abertura.
 *
 * - Cada secção tira um número de uma Beta(α, β): α = tocadas + 2 × guardadas, β =
 *   mostradas sem toque + saltadas, mais um ponto de partida pela ordem de origem (a
 *   primeira começa em Beta(4, 1), a última em Beta(1, 4)). Ordena-se por esse número
 *   (Thompson sampling): a que se toca sobe; a que nunca se toca desce, mas a sorte ainda
 *   a traz acima de vez em quando. Até haver dados, é quase a ordem de origem.
 * - Os contadores esquecem com meia-vida de 30 dias.
 * - Nunca duas secções com a mesma forma seguidas.
 */

export type Contador = { mostradas: number; tocadas: number; guardadas: number; saltadas: number };
export type Contadores = { em: number; porSeccao: Record<string, Contador> };

export const MEIA_VIDA_DO_CONTADOR_DIAS = 30;
/** O peso do ponto de partida: quantas aberturas valem a ordem de origem. */
export const PESO_DA_ORIGEM = 3;

export const CONTADOR_VAZIO: Contador = { mostradas: 0, tocadas: 0, guardadas: 0, saltadas: 0 };

/** Os contadores trazidos até `agora`, com o esquecimento. */
export function esquecer(c: Contadores, agora: number): Contadores {
  const dias = Math.max(0, agora - c.em) / 86_400_000;
  const f = Math.pow(2, -dias / MEIA_VIDA_DO_CONTADOR_DIAS);
  const porSeccao: Record<string, Contador> = {};
  for (const [s, v] of Object.entries(c.porSeccao)) {
    porSeccao[s] = { mostradas: v.mostradas * f, tocadas: v.tocadas * f, guardadas: v.guardadas * f, saltadas: v.saltadas * f };
  }
  return { em: agora, porSeccao };
}

/** Soma um acontecimento a uma secção (depois de esquecer até agora). */
export function somar(c: Contadores, seccao: string, campo: keyof Contador, agora: number, quanto = 1): Contadores {
  const e = esquecer(c, agora);
  const v = e.porSeccao[seccao] ?? CONTADOR_VAZIO;
  return { ...e, porSeccao: { ...e.porSeccao, [seccao]: { ...v, [campo]: v[campo] + quanto } } };
}

// ---------------------------------------------------------------------------
// A sorte, com semente (a abertura): a ordem é a mesma enquanto a app está aberta.

function aleatorio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967297;
  };
}

function normal(r: () => number): number {
  return Math.sqrt(-2 * Math.log(r())) * Math.cos(2 * Math.PI * r());
}

/** Gamma(k, 1) pelo método de Marsaglia e Tsang (com o truque para k < 1). */
function gamma(k: number, r: () => number): number {
  if (k < 1) return gamma(k + 1, r) * Math.pow(r(), 1 / k);
  const d = k - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = normal(r);
    const v = Math.pow(1 + c * x, 3);
    if (v <= 0) continue;
    const u = r();
    if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}

export function beta(a: number, b: number, r: () => number): number {
  const x = gamma(a, r);
  const y = gamma(b, r);
  return x / (x + y);
}

/** O α e o β de uma secção: os contadores mais o ponto de partida pela posição de origem. */
export function parametros(c: Contador | undefined, posicao: number, total: number): { a: number; b: number } {
  const v = c ?? CONTADOR_VAZIO;
  const lugar = total > 1 ? posicao / (total - 1) : 0;
  const semToque = Math.max(0, v.mostradas - v.tocadas);
  return {
    a: 1 + PESO_DA_ORIGEM * (1 - lugar) + v.tocadas + 2 * v.guardadas,
    b: 1 + PESO_DA_ORIGEM * lugar + semToque + v.saltadas,
  };
}

/**
 * A ordem desta abertura: as `secoes` (pela ordem de origem) ordenadas pela Beta de cada
 * uma, e depois arrumadas para nunca ficarem duas da mesma `forma` seguidas (a seguinte
 * de forma diferente sobe um lugar).
 */
export function ordemAprendida<S extends string>(
  secoes: readonly S[],
  contadores: Contadores,
  semente: number,
  forma: (s: S) => string,
): S[] {
  const r = aleatorio(semente);
  const sorteadas = secoes
    .map((s, i) => {
      const { a, b } = parametros(contadores.porSeccao[s], i, secoes.length);
      return { s, x: beta(a, b, r) };
    })
    .sort((p, q) => q.x - p.x)
    .map((p) => p.s);
  return semFormasSeguidas(sorteadas, forma);
}

/**
 * Arruma para não ficarem duas da mesma forma seguidas, mexendo o menos possível: a
 * seguinte de outra forma sobe para o meio delas; sem nenhuma depois (as duas no fim),
 * a repetida sobe para o lugar mais baixo onde fica entre duas de outra forma.
 */
export function semFormasSeguidas<S>(lista: readonly S[], forma: (s: S) => string): S[] {
  const saida = [...lista];
  for (let i = 1, voltas = 0; i < saida.length && voltas < saida.length * saida.length; i++) {
    const f = forma(saida[i]!);
    if (f !== forma(saida[i - 1]!)) continue;
    const j = saida.findIndex((s, k) => k > i && forma(s) !== f);
    if (j >= 0) {
      const [s] = saida.splice(j, 1);
      saida.splice(i, 0, s!);
      continue;
    }
    for (let k = i - 1; k >= 0; k--) {
      const antes = k > 0 ? forma(saida[k - 1]!) : null;
      if (antes !== f && forma(saida[k]!) !== f) {
        const [s] = saida.splice(i, 1);
        saida.splice(k, 0, s!);
        i = 0;
        voltas++;
        break;
      }
    }
  }
  return saida;
}
