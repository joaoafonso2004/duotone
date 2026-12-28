import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { versoesNoCatalogo } from '../api/catalogo';
import { juntar } from '../api/higieneDaBiblioteca';
import { getLibrary, trackKey, upsertTracks } from '../api/library';
import { fichasDosVideos, pesquisarCancoesCru } from '../api/ytMusic';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { avisarErro, avisarRemocao } from '../lib/avisoDeRemocao';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { lerCancoes } from '../lib/cancoesDoYtMusic';
import {
  darVolta, dizClean, PESQUISAS_POR_DIA, type DaBiblioteca, type Troca,
} from '../lib/cleanNaBiblioteca';
import { chaveDoCorte } from '../lib/corteDaFaixa';
import { descarregarLista, situacaoDoDownloadDe, tirarDownload } from '../lib/descarregarFaixa';
import { chaveDaFaixa, fundirAjustes, velocidadeDaFaixa, vistoDaEdicao, type AjusteDaFaixa } from '../lib/equalizer';
import { explicitasPermitidas } from '../lib/explicitas';
import { idDaConta } from '../lib/idDaConta';
import { emRecuo } from '../lib/pedidosAoYouTube';
import { diaDe, gastar, type Orcamento } from '../lib/preencherArtistas';
import type { Track } from '../types';
import { useConnectivity } from './connectivity';
import { usePlayer } from './player';
import { queueTrackAdjustment } from './trackAdjustments';
import {
  anotarTrocasDeClean, avisarQueMudou, CHAVE_DO_DESFAZER, desfazerUltima, useVerificacaoDaBiblioteca, type Desfeita,
} from './verificacaoDaBiblioteca';
import { aprenderPares, paresConhecidos } from './versoesClean';

/**
 * As versões clean que já estavam nas playlists e nas Liked Songs passam às
 * explícitas, sozinhas (23/12). As regras e a volta são do
 * `lib/cleanNaBiblioteca.ts`; aqui está quem fala com a rede e o que acompanha a
 * troca: o lugar na playlist e a data (o `juntar_na_biblioteca` do Library
 * check), o EQ, a velocidade e o corte dessa música, e o download.
 *
 * Quando: 90 s depois de abrir e ao voltar à app, no máximo de 10 em 10 minutos,
 * só com a app à vista, com rede e fora do recuo do YouTube. Com o "Allow
 * explicit content" desligado não faz nada.
 *
 * Quanto custa: ao YouTube, um pedido por cada 50 músicas uma única vez, e uma
 * pesquisa por música que tenha versão explícita (até 200 por dia, de 5 em 5 s).
 * Ao Supabase, nada enquanto não troca; por volta com trocas, uma escrita por
 * música e uma releitura da biblioteca no fim.
 */
const CHAVE = 'duotone:clean-na-biblioteca:v1';
const TETO_DE_VISTAS = 10_000;
const ESPERA_AO_ABRIR_MS = 90_000;
const ENTRE_VOLTAS_MS = 10 * 60_000;

type Memoria = {
  vistas: string[]; orcamento: Orcamento | null;
  /** Downloads da clean que saem quando a explícita estiver no aparelho: `[clean, explícita]`. */
  porTirar: [string, string][];
};

let aCorrer = false;
let ultimaVolta = 0;
let ligado = false;

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const podeAgora = () => AppState.currentState === 'active' && !useConnectivity.getState().offline && !emRecuo() && explicitasPermitidas();
const comId = (sourceId: string) => ({ source: 'youtube', sourceId }) as Track;

async function lerMemoria(): Promise<Memoria> {
  try {
    const m = JSON.parse((await AsyncStorage.getItem(CHAVE)) ?? 'null');
    return {
      vistas: Array.isArray(m?.vistas) ? m.vistas : [],
      orcamento: m?.orcamento ?? null,
      porTirar: Array.isArray(m?.porTirar) ? m.porTirar : [],
    };
  } catch { return { vistas: [], orcamento: null, porTirar: [] }; }
}

/** A explícita com o título, o artista e o álbum que a música já tinha (sem o "(Clean)"). */
function faixaExplicita({ de, para, cancao }: Troca<Track>): Track {
  const { id: _daClean, ...antiga } = de.faixa;
  const dela = cancao && dizClean(de.faixa.title) ? { title: cancao.titulo, artist: cancao.artista || antiga.artist } : null;
  return {
    ...antiga, ...dela, sourceId: para, artworkUrl: `https://i.ytimg.com/vi/${para}/hqdefault.jpg`,
    durationSeconds: cancao?.duracaoSec ?? antiga.durationSeconds,
  };
}

/** O EQ, a velocidade, o início e o fim que se deram à clean valem para a explícita: é a mesma gravação. */
function levarAjustes(userId: string, de: Track, para: Track): void {
  const memoria = usePlayer.getState().ajustesPorFaixa;
  for (const chaveDe of [chaveDaFaixa, chaveDoCorte]) {
    let linha: AjusteDaFaixa | undefined = memoria[chaveDe(de)];
    if (chaveDe === chaveDaFaixa) {
      // A velocidade pode ter sido posta no outro aparelho (28/12), e lá a explícita pode já a ter.
      const rate = velocidadeDaFaixa(memoria, chaveDe(de));
      if (rate !== null && velocidadeDaFaixa(memoria, chaveDe(para)) === null) linha = { rate, ganhos: linha?.ganhos ?? null, visto: 0 };
    }
    if (!linha || memoria[chaveDe(para)]) continue;
    const value = { ...linha, visto: vistoDaEdicao(memoria, chaveDe(para), Date.now()) };
    usePlayer.setState((s) => ({ ajustesPorFaixa: fundirAjustes(s.ajustesPorFaixa, { [chaveDe(para)]: value }) }));
    queueTrackAdjustment(userId, chaveDe(para), value);
  }
}

/** O ficheiro da clean só sai depois de a explícita estar no aparelho, e nunca a meio de tocar. */
async function tirarDownloadsAntigos(m: Memoria): Promise<void> {
  const ficam: Memoria['porTirar'] = [];
  for (const [clean, explicita] of m.porTirar) {
    if (situacaoDoDownloadDe(comId(clean)) === 'nenhum') continue;
    if (situacaoDoDownloadDe(comId(explicita)) !== 'descarregada' || usePlayer.getState().current?.sourceId === clean) ficam.push([clean, explicita]);
    else await tirarDownload(clean).catch(() => {});
  }
  m.porTirar = ficam;
}

async function volta(): Promise<void> {
  if (aCorrer || Date.now() - ultimaVolta < ENTRE_VOLTAS_MS || !podeAgora()) return;
  if (useVerificacaoDaBiblioteca.getState().fase === 'a-verificar') return;
  aCorrer = true;
  ultimaVolta = Date.now();
  const memoria = await lerMemoria();
  const vistas = new Set(memoria.vistas);
  const feitas: Desfeita[] = [];
  let userId: string | null = null;
  const escrever = () => {
    memoria.vistas = [...vistas].slice(-TETO_DE_VISTAS);
    return AsyncStorage.setItem(CHAVE, JSON.stringify(memoria)).catch(() => {});
  };
  try {
    userId = await idDaConta();
    if (!userId) return;
    const conta = userId;
    await tirarDownloadsAntigos(memoria);
    const { trocas: pares, manter } = await paresConhecidos();
    await darVolta<Track>({
      biblioteca: async () => (await lerFaixas(getLibrary))
        .filter((t) => t.source === 'youtube' && !!t.id && /^[\w-]{11}$/.test(t.sourceId))
        .map((t): DaBiblioteca<Track> => ({
          id: t.sourceId, faixa: t, titulo: tituloDaFaixa(t), artista: displayArtist(t), duracaoSec: t.durationSeconds,
        })),
      conhecidas: async () => pares,
      vista: (id) => vistas.has(id) || manter.has(id),
      marcarVistas: (ids) => { ids.forEach((id) => vistas.add(id)); void escrever(); },
      fichas: fichasDosVideos,
      catalogo: versoesNoCatalogo,
      pesquisar: async (pergunta) => {
        const r = await pesquisarCancoesCru(pergunta);
        return r ? lerCancoes(r) : null;
      },
      trocar: async (trocas) => {
        // A conta mudou a meio: as faixas são de outra pessoa.
        if (await idDaConta() !== conta) throw new Error('Session changed');
        const novas = trocas.map(faixaExplicita);
        const ids = await upsertTracks(novas);
        const aDescarregar: Track[] = [];
        let mudadas = 0;
        for (const [i, t] of trocas.entries()) {
          const nova = novas[i]!, id = ids.get(trackKey(nova));
          if (!id || !t.de.faixa.id) continue;
          const juncao = await juntar(id, t.de.faixa.id);
          await aprenderPares({ [t.de.id]: t.para });
          const r = juncao.registo as { guardada_em?: string | null; playlists?: unknown[] } | null;
          // Numa playlist de outra pessoa não se mexe, e não se volta a tentar.
          if (!r?.guardada_em && !r?.playlists?.length) { vistas.add(t.de.id); continue; }
          mudadas++;
          feitas.push({ tipo: 'juncao', juncao, clean: t.de.id });
          levarAjustes(conta, t.de.faixa, nova);
          if (situacaoDoDownloadDe(t.de.faixa) !== 'nenhum') {
            aDescarregar.push({ ...nova, id });
            memoria.porTirar.push([t.de.id, t.para]);
          }
        }
        if (aDescarregar.length) descarregarLista('versoes-explicitas', aDescarregar);
        await escrever();
        return mudadas;
      },
      podeAgora,
      gastarPesquisa: () => {
        const agora = Date.now();
        if (memoria.orcamento?.dia === diaDe(agora) && memoria.orcamento.usados >= PESQUISAS_POR_DIA) return false;
        memoria.orcamento = gastar(memoria.orcamento, 1, agora);
        return true;
      },
      esperar,
    });
  } catch {
    // Fica para a próxima volta.
  } finally {
    await escrever();
    aCorrer = false;
    if (feitas.length && await idDaConta().catch(() => null) === userId) avisar(feitas);
  }
}

/** Um aviso dura 5 s: com a app escondida, espera por ela voltar. */
function quandoSeVir(fn: () => void): void {
  if (AppState.currentState === 'active') { fn(); return; }
  const ouvinte = AppState.addEventListener('change', (estado) => {
    if (estado !== 'active') return;
    ouvinte.remove();
    fn();
  });
}

/** Relê a biblioteca uma vez, e diz o que mudou, com "Undo" (que também fica no Library check). */
function avisar(feitas: Desfeita[]): void {
  avisarQueMudou();
  const n = feitas.length;
  const texto = n === 1 ? `Replaced ${n} clean version` : `Replaced ${n} clean versions`;
  anotarTrocasDeClean(texto, feitas);
  quandoSeVir(() => avisarRemocao({
    tipo: 'feito', texto, detalhe: 'The explicit ones are in your library now.', luz: 'avancar',
    desfazer: async () => {
      await desfazerUltima();
      const v = useVerificacaoDaBiblioteca.getState();
      if (v.erroEm === CHAVE_DO_DESFAZER && v.erro) avisarErro(v.erro);
    },
  }));
}

/** No arranque (`App.tsx`), depois de pedida a opção "Allow explicit content". */
export function ligarTrocaDasClean(): void {
  if (ligado) return;
  ligado = true;
  setTimeout(() => { void volta(); }, ESPERA_AO_ABRIR_MS);
  AppState.addEventListener('change', (estado) => { if (estado === 'active') void volta(); });
}
