/**
 * Muitos toques seguidos no play/pausa (25/12, um amigo do João: "aquilo tipo bugava
 * quando se clicava muitas vezes").
 *
 * Cada toque mandava o motor parar ou tocar (com a descida e a subida do volume) e
 * redesenhava o leitor inteiro: com toques rápidos o símbolo ficava para trás. Agora são
 * duas coisas: o que se VÊ muda em cada toque, e o motor recebe o primeiro logo e, se
 * vierem mais, só a vontade final quando o dedo sossega. Um número par de toques acaba
 * onde começou, sem incomodar o motor. Numa Jam é também menos escritas.
 *
 * Sem imports: `scripts/test-toques-seguidos.ts`.
 */

/** Quanto tempo sem toques até o motor receber a vontade final. */
export const SOSSEGO_MS = 220;
/** Um fotograma: o símbolo aparece antes de o motor prender o JavaScript. */
export const DEPOIS_DO_DESENHO_MS = 16;

export type PortaDoPlay = {
  /** O que a app quer agora (a tocar?). */
  ler: () => boolean;
  alternar: () => Promise<void>;
  /** O que o botão mostra; `null`: o que a app disser. */
  mostrar: (aTocar: boolean | null) => void;
  /** A música: um toque dado numa não vale para a seguinte. */
  musica: () => string | null;
  esperar: (ms: number) => Promise<void>;
  agora: () => number;
};

export function criarToquesNoPlay(p: PortaDoPlay): () => void {
  let pedido: boolean | null = null;
  let deQual: string | null = null;
  let vezes = 0;
  let ultimo = 0;
  let aCorrer = false;

  async function correr(): Promise<void> {
    aCorrer = true;
    try {
      await p.esperar(DEPOIS_DO_DESENHO_MS);
      for (;;) {
        const vez = vezes;
        if (p.musica() !== deQual) break;
        if (pedido !== p.ler()) await p.alternar().catch(() => {});
        for (let falta = SOSSEGO_MS; falta > 0; falta = ultimo + SOSSEGO_MS - p.agora()) await p.esperar(falta);
        // Só se repete com um toque novo: uma ordem que não pegou (a rede, numa Jam) mostra a verdade.
        if (vez === vezes) break;
      }
    } finally {
      aCorrer = false;
      pedido = null;
      p.mostrar(null);
    }
  }

  return () => {
    const musica = p.musica();
    if (musica === null) return;
    pedido = !(pedido !== null && deQual === musica ? pedido : p.ler());
    deQual = musica;
    vezes++;
    ultimo = p.agora();
    p.mostrar(pedido);
    if (!aCorrer) void correr();
  };
}
