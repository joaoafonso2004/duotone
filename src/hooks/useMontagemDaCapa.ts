import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing } from 'react-native';
import { arranqueAtual } from '../lib/arranqueDaFaixa';
import { appEstaVisivel, intervaloComAppVisivel, ouvirVisibilidade } from '../lib/appVisibility';
import { ondaSeno } from '../lib/capaFlutuante3D';
import { quandoEstiverLivre } from '../lib/fotogramas';
import {
  TAMPA, alvoDaTampa, estadoPreso, faseDoArranque, type LeituraDoDownload, type Preso,
} from '../lib/montagemDaCapa';
import { RECUO_DO_ENCAIXE, curvaDoRecuo } from '../lib/recuoDoEncaixe';
import { pedirFluidez } from '../state/fluidez';
import { cachedAudioFile, estadoDoDownload, ouvirDownloads } from '../lib/youtubeCache';
import { usePlayer } from '../state/player';
import { useReducedMotion } from './useReducedMotion';

const SAIDA = Easing.out(Easing.cubic);
/** Uma faixa que chega até aqui depois de o leitor abrir é a abertura, e não um skip. */
const ABERTURA_MS = 900;

type Derivado = Animated.AnimatedInterpolation<number> | Animated.AnimatedMultiplication<number>;

/** O que a caixa 3D precisa para se montar (ver `lib/montagemDaCapa.ts`). */
export type AnimacaoDaMontagem = {
  /** Quanto a face paira acima da caixa: 0 fechada, 1 no alto (e respira à volta disso). */
  alturaDaTampa: Derivado;
  /**
   * O encaixe (29/9, lib/recuoDoEncaixe.ts): 0 até a face tocar na caixa, e
   * corre até 1 ao longo do recuo. A capa tira daqui o quanto recua.
   */
  encaixe: Animated.Value;
  /** Quanto a caixa desce durante o recuo, em pontos. */
  assentar: Derivado;
  /** O corpo da caixa por baixo da face: só se desenha com ela no ar. */
  corpo: Derivado;
  /** Quanto as sombras se veem: um pouco menos com a face no ar. */
  aterrar: Derivado;
  /** Quanto do véu de "a carregar" passa: nada com a face no ar, que já o diz. */
  veu: Derivado;
};

export type MontagemDaCapa = { animacao: AnimacaoDaMontagem; preso: Preso };

/**
 * A montagem da capa 3D e a deteção de um arranque preso, para a faixa atual.
 *
 * Tudo com o driver nativo; o JS só decide até onde desce a face quando chega
 * um bocado (o `youtubeCache` avisa) ou o leitor muda, e verifica o preso uma
 * vez por segundo enquanto a faixa não está pronta. Montada, pára tudo.
 *
 * NENHUM valor à vista leva um `setValue` (24/12): a face parte de onde está. Foi
 * um desses que apagava a capa a meio do voo.
 *
 * `animar` desliga as animações (modo Simple, leitor fechado) mas não a deteção:
 * o botão do relatório serve nos dois estilos.
 */
export function useMontagemDaCapa(sourceId: string | null, animar: boolean): MontagemDaCapa {
  const reduzido = useReducedMotion();
  const [preso, setPreso] = useState<Preso>(null);

  const valores = useRef<{
    /** 0 no alto, 1 fechada. */
    tampa: Animated.Value;
    respira: Animated.Value;
    encaixe: Animated.Value;
  } | null>(null);
  if (!valores.current) {
    // Montada por omissão: sem faixa, ou antes do primeiro efeito, a caixa está inteira.
    valores.current = {
      tampa: new Animated.Value(1),
      // Uma fase de 0 a 1 em ciclo: nasce em 0, e 0 e 1 valem o mesmo (ver a
      // flutuação em CapaFlutuante3D -- o loop repõe o valor com que nasceu).
      respira: new Animated.Value(0),
      encaixe: new Animated.Value(1),
    };
  }
  const a = valores.current;
  /** O que passa de uma faixa para a outra: a caixa é a mesma. */
  const caixa = useRef({
    mostrava: false, abriuEm: 0,
    aberta: false,
    respiracao: null as Animated.CompositeAnimation | null,
  }).current;

  const derivados = useMemo(() => {
    const curva = curvaDoRecuo(), seno = ondaSeno();
    return {
      // A respiração desaparece com a altura: a fechar não é preciso pará-la.
      alturaDaTampa: Animated.multiply(
        a.tampa.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' }),
        a.respira.interpolate({ inputRange: seno.inputRange, outputRange: seno.outputRange.map((y) => 1 + y * TAMPA.respirar) }),
      ),
      assentar: a.encaixe.interpolate({
        inputRange: curva.inputRange,
        outputRange: curva.outputRange.map((y) => y * RECUO_DO_ENCAIXE.desce),
      }),
      corpo: a.tampa.interpolate({ inputRange: [0, 0.985, 1], outputRange: [1, 1, 0], extrapolate: 'clamp' }),
      aterrar: a.tampa.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1], extrapolate: 'clamp' }),
      veu: a.tampa.interpolate({ inputRange: [0.55, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
    };
  }, [a]);

  useEffect(() => {
    const mostrar = animar && !reduzido;
    if (mostrar && !caixa.mostrava) caixa.abriuEm = Date.now();
    caixa.mostrava = mostrar;
    if (!sourceId) return;
    const id = sourceId;
    let terminado = false;
    let pararRelogio = () => {};
    let pararVisibilidade = () => {};
    let pararOuvirDownloads = () => {};
    let pararOuvirLeitor = () => {};
    let largarFecho: (() => void) | null = null;
    let aFechar: Animated.CompositeAnimation[] = [];
    let esperaDaTampa: ReturnType<typeof setTimeout> | null = null;
    let tampaPedida = -1;

    const respirar = (sim: boolean) => {
      if (!sim) { caixa.respiracao?.stop(); caixa.respiracao = null; return; }
      if (caixa.respiracao) return;
      a.respira.setValue(0);
      caixa.respiracao = Animated.loop(Animated.timing(a.respira, { toValue: 1, duration: TAMPA.cicloMs, easing: Easing.linear, useNativeDriver: true }));
      caixa.respiracao.start();
    };
    const levantar = () => {
      caixa.aberta = true;
      a.encaixe.stopAnimation();
      a.encaixe.setValue(0);
    };
    const levarPara = (alvo: number) => {
      if (!caixa.aberta) return;
      respirar(true);
      // Só para a frente: se o bocado encolher (um 403 do CDN), a face não volta a subir.
      if (alvo <= tampaPedida) return;
      const aSubir = tampaPedida < 0;
      tampaPedida = alvo;
      if (aSubir) pedirFluidez(TAMPA.levantarMs + 100);
      Animated.timing(a.tampa, {
        toValue: alvo, duration: aSubir ? TAMPA.levantarMs : TAMPA.baixarMs,
        easing: aSubir ? Easing.inOut(Easing.cubic) : SAIDA, useNativeDriver: true,
      }).start();
    };
    /** A caixa inteira, já: só com o leitor fechado ou com menos movimento, onde não se vê. */
    const montarJa = () => {
      [a.tampa, a.encaixe].forEach((v) => { v.stopAnimation(); v.setValue(1); });
      respirar(false);
      caixa.aberta = false;
    };
    /**
     * Em pausa e por pedir (23/12, auditoria A3): a app abriu com a última música parada,
     * e o download só começa no play. A capa está montada, e o "preso" só conta depois dele.
     */
    const porPedir = () => {
      const st = usePlayer.getState();
      return st.current?.sourceId === id && !st.isPlaying && st.activeBackend === 'resolving' && !estadoDoDownload(id);
    };
    const pararDeOuvir = () => {
      terminado = true;
      if (esperaDaTampa) clearTimeout(esperaDaTampa);
      esperaDaTampa = null;
      pararRelogio();
      pararVisibilidade();
      pararOuvirDownloads();
      pararOuvirLeitor();
    };
    const pararTudo = () => {
      pararDeOuvir();
      largarFecho?.();
      largarFecho = null;
      // Já fechada, o recuo acaba sozinho; a meio de fechar, a seguinte pega na face onde ela está.
      if (caixa.aberta) aFechar.forEach((x) => x.stop());
    };

    /** O som entrou: a face bate. */
    const fechar = () => {
      if (!caixa.aberta) return;
      // Depois de a app se despachar com o arranque do som (`quandoEstiverLivre`).
      largarFecho = quandoEstiverLivre(() => {
        largarFecho = null;
        const contacto = RECUO_DO_ENCAIXE.baterMs;
        // A 120 Hz do bater ao fim do recuo (A3 da análise de 28/11): é o momento que se vê.
        pedirFluidez(contacto + RECUO_DO_ENCAIXE.duracaoMs + 100);
        // A face chega a ACELERAR, de onde estava, e bate; no fotograma do contacto a
        // caixa recua e desce numa mola, à mesma velocidade (lib/recuoDoEncaixe.ts).
        const face = Animated.timing(a.tampa, { toValue: 1, duration: contacto, easing: Easing.in(Easing.cubic), useNativeDriver: true });
        const recuo = Animated.sequence([
          Animated.delay(contacto),
          Animated.timing(a.encaixe, { toValue: 1, duration: RECUO_DO_ENCAIXE.duracaoMs, easing: Easing.linear, useNativeDriver: true }),
        ]);
        aFechar = [face, recuo];
        face.start(({ finished }) => {
          if (!finished) return;
          caixa.aberta = false;
          respirar(false);
        });
        recuo.start();
      });
    };

    const st0 = usePlayer.getState();
    const emDisco = cachedAudioFile(id)?.exists === true;
    // Já em disco (é o caso da maioria), ou já a tocar enquanto descarrega.
    const pronta0 = emDisco || (st0.current?.sourceId === id && st0.activeBackend !== 'resolving' && !st0.buffering);
    let aDormir = !pronta0 && porPedir();
    /** Nasceu montada: carregar no play não a desmonta, só passa a contar o tempo. */
    const jaMontada = aDormir;
    /** Só a deteção do preso: não há caixa a mexer. */
    const soPreso = !mostrar || jaMontada;
    if (!mostrar) montarJa();
    if (pronta0 || aDormir) {
      setPreso(null);
      // Montada: sem animação. Se vinha aberta de outra música, fecha-se.
      if (appEstaVisivel()) { if (mostrar) fechar(); } else montarJa();
      if (pronta0) return pararTudo;
    }

    const lerDownload = (): LeituraDoDownload => {
      const d = estadoDoDownload(id);
      if (d) bocadosVistos = Math.max(bocadosVistos, d.bocados);
      return d ? { ...d, bocados: Math.max(d.bocados, bocadosVistos) } : null;
    };
    let bocadosVistos = 0;
    let pedidoLocal = Date.now();
    let presoAtual: Preso = null;
    const aAbrir = Date.now() - caixa.abriuEm < ABERTURA_MS;

    // A abrir, a capa ainda voa plana: a face começa já a subir, e a caixa chega ao
    // sítio com ela no ar.
    if (!soPreso && aAbrir && appEstaVisivel()) {
      if (!caixa.aberta) levantar();
      levarPara(alvoDaTampa(faseDoArranque({ emDiscoAoComecar: false, pronta: false, download: lerDownload() }), lerDownload()));
    }

    const avaliar = () => {
      if (terminado || !appEstaVisivel()) return;
      const st = usePlayer.getState();
      // Na prévia do toque a música ainda não entrou na store.
      if (st.current?.sourceId !== id) return;
      if (aDormir) {
        if (porPedir()) return;
        aDormir = false;
        pedidoLocal = Date.now();
        pararRelogio = intervaloComAppVisivel(avaliar, 1000);
      }
      const leitura = lerDownload();
      const noDisco = cachedAudioFile(id)?.exists === true;
      const pronta = noDisco || (st.activeBackend !== 'resolving' && !st.buffering);
      const fase = faseDoArranque({ emDiscoAoComecar: false, pronta, download: leitura });
      if (fase === 'pronta') {
        pararDeOuvir();
        setPreso(null);
        if (!soPreso) fechar();
        return;
      }

      const arranque = arranqueAtual();
      // Acordada pelo play, conta dele: o pedido foi ao abrir a app.
      const pedidoEm = arranque?.videoId === id && !jaMontada ? arranque.pedidoEm : pedidoLocal;
      // Em segundo plano o relógio não conta: não se vê o ecrã, e voltar podia
      // encontrar um "preso" que era só a app suspensa.
      const novoPreso = AppState.currentState === 'active'
        ? estadoPreso({ fase, agora: Date.now(), pedidoEm, download: leitura })
        : presoAtual;
      if (novoPreso !== presoAtual) { presoAtual = novoPreso; setPreso(novoPreso); }
      if (soPreso) return;
      if (!caixa.aberta) {
        // Num skip a caixa já lá está: a face só se levanta se a música demorar.
        if (aAbrir) levantar();
        else esperaDaTampa ??= setTimeout(() => {
          esperaDaTampa = null;
          if (terminado || !appEstaVisivel()) return;
          levantar();
          avaliar();
        }, TAMPA.esperaNoSkipMs);
      }
      levarPara(alvoDaTampa(fase, leitura));
    };

    pararOuvirDownloads = ouvirDownloads(avaliar);
    pararOuvirLeitor = usePlayer.subscribe((s, p) => {
      if (s.activeBackend !== p.activeBackend || s.buffering !== p.buffering || s.current !== p.current
        || (aDormir && s.isPlaying !== p.isPlaying)) avaliar();
    });
    if (!aDormir) pararRelogio = intervaloComAppVisivel(avaliar, 1000);
    pararVisibilidade = ouvirVisibilidade((visivel) => {
      if (visivel) { avaliar(); return; }
      if (soPreso) return;
      // Não basta ignorar o tique: o temporizador e o ciclo nativo também param.
      // Os avisos do download serão lidos de uma vez ao voltar, de onde se ficou.
      if (esperaDaTampa) { clearTimeout(esperaDaTampa); esperaDaTampa = null; }
      respirar(false);
      a.tampa.stopAnimation();
      tampaPedida = -1;
    });
    avaliar();
    return pararTudo;
  }, [sourceId, animar, reduzido, a, caixa]);

  // Os avisos do arranque não são props do cubo: mantêm-se os mesmos objetos
  // e nós nativos enquanto os bocados chegam, inclusive durante a abertura.
  const animacao = useMemo<AnimacaoDaMontagem>(() => ({ ...derivados, encaixe: a.encaixe }), [a, derivados]);
  return { animacao, preso };
}
