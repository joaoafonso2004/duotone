import { Image, type ImageRef } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PANO_QUE_SE_EDITA, PanoNativo, SeguidorDoPano } from '../../modules/duotone-pano';
import type { SocialProfile } from '../api/profiles';
import { registar } from '../lib/eventos';
import { coresDoPano, linhaDoPano, lugaresDoPano, type LugaresDoPano, type MedidaDoPano } from '../lib/panoDoPerfil';
import { registarNaAbertura } from '../lib/playbackDiagnostics';
import { profileImageCacheKey } from '../lib/profileMedia';
import { pedirFluidez } from '../state/fluidez';
import { BOTAO_DE_VIDRO, CaraDoPerfil, ESPACO_ENTRE_BOTOES, LADO_DA_CARA } from './ProfileHero';
import type { CoresDaSedaDoPerfil } from './SedaDoPerfil';
import { colors, SOCIAL_GUTTER } from './socialTokens';

/** Este binário tem o pano. Sem ele, o perfil fica com a capa de antes (`CapaDoPerfil`). */
export const TEM_PANO = !!PanoNativo && !!SeguidorDoPano;

/** Quanto se espera pela fotografia antes de desenrolar o pano liso. Se ela chegar depois, enrola e troca. */
const ESPERA_DA_FOTO_MS = 5000;

export function useLugaresDoPano({ voltar }: { voltar: boolean }): LugaresDoPano {
  const { width } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  return useMemo(() => lugaresDoPano({
    largura: width, topo: top, voltar, margem: SOCIAL_GUTTER, botao: BOTAO_DE_VIDRO, espaco: ESPACO_ENTRE_BOTOES, caraLado: LADO_DA_CARA,
  }), [width, top, voltar]);
}

/** O que rola por baixo do pano. É por aqui que o nativo acha o scroll da página. */
export function ConteudoDoPano({ grupo, children }: { grupo: string; children: React.ReactNode }) {
  if (!SeguidorDoPano) return <>{children}</>;
  return <SeguidorDoPano grupo={grupo} papel="conteudo">{children}</SeguidorDoPano>;
}

/** Uma fotografia acabada de escolher pode ter 50 megapíxeis: para a ver chega isto. A que se grava sai do original. */
const LADO_DA_ESCOLHIDA = 2400;

/**
 * A fotografia, já descodificada e da cache do expo-image: o nativo recebe-a por referência e não
 * descarrega nada. Um link renovado é a mesma fotografia (`profileImageCacheKey`).
 */
export function useFotoDoPano(uri: string | null): { foto: ImageRef | null; de: string | null; semFoto: boolean } {
  const [lida, setLida] = useState<{ foto: ImageRef; de: string } | null>(null);
  const [semFoto, setSemFoto] = useState(false);
  const chave = uri ? profileImageCacheKey(uri) : null;
  useEffect(() => {
    let vivo = true;
    const prazo = setTimeout(() => { if (vivo) setSemFoto(true); }, ESPERA_DA_FOTO_MS);
    if (uri) {
      void Image.loadAsync({ uri, cacheKey: chave ?? undefined }, uri.startsWith('file:') ? { maxWidth: LADO_DA_ESCOLHIDA, maxHeight: LADO_DA_ESCOLHIDA } : undefined)
        .then((r) => { if (vivo) { setLida({ foto: r, de: uri }); setSemFoto(false); } })
        .catch(() => { if (vivo) setSemFoto(true); })
        .finally(() => clearTimeout(prazo));
    }
    return () => { vivo = false; clearTimeout(prazo); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return { foto: lida?.foto ?? null, de: lida?.de ?? null, semFoto };
}

/** Quantas medições vão por arranque: chega para saber se anda a 60. */
const MEDIDAS_POR_SESSAO = 3;
let medidasMandadas = 0;

/**
 * O perfil em tecido do iPhone (22/12, o João: "Adorei esse perfil, agora sim estamos a falar, aplica
 * isso"; `docs/perfil-tecido-maquete.html`). A fotografia de fundo é um pano, e a fita de seda por
 * baixo é o avesso dele: ao rolar enrola-se com o dedo e fica presa em cima, com a cara e o nome; ao
 * puxar para baixo desenrola-se e vê-se a fotografia toda.
 *
 * Fica por CIMA do scroll e não apanha toques. O que mexe é todo do nativo (`modules/duotone-pano`),
 * no fotograma do scroll: aqui só se dizem as medidas, a fotografia e as cores.
 */
export function PanoDoPerfil({ grupo, lugares, perfil, capa, cores, ativo, aDireita, aAtualizar, aoFalhar }: {
  grupo: string; lugares: LugaresDoPano; perfil: SocialProfile; capa: string | null; cores: CoresDaSedaDoPerfil; ativo: boolean;
  /** Quantos botões há à direita, para o nome não lhes passar por cima. */
  aDireita: number;
  aAtualizar: boolean;
  /** Este iPhone não o consegue desenhar. */
  aoFalhar: () => void;
}) {
  const { foto, semFoto } = useFotoDoPano(capa);
  const paraONativo = useMemo(() => coresDoPano(cores), [cores]);
  const { fim, caraX, caraY, caraLado, barraX, barraY, barraLado } = lugares;
  const medidas = useMemo(() => ({ fim, caraX, caraY, caraLado, barraX, barraY, barraLado }), [fim, caraX, caraY, caraLado, barraX, barraY, barraLado]);
  if (!PanoNativo || !SeguidorDoPano) return null;
  const Seguidor = SeguidorDoPano;
  const aoMedir = (m: MedidaDoPano) => {
    registarNaAbertura(linhaDoPano(m));
    if (medidasMandadas >= MEDIDAS_POR_SESSAO) return;
    medidasMandadas++;
    registar('perfil_em_tecido', { fotogramas: m.fotogramas, falhados: m.falhados, hz: m.hz, gpuMs: m.gpuMs, escala: m.escala });
  };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <PanoNativo grupo={grupo} medidas={medidas} cores={paraONativo} foto={(foto as unknown as { __expo_shared_object_id__?: number } | null)?.__expo_shared_object_id__ ?? null}
        semFoto={semFoto} ativo={ativo} onFalhou={aoFalhar} onMedida={(e) => aoMedir(e.nativeEvent)}
        style={[estilos.topo, { height: lugares.altura }]} />
      {/* As horas e os botões leem-se sobre qualquer fotografia, e sobre a seda. */}
      <LinearGradient colors={['rgba(4,4,6,0.42)', 'rgba(4,4,6,0.26)', 'rgba(4,4,6,0)']} locations={[0, 0.5, 1]} style={[estilos.topo, { height: lugares.fim + 8 }]} />
      <Seguidor grupo={grupo} papel="cara" style={[estilos.cara, { width: caraLado, height: caraLado }]}>
        <CaraDoPerfil perfil={perfil} aVoltaDoSelo={(selo) => <Seguidor grupo={grupo} papel="selo" style={StyleSheet.absoluteFill}>{selo}</Seguidor>} />
      </Seguidor>
      <Seguidor grupo={grupo} papel="nome" style={[estilos.nome, { top: lugares.centro - 12, left: lugares.nomeX, right: SOCIAL_GUTTER + aDireita * (BOTAO_DE_VIDRO + ESPACO_ENTRE_BOTOES) }]}>
        <Text numberOfLines={1} style={estilos.nomeTexto}>{perfil.profile.name}</Text>
      </Seguidor>
      <AAtualizar visivel={aAtualizar} topo={lugares.centro - 10} />
    </View>
  );
}

/** Este binário deixa editar a capa no próprio tecido. Sem isso, o Edit profile mostra-a parada. */
export const TEM_PANO_PARA_EDITAR = TEM_PANO && PANO_QUE_SE_EDITA;

/** O mesmo tecido no Edit profile (`ProfileEditor`): já desenrolado, com o recorte, e puxado para se ajustar a capa. */
export function PanoParaEditar({ grupo, lugares, foto, recorte, puxado, cores, aoFalhar }: {
  grupo: string; lugares: LugaresDoPano; foto: ImageRef | null; recorte: readonly number[] | null; puxado: number; cores: CoresDaSedaDoPerfil; aoFalhar: () => void;
}) {
  const paraONativo = useMemo(() => coresDoPano(cores), [cores]);
  const { fim, caraX, caraY, caraLado, barraX, barraY, barraLado } = lugares;
  const medidas = useMemo(() => ({ fim, caraX, caraY, caraLado, barraX, barraY, barraLado }), [fim, caraX, caraY, caraLado, barraX, barraY, barraLado]);
  if (!PanoNativo) return null;
  return <>
    <PanoNativo grupo={grupo} medidas={medidas} cores={paraONativo} foto={(foto as unknown as { __expo_shared_object_id__?: number } | null)?.__expo_shared_object_id__ ?? null}
      aberto ativo recorte={recorte} puxado={puxado} onFalhou={aoFalhar} style={[estilos.topo, { height: lugares.altura }]} />
    <LinearGradient colors={['rgba(4,4,6,0.42)', 'rgba(4,4,6,0.26)', 'rgba(4,4,6,0)']} locations={[0, 0.5, 1]} style={[estilos.topo, { height: lugares.fim + 8 }]} />
  </>;
}

/** A cara do Edit profile: segue o tecido como a do perfil. Sem ele, quem a leva é o scroll (`semPano`). */
export function CaraNoPano({ grupo, lugares, semPano, children }: {
  grupo: string; lugares: LugaresDoPano; semPano: Animated.Value | null; children: React.ReactNode;
}) {
  const lado = { width: lugares.caraLado, height: lugares.caraLado };
  const y = useMemo(() => (semPano ? Animated.multiply(semPano, -1) : 0), [semPano]);
  if (semPano || !SeguidorDoPano) {
    return <Animated.View pointerEvents="none" style={[estilos.cara, lado, { left: lugares.caraX, top: lugares.caraY, transform: [{ translateY: y }] }]}>{children}</Animated.View>;
  }
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}><SeguidorDoPano grupo={grupo} papel="cara" style={[estilos.cara, lado]}>{children}</SeguidorDoPano></View>;
}

/** A roda do puxar para atualizar: a do sistema desenha-se no topo do scroll, e o pano tapa-a. */
function AAtualizar({ visivel, topo }: { visivel: boolean; topo: number }) {
  const luz = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    pedirFluidez(300);
    Animated.timing(luz, { toValue: visivel ? 1 : 0, duration: 200, useNativeDriver: true }).start();
  }, [visivel, luz]);
  return <Animated.View style={[estilos.roda, { top: topo, opacity: luz }]}><ActivityIndicator animating={visivel} color={colors.text} /></Animated.View>;
}

const estilos = StyleSheet.create({
  topo: { position: 'absolute', left: 0, right: 0, top: 0 },
  // O nativo leva-a ao sítio: a caixa fica no canto.
  cara: { position: 'absolute', left: 0, top: 0 },
  nome: { position: 'absolute', height: 24, justifyContent: 'center' },
  nomeTexto: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text, textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 },
  roda: { position: 'absolute', left: 0, right: 0, height: 20, alignItems: 'center', justifyContent: 'center' },
});
