import { createVideoPlayer, type VideoPlayer } from 'expo-video';
import { useEffect } from 'react';
import { pontoDoRefrao } from '../api/refrao';
import { resolveYouTubeHls, type YtStream } from '../api/ytstream';
import { videoclipeDaMusica } from '../api/ytMusic';
import { avisarInfo } from '../lib/avisoDeRemocao';
import { anotarVideoclipe, segundoNoVideoclipe } from '../lib/videoclipeDaMusica';
import { useConnectivity } from '../state/connectivity';
import { pararRefrao, refraoComecou, temRefrao, usePreparada, useRefrao } from '../state/refrao';
import type { Track } from '../types';

/**
 * Quanto sobe a pré-escuta ao entrar, e quanto desce ao sair. Eram 400 ms a entrar
 * (10/12, o João: o som do Discover "demora a começar"): 250 ainda não dá estalo.
 */
const ENTRAR_MS = 250;
const SAIR_MS = 250;
/** Sem som ao fim disto (a rede, um vídeo que não carrega), desiste-se. */
const PRAZO_DO_SOM_MS = 12_000;
/** Uma preparada que não chega à frente larga-se ao fim disto (o feed passa aos 15 s). */
const PREPARADA_MS = 90_000;
/** O endereço do HLS vale 5 h; aqui guarda-se meia hora, para voltar a uma carta sem o pedir outra vez. */
const ENDERECO_MS = 30 * 60_000;
const ENDERECOS_ATE = 16;

/** Leva o volume de um leitor a `para` em `ms`, por um relógio absoluto. */
function deslizarVolume(p: VideoPlayer, de: number, para: number, ms: number, depois?: () => void) {
  const inicio = Date.now();
  const andar = () => {
    const t = Math.min(1, (Date.now() - inicio) / ms);
    try { p.volume = de + (para - de) * t; } catch {}
    if (t < 1) setTimeout(andar, 40);
    else depois?.();
  };
  andar();
}

const enderecos = new Map<string, { em: number; pedido: Promise<YtStream> }>();

/** O HLS de um vídeo, um pedido por vídeo enquanto vale (uma falha não fica). */
function enderecoDoHls(videoId: string): Promise<YtStream> {
  const ja = enderecos.get(videoId);
  if (ja && Date.now() - ja.em < ENDERECO_MS) return ja.pedido;
  const pedido = resolveYouTubeHls(videoId, 'saver');
  enderecos.delete(videoId);
  enderecos.set(videoId, { em: Date.now(), pedido });
  pedido.catch(() => { if (enderecos.get(videoId)?.pedido === pedido) enderecos.delete(videoId); });
  for (const k of enderecos.keys()) {
    if (enderecos.size <= ENDERECOS_ATE) break;
    enderecos.delete(k);
  }
  return pedido;
}

/**
 * Só os pedidos de uma carta, sem abrir o leitor (8/12, o João: "as músicas estão a
 * demorar demasiado a carregar no Discover"): o ponto do refrão e o endereço do HLS
 * da carta seguinte pedem-se logo que a da frente assenta, e não só depois de ela
 * soar. Quem passa à seguinte antes de a da frente tocar encontra-os já sabidos, e
 * fica só o leitor a abrir. São os pedidos que a carta faria ao chegar à frente.
 */
export function aquecerPreEscuta(track: Track | null): void {
  if (!temRefrao(track) || useConnectivity.getState().offline) return;
  void pontoDoRefrao(track.sourceId, track.durationSeconds).catch(() => {});
  void enderecoDoHls(track.sourceId).catch(() => {});
}

export type VideoclipeAchado = { url: string; inicioS: number; doPar: boolean };

/**
 * O videoclipe da música em pré-escuta, só a imagem (24/12). O do próprio vídeo vem no manifesto que já
 * se leu. Uma música só em áudio (quase todas no Discover) pede o do par: mais dois pedidos, uma vez.
 * `soOPar`: o próprio já se viu que é uma imagem parada.
 */
export async function videoDaPreEscuta(videoId: string, inicioS: number, soOPar = false): Promise<VideoclipeAchado | null> {
  const proprio = soOPar ? null : (await enderecoDoHls(videoId)).video;
  if (proprio) return { url: proprio, inicioS, doPar: false };
  const par = await videoclipeDaMusica(videoId);
  if (!par) { anotarVideoclipe(videoId, 'no music video'); return null; }
  const url = (await enderecoDoHls(par.videoId)).video;
  if (!url) { anotarVideoclipe(videoId, `pair ${par.videoId} without H.264`); return null; }
  return { url, inicioS: segundoNoVideoclipe(par, inicioS), doPar: true };
}

/**
 * Um leitor da pré-escuta: abre calado e, logo que pode, fica parado no refrão.
 * O ponto do refrão e o HLS pedem-se ao mesmo tempo (eram um depois do outro).
 */
type Motor = {
  videoId: string;
  player: VideoPlayer | null;
  pronto: boolean;
  inicioS: number | null;
  posto: boolean;
  falhou: boolean;
  largado: boolean;
  subs: { remove(): void }[];
  /** Quem o vai tocar ouve aqui cada mudança (pronto, o ponto, a falha). */
  aMudar: () => void;
};

const motores = new Map<string, Motor>();

function abrirMotor(track: Track): Motor {
  const videoId = track.sourceId;
  const ja = motores.get(videoId);
  if (ja && !ja.largado && !ja.falhou) return ja;
  // Uma preparada que falhou não fica: tocar volta a tentar (a falha não se guarda).
  if (ja) largarMotor(ja);
  const m: Motor = { videoId, player: null, pronto: false, inicioS: null, posto: false, falhou: false, largado: false, subs: [], aMudar: () => {} };
  motores.set(videoId, m);
  const avisar = () => { if (!m.largado) m.aMudar(); };
  // Parado no refrão antes de tocar: o AVPlayer carrega já esse pedaço, calado.
  const porNoRefrao = () => {
    if (m.posto || !m.player || !m.pronto || m.inicioS == null) return;
    m.posto = true;
    try { m.player.currentTime = m.inicioS; } catch {}
  };
  void pontoDoRefrao(videoId, track.durationSeconds).then((s) => {
    if (m.largado) return;
    m.inicioS = s;
    porNoRefrao();
    avisar();
  });
  void enderecoDoHls(videoId).then((stream) => {
    if (m.largado) return;
    const p = createVideoPlayer({ uri: stream.url });
    m.player = p;
    p.showNowPlayingNotification = false;
    p.staysActiveInBackground = false;
    // Só o som vai para uma Apple TV, como nos motores do leitor (26/12).
    p.allowsExternalPlayback = false;
    p.loop = false;
    p.volume = 0;
    p.timeUpdateEventInterval = 0.25;
    m.subs.push(p.addListener('statusChange', ({ status }) => {
      if (m.largado) return;
      if (status === 'error') { m.falhou = true; avisar(); return; }
      if (status === 'readyToPlay' && !m.pronto) {
        m.pronto = true;
        porNoRefrao();
        avisar();
      }
    }));
  }).catch(() => {
    if (m.largado) return;
    m.falhou = true;
    avisar();
  });
  return m;
}

function largarMotor(m: Motor, saidaMs = 0): void {
  if (m.largado) return;
  m.largado = true;
  if (motores.get(m.videoId) === m) motores.delete(m.videoId);
  for (const s of m.subs) s.remove();
  m.subs = [];
  const p = m.player;
  if (!p) return;
  const fim = () => { try { p.pause(); p.release(); } catch {} };
  if (saidaMs > 0) deslizarVolume(p, p.volume, 0, saidaMs, fim);
  else fim();
}

/**
 * O leitor da pré-escuta do iPhone (25/10, `state/refrao.ts`): um terceiro
 * motor, fora dos dois da reprodução, que nasce quando se toca no auscultador
 * e morre no fim dos 15 s.
 *
 * Toca o HLS do vídeo, sem descarregar nada: são 15 s de uma música que talvez
 * nunca se ouça inteira, e o ficheiro da Smart Cache é para as que se tocam.
 * Sem Now Playing (o ecrã bloqueado continua a ser da música de sempre) e sem
 * segundo plano: é uma coisa de quem está a olhar para o ecrã. Arranca calado
 * e só se ouve quando já está no refrão; é então que contam os 15 s e a outra
 * baixa (no `YouTubePlayerView`, por `seguirOAbafo`).
 *
 * No Discover (8/12) a carta seguinte vem preparada (`usePreparada`): o leitor
 * dela abre antes, parado e calado no refrão, e ao chegar à frente só falta o play.
 */
export function PreEscutaDoRefrao() {
  const faixa = useRefrao((s) => s.faixa);
  const preparada = usePreparada((s) => s.faixa);
  const videoId = faixa?.sourceId ?? null;
  const idPreparada = preparada?.sourceId ?? null;

  // A preparada: aberta já, e largada se não chegar a tocar.
  useEffect(() => {
    if (!preparada || useConnectivity.getState().offline) return;
    const m = abrirMotor(preparada);
    const aTocar = () => useRefrao.getState().faixa?.sourceId === m.videoId;
    const prazo = setTimeout(() => { if (!aTocar()) largarMotor(m); }, PREPARADA_MS);
    return () => {
      clearTimeout(prazo);
      // A que entretanto passou a soar fica com quem a toca.
      if (!aTocar()) largarMotor(m);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idPreparada]);

  useEffect(() => {
    if (!faixa) return;
    if (useConnectivity.getState().offline) {
      avisarInfo('Chorus preview needs a connection');
      pararRefrao();
      return;
    }
    const m = abrirMotor(faixa);
    let vivo = true;
    let soou = false;
    let pediu = false;
    const desistir = (aviso: boolean) => {
      if (!vivo) return;
      if (aviso) avisarInfo('No preview for this song');
      pararRefrao();
    };
    const ouvir = (p: VideoPlayer) => {
      if (!vivo || soou) return;
      soou = true;
      deslizarVolume(p, 0, 1, ENTRAR_MS);
      refraoComecou();
    };
    const andar = () => {
      if (!vivo) return;
      if (m.falhou) { desistir(true); return; }
      const p = m.player;
      const inicioS = m.inicioS;
      if (pediu || !p || !m.pronto || inicioS == null) return;
      pediu = true;
      // Só se ouve com a posição já no refrão: o `currentTime` de um HLS
      // acabado de abrir pode ainda estar no 0.
      m.subs.push(p.addListener('timeUpdate', ({ currentTime }) => {
        if (!vivo || soou || currentTime < inicioS - 2) return;
        ouvir(p);
      }));
      // O som a sair de verdade (o `timeControlStatus` do AVPlayer a tocar): na
      // preparada é logo a seguir ao play, sem esperar pelo primeiro `timeUpdate`.
      m.subs.push(p.addListener('playingChange', ({ isPlaying }) => {
        if (!vivo || soou || !isPlaying || p.currentTime < inicioS - 2) return;
        ouvir(p);
      }));
      m.subs.push(p.addListener('playToEnd', () => { if (vivo) pararRefrao(); }));
      if (!m.posto) { m.posto = true; p.currentTime = inicioS; }
      p.play();
    };
    m.aMudar = andar;
    andar();
    const prazo = setTimeout(() => { if (!soou) desistir(false); }, PRAZO_DO_SOM_MS);

    return () => {
      vivo = false;
      clearTimeout(prazo);
      m.aMudar = () => {};
      largarMotor(m, soou ? SAIR_MS : 0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  return null;
}
