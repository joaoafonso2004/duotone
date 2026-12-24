/**
 * Um degradê do `expo-linear-gradient` escrito para o React Native o desenhar na placa gráfica
 * (24/12, `components/LinearGradient.tsx`). Só as contas, sem React.
 */
export type Ponto = { x: number; y: number } | readonly [number, number] | null | undefined;
type Tamanho = { largura: number; altura: number };

const ponto = (p: Ponto, omissao: { x: number; y: number }): { x: number; y: number } =>
  !p ? omissao : 'x' in p ? p : { x: p[0], y: p[1] };
const arredondar = (n: number, casas: number) => Number(n.toFixed(casas));

/**
 * O `linear-gradient(...)` equivalente, ou `null` se não houver um igual: um degradê na diagonal
 * depende do tamanho da caixa, e sem o saber fica o do Expo.
 */
export function degradeEmCss(cores: readonly string[], posicoes?: readonly number[] | null, inicio?: Ponto, fim?: Ponto, tamanho?: Tamanho): string | null {
  if (cores.length < 2) return null;
  const a = ponto(inicio, { x: 0.5, y: 0 }), b = ponto(fim, { x: 0.5, y: 1 });
  const L = tamanho?.largura ?? 1, A = tamanho?.altura ?? 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  if ((!dx && !dy) || (dx && dy && !tamanho)) return null;
  const comprimento = Math.hypot(dx * L, dy * A);
  const ux = (dx * L) / comprimento, uy = (dy * A) / comprimento;
  // A linha do CSS passa pelo centro e acaba onde os cantos tocam; a do Expo vai de um ponto ao outro.
  const doCss = Math.abs(ux) * L + Math.abs(uy) * A;
  const onde = (t: number) => (((a.x + dx * t - 0.5) * L * ux + (a.y + dy * t - 0.5) * A * uy) / doCss + 0.5) * 100;
  const angulo = ((Math.atan2(ux, -uy) * 180) / Math.PI + 360) % 360;
  const paragens = cores.map((cor, i) => `${cor} ${arredondar(onde(posicoes?.[i] ?? i / (cores.length - 1)), 3)}%`);
  return `linear-gradient(${arredondar(angulo, 3)}deg, ${paragens.join(', ')})`;
}
