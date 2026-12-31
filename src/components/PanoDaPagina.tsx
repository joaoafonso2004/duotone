import { Image, type ImageRef } from 'expo-image';
import { LinearGradient } from './LinearGradient';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PANO_NA_APP, PanoNativo, SeguidorDoPano } from '../../modules/duotone-pano';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { lerCelulasDaCapa, lerCelulasFinas } from '../lib/celulasDaCapa';
import { imagemPequenaDoVideo, videoDaImagem } from '../lib/fotoDoArtista';
import { coresDoPano, linhaDoPano, lugaresDaPagina, RACIO_NO_PANO, type LugaresDaPagina } from '../lib/panoDoPerfil';
import { registarNaAbertura } from '../lib/playbackDiagnostics';
import { recorteEmPartes } from '../lib/profileImageCrop';
import type { PaletaDaSala } from '../lib/salaDoPalco';
import { coresDaFoto } from '../lib/seda';
import { pedirFluidez } from '../state/fluidez';
import { colors } from '../theme';
import { useCapaNoAr } from './PaginaDoQuadrado';
import { capaParaDesenhar } from '../lib/capaLocal';

/**
 * O topo do artista e das playlists em seda (23/12, o João, com `docs/seda-na-app-maquete.html`: "no
 * artista faz o A", "O da playlist no A consegues fazer que a capa seja coberta pela seda?"). É o
 * tecido do perfil (`modules/duotone-pano`): no artista a frente é a fotografia; numa playlist é seda,
 * com a capa impressa. Ao rolar, a dobra sobe e o avesso cobre-as, até ficar a barra de cima.
 *
 * Como no perfil, fica por CIMA do scroll sem apanhar toques, e o que mexe é do nativo. Um binário
 * sem isto fica com os topos de antes (`TEM_PANO_NA_PAGINA`).
 */
export const TEM_PANO_NA_PAGINA = PANO_NA_APP && !!PanoNativo && !!SeguidorDoPano;

export function useLugaresDaPagina(): LugaresDaPagina {
  const { width } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  return useMemo(() => lugaresDaPagina(width, top), [width, top]);
}

/** Uma marca no conteúdo da página: é por ela que o nativo acha o scroll. Não ocupa lugar. */
export function MarcaDoPano({ grupo }: { grupo: string }) {
  if (!SeguidorDoPano) return null;
  return <SeguidorDoPano grupo={grupo} papel="conteudo" pointerEvents="none" style={estilos.marca} />;
}

export const idDa = (r: ImageRef | null) => (r as unknown as { __expo_shared_object_id__?: number } | null)?.__expo_shared_object_id__ ?? null;
/** O que se espera por uma imagem antes de desenrolar o tecido sem ela. */
const ESPERA_MS = 5000;

const doTecido = new Map<string, PaletaDaSala>();
/** As cores do tecido, da fotografia ou das capas. `null` enquanto não se sabem. */
export function useCoresDoTecido(uris: readonly string[]): PaletaDaSala | null {
  const chave = uris.join('\n');
  const [, avisar] = useState(0);
  useEffect(() => {
    if (!chave || doTecido.has(chave)) return;
    let vivo = true;
    const lista = chave.split('\n');
    void Promise.all(lista.map((u) => (lista.length > 1 ? lerCelulasDaCapa(u) : lerCelulasFinas(u)).catch(() => null))).then((todas) => {
      const celulas = todas.flatMap((c) => c ?? []);
      if (!celulas.length) return;
      if (doTecido.size >= 80) doTecido.delete(doTecido.keys().next().value!);
      doTecido.set(chave, coresDaFoto(celulas));
      if (vivo) avisar((n) => n + 1);
    });
    return () => { vivo = false; };
  }, [chave]);
  return doTecido.get(chave) ?? null;
}

/** As imagens já descodificadas, da cache do expo-image. A de um vídeo sem versão grande cai na pequena. */
/** Uma imagem lida, para o nativo a desenhar. `null` se não há maneira. */
export function lerImagem(uri: string): Promise<ImageRef | null> {
  return Image.loadAsync({ uri: capaParaDesenhar(uri) ?? uri }).catch(() => {
    const video = videoDaImagem(uri);
    return video ? Image.loadAsync({ uri: imagemPequenaDoVideo(video) }).catch(() => null) : null;
  });
}

export function useImagens(uris: readonly string[]): { refs: ImageRef[]; de: string } | null {
  const chave = uris.join('\n');
  const [lidas, setLidas] = useState<{ refs: ImageRef[]; de: string } | null>(null);
  useEffect(() => {
    if (!chave) return;
    let vivo = true;
    void Promise.all(chave.split('\n').map(lerImagem)).then((todas) => {
      const refs = todas.filter((r): r is ImageRef => !!r);
      if (vivo && refs.length) setLidas({ refs, de: chave });
    });
    return () => { vivo = false; };
  }, [chave]);
  return lidas;
}

type Comum = {
  grupo: string; lugares: LugaresDaPagina; ativo: boolean;
  /** Quanto desenrola (positivo) ou se enrola até à barra (`ENROLADO`). */
  puxado?: number;
  aAtualizar?: boolean;
  /** O tecido já desenrolou: o que está por trás dele pode sair. */
  aoAbrir?: () => void;
  aoFalhar: () => void;
};
/** O que o tecido leva a desenrolar (`TemposDoPano`), com folga para a imagem ir para a placa gráfica. */
const DESENROLAR_MS = 1700;

/** O artista. `foto: null` com `decidida`: não tem nenhuma, e o tecido é liso. */
export function PanoDoArtista({ foto, decidida, ...resto }: Comum & {
  foto: { url: string; e: { x: number; y: number; z: number } | null } | null;
  /** Já se sabe qual é a fotografia: antes disso não se lhe dá nenhuma, para não trocar de imagem à vista. */
  decidida: boolean;
}) {
  const uris = useMemo(() => (foto && decidida ? [foto.url] : []), [foto?.url, decidida]);
  const lida = useImagens(uris);
  const cores = useCoresDoTecido(uris);
  const imagem = lida?.refs[0] ?? null;
  // O recorte é o da imagem que o nativo tem: com outra a caminho, espera por ela.
  const ultimo = useRef<[number, number, number, number]>([0.5, 0.5, 1, 1]);
  const { x, y, z } = foto?.e ?? { x: 0.5, y: 0, z: 1 };
  const recorte = useMemo(() => {
    if (imagem && lida?.de === foto?.url) ultimo.current = recorteEmPartes(imagem.width, imagem.height, RACIO_NO_PANO, x, y, z);
    return ultimo.current;
  }, [imagem, lida?.de, foto?.url, x, y, z]);
  return <Pano {...resto} foto={idDa(imagem)} recorte={recorte} capas={decidida && !foto ? NENHUMA : null} semNada={decidida && !foto} cores={cores} />;
}

/** A playlist: a capa (ou o mosaico das quatro) impressa na seda. */
export function PanoDaPlaylist({ capas, ...resto }: Comum & { capas: readonly string[] }) {
  const uris = useMemo(() => {
    const boas = capas.map(capaParaLista).filter((u): u is string => !!u);
    return boas.length >= 4 ? boas.slice(0, 4) : boas.slice(0, 1);
  }, [capas]);
  const lidas = useImagens(uris);
  const cores = useCoresDoTecido(uris);
  const ids = useMemo(() => (lidas ? lidas.refs.map(idDa).filter((i): i is number => i !== null) : null), [lidas]);
  return <Pano {...resto} foto={null} recorte={null} capas={uris.length ? ids : NENHUMA} semNada={!uris.length} cores={cores} />;
}
const NENHUMA: number[] = [];

function Pano({ grupo, lugares, ativo, puxado = 0, aAtualizar = false, aoAbrir, aoFalhar, foto, recorte, capas, semNada, cores }: Comum & {
  foto: number | null; recorte: readonly number[] | null; capas: number[] | null; semNada: boolean; cores: PaletaDaSala | null;
}) {
  const noAr = useCapaNoAr();
  const luz = useRef(new Animated.Value(noAr ? 0 : 1)).current;
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; if (!noAr) return; }
    pedirFluidez(320);
    Animated.timing(luz, { toValue: noAr ? 0 : 1, duration: noAr ? 110 : 240, useNativeDriver: true }).start();
  }, [noAr, luz]);
  const [demorou, setDemorou] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDemorou(true), ESPERA_MS); return () => clearTimeout(t); }, []);
  const aDesenrolar = ativo && !noAr && (foto !== null || !!capas?.length || semNada || demorou);
  const aoAbrirRef = useRef(aoAbrir);
  aoAbrirRef.current = aoAbrir;
  useEffect(() => {
    if (!aDesenrolar) return;
    const t = setTimeout(() => aoAbrirRef.current?.(), DESENROLAR_MS);
    return () => clearTimeout(t);
  }, [aDesenrolar]);
  const paraONativo = useMemo(() => coresDoPano(cores), [cores]);
  if (!PanoNativo) return null;
  const doTopo = { height: lugares.medidas.fim + 8 };
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { opacity: luz }]}>
      <PanoNativo grupo={grupo} medidas={lugares.medidas} cores={paraONativo} foto={foto} capas={capas} recorte={recorte} viva puxado={puxado}
        semFoto={semNada || demorou} ativo={ativo && !noAr} onFalhou={aoFalhar} onMedida={(e) => registarNaAbertura(linhaDoPano(e.nativeEvent))}
        style={[estilos.topo, { height: lugares.altura }]} />
      {/* As horas e os botões leem-se sobre qualquer fotografia, e sobre a seda. */}
      <LinearGradient colors={['rgba(4,4,6,0.42)', 'rgba(4,4,6,0.26)', 'rgba(4,4,6,0)']} locations={[0, 0.5, 1]} style={[estilos.topo, doTopo]} />
      {/* A roda do puxar para atualizar: a do sistema fica por trás do tecido. */}
      {aAtualizar ? <View style={[estilos.roda, { top: lugares.medidas.fim - 41 }]}><ActivityIndicator color={colors.text} /></View> : null}
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  topo: { position: 'absolute', left: 0, right: 0, top: 0 },
  marca: { position: 'absolute', left: 0, top: 0, width: 1, height: 1 },
  roda: { position: 'absolute', left: 0, right: 0, height: 20, alignItems: 'center', justifyContent: 'center' },
});
