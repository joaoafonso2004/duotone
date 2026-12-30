import type { SessaoDeEscuta } from '../api/ouvirJuntos';
import type { usePlayer } from '../state/player';
import { TOLERANCIA_MS } from './sincronizacao';

type Player = ReturnType<typeof usePlayer.getState>;

/** Aplica uma confirmação do servidor sem a transformar noutro comando.
 * O anfitrião e o convidado usam exactamente esta operação. */
export async function seguirSessao(
  sessao: SessaoDeEscuta,
  anterior: SessaoDeEscuta | null,
  porta: {
    player: () => Player;
    vigente: () => boolean;
    posicaoAgora: () => number | null;
    guardarRetoma: (ms: number) => void;
    /** Esta música entrou há pouco por uma passagem do AutoMix, ou a sala mudou agora de velocidade (30/12): já se ouve, e no sítio. */
    jaVaiNoSitio?: () => boolean;
    posicaoDaqui?: () => number | null;
  },
): Promise<void> {
  if (!porta.vigente()) return;
  const alvo = sessao.track;
  if (!alvo) { porta.player().pausePlayback(); return; }
  let p = porta.player();
  if (p.current?.sourceId !== alvo.sourceId || p.current.source !== alvo.source) {
    const carregamento = p.playTrack(alvo, [alvo], false, true);
    // A selecção Jam é síncrona. Aplicar a pausa antes de devolver a vez ao
    // React impede um ficheiro já em cache de arrancar no primeiro render.
    if (porta.vigente() && porta.player().current?.sourceId === alvo.sourceId) {
      porta.player()._sincronizarPausa(sessao.aTocar);
    }
    await carregamento;
  }
  // Sair ou receber outra faixa durante o carregamento invalida a confirmação.
  if (!porta.vigente()) return;
  p = porta.player();
  if (p.current?.sourceId !== alvo.sourceId || p.current.source !== alvo.source) return;
  // Forçar, e não sincronizar: a confirmação é uma ordem, e quem a aplica não
  // sabe em que estado o motor ficou. Ver `_forcarReproducao`.
  // Durante a troca os controlos ainda podem pertencer ao ficheiro anterior.
  // A intenção/autoplay prepara a nova fonte; a ordem ao motor só é segura
  // quando essa fonte está montada.
  // Já a tocar, por uma passagem ou só com outra velocidade: a confirmação não lhe volta a mandar tocar, que se ouvia.
  const jaSeOuve = sessao.aTocar && p.isPlaying && !!porta.jaVaiNoSitio?.();
  if (jaSeOuve) { /* nada a mandar */ }
  else if (p.activeBackend === 'resolving') p._sincronizarPausa(sessao.aTocar);
  else p._forcarReproducao(sessao.aTocar);
  // Retomar TAMBÉM é um comando de posição.
  //
  // O `retomar_sessao` mexe no `started_at` e deixa o `paused_position_ms`
  // quieto, por isso a primeira metade desta conta não dispara. E como o
  // `anterior.aTocar` é falso -- estava em pausa, é esse o ponto de partida --
  // a segunda metade também não disparava, e ninguém fazia seek: cada
  // telemóvel despausava quando o SEU evento chegava, e a diferença entre as
  // chegadas ficava lá para o resto da faixa. Ora um à frente, ora o outro,
  // conforme a rede do dia.
  const comandoDePosicao = anterior?.id === sessao.id && anterior.track?.sourceId === alvo.sourceId && (
    anterior.pausadaEmMs !== sessao.pausadaEmMs ||
    (sessao.aTocar && anterior.comecouEmServidor !== sessao.comecouEmServidor)
  );
  const posicao = porta.posicaoAgora();
  if (posicao != null && (!sessao.aTocar || comandoDePosicao)) {
    // O anfitrião a acertar a posição da que entrou: quem já lá está não salta.
    const daqui = jaSeOuve ? porta.posicaoDaqui?.() ?? posicao : null;
    if (daqui != null && Math.abs(daqui - posicao) <= TOLERANCIA_MS) return;
    porta.guardarRetoma(posicao);
    // Quem já tinha chegado ao fim está parado, e mudar de sítio não o põe a tocar (24/12).
    const estavaNoFim = p.durationMs > 0 && p.positionMs >= p.durationMs - 1500;
    await p.seekTo(posicao, true);
    if (estavaNoFim && sessao.aTocar && porta.vigente() && porta.player().activeBackend !== 'resolving') porta.player()._forcarReproducao(true);
  }
}
