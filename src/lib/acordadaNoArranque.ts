/**
 * A app acordada enquanto uma música arranca (21/12, o João: "clicava numa
 * música para tocar e começava o download e eu desligava logo o telemóvel, ela
 * não começava. Tinha que abrir o telemóvel e esperar").
 *
 * Antes de o som sair, o iOS não vê a app a tocar e suspende-a uns segundos
 * depois de o ecrã apagar: o download, o motor e o JS ficavam parados até ela
 * voltar a abrir, e aí o watchdog trocava para o ficheiro (os `primeira_nota`
 * de ~8,5 s da 9.0.1). Uma tarefa de segundo plano do iOS (cerca de 30 s) dá-lhe
 * o tempo de arrancar; quando o som sai, é o modo de áudio que a mantém viva.
 *
 * Segura-se ao pedir uma faixa e ao trocar para o ficheiro; larga-se quando a
 * posição avança com o motor a tocar, na pausa, ao desistir e ao desmontar.
 * O prazo larga sozinho, antes do limite do iOS, se nada disso chegar.
 */

export type PonteDoArranque = {
  /** Começa a tarefa do iOS (o nativo não abre outra se já houver uma). */
  segurar(): void;
  largar(): void;
};

type Relogio = {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
};

/** Abaixo dos ~30 s que o iOS dá, para largar antes de ele a cortar. */
export const PRAZO_DO_ARRANQUE_MS = 25_000;

export function criarAcordadaNoArranque(
  ponte: PonteDoArranque | null,
  relogio: Relogio = {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  },
) {
  let segura = false;
  let prazo: unknown = null;

  const largar = (): void => {
    if (prazo != null) {
      relogio.clearTimeout(prazo);
      prazo = null;
    }
    if (!segura) return;
    segura = false;
    try { ponte?.largar(); } catch { /* sem módulo */ }
  };

  const segurar = (): void => {
    if (!ponte) return;
    if (prazo != null) relogio.clearTimeout(prazo);
    prazo = relogio.setTimeout(largar, PRAZO_DO_ARRANQUE_MS);
    segura = true;
    // Sempre ao nativo: se o iOS já tinha acabado a anterior, abre outra.
    try { ponte.segurar(); } catch { /* sem módulo */ }
  };

  return {
    segurar,
    largar,
    get segura(): boolean {
      return segura;
    },
  };
}
