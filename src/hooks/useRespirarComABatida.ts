import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, AppState, Easing, Platform } from 'react-native';
import { curvaDoPulso, posicaoAgoraMs, repousoDe, trechosDaBatida, voltaDaBatida } from '../lib/respirarComABatida';
import { analisarRitmoDaFaixa, ouvirRitmos, ritmoGuardado, versaoDosRitmos } from '../lib/ritmoGuardado';
import { cachedAudioFile } from '../lib/youtubeCache';
import { useAparencia } from '../state/aparencia';
import { usePlayer } from '../state/player';
import { useReducedMotion } from './useReducedMotion';

/** Um salto na posição maior do que isto (ms) é um seek: a volta acerta-se outra vez. */
const SALTO_MS = 250;

/**
 * A escala da capa grande do leitor, a respirar com a batida (7/12, item 10 do plano
 * de melhorias; as contas em `lib/respirarComABatida.ts`). `null` com a opção
 * desligada: aí nem há transformação na capa.
 *
 * Só anda com o leitor aberto e a capa à frente (`aVista`), a tocar, com a app ativa
 * e sem "Reduzir movimento"; sem batida conhecida, fica parada. Corre no driver
 * nativo a 60 Hz, sem `pedirFluidez` (uma animação contínua com o leitor aberto: a
 * 120 Hz custava bateria a mais por um movimento de 1 %). O JavaScript só acorda a
 * cada volta (16 batidas), num seek, na pausa e na troca de música.
 *
 * A batida é a da análise do AutoMix. Com ele desligado, a música que toca analisa-se
 * aqui, uma vez, do ficheiro que já está em disco (guardada no aparelho; quente ou a
 * poupar, não corre).
 */
export function useRespirarComABatida(aVista: boolean): Animated.AnimatedInterpolation<number> | null {
  const intensidade = useAparencia((s) => s.respirar);
  const reduzido = useReducedMotion();
  const id = usePlayer((s) => s.current?.sourceId ?? null);
  const aTocar = usePlayer((s) => s.isPlaying);
  const velocidade = usePlayer((s) => s.playbackRate) || 1;
  const [ativa, setAtiva] = useState(AppState.currentState === 'active');
  const versao = useSyncExternalStore(ouvirRitmos, versaoDosRitmos);
  const ligada = Platform.OS === 'ios' && intensidade !== 'nao';

  useEffect(() => {
    if (!ligada) return;
    const s = AppState.addEventListener('change', (a) => setAtiva(a === 'active'));
    return () => s.remove();
  }, [ligada]);

  const trechos = useMemo(() => (ligada && id ? trechosDaBatida(ritmoGuardado(id)) : []), [ligada, id, versao]);
  // O período de cada batida no ecrã, arredondado: a curva só muda com a música ou a velocidade.
  const periodoMs = trechos.length ? Math.round((trechos[0]!.periodo * 1000) / velocidade / 5) * 5 : 0;
  const fase = useRef(new Animated.Value(0)).current;
  const escala = useMemo(
    () => (ligada && periodoMs > 0
      ? Animated.modulo(fase, 4).interpolate({ ...curvaDoPulso(periodoMs, intensidade), extrapolate: 'clamp' })
      : null),
    [ligada, periodoMs, intensidade, fase],
  );

  // A análise, se ainda não há: com o leitor aberto, um pouco depois de a música
  // começar (o arranque não partilha o JavaScript com ela).
  useEffect(() => {
    if (!ligada || !id || !aVista || trechos.length) return;
    const t = setTimeout(() => {
      if (ritmoGuardado(id)) return;
      const ficheiro = cachedAudioFile(id);
      if (ficheiro?.exists) void analisarRitmoDaFaixa(id, ficheiro.uri);
    }, 2500);
    return () => clearTimeout(t);
  }, [ligada, id, aVista, trechos.length]);

  const anda = !!escala && aVista && aTocar && ativa && !reduzido;
  useEffect(() => {
    if (!anda) return;
    let viva = true;
    let espera: ReturnType<typeof setTimeout> | null = null;
    let volta: Animated.CompositeAnimation | null = null;
    const repousar = () => {
      fase.stopAnimation((b) => {
        Animated.timing(fase, {
          toValue: repousoDe(b, periodoMs), duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false,
        }).start();
      });
    };
    const programar = () => {
      if (!viva) return;
      if (espera) { clearTimeout(espera); espera = null; }
      volta?.stop();
      volta = null;
      const s = usePlayer.getState();
      const v = voltaDaBatida(trechos, posicaoAgoraMs(s, Date.now()) / 1000, s.playbackRate || 1);
      if (!v || 'esperarMs' in v) {
        repousar();
        if (v) espera = setTimeout(programar, Math.max(50, v.esperarMs));
        return;
      }
      fase.setValue(v.de);
      const esta = Animated.timing(fase, {
        toValue: v.para, duration: v.duracaoMs, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
      });
      volta = esta;
      esta.start(({ finished }) => { if (finished && viva && volta === esta) programar(); });
    };
    programar();
    // Um seek (à mão, o corte do início ou o salto das partes que não são música):
    // a posição salta para longe do que se previa, e a volta acerta-se já.
    const desligar = usePlayer.subscribe((s, p) => {
      if (s.positionMs === p.positionMs && s.positionAt === p.positionAt) return;
      const previsto = posicaoAgoraMs(p, s.positionAt);
      if (Math.abs(s.positionMs - previsto) > SALTO_MS) programar();
    });
    return () => {
      viva = false;
      desligar();
      if (espera) clearTimeout(espera);
      volta?.stop();
      repousar();
    };
  }, [anda, trechos, periodoMs, fase]);

  return escala;
}
