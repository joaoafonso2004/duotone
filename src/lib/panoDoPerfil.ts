/**
 * O perfil em tecido do iPhone (22/12, `docs/perfil-tecido-maquete.html`): onde cada peça fica. O que
 * mexe (o tecido, a cara a encolher, o nome a acender-se na barra) é do nativo, em
 * `modules/duotone-pano`; isto dá-lhe as medidas deste ecrã, e ao React o lugar do que rola.
 *
 * A maquete é de um ecrã de 440 pontos: o que é do tecido cresce com a largura, e o que é da barra
 * mede-se a partir da área segura.
 *
 * Sem imports: `scripts/test-pano-do-perfil.ts`.
 */

/** O que o nativo recebe, em pontos (`MedidasDoPano` em DuotonePanoView.swift). */
export type MedidasDoPano = {
  /** Onde o tecido enrolado acaba, em cima. */
  fim: number;
  caraX: number; caraY: number; caraLado: number;
  barraX: number; barraY: number; barraLado: number;
};

export type LugaresDoPano = MedidasDoPano & {
  /** A tela do tecido: cabe-lhe o que se puxa para baixo. */
  altura: number;
  /** Onde o nome começa, na página. */
  nomeY: number;
  /** O meio da barra, e onde o nome começa nela. */
  centro: number;
  nomeX: number;
};

/** A largura para que a maquete foi desenhada, e a da tela dela. */
const LARGURA = 440;
const ALTURA_DA_TELA = 760;
const CARA_Y = 318;
/** Da cara ao nome, na página. */
const DA_CARA_AO_NOME = 16;
/** Do meio dos botões ao fim do tecido enrolado. */
const ABAIXO_DO_CENTRO = 31;
const BARRA_LADO = 42;

export function lugaresDoPano(o: {
  largura: number;
  /** A área segura de cima. */
  topo: number;
  /** Com o voltar, a cara fica ao lado dele. */
  voltar: boolean;
  margem: number;
  botao: number;
  espaco: number;
  caraLado: number;
}): LugaresDoPano {
  const k = o.largura / LARGURA;
  // Os botões de vidro estão a 8 da área segura (`BotoesDoPerfil`).
  const centro = o.topo + 8 + o.botao / 2;
  const caraY = Math.round(CARA_Y * k);
  const barraX = o.margem + (o.voltar ? o.botao + o.espaco : 0);
  return {
    fim: centro + ABAIXO_DO_CENTRO,
    caraX: o.margem, caraY, caraLado: o.caraLado,
    barraX, barraY: centro - BARRA_LADO / 2, barraLado: BARRA_LADO,
    altura: Math.round(ALTURA_DA_TELA * k),
    nomeY: caraY + o.caraLado + DA_CARA_AO_NOME,
    centro,
    nomeX: barraX + BARRA_LADO + 12,
  };
}

/** As três cores da seda do perfil, de 0 a 1, para o nativo. */
export function coresDoPano(paleta: readonly { r: number; g: number; b: number }[] | null): number[] | null {
  if (!paleta || paleta.length < 3) return null;
  return paleta.slice(0, 3).flatMap((c) => [c.r / 255, c.g / 255, c.b / 255]);
}

/** O que o nativo contou enquanto o tecido mexeu. */
export type MedidaDoPano = { fotogramas: number; falhados: number; hz: number; gpuMs: number; escala: number };

/** Os fotogramas por segundo que se viram: os do ecrã, menos os que se perderam. */
export function fotogramasPorSegundo(m: MedidaDoPano): number {
  const total = m.fotogramas + m.falhados;
  return total > 0 ? Math.round((m.hz * m.fotogramas) / total) : 0;
}

export function linhaDoPano(m: MedidaDoPano): string {
  return `perfil em tecido: ${fotogramasPorSegundo(m)} fps de ${m.hz}, ${m.falhados} de ${m.fotogramas} atrasados, ${m.gpuMs} ms de GPU, a ${m.escala}x`;
}
