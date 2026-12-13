import { Platform } from 'react-native';
import { checkIsSaved, reporGuardadas, saveToLibrary, tirarDasGuardadas } from '../api/library';
import { avisarRemocao } from './avisoDeRemocao';
import { tituloDaFaixa } from './artistName';
import { savedKey, useSaved } from '../state/saved';
import type { Track } from '../types';

/**
 * Guarda ou tira da biblioteca, e devolve como ficou.
 *
 * **O estado muda no toque** (8/12, o João: "todos os botões com estados devem
 * alterar quando o user faz a ação, mesmo que só atualize depois"): a marca passa
 * já ao que se pediu, e todos os corações e rótulos que a leem mudam com ela. O
 * servidor confirma depois; uma falha repõe a marca de antes (e o erro segue).
 *
 * Faz-se o que se PEDIU, que é o contrário do que se via. Pergunta-se na mesma
 * ao servidor em que estado está (a marca local pode estar atrasada: outro
 * aparelho), mas só para não guardar duas vezes nem tirar o que lá não está.
 * Antes a pergunta decidia a ação: com a marca atrasada, carregar num coração
 * vazio tirava a música.
 */
export function alternarGuardada(track: Track): Promise<boolean> {
  // Um episódio de podcast (9/12) não entra nas Liked Songs: segue-se o podcast.
  if (track.source === 'podcast') return Promise.resolve(false);
  const chave = savedKey(track);
  const antes = useSaved.getState().keys.has(chave);
  const quer = !antes;
  useSaved.getState().markSaved(track, quer);
  // Dois toques seguidos no mesmo coração: o segundo espera pelo primeiro no
  // servidor (senão as duas perguntas viam o mesmo estado), e só o último toque
  // mexe na marca no fim.
  const meu = ++toques;
  ultimoToque.set(chave, meu);
  const marcar = (valor: boolean) => { if (ultimoToque.get(chave) === meu) useSaved.getState().markSaved(track, valor); };
  const trabalho = (emCurso.get(chave) ?? Promise.resolve()).catch(() => {}).then(async () => {
    try {
      const r = await checkIsSaved(track.source, track.sourceId);
      // A marca segue o que se FEZ: "guardada" sem id não se consegue tirar, e aí
      // guarda-se -- marcá-la como tirada deixava o coração vazio numa música que
      // acabou de ficar na biblioteca.
      const tirar = !quer && r.saved && !!r.trackId;
      const ficou = !tirar && (quer || r.saved);
      if (tirar) await tirarComAviso(track, r.trackId!);
      else if (ficou && !(r.saved && r.trackId)) await saveToLibrary(track);
      marcar(ficou);
      // No PC as páginas da biblioteca guardam a lista meia hora, e o coração da
      // barra do leitor tem estado próprio: os dois só releem com este evento, que
      // é o que os outros corações do desktop disparam. Sem ele, uma música
      // guardada na conversa só aparecia nas Saved Songs meia hora depois.
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('duotone:refresh-library'));
      }
      return ficou;
    } catch (e) {
      marcar(antes);
      throw e;
    }
  });
  emCurso.set(chave, trabalho);
  void trabalho.catch(() => {}).finally(() => { if (emCurso.get(chave) === trabalho) emCurso.delete(chave); });
  return trabalho;
}

let toques = 0;
const ultimoToque = new Map<string, number>();
const emCurso = new Map<string, Promise<boolean>>();

/** Tirar mostra o aviso com "Undo" (3/10); guardar não mostra nada. O "Undo" repõe a data de antes: a música volta ao lugar dela na lista. */
async function tirarComAviso(track: Track, trackId: string): Promise<void> {
  const tiradas = await tirarDasGuardadas([trackId]);
  avisarRemocao({
    texto: 'Removed from Liked Songs',
    detalhe: tituloDaFaixa(track),
    desfazer: async () => {
      await reporGuardadas(tiradas, [{ ...track, id: trackId }]);
      useSaved.getState().markSaved(track, true);
    },
  });
}

let aCarregar: Promise<void> | null = null;

/**
 * Garante que o conjunto das guardadas foi lido pelo menos uma vez.
 *
 * Ninguém o lê no arranque -- cada ecrã chama o `refresh()` quando precisa --, e
 * uma conversa aberta antes disso mostrava o coração vazio numa música que já
 * se tem. Um pedido só, por muitos corações que montem ao mesmo tempo. Acaba quando a
 * leitura acaba, bem ou mal (o `refresh` engole a falha).
 */
export function garantirGuardadas(): Promise<void> {
  if (useSaved.getState().loaded) return Promise.resolve();
  aCarregar ??= useSaved.getState().refresh().finally(() => { aCarregar = null; });
  return aCarregar;
}
