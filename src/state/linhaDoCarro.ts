import { Platform } from 'react-native';
import { definirLinhaDoAlbum } from '../../modules/duotone-remote-commands';
import { linhaDoNowPlaying, rotuloDaOrigem, ROTULO_DO_JAM } from '../lib/origemDaFila';
import { trackKey } from '../lib/shuffle';
import { albumDaFaixa, useCatalogoDeFaixas } from './catalogoDeFaixas';
import { useOuvirJuntos } from './ouvirJuntos';
import { usePlayer } from './player';

/**
 * O álbum no Now Playing do sistema (23/12, um utilizador no carro: "for some reason
 * Duotone chooses “from search” instead of the real album name"). O campo é o do álbum, e
 * leva o nome dele quando se sabe; a origem fica para quando não se sabe.
 *
 * A linha de origem no Now Playing do sistema (3/12, plano H2/H3, a maquete
 * `docs/carro-maquete.html`): no carro e no ecrã bloqueado, a terceira linha diz de
 * onde vem a música, com a mesma frase do topo do leitor (`rotuloDaOrigem`). Só iPhone;
 * escreve só quando a frase muda. Sem o binário novo (`setAlbumLine`), não faz nada.
 */
let ligada = false;

/** O que veio com a música (o YouTube Music diz o disco certo) antes do catálogo, que às vezes dá uma coletânea. */
function albumAgora(): string {
  const faixa = usePlayer.getState().current;
  if (!faixa || faixa.source === 'podcast') return '';
  return faixa.album?.trim() || albumDaFaixa(faixa) || '';
}

function linhaAgora(): string {
  const album = albumAgora();
  if (album) return album;
  if (useOuvirJuntos.getState().sessao) return linhaDoNowPlaying(ROTULO_DO_JAM);
  const s = usePlayer.getState();
  if (!s.current) return '';
  const chave = trackKey(s.current);
  return linhaDoNowPlaying(rotuloDaOrigem(s.origemDaFila, { sugerida: s.sugeridas.includes(chave), doRadio: s.doRadio.includes(chave) }));
}

/** No arranque (`App.tsx`). */
export function ligarLinhaDoCarro(): void {
  if (ligada || Platform.OS !== 'ios') return;
  ligada = true;
  let ultima: string | null = null;
  let faixa: unknown = null;
  const aplicar = () => {
    const s = usePlayer.getState();
    const linha = linhaAgora();
    // A cada música nova reescreve-se (o expo-video limpa o Now Playing ao trocar).
    if (linha === ultima && s.current === faixa) return;
    ultima = linha;
    faixa = s.current;
    definirLinhaDoAlbum(linha);
  };
  usePlayer.subscribe((s, p) => {
    if (s.current !== p.current || s.origemDaFila !== p.origemDaFila || s.sugeridas !== p.sugeridas || s.doRadio !== p.doRadio) aplicar();
  });
  // O catálogo pode responder já com a música a tocar.
  useCatalogoDeFaixas.subscribe((s, p) => { if (s.versao !== p.versao) aplicar(); });
  useOuvirJuntos.subscribe((s, p) => { if (!!s.sessao !== !!p.sessao) aplicar(); });
  aplicar();
}
