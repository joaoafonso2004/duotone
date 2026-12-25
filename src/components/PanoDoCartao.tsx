import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { PANO_NO_DISCOVER, PanoDoCartaoNativo } from '../../modules/duotone-pano';
import { pontoDoRefrao } from '../api/refrao';
import { coresDoPano } from '../lib/panoDoPerfil';
import { getAudioQuality } from '../lib/prefs';
import { PRE_ESCUTA_S } from '../lib/refrao';
import type { PaletaDaSala } from '../lib/salaDoPalco';
import { anotarVideoclipe } from '../lib/videoclipeDaMusica';
import { useConnectivity } from '../state/connectivity';
import { usePreparada, useRefrao } from '../state/refrao';
import type { Track } from '../types';
import { idDa, useImagens } from './PanoDaPagina';
import { videoDaPreEscuta, type VideoclipeAchado } from './PreEscutaDoRefrao';

/**
 * O cartão do Discover em pano (24/12, o João escolheu a C de `docs/discover-seda-maquete.html`): a capa é
 * o tecido do perfil, o fundo dobra-se para cima e o avesso, em seda com as cores dela, é onde ficam o
 * nome e os botões. Quando há videoclipe, é ele que passa no lugar da capa; quando não há, fica ela.
 *
 * O que mexe é do nativo, que lê onde o cartão está (`DuotonePanoCartaoView.swift`). Um binário sem ele,
 * ou um iPhone que não o desenhe, fica com o cartão de antes.
 */
export const TEM_PANO_NO_CARTAO = PANO_NO_DISCOVER && !!PanoDoCartaoNativo;

/** A largura do pano nas contas dele. */
const LARGURA_DO_PANO = 440;
/** O avesso acaba um pouco acima do nome, e nunca abaixo da capa. */
const ACIMA_DO_NOME = 20;
const BAINHA_ATE = 420;
/** Quanto o vídeo fica depois de a pré-escuta acabar: o cartão leva 460 ms a sair, no máximo. */
const SAIR_COM_O_VIDEO_MS = 700;
/** O que se espera pelas cores antes de mostrar o tecido sem elas. */
const ESPERA_DAS_CORES_MS = 1500;

export type VideoDoCartao = {
  url: string; inicioS: number;
  /** Quando se começou a ouvir (ms). 0: ainda não, e o nativo só o prepara. */
  comecou: number;
  /** É o videoclipe do par: as barras da capa não são as dele. */
  doPar: boolean;
};

/**
 * O videoclipe da música do cartão, ou `null`. Com o Data saver em dados móveis, nunca. O do cartão da
 * frente é o da pré-escuta; o de trás prepara-se com ela (25/12, `usePreparada`, a A de
 * `docs/discover-videos-maquete.html`), e chega à frente já em vídeo. `aoVer` recebe o que o nativo viu: se
 * o vídeo da própria música é uma imagem parada, ou traz a capa por cima, tenta-se o do par, uma vez.
 */
export function useVideoDoCartao(faixa: Track | null, aVista: boolean, naFrente: boolean, calada: boolean) {
  const videoId = faixa?.source === 'youtube' ? faixa.sourceId : null;
  const duracaoS = faixa?.durationSeconds;
  const minha = useRefrao((s) => !!videoId && s.faixa?.sourceId === videoId);
  const ate = useRefrao((s) => (videoId && s.faixa?.sourceId === videoId ? s.ate : null));
  const doSom = useRefrao((s) => (videoId && s.faixa?.sourceId === videoId ? s.inicioS : null));
  const preparada = usePreparada((s) => !!videoId && s.faixa?.sourceId === videoId);
  const [ponto, setPonto] = useState<{ de: string; s: number } | null>(null);
  const [lido, setLido] = useState<(VideoclipeAchado & { de: string }) | null>(null);
  const [visto, setVisto] = useState<string | null>(null);
  const [parada, setParada] = useState<string | null>(null);
  // O cartão que sai leva o vídeo com ele (25/12): a pré-escuta passa para o seguinte ao largar o dedo, e
  // a capa voltava e o nome saltava a meio da passagem. Se afinal ficar à frente, volta à capa. Calado
  // com um toque, volta logo.
  const aSair = useRef<{ de: string; comecou: number } | null>(null);
  if (minha && ate != null && videoId) aSair.current = { de: videoId, comecou: ate - PRE_ESCUTA_S * 1000 };
  const [, setLargou] = useState(0);
  const segura = !minha && naFrente && !calada && !!videoId && aSair.current?.de === videoId;
  useEffect(() => {
    if (!segura) return;
    const t = setTimeout(() => { aSair.current = null; setLargou((v) => v + 1); }, SAIR_COM_O_VIDEO_MS);
    return () => clearTimeout(t);
  }, [segura]);
  useEffect(() => { if (!naFrente || !aVista) aSair.current = null; }, [naFrente, aVista]);
  // À frente e sem som (uma música inteira a tocar) não fica um vídeo parado: fica a capa.
  const quer = TEM_PANO_NO_CARTAO && aVista && !!videoId && (minha || segura || (preparada && !naFrente));
  // O ponto do refrão já está sabido (a preparada pediu-o): isto só o lê.
  useEffect(() => {
    if (!quer || !videoId) return;
    let vivo = true;
    void pontoDoRefrao(videoId, duracaoS).then((s) => { if (vivo) setPonto({ de: videoId, s }); }).catch(() => {});
    return () => { vivo = false; };
  }, [quer, videoId, duracaoS]);
  const inicioS = doSom ?? (ponto && ponto.de === videoId ? ponto.s : null);
  const procura = quer && inicioS != null;
  const soOPar = !!videoId && parada === videoId;
  useEffect(() => {
    if (!procura || !videoId) return;
    let vivo = true;
    void (async () => {
      if (useConnectivity.getState().dadosMoveis && (await getAudioQuality()) === 'saver') { anotarVideoclipe(videoId, 'data saver'); return; }
      const achado = await videoDaPreEscuta(videoId, inicioS!, soOPar);
      if (vivo && achado) setLido({ de: videoId, ...achado });
    })().catch((e) => anotarVideoclipe(videoId, `lookup failed: ${e?.message ?? e}`));
    return () => { vivo = false; };
  }, [procura, videoId, inicioS, soOPar]);
  const achado = lido && lido.de === videoId && (!soOPar || lido.doPar) ? lido : null;
  const comecou = ate != null ? ate - PRE_ESCUTA_S * 1000 : segura ? aSair.current!.comecou : 0;
  const video = useMemo<VideoDoCartao | null>(
    () => (procura && achado ? { url: achado.url, inicioS: achado.inicioS, comecou, doPar: achado.doPar } : null),
    [procura, achado, comecou],
  );
  const url = video?.url ?? null;
  // Um vídeo que se largou volta a provar-se: até lá, a capa pequena não aparece ao lado da grande.
  useEffect(() => { if (!url) setVisto(null); }, [url]);
  const qual = video?.doPar ? 'pair' : 'own';
  // Fica até o nativo dizer o que viu: um vídeo que nunca dá imagem fica com esta linha no relatório.
  useEffect(() => { if (url && videoId) anotarVideoclipe(videoId, `${qual} waiting for the picture`); }, [url, videoId, qual]);
  const aoVer = (mexe: boolean, porque?: string) => {
    if (!videoId || !video) return;
    // Quando apareceu, para o relatório dizer se a preparação chega a tempo.
    const quando = comecou ? `at ${Math.max(0, (Date.now() - comecou) / 1000).toFixed(1)} s` : 'ready before the sound';
    anotarVideoclipe(videoId, `${qual} ${mexe ? `shown, ${quando}` : porque ?? 'still image'}`);
    setVisto(mexe ? video.url : null);
    // Tarde de mais, ou o iOS sem vídeos automáticos: o do par dava no mesmo, e são dois pedidos.
    if (!mexe && !video.doPar && porque !== 'too late' && porque !== 'autoplay is off in iOS') setParada(videoId);
  };
  return { video, aVerVideo: !!video && visto === video.url, aoVer };
}

export function PanoDoCartao({ capa, cores, corte, corpoEm, largura, altura, topo, caminho, aMexer, ativo, video, aoVerVideo, aoFalhar }: {
  capa: string; cores: PaletaDaSala | null; corte: number;
  /** Onde começa o nome, em pontos do cartão. `null` enquanto não se mediu. */
  corpoEm: number | null;
  largura: number; altura: number; topo: number; caminho: number;
  aMexer: boolean; ativo: boolean;
  video: VideoDoCartao | null;
  /** O videoclipe apareceu (`true`), ou não é um videoclipe. */
  aoVerVideo: (mexe: boolean, porque?: string) => void;
  aoFalhar: () => void;
}) {
  const uris = useMemo(() => [capa], [capa]);
  const lida = useImagens(uris);
  const [demorou, setDemorou] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDemorou(true), ESPERA_DAS_CORES_MS); return () => clearTimeout(t); }, []);
  const paraONativo = useMemo(() => coresDoPano(cores), [cores]);
  if (!PanoDoCartaoNativo || corpoEm == null) return null;
  const bainha = Math.min(BAINHA_ATE, ((corpoEm - ACIMA_DO_NOME) * LARGURA_DO_PANO) / largura);
  return (
    <PanoDoCartaoNativo pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      cores={paraONativo} foto={cores || demorou ? idDa(lida?.refs[0] ?? null) : null} corte={corte} bainha={bainha}
      repouso={topo + altura / 2} caminho={caminho} aMexer={aMexer} ativo={ativo}
      video={video?.url ?? null} videoInicio={video?.inicioS ?? 0} videoComecou={video?.comecou ?? 0} videoCorte={video?.doPar ? 0 : corte}
      onVideo={(e) => aoVerVideo(e.nativeEvent.mexe, e.nativeEvent.porque)} onFalhou={aoFalhar} style={StyleSheet.absoluteFill} />
  );
}
