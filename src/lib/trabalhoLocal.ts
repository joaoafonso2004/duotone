// Diagnóstico local e limitado, sem conteúdo pessoal nem pedidos à rede.
type Medida = { em: number; tarefa: string; ms: number; tipo: 'sync' | 'await' };
const medidas: Medida[] = [];
const agora = () => typeof performance !== 'undefined' ? performance.now() : Date.now();
function guardar(tarefa: string, inicio: number, tipo: Medida['tipo']): void {
  const ms = Math.round((agora() - inicio) * 10) / 10;
  if (ms < 8) return;
  medidas.push({ em: Date.now(), tarefa, ms, tipo });
  if (medidas.length > 48) medidas.shift();
}
export function medirTrabalho<T>(tarefa: string, fn: () => T): T {
  const inicio = agora();
  try { return fn(); } finally { guardar(tarefa, inicio, 'sync'); }
}
/**
 * Os milissegundos de trabalho seguido (de 8 ms para cima) que acabaram nesta janela, das
 * tarefas com este prefixo. É o que diz a um travão quanto dele foi dos artistas (26/12).
 */
export function msDeTrabalho(prefixo: string, desde: number, ate: number): number {
  let ms = 0;
  for (const m of medidas) if (m.tipo === 'sync' && m.em >= desde && m.em <= ate && m.tarefa.startsWith(prefixo)) ms += m.ms;
  return Math.round(ms);
}
/** As tarefas que mais pesaram nesta janela ("library.merge 80, artists.library 60"): dentro de um travão, o nome de cada uma. */
export function tarefasMedidas(desde: number, ate: number, quantas = 5): string {
  const soma = new Map<string, number>();
  for (const m of medidas) if (m.tipo === 'sync' && m.em >= desde && m.em <= ate) soma.set(m.tarefa, (soma.get(m.tarefa) ?? 0) + m.ms);
  return [...soma].sort((a, b) => b[1] - a[1]).slice(0, quantas).map(([t, ms]) => `${t} ${Math.round(ms)}`).join(', ');
}
export async function medirEspera<T>(tarefa: string, fn: () => PromiseLike<T>): Promise<T> {
  const inicio = agora();
  try { return await fn(); } finally { guardar(tarefa, inicio, 'await'); }
}
export const cederParaInterface = () => new Promise<void>(resolve => setTimeout(resolve, 0));
export function textoDoTrabalhoLocal(): string {
  return ['local work (last 48 operations >=8ms; await includes I/O, not proof of a JS stall):',
    ...medidas.map(m => `  [${new Date(m.em).toISOString().slice(11, 23)}] ${m.tarefa} ${m.tipo}: ${m.ms}ms`),
  ].join('\n');
}
