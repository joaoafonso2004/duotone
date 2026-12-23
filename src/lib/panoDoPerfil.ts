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

/** Quanto o tecido desenrola para se ajustar a capa (Edit profile), em pontos da maquete. */
export const PUXAR_PARA_AJUSTAR = 128;
/** O fim do tecido em repouso, na maquete: a dobra e o raio do rolo. */
const FIM_DO_TECIDO = 391;

/** O que desenrola neste ecrã: num iPhone baixo desenrola menos, para não tapar o painel de baixo. */
export function puxarParaAjustar(largura: number, altura: number, painel: number): number {
  const cabe = (altura - painel - 16) / (largura / LARGURA) - FIM_DO_TECIDO;
  return Math.round(Math.max(0, Math.min(PUXAR_PARA_AJUSTAR, cabe)));
}

/** A largura da fotografia (3:2) no ecrã com o tecido puxado: é por ela que o dedo a arrasta (`FisicaDoPano.pose`). */
export function larguraDaCapaPuxada(largura: number, puxado: number): number {
  const altura = 418 + (470 + Math.max(0, puxado - 100) * 0.9 + 26 - 418) * Math.min(1, puxado / 100);
  return (altura * 1.5 * largura) / LARGURA;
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

/** Onde a capa de uma playlist vai impressa no tecido, na maquete (`naCapa` em ShaderDoPano.swift). */
export const CAPA_NO_PANO = { x: 126, y: 120, lado: 188 };
/** A altura da fotografia no tecido em repouso, na maquete (`FisicaDoPano.pose`): o recorte faz-se nesta forma. */
export const ALTURA_DA_FOTO_NO_PANO = 418;
/** Onde o nome começa, abaixo da fita, na maquete. */
const NOME_Y = 414;
/** O que se vê por trás do tecido enquanto ele não desenrola: acaba antes da fita, que o tapa sempre. */
const FUNDO_DA_FOTO = 330;

export type LugaresDaPagina = {
  medidas: MedidasDoPano; altura: number;
  nomeY: number;
  capa: { x: number; y: number; lado: number };
  alturaDaFoto: number;
  fundoDaFoto: number;
};

/**
 * O mesmo tecido como topo do artista e das playlists (23/12, as versões A de
 * `docs/seda-na-app-maquete.html`). Não há cara: só o que o pano mede e onde o resto começa.
 */
export function lugaresDaPagina(largura: number, topo: number): LugaresDaPagina {
  const k = largura / LARGURA, p = (x: number) => Math.round(x * k);
  // Os botões destas páginas têm 40 e estão a 8 da área segura (`ESPACO_DO_HEROI`).
  const fim = topo + 8 + 20 + ABAIXO_DO_CENTRO;
  return {
    medidas: { fim, caraX: 0, caraY: 0, caraLado: 1, barraX: 0, barraY: 0, barraLado: 1 },
    altura: p(ALTURA_DA_TELA), nomeY: Math.max(p(NOME_Y), fim + 60),
    capa: { x: CAPA_NO_PANO.x * k, y: CAPA_NO_PANO.y * k, lado: CAPA_NO_PANO.lado * k },
    alturaDaFoto: ALTURA_DA_FOTO_NO_PANO * k, fundoDaFoto: p(FUNDO_DA_FOTO),
  };
}
/** A forma do que se vê da fotografia, para o recorte (`recorteEmPartes`). */
export const RACIO_NO_PANO = LARGURA / ALTURA_DA_FOTO_NO_PANO;
/** Enrola o tecido até à barra (a pesquisa e a edição de uma playlist), em pontos da maquete. */
export const ENROLADO = -300;
