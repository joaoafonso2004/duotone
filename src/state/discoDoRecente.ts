import AsyncStorage from '@react-native-async-storage/async-storage';
import { pesquisarNoYtMusicCru } from '../api/ytMusic';
import { chaveDoTitulo } from '../lib/albunsDoArtista';
import { lerAlbunsDaPesquisa, type AlbumEncontrado } from '../lib/pesquisaPorTipo';
import { chaveDoRecente, registarRecente, videosDasCapas } from '../lib/recentes';
import { faixasDoDisco } from './acoesDoDisco';
import { chaveDosRecentes, useRecentes } from './recentes';

/** Quantos discos com o mesmo nome se abrem à procura do certo. */
const MAXIMO_DE_CANDIDATOS = 3;

/**
 * O disco de um recente guardado só com o nome (28/12, o João: "the album is empty when
 * I click on it through jump back in"). Até à 9.6.2 a origem de um disco não levava o id.
 *
 * O nome não chega (há muitos discos iguais): as capas do recente são as miniaturas das
 * músicas que tocaram, e o disco certo é o que tem uma delas. Uma pesquisa e até três
 * leituras, uma vez: o recente fica com o id. Sem certeza, `null`.
 */
export async function discoDoRecente(nome: string): Promise<AlbumEncontrado | null> {
  try {
    const chave = chaveDoRecente({ tipo: 'album', nome });
    const antigo = useRecentes.getState().lista.find((r) => r.chave === chave);
    const videos = new Set(videosDasCapas(antigo?.capas ?? []));
    if (!antigo || !videos.size) return null;
    const alvo = chaveDoTitulo(nome);
    const candidatos = lerAlbunsDaPesquisa(await pesquisarNoYtMusicCru(nome, 'albuns'))
      .filter((a) => (alvo ? chaveDoTitulo(a.titulo) === alvo : a.titulo.trim() === nome.trim()))
      .slice(0, MAXIMO_DE_CANDIDATOS);
    for (const a of candidatos) {
      const faixas = await faixasDoDisco(a.id).catch(() => []);
      if (!faixas.some((t) => videos.has(t.sourceId))) continue;
      const { conta, lista } = useRecentes.getState();
      const nova = registarRecente(lista, { tipo: 'album', nome, id: a.id, capas: a.capa ? [a.capa] : antigo.capas, quando: Date.now() });
      useRecentes.setState({ lista: nova });
      if (conta) void AsyncStorage.setItem(chaveDosRecentes(conta), JSON.stringify(nova)).catch(() => {});
      return a;
    }
    return null;
  } catch {
    return null;
  }
}
