import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, type ImageRef } from 'expo-image';
import { LinearGradient } from './LinearGradient';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, Modal, Pressable, StyleSheet, type ScrollView, Text, TextInput, useWindowDimensions, View, type TextInputProps } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEditorDoPerfil, type PropsDoEditor } from '../hooks/useEditorDoPerfil';
import { useGestoDoRecorte } from '../hooks/useGestoDoRecorte';
import { useNotificationOverlay } from '../hooks/useNotificationOverlay';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { avisarErro, avisarInfo } from '../lib/avisoDeRemocao';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { hapticSelection } from '../lib/haptics';
import { larguraDaCapaPuxada, puxarParaAjustar } from '../lib/panoDoPerfil';
import type { SelectedProfileImage } from '../lib/profileImage';
import { RACIO_DA_CAPA, RACIO_DO_AVATAR, recorteEmPartes, ZOOM_MINIMO } from '../lib/profileImageCrop';
import { useProfileMedia, type ProfileMediaKind } from '../lib/profileMedia';
import { pedirFluidez } from '../state/fluidez';
import type { Playlist } from '../types';
import { Interruptor } from './Interruptor';
import { ArtworkCollage } from './ArtworkCollage';
import { BarraDoZoom } from './BarraDoZoom';
import { BolaDeVidro } from './BotoesDeVidro';
import { DentroDeUmModal, useModalDoRNAberto } from './dentroDeUmModal';
import { EscolherMusicaDoPerfil } from './EscolherMusicaDoPerfil';
import { FriendAvatar } from './FriendAvatar';
import { AroDeMetal } from './AroDeMetal';
import { CaraNoPano, ConteudoDoPano, PanoParaEditar, TEM_PANO_PARA_EDITAR, useFotoDoPano, useLugaresDoPano } from './PanoDoPerfil';
import { BotaoDeSeda, CorteDeSeda } from './Seda';
import { useSedaDoPerfil } from './SedaDoPerfil';
import { colors, SOCIAL_GUTTER } from './socialTokens';

const MOLA = Easing.bezier(0.22, 1, 0.36, 1);
/** O painel de ajustar, sem a área segura de baixo. */
const PAINEL = 256;
/** A cara desenha-se ao dobro e mostra-se a metade: ao crescer para se ajustar, não fica desfocada. */
const DOBRO = 2;
const DESTAQUES = 3;

/** A imagem inteira posta por trás de uma caixa, de modo a ver-se só o recorte. */
function ImagemRecortada({ foto, partes, largura, altura }: { foto: ImageRef; partes: readonly number[]; largura: number; altura: number }) {
  const w = largura / partes[2]!, h = altura / partes[3]!;
  return <Image source={foto} contentFit="fill" transition={180} style={{ position: 'absolute', width: w, height: h, left: -(partes[0]! - partes[2]! / 2) * w, top: -(partes[1]! - partes[3]! / 2) * h }} />;
}

/** O recorte da imagem que se VÊ: enquanto a nova carrega, fica o da que lá está, e não o dela numa fotografia que não é a sua. */
function usePartes(imagem: SelectedProfileImage | null, de: string | null, racio: number, x: number, y: number, zoom: number): readonly number[] | null {
  const ultimas = useRef<readonly number[] | null>(null);
  const novas = useMemo(() => (imagem ? recorteEmPartes(imagem.width, imagem.height, racio, x, y, zoom) : null), [imagem, racio, x, y, zoom]);
  if (novas && imagem?.uri === de) ultimas.current = novas;
  return ultimas.current;
}

/** Um campo sem caixa: a risca por baixo acende-se enquanto se escreve. */
function Campo({ largura, aoFocar, ...props }: TextInputProps & { largura: number; aoFocar?: (focado: boolean) => void }) {
  const luz = useRef(new Animated.Value(0)).current;
  const ir = (focado: boolean) => {
    pedirFluidez(500);
    Animated.timing(luz, { toValue: focado ? 1 : 0, duration: 420, easing: MOLA, useNativeDriver: true }).start();
    aoFocar?.(focado);
  };
  return <>
    <TextInput {...props} placeholderTextColor={colors.textTertiary} selectionColor={colors.text} onFocus={() => ir(true)} onBlur={() => ir(false)} />
    <View style={estilos.risca}><Animated.View style={[estilos.riscaAcesa, { transform: [{ translateX: luz.interpolate({ inputRange: [0, 1], outputRange: [-largura, 0] }) }] }]} /></View>
  </>;
}

/** O círculo de uma playlist: vazio, ou com o lugar dela nos destaques. O número fica até se apagar. */
function Destaque({ lugar, desligado, nome, onPress }: { lugar: number; desligado: boolean; nome: string; onPress: () => void }) {
  const luz = useRef(new Animated.Value(lugar ? 1 : 0)).current;
  const ultimo = useRef(lugar);
  if (lugar) ultimo.current = lugar;
  useEffect(() => {
    pedirFluidez(300);
    Animated.timing(luz, { toValue: lugar ? 1 : 0, duration: 200, useNativeDriver: true }).start();
  }, [!!lugar, luz]);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Feature ${nome}`} accessibilityState={{ selected: !!lugar, disabled: desligado }} disabled={desligado} onPress={onPress} hitSlop={8}
      style={[estilos.destaque, desligado && { opacity: 0.35 }]}>
      <View style={estilos.aro} />
      <Animated.View style={[estilos.cheio, { opacity: luz, transform: [{ scale: luz.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }]}>
        <Text style={estilos.numero}>{ultimo.current || ''}</Text>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Editar o perfil do iPhone, no próprio perfil (22/12, o João escolheu a A de
 * `docs/editar-perfil-maquete.html`): a página é a mesma, com a capa em tecido e a cara no sítio, e o
 * nome, a bio, a música e as playlists editam-se onde estão. Tocar na capa desenrola a seda e deixa
 * arrastar a fotografia inteira; tocar na cara traz-a para o meio. O que se vê é o que se grava.
 *
 * As playlists são uma lista só: o círculo destaca (1, 2, 3) e o interruptor mostra.
 *
 * Os toques da capa e da cara são de peças invisíveis no conteúdo que rola: o tecido desenha-se por
 * cima do scroll e não apanha nada. Sem o módulo nativo, a capa é uma imagem parada.
 */
export function ProfileEditor(props: PropsDoEditor) {
  const { width, height } = useWindowDimensions();
  const safe = useSafeAreaInsets();
  const calmo = useReducedMotion();
  const [visivel, setVisivel] = useState(true);
  const ed = useEditorDoPerfil({ ...props, onClose: () => setVisivel(false) });
  const { featured, setFeatured, stage, visiveis, destacadas } = ed;
  const lugares = useLugaresDoPano({ voltar: true });
  const grupo = useId();
  const [falhou, setFalhou] = useState(false);
  const comPano = TEM_PANO_PARA_EDITAR && !falhou;
  const k = width / 440, campo = width - SOCIAL_GUTTER * 2;
  const painel = PAINEL + Math.max(safe.bottom, 16);

  // --- Fechar: a página apaga-se, e só depois o perfil a desmonta.
  useModalDoRNAberto(visivel);
  const avisoSaiu = useNotificationOverlay(visivel, () => setVisivel(false));
  const fechou = useRef(false);
  const aoSair = useCallback(() => {
    avisoSaiu();
    if (fechou.current) return;
    fechou.current = true;
    props.onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.onClose]);
  useEffect(() => {
    if (visivel) return;
    const recurso = setTimeout(aoSair, 700);
    return () => clearTimeout(recurso);
  }, [visivel, aoSair]);
  const fechar = () => { if (!stage) setVisivel(false); };
  useEffect(() => { if (ed.error) avisarErro(ed.error); }, [ed.error]);

  // --- As fotografias: a escolhida, ou a que já lá estava.
  const avatarGravado = useProfileMedia(ed.value.avatar_path ? `storage:${ed.value.avatar_path}` : null, 'avatar');
  const uriDaCapa = ed.cover?.uri ?? ed.coverUrl, uriDaCara = ed.avatar?.uri ?? avatarGravado;
  const capa = useFotoDoPano(uriDaCapa), cara = useFotoDoPano(uriDaCara);
  const seda = useSedaDoPerfil(uriDaCapa);
  const partesDaCapa = usePartes(ed.cover, capa.de, RACIO_DA_CAPA, ed.coverX, ed.coverY, ed.coverZoom);
  const partesDaCara = usePartes(ed.avatar, cara.de, RACIO_DO_AVATAR, ed.avatarX, ed.avatarY, ed.avatarZoom);

  // --- Ajustar uma delas
  // O Modal acende por opacidade: o vidro do fechar forma-se quando ele acabou de entrar.
  const [mostrado, setMostrado] = useState(false);
  const [modo, setModo] = useState<ProfileMediaKind | null>(null);
  const ultimoModo = useRef<ProfileMediaKind>('cover');
  if (modo) ultimoModo.current = modo;
  const naCapa = useRef(new Animated.Value(0)).current, naCara = useRef(new Animated.Value(0)).current;
  const algum = useRef(Animated.add(naCapa, naCara)).current;
  const rolagem = useRef(new Animated.Value(0)).current;
  const pagina = useRef<ScrollView>(null);
  const irPara = (novo: ProfileMediaKind | null) => {
    if (novo) { Keyboard.dismiss(); pagina.current?.scrollTo({ y: 0, animated: true }); }
    setModo(novo);
    pedirFluidez(900);
    // Cada um por si: num `parallel`, um valor sem filhos prendia o outro.
    for (const [valor, meu] of [[naCapa, 'cover'], [naCara, 'avatar']] as const) {
      Animated.timing(valor, { toValue: novo === meu ? 1 : 0, duration: calmo ? 1 : 560, easing: MOLA, useNativeDriver: true }).start();
    }
  };
  const ajustar = async (qual: ProfileMediaKind) => {
    if (stage || modo) return;
    hapticSelection();
    // Sem imagem (ou só com um emoji), primeiro escolhe-se uma.
    if (!(qual === 'cover' ? ed.temCapa : ed.temFoto) && !(await ed.select(qual))) return;
    irPara(qual);
  };
  // A que já lá estava também se ajusta: o recorte faz-se sobre a que o expo-image tem carregada.
  const { cover, avatar, setCover, setAvatar } = ed;
  useEffect(() => {
    if (modo === 'cover' && !cover && capa.foto && capa.de === uriDaCapa) {
      setCover({ uri: capa.de!, width: capa.foto.width * capa.foto.scale, height: capa.foto.height * capa.foto.scale, gravada: capa.foto });
    }
    if (modo === 'avatar' && !avatar && cara.foto && cara.de === uriDaCara) {
      setAvatar({ uri: cara.de!, width: cara.foto.width * cara.foto.scale, height: cara.foto.height * cara.foto.scale, gravada: cara.foto });
    }
  }, [modo, cover, avatar, capa.foto, capa.de, cara.foto, cara.de, uriDaCapa, uriDaCara, setCover, setAvatar]);

  const puxado = comPano && modo === 'cover' ? puxarParaAjustar(width, height, painel) : 0;
  const ladoGrande = 260 * k, escalaGrande = ladoGrande / (lugares.caraLado * DOBRO);
  const gestoDaCapa = useAjuste(ed.cover, RACIO_DA_CAPA, comPano ? larguraDaCapaPuxada(width, puxado) : width, ed.coverX, ed.coverY, ed.coverZoom, ed.tetoDaCapa,
    (x, y) => { ed.setCoverX(x); ed.setCoverY(y); ed.marcar(); }, (z) => { ed.setCoverZoom(z); ed.marcar(); });
  const gestoDaCara = useAjuste(ed.avatar, RACIO_DO_AVATAR, ladoGrande, ed.avatarX, ed.avatarY, ed.avatarZoom, ed.tetoDoAvatar,
    (x, y) => { ed.setAvatarX(x); ed.setAvatarY(y); ed.marcar(); }, (z) => { ed.setAvatarZoom(z); ed.marcar(); });
  const daCapa = ultimoModo.current === 'cover';
  const gesto = daCapa ? gestoDaCapa : gestoDaCara;
  const teto = daCapa ? ed.tetoDaCapa : ed.tetoDoAvatar;

  // Sem zoom (uma capa já gravada não tem resolução para mais), o título desce para o lugar da barra.
  const semZoom = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!modo) return;
    pedirFluidez(500);
    Animated.timing(semZoom, { toValue: teto > ZOOM_MINIMO + 0.01 ? 0 : 1, duration: 360, easing: MOLA, useNativeDriver: true }).start();
  }, [modo, teto, semZoom]);

  // Sem capa, o tecido apaga-se e fica só o botão.
  const luzDaCapa = useRef(new Animated.Value(ed.temCapa ? 1 : 0)).current;
  useEffect(() => {
    pedirFluidez(500);
    Animated.timing(luzDaCapa, { toValue: ed.temCapa ? 1 : 0, duration: 360, useNativeDriver: true }).start();
  }, [ed.temCapa, luzDaCapa]);

  const estilosAnimados = useMemo(() => {
    const some = algum.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' });
    const comARolagem = (fim: number) => rolagem.interpolate({ inputRange: [0, fim], outputRange: [1, 0], extrapolate: 'clamp' });
    const sobe = Animated.multiply(rolagem, -1);
    const meio = Math.min(328 * k, safe.top + (height - painel - safe.top) / 2);
    return {
      formulario: { opacity: some, transform: [{ translateY: algum.interpolate({ inputRange: [0, 1], outputRange: [0, 46] }) }] },
      cima: { opacity: some, transform: [{ translateY: algum.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) }] },
      botaoDaCapa: { opacity: Animated.multiply(some, comARolagem(80)), transform: [{ translateY: sobe }] },
      maquina: { opacity: Animated.multiply(some, comARolagem(40)) },
      capaParada: { transform: [{ translateY: sobe }] },
      semZoom: { transform: [{ translateY: semZoom.interpolate({ inputRange: [0, 1], outputRange: [0, 64] }) }] },
      veu: { opacity: naCara.interpolate({ inputRange: [0, 1], outputRange: [0, 0.86] }) },
      painel: { opacity: algum, transform: [{ translateY: algum.interpolate({ inputRange: [0, 1], outputRange: [44, 0] }) }] },
      cara: {
        opacity: naCapa.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        transform: [
          { translateX: naCara.interpolate({ inputRange: [0, 1], outputRange: [0, width / 2 - lugares.caraX - lugares.caraLado / 2] }) },
          { translateY: Animated.add(naCara.interpolate({ inputRange: [0, 1], outputRange: [0, meio - lugares.caraY - lugares.caraLado / 2] }), naCapa.interpolate({ inputRange: [0, 1], outputRange: [0, 60] })) },
          { scale: naCara.interpolate({ inputRange: [0, 1], outputRange: [1 / DOBRO, escalaGrande] }) },
        ],
      },
      aroCheio: { opacity: naCara.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
      aroFino: { opacity: naCara },
    };
  }, [algum, naCapa, naCara, semZoom, rolagem, k, width, height, painel, safe.top, lugares, escalaGrande]);

  // --- A página. Guarda-se feita: arrastar uma fotografia desenha 60 vezes por segundo, e isto não muda.
  const [naBio, setNaBio] = useState(false);
  const momento = featured?.moment ?? null, bio = ed.value.bio ?? '';
  const abrirCapa = useRef(ajustar), abrirCara = useRef(ajustar);
  abrirCapa.current = ajustar; abrirCara.current = ajustar;
  const destacar = (p: Playlist) => {
    hapticSelection();
    if (destacadas.includes(p.id)) ed.mudarDestaques(destacadas.filter((id) => id !== p.id));
    else if (destacadas.length < DESTAQUES) ed.mudarDestaques([...destacadas, p.id]);
    else avisarInfo('Three is the limit');
  };
  const conteudo = useMemo(() => <>
    <View style={{ height: lugares.nomeY }}>
      <Pressable accessibilityRole="button" accessibilityLabel={ed.temCapa ? 'Edit cover' : 'Add cover'} onPress={() => void abrirCapa.current('cover')} style={[StyleSheet.absoluteFill, { bottom: lugares.nomeY - lugares.caraY - 40 }]} />
      <Pressable accessibilityRole="button" accessibilityLabel="Edit photo" onPress={() => void abrirCara.current('avatar')}
        style={{ position: 'absolute', left: lugares.caraX - 6, top: lugares.caraY - 6, width: lugares.caraLado + 16, height: lugares.caraLado + 16 }} />
    </View>
    <View pointerEvents={stage ? 'none' : 'auto'} style={{ paddingHorizontal: SOCIAL_GUTTER }}>
      <Campo largura={campo} accessibilityLabel="Display name" value={ed.name} onChangeText={(v) => { ed.setName(v); ed.marcar(); }} maxLength={40} autoCorrect={false} returnKeyType="done"
        placeholder="Name" style={estilos.nome} />
      <Text style={estilos.arroba}>{`@${ed.username}`}</Text>
      <View style={{ marginTop: 16 }}>
        <Campo largura={campo} aoFocar={setNaBio} accessibilityLabel="Bio" value={bio} onChangeText={(v) => { ed.setValue((a) => ({ ...a, bio: v })); ed.marcar(); }} maxLength={180} multiline scrollEnabled={false}
          placeholder="A line about you or your music." style={estilos.bio} />
        <Text accessible={false} style={[estilos.conta, { opacity: naBio ? 1 : 0 }]}>{`${bio.length}/180`}</Text>
      </View>

      {featured ? <>
        <Text accessibilityRole="header" style={[estilos.titulo, { marginTop: 24, marginBottom: 10 }]}>Song of the moment</Text>
        <CorteDeSeda nome="musica-do-momento" altura={64} paleta={seda} onPress={() => { Keyboard.dismiss(); ed.setAEscolher(true); }}
          label={momento ? `Change song, ${tituloDaFaixa(momento)}` : 'Choose a song'} style={{ paddingRight: 16 }}>
          {momento ? <>
            <Image source={momento.artworkUrl ? { uri: capaParaLista(momento.artworkUrl)! } : null} contentFit="cover" transition={180} style={estilos.capaDoMomento} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[estilos.linhaForte, estilos.sombra]}>{tituloDaFaixa(momento)}</Text>
              <Text numberOfLines={1} style={[estilos.linhaFraca, estilos.sombra, { color: 'rgba(255,255,255,0.84)' }]}>{displayArtist(momento)}</Text>
            </View>
            <Text style={[estilos.linhaForte, estilos.sombra]}>Change</Text>
          </> : <>
            <View style={[estilos.capaDoMomento, { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)' }]}><Ionicons name="add" size={24} color={colors.text} /></View>
            <Text style={[estilos.linhaForte, estilos.sombra]}>Choose a song</Text>
          </>}
        </CorteDeSeda>
      </> : <Text style={[estilos.ajuda, { marginTop: 24 }]}>Highlights could not load. You can still edit your photo, cover and details.</Text>}

      {props.playlists.length > 0 ? <>
        <Text accessibilityRole="header" style={[estilos.titulo, { marginTop: 32 }]}>Playlists</Text>
        <Text style={[estilos.ajuda, { marginBottom: 8 }]}>{featured ? 'Tap a circle to feature up to three' : 'Your friends see the ones you turn on'}</Text>
        {props.playlists.map((p) => <View key={p.id} style={estilos.playlist}>
          {featured ? <Destaque lugar={destacadas.indexOf(p.id) + 1} desligado={!visiveis[p.id]} nome={p.name} onPress={() => destacar(p)} /> : null}
          <View style={{ borderRadius: 8, overflow: 'hidden' }}><ArtworkCollage artworks={p.artworks} size={48} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={estilos.linhaForte}>{p.name}</Text>
            <View style={{ flexDirection: 'row' }}>
              <Text style={estilos.linhaFraca}>{`${p.trackCount} ${p.trackCount === 1 ? 'song' : 'songs'}`}</Text>
              {visiveis[p.id] ? null : <Text style={[estilos.linhaFraca, { marginLeft: 4 }]}>· hidden</Text>}
            </View>
          </View>
          <Interruptor accessibilityLabel={`Show ${p.name}`} value={!!visiveis[p.id]} onValueChange={(v) => ed.alternarVisivel(p.id, v)} />
        </View>)}
      </> : null}

      {ed.numerosPublicos !== null ? <View style={estilos.numeros}>
        <View style={{ flex: 1 }}>
          <Text style={estilos.linhaForte}>Show my stats to everyone</Text>
          <Text style={estilos.linhaFraca}>How much you listen, never what</Text>
        </View>
        <Interruptor accessibilityLabel="Show my stats to everyone" value={ed.numerosPublicos} onValueChange={ed.alternarNumeros} />
      </View> : null}
      {ed.leaderboard ? <View style={[estilos.numeros, { marginTop: 20 }]}>
        <View style={{ flex: 1 }}>
          <Text style={estilos.linhaForte}>Show me to friends on the leaderboard</Text>
          <Text style={estilos.linhaFraca}>Your name, photo and minutes</Text>
        </View>
        <Interruptor accessibilityLabel="Show me to friends on the leaderboard" value={ed.leaderboard.amigos} onValueChange={(v) => ed.alternarLeaderboard('amigos', v)} />
      </View> : null}
      {ed.leaderboard ? <View style={[estilos.numeros, { marginTop: 20 }]}>
        <View style={{ flex: 1 }}>
          <Text style={estilos.linhaForte}>Show me to everyone on the leaderboard</Text>
          <Text style={estilos.linhaFraca}>Anyone on Duotone can see you there</Text>
        </View>
        <Interruptor accessibilityLabel="Show me to everyone on the leaderboard" value={ed.leaderboard.todos} onValueChange={(v) => ed.alternarLeaderboard('todos', v)} />
      </View> : null}
    </View>
    {/* Só o que se vê aqui: os recortes, que mudam a cada movimento do dedo, ficam de fora. */}
    {/* eslint-disable-next-line react-hooks/exhaustive-deps */}
  </>, [lugares, campo, stage, ed.name, ed.username, bio, naBio, featured, seda, visiveis, props.playlists, ed.numerosPublicos, ed.leaderboard, ed.temCapa]);

  const Conteudo: React.ElementType = comPano ? ConteudoDoPano : React.Fragment;
  const partes = partesDaCapa ?? [0.5, 0.5, 1, 1];
  return (
    <Modal visible={visivel} animationType="fade" onShow={() => setMostrado(true)} onRequestClose={fechar} onDismiss={aoSair}><DentroDeUmModal.Provider value>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
        <Animated.ScrollView ref={pagina} style={estilosAnimados.formulario} pointerEvents={modo ? 'none' : 'auto'} scrollEnabled={!modo} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: safe.bottom + 48 }}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: rolagem } } }], { useNativeDriver: true })}>
          <Conteudo {...(comPano ? { grupo } : {})}>{conteudo}</Conteudo>
        </Animated.ScrollView>

        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: luzDaCapa }]}>
          {comPano ? <PanoParaEditar grupo={grupo} lugares={lugares} foto={capa.foto} recorte={partesDaCapa} puxado={puxado} cores={seda} aoFalhar={() => setFalhou(true)} />
            : <Animated.View style={[{ height: lugares.nomeY, overflow: 'hidden' }, estilosAnimados.capaParada]}>
                {capa.foto ? <ImagemRecortada foto={capa.foto} partes={partes} largura={width} altura={width / RACIO_DA_CAPA} /> : null}
                <LinearGradient colors={['rgba(10,10,13,0)', colors.bg]} locations={[0.35, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: width / RACIO_DA_CAPA + 1 }} />
              </Animated.View>}
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }, estilosAnimados.veu]} />

        <Animated.View pointerEvents="none" style={[estilos.botaoDaCapa, { top: Math.round(276 * k) }, estilosAnimados.botaoDaCapa]}>
          <Ionicons name="camera-outline" size={18} color={colors.text} />
          <Text style={estilos.linhaForte}>{ed.temCapa ? 'Cover' : 'Add cover'}</Text>
        </Animated.View>

        <CaraNoPano grupo={grupo} lugares={lugares} semPano={comPano ? null : rolagem}>
          <Animated.View style={[estilos.cara, { width: lugares.caraLado * DOBRO, height: lugares.caraLado * DOBRO, left: -lugares.caraLado / 2, top: -lugares.caraLado / 2, borderRadius: lugares.caraLado }, estilosAnimados.cara]}>
            <View style={[StyleSheet.absoluteFill, { borderRadius: lugares.caraLado, overflow: 'hidden' }]}>
              <FriendAvatar avatarUrl={ed.avatarUrl} name={ed.name} size={lugares.caraLado * DOBRO} />
              {ed.avatar && cara.foto && partesDaCara ? <ImagemRecortada foto={cara.foto} partes={partesDaCara} largura={lugares.caraLado * DOBRO} altura={lugares.caraLado * DOBRO} /> : null}
            </View>
            <Animated.View style={[StyleSheet.absoluteFill, estilosAnimados.aroCheio]}><AroDeMetal lado={lugares.caraLado * DOBRO} /></Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: lugares.caraLado, borderWidth: 1, borderColor: 'rgba(255,255,255,0.92)' }, estilosAnimados.aroFino]} />
          </Animated.View>
          <Animated.View style={[estilos.maquina, estilosAnimados.maquina]}><Ionicons name="camera-outline" size={17} color={colors.text} /></Animated.View>
        </CaraNoPano>

        {/* O dedo a arrastar a fotografia: tudo o que está acima do painel. */}
        {modo ? <View {...gesto.panHandlers} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: painel }} /> : null}

        <Animated.View pointerEvents={modo ? 'auto' : 'none'} accessibilityElementsHidden={!modo} style={[estilos.painel, { height: painel, paddingBottom: Math.max(safe.bottom, 16) + 4 }, estilosAnimados.painel]}>
          <Animated.View style={estilosAnimados.semZoom}>
            <Text accessibilityRole="header" style={estilos.tituloDoPainel}>{daCapa ? 'Cover' : 'Photo'}</Text>
            <Text style={estilos.ajuda}>{gesto.podeAproximar ? 'Drag to move, pinch to zoom' : gesto.podeMexer ? 'Drag to move' : 'Choose another photo to move and zoom it'}</Text>
          </Animated.View>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <BarraDoZoom valor={daCapa ? ed.coverZoom : ed.avatarZoom} teto={teto} aoMudar={(z) => { if (daCapa) ed.setCoverZoom(z); else ed.setAvatarZoom(z); ed.marcar(); }} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <BotaoDeSeda icone="trash-outline" label={daCapa ? 'Remove cover' : 'Remove photo'} altura={50} paleta={seda} onPress={() => { ed.remover(ultimoModo.current); irPara(null); }} />
            <BotaoDeSeda rotulo="Choose photo" altura={50} paleta={seda} onPress={() => void ed.select(ultimoModo.current)} style={estilos.escolher} />
            <BotaoDeSeda rotulo="Done" altura={50} tipo="primeira" paleta={seda} onPress={() => irPara(null)} style={estilos.metade} />
          </View>
        </Animated.View>

        <Animated.View pointerEvents={modo ? 'none' : 'box-none'} accessibilityElementsHidden={!!modo} style={[estilos.cima, { top: safe.top + 8 }, estilosAnimados.cima]}>
          <BolaDeVidro formaSe={mostrado && visivel && !modo} seleciona={false} icone="close" label="Cancel" desligado={!!stage} onPress={fechar} />
          <Guardar podeGuardar={ed.podeGuardar} aGuardar={!!stage} cores={seda} onPress={() => { Keyboard.dismiss(); void ed.save(); }} />
        </Animated.View>

        <EscolherMusicaDoPerfil aberto={ed.aEscolher} musicas={ed.encontradas} procura={ed.query} aCarregar={ed.aCarregar} erro={ed.erroDasMusicas} temMusica={!!momento} cores={seda}
          aoProcurar={ed.setQuery} aoFechar={() => ed.setAEscolher(false)}
          aoEscolher={(m) => { hapticSelection(); if (featured) setFeatured({ ...featured, moment: m }); ed.marcar(); ed.setAEscolher(false); ed.setQuery(''); }}
          aoTirar={() => { if (featured) setFeatured({ ...featured, moment: null }); ed.marcar(); ed.setAEscolher(false); }} />
      </GestureHandlerRootView>
    </DentroDeUmModal.Provider></Modal>
  );
}

/** Arrastar a fotografia que se está a ajustar, à escala a que ela está no ecrã. */
function useAjuste(imagem: SelectedProfileImage | null, racio: number, largura: number, x: number, y: number, zoom: number, zoomMaximo: number,
  aoArrastar: (x: number, y: number) => void, aoAproximar: (zoom: number) => void) {
  const image = imagem ?? { width: 1, height: 1 };
  const w = Math.min(image.width, image.height * racio) / Math.max(ZOOM_MINIMO, zoom);
  return useGestoDoRecorte({ image, crop: { width: w, height: w / racio }, scale: imagem ? largura / w : 0, x, y, zoom, zoomMaximo,
    onChange: imagem ? aoArrastar : undefined, onZoomChange: imagem ? aoAproximar : undefined });
}

/** O Save, em seda: apagado sem mudanças. A gravar fica do mesmo tamanho, com a roda no lugar da palavra. */
function Guardar({ podeGuardar, aGuardar, cores, onPress }: { podeGuardar: boolean; aGuardar: boolean; cores: React.ComponentProps<typeof BotaoDeSeda>['paleta']; onPress: () => void }) {
  const [largura, setLargura] = useState(84);
  return <View onLayout={(e) => { if (!aGuardar) setLargura(Math.max(84, e.nativeEvent.layout.width)); }}>
    <BotaoDeSeda rotulo={aGuardar ? undefined : 'Save'} label={aGuardar ? 'Saving…' : 'Save'} altura={44} tipo={podeGuardar || aGuardar ? 'primeira' : 'normal'} paleta={cores} desligado={!podeGuardar && !aGuardar} ocupado={aGuardar}
      onPress={onPress} style={aGuardar ? { width: largura } : { minWidth: 84 }} />
  </View>;
}

const sombra = { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 } as const;
const estilos = StyleSheet.create({
  cima: { position: 'absolute', left: SOCIAL_GUTTER, right: SOCIAL_GUTTER, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  botaoDaCapa: { position: 'absolute', right: SOCIAL_GUTTER, height: 38, paddingHorizontal: 14, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: 'rgba(6,6,8,0.5)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)' },
  cara: { position: 'absolute', backgroundColor: colors.surfaceHigh, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 12 } },
  maquina: { position: 'absolute', right: -7, bottom: -5, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(22,22,26,0.9)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)' },
  nome: { height: 44, padding: 0, fontSize: 32, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  risca: { height: 1, marginTop: 6, backgroundColor: 'rgba(255,255,255,0.09)', overflow: 'hidden' },
  riscaAcesa: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#eceef3' },
  arroba: { fontSize: 15, lineHeight: 20, fontWeight: '500', color: '#D3D5DC', marginTop: 8 },
  bio: { padding: 0, paddingRight: 60, fontSize: 17, color: colors.text },
  conta: { position: 'absolute', right: 0, top: 2, fontSize: 13, lineHeight: 18, color: colors.textTertiary },
  titulo: { fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  ajuda: { fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  linhaForte: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  linhaFraca: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  sombra,
  capaDoMomento: { width: 64, height: 64, backgroundColor: colors.surfaceHigh },
  playlist: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 64 },
  destaque: { width: 30, height: 44, alignItems: 'center', justifyContent: 'center' },
  aro: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: '#565963' },
  cheio: { position: 'absolute', width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#eceef3' },
  numero: { fontSize: 13, lineHeight: 18, fontWeight: '800', color: colors.bg },
  numeros: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 28 },
  painel: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: SOCIAL_GUTTER },
  tituloDoPainel: { fontSize: 28, lineHeight: 36, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  metade: { flex: 1, paddingHorizontal: 10 },
  // O nome inteiro primeiro: o Done fica com o resto da linha.
  escolher: { flexShrink: 0, paddingHorizontal: 16 },
});
