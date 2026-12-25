import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Platform } from 'react-native';
import { definirEstiloDaCapaDoEcraBloqueado } from '../../modules/duotone-remote-commands';
import { definirLimiteDoAudioGuardado } from '../lib/youtubeCache';
import {
  getAutomix, getAutoplayRadio, getCapaDoEcraBloqueadoADoisTons, getCrossfadeSegundos, getEscutaPrivada,
  getIntensidadeDoSmartShuffle, getJamAutoFila, getKeepAwake, getLimiteDoAudio, getManterTomNaVelocidade,
  getPermitirExplicitas, getRefraoNaBarra, getRepeatMode, getSaltarPartesSemMusica, getShowRewindButton,
  getShuffle, getShuffleInteligente, getVolumeNormalization, loadPrefsCache,
} from '../lib/prefs';
import { useAparencia } from './aparencia';
import { useAtalhosDaLateral } from './atalhosDaLateral';
import { voltarALerCapaIOS } from './capaIOS';
import { permitirExplicitas } from './explicitas';
import { carregarGaveta, useGaveta } from './gaveta';
import { useOuvirJuntos } from './ouvirJuntos';
import { saltarPartesSemMusica } from './partesSemMusica';
import { usePlayer } from './player';
import { usePresetsDaAparencia } from './presetsDaAparencia';
import { usePrivacidade } from './privacidade';
import { ligarMarcaDoRefrao } from './refrao';
import { useTheme } from './theme';
import { manterTomNaVelocidade } from './tomDaVelocidade';

/**
 * As preferências da conta que vivem em memória voltam a ler-se do disco (28/11).
 *
 * Chamado pelo `prefsSync` (o `App.tsx` liga-o) em dois momentos: quando as da
 * conta anterior saem do aparelho (`DA_CONTA`, `lib/prefsFusao.ts`) e quando as da
 * conta nova chegam. Sem isto, os "Pinned" da conta principal ficavam na lateral
 * do PC de uma conta nova (o João, 28/11), e as que chegavam da conta só
 * apareciam no arranque seguinte.
 *
 * O resto das `DA_CONTA` lê-se quando é preciso (o questionário, o gosto, o resumo).
 */
export function reporOQueEDaConta(chaves: readonly string[]): void {
  if (chaves.includes('pref:atalhosDaLateral')) {
    // A lateral volta a carregar sozinha (`carregados` a false).
    useAtalhosDaLateral.getState().esquecer();
  }
  if (chaves.includes('pref:gaveta') && useGaveta.getState().carregada) {
    useGaveta.setState({ gaveta: null, carregada: false });
    void carregarGaveta();
  }
}

/**
 * O que a app leu no arranque e chegou da conta DEPOIS volta a ler-se (25/12, um amigo
 * do João: "fico sempre sem as cores dos botões sempre que meto os updates"). As escolhas
 * estavam na conta e voltavam para o disco, mas a app já tinha arrancado com as de origem
 * e só as mostrava no arranque seguinte; num iPhone isso pode demorar dias.
 *
 * Uma preferência nova que se leia UMA vez no arranque entra aqui (o `test-prefs-voltam.cjs`
 * compara com o `App.tsx`). As que se leem na hora (a qualidade, as notificações, a ordem
 * dos artistas) não precisam.
 */
const VOLTAR_A_LER: Record<string, () => unknown> = {
  // O aspeto: o metal e a seda dos botões, o leitor, a Home, a capa e o acento.
  'pref:aparencia': () => useAparencia.getState().carregar(),
  'pref:accentTheme': () => useTheme.getState().loadTheme(),
  'pref:artworkStyleIOS': () => (Platform.OS === 'ios' ? voltarALerCapaIOS() : undefined),
  'pref:presetsDaAparencia': () => {
    if (!usePresetsDaAparencia.getState().carregado) return undefined;
    usePresetsDaAparencia.setState({ carregado: false });
    return usePresetsDaAparencia.getState().carregar();
  },
  'pref:capaDoEcraBloqueado': async () => {
    if (Platform.OS !== 'ios') return;
    definirEstiloDaCapaDoEcraBloqueado(await getCapaDoEcraBloqueadoADoisTons() ? 'duotone' : 'original');
  },
  // O leitor.
  'pref:repeatMode': async () => usePlayer.getState().setRepeatMode(await getRepeatMode()),
  'pref:shuffle': reporShuffle,
  'pref:shuffleInteligente': reporShuffle,
  'pref:showRewindButton': async () => usePlayer.getState().setShowRewindButton(await getShowRewindButton()),
  'pref:autoplayRadio': async () => usePlayer.getState().setAutoplayRadio(await getAutoplayRadio()),
  'pref:volumeNormalization': async () => usePlayer.getState().setVolumeNormalization(await getVolumeNormalization()),
  'pref:crossfade': async () => usePlayer.setState({ crossfadeSegundos: await getCrossfadeSegundos() }),
  'pref:automix': async () => usePlayer.setState({ automix: await getAutomix() }),
  'pref:smartShuffleIntensidade': async () => usePlayer.setState({ intensidadeSmartShuffle: await getIntensidadeDoSmartShuffle() }),
  'pref:permitirExplicitas': async () => permitirExplicitas(await getPermitirExplicitas()),
  'pref:saltarPartesSemMusica': async () => saltarPartesSemMusica(await getSaltarPartesSemMusica()),
  'pref:manterTomNaVelocidade': async () => manterTomNaVelocidade(await getManterTomNaVelocidade()),
  'pref:refrao-na-barra': async () => ligarMarcaDoRefrao(await getRefraoNaBarra()),
  'pref:jamAutoFila': async () => useOuvirJuntos.setState({ autoFila: await getJamAutoFila() }),
  // O resto.
  'pref:escutaPrivada': async () => usePrivacidade.setState({ privada: await getEscutaPrivada(), carregada: true }),
  'pref:hapticsEnabled': loadPrefsCache,
  'pref:showTrackDuration': loadPrefsCache,
  'pref:limiteDoAudio': async () => definirLimiteDoAudioGuardado(await getLimiteDoAudio()),
  'pref:keepAwake': async () => {
    if (await getKeepAwake()) await activateKeepAwakeAsync();
    else await deactivateKeepAwake();
  },
};

/** Com uma música já posta não se mexe: trocar a ordem a meio era pior do que esperar. */
async function reporShuffle(): Promise<void> {
  const [shuffle, inteligente] = await Promise.all([getShuffle(), getShuffleInteligente()]);
  const player = usePlayer.getState();
  if (player.current) return;
  player.setShuffle(shuffle);
  usePlayer.setState({ shuffleInteligente: shuffle && inteligente });
}

/** As preferências que acabaram de chegar da conta passam a valer já. */
export function aplicarPrefsRestauradas(chaves: readonly string[]): void {
  reporOQueEDaConta(chaves);
  for (const ler of new Set(chaves.map((chave) => VOLTAR_A_LER[chave]))) {
    // Cada uma por si: uma que falhe não leva as outras, e fica para o arranque seguinte.
    if (ler) void (async () => { await ler(); })().catch(() => {});
  }
}
