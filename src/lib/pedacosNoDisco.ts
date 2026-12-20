/**
 * O que já está no disco de um ficheiro que chega fora de ordem (20/12, 9.0.1).
 *
 * É a conta da sessão do stream (`modules/duotone-stream/ios/Puro/PedacosNoDisco.swift`):
 * o AVPlayer pede intervalos de bytes, e a sessão só lhe dá os que já lá estão.
 * Até à 9.0.0 havia só o início seguido; agora também há pedaços SOLTOS mais à
 * frente -- o fim do ficheiro, que o download pede logo com o início porque o
 * AVPlayer o espreita antes de tocar. Um pedido dentro de um pedaço solto é
 * servido até ao fim dele; o resto espera. Quando o início chega a um solto,
 * juntam-se.
 *
 * O Swift faz exatamente isto. O Windows não compila Swift: o CI corre os dois
 * sobre os mesmos casos (`scripts/swift/gerar-casos-stream.ts`, `teste-stream.swift`).
 * Sem imports, para correr em Node.
 */

export type PedacosNoDisco = {
  readonly total: number;
  /** Bytes seguidos desde o 0. */
  seguidos: number;
  /** Pedaços [inicio, fim) depois de `seguidos`, por ordem, sem se tocarem. */
  soltos: Array<[number, number]>;
};

export function criarPedacos(total: number): PedacosNoDisco {
  return { total: Math.max(0, Math.floor(total)), seguidos: 0, soltos: [] };
}

/** Os soltos que já tocam no início passam a fazer parte dele; os que se tocam juntam-se. */
function arrumar(p: PedacosNoDisco): void {
  const ordenados = [...p.soltos].sort((a, b) => a[0] - b[0]);
  const restam: Array<[number, number]> = [];
  for (const [inicio, fim] of ordenados) {
    if (inicio <= p.seguidos) {
      p.seguidos = Math.max(p.seguidos, fim);
    } else if (restam.length && inicio <= restam[restam.length - 1][1]) {
      const ultimo = restam[restam.length - 1];
      restam[restam.length - 1] = [ultimo[0], Math.max(ultimo[1], fim)];
    } else {
      restam.push([inicio, fim]);
    }
  }
  p.soltos = restam;
}

/** O início seguido cresceu até `bytes` (nunca anda para trás). */
export function cresceu(p: PedacosNoDisco, bytes: number): void {
  p.seguidos = Math.max(p.seguidos, Math.min(Math.floor(bytes), p.total));
  arrumar(p);
}

/** Um pedaço [inicio, fim) já está no disco, com um buraco antes dele. */
export function chegou(p: PedacosNoDisco, inicio: number, fim: number): void {
  const de = Math.max(0, Math.floor(inicio));
  const ate = Math.min(Math.floor(fim), p.total);
  if (ate <= de) return;
  p.soltos.push([de, ate]);
  arrumar(p);
}

/** O ficheiro está todo no disco. */
export function concluir(p: PedacosNoDisco): void {
  p.seguidos = p.total;
  p.soltos = [];
}

/** Até onde há bytes seguidos a partir de `cursor` (o próprio `cursor` quando não há nenhum). */
export function prontoDesde(p: PedacosNoDisco, cursor: number): number {
  if (cursor < p.seguidos) return p.seguidos;
  for (const [inicio, fim] of p.soltos) {
    if (cursor >= inicio && cursor < fim) return fim;
  }
  return cursor;
}

/** O byte `offset` está num pedaço solto (para o relatório: o AVPlayer foi lá buscá-lo). */
export function numSolto(p: PedacosNoDisco, offset: number): boolean {
  return p.soltos.some(([inicio, fim]) => offset >= inicio && offset < fim);
}
