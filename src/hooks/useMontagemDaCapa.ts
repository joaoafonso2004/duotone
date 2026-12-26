import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing } from 'react-native';
import { arranqueAtual } from '../lib/arranqueDaFaixa';
import { appEstaVisivel, intervaloComAppVisivel, ouvirVisibilidade } from '../lib/appVisibility';
import {
  ARESTA, curvaDaEspera, estadoPreso, faseDoArranque, ritmoDaAresta, type LeituraDoDownload, type Preso,
} from '../lib/montagemDaCapa';
import { RECUO_DO_ENCAIXE, curvaDoRecuo } from '../lib/recuoDoEncaixe';
import { ouvirSomAChegar } from '../lib/somAChegar';
import { pedirFluidez } from '../state/fluidez';
import { cachedAudioFile, estadoDoDownload, ouvirDownloads } from '../lib/youtubeCache';
import { usePlayer } from '../state/player';
import { useReducedMotion } from './useReducedMotion';

const A_RECOLHER = Easing.inOut(Easing.cubic);
/** Uma faixa que chega até aqui depois de o leitor abrir é a abertura, e não um skip. */
const ABERTURA_MS = 900;
/** Até aqui a capa ainda voa plana, e as arestas não se veem (`forcaDaPose`). */
const AINDA_PLANA_MS = 150;

type Derivado = Animated.AnimatedInterpolation<number> | Animated.AnimatedMultiplication<number>;

/** O que a caixa 3D precisa para se montar (ver `lib/montagemDaCapa.ts`). */
export type AnimacaoDaMontagem = {
  /** A aresta a correr à volta da capa: 0 sem aresta, 1 a caixa inteira. */
  aresta: Animated.Value;
  /**
   * O encaixe (29/9, lib/recuoDoEncaixe.ts): 0 até a aresta fechar, e
   * corre até 1 ao longo do recuo. A capa tira daqui o quanto recua.
   */
  encaixe: Animated.Value;
  /** Quanto a caixa desce durante o recuo, em pontos. */
  assentar: Derivado;
  /** Quanto as sombras se veem: um pouco menos sem a caixa inteira. */
  aterrar: Derivado;
  /** Quanto do véu de "a carregar" passa: nada com a aresta a correr, que já o diz. */
  veu: Derivado;
};

export type MontagemDaCapa = { animacao: AnimacaoDaMontagem; preso: Preso };

/**
 * A montagem da capa 3D e a deteção de um arranque preso, para a faixa atual.
 *
 * Tudo com o driver nativo; o JS só decide até onde corre a aresta quando chega
 * um bocado (o `youtubeCache` avisa) ou o leitor muda, e verifica o preso uma
 * vez por segundo enquanto a faixa não está pronta. Montada, pára tudo.
 *
 * NENHUM valor à vista leva um `setValue` (24/12): a aresta parte de onde está. Foi
 * um desses que apagava a capa a meio do voo.
 *
 * `animar` desliga as animações (modo Simple, leitor fechado) mas não a deteção:
 * o botão do relatório serve nos dois estilos.
 */
export function useMontagemDaCapa(sourceId: string | null, animar: boolean): MontagemDaCapa {
  const reduzido = useReducedMotion();
  const [preso, setPreso] = useState<Preso>(null);

  const valores = useRef<{
    aresta: Animated.Value;
    encaixe: Animated.Value;
  } | null>(null);
  if (!valores.current) {
    // Montada por omissão: sem faixa, ou antes do primeiro efeito, a caixa está inteira.
    valores.current = {
      aresta: new Animated.Value(1),
      encaixe: new Animated.Value(1),
    };
  }
  const a = valores.current;
  /** O que passa de uma faixa para a outra: a caixa é a mesma. */
  const caixa = useRef({
    mostrava: false, abriuEm: 0,
    aberta: false,
    /** Por onde a aresta anda: corre no nativo, e daqui tira-se onde ela vai. */
    andar: { de: 1, para: 1, desde: 0, ms: 0, curva: curvaDaEspera as (t: number) => number },
  }).current;

  const derivados = useMemo(() => {
    const curva = curvaDoRecuo();
    return {
      assentar: a.encaixe.interpolate({
        inputRange: curva.inputRange,
        outputRange: curva.outputRange.map((y) => y * RECUO_DO_ENCAIXE.desce),
      }),
      aterrar: a.aresta.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1], extrapolate: 'clamp' }),
      veu: a.aresta.interpolate({ inputRange: [0.94, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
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
    let pararOuvirSom = () => {};
    let aFechar: Animated.CompositeAnimation[] = [];
    let esperaDaAresta: ReturnType<typeof setTimeout> | null = null;
    /** O ritmo a que a aresta anda; `Infinity` enquanto não foi mandada andar. */
    let ritmo = Infinity;
    let porRecolher = true;
    let aRecolher = false;
    /** O motor já avisou que o som desta música vai sair (`somAChegar.ts`). */
    let somAChegar = false;

    const ondeVai = () => {
      const { de, para, desde, ms, curva } = caixa.andar;
      const t = ms > 0 ? Math.min(1, Math.max(0, (Date.now() - desde) / ms)) : 1;
      return de + (para - de) * curva(t);
    };
    const pousarEm = (v: number) => { caixa.andar = { de: v, para: v, desde: 0, ms: 0, curva: curvaDaEspera }; };
    const andarPara = (para: number, ms: number, curva: (t: number) => number) => {
      caixa.andar = { de: ondeVai(), para, desde: Date.now(), ms, curva };
      return Animated.timing(a.aresta, { toValue: para, duration: ms, easing: curva, useNativeDriver: true });
    };

    /** Abre a caixa. Com a capa ainda plana a aresta sai já; à vista, recolhe (`levarA`). */
    const abrir = () => {
      caixa.aberta = true;
      a.encaixe.stopAnimation();
      a.encaixe.setValue(0);
      if (Date.now() - caixa.abriuEm >= AINDA_PLANA_MS) return;
      a.aresta.stopAnimation();
      a.aresta.setValue(0);
      pousarEm(0);
      porRecolher = false;
    };
    const levarA = (novo: number) => {
      // Só para apressar: se o bocado encolher (um 403 do CDN), a aresta não abranda.
      if (!caixa.aberta || novo >= ritmo) return;
      ritmo = novo;
      // A recolher da música anterior, o que chegar entretanto espera por ela.
      if (aRecolher) return;
      if (porRecolher) {
        porRecolher = false;
        aRecolher = true;
        pedirFluidez(ARESTA.recolherMs + 100);
        andarPara(0, ARESTA.recolherMs, A_RECOLHER)
          .start(({ finished }) => {
            aRecolher = false;
            if (finished && !terminado) correr();
          });
        return;
      }
      correr();
    };
    const correr = () => {
      // De onde ela vai até ao fim da espera, numa corrida só: nunca pára no meio.
      andarPara(ARESTA.aEsperaDoSom, ritmo * ARESTA.ritmos, curvaDaEspera).start();
    };
    /** A caixa inteira, já: só com o leitor fechado ou com menos movimento, onde não se vê. */
    const montarJa = () => {
      [a.aresta, a.encaixe].forEach((v) => { v.stopAnimation(); v.setValue(1); });
      pousarEm(1);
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
      if (esperaDaAresta) clearTimeout(esperaDaAresta);
      esperaDaAresta = null;
      pararRelogio();
      pararVisibilidade();
      pararOuvirDownloads();
      pararOuvirLeitor();
      pararOuvirSom();
    };
    const pararTudo = () => {
      pararDeOuvir();
      // Já fechada, o recuo acaba sozinho; a meio de fechar, a seguinte pega na aresta onde ela está.
      if (caixa.aberta) aFechar.forEach((x) => x.stop());
    };

    /**
     * O som vai sair: a aresta dá o que falta da volta, e a caixa recua. Já, sem esperar que
     * a app se despache (26/12): o arranque do som prendia a interface 150 a 250 ms até à
     * 9.2, e na 9.6.0 prende 24 ms de mediana; a espera só atrasava o fecho.
     */
    const fechar = () => {
      if (!caixa.aberta) return;
      // Quanto mais falta, mais demora: senão a aresta corria a capa toda num instante. Do
      // sítio onde ela VAI, e não de onde a mandaram (24/12): num download rápido ia a meio.
      const contacto = Math.round(ARESTA.fecharMs + ARESTA.fecharPorVoltaMs * (1 - ondeVai()));
      // A 120 Hz do fechar ao fim do recuo (A3 da análise de 28/11): é o momento que se vê.
      pedirFluidez(contacto + RECUO_DO_ENCAIXE.duracaoMs + 100);
      // Fechada, a caixa recua e desce numa mola (lib/recuoDoEncaixe.ts).
      const volta = andarPara(1, contacto, Easing.inOut(Easing.quad));
      const recuo = Animated.sequence([
        Animated.delay(contacto),
        Animated.timing(a.encaixe, { toValue: 1, duration: RECUO_DO_ENCAIXE.duracaoMs, easing: Easing.linear, useNativeDriver: true }),
      ]);
      aFechar = [volta, recuo];
      volta.start(({ finished }) => { if (finished) caixa.aberta = false; });
      recuo.start();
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

    // A abrir, a capa ainda voa plana: chega ao sítio como uma folha, sem aresta.
    if (!soPreso && aAbrir && appEstaVisivel()) {
      if (!caixa.aberta) abrir();
      levarA(ritmoDaAresta(faseDoArranque({ emDiscoAoComecar: false, pronta: false, download: lerDownload() }), lerDownload()));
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
      const pronta = noDisco || somAChegar || (st.activeBackend !== 'resolving' && !st.buffering);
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
        // Num skip a caixa já lá está: a aresta só recolhe se a música demorar.
        if (aAbrir) abrir();
        else esperaDaAresta ??= setTimeout(() => {
          esperaDaAresta = null;
          if (terminado || !appEstaVisivel()) return;
          abrir();
          avaliar();
        }, ARESTA.esperaNoSkipMs);
      }
      levarA(ritmoDaAresta(fase, leitura));
    };

    pararOuvirDownloads = ouvirDownloads(avaliar);
    pararOuvirSom = ouvirSomAChegar((qual) => { if (qual === id) { somAChegar = true; avaliar(); } });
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
      if (esperaDaAresta) { clearTimeout(esperaDaAresta); esperaDaAresta = null; }
      a.aresta.stopAnimation();
      pousarEm(ondeVai());
      ritmo = Infinity;
    });
    avaliar();
    return pararTudo;
  }, [sourceId, animar, reduzido, a, caixa]);

  // Os avisos do arranque não são props do cubo: mantêm-se os mesmos objetos
  // e nós nativos enquanto os bocados chegam, inclusive durante a abertura.
  const animacao = useMemo<AnimacaoDaMontagem>(() => ({ ...derivados, aresta: a.aresta, encaixe: a.encaixe }), [a, derivados]);
  return { animacao, preso };
}
