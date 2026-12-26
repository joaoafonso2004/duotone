/**
 * Muitas mudanças seguidas, um só trabalho (26/12, dos gargalos de desempenho).
 *
 * O catálogo identifica as músicas uma a uma, doze por lote, e cada uma subia a versão que
 * a lista dos artistas ouve: a biblioteca inteira era agrupada outra vez doze vezes (em
 * Node ~60 ms cada, com 2670 músicas), mesmo com os Artists escondidos. Agora:
 *  - a primeira mudança depois de um sossego vale logo (o que a tabela partilhada traz de
 *    uma vez, a música que se acabou de tocar);
 *  - as que vêm a seguir juntam-se, e valem quando param `quietoMs`;
 *  - um varrimento longo nunca espera mais do que `tetoMs`.
 * Quem corre passa por `quando` (no iPhone, depois de o ecrã parar de se mexer).
 *
 * Sem imports: `scripts/test-assentar.ts`.
 */
export type Assentador = { mudou(): void; largar(): void };

export function criarAssentador(
  correr: () => void,
  { quietoMs = 3000, tetoMs = 30_000, quando = (fn: () => void) => { fn(); return { cancel() {} }; }, agora = () => Date.now() }: {
    quietoMs?: number; tetoMs?: number; quando?: (fn: () => void) => { cancel(): void }; agora?: () => number;
  } = {},
): Assentador {
  let espera: ReturnType<typeof setTimeout> | null = null;
  let aVez: { cancel(): void } | null = null;
  let ultimaMudanca = -Infinity, porValerDesde: number | null = null;
  const valer = () => {
    if (espera) { clearTimeout(espera); espera = null; }
    // Já há uma à espera de vez: leva esta mudança também.
    if (aVez) return;
    let correu = false;
    const vez = quando(() => { correu = true; aVez = null; porValerDesde = null; correr(); });
    if (!correu) aVez = vez;
  };
  return {
    mudou() {
      const t = agora();
      const sossego = t - ultimaMudanca >= quietoMs;
      ultimaMudanca = t;
      porValerDesde ??= t;
      if (sossego || t - porValerDesde >= tetoMs) { valer(); return; }
      if (aVez) return;
      if (espera) clearTimeout(espera);
      espera = setTimeout(valer, quietoMs);
    },
    largar() {
      if (espera) clearTimeout(espera);
      espera = null;
      aVez?.cancel();
      aVez = null;
    },
  };
}
