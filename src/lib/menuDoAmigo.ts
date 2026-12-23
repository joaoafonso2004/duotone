/**
 * O menu de um amigo: o botão direito na lateral do PC e, desde 5/10, o toque
 * longo no Social do iPhone (PC, 2/10, maquete
 * `docs/mensagens-e-menu-do-amigo.html`): que ações há, por que ordem, com que
 * nome. O componente (`desktop/MenuDoAmigo.web.tsx`) só desenha e liga cada
 * `id` a uma função -- a regra dos menus das faixas (`lib/menuDaFaixa.ts`).
 *
 * Sem imports, para se testar em Node (`scripts/test-menu-do-amigo.ts`).
 */

import type { Track } from '../types';

/** O que a presença diz que um amigo está a ouvir (o `currentlyPlaying`). */
export type FaixaDaPresenca = {
  id?: string | null;
  source: 'youtube' | 'spotify';
  sourceId: string;
  title: string;
  artist: string | null;
  artworkUrl: string | null;
  durationSeconds: number | null;
};

/**
 * A música dele como uma faixa que se toca, põe na fila, guarda ou manda: só
 * os campos de uma `Track` (a presença traz também a posição e a hora, que
 * não são da música).
 */
export function faixaDoAmigo(f: FaixaDaPresenca | null | undefined): Track | null {
  if (!f?.sourceId || !f.title) return null;
  return {
    ...(f.id ? { id: f.id } : {}),
    source: f.source, sourceId: f.sourceId, title: f.title, artist: f.artist ?? null,
    album: null, artworkUrl: f.artworkUrl ?? null, durationSeconds: f.durationSeconds ?? null,
  };
}

export type AcaoDoAmigo =
  | 'ouvir' | 'tocar' | 'fila' | 'gostar'
  | 'mensagem' | 'perfil' | 'mistura' | 'jam' | 'partilhar'
  | 'fixar' | 'remover' | 'voces';

export type LinhaDoMenuDoAmigo = {
  id: AcaoDoAmigo;
  rotulo: string;
  /** Um nome do Ionicons. */
  icone: string;
  /** A primeira linha de cada grupo leva um separador por cima (menos a primeira de todas). */
  inicioDeGrupo?: boolean;
  perigo?: boolean;
};

export type SituacaoDoAmigo = {
  nome: string;
  /** A música que ele está a ouvir, se estiver. */
  faixa: { titulo: string } | null;
  /** Ele tem um Jam aberto: "ouvir com ele" é entrar nele. */
  temJam: boolean;
  /** A música dele já está nas tuas Liked Songs. */
  faixaGuardada: boolean;
  /** Tu estás num Jam: convida-se para ele em vez de abrir outro. */
  estouNumJam: boolean;
  /** Tens alguma coisa a tocar (para lha mandares). */
  tenhoFaixa: boolean;
  /** Ele já está fixado na lateral. */
  fixado: boolean;
  /**
   * No iPhone não há lateral para fixar (5/10: o mesmo menu passou ao toque
   * longo de um amigo no Social do iPhone). Sem nada, PC.
   */
  plataforma?: 'ios' | 'pc';
  /**
   * Ele está na mesma Jam que tu (o botão direito num participante, 24/10):
   * ouvir com ele e convidá-lo para a Jam já não dizem nada.
   */
  naTuaJam?: boolean;
  /** O menu abriu no perfil dele (22/12, iPhone): em vez de lá voltar, leva a "You two". */
  noPerfil?: boolean;
};

export function opcoesDoMenuDoAmigo(s: SituacaoDoAmigo): LinhaDoMenuDoAmigo[] {
  const linhas: LinhaDoMenuDoAmigo[] = [];
  // A música dele só existe se ele estiver a ouvir alguma coisa.
  if (s.faixa) {
    if (!s.naTuaJam) linhas.push({ id: 'ouvir', rotulo: s.temJam ? `Join ${s.nome}'s Jam` : `Listen along with ${s.nome}`, icone: 'headset-outline' });
    linhas.push(
      { id: 'tocar', rotulo: 'Play this song', icone: 'play-outline' },
      { id: 'fila', rotulo: 'Add to queue', icone: 'list-outline' },
      { id: 'gostar', rotulo: s.faixaGuardada ? 'Remove from Liked Songs' : 'Add to Liked Songs', icone: s.faixaGuardada ? 'heart' : 'heart-outline' },
    );
  }
  linhas.push(
    { id: 'mensagem', rotulo: 'Send message', icone: 'chatbubble-outline', inicioDeGrupo: true },
    s.noPerfil ? { id: 'voces', rotulo: 'You two', icone: 'sparkles-outline' } : { id: 'perfil', rotulo: 'View profile', icone: 'person-outline' },
    { id: 'mistura', rotulo: 'Play a mix of you two', icone: 'git-merge-outline' },
  );
  if (!s.naTuaJam) linhas.push({ id: 'jam', rotulo: s.estouNumJam ? 'Invite to your Jam' : `Start a Jam with ${s.nome}`, icone: 'people-circle-outline' });
  if (s.tenhoFaixa) linhas.push({ id: 'partilhar', rotulo: "Send what you're playing", icone: 'paper-plane-outline' });
  if (s.plataforma !== 'ios') linhas.push({ id: 'fixar', rotulo: s.fixado ? 'Unpin from sidebar' : 'Pin to sidebar', icone: s.fixado ? 'pin' : 'pin-outline', inicioDeGrupo: true });
  linhas.push({ id: 'remover', rotulo: 'Remove friend', icone: 'person-remove-outline', perigo: true, inicioDeGrupo: s.plataforma === 'ios' });
  // O primeiro de todos não leva separador por cima.
  if (linhas[0]) linhas[0] = { ...linhas[0], inicioDeGrupo: false };
  return linhas;
}

/**
 * Onde o menu abre: no rato, mas sempre dentro da janela (com folga). Perto do
 * fundo abre para cima do rato, perto da direita para a esquerda.
 */
export function posicaoDoMenu(
  rato: { x: number; y: number },
  menu: { largura: number; altura: number },
  janela: { largura: number; altura: number },
  folga = 8,
): { x: number; y: number } {
  let x = rato.x, y = rato.y;
  if (x + menu.largura > janela.largura - folga) x = rato.x - menu.largura;
  if (y + menu.altura > janela.altura - folga) y = rato.y - menu.altura;
  x = Math.max(folga, Math.min(x, janela.largura - menu.largura - folga));
  y = Math.max(folga, Math.min(y, janela.altura - menu.altura - folga));
  return { x, y };
}

/**
 * Onde abre o painel de uma linha do menu (o "Add to playlist ›" do PC, 24/10):
 * colado à direita do menu, com o topo à altura da linha; sem espaço à
 * direita, à esquerda. Perto do fundo sobe o que for preciso para caber.
 */
export function posicaoDoSubmenu(
  linha: { topo: number },
  menu: { esquerda: number; direita: number },
  painel: { largura: number; altura: number },
  janela: { largura: number; altura: number },
  folga = 8,
): { x: number; y: number } {
  const espaco = 4;
  // O painel tem o mesmo enchimento do menu: subir 6 põe a 1.ª linha dele ao lado da linha que o abriu.
  const enchimento = 6;
  let x = menu.direita + espaco;
  if (x + painel.largura > janela.largura - folga) x = menu.esquerda - espaco - painel.largura;
  x = Math.max(folga, Math.min(x, janela.largura - painel.largura - folga));
  const y = Math.max(folga, Math.min(linha.topo - enchimento, janela.altura - painel.altura - folga));
  return { x, y };
}

/**
 * O rato vai a caminho do painel do lado? (23/12, o "triângulo seguro" dos menus da
 * Amazon). Ir de "Add to playlist" ao painel em diagonal passa por cima das linhas de
 * baixo, e cada uma fechava-o. Vai a caminho quem está dentro do triângulo entre o ponto de
 * há pouco (`antes`) e os dois cantos do lado do painel que está mais perto; parado, não.
 */
export function vaiACaminhoDoPainel(
  antes: { x: number; y: number },
  agora: { x: number; y: number },
  painel: { esquerda: number; direita: number; topo: number; fundo: number },
  folga = 12,
): boolean {
  const aDireita = painel.esquerda >= antes.x;
  const borda = aDireita ? painel.esquerda : painel.direita;
  const andou = aDireita ? agora.x - antes.x : antes.x - agora.x;
  const falta = Math.abs(borda - antes.x);
  if (andou < 2 || falta === 0) return false;
  const parte = Math.min(1, andou / falta);
  const cima = antes.y + (painel.topo - folga - antes.y) * parte;
  const baixo = antes.y + (painel.fundo + folga - antes.y) * parte;
  return agora.y >= cima && agora.y <= baixo;
}
