import { create } from 'zustand';
import { estadoDoMicrofone, haEscuta, ouvir, pararDeOuvir, pedirMicrofone } from '../../modules/duotone-escuta';
import { procurarNoYouTube } from '../api/descoberta';
import {
  deBase64ParaSom, gerarAssinatura, lerResposta, pedidoDoReconhecimento, SEGUNDOS_A_GRAVAR, uuidQualquer,
  type MusicaReconhecida,
} from '../lib/assinaturaDoSom';
import type { Track } from '../types';
import { useConnectivity } from './connectivity';
import { useOuvirJuntos } from './ouvirJuntos';
import { usePlayer } from './player';

/**
 * "What's playing?" (7/12, item 5 das ideias de outras apps: o Metrolist): ouvir 12 s
 * do microfone, reconhecer a música e encontrá-la no catálogo para a tocar ou guardar.
 *
 * - A música do Duotone pausa enquanto se ouve (senão o microfone ouvia-a a ela) e
 *   volta a tocar ao fechar, se não se tocou a encontrada. Numa Jam não se pausa: a
 *   pausa era da sala toda.
 * - Um pedido ao serviço por tentativa, e uma pesquisa no catálogo quando encontra
 *   (pelo `procurarNoYouTube`, o resolvedor com confiança das prateleiras, com a
 *   procura guardada no aparelho). Nada ao Supabase.
 * - Sem rede ou sem o módulo no binário, o botão nem aparece (`podeReconhecer`).
 */
export type FaseDoReconhecimento = 'parado' | 'a-ouvir' | 'a-procurar' | 'encontrada' | 'nada' | 'sem-microfone' | 'erro';

type Estado = {
  fase: FaseDoReconhecimento;
  musica: MusicaReconhecida | null;
  /** A mesma música no catálogo; `null` enquanto se procura ou se não há com confiança. */
  faixa: Track | null;
  aProcurarFaixa: boolean;
  /** Quando começou a ouvir (para a contagem da folha). */
  desde: number | null;
};

const PARADO: Estado = { fase: 'parado', musica: null, faixa: null, aProcurarFaixa: false, desde: null };
export const useReconhecimento = create<Estado>(() => PARADO);

const ESPERA_DO_SERVICO_MS = 15_000;
/** O cliente que o pedido diz ser: o do SongRec (o serviço só responde a clientes que conhece). */
const AGENTE = 'Dalvik/2.1.0 (Linux; U; Android 13; Pixel 7 Build/TQ3A.230805.001)';

let tentativa = 0;
let retomarAoFechar = false;

export function podeReconhecer(): boolean {
  return haEscuta() && !useConnectivity.getState().offline;
}

async function perguntarAoServico(base64: string): Promise<MusicaReconhecida | null> {
  // Uma volta ao ciclo antes do cálculo (~0,1 a 1 s): a folha mostra "Searching…" primeiro.
  await new Promise((r) => setTimeout(r, 0));
  const assinatura = gerarAssinatura(deBase64ParaSom(base64));
  const { url, corpo } = pedidoDoReconhecimento(assinatura, Date.now(), uuidQualquer(), uuidQualquer());
  const controlo = new AbortController();
  const prazo = setTimeout(() => controlo.abort(), ESPERA_DO_SERVICO_MS);
  try {
    const resposta = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Language': 'en_US', 'User-Agent': AGENTE },
      body: corpo,
      signal: controlo.signal,
    });
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    return lerResposta(await resposta.json());
  } finally {
    clearTimeout(prazo);
  }
}

/** Ouve, reconhece e procura no catálogo. Uma tentativa nova cancela a anterior. */
export async function reconhecer(): Promise<void> {
  const minha = ++tentativa;
  const viva = () => minha === tentativa;
  useReconhecimento.setState({ ...PARADO, fase: 'a-ouvir' });

  let permissao = estadoDoMicrofone();
  if (permissao === 'undetermined') permissao = (await pedirMicrofone()) ? 'granted' : 'denied';
  if (!viva()) return;
  if (permissao !== 'granted') { useReconhecimento.setState({ fase: 'sem-microfone' }); return; }

  const p = usePlayer.getState();
  if (p.isPlaying && !useOuvirJuntos.getState().sessao) {
    retomarAoFechar = true;
    await p.togglePlay();
  }
  if (!viva()) return;
  useReconhecimento.setState({ fase: 'a-ouvir', desde: Date.now() });

  let som: string;
  try {
    som = await ouvir(SEGUNDOS_A_GRAVAR);
  } catch {
    if (viva()) useReconhecimento.setState({ fase: 'erro' });
    return;
  }
  if (!viva()) return;
  useReconhecimento.setState({ fase: 'a-procurar' });

  let musica: MusicaReconhecida | null;
  try {
    musica = await perguntarAoServico(som);
  } catch {
    if (viva()) useReconhecimento.setState({ fase: 'erro' });
    return;
  }
  if (!viva()) return;
  if (!musica) { useReconhecimento.setState({ fase: 'nada' }); return; }

  useReconhecimento.setState({ fase: 'encontrada', musica, aProcurarFaixa: true });
  const faixa = await procurarNoYouTube({ titulo: musica.titulo, artista: musica.artista, duracaoS: null }).catch(() => null);
  if (!viva()) return;
  useReconhecimento.setState({
    faixa: faixa ? { ...faixa, artworkUrl: faixa.artworkUrl || musica.capa || faixa.artworkUrl } : null,
    aProcurarFaixa: false,
  });
}

/**
 * Fecha a folha: pára de ouvir e, se a música do Duotone foi pausada para ouvir e
 * não se tocou outra, volta a tocar.
 */
export function fecharReconhecimento(tocouOutra = false): void {
  tentativa++;
  pararDeOuvir();
  useReconhecimento.setState(PARADO);
  const retomar = retomarAoFechar && !tocouOutra;
  retomarAoFechar = false;
  const p = usePlayer.getState();
  if (retomar && p.current && !p.isPlaying) void p.togglePlay();
}
