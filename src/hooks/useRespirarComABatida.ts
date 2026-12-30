import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, AppState, Easing, Platform } from 'react-native';
import { analisarBombos, bombosGuardados, ouvirBombos, versaoDosBombos } from '../lib/bombosDaFaixa';
import { curvaDosBombos, PICO, posicaoAgoraMs, voltaDoTempo } from '../lib/respirarComABatida';
import { cachedAudioFile } from '../lib/youtubeCache';
import { useAparencia } from '../state/aparencia';
import { usePlayer } from '../state/player';
import { useVelocidadeEmVigor } from '../state/velocidadeEmVigor';
import { useReducedMotion } from './useReducedMotion';

/** Um salto na posição maior do que isto (ms) é um seek: a volta acerta-se outra vez. */
const SALTO_MS = 250;
/** Quanto depois de abrir o leitor se lê a faixa (o arranque da música não partilha o nativo com ela). */
const ESPERA_DA_LEITURA_MS = 1200;

/**
 * A escala da capa grande do leitor, a pulsar com os bombos da música (7/12, refeita
 * a 9/12; as contas em `lib/respirarComABatida.ts`). `null` com a opção desligada ou
 * antes de a faixa estar lida: aí nem há transformação na capa.
 *
 * Só anda com o leitor aberto e a capa à frente (`aVista`), a tocar, com a app ativa
 * e sem "Reduzir movimento". Corre no driver nativo a 60 Hz, sem `pedirFluidez`: o
 * tempo da faixa anda linear, e a escala sai dele pela curva dos bombos. O JavaScript
 * só acorda a cada `VOLTA_S`, num seek, na pausa, na velocidade e na troca de música.
 * Parar leva a escala a 1 em 160 ms (`ligado`), esteja a pancada onde estiver.
 *
 * Os bombos leem-se do ficheiro em disco, a música toda, um pouco depois de abrir o
 * leitor (`lib/bombosDaFaixa.ts`).
 */
export function useRespirarComABatida(aVista: boolean): Animated.AnimatedAddition<number> | null {
  const intensidade = useAparencia((s) => s.respirar);
  const reduzido = useReducedMotion();
  const id = usePlayer((s) => s.current?.sourceId ?? null);
  const duracaoS = usePlayer((s) => s.current?.durationSeconds ?? null);
  const aTocar = usePlayer((s) => s.isPlaying);
  const [ativa, setAtiva] = useState(AppState.currentState === 'active');
  const versao = useSyncExternalStore(ouvirBombos, versaoDosBombos);
  const ligada = Platform.OS === 'ios' && intensidade !== 'nao';

  useEffect(() => {
    if (!ligada) return;
    const s = AppState.addEventListener('change', (a) => setAtiva(a === 'active'));
    return () => s.remove();
  }, [ligada]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const bombos = useMemo(() => (ligada && id ? bombosGuardados(id) : null), [ligada, id, versao]);
  const tempo = useRef(new Animated.Value(0)).current;
  const ligado = useRef(new Animated.Value(0)).current;
  const escala = useMemo(() => {
    if (intensidade === 'nao' || !ligada || !bombos?.length) return null;
    const pancada = tempo.interpolate({ ...curvaDosBombos(bombos, PICO[intensidade]), extrapolate: 'clamp' });
    return Animated.add(1, Animated.multiply(pancada, ligado));
  }, [ligada, bombos, intensidade, tempo, ligado]);

  // A leitura, se ainda não há: com o leitor aberto, um pouco depois.
  const lida = bombos !== null;
  useEffect(() => {
    if (!ligada || !id || !aVista || lida) return;
    const t = setTimeout(() => {
      const ficheiro = cachedAudioFile(id);
      if (ficheiro?.exists) void analisarBombos(id, ficheiro.uri, duracaoS);
    }, ESPERA_DA_LEITURA_MS);
    return () => clearTimeout(t);
  }, [ligada, id, aVista, lida, duracaoS]);

  // A que se ouve: a da música, ou a da Jam (30/12).
  const velocidade = useVelocidadeEmVigor();
  const velocidadeRef = useRef(velocidade);
  velocidadeRef.current = velocidade;
  const programarRef = useRef<(() => void) | null>(null);
  const anda = !!escala && aVista && aTocar && ativa && !reduzido;
  useEffect(() => {
    if (!anda) return;
    let viva = true;
    let volta: Animated.CompositeAnimation | null = null;
    const programar = () => {
      if (!viva) return;
      volta?.stop();
      const s = usePlayer.getState();
      const v = voltaDoTempo(posicaoAgoraMs({ ...s, playbackRate: velocidadeRef.current }, Date.now()) / 1000, velocidadeRef.current);
      tempo.setValue(v.de);
      const esta = Animated.timing(tempo, {
        toValue: v.para, duration: v.duracaoMs, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
      });
      volta = esta;
      esta.start(({ finished }) => { if (finished && viva && volta === esta) programar(); });
    };
    programar();
    programarRef.current = programar;
    Animated.timing(ligado, { toValue: 1, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false }).start();
    // Um seek (à mão, o corte do início ou o salto das partes que não são música) ou
    // outra velocidade: a posição sai do que se previa, e a volta acerta-se já.
    const desligar = usePlayer.subscribe((s, p) => {
      if (s.positionMs === p.positionMs && s.positionAt === p.positionAt) return;
      const previsto = posicaoAgoraMs({ ...p, playbackRate: velocidadeRef.current }, s.positionAt);
      if (Math.abs(s.positionMs - previsto) > SALTO_MS) programar();
    });
    return () => {
      viva = false;
      programarRef.current = null;
      desligar();
      volta?.stop();
      Animated.timing(ligado, { toValue: 0, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false }).start();
    };
  }, [anda, escala, tempo, ligado]);
  // Outra velocidade: a volta acerta-se já, sem a capa parar.
  useEffect(() => { programarRef.current?.(); }, [velocidade]);

  return escala;
}
