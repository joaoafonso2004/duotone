import {
  acertoEmVigor, acertoQueFica, atualizarVelocidadeDoMotor, corrigirVelocidadeQueFicouAtras, tocarNaVelocidade,
  velocidadeQueSeOuve, type AcertoQueFica,
} from '../lib/velocidadeDoMotor';
import { posicaoDaSalaParaFaixa } from '../lib/arranqueDaSala';
import { esperarPelaRede, useConnectivity } from '../state/connectivity';
import { useEventListener } from 'expo';
import { avisarErro } from '../lib/avisoDeRemocao';
import { useVideoPlayer } from 'expo-video';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { criarRenovacao, resolveYouTubeHls, resolveYouTubeStream, streamFromPlayerResponse, type YtStream } from '../api/ytstream';
import { BUILD_ID } from '../lib/buildInfo';
import { reafirmarComandosDeFaixa } from '../lib/comandosDeFaixa';
import { registar as registarEvento } from '../lib/eventos';
import { baterSessao } from '../lib/sessionSync';
import { avisarSomAChegar } from '../lib/somAChegar';
import { capaParaLista, urlsDaCapa } from '../lib/capaDoEcraBloqueado';
import {
  decorridoDaPassagem, deveComecarCrossfade, podeCrossfade, seguemNoMesmoDisco, volumesDoCrossfade,
  intervaloDaPosicao, fimDoFicheiro, motivoSemPassagem, volumeDaDescida,
} from '../lib/crossfade';
import { acaoDoWatchdog, DESISTIR_MS, duracaoParaDetetarOFim, fimFalsoNoStream, fimPorFaltaDeDados, paradoSemDados } from '../lib/fimDeFaixa';
import { definirCapaDoEcraBloqueado, temCapaNativa } from '../../modules/duotone-remote-commands';
import { getLastBotGuardError } from '../lib/botguardBridge';
import { getAudioQuality } from '../lib/prefs';
import { targetVolume } from '../lib/loudness';
import { getLoudnessDb, rememberLoudnessDb } from '../lib/loudnessCache';
import {
  cachedAudioFile, downloadProgressiveAudio, DOWNLOAD_ABORTED, removerOpusDaFaixa, temOpusEmDisco, transmitirAudio,
  protegerAudioEmUso, verificarCancelamentos, type DownloadOptions,
} from '../lib/youtubeCache';
import { codecParaTocarJa, evitarOpusPara } from '../lib/codecDeAudio';
import { eConversaoDoOpus, resolverEDescarregar } from '../lib/resolverEDescarregar';
import { anotarOpus, opusProvado } from '../state/saudeDoOpus';
import { fasesDaPrimeiraNota, inicioDoSom, primeiraNota, type OrigemDoSom } from '../lib/tocarEnquantoDescarrega';
import { anotarTransmissao, ligacaoParaTransmitir } from '../state/saudeDoStream';
import { episodioConhecido } from '../state/podcasts';
import { garantirNoDisco, porqueNaoToca, useFicheirosLocais } from '../state/ficheirosLocais';
import { paraHttps } from '../api/podcasts';
import { diagnosticoDoStream, largarNoArranque, segurarNoArranque } from '../../modules/duotone-stream';
import { quantasAdiantar, quantoPoupar } from '../lib/adiantarFaixas';
import { estaNoCarro } from '../lib/presetsDoEqualizador';
import { useSaidaDeAudio } from '../state/carro';
import { usePresets } from '../state/presets';
import { estadoDeEnergia } from '../../modules/duotone-diagnostico';
import { preCarregarCapasGrandes } from '../state/capasGrandes';
import type { Prioridade } from '../lib/filaDeDownloads';
import { analisarFimDaFaixa, fimMusicalGuardado } from '../lib/caudaAnalisada';
import {
  deveAgendar, descreverPlano, duracaoDaPassagem, estadoDaPassagem, ganhosComPassagem, impedimentoDoAutomix, planoDoAutomix,
  preparacaoDaCurva, type CurvaDaPassagem, type PlanoDoAutomix,
} from '../lib/automix';
import { analisarRitmoComDiagnostico, analisarRitmoDaFaixa, ritmoGuardado } from '../lib/ritmoGuardado';
import { automixAVista } from '../lib/duasLuas';
import { anunciarPassagem, desfazerPassagem, marcarInicioDaSeguinte } from '../state/passagemAVista';
import { comecarArranque, marcarResolver } from '../lib/arranqueDaFaixa';
import {
  causaDaFalha, classificar, consolidar, mensagem as mensagemDaFalha, recuperacao, registar,
  registarNaFila, registarNoStream, rotulo as rotuloDaFalha, sinalDoErro, type TipoFalha,
} from '../lib/playbackDiagnostics';
import { contasDasRenovacoes, textoDasRenovacoes } from '../lib/renovacoes';
import { procurarCopia } from '../api/copiaDaFaixa';
import { applyPlaybackAlternative, rememberPlaybackAlternative } from '../lib/playbackAlternatives';
import { baseDoEq, corteAoTocar, ganhosEmVigor, repeteEstaMusica, usePlayer } from '../state/player';
import { useManterOTom } from '../state/velocidadeEmVigor';
import { chegouAoFim, fimComCorte, inicioEmMs, pertoDoFim } from '../lib/corteDaFaixa';
import { abafoDoRefrao, seguirOAbafo } from '../state/refrao';
import { lerTemporizador, useTemporizador } from '../state/temporizador';
import { faltaParaDormirMs, volumeParaDormir } from '../lib/temporizador';
import { useSaudeDaReproducao } from '../state/saudeDaReproducao';
import { aoTocar as ajusteAoTocar, chaveDaFaixa, compensacaoLinear, ePlano } from '../lib/equalizer';
import { arredondar as arredondarRate } from '../lib/playbackRate';
import { TROCA_SEM_RESPOSTA, trocarFonte } from '../lib/trocaDeFonte';
import { conduzAPassagemDaSala, passagemDaSala, useOuvirJuntos } from '../state/ouvirJuntos';
import { TOLERANCIA_MS } from '../lib/sincronizacao';
import { entrouPelaPassagem, passagemAcabou } from '../state/passagemDaSala';
import { velocidadeNaSessao } from '../lib/jam';
import { passagemDeQuemSigo, ritmoDeQuemSigo, useSeguirAmigo } from '../state/seguirAmigo';
import { anunciarAosAmigos, registarVelocidadeAcertada } from '../state/passagemDoAmigo';
import type { PassagemDoAmigo } from '../lib/passagemDoAmigo';
import { useArranqueTravado } from '../hooks/useArranqueTravado';
import { curvaDoFade, duracaoDoFade, entraSemFade, FADE_DA_PAUSA_MS, FADE_DE_RETOMA_MS, FADE_DO_PLAY_MS, JANELA_DO_FIM_NATURAL_MS, type FimNatural } from '../lib/fadeDeEntrada';

/**
 * Quanto se espera por uma resolucao antes de a dar por perdida.
 *
 * O caminho de resolver uma faixa pode levar 27 segundos so no PO Token, e
 * nao tem prazo nenhum proprio. Quarenta da folga a uma rede lenta e continua
 * a ser menos do que o tempo que uma pessoa aguenta a olhar para 0:00.
 */
const PRAZO_DA_RESOLUCAO_MS = 40_000;
const RESOLUCAO_DEMOROU = 'resolucao sem resposta';
/**
 * O recurso ao HLS também tem prazo (27/9, revisão do Codex): o `abrirHls` esperava pela
 * resolução sem limite nenhum, e uma que nunca assentasse deixava a faixa presa sem
 * chegar ao embed -- e o watchdog da posição só vigia o motor nativo, não esta fase.
 */
const PRAZO_DO_HLS_MS = 20_000;

/**
 * Quanto tempo a faixa que sai fica a tocar calada à espera da nova (ver
 * `mantidoVivoRef`). Cobre a resolução (40 s no pior caso) e um download
 * normal; passado isto pára de vez, como parava antes.
 */
const MANTER_VIVO_MS = 90_000;

/**
 * Os adiantamentos a decorrer, por faixa.
 *
 * Vivem fora do componente porque sobrevivem à troca de faixa: avançar uma
 * música faz da que era a segunda a primeira, e se ela já vinha a descarregar
 * tem de CONTINUAR -- recomeçar do zero era deitar fora o que o adiantamento
 * veio ganhar. O que deixa de servir é marcado `abandonado`, que o download
 * consulta entre pedaços para largar a vaga.
 */
type Adiantamento = { abandonado: boolean; pronto: Promise<void> };
const aAdiantar = new Map<string, Adiantamento>();
/** O último "quanto poupar" que foi para o relatório: só se escreve a mudança. */
let pouparNoRelatorio: string = 'nada';
/** O mesmo, para a app escondida (3/10): só a mudança vai para o relatório. */
let escondidaNoRelatorio = false;
let noCarroNoRelatorio = false;
/**
 * As cópias postas no lugar de um vídeo com idade (2/12). Uma destas que
 * também falhe salta, sem procurar a cópia da cópia: insistir acabava num
 * remix ou noutra gravação (a mesma regra do PC, `recoverUnavailableVideo`).
 */
const copiasPostas = new Set<string>();

/**
 * Procura a cópia de uma faixa com idade (ver `api/copiaDaFaixa.ts`). Só a
 * idade: um "removido" pode ser o limite de pedidos do YouTube disfarçado
 * ("This content isn't available"), e aí uma pesquisa por faixa só o piorava.
 */
async function copiaParaAIdade(faixa: Track, tipo: TipoFalha): Promise<Track | null> {
  if (tipo !== 'restrito-idade' || copiasPostas.has(faixa.sourceId)) return null;
  if (useConnectivity.getState().offline) return null;
  const copia = await procurarCopia(faixa).catch(() => null);
  if (copia) copiasPostas.add(copia.sourceId);
  registarNaFila(copia
    ? `${faixa.sourceId}: ${rotuloDaFalha(tipo)}, another copy found (${copia.sourceId})`
    : `${faixa.sourceId}: ${rotuloDaFalha(tipo)}, no safe copy found`);
  return copia;
}

/**
 * Quanto dura a passagem neste aparelho. Com o AutoMix ligado (e um binário
 * que o saiba fazer) há sempre passagem, mesmo com o crossfade a 0
 * (`duracaoDaPassagem`, lib/automix.ts).
 */
/**
 * Uma margem um nada abaixo de 1 (-0,02 dB, inaudível) obriga o nativo a
 * montar o tap do EQ mesmo com o perfil plano -- ver o `aplicarNoItem` do
 * DuotoneAudioModule.swift. O AutoMix precisa dele montado antes de a faixa
 * soar, para lhe trocar os graves a meio de uma passagem sem cortes.
 */
const MARGEM_QUE_MONTA_O_TAP = 0.998;

function passagemS(st: { automix: boolean; crossfadeSegundos: number }): number {
  return duracaoDaPassagem({ automix: st.automix && temAutomixNativo, crossfadeSegundos: st.crossfadeSegundos });
}

/** Resolve e descarrega uma faixa por conta. Nunca rejeita: falhar aqui é só
 * não ganhar tempo, e a reprodução tenta por si quando chegar a vez dela. */
async function adiantarFaixa(
  daFila: Track,
  prioridade: Extract<Prioridade, 'seguinte' | 'adiantar'>,
  abandonada: () => boolean,
  eCopia = false,
): Promise<void> {
  // A cópia aprendida (2/12) é a que vai tocar (`playTrack`), por isso é essa
  // que se adianta.
  const faixa = eCopia ? daFila : await applyPlaybackAlternative(daFila).catch(() => daFila);
  try {
    if (faixa !== daFila && cachedAudioFile(faixa.sourceId).exists) return;
    const quality = await getAudioQuality();
    const { uri: uriLocal, stream } = await resolverEDescarregar(
      faixa.sourceId, quality, faixa.durationSeconds, { prioridade, shouldAbort: abandonada },
      // A loudness fica conhecida antes de tocar, por isso a normalização já
      // se aplica no primeiro segundo dela.
      (s) => rememberLoudnessDb(faixa.sourceId, s?.loudnessDb),
    );
    const duracao = faixa.durationSeconds || stream.durationSeconds || null;
    // Com o ficheiro em disco e tempo de sobra até esta faixa tocar, fica-se a
    // saber onde a MÚSICA dela acaba -- que raramente é onde o ficheiro acaba.
    // É o que impede o crossfade de cruzar a seguinte com o silêncio do fim.
    if (!abandonada() && uriLocal) void analisarFimDaFaixa(faixa.sourceId, uriLocal, duracao);
    // O AutoMix (25/10): o ritmo do início e do fim, uma vez, com tempo de
    // sobra até ela tocar. Guardado no aparelho; quente ou a poupar, não corre.
    if (!abandonada() && uriLocal && usePlayer.getState().automix && temAutomixNativo) {
      void analisarRitmoDaFaixa(faixa.sourceId, uriLocal);
    }
  } catch (err: any) {
    if (err?.message === DOWNLOAD_ABORTED) return;
    console.warn('[Smart Cache] Falha ao adiantar música:', err);
    // Uma que vem aí com idade: a cópia procura-se JÁ, com a app viva e com
    // tempo. Na vez dela, com o ecrã bloqueado, a app podia já não acordar
    // (2/12: a fila ficou parada 10 min). Fica aprendida, e a vez dela toca
    // a cópia já em disco.
    if (eCopia || abandonada()) return;
    const tipo: TipoFalha = err?.tipoConsolidado ?? classificar(sinalDoErro(err));
    const copia = await copiaParaAIdade(faixa, tipo);
    if (!copia || abandonada()) return;
    await rememberPlaybackAlternative(faixa.sourceId, copia.sourceId).catch(() => {});
    await adiantarFaixa(copia, prioridade, abandonada, true);
  }
}
import { artistasDaFaixa, displayArtist, tituloDaFaixa } from '../lib/artistName';
import { comCatalogo } from '../state/catalogoDeFaixas';
import { anotarPrimeiroSom } from '../state/tempoAteAoSom';
import {
  agendarEntradaNativa, aplicarEqualizadorNativo, definirTomDaVelocidade, ligarAudioNativo, temAutomixComVelocidade, aplicarVelocidadeNativa, estadoDaVelocidadeNativa,
  estadoDoSomNativo, temAutomixNativo,
} from '../../modules/duotone-audio';
import { ehAirPlay } from '../lib/interrupcaoDeAudio';
import { marcarPausaDeFora, MARGEM_DO_ARRANQUE_NO_AIRPLAY_S, paragemNoArranque, PAUSA_DE_FORA_MS, pausaDeFora, playDeFora } from '../lib/pausaDeFora';
import { descreverSaida } from '../lib/interrupcaoDeAudio';
import { registarNaVelocidade, registarNoSom } from '../lib/playbackDiagnostics';
import { comoEntrou, linhaDoSom, VOLTAR_A_VER_O_SOM_MS, type ComoEntrou } from '../lib/somDaFaixa';

/** Para a secção "speed" do relatório: o que o expo-video diz e o que o AVPlayer tem mesmo. */
function fotoDaVelocidade(m: any): string {
  let expo = '?';
  let aTocar = '?';
  try { expo = Number(m.playbackRate).toFixed(2); aTocar = String(m.playing); } catch { /* motor largado */ }
  return `expo=${expo} playing=${aTocar} ${estadoDaVelocidadeNativa(m)}`;
}
import type { Track } from '../types';
import { type HarvestResult } from './YtStreamHarvester';

/**
 * Player do YouTube com TRÊS fases, em cascata:
 *
 * 1. HARVEST — DESLIGADA (ago 2026): o player web passou a SABR e já não
 *    existe URL nenhum na resposta para captar. Código mantido em
 *    YtStreamHarvester.tsx. Era: WebView invisível que deixa a página real
 *    do YouTube pedir os dados dela própria (com o token de origem genuíno
 *    que ela sabe gerar), e intercetamos a resposta. EXPERIMENTAL: só
 *    testável num dispositivo real; se não intercetar nada, avança para (2).
 *
 * 2. RESOLVER PRÓPRIO (ytstream.ts) — pedido nosso ao InnerTube. Sem PO
 *    Token, confirmado por teste: só dá acesso a ~1MB cumulativo de áudio por
 *    vídeo/IP (~20-30s) antes do CDN começar a rejeitar tudo com 403. Se
 *    houver um servidor bgutil-ytdlp-pot-provider configurado nas
 *    Definições (ver potProvider.ts / GUIA-POT-TOKEN.md), ytstream.ts anexa
 *    um PO Token real ao URL e esse limite desaparece — a faixa completa
 *    descarrega-se aos pedaços normalmente. Sem servidor configurado,
 *    continua a servir de rede de segurança limitada a ~20-30s, e ainda
 *    resolve HLS (que não sofre deste limite) quando disponível.
 *
 * 3. WEBVIEW (fallback final) — o embed oficial do YouTube, visível. Sempre
 *    toca, mas a música pára com o ecrã bloqueado (limitação do WKWebView).
 *
 * Em qualquer dos casos em que o áudio é mp4 progressivo (não HLS), descarrega-
 * se aos pedaços (dentro do limite conhecido) para um ficheiro LOCAL antes de
 * entregar ao AVPlayer — evita que o próprio AVPlayer falhe com "failed to
 * load player item" ao fazer um pedido sem Range (confirmado por teste).
 */

/**
 * Quanto se espera pela fila depois de uma passagem acabar.
 *
 * O `next()` pode ir à rede pelo caminho (uma sugestão do shuffle
 * inteligente, o rádio do fim da fila), por isso não pode ser curto. Seis
 * segundos são muito mais do que qualquer um desses demora e continuam a ser
 * menos do que o tempo que uma pessoa leva a perceber que algo encravou.
 */
const ESPERA_PELA_ENTREGA_MS = 6000;

const BRIDGE_JS = `
(function () {
  if (window.__duotoneHooked) { return; }
  window.__duotoneHooked = true;
  function post(m){ if(window.ReactNativeWebView){ window.ReactNativeWebView.postMessage(JSON.stringify(m)); } }
  var attempts = 0;
  function hook(){
    // Deteta erros do embed do YouTube (vídeo indisponível, removido, privado, etc.)
    var errEl = document.querySelector('.ytp-error-content-wrap, .ytp-error, [class*="error"]');
    var errText = document.querySelector('.ytp-error-content-wrap-reason');
    if (errEl && errText && errText.textContent && errText.textContent.trim().length > 0) {
      post({ type:'unavailable', reason: errText.textContent.trim() });
      return;
    }
    var v = document.querySelector('video');
    if (!v) {
      attempts++;
      // Após ~8 segundos sem encontrar elemento <video>, o vídeo provavelmente não está disponível
      if (attempts > 20) { post({ type:'unavailable', reason:'no video element found' }); return; }
      setTimeout(hook, 400);
      return;
    }
    v.addEventListener('play', function(){ post({ type:'state', value:'playing' }); });
    v.addEventListener('pause', function(){ post({ type:'state', value:'paused' }); });
    v.addEventListener('ended', function(){ post({ type:'state', value:'ended' }); });
    v.addEventListener('error', function(){ post({ type:'unavailable', reason:'video element error' }); });
    setInterval(function(){
      var vv = document.querySelector('video');
      if (vv && vv.duration) { post({ type:'progress', position:(vv.currentTime||0)*1000, duration: vv.duration*1000 }); }
      // Verifica erros que aparecem depois do carregamento
      var lateErr = document.querySelector('.ytp-error-content-wrap-reason');
      if (lateErr && lateErr.textContent && lateErr.textContent.trim().length > 0) {
        post({ type:'unavailable', reason: lateErr.textContent.trim() });
      }
    }, 1000);
    window.__duotone = {
      play:  function(){ var vv=document.querySelector('video'); if(vv) vv.play(); },
      pause: function(){ var vv=document.querySelector('video'); if(vv) vv.pause(); },
      seek:  function(s){ var vv=document.querySelector('video'); if(vv) vv.currentTime=s; }
    };
    post({ type:'ready' });
  }
  hook();
})();
true;
`;

type Backend = 'resolving' | 'native' | 'webview';

/**
 * O que aparece no ecrã bloqueado e no Centro de Controlo.
 *
 * O desenho é do iOS e não se muda; o que é nosso são estes três campos.
 *
 * **O título vai INTEIRO, de propósito.** Chegou a ir limpo — sem o nome do
 * artista à frente e sem o "(Official Audio)" atrás, o que dava "Orlando" em
 * vez de "Juice WRLD - Orlando". O utilizador preferiu como estava, e o gosto
 * é dele. Não voltar a "arranjar" isto.
 *
 * O artista é que passou a sair do extractor em vez de ser o nome do canal:
 * no caso comum dá o mesmo, e nos outros deixa de aparecer o nome de quem fez
 * o upload no lugar do músico.
 */
function metadadosDoEcraBloqueado(track: Track) {
  return {
    // O título limpo (3/12, o Now Playing do carro): `tituloDaFaixa`, e não o cru do vídeo.
    title: tituloDaFaixa(track),
    // Todos os artistas, como o leitor os mostra (23/12, um utilizador no carro: "the co
    // artist is missing"). Só ia o principal.
    artist: artistasDaFaixa(comCatalogo(track)).join(', ') || displayArtist(track),
    // A capa vai SEMPRE, mesmo havendo módulo nativo. Tirá-la daqui deixou o
    // ecrã de bloqueio sem imagem nenhuma quando o nosso caminho falhou --
    // um ecrã sem capa é muito pior do que uma capa com as barras do YouTube.
    // O módulo escreve a versão recortada por cima, e reafirma-a, por isso o
    // pior caso passa a ser cosmético em vez de não haver imagem. E vai a 16:9,
    // sem as faixas pretas de cima e de baixo do `hqdefault` (22/12): é a que se
    // vê até a recortada chegar.
    artwork: capaParaLista(track.artworkUrl) ?? undefined,
  };
}


/** Quanto tempo depois de arrancar uma paragem sozinha conta como arranque falhado (`arranqueRef`). */
const ARRANQUE_A_VIGIAR_MS = 4000;
/** O mesmo no AirPlay (22/12): a coluna demora uns 2 s a começar. */
const ARRANQUE_NO_AIRPLAY_MS = 7000;
/** Quanto se espera antes de tocar outra vez um motor que parou ao arrancar: uma chamada ou os auscultadores avisam antes disto. */
const VER_O_ARRANQUE_MS = 400;
/** Numa troca de fonte a meio a música já se ouvia, e cada instante é silêncio (22/12). */
const VER_A_TROCA_MS = 150;
/** O som volta depressa depois de uma troca a meio: a subida de 1 s é para retomar de uma pausa (22/12). */
const FADE_DA_TROCA_MS = 150;
export function YouTubePlayerView({ track }: { track: Track }) {
  // No carro, a curva do carro e não a da faixa (ver `carro` na store).
  const eqGanhos = usePlayer(ganhosEmVigor);
  // O "Auto pre-amp" (2/12): muda a margem do EQ sem mudar os ganhos.
  const preAmpAutomatico = usePlayer((s) => s.preAmpAutomatico);
  const registerYtControls = usePlayer((s) => s.registerYtControls);
  const onStateChange = usePlayer((s) => s._onYtStateChange);
  const setProgress = usePlayer((s) => s._setProgress);
  const setBuffering = usePlayer((s) => s._setBuffering);
  const setDownloadProgress = usePlayer((s) => s._setDownloadProgress);
  const setError = usePlayer((s) => s.setError);
  const skipUnavailableTrack = usePlayer((s) => s.skipUnavailableTrack);
  const tentativaDaFaixa = usePlayer((s) => s.tentativaDaFaixa);
  const repeatMode = usePlayer((s) => s.repeatMode);
  const prev = usePlayer((s) => s.prev);
  const queue = usePlayer((s) => s.queue);
  const queueIndex = usePlayer((s) => s.queueIndex);
  // A rede do encravamento nos 0:00, sozinho ou acompanhado. Vive aqui e nao
  // no PlayerRoot porque este componente existe enquanto houver faixa, que e
  // exactamente quando ela faz sentido.
  useArranqueTravado();

  const velocidadeEscolhida = usePlayer((s) => s.playbackRate);
  /**
   * O percurso do shuffle é a fila, quando o shuffle está ligado.
   *
   * Faltava aqui, e passou a doer quando o arrasto começou a funcionar com o
   * shuffle: o `reordenarProximas` mexe no `shuffleOrder` e não no `queue`,
   * por isso reordenar não voltava a disparar o pré-carregamento -- e ficava
   * a descarregar a música que ESTAVA a seguir, não a que passou a estar.
   * Chegava-se depois a uma faixa sem ficheiro, com tudo o que isso traz.
   */
  const percursoDoShuffle = usePlayer((s) => s.shuffleOrder);
  const sessaoJam = useOuvirJuntos(s => s.sessao?.id);
  const filaJam = useOuvirJuntos(s => s.fila);
  // Numa Jam é o aparelho do anfitrião que calcula a passagem para todos (30/12).
  const souAnfitriaoDaJam = useOuvirJuntos(s => !!s.sessao && s.souAnfitriao());
  // Numa Jam anda-se à velocidade da sala (30/12), e a preferência fica guardada
  // à espera -- ver `velocidadeNaSessao`.
  const velocidadeDaJam = useOuvirJuntos(s => (s.sessao ? velocidadeNaSessao(1, s.sessao) : null));
  // A seguir um amigo, anda-se à velocidade DELE (state/seguirAmigo.ts).
  const ritmoSeguido = useSeguirAmigo((s) => s.ritmo);
  const playbackRate = ritmoSeguido ?? velocidadeDaJam ?? velocidadeEscolhida;
  // A que entra na passagem do AutoMix dele (29/12): vem já para o disco, como a nossa seguinte.
  const seguinteDele = useSeguirAmigo((s) => s.passagem?.para.sourceId);
  // Só para as dependências do pré-carregamento: ligar/desligar o shuffle a
  // meio de uma faixa muda qual é a faixa seguinte.
  const shuffle = usePlayer((s) => s.shuffle);
  const volumeNormalization = usePlayer((s) => s.volumeNormalization);
  const automix = usePlayer((s) => s.automix);
  const closeGain = usePlayer(s=>s.closeGain);
  const closing = usePlayer(s=>s.closing);
  const closingVolume = useRef<number|null>(null);

  const [backend, setBackend] = useState<Backend>('resolving');

  // A limpeza pode correr entre músicas: protege apenas os dois motores,
  // não a playlist inteira. Ao largar fica uma margem para a troca nativa.
  useEffect(() => {
    const seguinte = usePlayer.getState().proximaFaixa();
    const ids = new Set([track.sourceId, seguinte?.sourceId].filter((id): id is string => !!id));
    const largar = [...ids].map(protegerAudioEmUso);
    return () => { largar.forEach((f) => f()); };
  }, [track.sourceId, queue, queueIndex, shuffle, percursoDoShuffle, repeatMode, sessaoJam, filaJam]);
  const _setActiveBackend = usePlayer((s) => s._setActiveBackend);
  useEffect(() => {
    _setActiveBackend(backend);
  }, [backend, _setActiveBackend]);

  const webRef = useRef<WebView>(null);
  const nativeTrackIdRef = useRef<string | null>(null);
  // Token por faixa. Cada troca de faixa incrementa-o; operações assíncronas
  // de uma faixa antiga comparam o token que capturaram com o atual e abortam
  // se já não bate certo. (Um booleano partilhado não servia: o novo efeito
  // repunha-o e o áudio antigo continuava a tocar por cima — bug reportado.)
  const runIdRef = useRef(0);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      // Desmontar abandona tudo. A limpeza do efeito do Smart Cache também
      // corre ao recalcular a fila; abortar aí matava a faixa a ser adotada.
      for (const pedido of aAdiantar.values()) pedido.abandonado = true;
      verificarCancelamentos();
    };
  }, []);

  /**
   * DOIS motores, e não um.
   *
   * Uma passagem cruzada obriga a faixa que sai e a que entra a soar ao
   * mesmo tempo, e um AVPlayer só toca um item de cada vez. A alternativa
   * -- um `replaceAsync` a meio da passagem -- é exatamente o que mata o
   * áudio antigo.
   *
   * O que impede isto de contaminar o resto do ficheiro: `player` continua
   * a existir e passa a significar O MOTOR ATIVO. Tudo o que já estava
   * escrito à volta dele -- eventos, watchdog, controlos -- fica igual e
   * passa a seguir quem estiver ativo.
   *
   * Duas coisas fogem a essa regra, e fogem de propósito, porque durante uma
   * passagem os dois motores estão MESMO a tocar:
   *
   *  - o equalizador e a velocidade são por FAIXA, e por isso vivem em cada
   *    motor e não no ativo. Os dois estão registados no módulo nativo, cada
   *    um com o seu perfil -- ver o efeito do `ligarAudioNativo` e o fim do
   *    `prepararSeguinte`. Sem isso, quem entrava tocava o fade inteiro sem
   *    equalizador e apanhava-o de golpe no instante da troca.
   *  - o `showNowPlayingNotification` é de um só: com os dois ligados havia
   *    dois a disputar o ecrã de bloqueio. Quem o decide é o efeito mais
   *    abaixo, que liga o novo antes de desligar o velho.
   */
  const configurarMotor = (p: any) => {
    p.staysActiveInBackground = true;
    // Para uma Apple TV vai só o som (26/12, um utilizador: a TV sem capa, e a música a
    // parar no fim). De origem o AVPlayer deixa a TV ficar com a faixa, como se fosse um
    // vídeo: abre lá o leitor dela, e a troca entre os dois motores perde-se.
    p.allowsExternalPlayback = false;
    p.timeUpdateEventInterval = 1;
    p.loop = false;
    // O tom acompanha a velocidade, e desde o primeiro item. O módulo nativo
    // também põe `.varispeed`, mas só quando o KVO do `currentItem` chega --
    // e um item nasce `.spectral`, que estica o tempo em vez de mexer no tom.
    // Dizendo-o também ao expo-video, ele estampa-o na criação do item e não
    // há janela nenhuma com o tom errado. É o que o PC já faz.
    p.preservesPitch = false;
  };
  const motorA = useVideoPlayer(null, configurarMotor);
  const motorB = useVideoPlayer(null, configurarMotor);
  const [qualMotor, setQualMotor] = useState<'a' | 'b'>('a');
  const player = qualMotor === 'a' ? motorA : motorB;
  const motorEmEspera = qualMotor === 'a' ? motorB : motorA;

  // Num episódio de podcast a voz fica no tom dela a qualquer velocidade (13/12): a
  // 1,5× o `.varispeed` das músicas (de propósito, é o "slowed") punha quem fala com
  // voz de esquilo. Nas músicas, o mesmo com o "Keep original pitch" ligado (20/12,
  // `state/tomDaVelocidade.ts`): a velocidade muda e o tom fica. Só se mexe quando isso
  // muda (entre música e episódio, ou a opção); corre antes de a fonte nova entrar, que
  // é assíncrona. O módulo nativo guarda a escolha e aplica-a também aos itens seguintes.
  // Começa em `null` (21/12, o João: "dizia desativado e tava ativado"): o módulo nativo
  // vive mais do que este componente, e um motor montado de novo (depois de um episódio,
  // por exemplo) partia do princípio de que ele estava desligado e nunca lho dizia, e a
  // escolha velha ficava em todas as músicas seguintes. Ao montar, diz-se sempre.
  const tomDaVozRef = useRef<boolean | null>(null);
  const eEpisodio = track.source === 'podcast';
  const manterTomNasMusicas = useManterOTom();
  const mantemTom = eEpisodio || manterTomNasMusicas;
  useEffect(() => {
    if (tomDaVozRef.current === mantemTom) return;
    tomDaVozRef.current = mantemTom;
    for (const m of [motorA, motorB]) {
      try { m.preservesPitch = mantemTom; } catch { /* motor largado */ }
    }
    definirTomDaVelocidade(mantemTom);
  }, [mantemTom, motorA, motorB]);

  /**
   * Qual dos motores manda AGORA -- e nao qual mandava quando esta funcao foi
   * criada.
   *
   * O `player` sai de `qualMotor`, que e estado do React, e por isso fica
   * congelado no closure de tudo o que for `async`. O caminho que poe uma
   * faixa a tocar demora entre cinco e trinta segundos (resolver o YouTube e
   * descarregar o ficheiro), e uma passagem que termine a meio disso TROCA o
   * motor activo.
   *
   * Quando isso acontece, o audio acaba instalado no motor que ja nao manda,
   * enquanto a app -- controlos, watchdog, posicao -- esta a olhar para o
   * outro. Nada toca, a posicao fica em 0:00, e mudar de faixa nao resolve
   * porque a proxima tentativa tem o mesmo risco. So reiniciar.
   *
   * Isto existia antes, mas era dificil de apanhar: a passagem so comecava
   * mesmo no fim do ficheiro. Desde que ela passou a comecar no fim da MUSICA,
   * a janela ficou muito maior -- e foi por isso que apareceu agora.
   */
  const qualMotorRef = useRef(qualMotor);
  qualMotorRef.current = qualMotor;
  const motorActivo = () => (qualMotorRef.current === 'a' ? motorA : motorB);

  /**
   * A faixa que o motor em espera já tem carregada, se houver.
   *
   * Enquanto isto for `null` a app comporta-se exatamente como antes: sem
   * faixa preparada não há troca de motor, e a mudança de faixa segue o
   * caminho de sempre. Com o crossfade desligado nunca deixa de ser `null`.
   *
   * Traz a VELOCIDADE dela porque é por faixa, como o equalizador: quem entra
   * tem de soar à velocidade que é dela desde a primeira amostra, senão dava um
   * salto de tom no instante da troca. Os ganhos não vêm aqui — esses já foram
   * entregues ao motor em espera, do lado nativo.
   */
  const seguinteRef = useRef<{ sourceId: string; pronta: boolean; rate: number; ganhos?: number[] } | null>(null);
  /**
   * Os motores com o tap do equalizador montado ANTES de a faixa deles soar,
   * e para que faixa (AutoMix, 26/10). Só nesses se mexe nos graves a meio de
   * uma passagem: montar o tap num item que já toca dá um corte curto
   * (DuotoneEq), e uma passagem de DJ não pode ter um corte a meio.
   */
  const comTapRef = useRef(new WeakMap<object, string>());
  /** Onde ia a faixa no último `timeUpdate`: o ritmo da posição precisa de saber quanto falta. */
  const pontoDaPosicaoRef = useRef<{ sourceId: string; posicao: number; duracao: number | null } | null>(null);
  /** O último ritmo escrito, e em que motor e faixa: não se repete a mesma escrita a cada evento. */
  const intervaloAplicadoRef = useRef<{ motor: unknown; sourceId: string; passo: number } | null>(null);
  const aPrepararRef = useRef(false);
  /**
   * O acerto de andamento que fica depois de uma passagem do AutoMix (31/10,
   * `acertoQueFica`): a faixa que entra ouve-se a 0,96 e a loja diz 1, e fica
   * assim até ao fim dela. Nem degrau nem passos: cada escrita de velocidade
   * num AVPlayer a tocar corta. Só vale para esta faixa, este pedido de
   * velocidade e enquanto o motor estiver à acertada (`acertoEmVigor`).
   */
  const acertoRef = useRef<AcertoQueFica | null>(null);
  // Quem nos segue anda à velocidade a que esta se OUVE (29/12): sem isto desviava-se até
  // 2 s por minuto, e corrigia-se aos saltos. Qualquer dos dois motores serve: a meio da
  // troca de papéis o ativo ainda é o que saiu.
  useEffect(() => registarVelocidadeAcertada(() => {
    const a = acertoRef.current;
    const st = usePlayer.getState();
    if (!a || !st.current || useOuvirJuntos.getState().sessao) return null;
    try {
      return [motorA, motorB].some((m) => acertoEmVigor(a, st.current!.sourceId, st.playbackRate, m.playbackRate)) ? a.taxa : null;
    } catch {
      return null;
    }
  }), [motorA, motorB]);

  /**
   * A passagem a decorrer, ou `null`.
   *
   * Guarda os DOIS tetos porque cada faixa tem o seu, vindo da normalização
   * de loudness: a curva tem de respeitar os dois, senão a que entra salta.
   */
  /**
   * Uma passagem que já acabou e mandou a fila avançar, mas cuja faixa ainda
   * não chegou. Enquanto isto não for `null`, a entrega está a meio.
   */
  const entregaRef = useRef<{ deQual: string; quando: number } | null>(null);

  const passagemRef = useRef<{
    sourceId: string;
    tetoSai: number;
    tetoEntra: number;
    /** Fixa no arranque: mudar a definição a meio não torce a curva. */
    duracaoDoFade: number;
    /**
     * AutoMix: onde a passagem começa, em segundos na que sai. A que entra foi
     * agendada no nativo para esse instante, e a curva conta a partir dele
     * (e não do fim, como no crossfade).
     */
    inicioS?: number;
    /**
     * AutoMix (26/10): o volume e o corte de graves e agudos de cada uma, a
     * cada instante (lib/automix.ts), e os perfis de EQ das duas faixas, por
     * baixo dos cortes. `eqSai` diz se a que sai tem o tap montado.
     */
    curva?: CurvaDaPassagem;
    preparacaoS?: number;
    ganhosSai?: number[];
    ganhosEntra?: number[];
    eqSai?: boolean;
    /** O último corte aplicado a cada uma, para não repetir a mesma escrita. */
    eqAplicado?: { sai: string; entra: string };
  } | null>(null);

  /**
   * O AutoMix desta passagem (25/10): o plano entre a faixa que toca (`de`) e
   * a seguinte preparada (`para`). `a-calcular` enquanto se lê o ritmo,
   * `agendado` com a entrada marcada no nativo, `falhou` para ficar o
   * crossfade de sempre.
   */
  const automixRef = useRef<{
    de: string;
    para: string;
    estado: 'a-calcular' | 'pronto' | 'agendado' | 'falhou';
    plano: PlanoDoAutomix | null;
  } | null>(null);
  const avisoDoAutomixRef = useRef('');
  /**
   * A duração em que se confia: a do catálogo ou a do stream resolvido, e
   * nunca a do `player.duration` (há m4a do YouTube que dizem o dobro).
   *
   * Sem nenhuma das duas (uma faixa sem duração no catálogo, a tocar do
   * ficheiro), não havia passagem nenhuma: a música acabava seca (relatório
   * da 5.4.2, 26/10: "automix waiting: duration missing", e "engine reported
   * the end at 157.9s of ?s"). Com o AutoMix ligado há outra: onde o som
   * acaba no ficheiro DESCODIFICADO, da análise do fim (`ritmoGuardado`).
   * Essa não se engana com o dobro -- com ele, a janela do fim caía depois do
   * áudio e vinha vazia, sem ritmo e sem duração.
   */
  const duracaoDeConfianca = (): number | null => {
    const conhecida = track.durationSeconds || streamRef.current?.durationSeconds;
    if (conhecida) return conhecida;
    if (!usePlayer.getState().automix || !temAutomixNativo) return null;
    const doAudio = ritmoGuardado(track.sourceId)?.fim?.somS;
    return doAudio && Number.isFinite(doAudio) && doAudio > 0 ? doAudio : null;
  };

  /**
   * O início e o fim marcados à mão nesta faixa (1/12, lib/corteDaFaixa.ts), ou
   * null. Lido a cada vez: uma mudança na folha "Start and end" vale já.
   */
  const corteAqui = () => corteAoTocar(track, duracaoDeConfianca());

  /**
   * Onde a música acaba: o que a análise da cauda achou, ou o fim do ficheiro quando
   * vem antes da duração indicada (26/12). A meio de um download o motor ainda não o sabe.
   */
  const fimDaMusica = (): number | null => {
    const musical = fimMusicalGuardado(track.sourceId);
    const emStream = streamAtual();
    let ficheiro: number | null = null;
    if (!emStream || emStream.inteiro) {
      try { ficheiro = fimDoFicheiro(duracaoDeConfianca(), player.duration); } catch { /* motor sem fonte */ }
    }
    return musical != null && ficheiro != null ? Math.min(musical, ficheiro) : musical ?? ficheiro;
  };
  /** Já se saltou para o fim do ficheiro por causa do fim marcado (uma vez por chegada). */
  const saltouDoFimMarcadoRef = useRef<string | null>(null);

  const avisarImpedimentoDoAutomix = (para: string, motivo: string) => {
    const chave = `${track.sourceId} -> ${para}: ${motivo}`;
    if (avisoDoAutomixRef.current === chave) return;
    avisoDoAutomixRef.current = chave;
    registarNaFila(`${track.sourceId} -> ${para}: automix waiting: ${motivo}`);
  };

  // Em background não há barra de progresso para animar. Dois segundos
  // continuam a verificar o sleep timer com boa precisão e reduzem para
  // metade as travessias nativo -> JS, atualizações Zustand e renders que o
  // iPhone teria de fazer com o ecrã bloqueado.
  useEffect(() => {
    reporIntervaloDeTempo();
    const sub = AppState.addEventListener('change', () => reporIntervaloDeTempo());
    return () => sub.remove();
  }, [player]);

  // A capa vai para o Lock Screen e para o ecrã do carro recortada, sem as
  // barras que o YouTube põe à volta -- o recorte é no nativo, que tem acesso
  // aos píxeis. Ver src/lib/capaDoEcraBloqueado.ts.
  useEffect(() => {
    if (!temCapaNativa()) return;
    definirCapaDoEcraBloqueado(urlsDaCapa(track.artworkUrl));
  }, [track.sourceId, track.artworkUrl]);

  // Repeat "one": o player nativo repete a própria faixa (sem passar por
  // 'ended'/next). Reativo ao modo de repetição escolhido no player, e a quem lhe tira a
  // vez (`repeteEstaMusica`): o "End of song", uma Jam, um amigo que se segue.
  const pararNoFim = usePlayer((s) => s.pararNoFimDaFaixa);
  const aSeguirAlguem = useSeguirAmigo((s) => !!s.seguindo);
  useEffect(() => {
    player.loop = repeteEstaMusica();
  }, [player, repeatMode, pararNoFim, sessaoJam, aSeguirAlguem]);

  // Quem publica o ecrã de bloqueio. Ligar o NOVO antes de desligar o velho:
  // se os dois ficarem desligados ao mesmo tempo, o expo-video chama
  // `unregisterPlayer` sem ninguém a substituir e o ecrã fica vazio.
  useEffect(() => {
    player.showNowPlayingNotification = true;
    motorEmEspera.showNowPlayingNotification = false;
  }, [player, motorEmEspera]);

  // Entrega OS DOIS motores ao módulo nativo, e não só o ativo. Daí em diante
  // é ele que trata de cada faixa nova em cada um, porque o que ele mexe — o
  // tom e o equalizador — vive no AVPlayerItem, e cada `replaceAsync` cria um
  // item de raiz. Do lado do JS não há evento fiável para isso; do lado nativo
  // há KVO no `currentItem`.
  //
  // Tem de ser os dois por causa da passagem: durante o fade os dois AVPlayer
  // soam ao mesmo tempo, e com só o ativo registado a música que entrava tocava
  // o fade inteiro sem equalizador e sem a margem do limitador, e apanhava-os
  // de golpe no instante da troca. Do lado nativo o `ligar` é idempotente por
  // motor, por isso repetir não custa nada.
  useEffect(() => {
    ligarAudioNativo(motorA);
    ligarAudioNativo(motorB);
  }, [motorA, motorB]);

  // O equalizador DA FAIXA QUE TOCA, no motor que a está a tocar. A margem é
  // calculada aqui e não no Swift, para a conta viver só num sítio: o
  // `lib/equalizer.ts`, que é quem sabe quanto é que as bandas somam quando se
  // sobrepõem. É a mesma que o PC usa.
  //
  // O `player` está nas dependências porque o perfil é por faixa: numa troca de
  // motor, o perfil novo tem de ir para o motor certo. Quem entra já o trouxe
  // do `prepararSeguinte`; isto reafirma-o, e é o que trata do caso normal, sem
  // passagem nenhuma.
  useEffect(() => {
    if (backend !== 'native') return;
    // A meio de uma passagem do AutoMix, o EQ novo fica por baixo dos cortes
    // dela: o passo seguinte da curva aplica-o já com eles (26/10). Aplicado
    // cru aqui, a que sai voltava a ter os graves a meio da troca.
    const p = passagemRef.current;
    if (p?.curva) {
      p.ganhosSai = [...eqGanhos];
      if (p.eqAplicado) p.eqAplicado.sai = '';
      return;
    }
    aplicarEqualizadorNativo(player, eqGanhos, compensacaoLinear(eqGanhos));
    // O "Auto pre-amp" (2/12) muda a margem sem mudar os ganhos: também reaplica.
  }, [backend, player, eqGanhos, preAmpAutomatico]);

  // O módulo nativo preserva reprodução/pausa e evita reavaliar o buffer
  // durante uma alteração com áudio disponível. Não reinstala o tap do EQ.
  useEffect(() => {
    if (backend !== 'native') return;
    // A Jam mudou de velocidade (30/12): a que está preparada entra com a nova. Uma entrada
    // já marcada desfaz-se (a hora dela contava com a velocidade antiga) e marca-se outra
    // vez; com as duas já a soar, mudam as duas.
    if (velocidadeDaJam != null && ritmoSeguido == null) {
      const p = passagemRef.current;
      const preparada = seguinteRef.current;
      if (preparada && preparada.rate !== velocidadeDaJam) {
        preparada.rate = velocidadeDaJam;
        if (p?.inicioS != null && lastProgressRef.current.time < p.inicioS - 0.05) abortarPassagem();
        else if (p) { try { atualizarVelocidadeDoMotor(motorEmEspera, velocidadeDaJam, aplicarVelocidadeNativa); } catch { /* motor sem fonte */ } }
      }
    }
    // Uma passagem com o andamento acertado: a faixa fica à velocidade
    // acertada até ao fim, sem escrita nenhuma. Outro pedido de velocidade,
    // ou outra faixa, acaba-o e aplica-se o novo como sempre.
    const acerto = acertoRef.current;
    if (acerto) {
      if (acertoEmVigor(acerto, track.sourceId, playbackRate, player.playbackRate)) {
        registarNaVelocidade(`keeps the mixed speed ${acerto.taxa.toFixed(3)} until the track ends (own ${playbackRate}; no rate write, each one cuts the sound)`);
        return;
      }
      acertoRef.current = null;
    }
    registarNaVelocidade(`engine applies ${playbackRate} | before: ${fotoDaVelocidade(player)}`);
    atualizarVelocidadeDoMotor(player,playbackRate,aplicarVelocidadeNativa);
    registarNaVelocidade(`right after: ${fotoDaVelocidade(player)}`);
    // Sem limpar ao mudar outra vez: é justamente o que acontece entre dois
    // toques seguidos que o relatório tem de mostrar.
    setTimeout(() => registarNaVelocidade(`+0.4 s after ${playbackRate}: ${fotoDaVelocidade(player)}`), 400);
    setTimeout(() => registarNaVelocidade(`+2 s after ${playbackRate}: ${fotoDaVelocidade(player)}`), 2000);
    // E confirma-se, em vez de se confiar: depois de um crossfade o expo-video
    // chegou a repor sozinho a velocidade anterior e a ficar lá (relatório de
    // 26/9) -- ver `corrigirVelocidadeQueFicouAtras`. Só enquanto este pedido
    // for o último e este motor o ativo; numa Jam a velocidade é a da sala.
    const confirmar = (ms: number) => setTimeout(() => {
      if (velocidadeNaSessao(usePlayer.getState().playbackRate, useOuvirJuntos.getState().sessao) !== playbackRate || motorActivo() !== player) return;
      const antes = fotoDaVelocidade(player);
      try {
        if (corrigirVelocidadeQueFicouAtras(player, playbackRate, aplicarVelocidadeNativa)) {
          registarNaVelocidade(`+${ms / 1000} s: engine was not at ${playbackRate}, applied again | before: ${antes} | after: ${fotoDaVelocidade(player)}`);
        }
      } catch {
        // motor largado -- ignorar
      }
    }, ms);
    const verificacoes = [confirmar(600), confirmar(1500)];
    return () => verificacoes.forEach(clearTimeout);
  }, [backend, player, playbackRate]);

  // Guardado num ref para o efeito de arranque poder chamar a versão mais
  // recente sem re-executar a cada render (a função é recriada em cada um).
  const proceedRef = useRef<(h: HarvestResult | null, runId: number) => void>(() => {});

  // Stream resolvido da faixa atual + se já se tentou a rede de segurança
  // (descarregar o ficheiro), para o handler de erro do player os alcançar.
  const streamRef = useRef<YtStream | undefined>(undefined);
  const downloadTriedRef = useRef(false);
  // Evita disparar "ended" mais do que uma vez por faixa (ver bug da duração
  // a dobrar mais abaixo).
  const endedRef = useRef(false);
  /** A última faixa que acabou SOZINHA: a seguinte entra sem fade-in (lib/fadeDeEntrada.ts). */
  const fimNaturalRef = useRef<FimNatural | null>(null);
  /**
   * A faixa que SAI continua a tocar, calada, até a nova estar pronta (27/9).
   *
   * Com o ecrã bloqueado o iOS só deixa começar a tocar uma app que JÁ está a
   * tocar. Pausar a que sai durante o download tirava essa licença: o download
   * acabava, o `play()` era recusado, e só desbloquear e carregar em pausa e
   * play a punha a tocar (João, 27/9). Um "Next" mandado do PC para o iPhone
   * bloqueado caía no mesmo buraco. Assim a sessão de áudio nunca pára: a
   * faixa nova entra no lugar de uma que toca. Tem prazo (`MANTER_VIVO_MS`),
   * e cai sempre que se sai do motor nativo ou alguém pausa.
   */
  const mantidoVivoRef = useRef<{ desde: number } | null>(null);
  // Watchdog de stream que não avança (músicas longas no 4G: o AVPlayer nem
  // sequer ARRANCA o progressivo). `lastProgressRef` = última posição vista +
  // quando; `wantsPlayRef` = a app tenciona estar a tocar (não foi pausada
  // pelo utilizador). Usamos a INTENÇÃO, não o estado real, para apanhar
  // também o caso em que nunca começa (o `playingChange` nunca dispara).
  const lastProgressRef = useRef({ time: 0, at: Date.now() });
  /**
   * O download em curso, e quando avancou pela ultima vez.
   *
   * O watchdog precisa de distinguir "esta lento" de "esta encravado". Um
   * ficheiro grande em 4G pode demorar minutos e nao ha nada de errado nisso
   * -- desde que va andando. O que nao pode acontecer e ficar tudo parado sem
   * ninguem reparar.
   */
  const descarregarRef = useRef({ ativo: false, at: Date.now() });
  const wantsPlayRef = useRef(true);
  /** Quantas ordens de play e de pausa a app já deu (25/12). Ver `verSeFoiDeFora`. */
  const ordensRef = useRef(0);

  /**
   * A faixa que toca enquanto descarrega, quando é o caso (`transmitirAudio`).
   * Fecha-se ao trocar de faixa, ao desmontar e quando o motor passa para o
   * ficheiro: é o que larga a sessão do lado nativo.
   */
  const transmissaoRef = useRef<{
    sessao: string;
    fechar: () => void;
    run: number;
    /** O motor já deu som por aqui. */
    tocou: boolean;
    /** Foi o download que falhou a meio: a culpa é da rede, não do motor. */
    downloadFalhou: boolean;
    /** O erro com que esse download falhou (um 403 do CDN salta o ficheiro). */
    erroDoDownload: unknown;
    /** A rede de segurança já está a passar isto para o ficheiro. */
    socorrida: boolean;
    /** Quando o ficheiro inteiro ficou no disco (para o `primeira_nota`, 20/12). */
    inteiroEm: number | null;
  } | null>(null);
  const fecharTransmissao = () => {
    const t = transmissaoRef.current;
    transmissaoRef.current = null;
    t?.fechar();
  };
  /**
   * A faixa que toca agora vem do stream, e ainda não passou para o ficheiro
   * (20/12): `inteiro` quando o download já acabou, `socorrida` quando a troca
   * para o ficheiro já está a caminho. `null` fora disso. É o que as guardas do
   * fim, da pausa e da passagem perguntam (ver `fimFalsoNoStream`).
   */
  const streamAtual = (): { inteiro: boolean; socorrida: boolean } | null => {
    const t = transmissaoRef.current;
    if (!t || t.run !== runIdRef.current) return null;
    return { inteiro: t.inteiroEm != null, socorrida: t.socorrida };
  };

  /** A duração e o que está carregado, segundo o motor: só para o relatório. */
  const oQueOMotorTem = (): string => {
    try {
      const m = motorActivo();
      return `engine at ${m.currentTime.toFixed(1)}s, thinks it lasts ${m.duration.toFixed(1)}s, loaded to ${m.bufferedPosition.toFixed(1)}s`;
    } catch { return 'engine ?'; }
  };

  /**
   * Como soou esta música, para o relatório (28/12, lib/somDaFaixa.ts): uma linha
   * no primeiro som, e outra uns segundos depois só se o iOS mudou a sessão.
   */
  const somRef = useRef<{ run: number; entrou: ComoEntrou; origem: string; em?: number; visto?: boolean; nativo?: string } | null>(null);
  const anotarSom = () => {
    const s = somRef.current;
    if (!s || s.run !== runIdRef.current || s.visto) return;
    const agora = Date.now();
    const primeira = s.em == null;
    if (!primeira && agora - s.em! < VOLTAR_A_VER_O_SOM_MS) return;
    if (primeira) s.em = agora; else s.visto = true;
    const st = usePlayer.getState();
    const linha = {
      id: track.sourceId, entrou: s.entrou, origem: s.origem,
      saida: descreverSaida(useSaidaDeAudio.getState().saida),
      ganhos: ganhosEmVigor(st), eqDaSaida: !!st.carro && !st.eqDaJam && !st.eqDaEscuta,
      velocidade: velocidadeQueToca(), mantemTom, opus: temOpusEmDisco(track.sourceId),
      automix: st.automix && temAutomixNativo, crossfadeS: st.crossfadeSegundos,
    };
    void estadoDoSomNativo(player).then((nativo) => {
      if (primeira) {
        s.nativo = nativo;
        registarNoSom(linhaDoSom({ ...linha, nativo }), agora);
      } else if (s.nativo !== undefined && nativo !== s.nativo) {
        registarNoSom(`${linha.id}: iOS changed the session while it played: ${s.nativo} -> ${nativo}`, agora);
      }
    });
  };

  /** Quando se pediu a faixa e de onde veio o som: o evento `primeira_nota`. */
  const primeiraNotaRef = useRef<{
    run: number; pedidaEm: number; origem: OrigemDoSom | null;
    /** Quando se deu a fonte ao motor, quando ele a ficou a ter, e quando disse que tocava (`fasesDaPrimeiraNota`, 26/12). */
    dadaEm?: number; prontaEm?: number; aTocarEm?: number;
  } | null>(null);
  /**
   * O arranque desta faixa, para a recuperação imediata (4/10): o relatório da
   * 4.4.1 mostrou uma faixa já no telemóvel, depois de outra acabar sozinha, a
   * tocar um instante e PARAR (velocidade 0, pronta, sem esperar por dados).
   * Só o empurrão do arranque travado a punha a andar, 2 s depois (4,5 s até ao
   * som). Uma paragem destas logo no arranque, sem pausa pedida, resolve-se já:
   * volta ao 0 e toca. Até três vezes por arranque (22/12); o empurrão continua por trás.
   */
  const arranqueRef = useRef<{
    run: number; em: number;
    /** Quantas vezes já se tocou outra vez, e quantas se esperou por ele a carregar (22/12). */
    tentativas: number; esperas: number;
    /** Já há uma verificação marcada. */
    aVer: boolean;
    /** Uma troca de fonte a meio, e não o princípio da música. */
    troca?: boolean;
    /**
     * Onde a música começou, em segundos (8/12): o 0, ou o início marcado à mão, o
     * fim da intro sem música, a sala da Jam. A paragem do arranque mede-se a partir
     * daqui; medida a partir do 0, uma música que começa nos 12 s parecia já ir a
     * meio, e a pausa de fora julgava-a uma pausa do ecrã bloqueado (a 8.0.0 parava
     * na seguinte com o ecrã bloqueado).
     */
    inicioS: number;
    /** Até onde uma paragem é do arranque (22/12): mais no AirPlay, depois de outra acabar. */
    margemS?: number;
  } | null>(null);
  /**
   * Uma troca de fonte a meio da música é um arranque (21/12, o relato da 9.1.1): ao
   * passar do stream para o ficheiro (ou para o HLS) no ponto onde ia, o AVPlayer
   * parou um instante logo depois do play (status 0, o mesmo de uma pausa), e a pausa
   * de fora, que só poupava o arranque a partir do início da música, julgou-o o ecrã
   * bloqueado: a música ficou em pausa sozinha aos 20 s. Os dois vigias do arranque
   * (a pausa de fora e o tocar outra vez) passam a contar de onde a fonte nova começou.
   */
  const vigiarComoArranque = (inicioS: number) => {
    arranqueRef.current = { run: runIdRef.current, em: Date.now(), tentativas: 0, esperas: 0, aVer: false, troca: true, inicioS: Math.max(0, inicioS) };
  };

  // [duration-debug] log único por faixa do player.duration (o valor que o
  // expo-video envia para o Lock Screen) — remover depois de validar.

  // Intervalo do fade-in entre faixas.
  const fadeIntervalRef = useRef<any>(null);
  /** A pausa gradual (8/12): o som desce e só no fim o motor pára (ver `pause`). */
  const pausaPendenteRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Teto de volume desta faixa: 1.0 normalmente, menos quando a normalização
  // está ligada e a faixa é mais alta do que a referência do YouTube. Em ref
  // (não em estado) porque o fade lê-o dentro de um setInterval.
  const ceilingRef = useRef(1.0);

  /** Quanto fica do volume enquanto a música baixa sozinha no fim (`descerSozinha`): 1 fora disso. */
  const descidaRef = useRef(1);

  /** O que o "Fade out" do temporizador deixa passar agora, de 1 a 0 (`lib/temporizador.ts`). */
  const sonoRef = useRef(1);
  const volumeDoSono = (): number => {
    const st = usePlayer.getState();
    if ((!st.sleepTimerEndsAt && !st.pararNoFimDaFaixa) || !useTemporizador.getState().descer) return 1;
    // O "End of song" conta do que resta DESTA música: com outra ainda a chegar, não se sabe.
    const nesta = nativeTrackIdRef.current === track.sourceId;
    return volumeParaDormir(faltaParaDormirMs({
      fimEm: st.sleepTimerEndsAt, noFimDaFaixa: st.pararNoFimDaFaixa && nesta, agora: Date.now(),
      posicaoS: lastProgressRef.current.time,
      duracaoS: st.pararNoFimDaFaixa ? fimComCorte(fimDaMusica(), corteAqui()) ?? duracaoDeConfianca() : null,
      velocidade: velocidadeQueToca(),
    }));
  };
  /** O teto da faixa com a descida do temporizador: é este que se escreve no motor. */
  const tetoAgora = () => ceilingRef.current * volumeDoSono();

  /** Recalcula o teto para a faixa atual. Chamado antes de cada arranque. */
  const applyCeiling = () => {
    ceilingRef.current = targetVolume(
      getLoudnessDb(track.sourceId),
      usePlayer.getState().volumeNormalization
    );
    return ceilingRef.current;
  };

  const fadeIn = (duracaoMs: number = FADE_DE_RETOMA_MS) => {
    if(usePlayer.getState().closing)return;
    if (fadeIntervalRef.current) clearInterval(fadeIntervalRef.current);
    const ceiling = tetoAgora();
    player.volume = 0.0;
    let vol = 0.0;
    // Passos iguais até ao teto, seja ele qual for — o fade dura o mesmo
    // numa faixa normalizada e numa que fica em 1.0. Dez de 100 ms a retomar
    // a meio; cinco de 50 ms numa música escolhida à mão (lib/fadeDeEntrada.ts).
    const passos = duracaoMs >= FADE_DE_RETOMA_MS ? 10 : 5;
    const step = ceiling / passos;
    fadeIntervalRef.current = setInterval(() => {
      if(usePlayer.getState().closing){clearInterval(fadeIntervalRef.current);fadeIntervalRef.current=null;return;}
      vol += step;
      if (vol >= ceiling) {
        vol = ceiling;
        clearInterval(fadeIntervalRef.current!);
        fadeIntervalRef.current = null;
      }
      player.volume = vol;
    }, duracaoMs / passos);
  };

  /**
   * Leva o volume do motor a `para` em `ms`, pela curva do fade e por um relógio
   * absoluto (8/12, a pausa e a retoma graduais). Pelo `fadeIntervalRef`: quem não
   * mexe no volume a meio de um fade (o abafo do refrão, a normalização) também
   * não mexe a meio deste, e um fade novo substitui-o.
   */
  const deslizarMotor = (para: number, ms: number) => {
    if (fadeIntervalRef.current) clearInterval(fadeIntervalRef.current);
    let de = 0;
    try { de = player.volume; } catch { return; }
    const inicio = Date.now();
    fadeIntervalRef.current = setInterval(() => {
      if (usePlayer.getState().closing) { clearInterval(fadeIntervalRef.current); fadeIntervalRef.current = null; return; }
      const t = Math.min(1, (Date.now() - inicio) / ms);
      try { player.volume = de + (para - de) * curvaDoFade(t); } catch { /* motor sem fonte */ }
      if (t >= 1) { clearInterval(fadeIntervalRef.current); fadeIntervalRef.current = null; }
    }, 20);
  };
  /** O volume de sempre desta faixa: o teto da normalização, com o abafo do refrão e a descida do fim. */
  const volumeDeSempre = () => tetoAgora() * abafoDoRefrao() * descidaRef.current;

  /**
   * A descida do temporizador de dormir (28/12): o volume que o motor já tem por causa dela
   * mudou? Chamada a cada `timeUpdate`, que é o que corre com o ecrã bloqueado, e quando o
   * temporizador muda. Numa passagem é a curva que a leva (`volumeDoSono`).
   */
  const acompanharOSono = () => {
    const v = volumeDoSono();
    const antes = sonoRef.current;
    if (v === antes) return;
    if (antes === 1) registarNaFila(`${track.sourceId}: sleep timer, fading out`);
    sonoRef.current = v;
    if (passagemRef.current || mantidoVivoRef.current || pausaPendenteRef.current || usePlayer.getState().closing) return;
    if (v > antes) {
      // Desligou-se (ou deu-se mais tempo) a meio: sobe, em vez de saltar.
      let aTocar = false;
      try { aTocar = wantsPlayRef.current && player.playing; } catch { /* motor sem fonte */ }
      if (aTocar) { deslizarMotor(volumeDeSempre(), FADE_DO_PLAY_MS); return; }
    } else if (fadeIntervalRef.current) return;
    try { player.volume = volumeDeSempre(); } catch { /* motor sem fonte */ }
  };

  /**
   * Cala a faixa que sai e deixa-a a TOCAR (ver `mantidoVivoRef`). Devolve se
   * ficou: parada, pausa-se como sempre. Tem prazo: passado `MANTER_VIVO_MS`
   * ainda sem faixa nova, pára de vez.
   */
  const manterVivoCalado = (m: typeof player): boolean => {
    try {
      if (!m.playing) return false;
      if (fadeIntervalRef.current) {
        clearInterval(fadeIntervalRef.current);
        fadeIntervalRef.current = null;
      }
      m.volume = 0;
      if (!mantidoVivoRef.current) {
        const vivo = { desde: Date.now() };
        mantidoVivoRef.current = vivo;
        registarNaVelocidade(`keep playing muted until the next track is ready | ${fotoDaVelocidade(m)}`);
        setTimeout(() => {
          if (mantidoVivoRef.current !== vivo) return;
          mantidoVivoRef.current = null;
          try { m.pause(); } catch { /* motor largado */ }
          registarNaVelocidade(`muted keep-alive ran out after ${MANTER_VIVO_MS / 1000}s`);
        }, MANTER_VIVO_MS);
      }
      return true;
    } catch {
      return false;
    }
  };

  /**
   * Quantas vezes por segundo queremos saber a posição.
   *
   * É a única decisão sobre o ritmo dos eventos de tempo, e a regra vive em
   * `intervaloDaPosicao` (src/lib/crossfade.ts, testada). Com o ecrã bloqueado,
   * o ritmo rápido da faixa seguinte pronta só vale perto do fim: valia a
   * música inteira, e eram quatro vezes mais travessias nativo -> JS com o
   * telemóvel no bolso.
   *
   * Corre também a cada `timeUpdate` (é aí que se sabe quanto falta), e só
   * escreve no motor quando o ritmo muda.
   */
  /**
   * A passagem que o ritmo da posição tem de apanhar: a do crossfade, ou a do
   * AutoMix, que pode começar antes (no último tempo forte em que cabe).
   */
  const fadeParaORitmo = (duracao: number | null) => {
    const st = usePlayer.getState();
    const a = automixRef.current;
    const plano = a?.de === track.sourceId ? a.plano : null;
    return plano && duracao ? Math.max(passagemS(st), duracao - plano.inicioS) : passagemS(st);
  };

  const reporIntervaloDeTempo = () => {
    const ponto = pontoDaPosicaoRef.current?.sourceId === track.sourceId ? pontoDaPosicaoRef.current : null;
    const corte = corteAqui();
    const passo = intervaloDaPosicao({
      aPassar: !!passagemRef.current || descidaRef.current < 1 || sonoRef.current < 1,
      // Os cortes do AutoMix são de uma batida: a 0,25 s ouviam-se aos degraus.
      aPassarDepressa: !!passagemRef.current?.curva,
      aEsperaDoSom: wantsPlayRef.current && nativeTrackIdRef.current === track.sourceId && usePlayer.getState().buffering,
      seguintePronta: !!seguinteRef.current?.pronta,
      podeDescerSozinha: passagemS(usePlayer.getState()) > 0,
      ativa: AppState.currentState === 'active',
      posicaoSegundos: ponto?.posicao ?? null,
      duracaoSegundos: ponto?.duracao ?? null,
      // O fim marcado à mão (1/12) conta como o fim da música.
      fimMusicalSegundos: fimComCorte(fimDaMusica(), corte),
      duracaoDoFade: fadeParaORitmo(ponto?.duracao ?? null),
      pertoDoFimMarcado: pertoDoFim(ponto?.posicao, corte),
    });
    const aplicado = intervaloAplicadoRef.current;
    if (aplicado && aplicado.motor === player && aplicado.sourceId === track.sourceId && aplicado.passo === passo) return;
    try {
      player.timeUpdateEventInterval = passo;
      intervaloAplicadoRef.current = { motor: player, sourceId: track.sourceId, passo };
    } catch {
      // motor já libertado — ignorar
    }
  };

  /**
   * Deixa a faixa seguinte carregada no motor em espera, calada.
   *
   * Só usa o ficheiro que o Smart Cache já descarregou: nada aqui vai à
   * rede. Se o download ainda não acabou, não se prepara nada e a mudança
   * de faixa segue o caminho normal -- é melhor perder a passagem do que
   * gastar 4G a correr atrás dela.
   *
   * Com o crossfade nas Definições em 0, o `podeCrossfade` corta logo na
   * primeira linha e isto nunca chega a preparar nada.
   */
  const prepararSeguinte = async () => {
    if (aPrepararRef.current || backend !== 'native') return;
    const st = usePlayer.getState();
    // Nenhuma com o "End of song" (25/12): com o crossfade ligado, a seguinte entrava por
    // cima do fim, e parava logo a seguir.
    const seguinte = st.proximaFaixaParaOMotor();
    if (!seguinte || (seguinte.source !== 'youtube' && seguinte.source !== 'local')) return;
    if (seguinte.sourceId === track.sourceId) return;
    if (seguinteRef.current?.sourceId === seguinte.sourceId) return;

    // NUMA JAM, SÓ A PASSAGEM DA SALA (30/12, state/passagemDaSala.ts): a que o aparelho
    // do anfitrião calcula e manda, sempre para a primeira da fila partilhada. Cada um a
    // fazer a sua é que não pode ser, e o crossfade também não. O que aqui se aprendeu:
    //
    // Uma passagem tem de saber, com antecedência, qual é a faixa seguinte --
    // é isso que ela prepara no segundo motor. Numa sessão isso não se sabe: a
    // faixa seguinte sai da fila PARTILHADA, e essa só é consumida no fim da
    // música, depois de se esperar por quem ainda está a descarregar.
    //
    // Com os dois ligados, o crossfade preparava a faixa seguinte LOCAL e
    // começava a passagem; ao chegar ao fim, a sessão mandava tocar outra --
    // a da fila. Duas faixas a disputar o mesmo instante, com dois motores a
    // trocar de papéis a meio. O resultado foi a app a partir-se.
    //
    // Sem o plano da sala continua a não haver passagem: a música acaba, e a sala avança.
    const naSala = !!useOuvirJuntos.getState().sessao;
    if (naSala && !passagemDaSala(track.sourceId) && !(conduzAPassagemDaSala() && temAutomixNativo)) return;

    // A TOCAR ENQUANTO DESCARREGA (20/12): nenhuma passagem (AutoMix ou
    // crossfade) começa com o download desta por acabar. A que sai tem de ter o
    // fim no disco: a análise do ritmo lê o ficheiro dela, e uma falta de bytes a
    // meio da curva -- com a velocidade acertada e a espera do buffer desligada --
    // era a passagem a encravar com as duas a tocar. Isto corre a cada
    // `timeUpdate`, por isso volta a tentar-se sozinho, e o download acaba em
    // segundos.
    const emStream = streamAtual();
    if (emStream && !emStream.inteiro) return;

    // A passagem do AutoMix de quem se segue (29/12): o plano já vem feito, e é ele que diz
    // quando. Sem o AutoMix nativo não há como fazê-la.
    const dele = passagemDeQuemSigo(track.sourceId) ?? passagemDaSala(track.sourceId);
    if (dele && !temAutomixNativo) return;

    const duracao = duracaoDeConfianca();
    if (!dele && st.automix && temAutomixNativo && !(duracao != null && Number.isFinite(duracao) && duracao > 0)) {
      avisarImpedimentoDoAutomix(seguinte.sourceId, 'duration missing');
    }
    if (
      !dele && !podeCrossfade({
        duracaoDoFade: passagemS(st),
        duracaoSegundos: duracao,
        posicaoSegundos: lastProgressRef.current.time,
        temFaixaSeguinte: true,
        repeatUma: repeteEstaMusica(st),
        backendNativo: true,
        seguinteCarregada: false,
        aDecorrer: false,
        // Duas faixas do mesmo disco entram uma na outra sem fade (24/10).
        mesmoDisco: seguemNoMesmoDisco(track, seguinte),
      })
    ) {
      return;
    }
    // Só perto do fim. Preparar no primeiro segundo deixava um AVPlayerItem
    // inteiro em memória durante a faixa toda, sem proveito nenhum. O fim é o
    // marcado à mão, quando há (1/12): a passagem acaba lá.
    const falta = dele ? 0 : (corteAqui()?.fimS ?? duracao!) - lastProgressRef.current.time;
    // Com o AutoMix mais cedo: a passagem pode começar uns compassos antes, e
    // o ritmo das duas tem de estar lido antes disso.
    if (falta > passagemS(st) + (st.automix && temAutomixNativo ? 45 : 20)) return;

    const ficheiro = cachedAudioFile(seguinte.sourceId);
    if (!ficheiro.exists) {
      if (st.automix && temAutomixNativo) avisarImpedimentoDoAutomix(seguinte.sourceId, 'next local audio missing');
      return;
    }
    // Um Opus que ainda não tocou neste telemóvel não entra numa passagem: se
    // o AVPlayer o recusar, a recusa acontece no motor em ESPERA, onde nada a
    // vê nem recua (lib/saudeDoOpus.ts). Entra pelo caminho normal, que recua.
    if (temOpusEmDisco(seguinte.sourceId) && !opusProvado()) return;

    // O que ESTA faixa lembra. O equalizador e a velocidade são por faixa, e
    // sem registo voltam ao padrão -- é o mesmo cálculo que o `playTrack` faz.
    // Tem de ser feito aqui e não lá: a store só passa a estes valores quando a
    // faixa começar mesmo, e nessa altura a passagem já acabou.
    // A que entra na passagem de um amigo vem como ele a ouve. Numa Jam vai à velocidade da sala, com o EQ
    // de cada um, a não ser que o anfitrião partilhe o dele.
    const eqDeFora = !!dele && (!naSala || useOuvirJuntos.getState().sessao?.eqPartilhado === true);
    const ajuste = dele && eqDeFora ? { rate: dele.taxaEntra, ganhos: dele.ganhos } : ajusteAoTocar(
      st.ajustesPorFaixa,
      chaveDaFaixa(seguinte),
      // A base com o Recommended (25/10): a curva dos auscultadores ligados.
      { rate: st.padraoRate, ganhos: baseDoEq(st) },
    );

    aPrepararRef.current = true;
    seguinteRef.current = {
      sourceId: seguinte.sourceId,
      pronta: false,
      rate: arredondarRate(velocidadeNaSessao(ajuste.rate, useOuvirJuntos.getState().sessao)),
    };
    // Guardado por cima do `await`: enquanto esta faixa não estiver `pronta`
    // não há troca de motor nenhuma, por isso não pode ficar obsoleto.
    const emEspera = motorEmEspera;
    try {
      emEspera.volume = 0;
      await trocarFonte(emEspera, {
        uri: ficheiro.uri,
        contentType: 'progressive',
        metadata: metadadosDoEcraBloqueado(seguinte),
      }, { desistir: () => seguinteRef.current?.sourceId !== seguinte.sourceId });
      // A faixa pode ter mudado enquanto isto carregava.
      if (seguinteRef.current?.sourceId === seguinte.sourceId) {
        // O perfil DELA no motor DELA, antes de soar uma amostra. É isto que
        // faz a música que entra numa passagem já vir com o equalizador certo,
        // em vez de o apanhar de repente no fim do fade.
        // No carro, quem entra também leva a curva do carro, e não a sua.
        const ganhosDaSeguinte = eqDeFora ? ajuste.ganhos : usePlayer.getState().carro?.ganhos ?? ajuste.ganhos;
        // Com o AutoMix, o tap monta-se JÁ, antes de ela soar, mesmo com o EQ
        // plano: uma margem um nada abaixo de 1 (-0,02 dB) obriga o nativo a
        // montá-lo. É ele que deixa trocar os graves a meio de uma passagem
        // sem o corte de o montar com o som a correr (DuotoneEq).
        const comAutomix = (!!dele || usePlayer.getState().automix) && temAutomixNativo;
        const margem = compensacaoLinear(ganhosDaSeguinte);
        aplicarEqualizadorNativo(emEspera, ganhosDaSeguinte, comAutomix ? Math.min(margem, MARGEM_QUE_MONTA_O_TAP) : margem);
        if (comAutomix) comTapRef.current.set(emEspera, seguinte.sourceId);
        // O início marcado DELA (1/12): a passagem fá-la entrar já de lá.
        const inicioDela = corteAoTocar(seguinte)?.inicioS ?? 0;
        if (inicioDela > 0) {
          try { emEspera.currentTime = inicioDela; } catch { /* entra do início */ }
        }
        seguinteRef.current.ganhos = [...ganhosDaSeguinte];
        seguinteRef.current.pronta = true;
        // Daqui até ao fim da faixa vale a pena saber a posição mais vezes.
        reporIntervaloDeTempo();
      }
    } catch {
      // Fica marcada como tentada e não pronta. Voltar a pôr `null` fazia o
      // `timeUpdate` tentar de segundo a segundo, até ao fim da faixa, um
      // ficheiro que o AVPlayer já recusou.
      if (seguinteRef.current?.sourceId === seguinte.sourceId) {
        seguinteRef.current.pronta = false;
      }
    } finally {
      aPrepararRef.current = false;
    }
  };

  /**
   * Cala quem estava a entrar e devolve a faixa atual ao teto dela.
   *
   * É o `abortar` do src/lib/crossfade.ts, e é a saída que apanha o caso
   * perigoso: saltar a meio de uma passagem para uma faixa que NÃO é a que
   * estava a entrar. Sem isto ficavam duas músicas a tocar ao mesmo tempo.
   */
  /**
   * Os perfis de EQ das duas sem os cortes da passagem (AutoMix). Quem sai
   * pode continuar a tocar (uma passagem desfeita) e tem de voltar a ter os
   * graves; quem entra fica com o dela.
   */
  const reporEqDaPassagem = (p: NonNullable<typeof passagemRef.current>) => {
    if (!p.curva) return;
    if (p.eqSai && p.ganhosSai) aplicarEqualizadorNativo(player, p.ganhosSai, compensacaoLinear(p.ganhosSai));
    if (p.ganhosEntra) aplicarEqualizadorNativo(motorEmEspera, p.ganhosEntra, compensacaoLinear(p.ganhosEntra));
  };

  const abortarPassagem = () => {
    const p = passagemRef.current;
    if (!p) return;
    reporEqDaPassagem(p);
    desfazerPassagem();
    passagemRef.current = null;
    seguinteRef.current = null;
    // Uma entrada do AutoMix desfeita: se ainda não tinha começado, o plano
    // volta a valer (a seguinte prepara-se outra vez); se já tinha, a que
    // entrava já tocou um bocado, e o fim desta faixa fica com o crossfade.
    const a = automixRef.current;
    if (a && p.inicioS != null && a.estado === 'agendado') {
      a.estado = lastProgressRef.current.time >= p.inicioS - 0.05 ? 'falhou' : 'pronto';
    }
    endedRef.current = false;
    reporIntervaloDeTempo();
    try {
      motorEmEspera.pause();
      motorEmEspera.volume = 0;
    } catch {
      // motor sem fonte — ignorar
    }
    try {
      player.volume = p.tetoSai * volumeDoSono();
    } catch {
      // motor sem fonte — ignorar
    }
  };

  /**
   * A passagem chegou ao fim. Avança a fila pelo caminho de sempre.
   *
   * Repare-se que não se chama `next()`: manda-se o mesmo `ended` que o fim
   * de uma faixa manda. É o `ended` que sabe de repeat, de rádio no fim da
   * fila e do resto -- e assim a passagem não tem de saber nada disso.
   */
  const terminarPassagem = () => {
    const p = passagemRef.current;
    if (!p) return;
    // Ligar o repeat "one" a meio de uma passagem tira-lhe a razão de ser:
    // a faixa vai repetir-se, não vai entregar o lugar a ninguém. Aborta e
    // deixa o `playToEnd` tratar da repetição, como sempre. Sem isto o
    // `ended` mandava repetir a faixa que sai -- que a curva já tinha
    // deixado em silêncio -- com a seguinte a tocar por cima.
    // O mesmo com o "End of song" escolhido a meio dela: esta acaba, e pára.
    if (repeteEstaMusica() || usePlayer.getState().pararNoFimDaFaixa) {
      abortarPassagem();
      return;
    }
    reporEqDaPassagem(p);
    // Numa Jam é isto que faz o leitor passar já para a que entrou (30/12).
    passagemAcabou(track.sourceId, p.sourceId);
    passagemRef.current = null;
    reporIntervaloDeTempo();
    try {
      motorEmEspera.volume = p.tetoEntra * volumeDoSono();
    } catch {
      // motor sem fonte — ignorar
    }
    endedRef.current = true;
    registarNaFila(
      `${track.sourceId}: crossfade handed over at ${lastProgressRef.current.time.toFixed(1)}s`
      + ` of ${track.durationSeconds ?? streamRef.current?.durationSeconds ?? '?'}s`,
    );
    // A partir daqui a fila TEM de avançar. Se não avançar, quem entrou
    // fica a tocar sem ninguém a saber -- ver o ouvinte do motor em espera.
    entregaRef.current = { deQual: track.sourceId, quando: Date.now() };
    onStateChange('ended');
  };

  /**
   * A velocidade a que a faixa que toca se OUVE: a acertada de uma passagem
   * do AutoMix, enquanto vale, senão a da loja. Os andamentos da passagem
   * seguinte comparam-se com esta.
   */
  const velocidadeQueToca = () => {
    const pedida = ritmoDeQuemSigo() ?? velocidadeNaSessao(usePlayer.getState().playbackRate, useOuvirJuntos.getState().sessao);
    try {
      return velocidadeQueSeOuve(acertoRef.current, track.sourceId, pedida, player.playbackRate);
    } catch {
      return pedida;
    }
  };

  /**
   * Começa a passagem: a faixa seguinte arranca calada por cima da atual.
   *
   * O relógio da passagem é o `timeUpdate` do motor que sai, e NÃO um
   * `setInterval`: com o ecrã bloqueado o iOS suspende os temporizadores de
   * JS e a passagem ficava congelada a meio, com as duas faixas a meio
   * volume. O `timeUpdate` vem do AVPlayer e continua a chegar. Enquanto ela
   * dura pede-se um evento a cada 0,25 s, para a curva não se ouvir aos
   * degraus -- são uns segundos, não é o regime normal.
   *
   * O `endedRef` fica logo marcado: daqui em diante quem avança a fila é o
   * fim da passagem, não o `playToEnd` da faixa que sai.
   */
  const comecarPassagem = (seguinte: Track) => {
    const st = usePlayer.getState();
    // Com um acerto de andamento a valer, a que sai acaba à velocidade em que
    // está: uma escrita agora cortava o fim dela (31/10).
    passagemRef.current = {
      sourceId: seguinte.sourceId,
      tetoSai: ceilingRef.current,
      tetoEntra: targetVolume(getLoudnessDb(seguinte.sourceId), st.volumeNormalization),
      duracaoDoFade: passagemS(st),
    };
    endedRef.current = true;
    if (fadeIntervalRef.current) {
      clearInterval(fadeIntervalRef.current);
      fadeIntervalRef.current = null;
    }
    reporIntervaloDeTempo();
    try {
      motorEmEspera.volume = 0;
      // A velocidade DELA, e não a da faixa que sai: é por faixa, tal como o
      // equalizador, e veio calculada do `prepararSeguinte`. Com a da que sai,
      // quem entra tocava o fade inteiro à velocidade errada e saltava de tom
      // no instante da troca.
      registarNaVelocidade(`play at track start/crossfade (motorEmEspera) | ${fotoDaVelocidade(motorEmEspera)}`);
      tocarNaVelocidade(motorEmEspera,seguinteRef.current?.rate ?? st.playbackRate,aplicarVelocidadeNativa);
      // As Duas luas (C9): daqui em diante andam sozinhas, o motor só diz se a desfaz.
      anunciarPassagem({ de: track.sourceId, para: seguinte, comecaEm: Date.now(), duracaoMs: (passagemS(st) * 1000) / velocidadeQueToca(), automix: null });
    } catch {
      abortarPassagem();
    }
  };

  /**
   * O plano do AutoMix entre a faixa que toca e a seguinte preparada (25/10):
   * o ritmo das duas (guardado, ou lido agora do disco) e a decisão do
   * `planoDoAutomix`. Só a 1x nas duas: com outra velocidade a grelha de uma
   * não é a da outra. Sem plano fica o crossfade de sempre.
   */
  const calcularPlanoDoAutomix = async (seguinte: Track) => {
    const de = track.sourceId;
    const para = seguinte.sourceId;
    const pedido = { de, para, estado: 'a-calcular' as const, plano: null };
    automixRef.current = pedido;
    let plano: PlanoDoAutomix | null = null;
    let motivo = 'plan has no usable transition';
    try {
      const st = usePlayer.getState();
      const duracao = duracaoDeConfianca();
      const ficheiroSai = cachedAudioFile(de);
      const ficheiroEntra = cachedAudioFile(para);
      // A que sai pode estar ainda à velocidade acertada da passagem anterior (31/10).
      const taxaSai = velocidadeQueToca();
      const taxaEntra = seguinteRef.current?.rate ?? 1;
      // Com o início ou o fim marcados à mão (1/12) fica o crossfade: o plano
      // lê o ritmo do princípio e do fim do ficheiro, e esses já não se ouvem.
      const impedimento = corteAqui() || corteAoTocar(seguinte)
        ? 'start or end set by hand'
        : impedimentoDoAutomix({
          duracaoS: duracao, rateSai: taxaSai, rateEntra: taxaEntra,
          localSai: ficheiroSai.exists, localEntra: ficheiroEntra.exists, hls: !!streamRef.current?.isHls,
          comVelocidade: temAutomixComVelocidade,
        });
      if (impedimento) motivo = impedimento;
      else if (duracao) {
        const sai = await analisarRitmoComDiagnostico(de, ficheiroSai.uri);
        const entra = await analisarRitmoComDiagnostico(para, ficheiroEntra.uri);
        plano = planoDoAutomix({
          sai: sai.ritmo?.fim ?? null,
          entra: entra.ritmo?.inicio ?? null,
          fimMusicalS: fimMusicalGuardado(de),
          duracaoSaiS: duracao,
          suaveS: passagemS(st),
          // A velocidade de cada uma (26/10): os andamentos comparam-se como se ouvem.
          taxaSai,
          taxaEntra,
          // Numa Jam andam todos à velocidade da sala, e nem um nada ao lado dela.
          podeAcertar: temAutomixComVelocidade && !useOuvirJuntos.getState().sessao,
        });
        const faltas: string[] = [];
        if (!sai.ritmo?.fim) faltas.push(`current: ${sai.motivo ?? 'end has no usable rhythm (silence, steady sound or less than 8s)'}`);
        if (!entra.ritmo?.inicio) faltas.push(`next: ${entra.motivo ?? 'start has no usable rhythm (silence, steady sound or less than 8s)'}`);
        motivo = faltas.length ? faltas.join('; ')
          : `no room for transition (duration ${duracao}s, musical end ${fimMusicalGuardado(de) ?? sai.ritmo?.fim?.somS}s)`;
      }
    } catch {
      plano = null;
      motivo = 'planning failed while reading local audio';
    }
    // Uma resposta de uma passagem antiga nao substitui a da fila atual.
    if (automixRef.current !== pedido) return;
    if (usePlayer.getState().current?.sourceId !== de || usePlayer.getState().proximaFaixaParaOMotor()?.sourceId !== para) {
      automixRef.current = null;
      return;
    }
    automixRef.current = { de, para, estado: plano ? 'pronto' : 'falhou', plano };
    // A contagem do carro conta até ao ponto do plano (11/12); sem ele, até ao crossfade.
    marcarInicioDaSeguinte(plano ? { de, para, inicioS: plano.inicioS } : null);
    // Quem nos segue faz a mesma passagem (29/12), e fica à velocidade a que esta ficar
    // aqui: a acertada até ao fim dela (`acertoQueFica`).
    const taxaEntra = seguinteRef.current?.rate ?? 1;
    anunciarAosAmigos(plano && seguinte.source === 'youtube' ? {
      de, para: seguinte as PassagemDoAmigo['para'], plano, taxaEntra,
      taxaDepois: acertoQueFica(para, taxaEntra * plano.acertoEntra, taxaEntra)?.taxa ?? taxaEntra,
      ganhos: [...(seguinteRef.current?.ganhos ?? ajusteAoTocar(
        usePlayer.getState().ajustesPorFaixa, chaveDaFaixa(seguinte),
        { rate: taxaEntra, ganhos: baseDoEq(usePlayer.getState()) },
      ).ganhos)],
    } : null);
    registarNaFila(plano ? `${de} -> ${para}: ${descreverPlano(plano)}`
      : `${de} -> ${para}: automix without a plan: ${motivo} (crossfade instead)`);
    reporIntervaloDeTempo();
  };

  /**
   * Marca a entrada da seguinte no instante do plano. Daqui em diante é como
   * uma passagem do crossfade: os volumes cruzam-se ao ritmo do `timeUpdate`,
   * e o fim dela entrega o lugar. Se o nativo não a agendar, desfaz-se, e o
   * fim desta faixa fica com o crossfade de sempre.
   */
  const agendarAutomix = async (seguinte: Track, plano: PlanoDoAutomix) => {
    const a = automixRef.current;
    if (!a || a.estado !== 'pronto') return;
    a.estado = 'agendado';
    const st = usePlayer.getState();
    // Os graves da que sai só se mexem se o tap dela já estava montado antes
    // de ela soar (ou se ela tem EQ próprio, que o monta ao carregar).
    const ganhosSai = [...eqGanhos];
    const eqSai = comTapRef.current.get(player) === track.sourceId || !ePlano(ganhosSai);
    passagemRef.current = {
      sourceId: seguinte.sourceId,
      tetoSai: ceilingRef.current,
      tetoEntra: targetVolume(getLoudnessDb(seguinte.sourceId), st.volumeNormalization),
      duracaoDoFade: plano.duracaoS,
      inicioS: plano.inicioS,
      curva: plano.curva,
      preparacaoS: preparacaoDaCurva(plano.curva),
      ganhosSai,
      ganhosEntra: seguinteRef.current?.ganhos,
      eqSai,
      eqAplicado: { sai: '', entra: '' },
    };
    // Como no crossfade: daqui em diante quem avança a fila é o fim da passagem.
    endedRef.current = true;
    if (fadeIntervalRef.current) {
      clearInterval(fadeIntervalRef.current);
      fadeIntervalRef.current = null;
    }
    reporIntervaloDeTempo();
    const sai = player;
    const entra = motorEmEspera;
    // A que entra arranca já com o volume e os cortes do primeiro instante da
    // curva: numa passagem de corte ela entra cheia, e o "um" dela não pode
    // ficar calado à espera do primeiro evento de tempo.
    aplicarCurvaNaQueEntra(0);
    // A que entra arranca à velocidade dela, a que o `prepararSeguinte` lhe
    // calculou -- acertada ao andamento da que sai numa passagem na batida
    // (`acertoEntra`). No fim da passagem a loja muda de faixa e o motor volta
    // a pôr a velocidade dela.
    const ok = await agendarEntradaNativa(sai, entra, plano.inicioS, plano.entraEmS, (seguinteRef.current?.rate ?? 1) * plano.acertoEntra);
    const minha = passagemRef.current?.sourceId === seguinte.sourceId && passagemRef.current?.inicioS === plano.inicioS;
    if (ok && minha) {
      registarNaFila(`${track.sourceId}: automix scheduled (${plano.tipo})`);
      // As Duas luas (C9): o JS sabe do plano até 3 s antes, e elas esperam pelo instante marcado.
      anunciarPassagem({
        de: track.sourceId, para: seguinte,
        comecaEm: Date.now() + (Math.max(0, plano.inicioS - player.currentTime) * 1000) / velocidadeQueToca(),
        duracaoMs: (plano.duracaoS * 1000) / velocidadeQueToca(),
        automix: automixAVista(plano),
      });
      return;
    }
    // Agendada depois de a passagem ter sido desfeita (uma pausa, um salto a
    // meio do agendamento): cala-se, senão entrava sozinha à hora marcada.
    if (ok) {
      try {
        entra.pause();
        entra.volume = 0;
      } catch {
        // motor sem fonte — ignorar
      }
    }
    if (minha) abortarPassagem();
    if (automixRef.current === a) a.estado = 'falhou';
    anunciarAosAmigos(null);
    marcarInicioDaSeguinte(null);
    registarNaFila(`${track.sourceId}: automix not scheduled (crossfade instead)`);
  };

  /**
   * No `timeUpdate`, com a seguinte pronta: o AutoMix trata desta passagem
   * (ou está a preparar-se para ela), ou fica o crossfade?
   *
   * O PRAZO (28/12): o plano espera-se até à hora do crossfade, e não mais. Um
   * ritmo que ficasse por ler deixava isto em `a-calcular` até ao fim, e a música
   * acabava a seco. O plano que chegar depois é deitado fora (`calcularPlanoDoAutomix`).
   */
  const automixTrataDela = (seguinte: Track, posicao: number, naHoraDoCrossfade: boolean): boolean => {
    const st = usePlayer.getState();
    // A de quem se segue (29/12) vale com o AutoMix desligado aqui: ouve-se o que ele ouve.
    const dele = passagemDeQuemSigo(track.sourceId) ?? passagemDaSala(track.sourceId);
    if ((!st.automix && !dele) || !temAutomixNativo) return false;
    if (dele && automixRef.current?.estado !== 'agendado' && automixRef.current?.plano !== dele.plano) {
      automixRef.current = { de: dele.de, para: dele.para.sourceId, estado: 'pronto', plano: dele.plano };
      registarNaFila(`${dele.de} -> ${dele.para.sourceId}: ${descreverPlano(dele.plano)} (from the ${useOuvirJuntos.getState().sessao ? 'Jam host' : 'friend you follow'})`);
      reporIntervaloDeTempo();
    }
    const a = automixRef.current;
    if (!a || a.de !== track.sourceId || a.para !== seguinte.sourceId) {
      void calcularPlanoDoAutomix(seguinte);
      return true;
    }
    if (a.estado === 'a-calcular' && naHoraDoCrossfade) {
      automixRef.current = { de: a.de, para: a.para, estado: 'falhou', plano: null };
      marcarInicioDaSeguinte(null);
      registarNaFila(`${a.de} -> ${a.para}: automix plan not ready in time (crossfade instead)`);
      return false;
    }
    if (a.estado === 'a-calcular' || a.estado === 'agendado') return true;
    if (a.estado !== 'pronto' || !a.plano) return false;
    if (deveAgendar(a.plano, posicao)) {
      void agendarAutomix(seguinte, a.plano);
      return true;
    }
    // Ainda falta para a hora: espera por ela. Já passou (um seek, um evento
    // atrasado): fica o crossfade.
    if (a.plano.inicioS - posicao > 0.4) return true;
    a.estado = 'falhou';
    anunciarAosAmigos(null);
    marcarInicioDaSeguinte(null);
    registarNaFila(`${track.sourceId}: automix too late (${posicao.toFixed(2)}s, planned ${a.plano.inicioS.toFixed(2)}s; crossfade instead)`);
    return false;
  };

  /**
   * O volume e os cortes de graves e agudos da que ENTRA num instante da
   * curva do AutoMix (antes do instante marcado, os do primeiro).
   */
  const aplicarCurvaNaQueEntra = (decorrido: number) => {
    const p = passagemRef.current;
    if (!p?.curva) {
      try { motorEmEspera.volume = 0; } catch {}
      return;
    }
    const e = estadoDaPassagem(p.curva, decorrido);
    try {
      motorEmEspera.volume = p.tetoEntra * e.volEntra * volumeDoSono();
    } catch {
      // motor sem fonte — ignorar
    }
    const chave = `${e.gravesEntra.toFixed(1)}|${e.mediosEntra.toFixed(1)}|${e.agudosEntra.toFixed(1)}`;
    if (p.ganhosEntra && p.eqAplicado && p.eqAplicado.entra !== chave) {
      p.eqAplicado.entra = chave;
      const g = ganhosComPassagem(p.ganhosEntra, e.gravesEntra, e.mediosEntra, e.agudosEntra);
      aplicarEqualizadorNativo(motorEmEspera, g, Math.min(compensacaoLinear(g), MARGEM_QUE_MONTA_O_TAP));
    }
  };

  /** O volume e os cortes da que SAI num instante da curva do AutoMix. */
  const aplicarCurvaNaQueSai = (decorrido: number) => {
    const p = passagemRef.current;
    if (!p?.curva) return;
    // Nunca a velocidade: a dobra de 26/10 (até 2 semitons, em três escritas) cortava
    // o som três vezes na que ainda se ouvia (23/12, o relato da 9.2.2). Ver `podeDobrar`.
    const e = estadoDaPassagem(p.curva, decorrido);
    try {
      player.volume = p.tetoSai * e.volSai * volumeDoSono();
    } catch {
      // motor sem fonte — ignorar
    }
    const chave = `${e.gravesSai.toFixed(1)}|${e.mediosSai.toFixed(1)}|${e.agudosSai.toFixed(1)}`;
    if (p.eqSai && p.ganhosSai && p.eqAplicado && p.eqAplicado.sai !== chave) {
      p.eqAplicado.sai = chave;
      const g = ganhosComPassagem(p.ganhosSai, e.gravesSai, e.mediosSai, e.agudosSai);
      aplicarEqualizadorNativo(player, g, Math.min(compensacaoLinear(g), MARGEM_QUE_MONTA_O_TAP));
    }
  };

  /** Um passo da curva, a cada evento de tempo do motor que sai. */
  const avancarPassagem = (posicaoSegundos: number, duracaoSegundos: number) => {
    const p = passagemRef.current;
    if (!p) return;
    const duracaoDoFade = p.duracaoDoFade;
    // O decorrido lê-se da POSIÇÃO e não de um relógio: se um evento se
    // atrasar, o passo seguinte apanha o atraso em vez de o acumular. No
    // AutoMix conta-se do instante marcado, e antes dele só a que sai mexe
    // (o corte prepara-a uns segundos antes).
    // Fora do AutoMix conta-se do MESMO fim que a fez começar (1/12): o da
    // música ou o marcado à mão. Contada do fim do ficheiro, uma passagem
    // começada antes de um fim marcado ficava com a que entra calada e a que
    // sai a tocar o que se cortou.
    const decorrido = p.inicioS != null
      ? posicaoSegundos - p.inicioS
      : decorridoDaPassagem({
        duracaoDoFade, duracaoSegundos, posicaoSegundos,
        fimMusicalSegundos: fimComCorte(fimDaMusica(), corteAqui()),
      });
    if (p.inicioS != null && decorrido < -(p.preparacaoS ?? 0)) return;
    if (p.curva) {
      aplicarCurvaNaQueSai(decorrido);
      if (decorrido >= 0) aplicarCurvaNaQueEntra(decorrido);
      if (decorrido >= duracaoDoFade) terminarPassagem();
      return;
    }
    if (p.inicioS != null && decorrido < 0) return;
    const v = volumesDoCrossfade(decorrido, duracaoDoFade, p.tetoSai * volumeDoSono(), p.tetoEntra * volumeDoSono());
    try {
      player.volume = v.sai;
      motorEmEspera.volume = v.entra;
    } catch {
      // motor sem fonte — ignorar
    }
    if (decorrido >= duracaoDoFade) terminarPassagem();
  };

  /**
   * A SEGUINTE NÃO ESTÁ PRONTA (26/12, um utilizador no carro: "o som pára de repente e
   * a outra começa"): com o crossfade ligado, a que toca baixa na mesma. Só mexe no
   * volume dela, e volta ao normal se se recuar ou se a seguinte deixar de existir. Se
   * a seguinte ficar pronta a meio, é a passagem de sempre que continua a curva.
   */
  const descerSozinha = (posicaoSegundos: number, duracaoSegundos: number | null) => {
    if (passagemRef.current) { descidaRef.current = 1; return; }
    const st = usePlayer.getState();
    if (mantidoVivoRef.current || st.closing || seguinteRef.current?.pronta) return;
    let volume = volumeDaDescida({
      duracaoDoFade: passagemS(st), duracaoSegundos, posicaoSegundos,
      temFaixaSeguinte: true, repeatUma: repeteEstaMusica(st), backendNativo: true,
      seguinteCarregada: false, aDecorrer: false,
      fimMusicalSegundos: fimComCorte(fimDaMusica(), corteAqui()),
    });
    if (volume < 1) {
      // Já entregou o lugar: fica calada até a nova entrar.
      if (endedRef.current) return;
      const seguinte = st.proximaFaixaParaOMotor();
      if (!seguinte || seguinte.sourceId === track.sourceId || useOuvirJuntos.getState().sessao || useSeguirAmigo.getState().seguindo || seguemNoMesmoDisco(track, seguinte)) volume = 1;
    }
    if (volume === descidaRef.current) return;
    if (descidaRef.current === 1) registarNaFila(`${track.sourceId}: next song not ready, fading out alone`);
    descidaRef.current = volume;
    if (fadeIntervalRef.current) return;
    try { player.volume = volumeDeSempre(); } catch { /* motor sem fonte */ }
  };

  /** Para o relatório: a música acabou sem passagem, com o crossfade ligado. */
  const porqueSemPassagem = (): string => {
    const st = usePlayer.getState();
    if (!(passagemS(st) > 0)) return '';
    const seguinte = st.proximaFaixaParaOMotor();
    const emStream = streamAtual();
    return ` | no crossfade (${motivoSemPassagem({
      sessao: !!useOuvirJuntos.getState().sessao,
      repeatUma: repeteEstaMusica(st),
      temFaixaSeguinte: !!seguinte,
      mesmoDisco: !!seguinte && seguemNoMesmoDisco(track, seguinte),
      duracaoSegundos: duracaoDeConfianca(),
      duracaoDoFade: passagemS(st),
      estaPorDescarregar: !!emStream && !emStream.inteiro,
      seguinteNoDisco: !!seguinte && cachedAudioFile(seguinte.sourceId).exists,
      opusPorProvar: !!seguinte && temOpusEmDisco(seguinte.sourceId) && !opusProvado(),
      seguinteCarregada: !!seguinteRef.current?.pronta,
    })})${descidaRef.current < 1 ? ', faded out alone' : ''}`;
  };

  useEffect(() => {
    // A faixa mudou: seja para a preparada ou para outra qualquer, a
    // entrega chegou ao destino.
    const entrou = comoEntrou({
      passagem: !!entregaRef.current,
      porAutomix: automixRef.current?.estado === 'agendado' && automixRef.current.para === track.sourceId,
      fimNaturalEm: fimNaturalRef.current?.em ?? null, agora: Date.now(), janelaMs: JANELA_DO_FIM_NATURAL_MS,
    });
    entregaRef.current = null;
    descidaRef.current = 1;

    // CAMINHO CURTO: a faixa que agora entra já está carregada no outro
    // motor. Troca-se de motor, em vez de resolver e descarregar de novo.
    // Sem faixa preparada -- e é sempre o caso com o crossfade desligado --
    // segue-se o caminho de sempre, linha por linha igual ao que era.
    const preparada = seguinteRef.current;
    if (
      preparada?.pronta &&
      preparada.sourceId === track.sourceId &&
      backend === 'native' &&
      usePlayer.getState().autoplayOnLoad
    ) {
      // `cortar`: quem estava a entrar é exatamente quem agora toca.
      seguinteRef.current = null;
      passagemRef.current = null;
      runIdRef.current++;
      somRef.current = { run: runIdRef.current, entrou, origem: 'cache' };
      fecharTransmissao();
      primeiraNotaRef.current = null;
      verificarCancelamentos();
      const entra = motorEmEspera;
      const sai = player;
      streamRef.current = undefined;
      downloadTriedRef.current = false;
      lastProgressRef.current = { time: 0, at: Date.now() };
      descarregarRef.current = { ativo: false, at: Date.now() };
      endedRef.current = false;
      webviewSkippedRef.current = false;
      wantsPlayRef.current = true;
      if (fadeIntervalRef.current) {
        clearInterval(fadeIntervalRef.current);
        fadeIntervalRef.current = null;
      }
      applyCeiling();
      usePlayer.setState({ resumePositionMs: null });
      nativeTrackIdRef.current = track.sourceId;
      // A que entra já está a tocar: a que sai pode parar a sério.
      mantidoVivoRef.current = null;
      try {
        sai.pause();
      } catch {
        // motor sem fonte — ignorar
      }
      try {
        entra.volume = tetoAgora();
        registarNaVelocidade(`play at track start/crossfade (entra) | ${fotoDaVelocidade(entra)}`);
        // Entrou com o andamento acertado (0,96 para 1): fica assim até ao fim
        // dela, sem degrau nem passos na faixa que agora se ouve (31/10).
        const seguido = ritmoDeQuemSigo();
        const naSala = !!useOuvirJuntos.getState().sessao;
        const alvo = seguido ?? velocidadeNaSessao(usePlayer.getState().playbackRate, useOuvirJuntos.getState().sessao);
        // Preparada numa Jam, mas sem passagem (o plano falhou aqui): a sala pode já ir à frente.
        if (naSala && entrouPelaPassagem(track) == null) {
          const jam = useOuvirJuntos.getState();
          const onde = posicaoDaSalaParaFaixa(track, jam.sessao, jam.posicaoAgora);
          if (onde != null && Math.abs(onde - entra.currentTime * 1000) > TOLERANCIA_MS) entra.currentTime = onde / 1000;
        }
        const acerto = acertoQueFica(track.sourceId, entra.playbackRate, alvo);
        if ((seguido != null || (naSala && entra.playing && Math.abs(entra.playbackRate - alvo) < 0.001)) && !acerto) {
          // A passagem de quem se segue (29/12), ou a da Jam (30/12), deixou-a já à velocidade certa:
          // nenhuma escrita, nem a do arredondamento, que cortava.
          acertoRef.current = { sourceId: track.sourceId, taxa: entra.playbackRate, dela: arredondarRate(alvo) };
          if (!entra.playing) entra.play();
        } else if (acerto && !naSala && seguido == null) {
          acertoRef.current = acerto;
          registarNaVelocidade(`mixed in at ${acerto.taxa.toFixed(3)} (own ${alvo}): stays there until the track ends`);
          // Já está a tocar à velocidade acertada: nenhuma escrita (nem a de 0,001
          // que o arredondamento faria). Só se garante que toca.
          if (!entra.playing) entra.play();
        } else {
          acertoRef.current = null;
          tocarNaVelocidade(entra,alvo,aplicarVelocidadeNativa);
        }
        // O `playingChange` do motor que entra ainda não tem ouvinte: só
        // passa a ter no render seguinte a esta troca. Sem isto a UI ficava
        // a dizer "em pausa" com a música a tocar, até ao primeiro
        // `timeUpdate` a corrigi-la.
        onStateChange('playing');
      } catch {
        // se o motor preparado falhar, o caminho normal volta a correr
        // quando o `sourceId` mudar outra vez
      }
      setQualMotor((q) => (q === 'a' ? 'b' : 'a'));
      return;
    }

    // A faixa que entra não é a que estava preparada. Calar o outro motor
    // é INCONDICIONAL, e não só quando há passagem a decorrer: entre o fim
    // de uma passagem e a fila avançar, o `next()` pode meter à frente uma
    // faixa diferente (o shuffle inteligente intercala uma sugestão de
    // quatro em quatro). Aí já não há passagem para abortar e a que estava a
    // entrar ficava a tocar por cima desta.
    abortarPassagem();
    try {
      motorEmEspera.pause();
      motorEmEspera.volume = 0;
    } catch {
      // motor sem fonte — ignorar
    }
    seguinteRef.current = null;
    const myRun = ++runIdRef.current;
    somRef.current = { run: myRun, entrou, origem: '' };
    fecharTransmissao();
    primeiraNotaRef.current = { run: myRun, pedidaEm: Date.now(), origem: null };
    comecarArranque(track.sourceId);
    // A app acordada até soar, mesmo com o ecrã bloqueado logo a seguir ao toque
    // (21/12, lib/acordadaNoArranque.ts): sem isto o iOS suspendia-a antes do som.
    segurarNoArranque();
    // O download da faixa que sai cancela já, e não na verificação seguinte.
    verificarCancelamentos();
    nativeTrackIdRef.current = null;
    streamRef.current = undefined;
    downloadTriedRef.current = false;
    lastProgressRef.current = { time: 0, at: Date.now() };
    descarregarRef.current = { ativo: false, at: Date.now() };
    wantsPlayRef.current = true;
    endedRef.current = false;
    webviewSkippedRef.current = false; // Reset webview skip flag
    if (fadeIntervalRef.current) {
      clearInterval(fadeIntervalRef.current);
      fadeIntervalRef.current = null;
    }
    // Silenciar JÁ a faixa anterior enquanto a nova resolve (senão continuava
    // a tocar de fundo durante a resolução da nova). Calada e a TOCAR, se
    // estava a tocar: ver `mantidoVivoRef`.
    if (!manterVivoCalado(player)) {
      try {
        player.pause();
      } catch {
        // player pode ainda não ter fonte — ignorar
      }
    }
    setBackend('resolving');
    // FASE 1 (harvest) DESLIGADA. O player web do YouTube passou a SABR: o
    // ytInitialPlayerResponse traz `serverAbrStreamingUrl` e NENHUM dos
    // formatos tem `url` (verificado: 0 em 24). Não existe URL nenhum para
    // captar, portanto o harvester só podia gastar 5s por faixa e falhar.
    proceedRef.current(null, myRun);
    // A mesma faixa outra vez com o "Try again" do aviso (`tentativaDaFaixa`, E18).
  }, [track.sourceId, tentativaDaFaixa]);

  // Ao desmontar (ex.: fechar o player no X), parar mesmo o áudio nativo —
  // com staysActiveInBackground ele podia continuar a tocar sozinho.
  // Depende dos motores em si e não do ativo: se dependesse de `player`, a
  // troca de papéis fazia o React correr esta limpeza no motor que sai --
  // e um `replace(null)` no meio de uma passagem cortava-lhe o som.
  useEffect(() => {
    return () => {
      if (fadeIntervalRef.current) clearInterval(fadeIntervalRef.current);
      nativeTrackIdRef.current = null;
      seguinteRef.current = null;
      fecharTransmissao();
      for (const p of [motorA, motorB]) {
        try {
          p.pause();
          p.replace(null);
        } catch {
          // player já libertado — ignorar
        }
      }
    };
  }, [motorA, motorB]);

  /**
   * O degrau antes do embed: o HLS do mesmo vídeo, no motor nativo.
   *
   * A 22/9 o iPhone do João levava 403 do CDN aos ~1 MB em todas as músicas
   * (o teto de quem não tem PO Token válido), o recurso do ficheiro batia no
   * mesmo corte e a faixa ia para o embed -- que parava aos 29 s, com o ecrã
   * bloqueado ou não, e ficava parado de vez. O HLS não tem esse teto (ver
   * `resolveYouTubeHls`): toca no motor nativo, com segundo plano e ecrã
   * bloqueado, mas sem ficheiro para ouvir sem rede e sem equalizador. Só se
   * ele falhar é que se vai ao embed.
   *
   * Resolve e põe a fonte no motor ativo; play e estado são de quem chama,
   * porque o arranque e a troca a meio da faixa não são iguais. Devolve
   * também onde o motor ia ANTES da troca: a resolução leva um instante, e o
   * stream pode ter continuado a tocar o que já tinha chegado.
   * Devolve `null` se não houver HLS, se o motor o recusar ou se a faixa já
   * não for esta; aí `falhaDoHlsRef` diz porquê, para quem chama não mandar
   * ao embed um vídeo que o HLS já disse que ninguém toca (idade, removido).
   */
  const falhaDoHlsRef = useRef<TipoFalha | null>(null);

  /**
   * O último recurso, o embed. Mas o embed não toca com a app escondida (o ecrã
   * bloqueado), e o vigia do arranque só empurra, nunca salta: mandar para lá
   * uma faixa nessa altura parava a fila até alguém abrir a app (3/12, o
   * relatório do calito na 7.7.1: 10 minutos parado). Escondida, salta, com o
   * limite de duas falhas seguidas (`limitar`), para um bloqueio geral não varrer
   * a fila; à frente, o embed, como sempre.
   */
  /**
   * Um episódio que falhou (13/12): pára nele, com o "Try again" do aviso a pedi-lo
   * outra vez. Só com a frase, o leitor ficava a "tocar" em 0:00 e o botão não tinha
   * o que repetir. Saltar para o seguinte também não: quem escolheu um episódio não
   * quer outro de duas horas.
   */
  const pararOEpisodio = (frase: string) => {
    wantsPlayRef.current = false;
    largarNoArranque();
    try { motorActivo().pause(); } catch { /* motor sem fonte */ }
    usePlayer.getState().pararNaFalha(frase);
  };

  /**
   * Um ficheiro da pessoa (24/12, "Your files") que não toca: diz-se porquê e passa-se à
   * seguinte. Não há embed nem cópia que procurar. Sem seguinte pára nele, com o "Try again".
   */
  const largarOFicheiro = () => {
    const frase = porqueNaoToca(track.sourceId);
    setError(frase);
    avisarErro(frase);
    void skipUnavailableTrack(track.sourceId, { limitar: true });
  };

  const irParaOEmbed = (motivo: string, fase?: string) => {
    if (track.source === 'local') { largarOFicheiro(); return; }
    // Um episódio de podcast (9/12) não tem embed: falhou, e diz-se.
    if (track.source === 'podcast') {
      pararOEpisodio("Couldn't play this episode.");
      return;
    }
    registarEvento('caiu_no_embed', fase ? { motivo, fase } : { motivo });
    if (AppState.currentState === 'background') {
      registarNaFila(`${track.sourceId}: app hidden, the fallback player can't play with the screen locked: skipped (${motivo})`);
      if (!endedRef.current) {
        endedRef.current = true;
        void skipUnavailableTrack(track.sourceId, { limitar: true });
      }
      return;
    }
    setBackend('webview');
  };

  /**
   * Põe a cópia de uma faixa com idade no lugar dela, na fila, e fica
   * aprendida para a próxima vez (`rememberPlaybackAlternative`, como no PC).
   * `true` se tratou do caso: a cópia entrou, ou a faixa mudou entretanto.
   */
  const tocarCopia = async (tipo: TipoFalha, ainda: () => boolean): Promise<boolean> => {
    const copia = await copiaParaAIdade(track, tipo);
    if (!ainda()) return true;
    if (!copia) {
      // O "Looking for another copy…" já não é verdade: vai saltar.
      if (tipo === 'restrito-idade') setError('No safe equivalent was found. Skipping this song.');
      return false;
    }
    if (!usePlayer.getState().replaceUnavailableTrack(track.sourceId, copia)) return false;
    void rememberPlaybackAlternative(track.sourceId, copia.sourceId).catch(() => {});
    return true;
  };
  const abrirHls = async (ainda: () => boolean): Promise<{ hls: YtStream; ia: number } | null> => {
    let hls: YtStream;
    let ia = 0;
    falhaDoHlsRef.current = null;
    try {
      const qualidade = await getAudioQuality();
      let prazo: ReturnType<typeof setTimeout> | undefined;
      try {
        hls = await Promise.race([
          resolveYouTubeHls(track.sourceId, qualidade),
          new Promise<never>((_, rejeitar) => {
            prazo = setTimeout(() => rejeitar(new Error(RESOLUCAO_DEMOROU)), PRAZO_DO_HLS_MS);
          }),
        ]);
      } finally {
        clearTimeout(prazo);
      }
      if (!ainda()) return null;
      try {
        ia = motorActivo().currentTime || 0;
      } catch {
        // motor sem fonte — começa do início
      }
      await trocarFonte(motorActivo(), {
        uri: hls.url,
        contentType: 'hls',
        metadata: metadadosDoEcraBloqueado(track),
      }, { desistir: () => !ainda() });
    } catch (e: any) {
      const tipo: TipoFalha = e?.tipoConsolidado ?? classificar(sinalDoErro(e));
      falhaDoHlsRef.current = tipo;
      if (ainda()) {
        registar({
          quando: Date.now(),
          videoId: track.sourceId,
          titulo: track.title,
          fase: 'hls',
          tipo,
          detalhe: `build=${BUILD_ID} :: ${e?.message ?? 'unknown'}`,
        });
      }
      return null;
    }
    if (!ainda()) return null;
    streamRef.current = hls;
    // Daqui já não há ficheiro para onde o watchdog fugir: o seguinte é o embed.
    downloadTriedRef.current = true;
    descarregarRef.current = { ativo: false, at: Date.now() };
    rememberLoudnessDb(track.sourceId, hls.loudnessDb);
    applyCeiling();
    return { hls, ia };
  };

  // Chamado pelo YtStreamHarvester (fase 1) com o que conseguiu capturar, ou
  // `null` se não capturou nada dentro do timeout.
  const proceedWithPlayerResponse = async (harvested: HarvestResult | null, runId: number) => {
    // `true` enquanto esta for a faixa atual; passa a `false` mal o utilizador
    // troque de faixa, cortando esta cadeia assíncrona em qualquer await.
    const alive = () => isMountedRef.current && runId === runIdRef.current;
    if (!alive()) return;
    setBackend('resolving');

    // Arranque comum aos dois caminhos (cache local e stream). Respeita o
    // restauro de sessão: com autoplayOnLoad=false (app reaberta com fila
    // restaurada) prepara o áudio, retoma a posição guardada e fica em pausa
    // até o utilizador carregar em play.
    const beginPlayback = (origem: OrigemDoSom) => {
      const st = usePlayer.getState();
      const jam = useOuvirJuntos.getState();
      const mesmaNaSala = jam.sessao?.track?.source === track.source && jam.sessao.track.sourceId === track.sourceId;
      // Mede-se quando o ficheiro fica pronto, antes do primeiro som. Começar
      // do zero e acertar aos 4 e 10 s cortava o início da faixa do convidado.
      const posicaoNaSala = posicaoDaSalaParaFaixa(track, jam.sessao, jam.posicaoAgora);
      // O início marcado à mão (1/12, lib/corteDaFaixa.ts): uma música que
      // começa do zero começa nele. Uma posição pedida (a sala, a sessão
      // restaurada, o "Continue here") ganha-lhe.
      const inicioMarcado = inicioEmMs(corteAqui());
      const resumeMs = posicaoNaSala ?? st.resumePositionMs ?? (inicioMarcado > 0 ? inicioMarcado : null);
      // Consome-se aqui, seja qual for o caminho: um fim antigo não decide
      // pela faixa a seguir a esta.
      const semFade = entraSemFade(fimNaturalRef.current, track.sourceId, Date.now(), resumeMs);
      // O encravamento conhecido (lib/arranqueTravado.ts): um AVPlayer que
      // acabou de tocar um item até ao fim e recebe outro por baixo aceita o
      // `play()` e não anda -- e o que o cura é um seek. Aplica-se já, em vez
      // de esperar que a rede o apanhe. Com a seguinte no telemóvel eram 3 s
      // nos 0:00 (27/9). Um seek ao 0 de um item acabado de carregar não custa.
      const vemDeUmFim = !!fimNaturalRef.current
        && Date.now() - fimNaturalRef.current.em <= JANELA_DO_FIM_NATURAL_MS;
      fimNaturalRef.current = null;
      // A que saiu ficou a tocar calada (`mantidoVivoRef`): a nova entrou no
      // lugar dela JÁ a tocar, sem som, e andou uns instantes. Volta ao 0.
      const vinhaViva = !!mantidoVivoRef.current;
      mantidoVivoRef.current = null;
      if ((vemDeUmFim || vinhaViva) && !(resumeMs != null && (mesmaNaSala || resumeMs > 1500))) {
        try {
          motorActivo().currentTime = 0;
        } catch {
          // motor sem fonte -- a rede do arranque travado continua lá
        }
      }
      if (resumeMs != null && (mesmaNaSala || resumeMs > 1500)) {
        try {
          motorActivo().currentTime = resumeMs / 1000;
          if (mesmaNaSala) registarNaFila(`${track.sourceId}: Jam aligned before sound at ${(resumeMs / 1000).toFixed(2)}s`);
        } catch {
          // seek falhou — recomeça do início
        }
      }
      const autoplay = st.autoplayOnLoad;
      // Uma sessão restaurada em pausa não mede nada: o som vem quando a
      // pessoa carregar em play, não quando a faixa ficou pronta.
      const nota = primeiraNotaRef.current;
      if (nota && nota.run === runId) {
        nota.prontaEm = Date.now();
        if (autoplay) nota.origem = origem;
        else primeiraNotaRef.current = null;
      }
      applyCeiling();
      usePlayer.setState({ resumePositionMs: null });
      lastProgressRef.current = { time: 0, at: Date.now() };
      descarregarRef.current = { ativo: false, at: Date.now() };
      nativeTrackIdRef.current = track.sourceId;
      // De onde soa, para o relatório; uma troca de fonte a meio volta a escrever a linha.
      if (somRef.current) somRef.current = { run: runId, entrou: somRef.current.entrou, origem };
      wantsPlayRef.current = autoplay;
      // Saber do som assim que ele sai: é o que fecha a capa a carregar (26/12).
      reporIntervaloDeTempo();
      const inicioDoArranqueS = resumeMs != null && (mesmaNaSala || resumeMs > 1500) ? resumeMs / 1000 : 0;
      arranqueRef.current = autoplay ? { run: runId, em: Date.now(), tentativas: 0, esperas: 0, aVer: false, inicioS: inicioDoArranqueS } : null;
      if (arranqueRef.current && vemDeUmFim && ehAirPlay(useSaidaDeAudio.getState().saida)) {
        arranqueRef.current.margemS = MARGEM_DO_ARRANQUE_NO_AIRPLAY_S;
        registarNaFila(`${track.sourceId}: starting on AirPlay after the last one ended | ${fotoDaVelocidade(motorActivo())}`);
      }
      if (autoplay) {
        registarNaVelocidade(`play at track start/crossfade (motorActivo()) | ${fotoDaVelocidade(motorActivo())}`);
        tocarNaVelocidade(motorActivo(),(ritmoDeQuemSigo() ?? velocidadeNaSessao(st.playbackRate,useOuvirJuntos.getState().sessao)),aplicarVelocidadeNativa);
        if (semFade) {
          // A anterior acabou sozinha: a música entra inteira, como no álbum.
          if (fadeIntervalRef.current) { clearInterval(fadeIntervalRef.current); fadeIntervalRef.current = null; }
          motorActivo().volume = tetoAgora();
        } else {
          fadeIn(duracaoDoFade(resumeMs));
        }
        // A capa a carregar começa a fechar-se já, ~0,1 s antes do som (26/12).
        avisarSomAChegar(track.sourceId);
      } else {
        // Garantia explícita de pausa: nada abaixo pode arrancar o playback
        // (o efeito da velocidade também preserva a pausa).
        try {
          motorActivo().pause();
        } catch {
          // player sem fonte — ignorar
        }
        motorActivo().volume = tetoAgora();
        st._setIsPlaying(false);
        st._setBuffering(false);
      }
      setBackend('native');
    };

    // Um episódio de podcast (9/12, state/podcasts.ts): o mp3 de quem o publica vai
    // direto ao AVPlayer, que o toca enquanto chega (não é o googlevideo, que só
    // toca do disco). Sem cache, sem resolução, sem Opus e sem embed de recurso.
    // Retoma onde ficou pelo corte (`corteAqui`, no `beginPlayback`).
    if (track.source === 'podcast') {
      const episodio = episodioConhecido(track.sourceId);
      const haRede = await esperarPelaRede();
      if (!alive()) return;
      if (!episodio || !haRede) {
        pararOEpisodio(episodio ? "This episode isn't available offline." : "Couldn't play this episode.");
        return;
      }
      try {
        // Com a espera do buffer, como o HLS: o AVPlayer arranca quando tem o que chega
        // para não engasgar, e a meio retoma sozinho. (A 10/12 desligou-se por causa do
        // 0:00, mas esse era o motor por montar no `PlayerRoot`.)
        await trocarFonte(motorActivo(), {
          uri: paraHttps(episodio.url),
          contentType: 'progressive',
          metadata: metadadosDoEcraBloqueado(track),
        }, { desistir: () => !alive() });
        if (!alive()) return;
        beginPlayback('podcast');
      } catch (e: any) {
        if (alive()) {
          // Para o relatório: um prazo da troca e um erro do AVPlayer não se resolvem da mesma maneira.
          registar({
            quando: Date.now(),
            videoId: track.sourceId,
            titulo: track.title,
            fase: 'podcast',
            tipo: e?.message === TROCA_SEM_RESPOSTA ? 'tempo-esgotado' : 'desconhecido',
            detalhe: `build=${BUILD_ID} :: ${String(e?.message ?? 'unknown').slice(0, 300)}`,
          });
          pararOEpisodio("Couldn't play this episode.");
        }
      }
      return;
    }

    // Um ficheiro da pessoa (24/12): se ainda só está na conta, descarrega-se do servidor
    // dela, com o progresso no leitor. Nunca vai ao YouTube.
    if (track.source === 'local') {
      const id = track.sourceId;
      const largar = useFicheirosLocais.subscribe((s, a) => {
        if (s.aBaixar[id] !== undefined && s.aBaixar[id] !== a.aBaixar[id] && alive()) setDownloadProgress(s.aBaixar[id] / 100);
      });
      try { await garantirNoDisco(id); } catch { if (alive()) largarOFicheiro(); return; } finally { largar(); if (alive()) setDownloadProgress(null); }
      if (!alive()) return;
    }

    // MODO OFFLINE / CACHE RÁPIDO: Se a música já estiver guardada localmente, toca-a imediatamente
    const localFile = cachedAudioFile(track.sourceId);
    if (localFile.exists) {
      try {
        await trocarFonte(motorActivo(), {
          uri: localFile.uri,
          contentType: 'progressive',
          metadata: metadadosDoEcraBloqueado(track),
        }, { desistir: () => !alive() });
        if (!alive()) return;
        beginPlayback('cache');
        return;
      } catch (err) {
        console.warn('Erro a reproduzir ficheiro local em cache, tentando rede:', err);
        // Um Opus que nem abriu: a rede, a seguir, tem de ir buscar o AAC --
        // sem isto voltava a dar o mesmo ficheiro.
        if (temOpusEmDisco(track.sourceId)) recusarOpus('abrir');
        if (track.source === 'local') { if (alive()) largarOFicheiro(); return; }
      }
    }
    if (track.source === 'local') { largarOFicheiro(); return; }

    // Ao abrir a app ainda se está a ver se há rede: espera pela resposta antes de dizer que não há.
    const haRede = await esperarPelaRede();
    if (!alive()) return;
    if(!haRede){
      setError('This song is not available offline. Choose a downloaded song in Songs.');
      usePlayer.getState()._setBuffering(false);
      return;
    }

    // Fora do try para ficar acessível no catch (diagnóstico do cliente/token).
    let stream: YtStream | undefined;
    /** Quando começou a resolução, para o evento `resolvedor`. */
    let resolverDesde: number | null = null;
    try {
      const quality = await getAudioQuality();
      if (!alive()) return;

      if (harvested?.kind === 'playerResponse') {
        stream = streamFromPlayerResponse(harvested.data, quality);
        // Marcar a origem: sem isto a mensagem de erro dizia `client=?` e
        // não se distinguia um harvest falhado de um resolve falhado.
        stream.client = 'harvest/playerResponse';
      } else if (harvested?.kind === 'rawUrl') {
        const isHls = harvested.url.includes('.m3u8');
        stream = {
          url: harvested.url,
          isHls,
          expiresAt: Date.now() + 5 * 60 * 60 * 1000,
          contentLength: null,
          client: 'harvest/rawUrl',
        };
      } else {
        // COM PRAZO. O `resolveYouTubeStream` não tem nenhum: fala com o
        // InnerTube e pede um PO Token à WebView do BotGuard, que sozinho pode
        // levar 27 segundos (12 à espera que ela fique pronta, 15 a cunhar).
        // Trocar de música depressa põe várias destas em curso ao mesmo tempo,
        // e uma que não volte deixa a faixa em 0:00 sem nada a acontecer.
        //
        // Uma resolução que passa deste prazo já não vale a pena esperar: ou a
        // rede está mesmo mal, ou encravou. Falhar aqui dá uma mensagem e
        // devolve o controlo -- não fazer nada deixa a app à espera para
        // sempre.
        marcarResolver(track.sourceId, { inicio: true });
        resolverDesde = Date.now();
        stream = await Promise.race([
          // AAC quando o motor pode tocar enquanto descarrega (9/12): o Opus só
          // toca com o ficheiro inteiro (`codecParaTocarJa`).
          resolveYouTubeStream(track.sourceId, quality, false, codecParaTocarJa(track.sourceId, quality, !!ligacaoParaTransmitir())),
          new Promise<never>((_, rejeitar) =>
            setTimeout(() => rejeitar(new Error(RESOLUCAO_DEMOROU)), PRAZO_DA_RESOLUCAO_MS)
          ),
        ]);
      }
      if (!alive()) return;
      streamRef.current = stream;
      marcarResolver(track.sourceId, { fim: true, cliente: stream.client ?? null });
      // Uma música guardada sem duração dizia 0:00 até ao som (24/12): sabe-se já aqui.
      if (stream.durationSeconds && usePlayer.getState().current?.sourceId === track.sourceId && !usePlayer.getState().durationMs) {
        usePlayer.setState({ durationMs: stream.durationSeconds * 1000 });
      }
      if (resolverDesde !== null) {
        registarEvento('resolvedor', {
          ok: true,
          cliente: String(stream.client ?? '?').slice(0, 24),
          recurso: !!stream.resolverNote,
          ms: Date.now() - resolverDesde,
        });
      }
      // Guardar a loudness ANTES de aplicar o teto: da próxima vez a faixa
      // toca do ficheiro local e já não passa por aqui.
      rememberLoudnessDb(track.sourceId, stream.loudnessDb);
      applyCeiling();

      // O progressivo passa SEMPRE pelo disco (entregar o URL remoto ao
      // AVPlayer falha). Com o módulo `duotone-stream`, o motor começa a ler
      // o ficheiro enquanto ele chega; sem ele, espera-se pelo ficheiro todo.
      let playableUri = stream.url;
      let origem: OrigemDoSom = stream.isHls ? 'hls' : 'ficheiro';
      if (!stream.isHls) {
        downloadTriedRef.current = true;
        descarregarRef.current = { ativo: true, at: Date.now() };
        const duracao = track.durationSeconds || stream.durationSeconds || null;
        const opcoes: DownloadOptions = {
          // Esta e a faixa que o utilizador esta a ouvir: ninguem a ultrapassa.
          prioridade: 'reproducao',
          // Aborta entre chunks se o utilizador trocar de faixa — sem isto,
          // saltar várias faixas deixava vários downloads completos a
          // competir pela rede.
          shouldAbort: () => !alive(),
          onProgress: (f) => {
            // Cada byte que chega adia o watchdog: lento nao e encravado.
            descarregarRef.current.at = Date.now();
            if (alive()) setDownloadProgress(f);
          },
          // Se o CDN matar o URL a meio (403), pede um fresco em vez de
          // repetir o morto — ver fetchChunkWithRetry e `criarRenovacao`.
          renewUrl: criarRenovacao(track.sourceId, quality, stream.formato ?? 'aac'),
        };
        // O Opus chega em WebM e só vira MP4 com o ficheiro inteiro: não há
        // como o dar ao motor enquanto chega.
        const ligacao = stream.formato === 'opus' ? null : ligacaoParaTransmitir();
        const s = stream;
        const descarregarComRecuo = async (): Promise<string> => {
          try {
            return await downloadProgressiveAudio(track.sourceId, s.url, s.contentLength, duracao, opcoes);
          } catch (erro) {
            // O WebM do Opus não se converteu: esta faixa passa a AAC e
            // descarrega-se outra vez, já em AAC.
            if (!eConversaoDoOpus(erro) || !alive()) throw erro;
            evitarOpusPara(track.sourceId);
            registarEvento('opus_recusado', { motivo: 'conversao' });
            const aac = await resolveYouTubeStream(track.sourceId, quality, false, 'aac');
            if (!alive()) throw new Error(DOWNLOAD_ABORTED);
            stream = aac;
            streamRef.current = aac;
            if (aac.isHls) throw erro;
            return downloadProgressiveAudio(track.sourceId, aac.url, aac.contentLength, duracao, {
              ...opcoes, renewUrl: criarRenovacao(track.sourceId, quality, 'aac'),
            });
          }
        };
        const t = ligacao
          ? await transmitirAudio(track.sourceId, stream.url, stream.contentLength, duracao, ligacao, opcoes)
          : { tipo: 'ficheiro' as const, uri: await descarregarComRecuo() };
        if (t.tipo === 'stream') {
          if (!alive()) {
            t.fechar();
            return;
          }
          origem = 'stream';
          playableUri = t.uri;
          transmissaoRef.current = {
            sessao: t.sessao, fechar: t.fechar, run: runId, tocou: false, downloadFalhou: false, erroDoDownload: null,
            socorrida: false, inteiroEm: null,
          };
          const estaTransmissao = transmissaoRef.current;
          const minha = () => alive() && transmissaoRef.current === estaTransmissao;
          t.ficheiro.then(
            () => {
              if (!minha()) return;
              estaTransmissao.inteiroEm = Date.now();
              // O que o motor julga que a música dura (22/12): um fim falso aos 19,9 s
              // calhou no fim de um fragmento, e falta saber se ele já o esperava ali.
              registarNoStream(`${track.sourceId}: download done | ${oQueOMotorTem()}`);
              descarregarRef.current.ativo = false;
              setDownloadProgress(null);
              // O motor que parou por falta de bytes (20/12) volta já: agora há
              // tudo. Sem passagem nenhuma a meio (o `prepararSeguinte` espera
              // por este fim), o motor ativo é o desta faixa.
              if (wantsPlayRef.current && usePlayer.getState().isPlaying && nativeTrackIdRef.current === track.sourceId) {
                try {
                  const m = motorActivo();
                  if (!m.playing) {
                    registarNoStream(`${track.sourceId}: download done with the engine stopped, playing again | ${fotoDaVelocidade(m)}`);
                    m.play();
                  }
                } catch {
                  // motor largado: o watchdog continua por trás
                }
              }
              // Com o ficheiro inteiro no disco, o watchdog volta a poder
              // trocar para ele se o stream não andar -- e o relógio dele
              // recomeça: o motor precisa de um instante para ler o fim.
              downloadTriedRef.current = false;
              lastProgressRef.current = { time: lastProgressRef.current.time, at: Date.now() };
            },
            (erro) => {
              if (!minha()) return;
              descarregarRef.current.ativo = false;
              setDownloadProgress(null);
              if (erro?.message === DOWNLOAD_ABORTED) return;
              // O som já começou com o que chegou; o resto vem pelo caminho
              // antigo, que tem as suas próprias tentativas e mensagens.
              estaTransmissao.downloadFalhou = true;
              estaTransmissao.erroDoDownload = erro;
              downloadTriedRef.current = false;
              void fallbackRef.current();
            },
          );
        } else {
          playableUri = t.uri;
          descarregarRef.current.ativo = false;
          if (!alive()) return;
          setDownloadProgress(null);
        }
      }

      if (primeiraNotaRef.current?.run === runId) primeiraNotaRef.current.dadaEm = Date.now();
      await trocarFonte(motorActivo(), {
        uri: playableUri,
        contentType: stream.isHls ? 'hls' : 'progressive',
        metadata: metadadosDoEcraBloqueado(track),
      }, { desistir: () => !alive() });
      if (!alive()) return;
      beginPlayback(origem);
      // A extração passou. Só aqui, e não no ramo da cache: uma faixa já
      // guardada toca do ficheiro e não prova nada sobre o YouTube.
      useSaudeDaReproducao.getState().observar({ tipo: 'nativo' });
    } catch (e: any) {
      // Falhou: ja nao ha download a decorrer, e o watchdog nao tem de contar
      // um tempo de espera que deixou de existir.
      descarregarRef.current.ativo = false;
      if (alive()) {
        const errMsg = e?.message ?? 'unknown';
        marcarResolver(track.sourceId, { erro: errMsg });
        setDownloadProgress(null);
        if (errMsg === DOWNLOAD_ABORTED) return; // cancelamento silencioso, não é erro

        // O tipo da falha deixou de ser adivinhado por regex sobre a mensagem.
        // Isso era um bug a sério: a mensagem vinha muitas vezes do
        // `playabilityStatus.reason`, que o YouTube devolve LOCALIZADO — com a
        // app em português a regex em inglês não apanhava nada, e um vídeo
        // removido acabava classificado como problema de rede e caía no embed,
        // que também não o ia tocar. Agora manda o sinal estruturado, e quando
        // a cascata inteira falhou o veredito já vem decidido do resolver.
        let tipo: TipoFalha = e?.tipoConsolidado ?? classificar(sinalDoErro(e));

        // O detalhe técnico vai para o relatório, não para o ecrã.
        const clientInfo = stream?.client
          ? `client=${stream.client}${stream.resolverNote ? ` (fell back: ${stream.resolverNote})` : ''}`
          : 'client=?';
        const potInfo = stream?.hasPoToken
          ? 'pot=yes'
          : `pot=no (${getLastBotGuardError() ?? 'n/a'})`;
        // Só com etiquetas: a causa de um `desconhecido`, e o que se tentou depois de um corte (26/12).
        const causa = { causa: causaDaFalha(e), ...contasDasRenovacoes(e?.renovacoes) };
        const renovou = e?.renovacoes?.length ? ` (renewed: ${textoDasRenovacoes(e.renovacoes)})` : '';
        registar({
          quando: Date.now(),
          videoId: track.sourceId,
          titulo: track.title,
          fase: 'resolver',
          tipo,
          detalhe: `build=${BUILD_ID} ${clientInfo} ${potInfo} :: ${errMsg}${renovou}`,
        });
        // O anel acima vive neste telemóvel; a analítica é o que diz, no SQL
        // Editor, se a porta se fechou a mais alguém. Só a etiqueta do tipo.
        registarEvento('faixa_falhou', { tipo, fase: 'resolver', ...causa });
        // Só se a falha foi na resolução (o `stream` ainda não existe).
        if (resolverDesde !== null && !stream) {
          registarEvento('resolvedor', { ok: false, tipo, ms: Date.now() - resolverDesde });
        }
        let plano = recuperacao(tipo);
        // O HLS antes do embed (ver `abrirHls`). Quem vai saltar (o vídeo
        // morreu) e quem está sem rede não chegam aqui.
        if (plano.embed) {
          if (await abrirHls(alive)) {
            registarEvento('caiu_no_hls', { motivo: tipo, fase: 'resolver', ...causa });
            // Um stream que tenha chegado a abrir já não serve a ninguém.
            fecharTransmissao();
            beginPlayback('hls');
            // Toca no motor nativo, com o ecrã bloqueado: o aviso de que a música
            // vai parar deixa de ser verdade.
            useSaudeDaReproducao.getState().observar({ tipo: 'nativo' });
            return;
          }
          // O HLS pode saber mais do que a cascata: se diz idade ou removido,
          // o embed também não toca -- salta-se em vez de ficar parado nele.
          if (falhaDoHlsRef.current) {
            tipo = consolidar([tipo, falhaDoHlsRef.current]);
            plano = recuperacao(tipo);
          }
        }
        if (!alive()) return;
        useSaudeDaReproducao.getState().observar({ tipo: 'falha', falha: tipo, videoId: track.sourceId });

        // Uma frase, sem build id, sem nome de cliente e sem estado do PO
        // Token. A barra do leitor mostra isto em 220 px — o que lá estava
        // antes só cabia truncado.
        setError(mensagemDaFalha(tipo));

        // Com idade, a mesma música noutro upload (2/12) antes de saltar.
        if (plano.alternativa && await tocarCopia(tipo, alive)) return;

        if (plano.saltar) {
          if (!endedRef.current) {
            endedRef.current = true;
            void skipUnavailableTrack(track.sourceId, { limitar: true });
          }
          return;
        }
        if (plano.embed) {
          irParaOEmbed(tipo);
          return;
        }
        // Sem rede: não saltar (percorria a fila toda em segundos) nem cair no
        // embed (que também precisa de rede). Fica a mensagem, e o utilizador
        // volta a tentar quando tiver ligação.
        setBuffering(false);
      }
    }
  };
  proceedRef.current = proceedWithPlayerResponse;

  /**
   * O motor não tocou o Opus desta faixa (entrega 3 do plano): conta para o
   * desligar (lib/saudeDoOpus.ts), fica AAC até a app fechar, e o ficheiro
   * Opus sai do disco para ninguém o voltar a dar ao motor.
   */
  const recusarOpus = (motivo: 'abrir' | 'reproduzir') => {
    anotarOpus('recusou');
    evitarOpusPara(track.sourceId);
    removerOpusDaFaixa(track.sourceId);
    registarEvento('opus_recusado', { motivo });
  };

  /**
   * Recuar do Opus para o AAC com a faixa a tocar: descarrega o AAC e troca a
   * fonte na mesma posição, como a rede de segurança faz. `false` se não
   * houver AAC para onde ir -- aí segue o caminho de sempre (HLS, embed).
   */
  const recuoDoOpusRef = useRef<number | null>(null);
  const recuarDoOpus = async (): Promise<boolean> => {
    const myRun = runIdRef.current;
    recuoDoOpusRef.current = myRun;
    recusarOpus('reproduzir');
    const ainda = () => isMountedRef.current && myRun === runIdRef.current;
    const resumeAt = motorActivo().currentTime;
    try {
      const quality = await getAudioQuality();
      const { uri, stream: aac } = await resolverEDescarregar(track.sourceId, quality, track.durationSeconds, {
        prioridade: 'reproducao',
        shouldAbort: () => !ainda(),
        onProgress: (fr) => { if (ainda()) setDownloadProgress(fr); },
      });
      setDownloadProgress(null);
      if (!ainda()) return true;
      if (!uri) return false;
      streamRef.current = aac;
      downloadTriedRef.current = true;
      await trocarFonte(motorActivo(), {
        uri,
        contentType: 'progressive',
        metadata: metadadosDoEcraBloqueado(track),
      }, { desistir: () => !ainda() });
      if (!ainda()) return true;
      nativeTrackIdRef.current = track.sourceId;
      try {
        if (resumeAt > 1) motorActivo().currentTime = resumeAt;
      } catch {
        // ignorar — recomeça do início se o seek falhar
      }
      lastProgressRef.current = { time: lastProgressRef.current.time, at: Date.now() };
      if (wantsPlayRef.current) {
        vigiarComoArranque(resumeAt > 1 ? resumeAt : 0);
        registarNaVelocidade(`play from recovery path #1 | ${fotoDaVelocidade(motorActivo())}`);
        motorActivo().play();
        fadeIn(FADE_DA_TROCA_MS);
      } else {
        motorActivo().volume = tetoAgora();
      }
      return true;
    } catch (e: any) {
      setDownloadProgress(null);
      if (!ainda() || e?.message === DOWNLOAD_ABORTED) return true;
      return false;
    } finally {
      if (recuoDoOpusRef.current === myRun) recuoDoOpusRef.current = null;
    }
  };

  // Rede de segurança: troca o streaming direto (que pode ESTANCAR em músicas
  // longas no 4G) pelo download do ficheiro inteiro aos pedaços — que provei
  // descarregar sem estancar. Retoma na posição atual (não recomeça). Devolve
  // `true` se assumiu o caso (arrancou o download ou desistiu p/ embed).
  /**
   * `retomarEm`: onde a música ia (20/12). Depois de um fim falso no stream o
   * `currentTime` do motor pode já estar no fim que ele julgou ver; retomar dali
   * era tocar o fim e saltar. Quem sabe a posição que se ouviu passa-a.
   */
  const runDownloadFallback = async (retomarEm?: number): Promise<boolean> => {
    // O motor recusou um Opus (erro do AVPlayer ou o watchdog a ver a posição
    // presa): recua-se para o AAC ANTES de tudo o resto -- descarregar outra
    // vez devolvia o mesmo ficheiro, e sem stream em memória (tocou da cache)
    // a regra de baixo mandava a faixa para o embed.
    if (recuoDoOpusRef.current === runIdRef.current) return true;
    // Parada à espera do ficheiro: sem som, o iOS suspendia a app com o ecrã apagado.
    segurarNoArranque();
    if (temOpusEmDisco(track.sourceId)) return recuarDoOpus();
    const stream = streamRef.current;
    if (!stream || stream.isHls) return false;
    // A tocar enquanto descarregava: pode passar-se para o ficheiro a qualquer
    // momento, mesmo com o download ainda a correr -- o de baixo junta-se a
    // ele, ou devolve logo o ficheiro que ele publicou. Uma segunda chamada
    // durante a passagem não pode mandar ninguém para o embed.
    const transmissao = transmissaoRef.current;
    if (transmissao?.socorrida) return true;
    if (!transmissao && downloadTriedRef.current) return false;
    if (transmissao) transmissao.socorrida = true;
    downloadTriedRef.current = true;
    const myRun = runIdRef.current;
    let resumeAt = 0;
    try { resumeAt = retomarEm ?? motorActivo().currentTime; } catch { resumeAt = retomarEm ?? 0; }
    // Um motor em erro pode dizer 0: fica a última posição ouvida.
    if (transmissao && !(resumeAt > 0)) resumeAt = Math.max(lastProgressRef.current.time, arranqueRef.current?.inicioS ?? 0);
    /**
     * Onde a música vai AGORA (26/12). O stream continua a tocar o que já chegou enquanto
     * se espera pelo ficheiro: retomar na posição de quando se pediu fazia a música voltar atrás.
     */
    const acertarOndeVai = () => {
      if (!transmissao) return;
      try {
        const m = motorActivo();
        if (m.currentTime > 0 && (m.playing || retomarEm == null)) resumeAt = m.currentTime;
      } catch { /* motor largado: fica a que se tinha */ }
    };
    // Se não foi a rede a falhar, foi o motor que não aguentou o stream -- e
    // isso conta para o desligar.
    if (transmissao) {
      if (!transmissao.downloadFalhou) anotarTransmissao('falhou');
      registarNoStream(
        `${track.sourceId}: ${transmissao.downloadFalhou ? 'download failed mid-stream' : 'player stuck on the stream'}`
        + `, switching to the file (played: ${transmissao.tocou}) ${diagnosticoDoStream(transmissao.sessao).slice(0, 600)}`,
      );
    }
    const largarTransmissao = () => {
      if (transmissao && transmissaoRef.current === transmissao) fecharTransmissao();
    };
    const ainda = () => isMountedRef.current && myRun === runIdRef.current;
    // O download do stream levou 403 do CDN, e já com as renovações todas
    // (ver `criarRenovacao`). Descarregar o ficheiro outra vez desde o início
    // batia no mesmo corte -- a 22/9 eram mais uns segundos parado antes do
    // embed. Vai-se direto ao HLS.
    const cortado = !!transmissao?.downloadFalhou
      && classificar(sinalDoErro(transmissao.erroDoDownload)) === 'bloqueio-bot';
    try {
      if (cortado) throw transmissao!.erroDoDownload;
      const uri = await downloadProgressiveAudio(
        track.sourceId,
        stream.url,
        stream.contentLength,
        track.durationSeconds || stream.durationSeconds || null,
        {
          prioridade: 'reproducao',
          shouldAbort: () => !ainda(),
          onProgress: (f) => {
            if (ainda()) setDownloadProgress(f);
          },
          renewUrl: criarRenovacao(track.sourceId, await getAudioQuality(), stream.formato ?? 'aac'),
        }
      );
      setDownloadProgress(null);
      if (!isMountedRef.current || myRun !== runIdRef.current) return true;
      acertarOndeVai();
      await trocarFonte(motorActivo(), {
        uri,
        contentType: 'progressive',
        metadata: metadadosDoEcraBloqueado(track),
      }, { desistir: () => !isMountedRef.current || myRun !== runIdRef.current });
      if (!isMountedRef.current || myRun !== runIdRef.current) return true;
      largarTransmissao();
      nativeTrackIdRef.current = track.sourceId;
      try {
        if (resumeAt > 1) motorActivo().currentTime = resumeAt;
      } catch {
        // ignorar — recomeça do início se o seek falhar
      }
      // Quem pausou continua em pausa: a troca pode vir de um download que
      // falhou com a música parada, e não só do watchdog (que só corre a tocar).
      if (wantsPlayRef.current) {
        vigiarComoArranque(resumeAt > 1 ? resumeAt : 0);
        registarNaVelocidade(`play from recovery path #2 | ${fotoDaVelocidade(motorActivo())}`);
        motorActivo().play();
        fadeIn(FADE_DA_TROCA_MS);
      } else {
        motorActivo().volume = tetoAgora();
      }
    } catch (e: any) {
      setDownloadProgress(null);
      if (!ainda()) return true;
      if (e?.message === DOWNLOAD_ABORTED) return true;
      // Era aqui que o 403 ao fim de ~1 MB (a porta fechada, ago 2026) caía no
      // embed: com o `[build ...]` no ecrã e sem entrar no relatório. Passa
      // pelo mesmo caminho do resolver -- classificar, registar, uma frase.
      let tipo = classificar(sinalDoErro(e));
      let saltar = false;
      // O PO Token entra no detalhe: sem ele, o relatório de 22/9 não dizia se
      // o corte era de um token que falhou ou de um que nem chegou a existir.
      const potInfo = stream.hasPoToken
        ? 'pot=yes'
        : `pot=no (${getLastBotGuardError() ?? 'n/a'})`;
      const detalhe = `build=${BUILD_ID} client=${stream.client ?? '?'} ${potInfo} :: ${e?.message ?? 'unknown'}`
        + (cortado ? ' (stream)' : '')
        + (e?.renovacoes?.length ? ` (renewed: ${textoDasRenovacoes(e.renovacoes)})` : '');

      // O HLS antes do embed (ver `abrirHls`). O stream, se ainda estiver a
      // tocar o que chegou, continua até a fonte mudar.
      if (recuperacao(tipo).embed) {
        acertarOndeVai();
        const aberto = await abrirHls(ainda);
        if (!ainda()) return true;
        if (aberto) {
          largarTransmissao();
          nativeTrackIdRef.current = track.sourceId;
          const retomarEm = aberto.ia > 1 ? aberto.ia : resumeAt;
          try {
            if (retomarEm > 1) motorActivo().currentTime = retomarEm;
          } catch {
            // ignorar — recomeça do início se o seek falhar
          }
          lastProgressRef.current = { time: lastProgressRef.current.time, at: Date.now() };
          if (wantsPlayRef.current) {
            vigiarComoArranque(retomarEm > 1 ? retomarEm : 0);
            registarNaVelocidade(`play from recovery path #3 | ${fotoDaVelocidade(motorActivo())}`);
            motorActivo().play();
            fadeIn(FADE_DA_TROCA_MS);
          } else {
            motorActivo().volume = tetoAgora();
          }
          registar({
            quando: Date.now(), videoId: track.sourceId, titulo: track.title,
            fase: 'download', tipo, detalhe: `${detalhe} -> HLS`,
          });
          registarEvento('caiu_no_hls', { motivo: tipo, fase: 'download', causa: causaDaFalha(e), ...contasDasRenovacoes(e?.renovacoes) });
          useSaudeDaReproducao.getState().observar({ tipo: 'nativo' });
          return true;
        }
        // Como no resolver: o HLS disse que o vídeo não toca em lado nenhum
        // (idade, removido), e o embed também não o ia tocar.
        if (falhaDoHlsRef.current) {
          const comOHls = consolidar([tipo, falhaDoHlsRef.current]);
          if (recuperacao(comOHls).saltar) { tipo = comOHls; saltar = true; }
        }
      }

      largarTransmissao();
      registar({
        quando: Date.now(),
        videoId: track.sourceId,
        titulo: track.title,
        fase: 'download',
        tipo,
        detalhe: `${detalhe} -> ${saltar ? 'skip' : 'embed'}`,
      });
      useSaudeDaReproducao.getState().observar({ tipo: 'falha', falha: tipo, videoId: track.sourceId });
      setError(mensagemDaFalha(tipo));
      if (saltar) {
        if (await tocarCopia(tipo, ainda)) return true;
        if (!endedRef.current) {
          endedRef.current = true;
          void skipUnavailableTrack(track.sourceId, { limitar: true });
        }
        return true;
      }
      irParaOEmbed(tipo, 'download');
    }
    return true;
  };
  const fallbackRef = useRef(runDownloadFallback);
  fallbackRef.current = runDownloadFallback;

  /**
   * O fim que o AVPlayer não anunciou. Segue exatamente o caminho do
   * `playToEnd` para o repeat e a fila se comportarem na mesma, e é
   * idempotente por `endedRef` -- os dois detetores podem disparar juntos.
   */
  const avancarPorFimSilencioso = () => {
    if (endedRef.current || usePlayer.getState().closing) return;
    if (nativeTrackIdRef.current !== track.sourceId) return;
    if (repeteEstaMusica()) {
      registarNaVelocidade(`play from repeat-one (silent end) | ${fotoDaVelocidade(player)}`);
      player.currentTime = 0;
      player.play();
      return;
    }
    registarNaFila(
      `${track.sourceId}: silent end at ${lastProgressRef.current.time.toFixed(1)}s`
      + ` of ${track.durationSeconds ?? streamRef.current?.durationSeconds ?? '?'}s`,
    );
    endedRef.current = true;
    fimNaturalRef.current = { de: track.sourceId, em: Date.now() };
    onStateChange('ended');
  };

  // Eventos do player nativo -> store
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    registarNaVelocidade(`engine playingChange -> ${isPlaying} (wants play: ${wantsPlayRef.current}) | ${fotoDaVelocidade(player)}`);
    // Mudar de ritmo faz o expo-video reconstruir os alvos do Now Playing e
    // voltar a ligar os saltos de ±10 s. Reafirmar aqui, não por relógio.
    reafirmarComandosDeFaixa();
    const aMedir = primeiraNotaRef.current;
    if (isPlaying && aMedir?.prontaEm && aMedir.run === runIdRef.current) aMedir.aTocarEm ??= Date.now();
    if (backend === 'native' && nativeTrackIdRef.current === track.sourceId) {
      onStateChange(isPlaying ? 'playing' : 'paused');
    }
    if (!isPlaying) recuperarSeParouAoArrancar();
    verSeFoiDeFora(player, isPlaying);
  });
  /**
   * A música ficou sem bytes a meio de um stream (26/12): em silêncio e com o ecrã
   * bloqueado, o iOS suspendia a app em segundos, e o download parava com ela. Segura-se
   * como no arranque; larga-se quando a posição voltar a andar, na pausa ou no prazo.
   */
  const segurarSemDados = () => {
    const emStream = streamAtual();
    if (!emStream || emStream.inteiro || !wantsPlayRef.current || !usePlayer.getState().isPlaying) return;
    segurarNoArranque();
  };
  /**
   * Pausar ou retomar no ecrã bloqueado, no Centro de Controlo, nos AirPods ou
   * no carro (18/10) -- ver `lib/pausaDeFora.ts`. O expo-video pausa (ou toca)
   * o AVPlayer e o JS só vê este evento; sem isto a intenção ficava a "tocar",
   * o watchdog julgava o stream preso e a música voltava sozinha. Espera-se um
   * pouco (as chamadas e os auscultadores avisam antes, e as pausas de
   * passagem do próprio motor acabam antes) e só então se decide.
   */
  const verSeFoiDeFora = (motor: typeof player, aTocarAgora: boolean) => {
    if (backend !== 'native') return;
    const run = runIdRef.current;
    const ordens = ordensRef.current;
    const faixa = track.sourceId;
    const duracaoDaFaixa = track.durationSeconds;
    // Medido no instante do evento: depois da espera já não diz nada.
    const msDesdeOUltimoAvanco = Date.now() - lastProgressRef.current.at;
    // A falta de bytes também (26/12): 0,7 s depois já podem ter chegado mais, e uma
    // paragem por falta deles passava por uma pausa de quem ouve.
    let semDadosNoEvento = false;
    if (!aTocarAgora && nativeTrackIdRef.current === faixa) {
      const emStream = streamAtual();
      try {
        semDadosNoEvento = !!emStream && motorActivo() === motor && paradoSemDados({
          aTransmitir: true, inteiro: emStream.inteiro, posicaoSegundos: motor.currentTime,
          carregadoAteSegundos: motor.bufferedPosition, duracaoSegundos: duracaoDaFaixa ?? motor.duration ?? 0,
        });
      } catch { /* motor largado */ }
      if (semDadosNoEvento) segurarSemDados();
    }
    // Onde esta música começou (o 0, ou o início marcado, ou o fim da intro): perto
    // dele é um arranque que encravou, e não uma pausa de quem ouve.
    const a = arranqueRef.current;
    const inicioS = a && a.run === run ? a.inicioS : 0;
    const margemS = a && a.run === run ? a.margemS : undefined;
    setTimeout(() => {
      if (!isMountedRef.current || run !== runIdRef.current) return;
      // Carregou-se entretanto no botão: o que o motor disse era da ordem de antes. Play e
      // logo pausa apanhava a música ainda a descer o volume, e voltava a tocar sozinha.
      if (ordens !== ordensRef.current) return;
      let aTocar = aTocarAgora;
      let posicaoS = 0;
      let duracao: number | null = null;
      let estadoNativo = '';
      let carregadoAteS = -1;
      try {
        aTocar = !!motor.playing;
        posicaoS = motor.currentTime || 0;
        duracao = motor.duration || null;
        estadoNativo = estadoDaVelocidadeNativa(motor);
        carregadoAteS = motor.bufferedPosition;
      } catch { return; }
      if (aTocar !== aTocarAgora) return;
      const motorAtivoEDestaFaixa = motorActivo() === motor && nativeTrackIdRef.current === faixa;
      const st = usePlayer.getState();
      // Parou por falta de bytes, a tocar enquanto descarrega (20/12,
      // `paradoSemDados`): não foi ninguém de fora. Volta a tocar, com a espera do
      // buffer (o módulo de áudio religa-a quando o motor pára), e o som regressa
      // sozinho quando os bytes chegarem -- o download continua por baixo.
      const emStream = motorAtivoEDestaFaixa ? streamAtual() : null;
      const semDadosAFrente = !!emStream && (semDadosNoEvento || paradoSemDados({
        aTransmitir: true, inteiro: emStream.inteiro, posicaoSegundos: posicaoS,
        carregadoAteSegundos: carregadoAteS, duracaoSegundos: duracaoDaFaixa ?? duracao ?? 0,
      }));
      if (!aTocarAgora && semDadosAFrente && wantsPlayRef.current && st.isPlaying) {
        registarNoStream(
          `${faixa}: the engine stopped at ${posicaoS.toFixed(1)}s with nothing loaded ahead (to ${carregadoAteS.toFixed(1)}s):`
          + ` not a pause, playing again | ${fotoDaVelocidade(motor)}`,
        );
        try { motor.play(); } catch { /* motor largado */ }
        return;
      }
      if (!aTocarAgora && pausaDeFora({
        queriaTocar: wantsPlayRef.current && st.isPlaying, motorAtivoEDestaFaixa, aTocar, estadoNativo,
        posicaoS, inicioS, duracaoS: duracaoDaFaixa ?? duracao, margemS, msDesdeOUltimoAvanco, entregaAMeio: !!entregaRef.current,
        semDadosAFrente,
      })) {
        registarNaVelocidade(`paused outside the app (lock screen, Control Center, headphones) -> pause | ${fotoDaVelocidade(motor)}`);
        marcarPausaDeFora();
        st.pausePlayback();
      } else if (aTocarAgora && playDeFora({
        queriaTocar: wantsPlayRef.current || st.isPlaying, motorAtivoEDestaFaixa, aTocar, estadoNativo,
      })) {
        registarNaVelocidade(`played outside the app (lock screen, Control Center, headphones) -> play | ${fotoDaVelocidade(motor)}`);
        void st.togglePlay();
      }
    }, aTocarAgora ? 400 : PAUSA_DE_FORA_MS);
  };
  /** Ver `arranqueRef`. A pausa de uma chamada ou de tirar os auscultadores
   *  chega antes dos 400 ms e põe o `wantsPlayRef` a falso. */
  const recuperarSeParouAoArrancar = () => {
    const a = arranqueRef.current;
    if (!a || a.aVer || a.run !== runIdRef.current || Date.now() - a.em > (a.margemS ? ARRANQUE_NO_AIRPLAY_MS : ARRANQUE_A_VIGIAR_MS)) return;
    verOArranque(a, a.troca ? VER_A_TROCA_MS : VER_O_ARRANQUE_MS);
  };
  /** Olha para o motor daqui a pouco, e outra vez depois de cada tentativa (22/12, `paragemNoArranque`). */
  const verOArranque = (a: NonNullable<typeof arranqueRef.current>, daquiAMs: number) => {
    a.aVer = true;
    setTimeout(() => {
      a.aVer = false;
      if (arranqueRef.current !== a || a.run !== runIdRef.current) return;
      if (!isMountedRef.current || !wantsPlayRef.current || !usePlayer.getState().isPlaying) return;
      if (nativeTrackIdRef.current !== track.sourceId) return;
      let m: ReturnType<typeof motorActivo>;
      let posicaoS = 0;
      let acao: ReturnType<typeof paragemNoArranque>;
      try {
        m = motorActivo();
        posicaoS = m.currentTime || 0;
        // Perto de onde começou (o 0, ou o início marcado, ou o fim da intro).
        acao = paragemNoArranque({
          aTocar: m.playing, pronto: m.status === 'readyToPlay', posicaoS,
          inicioS: a.inicioS, tentativas: a.tentativas, esperas: a.esperas, margemS: a.margemS,
        });
      } catch { return; }
      if (acao === 'nada') return;
      if (acao === 'esperar') {
        a.esperas++;
        verOArranque(a, 1000);
        return;
      }
      const sala = useOuvirJuntos.getState();
      if (acao === 'desistir') {
        registarNaFila(`${track.sourceId}: still stopped after ${a.tentativas} tries at ${posicaoS.toFixed(1)}s | ${fotoDaVelocidade(m)}`);
        registarEvento('parou_ao_arrancar', { tentativas: a.tentativas, a_meio: a.inicioS > 1 });
        // No princípio há ainda o empurrão do arranque travado, numa Jam manda a sala,
        // e com o ficheiro por tentar o watchdog troca para ele. Depois disso não há
        // mais ninguém: o botão diz a verdade, e um toque retoma.
        if (a.inicioS > 1 && !sala.sessao && downloadTriedRef.current) usePlayer.getState().pausePlayback();
        return;
      }
      a.tentativas++;
      a.em = Date.now();
      // No AirPlay só a primeira paragem é do arranque: retoma onde ia, e a seguinte é de quem ouve.
      if (a.margemS && posicaoS > a.inicioS + 1) a.inicioS = posicaoS;
      a.margemS = undefined;
      registarNaFila(`${track.sourceId}: stopped right after starting, played again (engine ${posicaoS.toFixed(1)}s, try ${a.tentativas})`);
      try {
        const alvoS = (posicaoDaSalaParaFaixa(track, sala.sessao, sala.posicaoAgora) ?? a.inicioS * 1000) / 1000;
        a.inicioS = alvoS;
        m.currentTime = alvoS;
        tocarNaVelocidade(m, ritmoDeQuemSigo() ?? velocidadeNaSessao(usePlayer.getState().playbackRate, sala.sessao), aplicarVelocidadeNativa);
      } catch {
        // motor largado -- o empurrão do arranque travado continua por trás
        return;
      }
      verOArranque(a, 1000);
    }, daquiAMs);
  };
  /**
   * O fim marcado à mão chegou (1/12): o resto do ficheiro salta-se, e é o
   * `playToEnd` de sempre que avança. Um `ended` direto deixava a música a
   * tocar o que se cortou enquanto o Radio do fim da fila ia à rede, e no fim
   * da fila ficava em pausa a meio, com o "play" a tocar o que se cortou.
   *
   * A posição conhecida passa logo para o fim: se o AVPlayer encravar ali sem
   * anunciar o fim, o `fimPorFaltaDeDados` vê-o perto do fim e avança (em vez
   * de o watchdog o tratar como um stream preso a meio).
   */
  const saltarParaOFimDoFicheiro = (duracao: number | null) => {
    const fim = duracao && Number.isFinite(duracao) && duracao > 1 ? duracao : null;
    registarNaFila(`${track.sourceId}: end set by hand at ${lastProgressRef.current.time.toFixed(1)}s, skipping to the end of the file`);
    if (fim) {
      try {
        player.currentTime = Math.max(0, fim - 0.05);
        lastProgressRef.current = { time: fim - 0.05, at: Date.now() };
        return;
      } catch {
        // motor sem fonte -- acaba como o `playToEnd` acabaria
      }
    }
    if (repeteEstaMusica()) {
      try { player.currentTime = corteAqui()?.inicioS ?? 0; } catch { /* motor sem fonte */ }
      return;
    }
    endedRef.current = true;
    fimNaturalRef.current = { de: track.sourceId, em: Date.now() };
    onStateChange('ended');
  };

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    // Sleep timer verificado aqui porque este evento continua a disparar em
    // background (sessão de áudio ativa) — ao contrário dos setInterval JS,
    // que o iOS suspende com o ecrã bloqueado.
    usePlayer.getState().checkSleepTimer();
    // Pelo mesmo motivo, e não por acaso ao lado: o batimento da sessão de
    // handoff. Estava num `setInterval` e por isso NUNCA corria com o ecrã
    // bloqueado -- justamente quando o outro dispositivo precisava de saber
    // onde é que a música ia.
    baterSessao();
    if (backend !== 'native' || nativeTrackIdRef.current !== track.sourceId) return;
    // Regista avanço real da posição (para o watchdog de stream preso).
    if (currentTime !== lastProgressRef.current.time) {
      // A posição a andar com o motor a tocar: o som saiu, e o modo de áudio
      // mantém a app viva daqui em diante (um seek parado não conta).
      if (currentTime > lastProgressRef.current.time && currentTime > 0) {
        let aTocar = false;
        try { aTocar = player.playing; } catch { /* motor largado */ }
        if (aTocar) { largarNoArranque(); anotarSom(); }
      }
      lastProgressRef.current = { time: currentTime, at: Date.now() };
    }
    acompanharOSono();
    // O áudio começou mesmo → deixa de estar "a carregar" (pára o pulsar).
    if (currentTime > 0) setBuffering(false);
    if (currentTime > 0) {
      const nota = primeiraNotaRef.current;
      if (nota?.origem && nota.run === runIdRef.current) {
        primeiraNotaRef.current = null;
        // Quando começou a soar, e não quando se soube (lib/tocarEnquantoDescarrega.ts).
        const agora = Date.now();
        let ritmo = 1;
        try { ritmo = player.playbackRate || 1; } catch { /* motor largado */ }
        const soou = inicioDoSom(agora, currentTime, ritmo);
        const medida = primeiraNota(nota.pedidaEm, soou >= nota.pedidaEm ? soou : agora, nota.origem);
        if (medida) {
          // Num stream, se o som só veio depois de a música inteira estar no disco
          // (20/12: era o que os números diziam, e o `tocarSeJaChega` do módulo de
          // áudio é a correção). `false` é o stream a fazer o que deve.
          const tr = transmissaoRef.current;
          const inteiroEm = tr && tr.run === runIdRef.current ? tr.inteiroEm : null;
          const fases = fasesDaPrimeiraNota({ ...nota, inteiroEm });
          const dados: Record<string, string | number | boolean> = { ...medida, ...fases };
          if (medida.origem === 'stream') registarNoStream(`${track.sourceId}: start, ms since asked ${JSON.stringify({ ...fases, som_ms: medida.ms })}`);
          if (medida.origem === 'stream' && tr && tr.run === runIdRef.current) {
            dados.depois_do_ficheiro = tr.inteiroEm != null && tr.inteiroEm <= soou;
            // O que o AVPlayer fez antes de tocar (20/12, a sessão nativa):
            // `alem` conta os pedidos para lá do que estava seguido no arranque
            // (a espreitadela ao fim), `motor_ms` quando lhe saiu o primeiro byte.
            try {
              const d = JSON.parse(diagnosticoDoStream(tr.sessao) || '{}');
              if (typeof d.alemAntesDoSom === 'number') dados.alem = d.alemAntesDoSom;
              if (typeof d.primeiroServidoMs === 'number') dados.motor_ms = d.primeiroServidoMs;
              // Se o motor viu um mp4 sem fragmentos (26/12), e porque não quando não viu.
              if (typeof d.traduzido === 'string') dados.traduzido = d.traduzido;
              if (d.porque) dados.porque = String(d.porque).slice(0, 24);
            } catch {
              // sem módulo, ou a sessão já fechou
            }
          }
          registarEvento('primeira_nota', dados);
          // O mesmo número, com as fases, no relatório do aparelho (27/9).
          anotarPrimeiroSom(track.sourceId, tituloDaFaixa(track), medida.origem, medida.ms, nota.pedidaEm);
        }
        // Um Opus a tocar é a prova de que este iPhone o toca (lib/saudeDoOpus.ts).
        if (nota.origem !== 'hls' && temOpusEmDisco(track.sourceId)) anotarOpus('tocou');
      }
      const t = transmissaoRef.current;
      if (t && !t.tocou && t.run === runIdRef.current) {
        t.tocou = true;
        anotarTransmissao('tocou');
        registarNoStream(`${track.sourceId}: first sound while downloading ${diagnosticoDoStream(t.sessao).slice(0, 600)}`);
      }
    }
    if(currentTime>0&&player.playing&&!usePlayer.getState().playbackConfirmed)onStateChange('playing');

    // [duration-debug] player.duration é exatamente o que o expo-video publica
    // no Lock Screen (MPMediaItemPropertyPlaybackDuration = currentItem.duration).
    // Esperado após a correção: player.duration ≈ track.durationSeconds (1x).
    // A duração REAL vem da YouTube Data API (track.durationSeconds) ou do
    // resolved stream (streamRef.current?.durationSeconds), que é fiável.
    // Não usamos player.duration porque alguns streams m4a do YouTube
    // reportam o DOBRO da duração (contentor com duração errada) — o áudio
    // acaba a meio do "fim" do player. Só caímos no player.duration se a app
    // não souber a duração real.
    const durationSec = track.durationSeconds || streamRef.current?.durationSeconds || player.duration || 0;
    const knownMs = durationSec * 1000;
    setProgress(currentTime * 1000, knownMs);

    // A passagem para a faixa seguinte -- as decisões estão em
    // src/lib/crossfade.ts; aqui só se mexem volumes.
    //
    // A duração usada é a de CONFIANÇA, sem o `player.duration`: há m4a do
    // YouTube que reportam o dobro, e com um deles a passagem começaria a
    // meio da música.
    const duracaoFiavel = duracaoDeConfianca();
    // O ritmo dos eventos depende de quanto falta -- ver `reporIntervaloDeTempo`.
    pontoDaPosicaoRef.current = { sourceId: track.sourceId, posicao: currentTime, duracao: duracaoFiavel };
    reporIntervaloDeTempo();
    // O fim marcado à mão (1/12, lib/corteDaFaixa.ts). Fora de uma passagem
    // (com crossfade ela já acaba lá), salta-se para o fim do ficheiro e o fim
    // de sempre faz o resto: o `playToEnd` sabe da fila, do repeat, do fim da
    // fila e do arranque travado. Uma vez por chegada; recuar volta a armá-lo.
    // Só a tocar: um salto em pausa para depois do fim não arranca a seguinte.
    const corte = corteAqui();
    if (!chegouAoFim(currentTime, corte)) saltouDoFimMarcadoRef.current = null;
    else if (!passagemRef.current && !endedRef.current && !usePlayer.getState().closing) {
      if (saltouDoFimMarcadoRef.current !== track.sourceId && wantsPlayRef.current) {
        saltouDoFimMarcadoRef.current = track.sourceId;
        saltarParaOFimDoFicheiro(duracaoFiavel);
      }
      return;
    }
    const agendada = passagemRef.current;
    if (agendada && agendada.inicioS != null && agendada.curva
      && currentTime < agendada.inicioS - preparacaoDaCurva(agendada.curva) - 0.1
      && usePlayer.getState().proximaFaixaParaOMotor()?.sourceId !== agendada.sourceId) {
      // Uma entrada do AutoMix agendada (até 3 s antes) e ainda por se ouvir, e a
      // seguinte mudou: tirada da fila, outra posta à frente (3/12, o João: "o
      // automix não atualiza para a nova próxima"). Desfaz-se -- o motor que
      // entra pára, o que cancela a hora marcada no nativo -- e a nova prepara-se
      // como sempre, com o plano dela.
      registarNaFila(`${track.sourceId}: next changed before the automix started (${agendada.sourceId}); planning again`);
      abortarPassagem();
      automixRef.current = null;
      marcarInicioDaSeguinte(null);
    } else if (agendada) {
      if (duracaoFiavel) avancarPassagem(currentTime, duracaoFiavel);
    } else if (!usePlayer.getState().closing) {
      const preparada = seguinteRef.current;
      if (!preparada?.pronta) {
        // O `timeUpdate` vem do AVPlayer e continua a chegar com o ecrã
        // bloqueado -- ao contrário do `setInterval` do watchdog, que o iOS
        // suspende. Preparar a seguinte a partir dali dava crossfade com a
        // app à frente e nenhum com o telemóvel no bolso, que é o caso que
        // conta.
        void prepararSeguinte();
      } else if (!endedRef.current) {
        // O `endedRef` já marcado quer dizer que esta faixa já entregou o
        // lugar -- ou por uma passagem que fechou, ou pelo fim normal. Sem
        // esta guarda, enquanto o `next()` não voltasse (pode ir à rede
        // buscar uma sugestão), a faixa que sai começava uma SEGUNDA
        // passagem por cima da que já estava a tocar em cheio.
        const st = usePlayer.getState();
        const seguinte = st.proximaFaixaParaOMotor();
        const naSala = !!useOuvirJuntos.getState().sessao;
        if ((naSala && !passagemDaSala(track.sourceId) && !conduzAPassagemDaSala()) || !seguinte || seguinte.sourceId !== preparada.sourceId) {
          // A fila mudou por baixo: deixa preparar outra vez (e o plano era da outra).
          seguinteRef.current = null;
          if (automixRef.current?.estado !== 'agendado') automixRef.current = null;
          reporIntervaloDeTempo();
        } else {
          // Contas só, a cada evento de tempo: serve também de prazo ao plano do AutoMix.
          const naHoraDoCrossfade = deveComecarCrossfade({
            duracaoDoFade: passagemS(st),
            duracaoSegundos: duracaoFiavel,
            posicaoSegundos: currentTime,
            temFaixaSeguinte: true,
            repeatUma: repeteEstaMusica(st),
            backendNativo: true,
            seguinteCarregada: true,
            aDecorrer: false,
            // Onde a música acaba mesmo, quando a análise da cauda já correu.
            // Sem ela conta-se do fim do ficheiro, como sempre. Com um fim
            // marcado à mão (1/12), é ele, se vier antes.
            fimMusicalSegundos: fimComCorte(fimDaMusica(), corte),
            mesmoDisco: seguemNoMesmoDisco(track, seguinte),
          });
          // O AutoMix primeiro: trata desta passagem, ou está a preparar-se para ela.
          // A seguir um amigo ou numa Jam não há crossfade de recurso: ou a passagem dele, ou a troca de sempre.
          if (!automixTrataDela(seguinte, currentTime, naHoraDoCrossfade) && naHoraDoCrossfade && !naSala && !useSeguirAmigo.getState().seguindo) comecarPassagem(seguinte);
        }
      }
    }
    descerSozinha(currentTime, duracaoFiavel);

    // Nunca antecipar o fim com base numa duração arredondada. O código
    // antigo começava um fade quando ainda faltavam 1,5 s e marcava a faixa
    // como terminada no fim desse fade — daí a fila saltar visivelmente antes
    // do tempo indicado. O `playToEnd` abaixo é emitido pelo media player no
    // fim real do áudio e é a única autoridade para avançar/repetir.
  });
  useEventListener(player, 'playToEnd', () => {
    if(usePlayer.getState().closing)return;
    // A que sai, calada, chegou ao fim antes de a nova estar pronta: dá a
    // volta, para a app não deixar de estar a tocar (ver `mantidoVivoRef`).
    if (mantidoVivoRef.current && backend === 'resolving') {
      try {
        player.currentTime = 0;
        player.play();
      } catch {
        // motor sem fonte — ignorar
      }
      return;
    }
    if (backend === 'native' && nativeTrackIdRef.current === track.sourceId) {
      if (passagemRef.current) {
        // O áudio que sai acabou antes de a curva fechar -- a duração
        // conhecida é aproximada. Fecha-a já: sem mais eventos de tempo a
        // passagem ficava pendurada e a fila não avançava.
        terminarPassagem();
        // Com o "End of song" ela desfez-se, e o fim é este.
        if (!usePlayer.getState().pararNoFimDaFaixa) return;
      }
      // UM FIM QUE NÃO É FIM (20/12, `fimFalsoNoStream`): a tocar enquanto
      // descarregava, o motor chegou ao fim do que tinha e não ao da música. Era
      // a música que saltava sozinha para a seguinte, a meio. Passa para o
      // ficheiro no mesmo ponto, e é ele que acaba.
      const emStream = streamAtual();
      if (emStream) {
        // A troca para o ficheiro já vai a caminho: é ela que decide.
        if (emStream.socorrida) return;
        const ouvido = lastProgressRef.current.time;
        const duracao = duracaoParaDetetarOFim(track.durationSeconds || streamRef.current?.durationSeconds, player.duration);
        if (fimFalsoNoStream({ aTransmitir: true, inteiro: emStream.inteiro, posicaoSegundos: ouvido, duracaoSegundos: duracao })) {
          registarNaFila(
            `${track.sourceId}: engine reported the end at ${ouvido.toFixed(1)}s of ${duracao || '?'}s while streaming`
            + ` (${emStream.inteiro ? 'download done' : 'still downloading'}): not the end, switching to the file at the same point | ${oQueOMotorTem()}`,
          );
          registarEvento('trocou_para_ficheiro', { motivo: 'fim_falso', inteiro: emStream.inteiro });
          void fallbackRef.current(ouvido);
          return;
        }
      }
      registarNaFila(
        `${track.sourceId}: engine reported the end at ${lastProgressRef.current.time.toFixed(1)}s`
        + ` of ${track.durationSeconds ?? streamRef.current?.durationSeconds ?? '?'}s${porqueSemPassagem()}`,
      );
      if (repeteEstaMusica()) {
        if (descidaRef.current < 1) {
          descidaRef.current = 1;
          player.volume = volumeDeSempre();
        }
        registarNaVelocidade(`play from repeat-one (end) | ${fotoDaVelocidade(player)}`);
        // Do início marcado à mão (1/12), que é onde a música começa.
        player.currentTime = corteAqui()?.inicioS ?? 0;
        player.play();
      } else if (!endedRef.current) {
        endedRef.current = true;
        fimNaturalRef.current = { de: track.sourceId, em: Date.now() };
        onStateChange('ended');
      }
    }
  });
  useEventListener(player, 'playbackRateChange', ({ playbackRate, oldPlaybackRate }) => {
    // Inclui as mudanças que o expo-video faz SOZINHO (a "adoção" do defaultRate).
    registarNaVelocidade(`expo-video changed its rate ${oldPlaybackRate} -> ${playbackRate} | ${fotoDaVelocidade(player)}`);
    if (backend === 'native' && nativeTrackIdRef.current === track.sourceId && playbackRate === 0.07) {
      player.playbackRate = 1.0;
      prev();
    }
  });
  useEventListener(player, 'statusChange', ({ status, error }) => {
    // `readyToPlay` faz o expo-video reconstruir os alvos. Numa ligação lenta
    // chega muito depois da faixa mudar, fora de qualquer janela de espera.
    if (status === 'readyToPlay') reafirmarComandosDeFaixa();
    if (status === 'loading' && backend === 'native' && nativeTrackIdRef.current === track.sourceId) segurarSemDados();

    // Fim de faixa com o ecrã bloqueado. O `setInterval` do watchdog é
    // suspenso pelo iOS aí; este evento vem de KVO no AVPlayer e continua a
    // chegar. É também o único sinal que separa uma pausa (readyToPlay) de
    // um encravamento (loading) -- ver src/lib/fimDeFaixa.ts.
    if (
      backend === 'native' &&
      nativeTrackIdRef.current === track.sourceId &&
      fimPorFaltaDeDados({
        querTocar: wantsPlayRef.current,
        aCarregar: status === 'loading',
        aTocar: player.playing,
        posicaoSegundos: lastProgressRef.current.time,
        // Aqui -- e SÓ aqui e no watchdog -- o `player.duration` entra como
        // último recurso. Ver `duracaoParaDetetarOFim`: uma faixa que chega sem
        // duração ficava presa no último segundo para sempre.
        duracaoSegundos: duracaoParaDetetarOFim(
          track.durationSeconds || streamRef.current?.durationSeconds,
          player.duration,
        ),
      })
    ) {
      // A tocar enquanto descarrega (20/12): perto do fim e à espera de bytes é o
      // download que ainda lá não chegou, e não um contentor que declara mais do
      // que tem. Passa para o ficheiro no mesmo ponto; se ESSE encravar ali, é
      // então que se avança.
      const emStream = streamAtual();
      if (emStream && !emStream.inteiro) {
        if (!emStream.socorrida) {
          registarEvento('trocou_para_ficheiro', { motivo: 'fim_sem_dados' });
          void fallbackRef.current(lastProgressRef.current.time);
        }
        return;
      }
      // Um fim que o AVPlayer não anunciou. Vale a pena saber quantos são.
      registarEvento('fim_encravado');
      avancarPorFimSilencioso();
      return;
    }
    if (backend !== 'native' || status !== 'error' || nativeTrackIdRef.current !== track.sourceId) return;
    fallbackRef.current().then((handled) => {
      if (!handled) {
        // O motor nativo deu erro e não havia ficheiro para onde fugir. A
        // frase é a do diagnóstico; o detalhe vai para o relatório.
        const tipo = classificar(sinalDoErro(error));
        registar({
          quando: Date.now(),
          videoId: track.sourceId,
          titulo: track.title,
          fase: 'motor',
          tipo,
          detalhe: `build=${BUILD_ID} :: ${error?.message ?? 'unknown'}`,
        });
        setError(mensagemDaFalha(tipo));
        irParaOEmbed('erro_de_reproducao');
      }
    });
  });

  // Cada `replaceAsync` cria um AVPlayerItem novo e o expo-video volta a
  // registar os comandos. Acontece também a meio da faixa, quando o watchdog
  // troca para o ficheiro descarregado — e aí nada no React muda.
  useEventListener(player, 'sourceChange', () => {
    reafirmarComandosDeFaixa();
  });

  /**
   * A rede de segurança da passagem, e a razão de ela existir.
   *
   * O crossfade entrega a fila ao `ended`, que é quem sabe de repeat, de
   * rádio e do shuffle inteligente. Só que o `ended` pode não avançar faixa
   * nenhuma -- e quando isso acontece a app fica num estado que não se
   * desfaz: quem entrou está a tocar, a loja continua na faixa que saiu, e
   * os controlos mexem no motor que já acabou. O botão de pausa deixa de
   * fazer barulho nenhum e só reiniciar a app resolve. Aconteceu.
   *
   * O relógio é o motor que ENTROU, e não há outro: quem saiu já acabou e
   * não emite mais nada, e um `setInterval` não corre com o ecrã bloqueado.
   * Fora de uma entrega este ouvinte não faz nada -- o motor em espera está
   * parado, portanto não manda eventos.
   *
   * A recuperação é modesta de propósito: cala quem entrou e volta a pedir
   * o `ended` uma vez. Se a fila avançar, continua-se com uma falha no som;
   * se não avançar, fica-se no estado que a app teria sem crossfade nenhum
   * -- faixa acabada e parado. Feio, mas mexe-se, que era o que faltava.
   */
  useEventListener(motorEmEspera, 'timeUpdate', () => {
    const entrega = entregaRef.current;
    if (!entrega) return;
    if (entrega.deQual !== track.sourceId) {
      entregaRef.current = null;
      return;
    }
    if (Date.now() - entrega.quando < ESPERA_PELA_ENTREGA_MS) return;

    entregaRef.current = null;
    seguinteRef.current = null;
    registarEvento('entrega_falhada');
    try {
      motorEmEspera.pause();
      motorEmEspera.volume = 0;
    } catch {
      // motor sem fonte — ignorar
    }
    onStateChange('ended');
  });

  // A faixa nova saiu do "a resolver" sem passar pelo arranque do motor
  // nativo (caiu no embed, ou o HLS tocou por conta própria): a que ficou a
  // tocar calada já não serve a ninguém. No embed pára de vez.
  useEffect(() => {
    if (backend === 'resolving' || !mantidoVivoRef.current) return;
    mantidoVivoRef.current = null;
    if (backend !== 'native') {
      try { motorActivo().pause(); } catch { /* motor sem fonte */ }
    }
  }, [backend]);

  // No embed (webview) a reprodução é do próprio YouTube — deixa de fazer
  // sentido o estado "a carregar" (pára o pulsar da capa).
  useEffect(() => {
    if (backend === 'webview') setBuffering(false);
  }, [backend, setBuffering]);

  // Watchdog da posição parada. Duas paragens, duas respostas -- a decisão
  // está isolada e testada em src/lib/fimDeFaixa.ts:
  //
  //  - longe do fim, o stream não arrancou ou morreu a meio (músicas longas
  //    em 4G, que às vezes nem começam): troca para o ficheiro descarregado;
  //  - no último par de segundos não há nada a recuperar, o áudio acabou e o
  //    AVPlayer não emitiu o `playToEnd`: avança na fila.
  //
  // Usa a INTENÇÃO (wantsPlayRef), por isso apanha também o caso em que a
  // música nunca chega a começar (posição presa em ~0).
  useEffect(() => {
    if (backend !== 'native') return;
    const id = setInterval(() => {
      // A duração de confiança primeiro; o `player.duration` só se não houver
      // outra. Ver `duracaoParaDetetarOFim` -- é o único par de sítios onde ele
      // entra, e entra porque errar aqui por excesso só perde a deteção.
      const acao = acaoDoWatchdog({
        querTocar: wantsPlayRef.current,
        paradoMs: Date.now() - lastProgressRef.current.at,
        posicaoSegundos: lastProgressRef.current.time,
        duracaoSegundos: duracaoParaDetetarOFim(
          track.durationSeconds || streamRef.current?.durationSeconds,
          player.duration,
        ),
        // Um episódio (9/12) não tem ficheiro para onde fugir: só o "desistir".
        jaDescarregou: downloadTriedRef.current || track.source === 'podcast' || track.source === 'local',
        downloadParadoMs: descarregarRef.current.ativo
          ? Date.now() - descarregarRef.current.at
          : null,
      });

      if (acao === 'descarregar') {
        // Com a app escondida e o motor em que estado (21/12): o arranque com o ecrã
        // bloqueado descarregava e ficava parado, e o evento não dizia porquê.
        let estado = '?';
        try { estado = String(player.status); } catch { /* sem motor */ }
        registarEvento('trocou_para_ficheiro', { app: AppState.currentState, motor: estado });
        fallbackRef.current();
      }
      // Nunca arrancou e nada mexe ha muito tempo. Nao ha recuperacao a
      // tentar -- ha um estado por destrancar. Ficar calado aqui era o que
      // deixava a faixa em 0:00 ate a app ser reiniciada.
      if (acao === 'desistir') {
        registarEvento('desistiu_de_arrancar');
        largarNoArranque();
        registar({
          quando: Date.now(),
          videoId: track.sourceId,
          titulo: track.title,
          fase: 'watchdog',
          tipo: 'tempo-esgotado',
          detalhe: `build=${BUILD_ID} nada avancou em ${DESISTIR_MS}ms`,
        });
        descarregarRef.current.ativo = false;
        wantsPlayRef.current = false;
        setDownloadProgress(null);
        usePlayer.getState()._setBuffering(false);
        // A mensagem dizia "Retrying another way..." e não havia retry nenhum:
        // este ramo mostrava o aviso e parava ali. Um beco sem saída com uma
        // placa a dizer que a estrada continua -- e a faixa ficava nos 0:00 até
        // a app ser reiniciada, que foi exactamente o que voltou a acontecer.
        //
        // Um episódio (13/12) pára nele, com o "Try again": não há cópia que procurar.
        if (track.source === 'podcast') {
          pararOEpisodio("This episode didn't start.");
          return;
        }
        if (track.source === 'local') { largarOFicheiro(); return; }
        // Agora diz o que faz e faz o que diz. O `skipUnavailableTrack` já
        // sabe o resto: numa sessão avança a fila partilhada, sozinho procura
        // uma cópia segura desta música antes de desistir dela.
        setError('This song did not start. Skipping…');
        void skipUnavailableTrack(track.sourceId, { limitar: true });
      }
    }, 2000);
    return () => clearInterval(id);
  }, [backend, track.durationSeconds, track.sourceId, repeatMode, player, onStateChange]);

  // O temporizador mudou (ligou-se, desligou-se, acabou): o volume acerta-se já, também em pausa.
  const fimDoSono = usePlayer((s) => s.sleepTimerEndsAt);
  const descerNoFim = useTemporizador((s) => s.descer);
  useEffect(lerTemporizador, []);
  useEffect(() => {
    if (backend === 'native' && nativeTrackIdRef.current === track.sourceId) acompanharOSono();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fimDoSono, pararNoFim, descerNoFim]);

  // A pré-escuta do refrão (25/10, state/refrao.ts): a música que toca fica
  // mais baixa por baixo dela, e volta no fim. Com as guardas do teto, logo
  // abaixo: nem a meio de um fade, de uma passagem ou do fecho, nem na que sai.
  useEffect(() => seguirOAbafo(() => {
    if (backend !== 'native' || mantidoVivoRef.current || fadeIntervalRef.current || passagemRef.current) return;
    if (usePlayer.getState().closing) return;
    try { motorActivo().volume = volumeDeSempre(); } catch {}
  }), [backend]);

  // Ligar/desligar a normalização nas Definições aplica-se já, sem esperar
  // pela faixa seguinte.
  //
  // Só com o motor a tocar ESTA faixa. Corre também quando a faixa muda, no
  // mesmo instante em que a que sai fica a tocar calada (`mantidoVivoRef`) e
  // com o `backend` ainda 'native' -- e devolvia-lhe o volume: a música
  // anterior voltava a ouvir-se enquanto a nova descarregava (João, 2/10).
  useEffect(() => {
    if (backend !== 'native' || mantidoVivoRef.current || nativeTrackIdRef.current !== track.sourceId) return;
    const ceiling = applyCeiling();
    // Não mexer a meio de um fade nem de uma passagem: os dois acabam no
    // teto novo à mesma.
    if (!fadeIntervalRef.current && !passagemRef.current && !usePlayer.getState().closing) {
      try {
        player.volume = ceiling * volumeDoSono() * abafoDoRefrao();
      } catch {
        // player sem fonte — ignorar
      }
    }
  }, [volumeNormalization, backend, track.sourceId]);

  // O fecho usa o volume efetivo: não sobrescreve a preferência nem compete com o fade-in.
  useEffect(()=>{
    if(backend !== 'native') return;
    if(closing){
      // Fechar não é passar: cala a que entrava e leva só a atual no fade.
      abortarPassagem();
      if(closingVolume.current === null) closingVolume.current=player.volume;
      if(fadeIntervalRef.current){clearInterval(fadeIntervalRef.current);fadeIntervalRef.current=null;}
      player.volume=closingVolume.current*closeGain;
    } else if(closingVolume.current !== null){
      closingVolume.current=null;
      // Fecho cancelado por uma música nova: a que sai fica calada (ver acima).
      if(!mantidoVivoRef.current) player.volume=tetoAgora();
    }
  },[closeGain,closing,backend,player]);

  // O Smart Cache adianta as PRÓXIMAS faixas -- três em Wi-Fi, duas em dados
  // móveis (lib/adiantarFaixas.ts) -- uma de cada vez e sempre atrás da que
  // toca. Só a seguinte era adiantada, e saltar duas de seguida era esperar
  // pelo download (13/9). A primeira continua a ser a da mesma decisão da
  // reprodução, com a prioridade que o crossfade precisa.
  // Os dados móveis entram nas dependências (27/9, revisão do Codex): uma lista
  // começada em Wi-Fi continuava a adiantar três faixas depois de passar para
  // dados móveis.
  // Com o iPhone quente ou em modo de poupança adianta-se menos, até só a
  // seguinte (2/10, `quantoPoupar`). Lido a cada música: o iOS não avisa o
  // JS quando aquece, e uma leitura por faixa chega para o plano seguinte.
  const emDadosMoveis = useConnectivity((st) => st.dadosMoveis);
  // Com a app escondida só a seguinte (3/10, `quantasAdiantar`). O "inactive"
  // (o Centro de Controlo, uma chamada a entrar) não conta: cada puxão
  // abandonava e recomeçava os downloads.
  const [appAFrente, setAppAFrente] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (estado) => setAppAFrente(estado !== 'background'));
    return () => sub.remove();
  }, []);
  // Sem leitor, ninguém espera por um arranque (lib/acordadaNoArranque.ts).
  useEffect(() => () => largarNoArranque(), []);
  // No carro, quatro mesmo escondida (7/12, `ADIANTAR_NO_CARRO`): túneis e estradas sem
  // rede. O mesmo "carro" do preset do equalizador (o CarPlay, ou o Bluetooth marcado).
  const noCarro = useSaidaDeAudio((st) => estaNoCarro(st.saida, usePresets.getState().memoria));
  // A 5.4.0 so analisava as que acabavam de descarregar. As que ja estavam
  // em disco chegavam ao fim sem ritmo. Le a atual e so a seguinte, cedo,
  // sem criar outro download nem antecipar o AVPlayerItem do crossfade.
  useEffect(() => {
    if (!automix || !temAutomixNativo || backend !== 'native' || (sessaoJam && !souAnfitriaoDaJam)) return;
    let cancelada = false;
    const timer = setTimeout(async () => {
      // E a que vem a seguir à seguinte (3/12): tirar a seguinte da fila perto do
      // fim deixava a nova sem o ritmo lido, e o plano dela chegava tarde (ficava o
      // fade simples). Lido uma vez por faixa e guardado (lib/ritmoGuardado.ts).
      const seguintes = usePlayer.getState().proximasFaixas(2);
      for (const faixa of [track, ...seguintes]) {
        if (cancelada || !faixa) continue;
        const ficheiro = cachedAudioFile(faixa.sourceId);
        if (ficheiro.exists) await analisarRitmoDaFaixa(faixa.sourceId, ficheiro.uri);
      }
    }, 1500);
    return () => { cancelada = true; clearTimeout(timer); };
  }, [automix, backend, track.sourceId, queue, queueIndex, shuffle, percursoDoShuffle, repeatMode, sessaoJam, souAnfitriaoDaJam, filaJam]);
  useEffect(() => {
    const energia = estadoDeEnergia();
    const quantas = quantasAdiantar(emDadosMoveis, energia, appAFrente, noCarro);
    if (noCarro !== noCarroNoRelatorio) {
      noCarroNoRelatorio = noCarro;
      registarNaFila(noCarro ? `smart cache: in the car, ${quantas} ahead` : `smart cache: out of the car (${quantas} ahead)`);
    }
    if (!appAFrente !== escondidaNoRelatorio) {
      escondidaNoRelatorio = !appAFrente;
      registarNaFila(appAFrente ? `smart cache: app open again (${quantas} ahead)` : `smart cache: app hidden, ${quantas === 1 ? 'only the next track' : `${quantas} tracks`} ahead`);
    }
    // Para se medir no aparelho: o relatório diz quando passou a poupar e
    // quando voltou ao normal (só a mudança, o anel é pequeno).
    const poupar = quantoPoupar(energia);
    if (poupar !== pouparNoRelatorio) {
      pouparNoRelatorio = poupar;
      registarNaFila(poupar === 'nada'
        ? `smart cache back to normal (${quantas} ahead)`
        : `smart cache saving: ${quantas} ahead, Daily mix paused (thermal ${energia?.termico}${energia?.poupanca ? ', low power mode' : ''})`);
    }
    const lista = usePlayer
      .getState()
      .proximasFaixas(quantas)
      .filter((faixa) => faixa.sourceId !== track.sourceId);
    // A tocar por HLS o motor é o nativo, mas o som vem da REDE e não de um
    // ficheiro: adiantar as seguintes competia com a própria faixa que toca
    // (27/9, revisão do Codex). Aí só a atual serve, e nada se adianta.
    const remota = backend === 'native' && !!streamRef.current?.isHls;
    // Já, e não daqui a cinco segundos. A fila só deixa passar um download de
    // cada vez e não interrompe ninguém: um adiantamento que deixou de servir
    // tem de largar a vaga ANTES de a faixa escolhida a pedir. A que está a
    // tocar fica de fora do abandono -- se vinha a ser adiantada, a reprodução
    // está à espera desse mesmo download, e abandoná-lo fazia-o recomeçar.
    // Mesmo a resolver: a atual pode adotar o seu adiantamento, mas os outros
    // têm de largar a vaga para ela. Depois de pronta, volta-se a adiantar.
    const servem = new Set([track.sourceId, ...(backend === 'native' && !remota ? lista.map((faixa) => faixa.sourceId) : [])]);
    for (const [id, pedido] of aAdiantar) pedido.abandonado = !servem.has(id);
    verificarCancelamentos();
    if (backend !== 'native' || remota) return;

    // As capas grandes vêm com elas, e já: são leves ao pé do áudio, e sem isto
    // o skip mostrava o leitor sem capa até a imagem de 1280 px chegar (14/9).
    if (!useConnectivity.getState().offline) preCarregarCapasGrandes(lista);

    let cancelled = false;
    // Um segundo depois de a atual tocar, e não cinco (27/9, "nenhum skip
    // espera"): quem passa recomendações salta aos 2-3 s, e com cinco a
    // seguinte ainda não tinha começado a descarregar. A atual já está toda em
    // disco quando o motor é o nativo, por isso não se lhe tira nada; e um
    // adiantamento que deixa de servir larga a vaga no skip seguinte.
    const timer = setTimeout(async () => {
      // A seguinte é um ficheiro da pessoa que só está na conta (24/12): vem já, do servidor dela.
      const aSeguir = quantas > 0 && !cancelled ? usePlayer.getState().proximaFaixa() : null;
      if (aSeguir?.source === 'local') void garantirNoDisco(aSeguir.sourceId).catch(() => {});
      for (const [i, faixa] of lista.entries()) {
        if (cancelled || useConnectivity.getState().offline) return;
        if (cachedAudioFile(faixa.sourceId).exists) continue;
        // Uma que já vinha a descarregar de antes continua, não recomeça.
        const jaVem = aAdiantar.get(faixa.sourceId);
        if (jaVem) {
          await jaVem.pronto;
          continue;
        }
        const pedido: Adiantamento = { abandonado: false, pronto: Promise.resolve() };
        aAdiantar.set(faixa.sourceId, pedido);
        pedido.pronto = adiantarFaixa(faixa, i === 0 ? 'seguinte' : 'adiantar', () => pedido.abandonado)
          .finally(() => {
            if (aAdiantar.get(faixa.sourceId) === pedido) aAdiantar.delete(faixa.sourceId);
          });
        await pedido.pronto;
        // A seguinte e a de depois, com o AutoMix: o ritmo lê-se mal chegam (3/12),
        // para um plano à última hora (a seguinte tirada da fila) não ter de esperar.
        const chegou = cachedAudioFile(faixa.sourceId);
        if (!cancelled && i <= 1 && chegou.exists && usePlayer.getState().automix && temAutomixNativo) {
          void analisarRitmoDaFaixa(faixa.sourceId, chegou.uri);
        }
      }
    }, 1000);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      // O setup seguinte decide o que deixou de servir. Um abort() aqui não
      // pode ser desfeito ao repor abandonado=false na faixa que passou a tocar.
    };
  }, [track.sourceId, backend, queue, queueIndex, shuffle, percursoDoShuffle, repeatMode, sessaoJam, filaJam, emDadosMoveis, appAFrente, noCarro, seguinteDele]);

  // Registar os controlos do backend ativo na store (play/pause/seek).
  useEffect(() => {
    if (backend === 'resolving') return;
    if (backend === 'native') {
      registerYtControls({
        play: () => {
          ordensRef.current++;
          // A retoma gradual (8/12): do 0 ao volume de sempre. Uma pausa a meio da
          // descida desiste e o som volta a subir de onde ia. Sem isto numa passagem
          // (a curva dela manda nos dois motores), no fecho e na que sai calada.
          const pausaAMeio = pausaPendenteRef.current != null;
          if (pausaPendenteRef.current) { clearTimeout(pausaPendenteRef.current); pausaPendenteRef.current = null; }
          const gradual = !passagemRef.current && !mantidoVivoRef.current && !usePlayer.getState().closing;
          if (gradual && !pausaAMeio) {
            let parado = true;
            try { parado = !player.playing; } catch { /* motor sem fonte */ }
            if (parado) { try { player.volume = 0; } catch { /* motor sem fonte */ } }
          }
          wantsPlayRef.current = true;
          // Reinicia o cronómetro do watchdog — sem isto, retomar depois de
          // uma pausa longa disparava o fallback de download por engano.
          lastProgressRef.current = { time: lastProgressRef.current.time, at: Date.now() };
          // Configura antes de tocar: começar a 1x e corrigir logo depois
          // introduzia uma segunda mudança audível ao retomar. Na Jam, a da sala.
          tocarNaVelocidade(player,ritmoDeQuemSigo() ?? velocidadeNaSessao(
            usePlayer.getState().playbackRate,useOuvirJuntos.getState().sessao
          ),aplicarVelocidadeNativa);
          registarNaVelocidade(`play | ${fotoDaVelocidade(player)}`);
          setTimeout(() => registarNaVelocidade(`+0.5 s after play: ${fotoDaVelocidade(player)}`), 500);
          if (gradual) deslizarMotor(volumeDeSempre(), FADE_DO_PLAY_MS);
          // Passagem suspensa: os dois motores voltam juntos, de onde iam.
          if (passagemRef.current) {
            registarNaVelocidade(`play resumes a suspended crossfade | ${fotoDaVelocidade(motorEmEspera)}`);
            try {
              motorEmEspera.play();
            } catch {
              // motor sem fonte — ignorar
            }
          }
        },
        silenciarParaTrocar: () => {
          if (manterVivoCalado(player)) {
            // Uma passagem a meio: a que entrava cala-se já, como na pausa.
            if (passagemRef.current) {
              try { motorEmEspera.pause(); } catch { /* motor sem fonte */ }
            }
            return;
          }
          wantsPlayRef.current = false;
          player.pause();
          if (passagemRef.current) {
            try { motorEmEspera.pause(); } catch { /* motor sem fonte */ }
          }
        },
        pause: () => {
          wantsPlayRef.current = false;
          mantidoVivoRef.current = null;
          largarNoArranque();
          ordensRef.current++;
          // A pausa gradual (8/12): o som desce até ao 0 e só então o motor pára.
          // O prazo é à parte do fade (que outros caminhos podem cancelar): a pausa
          // acontece sempre, a não ser que um play chegue antes. Depois o volume
          // volta ao de sempre, com o motor parado: um play de fora (o ecrã
          // bloqueado, os AirPods) não pode retomar calado.
          let aTocar = false;
          try { aTocar = player.playing && player.volume > 0.02; } catch { /* motor sem fonte */ }
          if (aTocar && !passagemRef.current && !usePlayer.getState().closing) {
            const faixaDaPausa = nativeTrackIdRef.current;
            if (pausaPendenteRef.current) clearTimeout(pausaPendenteRef.current);
            deslizarMotor(0, FADE_DA_PAUSA_MS);
            pausaPendenteRef.current = setTimeout(() => {
              pausaPendenteRef.current = null;
              if (wantsPlayRef.current || nativeTrackIdRef.current !== faixaDaPausa) return;
              if (fadeIntervalRef.current) { clearInterval(fadeIntervalRef.current); fadeIntervalRef.current = null; }
              try { player.pause(); player.volume = volumeDeSempre(); } catch { /* motor sem fonte */ }
              registarNaVelocidade(`pause (after the fade) | ${fotoDaVelocidade(player)}`);
            }, FADE_DA_PAUSA_MS);
            return;
          }
          player.pause();
          // O temporizador acabou com o som já em baixo: o volume volta com o motor parado,
          // senão um play do ecrã bloqueado de manhã tocava calado (28/12).
          if (sonoRef.current < 1) {
            sonoRef.current = volumeDoSono();
            try { player.volume = volumeDeSempre(); } catch { /* motor sem fonte */ }
          }
          registarNaVelocidade(`pause | ${fotoDaVelocidade(player)}`);
          setTimeout(() => registarNaVelocidade(`+0.5 s after pause: ${fotoDaVelocidade(player)}`), 500);
          // `suspender`: quem pausa quer voltar, e a passagem continua de
          // onde ia. Parar o motor que sai já congela a curva, porque é o
          // `timeUpdate` dele que a faz andar.
          //
          // Menos no AutoMix: a entrada estava marcada para um instante da que
          // sai, e com ela parada esse instante deixa de chegar a horas.
          // Desfaz-se; ao voltar, ou se marca outra vez ou fica o crossfade.
          if (passagemRef.current?.inicioS != null) {
            abortarPassagem();
          } else if (passagemRef.current) {
            try {
              motorEmEspera.pause();
            } catch {
              // motor sem fonte — ignorar
            }
          }
        },
        seek: (ms) => {
          // `abortar`: a posição deixa de estar no fim, a razão da passagem
          // desapareceu -- e a faixa atual continua.
          abortarPassagem();
          player.currentTime = ms / 1000;
          // Um salto logo no arranque (as marcas da intro que chegam tarde): a
          // música passa a começar ali, para os vigias do arranque.
          const a = arranqueRef.current;
          if (a && a.run === runIdRef.current && Date.now() - a.em <= ARRANQUE_A_VIGIAR_MS) a.inicioS = ms / 1000;
        },
        motorParado: () => {
          // Pronto e sem tocar: não está à espera de dados, ninguém o vai pôr
          // a andar. Com outra faixa carregada, não se sabe.
          if (!nativeTrackIdRef.current || nativeTrackIdRef.current !== usePlayer.getState().current?.sourceId) return false;
          try {
            const m = motorActivo();
            return !m.playing && m.status === 'readyToPlay';
          } catch {
            return false;
          }
        },
        posicaoDoMotorMs: () => {
          // A faixa da STORE, não a do closure: este registo não se refaz a
          // cada faixa, e com a de quando foi feito dava sempre `null`.
          if (!nativeTrackIdRef.current || nativeTrackIdRef.current !== usePlayer.getState().current?.sourceId) return null;
          try {
            const t = motorActivo().currentTime;
            return Number.isFinite(t) ? t * 1000 : null;
          } catch {
            return null;
          }
        },
      });
    } else {
      registerYtControls({
        play: () =>
          webRef.current?.injectJavaScript(
            'window.__duotone&&window.__duotone.play();true;'
          ),
        pause: () =>
          webRef.current?.injectJavaScript(
            'window.__duotone&&window.__duotone.pause();true;'
          ),
        setVolume: (v) => webRef.current?.injectJavaScript(`(function(){var v=document.querySelector('video');if(v)v.volume=${Math.max(0,Math.min(1,v/100))};})();true;`),
        seek: (ms) =>
          webRef.current?.injectJavaScript(
            `window.__duotone&&window.__duotone.seek(${(ms / 1000).toFixed(2)});true;`
          ),
      });
    }
    return () => {
      // Uma pausa gradual a meio quando o motor muda: pára já, como antes.
      if (pausaPendenteRef.current) {
        clearTimeout(pausaPendenteRef.current);
        pausaPendenteRef.current = null;
        if (!wantsPlayRef.current) { try { player.pause(); player.volume = tetoAgora() * abafoDoRefrao(); } catch { /* motor sem fonte */ } }
      }
      registerYtControls(null);
    };
  }, [backend, player, registerYtControls]);

  const webviewSkippedRef = useRef(false);
  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'state') onStateChange(msg.value);
      else if (msg.type === 'progress' && msg.duration > 0)
        setProgress(msg.position, msg.duration);
      else if (msg.type === 'unavailable' && !webviewSkippedRef.current) {
        // Vídeo indisponível no embed — retirar da sessão e saltar já, sem
        // ficar à espera do rádio automático no fim da fila.
        webviewSkippedRef.current = true;
        console.warn(`[YouTubePlayer] Embed indisponível (${msg.reason}), a saltar.`);
        if (!endedRef.current) {
          endedRef.current = true;
          void skipUnavailableTrack(track.sourceId, { limitar: true });
        }
      }
    } catch {
      // ignorar
    }
  };

  if (backend === 'webview') {
    // origin=https://www.youtube.com + Referer evitam boa parte dos falsos
    // "erro 153" (config error) que o embed mostra quando não reconhece de
    // onde está a ser carregado.
    const uri =
      `https://www.youtube.com/embed/${track.sourceId}` +
      '?playsinline=1&autoplay=1&rel=0&controls=1&fs=0&origin=https%3A%2F%2Fwww.youtube.com';
    return (
      <WebView
        ref={webRef}
        key={track.sourceId}
        source={{ uri, headers: { Referer: 'https://www.youtube.com/' } }}
        style={styles.fill}
        onMessage={onMessage}
        injectedJavaScript={BRIDGE_JS}
        javaScriptEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo={false}
        scrollEnabled={false}
        bounces={false}
      />
    );
  }

  // resolving | native -> Para poupar bateria e evitar o aquecimento do telemóvel,
  // não renderizamos o VideoView. Como a app é exclusivamente focada em áudio,
  // escusamos de forçar o descodificador de vídeo nativo a desenhar frames no ecrã.
  return null;
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: '#000',
  },
});
