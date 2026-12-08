import type { ParametrosDoAlbum } from '../screens/AlbumScreen';

/**
 * Abrir um álbum (26/11, item 15 do plano de melhorias): a página `Album`, com o
 * deslizar nativo (8/12, o plano da fluidez: a capa já não voa do cartão). Para
 * todos os sítios que abriam a folha: os lançamentos e a pesquisa da Home, a
 * discografia do artista, os álbuns guardados e os álbuns mandados numa conversa.
 * `no` (o cartão tocado) fica na assinatura porque quem chama ainda o passa.
 */
export function abrirAlbum(
  navigation: { navigate: (rota: string, params: object) => void },
  album: ParametrosDoAlbum,
  _no?: unknown,
): void {
  navigation.navigate('Album', album);
}
