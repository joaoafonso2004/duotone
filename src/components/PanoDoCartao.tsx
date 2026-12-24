import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import { PANO_NO_DISCOVER, PanoDoCartaoNativo } from '../../modules/duotone-pano';
import { coresDoPano } from '../lib/panoDoPerfil';
import { getAudioQuality } from '../lib/prefs';
import { PRE_ESCUTA_S } from '../lib/refrao';
import type { PaletaDaSala } from '../lib/salaDoPalco';
import { anotarVideoclipe } from '../lib/videoclipeDaMusica';
import { useConnectivity } from '../state/connectivity';
import { idDa, useImagens } from './PanoDaPagina';
import { videoDaPreEscuta, type VideoclipeAchado } from './PreEscutaDoRefrao';

/**
 * O cartão do Discover em pano (24/12, o João escolheu a C de `docs/discover-seda-maquete.html`): a capa é
 * o tecido do perfil, o fundo dobra-se para cima e o avesso, em seda com as cores dela, é onde ficam o
 * nome e os botões. Com a pré-escuta a soar, a capa passa ao videoclipe; quando não há, fica ela.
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
/** O que se espera pelas cores antes de mostrar o tecido sem elas. */
const ESPERA_DAS_CORES_MS = 1500;

export type VideoDoCartao = { url: string; inicioS: number; comecou: number; /** É o videoclipe do par: as barras da capa não são as dele. */ doPar: boolean };

/**
 * O videoclipe da música que está a soar, ou `null`. Com o Data saver em dados móveis, nunca. Procura-se
 * assim que se sabe o refrão, antes de haver som. `aoVer` recebe o que o nativo viu: se o vídeo da própria
 * música é uma imagem parada, tenta-se o videoclipe do par, uma vez.
 */
export function useVideoDoCartao(videoId: string | null, inicioS: number | null, ate: number | null, aVista: boolean) {
  const [lido, setLido] = useState<(VideoclipeAchado & { de: string }) | null>(null);
  const [visto, setVisto] = useState<string | null>(null);
  const [parada, setParada] = useState<string | null>(null);
  const procura = TEM_PANO_NO_CARTAO && aVista && !!videoId && inicioS != null;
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
  const video = useMemo<VideoDoCartao | null>(
    () => (procura && ate != null && achado
      ? { url: achado.url, inicioS: achado.inicioS, comecou: ate - PRE_ESCUTA_S * 1000, doPar: achado.doPar } : null),
    [procura, achado, ate],
  );
  // Fica até o nativo dizer o que viu: um vídeo que nunca dá imagem fica com esta linha no relatório.
  useEffect(() => { if (video && videoId) anotarVideoclipe(videoId, `${video.doPar ? 'pair' : 'own'} waiting for the picture`); }, [video, videoId]);
  const aoVer = (mexe: boolean, porque?: string) => {
    if (!videoId || !video) return;
    anotarVideoclipe(videoId, `${video.doPar ? 'pair' : 'own'} ${mexe ? 'shown' : porque ?? 'still image'}`);
    setVisto(mexe ? video.url : null);
    if (!mexe && !video.doPar) setParada(videoId);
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
