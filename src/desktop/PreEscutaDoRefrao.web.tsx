import { useEffect } from 'react';
import { avisarInfo } from '../lib/avisoDeRemocao';
import { volumeParaOMotor } from '../lib/curvaDoVolume';
import { usePlayer } from '../state/player';
import { pontoDoRefrao } from '../api/refrao';
import { pararRefrao, refraoComecou, usePreparada, useRefrao } from '../state/refrao';
import type { Track } from '../types';

/**
 * Quanto sobe a pré-escuta ao entrar, e quanto desce ao sair. Eram 400 ms a entrar
 * (10/12, como no iPhone: o som do Discover "demora a começar").
 */
const ENTRAR_MS = 250;
const SAIR_MS = 250;
/** Sem som ao fim disto (a rede, um vídeo que não carrega), desiste-se. */
const PRAZO_DO_SOM_MS = 10_000;

/** O IFrame do YouTube, à espera do script se ainda não houver leitor nenhum. */
function comOYouTube(f: () => void): () => void {
  if (window.YT?.Player) { f(); return () => {}; }
  let vivo = true;
  const anterior = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => { anterior?.(); if (vivo) f(); };
  if (!document.querySelector('script[data-duotone-youtube]')) {
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.dataset.duotoneYoutube = 'true';
    script.onerror = () => { if (vivo) pararRefrao(); };
    document.head.appendChild(script);
  }
  return () => { vivo = false; };
}

/** Leva o volume de um leitor a `para` em `ms`, por um relógio absoluto. */
function deslizarVolume(p: any, de: number, para: () => number, ms: number, depois?: () => void) {
  const inicio = Date.now();
  const andar = () => {
    const t = Math.min(1, (Date.now() - inicio) / ms);
    try { p?.setVolume?.(Math.round(de + (para() - de) * t)); } catch {}
    if (t < 1) setTimeout(andar, 40);
    else depois?.();
  };
  andar();
}

/** Uma preparada que não chega à frente larga-se ao fim disto (o feed passa aos 15 s). */
const PREPARADA_MS = 90_000;

/**
 * Um leitor da pré-escuta: um IFrame escondido no fim do `body`, que abre calado e
 * já no refrão. A da frente ouve-se ao chegar lá; a preparada (a carta seguinte do
 * Discover) pára lá, calada, à espera de chegar à frente.
 */
type Motor = {
  videoId: string;
  player: any;
  inicioS: number | null;
  /** A que soa: ao chegar ao refrão ouve-se. Sem isto (a preparada), pára lá. */
  aTocar: boolean;
  /** Parada e calada no refrão, com o pedaço já carregado. */
  parada: boolean;
  soou: boolean;
  falhou: boolean;
  largado: boolean;
  anfitriao: HTMLDivElement;
  largarOYouTube: () => void;
  /** Quem a toca ouve aqui uma falha. */
  aoFalhar: () => void;
};

const motores = new Map<string, Motor>();
const volumeDaBarra = () => volumeParaOMotor(usePlayer.getState().volume);

function ouvir(m: Motor, p: any): void {
  m.soou = true;
  try { p.unMute(); } catch {}
  deslizarVolume(p, 0, volumeDaBarra, ENTRAR_MS);
  refraoComecou();
}

function abrirMotor(track: Track): Motor {
  const videoId = track.sourceId;
  const ja = motores.get(videoId);
  if (ja && !ja.largado && !ja.falhou) return ja;
  // Uma preparada que falhou não fica: tocar volta a tentar.
  if (ja) largarMotor(ja);
  const anfitriao = document.createElement('div');
  anfitriao.style.cssText = 'position:fixed;left:-10px;top:-10px;width:1px;height:1px;opacity:0;pointer-events:none;';
  const host = document.createElement('div');
  anfitriao.appendChild(host);
  document.body.appendChild(anfitriao);
  const m: Motor = {
    videoId, player: null, inicioS: null, aTocar: false, parada: false, soou: false, falhou: false, largado: false,
    anfitriao, largarOYouTube: () => {}, aoFalhar: () => {},
  };
  motores.set(videoId, m);
  const falhar = () => { if (m.largado) return; m.falhou = true; m.aoFalhar(); };
  void pontoDoRefrao(videoId, track.durationSeconds).then((inicioS) => {
    if (m.largado) return;
    m.inicioS = inicioS;
    m.largarOYouTube = comOYouTube(() => {
      if (m.largado) return;
      m.player = new window.YT.Player(host, {
        host: 'https://www.youtube-nocookie.com',
        height: '1',
        width: '1',
        videoId,
        playerVars: {
          autoplay: 1,
          mute: 1,
          controls: 0,
          playsinline: 1,
          start: Math.floor(inicioS),
          ...(window.location.protocol.startsWith('http') ? { origin: window.location.origin } : {}),
        },
        events: {
          onReady: (e: any) => {
            if (m.largado) return;
            try { e.target.mute(); e.target.setVolume(0); e.target.seekTo(inicioS, true); e.target.playVideo(); } catch {}
          },
          onStateChange: (e: any) => {
            if (m.largado) return;
            if (e.data === 0) { if (m.aTocar) pararRefrao(); return; }
            if (m.soou || e.data !== 1) return;
            // O `start` vai ao fotograma-chave mais perto; se ele arrancou
            // muito antes do refrão, ainda calado, salta para lá.
            const onde = Number(e.target.getCurrentTime?.() ?? 0);
            if (onde < inicioS - 2) { try { e.target.seekTo(inicioS, true); } catch {} return; }
            // A preparada fica parada no refrão, calada, com o pedaço já carregado.
            if (!m.aTocar) { m.parada = true; try { e.target.pauseVideo(); } catch {} return; }
            ouvir(m, e.target);
          },
          onError: falhar,
        },
      });
    });
  }).catch(falhar);
  return m;
}

function largarMotor(m: Motor, saidaMs = 0): void {
  if (m.largado) return;
  m.largado = true;
  if (motores.get(m.videoId) === m) motores.delete(m.videoId);
  m.largarOYouTube();
  const p = m.player;
  const fim = () => { try { p?.destroy?.(); } catch {} m.anfitriao.remove(); };
  if (!p || !m.soou || saidaMs <= 0) { fim(); return; }
  let de = 0;
  try { de = Number(p.getVolume?.() ?? 0); } catch {}
  deslizarVolume(p, de, () => 0, saidaMs, fim);
}

/**
 * O leitor da pré-escuta do PC (25/10, `state/refrao.ts`): um terceiro IFrame,
 * que nasce quando se carrega no auscultador e morre no fim dos 15 s. Não é o
 * de espera do crossfade, que tem a vida dele com a seguinte.
 *
 * Carrega calado, já no refrão, e só se ouve quando o YouTube diz que está a
 * tocar a partir daí -- é então que contam os 15 s e a outra baixa. O volume é
 * o da barra, na mesma curva. O anfitrião vai para o fim do `body`: o
 * equalizador do processo principal procura os frames do YouTube por ordem, e
 * o do leitor tem de continuar a ser o primeiro.
 *
 * **A carta seguinte do Discover vem preparada** (10/12, como no iPhone desde 8/12: no
 * PC o som da carta demorava 5 a 6 s, com a roda no Play song): o IFrame dela abre
 * antes, calado, e fica parado no refrão; ao chegar à frente só falta o play. É o
 * mesmo pedido que a carta faria ao chegar, só mais cedo.
 */
export function PreEscutaDoRefrao() {
  const faixa = useRefrao((s) => s.faixa);
  const preparada = usePreparada((s) => s.faixa);
  const videoId = faixa?.sourceId ?? null;
  const idPreparada = preparada?.sourceId ?? null;

  // O Esc pára a pré-escuta, como o mesmo auscultador. Não o come: um menu
  // ou um diálogo abertos fecham-se na mesma.
  useEffect(() => {
    if (!videoId) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') pararRefrao(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [videoId]);

  // A preparada: aberta já, e largada se não chegar a tocar.
  useEffect(() => {
    if (!preparada) return;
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
    const m = abrirMotor(faixa);
    let vivo = true;
    m.aTocar = true;
    m.aoFalhar = () => {
      if (!vivo) return;
      avisarInfo('No preview for this song');
      pararRefrao();
    };
    // A preparada, parada no refrão: só falta o play (e ouve-se no `onStateChange`).
    if (m.parada && m.player) {
      m.parada = false;
      try { m.player.playVideo(); } catch {}
    }
    const prazo = setTimeout(() => { if (vivo && !m.soou) pararRefrao(); }, PRAZO_DO_SOM_MS);
    // A barra do volume mexe na pré-escuta também.
    const largarOVolume = usePlayer.subscribe((s, antes) => {
      if (m.soou && s.volume !== antes.volume) try { m.player?.setVolume?.(volumeParaOMotor(s.volume)); } catch {}
    });
    return () => {
      vivo = false;
      clearTimeout(prazo);
      largarOVolume();
      m.aoFalhar = () => {};
      largarMotor(m, SAIR_MS);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  return null;
}
