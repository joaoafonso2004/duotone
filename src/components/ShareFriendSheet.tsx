import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import Reanimated, {
  Easing, interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming,
} from 'react-native-reanimated';
import { useShallow } from 'zustand/react/shallow';
import {
  getFriendships, getGrupos, shareComGrupo, shareItem,
  type ChatGroup, type Friendship,
} from '../api/social';
import { tipoDoAlbumPartilhado } from '../lib/albumPartilhado';
import { avisarFeito } from '../lib/avisoDeRemocao';
import { legendaDoPreset, presetParaPartilhar, presetPartilhado } from '../lib/presetPartilhado';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { hapticNotification, hapticSelection } from '../lib/haptics';
import { ENTRADA, ESCALA } from '../lib/movimento';
import { linkDaPlaylist } from '../lib/linkDaPlaylist';
import { pedirFluidez } from '../state/fluidez';
import { QrDoDuotone } from './QrDoDuotone';
import { PillButton } from './PillButton';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { ordenarConversas } from '../lib/ordemDasConversas';
import { correspondeAPesquisa } from '../lib/searchText';
import { useOuvirJuntos } from '../state/ouvirJuntos';
import { usePlaylists } from '../state/playlists';
import { useSocial } from '../state/social';
import { colors, radii, spacing, type } from '../theme';
import { BottomSheet, BottomSheetScrollView } from './BottomSheet';
import { FriendAvatar } from './FriendAvatar';
import { GroupAvatar } from './GroupChat';
import { Input } from './Input';
import { Toque } from './Toque';

type Destino =
  | { kind: 'group'; id: string; nome: string; sub: string; grupo: ChatGroup; quando: number }
  | { kind: 'friend'; id: string; nome: string; sub: string; amigo: Friendship; quando: number };

interface ShareFriendSheetProps {
  visible: boolean;
  /** `album` (16/11): um álbum do YouTube Music, com a forma de lib/albumPartilhado.ts.
   * `preset` (28/11): um preset da Customise ({ nome, aparencia, capa }). */
  itemType: 'playlist' | 'track' | 'album' | 'preset';
  item: any; // Track, Playlist, AlbumPartilhado ou PresetDaAparencia
  onClose: () => void;
}

/** Quantas conversas entram em "Recent". */
const RECENTES = 5;

const chaveDe = (d: Destino) => (d.kind === 'group' ? `g:${d.id}` : d.id);

/**
 * Enviado (8/12, a opção A de `docs/enviar-iphone-maquete.html`): o Send vira um
 * círculo verde com o visto, as marcas de quem se escolheu ficam verdes uma a uma,
 * a folha fecha e o aviso de baixo diz a quem foi, como no PC. Era uma janela
 * "Sent to … / It's in their chats." no lugar da folha durante 1,4 s. Os tempos
 * contam do fim do envio (o visto é a verdade: não aparece no toque).
 */
const VISTO = {
  /** O texto do botão apaga e encolhe. */
  texto: 140,
  /** O botão encolhe até ao círculo e fica verde. */
  encolherDepois: 40, encolher: 360,
  /** O visto revela-se da esquerda para a direita (e o háptico). */
  vistoDepois: 300, visto: 260,
  /** As marcas ficam verdes com um pulo, uma a uma. */
  marcasDepois: 320, marcaPasso: 80, marca: 420,
  /** A folha fecha, e o aviso vem depois. */
  fechar: 900, aviso: 180,
  /** Com menos movimento: o visto de imediato, sem encolher nem pulos. */
  fecharSemMovimento: 400,
} as const;
/** O círculo do visto, da altura do botão. */
const CIRCULO = 44;
const LADO_DO_VISTO = 22;
/** A caixa do visto: um pouco maior do que o ícone, para a máscara não cortar o desenho em altura. */
const CAIXA_DO_VISTO = 26;
/** Um pouco de mola no fim, como na maquete. */
const CURVA_DO_CIRCULO = Easing.bezier(0.2, 0.9, 0.25, 1.12);
const SAIDA = Easing.out(Easing.quad);

/**
 * Mandar uma música ou uma playlist a amigos, no iPhone (11/10): o mesmo que o
 * diálogo do PC (`ShareFriendSheet.web.tsx`, variante A de
 * `docs/partilhar-pc.html`), numa folha. A de antes mandava logo a quem se
 * tocava, não dizia o que ia, não tinha pesquisa e a mensagem tinha de vir
 * antes de escolher.
 *
 * Aqui: o que vai em cima, a pesquisa, as conversas recentes primeiro, tocar
 * MARCA (várias de uma vez), e a mensagem com o "Send to N" no fim. Os amigos e
 * os grupos vêm da store do Social; só se pedem à rede se ela estiver vazia.
 * "Listen together" usa as pessoas marcadas (só amigos: um grupo não entra numa
 * Jam); já numa Jam, junta a música à fila dela. Enviado, o Send vira um visto e a
 * folha fecha com o aviso de baixo (8/12, `VISTO`).
 */
export function ShareFriendSheet({ visible, itemType, item, onClose }: ShareFriendSheetProps) {
  const social = useSocial(useShallow((s) => ({ friends: s.friends, groups: s.groups, activity: s.activity })));
  const playlists = usePlaylists((s) => s.items);
  const abrirSessao = useOuvirJuntos((s) => s.abrir);
  const sessaoActual = useOuvirJuntos((s) => s.sessao);
  const sugerir = useOuvirJuntos((s) => s.sugerir);

  const [deFora, setDeFora] = useState<{ friends: Friendship[]; groups: ChatGroup[] } | null>(null);
  const [aCarregar, setACarregar] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [procura, setProcura] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  /** `enviado`: o botão é o visto e a folha está a fechar (o corpo fica como estava). */
  const [estado, setEstado] = useState<'escolher' | 'a-enviar' | 'enviado'>('escolher');
  const [erro, setErro] = useState('');
  const [sugerida, setSugerida] = useState(false);
  const [aAbrir, setAAbrir] = useState(false);
  /** O háptico do visto e o fecho da folha (e o aviso, depois de ela fechar). */
  const temporizadores = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** O aviso "Sent to …" de um envio feito, por dar: sai uma vez, feche-se a folha como se fechar. */
  const avisoPorDar = useRef<(() => void) | null>(null);
  /** A largura do Send antes de virar o círculo (é dela que ele encolhe). */
  const larguraDoEnviar = useRef(0);
  // O QR (24/11, a opção A de docs/entrar-e-qr-maquete.html): um botão no cartão do
  // que vai, e o QR no lugar dos amigos, na mesma folha. Era a folha "QR code / Copy
  // link" à parte (YtPlaylistShareSheet), que nunca se usou. Só nas playlists: é o
  // único link que a app sabe abrir (lib/linkDaPlaylist.ts).
  const [verQr, setVerQr] = useState(false);
  /** A altura da lista dos amigos: o QR ocupa a mesma, e a folha não salta. */
  const [alturaDoCorpo, setAlturaDoCorpo] = useState(0);
  const botaoDoQr = useRef<View>(null);
  const deOndeVemOQr = useRef<{ x: number; y: number } | null>(null);
  const vooDoQr = useRef(new Animated.Value(1)).current;
  const reduzido = useReducedMotion();
  const desvioDoQr = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  // A store do Social já tem tudo quando a app arrancou com conta. Se ainda
  // estiver vazia (abriu-se a partilha antes de ela carregar), pede-se uma vez.
  const vazia = social.friends.length === 0 && social.groups.length === 0;
  useEffect(() => {
    if (!visible) return;
    setProcura(''); setMensagem(''); setEscolhidos([]); setEstado('escolher'); setErro(''); setSugerida(false); setVerQr(false);
    let vivo = true;
    setFalhou(false);
    if (vazia && !deFora) {
      setACarregar(true);
      // Vão os dois, e um falhar não leva o outro.
      Promise.allSettled([getFriendships(), getGrupos()]).then(([a, g]) => {
        if (!vivo) return;
        // Os dois falharam: não é "não tens amigos" (23/12, auditoria M5).
        if (a.status === 'rejected' && g.status === 'rejected') { setFalhou(true); return; }
        setDeFora({
          friends: a.status === 'fulfilled' ? a.value : [],
          groups: g.status === 'fulfilled' ? g.value : [],
        });
      }).finally(() => { if (vivo) setACarregar(false); });
    }
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, tentativa]);
  const depois = (ms: number, fn: () => void) => { temporizadores.current.push(setTimeout(fn, ms)); };
  const limparTemporizadores = () => { temporizadores.current.forEach(clearTimeout); temporizadores.current = []; };
  const darOAviso = () => { const a = avisoPorDar.current; avisoPorDar.current = null; a?.(); };
  // A folha fechou com um envio feito: no fim do visto, ou arrastada a meio dele. O
  // envio foi feito, por isso o aviso sai na mesma, um pouco depois de ela sair.
  useEffect(() => {
    if (visible || !avisoPorDar.current) return;
    limparTemporizadores();
    depois(VISTO.aviso, darOAviso);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => { limparTemporizadores(); darOAviso(); }, []);

  const amigos = (vazia && deFora ? deFora.friends : social.friends).filter((f) => f.status === 'accepted');
  const grupos = vazia && deFora ? deFora.groups : social.groups;

  const destinos: Destino[] = useMemo(() => ordenarConversas<ChatGroup, Friendship>(
    grupos.map((g) => ({ id: g.id, nome: g.name, grupo: g })),
    amigos.map((a) => ({ id: a.friendId, nome: a.name || a.username, amigo: a })),
    social.activity,
  ).map((c) => c.tipo === 'grupo'
    ? { kind: 'group' as const, id: c.id, nome: c.nome, quando: c.quando, grupo: c.grupo,
      sub: `${c.grupo.membros.length} ${c.grupo.membros.length === 1 ? 'member' : 'members'}` }
    : { kind: 'friend' as const, id: c.id, nome: c.nome, quando: c.quando, amigo: c.amigo, sub: `@${c.amigo.username}` }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [amigos.length, grupos.length, social.activity, social.friends, social.groups, deFora]);

  const filtrados = procura.trim()
    ? destinos.filter((d) => correspondeAPesquisa(procura, d.nome, d.sub))
    : destinos;
  const recentes = procura.trim() ? [] : filtrados.filter((d) => d.quando > 0).slice(0, RECENTES);
  const chavesRecentes = new Set(recentes.map(chaveDe));
  const resto = filtrados.filter((d) => !chavesRecentes.has(chaveDe(d)))
    .sort((a, b) => (procura.trim() ? 0 : a.nome.localeCompare(b.nome)));

  const porChave = new Map(destinos.map((d) => [chaveDe(d), d]));
  const escolhidosDestinos = escolhidos.map((k) => porChave.get(k)).filter((d): d is Destino => !!d);
  const alternar = (d: Destino) => {
    hapticSelection();
    const k = chaveDe(d);
    setEscolhidos((e) => (e.includes(k) ? e.filter((x) => x !== k) : [...e, k]));
    setErro('');
  };

  const nomes = (lista: readonly Destino[]) => {
    const n = lista.map((d) => d.nome);
    return n.length <= 2 ? n.join(' and ') : `${n.slice(0, 2).join(', ')} and ${n.length - 2} more`;
  };

  const enviar = async () => {
    if (!escolhidosDestinos.length || estado !== 'escolher') return;
    setEstado('a-enviar'); setErro('');
    const texto = mensagem.trim() || undefined;
    const paraAmigos = escolhidosDestinos.filter((d) => d.kind === 'friend').map((d) => d.id);
    const paraGrupos = escolhidosDestinos.filter((d) => d.kind === 'group');
    // Os amigos numa só inserção (o `shareItem` aceita a lista); cada grupo à parte.
    const resultados = await Promise.allSettled([
      paraAmigos.length ? shareItem(paraAmigos, itemType, item, texto) : Promise.resolve(),
      ...paraGrupos.map((g) => shareComGrupo(g.id, itemType, item, texto)),
    ]);
    const falharam: Destino[] = [];
    if (resultados[0].status === 'rejected') falharam.push(...escolhidosDestinos.filter((d) => d.kind === 'friend'));
    paraGrupos.forEach((g, i) => { if (resultados[i + 1].status === 'rejected') falharam.push(g); });
    if (falharam.length === 0) {
      const oQue = itemType === 'track' ? (item ? tituloDaFaixa(item) : '') : item?.name ?? item?.titulo ?? '';
      avisoPorDar.current = () => avisarFeito(`Sent to ${nomes(escolhidosDestinos)}`, oQue || undefined);
      setEstado('enviado');
      if (reduzido) {
        hapticNotification();
        depois(VISTO.fecharSemMovimento, onClose);
      } else {
        pedirFluidez(VISTO.fechar + 200);
        depois(VISTO.vistoDepois, hapticNotification);
        depois(VISTO.fechar, onClose);
      }
      return;
    }
    // Fica só quem falhou marcado, para tentar outra vez.
    setEscolhidos(falharam.map(chaveDe));
    setErro(`Couldn't send to ${nomes(falharam)}. Try again.`);
    setEstado('escolher');
  };

  // Um episódio não toca numa Jam (14/12).
  const podeOuvirJuntos = itemType === 'track' && !!item?.sourceId && item.source !== 'podcast';
  const amigosEscolhidos = escolhidosDestinos.filter((d) => d.kind === 'friend').map((d) => d.id);
  const ouvirJuntos = async () => {
    if (sessaoActual) {
      if (sugerida) return;
      try { hapticSelection(); await sugerir(item); setSugerida(true); hapticNotification(); } catch { /* fica; tentar outra vez */ }
      return;
    }
    if (!amigosEscolhidos.length || aAbrir) return;
    setAAbrir(true);
    try {
      hapticSelection();
      await abrirSessao(item, amigosEscolhidos, mensagem.trim() || undefined);
      hapticNotification();
      onClose();
    } catch {
      setErro('Couldn’t start listening together. Try again.');
    } finally {
      setAAbrir(false);
    }
  };

  const playlistDoQr = itemType === 'playlist' && typeof item?.id === 'string' ? item.id as string : null;
  const plDoQr = playlistDoQr ? playlists.find((p) => p.id === playlistDoQr) : undefined;
  const nomeDoQr: string = plDoQr?.name ?? item?.name ?? 'this playlist';
  const abrirQr = () => {
    hapticSelection();
    // O QR cresce a partir do botão: guarda-se onde ele está antes de a vista mudar,
    // e o QR nasce invisível (sem isto via-se um fotograma no sítio final).
    const botao = botaoDoQr.current;
    if (!botao) { vooDoQr.setValue(1); desvioDoQr.setValue({ x: 0, y: 0 }); setVerQr(true); return; }
    botao.measureInWindow((x, y, w, h) => {
      deOndeVemOQr.current = { x: x + w / 2, y: y + h / 2 };
      vooDoQr.setValue(0);
      setVerQr(true);
    });
  };
  const quandoOQrAparece = (alvo: View | null) => {
    const de = deOndeVemOQr.current;
    deOndeVemOQr.current = null;
    if (!de) return;
    // Com menos movimento aparece no sítio, sem voo.
    if (!alvo || reduzido) { vooDoQr.setValue(1); desvioDoQr.setValue({ x: 0, y: 0 }); return; }
    alvo.measureInWindow((x, y, w, h) => {
      desvioDoQr.setValue({ x: de.x - (x + w / 2), y: de.y - (y + h / 2) });
      vooDoQr.setValue(0);
      pedirFluidez(900);
      const mola = { ...ENTRADA, useNativeDriver: true };
      Animated.parallel([
        Animated.spring(vooDoQr, { toValue: 1, ...mola }),
        Animated.spring(desvioDoQr, { toValue: { x: 0, y: 0 }, ...mola }),
      ]).start();
    });
  };
  const partilharLink = () => {
    if (!playlistDoQr) return;
    void Share.share({ message: `${nomeDoQr} on Duotone: ${linkDaPlaylist(playlistDoQr)}` }).catch(() => {});
  };
  const qrRef = useRef<View>(null);

  // Um álbum (16/11) diz-se álbum (um single ou um EP também: são discos).
  const titulo = itemType === 'track' ? 'Send to friends'
    : itemType === 'album' ? 'Send album to friends'
    : itemType === 'preset' ? 'Send preset to friends'
    : 'Send playlist to friends';
  // As marcas ficam verdes de cima para baixo, pela ordem em que se veem.
  const ordemDasMarcas = new Map([...recentes, ...resto].filter((d) => escolhidos.includes(chaveDe(d))).map((d, i) => [chaveDe(d), i]));
  const linha = (d: Destino) => {
    const marcado = escolhidos.includes(chaveDe(d));
    return (
      <Pressable
        key={chaveDe(d)}
        onPress={() => alternar(d)}
        disabled={estado !== 'escolher'}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: marcado }}
        accessibilityLabel={`${d.nome}, ${d.sub}`}
        style={({ pressed }) => [styles.linha, pressed && { backgroundColor: colors.surfacePressed }]}
      >
        <View>
          {d.kind === 'group'
            ? <GroupAvatar group={d.grupo} size={44} />
            : <FriendAvatar avatarUrl={d.amigo.avatarUrl} name={d.nome} size={44} />}
          {d.kind === 'friend' && d.amigo.online ? <View style={styles.online} /> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[type.body, { fontWeight: '600' }]}>{d.nome}</Text>
          <Text numberOfLines={1} style={type.caption}>{d.sub}</Text>
        </View>
        {marcado
          ? <MarcaEscolhida verde={estado === 'enviado'} ordem={ordemDasMarcas.get(chaveDe(d)) ?? 0} reduzido={reduzido} />
          : <View style={styles.marca} />}
      </Pressable>
    );
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} titulo={verQr ? undefined : titulo}>
      {verQr && playlistDoQr ? (
        <View style={[styles.vistaQr, { minHeight: alturaDoCorpo }]}>
          <View style={styles.qrCabeca}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back to friends" hitSlop={10}
              onPress={() => { hapticSelection(); setVerQr(false); }} style={({ pressed }) => [styles.qrVoltar, pressed && { opacity: 0.6 }]}>
              <Ionicons name="chevron-back" size={24} color={colors.text} />
            </Pressable>
            <Text style={type.title}>Scan to open</Text>
          </View>
          <Animated.View ref={qrRef} onLayout={() => quandoOQrAparece(qrRef.current)}
            style={{ opacity: vooDoQr, transform: [...desvioDoQr.getTranslateTransform(), { scale: vooDoQr.interpolate({ inputRange: [0, 1], outputRange: [0.12, 1] }) }] }}>
            <QrDoDuotone texto={linkDaPlaylist(playlistDoQr)} lado={196} capa={plDoQr?.artworks?.[0] ?? null} rotulo={`QR code for ${nomeDoQr}`} />
          </Animated.View>
          <Text style={[type.caption, styles.qrTexto]}>{`Point a friend’s iPhone camera here to open ${nomeDoQr} in Duotone. It opens for friends who can see it.`}</Text>
          <Toque escala={ESCALA.botao} onPress={partilharLink} accessibilityRole="button" style={[styles.secundario, styles.qrPartilhar]}>
            <Ionicons name="share-outline" size={17} color={colors.textSecondary} />
            <Text style={styles.secundarioTexto}>Share link…</Text>
          </Toque>
        </View>
      ) : (
        <View onLayout={(e) => setAlturaDoCorpo(e.nativeEvent.layout.height)}>
          <OQueVai itemType={itemType} item={item} playlists={playlists}
            qr={playlistDoQr ? { ref: botaoDoQr, aoCarregar: abrirQr } : undefined} />

          <Input
            icon="search"
            placeholder="Search friends and groups"
            value={procura}
            onChangeText={setProcura}
            onClear={() => setProcura('')}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />

          {aCarregar ? (
            <ActivityIndicator color={colors.text} style={{ marginVertical: spacing.xl }} />
          ) : falhou && destinos.length === 0 ? (
            <View style={styles.vazio}>
              <Text accessibilityRole="alert" style={[type.caption, { textAlign: 'center' }]}>Couldn't load your friends. Check your connection.</Text>
              <PillButton label="Try again" small variant="ghost" onPress={() => { hapticSelection(); setTentativa((n) => n + 1); }} />
            </View>
          ) : destinos.length === 0 ? (
            <View style={styles.vazio}>
              <Ionicons name="people-outline" size={24} color={colors.textTertiary} />
              <Text style={[type.caption, { textAlign: 'center' }]}>Add a friend or create a group to send them music.</Text>
            </View>
          ) : (
            // A altura sai do total e não do que a pesquisa deixa: escrever não
            // pode fazer a folha saltar.
            <BottomSheetScrollView
              style={{ height: Math.min(300, destinos.length * 60 + 70), marginTop: spacing.sm }}
              keyboardShouldPersistTaps="handled"
            >
              {recentes.length ? <Text style={styles.seccao}>RECENT</Text> : null}
              {recentes.map(linha)}
              {resto.length && recentes.length ? <Text style={styles.seccao}>EVERYONE</Text> : null}
              {resto.map(linha)}
              {!filtrados.length ? <Text style={[type.caption, styles.semNinguem]}>No friends or groups called “{procura.trim()}”.</Text> : null}
            </BottomSheetScrollView>
          )}

          {erro ? <Text style={styles.erro}>{erro}</Text> : null}

          <View style={styles.baixo}>
            <TextInput
              value={mensagem}
              onChangeText={setMensagem}
              placeholder="Add a message (optional)"
              placeholderTextColor={colors.textTertiary}
              selectionColor={colors.text}
              maxLength={4000}
              returnKeyType="send"
              onSubmitEditing={() => void enviar()}
              style={styles.mensagem}
              accessibilityLabel="Message"
            />
            <Toque
              escala={ESCALA.botao}
              onPress={() => void enviar()}
              disabled={!escolhidosDestinos.length || estado !== 'escolher'}
              accessibilityRole="button"
              accessibilityLabel={estado === 'enviado' ? `Sent to ${nomes(escolhidosDestinos)}`
                : escolhidosDestinos.length ? `Send to ${nomes(escolhidosDestinos)}` : 'Send'}
              style={!escolhidosDestinos.length ? { opacity: 0.35 } : undefined}
            >
              {estado === 'enviado' ? (
                <VistoDoEnviar largura={larguraDoEnviar.current} reduzido={reduzido}
                  rotulo={escolhidosDestinos.length > 1 ? `Send to ${escolhidosDestinos.length}` : 'Send'} />
              ) : (
                <View style={styles.enviar} onLayout={(e) => { larguraDoEnviar.current = e.nativeEvent.layout.width; }}>
                  {estado === 'a-enviar'
                    ? <ActivityIndicator size="small" color={colors.bg} />
                    : <Text style={styles.enviarTexto}>{escolhidosDestinos.length > 1 ? `Send to ${escolhidosDestinos.length}` : 'Send'}</Text>}
                </View>
              )}
            </Toque>
          </View>

          {podeOuvirJuntos && destinos.length > 0 ? (
            <Toque
              escala={ESCALA.botao}
              onPress={() => void ouvirJuntos()}
              disabled={sessaoActual ? sugerida : (!amigosEscolhidos.length || aAbrir)}
              accessibilityRole="button"
              style={[styles.secundario, (!sessaoActual && !amigosEscolhidos.length) && { opacity: 0.5 }]}
            >
              {aAbrir ? <ActivityIndicator size="small" color={colors.text} /> : (
                <>
                  <Ionicons name={sugerida ? 'checkmark-circle' : sessaoActual ? 'add-circle-outline' : 'headset-outline'} size={17} color={colors.textSecondary} />
                  <Text style={styles.secundarioTexto}>
                    {sessaoActual
                      ? (sugerida ? 'Added to the Jam queue' : 'Add to the Jam queue')
                      : amigosEscolhidos.length
                        ? `Listen together with ${amigosEscolhidos.length === 1 ? escolhidosDestinos.find((d) => d.kind === 'friend')!.nome : `${amigosEscolhidos.length} friends`}`
                        : 'Listen together (choose friends above)'}
                  </Text>
                </>
              )}
            </Toque>
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}

/**
 * O Send depois do envio (8/12, `VISTO`): o texto apaga, o botão encolhe da largura
 * dele até ao círculo e fica verde, e o visto revela-se lá dentro. Monta-se só ao
 * enviar, já com a largura do botão, por isso o primeiro fotograma é o botão como
 * estava. Corre no Reanimated, na thread da interface: a largura e a cor não vão no
 * driver nativo do Animated, e o fim do envio é quando o JavaScript está ocupado.
 * Fica encostado à direita, no lugar do botão (a mensagem não se mexe).
 */
function VistoDoEnviar({ largura, rotulo, reduzido }: { largura: number; rotulo: string; reduzido: boolean }) {
  const de = Math.max(largura, CIRCULO);
  // Com menos movimento nada encolhe: o botão fica verde com o visto de imediato.
  const encolher = useSharedValue(0);
  const cor = useSharedValue(reduzido ? 1 : 0);
  const texto = useSharedValue(reduzido ? 0 : 1);
  const visto = useSharedValue(reduzido ? 1 : 0);
  useEffect(() => {
    if (reduzido) return;
    texto.value = withTiming(0, { duration: VISTO.texto, easing: SAIDA });
    encolher.value = withDelay(VISTO.encolherDepois, withTiming(1, { duration: VISTO.encolher, easing: CURVA_DO_CIRCULO }));
    cor.value = withDelay(VISTO.encolherDepois, withTiming(1, { duration: VISTO.encolher, easing: SAIDA }));
    visto.value = withDelay(VISTO.vistoDepois, withTiming(1, { duration: VISTO.visto, easing: SAIDA }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const forma = useAnimatedStyle(() => ({
    width: de + (CIRCULO - de) * encolher.value,
    borderRadius: radii.md + (CIRCULO / 2 - radii.md) * encolher.value,
    backgroundColor: interpolateColor(cor.value, [0, 1], [colors.text, colors.online]),
  }));
  const estiloDoTexto = useAnimatedStyle(() => ({
    opacity: texto.value,
    transform: [{ scale: 0.8 + 0.2 * texto.value }],
  }));
  const mascara = useAnimatedStyle(() => ({ width: CAIXA_DO_VISTO * visto.value }));
  return (
    <View style={[styles.sitioDoEnviar, { width: de }]}>
      <Reanimated.View style={[styles.circulo, forma]}>
        <Reanimated.View style={[StyleSheet.absoluteFill, styles.centro, estiloDoTexto]}>
          <Text numberOfLines={1} style={styles.enviarTexto}>{rotulo}</Text>
        </Reanimated.View>
        <View style={styles.lugarDoVisto}>
          <Reanimated.View style={[styles.mascaraDoVisto, mascara]}>
            <View style={styles.caixaDoVisto}>
              <Ionicons name="checkmark" size={LADO_DO_VISTO} color={colors.bg} />
            </View>
          </Reanimated.View>
        </View>
      </Reanimated.View>
    </View>
  );
}

/**
 * A marca de quem se escolheu. Enviado (`verde`), fica verde com um pulo
 * (1 → 1,28 → 1), à vez com as outras (`ordem`); com menos movimento, só a cor.
 */
function MarcaEscolhida({ verde, ordem, reduzido }: { verde: boolean; ordem: number; reduzido: boolean }) {
  const pulo = useSharedValue(1);
  const cor = useSharedValue(0);
  useEffect(() => {
    if (!verde) { pulo.value = 1; cor.value = 0; return; }
    if (reduzido) { cor.value = 1; return; }
    const atraso = VISTO.marcasDepois + ordem * VISTO.marcaPasso;
    // O máximo do pulo a 40 % (como na maquete), e já verde nesse ponto.
    const subir = Math.round(VISTO.marca * 0.4);
    cor.value = withDelay(atraso, withTiming(1, { duration: subir, easing: SAIDA }));
    pulo.value = withDelay(atraso, withSequence(
      withTiming(1.28, { duration: subir, easing: SAIDA }),
      withTiming(1, { duration: VISTO.marca - subir, easing: SAIDA }),
    ));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verde]);
  const estilo = useAnimatedStyle(() => {
    const c = interpolateColor(cor.value, [0, 1], [colors.text, colors.online]);
    return { backgroundColor: c, borderColor: c, transform: [{ scale: pulo.value }] };
  });
  return (
    <Reanimated.View style={[styles.marca, estilo]}>
      <Ionicons name="checkmark" size={15} color={colors.bg} />
    </Reanimated.View>
  );
}

/** O que se vai mandar: a capa, o nome e o artista (ou a playlist). */
function OQueVai({ itemType, item, playlists, qr }: {
  itemType: 'playlist' | 'track' | 'album' | 'preset';
  item: any;
  playlists: readonly { id: string; artworks: string[]; trackCount: number }[];
  /** O botão do QR, no fim do cartão (24/11): só nas playlists. */
  qr?: { ref: React.RefObject<View | null>; aoCarregar: () => void };
}) {
  if (!item) return null;
  if (itemType === 'preset') {
    const p = presetPartilhado(presetParaPartilhar(item));
    return (
      <View style={styles.oQue}>
        <View style={[styles.capa, styles.semCapa]}><Ionicons name="color-wand-outline" size={18} color={colors.text} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.tipo}>PRESET</Text>
          <Text numberOfLines={1} style={styles.oQueTitulo}>{item.nome}</Text>
          {p ? <Text numberOfLines={1} style={type.caption}>{legendaDoPreset(p)}</Text> : null}
        </View>
      </View>
    );
  }
  if (itemType === 'album') {
    const capa = capaParaLista(item.capa) ?? item.capa ?? null;
    return (
      <View style={styles.oQue}>
        {capa ? <Image source={{ uri: capa }} style={styles.capa} contentFit="cover" />
          : <View style={[styles.capa, styles.semCapa]}><Ionicons name="disc-outline" size={18} color={colors.textTertiary} /></View>}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.tipo}>{tipoDoAlbumPartilhado(item).toUpperCase()}</Text>
          <Text numberOfLines={1} style={styles.oQueTitulo}>{item.titulo}</Text>
          {item.artista ? <Text numberOfLines={1} style={type.caption}>{item.artista}</Text> : null}
        </View>
      </View>
    );
  }
  if (itemType === 'track') {
    const capa = capaParaLista(item.artworkUrl) ?? item.artworkUrl ?? null;
    return (
      <View style={styles.oQue}>
        {capa ? <Image source={{ uri: capa }} style={styles.capa} contentFit="cover" />
          : <View style={[styles.capa, styles.semCapa]}><Ionicons name="musical-notes" size={18} color={colors.textTertiary} /></View>}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.tipo}>{item?.source === 'podcast' ? 'EPISODE' : 'SONG'}</Text>
          <Text numberOfLines={1} style={styles.oQueTitulo}>{tituloDaFaixa(item)}</Text>
          <Text numberOfLines={1} style={type.caption}>{displayArtist(item)}</Text>
        </View>
      </View>
    );
  }
  const pl = playlists.find((p) => p.id === item.id);
  const capas = (pl?.artworks ?? item.artworks ?? []).filter(Boolean).slice(0, 4) as string[];
  return (
    <View style={styles.oQue}>
      {capas.length >= 4 ? (
        <View style={[styles.capa, styles.mosaico]}>
          {capas.map((c, i) => <Image key={i} source={{ uri: capaParaLista(c) ?? c }} style={{ width: '50%', height: '50%' }} contentFit="cover" />)}
        </View>
      ) : capas.length ? <Image source={{ uri: capaParaLista(capas[0]) ?? capas[0] }} style={styles.capa} contentFit="cover" />
        : <View style={[styles.capa, styles.semCapa]}><Ionicons name="albums-outline" size={18} color={colors.textTertiary} /></View>}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.tipo}>PLAYLIST</Text>
        <Text numberOfLines={1} style={styles.oQueTitulo}>{item.name}</Text>
        {pl ? <Text numberOfLines={1} style={type.caption}>{pl.trackCount} {pl.trackCount === 1 ? 'song' : 'songs'}</Text> : null}
      </View>
      {qr ? (
        <Pressable ref={qr.ref} accessibilityRole="button" accessibilityLabel="Show QR code" hitSlop={8} onPress={qr.aoCarregar}
          style={({ pressed }) => [styles.botaoQr, pressed && { opacity: 0.6 }]}>
          <Ionicons name="qr-code-outline" size={20} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // O QR (24/11).
  botaoQr: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  vistaQr: { alignItems: 'center', gap: spacing.md },
  qrCabeca: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xs },
  qrVoltar: { width: 32, height: 32, marginLeft: -8, alignItems: 'center', justifyContent: 'center' },
  qrTexto: { textAlign: 'center', maxWidth: 270 },
  qrPartilhar: { alignSelf: 'stretch', marginTop: 0 },
  oQue: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: 10, marginBottom: spacing.md,
    borderRadius: radii.lg, borderCurve: 'continuous', backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  capa: { width: 52, height: 52, borderRadius: radii.sm, borderCurve: 'continuous', backgroundColor: colors.surfacePressed, overflow: 'hidden' },
  mosaico: { flexDirection: 'row', flexWrap: 'wrap' },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  tipo: { fontSize: 11, fontWeight: '600', letterSpacing: 1.2, color: colors.textTertiary },
  oQueTitulo: { fontSize: 17, fontWeight: '600', color: colors.text, marginTop: 2 },
  seccao: {
    fontSize: 11, fontWeight: '600', letterSpacing: 1.2, color: colors.textTertiary,
    marginTop: spacing.md, marginBottom: spacing.xs, marginHorizontal: spacing.xs,
  },
  linha: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: 8, paddingHorizontal: spacing.xs, borderRadius: radii.md, borderCurve: 'continuous',
  },
  online: {
    position: 'absolute', right: -1, bottom: -1, width: 13, height: 13, borderRadius: 7,
    backgroundColor: colors.online, borderWidth: 2, borderColor: colors.surfaceHigh,
  },
  marca: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: 'rgba(233,234,238,0.3)',
    alignItems: 'center', justifyContent: 'center',
  },
  vazio: { alignItems: 'center', gap: spacing.sm, paddingVertical: 32, paddingHorizontal: spacing.lg },
  semNinguem: { textAlign: 'center', paddingVertical: spacing.lg },
  erro: { fontSize: 13, color: colors.danger, marginTop: spacing.sm },
  baixo: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  mensagem: {
    flex: 1, height: 44, borderRadius: radii.md, borderCurve: 'continuous', backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md, color: colors.text, fontSize: 15,
  },
  enviar: {
    height: 44, minWidth: 80, paddingHorizontal: spacing.lg, borderRadius: radii.md, borderCurve: 'continuous',
    backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center',
  },
  enviarTexto: { fontSize: 15, fontWeight: '600', color: colors.bg },
  // O visto do Send (8/12).
  sitioDoEnviar: { height: 44, alignItems: 'flex-end' },
  circulo: { height: 44, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  centro: { alignItems: 'center', justifyContent: 'center' },
  lugarDoVisto: { width: CAIXA_DO_VISTO, height: CAIXA_DO_VISTO },
  mascaraDoVisto: { height: CAIXA_DO_VISTO, overflow: 'hidden' },
  caixaDoVisto: { width: CAIXA_DO_VISTO, height: CAIXA_DO_VISTO, alignItems: 'center', justifyContent: 'center' },
  secundario: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    height: 44, marginTop: spacing.sm, borderRadius: radii.md, borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong,
  },
  secundarioTexto: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
});
