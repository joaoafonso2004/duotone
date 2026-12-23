import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing } from 'react-native';
import { arranqueAtual } from '../lib/arranqueDaFaixa';
import { appEstaVisivel, intervaloComAppVisivel, ouvirVisibilidade } from '../lib/appVisibility';
import {
  alvosDasPecas, estadoPreso, faseDoArranque,
  type FaseDoArranque, type LeituraDoDownload, type Preso,
} from '../lib/montagemDaCapa';
import { RECUO_DO_ENCAIXE, curvaDoRecuo } from '../lib/recuoDoEncaixe';
import { pedirFluidez } from '../state/fluidez';
import { cachedAudioFile, estadoDoDownload, ouvirDownloads } from '../lib/youtubeCache';
import { usePlayer } from '../state/player';
import { useReducedMotion } from './useReducedMotion';

const ENCAIXAR_MS = 420;
/** Quando o som chega antes das arestas: o intervalo entre as que faltam. */
const ENTRE_PECAS_MS = 160;
/** Quanto demora a aproximação entre bocados: longa, para quase nunca chegar ao fim. */
const APROXIMAR_MS = 5400;
const SAIDA = Easing.out(Easing.cubic);

/** O que a caixa 3D precisa para se montar (ver `lib/montagemDaCapa.ts`). */
export type AnimacaoDaMontagem = {
  /** Aresta esquerda, aresta de baixo e face: 0 longe, 1 no sítio. */
  pecas: [Animated.Value, Animated.Value, Animated.Value];
  opacidades: [Animated.Value, Animated.Value, Animated.Value];
  /** Recuo de cada peça, escolhido no grafo nativo sem trocar os nós das faces. */
  recuos: [Animated.AnimatedMultiplication<number>, Animated.AnimatedMultiplication<number>, Animated.AnimatedMultiplication<number>];
  /** O contorno do lugar da face, antes de ela pousar. */
  contorno: Animated.Value;
  /** A luz que dá a volta ao contorno antes de haver download. */
  luz: { fase: Animated.Value; opacidade: Animated.AnimatedAddition<number> };
  /** 0 a montar, 1 a flutuar. */
  voo: Animated.Value;
  /**
   * O encaixe (29/9, lib/recuoDoEncaixe.ts): 0 até a face tocar na caixa, e
   * corre até 1 ao longo do recuo. A capa tira daqui o quanto recua.
   */
  encaixe: Animated.Value;
  /** Quanto a caixa desce durante o recuo, em pontos. */
  assentar: Animated.AnimatedInterpolation<number>;
  /** As laterais de cima e da direita: só aparecem no contacto. */
  fecho: Animated.AnimatedInterpolation<number>;
  /** Quanto da caixa já está montada, para as sombras. */
  aterrar: Animated.AnimatedInterpolation<number>;
};

export type MontagemDaCapa = { animacao: AnimacaoDaMontagem; preso: Preso };

/**
 * A montagem da capa 3D e a deteção de um arranque preso, para a faixa atual.
 *
 * Tudo com o driver nativo; o JS só decide para onde vai cada peça quando chega
 * um bocado (o `youtubeCache` avisa) ou o leitor muda, e verifica o preso uma
 * vez por segundo enquanto a faixa não está pronta. Montada, pára tudo.
 *
 * `animar` desliga as animações (modo Simple, leitor fechado) mas não a deteção:
 * o botão do relatório serve nos dois estilos.
 */
export function useMontagemDaCapa(sourceId: string | null, animar: boolean): MontagemDaCapa {
  const reduzido = useReducedMotion();
  const [preso, setPreso] = useState<Preso>(null);

  const valores = useRef<{
    pecas: [Animated.Value, Animated.Value, Animated.Value];
    opacidades: [Animated.Value, Animated.Value, Animated.Value];
    contorno: Animated.Value; luzFase: Animated.Value; luzBase: Animated.Value; luzPulso: Animated.Value;
    respira: Animated.Value; recuoAtivo: Animated.Value; proxima: Animated.Value; voo: Animated.Value; encaixe: Animated.Value;
  } | null>(null);
  if (!valores.current) {
    // Montada por omissão: sem faixa, ou antes do primeiro efeito, a caixa está inteira.
    valores.current = {
      pecas: [new Animated.Value(1), new Animated.Value(1), new Animated.Value(1)],
      opacidades: [new Animated.Value(1), new Animated.Value(1), new Animated.Value(1)],
      contorno: new Animated.Value(0),
      // Fases de 0 a 1 em ciclo: nascem em 0, e 0 e 1 valem o mesmo (ver a
      // flutuação em CapaFlutuante3D -- o loop repõe o valor com que nasceram).
      luzFase: new Animated.Value(0),
      luzBase: new Animated.Value(0),
      luzPulso: new Animated.Value(0),
      respira: new Animated.Value(0),
      recuoAtivo: new Animated.Value(0),
      proxima: new Animated.Value(-1),
      voo: new Animated.Value(1),
      encaixe: new Animated.Value(1),
    };
  }
  const a = valores.current;

  const derivados = useMemo(() => {
    const pulso = a.respira.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.3, 0.9, 0.3] });
    const respiraDoRecuo = a.respira.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.08, 0.14, 0.08] });
    const curva = curvaDoRecuo();
    const recuo = Animated.multiply(a.recuoAtivo, respiraDoRecuo);
    return {
      recuos: [0, 1, 2].map(i => Animated.multiply(recuo, a.proxima.interpolate({
        inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: 'clamp',
      }))) as AnimacaoDaMontagem['recuos'],
      assentar: a.encaixe.interpolate({
        inputRange: curva.inputRange,
        outputRange: curva.outputRange.map((y) => y * RECUO_DO_ENCAIXE.desce),
      }),
      // Sem a face, a caixa está aberta e via-se o interior destas duas.
      fecho: a.encaixe.interpolate({ inputRange: [0, 0.001, 1], outputRange: [0, 1, 1] }),
      luzOpacidade: Animated.add(a.luzBase, Animated.multiply(a.luzPulso, pulso)),
      aterrar: Animated.divide(Animated.add(Animated.add(a.pecas[0], a.pecas[1]), a.pecas[2]), 3)
        .interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
    };
  }, [a]);

  useEffect(() => {
    if (!sourceId) return;
    const id = sourceId;
    const quieto = reduzido || !animar;
    const emCurso: (Animated.CompositeAnimation | null)[] = [null, null, null];
    let orbita: Animated.CompositeAnimation | null = null;
    let respiracao: Animated.CompositeAnimation | null = null;
    let terminado = false;
    let pararRelogio = () => {};
    let pararVisibilidade = () => {};
    let pararOuvirDownloads = () => {};
    let pararOuvirLeitor = () => {};

    const para = (valor: Animated.Value, toValue: number, duration: number) => {
      if (quieto) { valor.setValue(toValue); return; }
      Animated.timing(valor, { toValue, duration, easing: SAIDA, useNativeDriver: true }).start();
    };
    const orbitar = (sim: boolean) => {
      if (sim && !quieto) {
        if (orbita) return;
        a.luzFase.setValue(0);
        orbita = Animated.loop(Animated.timing(a.luzFase, { toValue: 1, duration: 2200, easing: Easing.linear, useNativeDriver: true }));
        orbita.start();
      } else if (orbita) {
        orbita.stop();
        orbita = null;
      }
    };
    const respirar = (sim: boolean) => {
      if (sim && !quieto) {
        if (respiracao) return;
        a.respira.setValue(0);
        respiracao = Animated.loop(Animated.timing(a.respira, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true }));
        respiracao.start();
      } else if (respiracao) {
        respiracao.stop();
        respiracao = null;
      }
    };
    /**
     * Em pausa e por pedir (23/12, auditoria A3): a app abriu com a última música parada,
     * e o download só começa no play. A capa está montada, e o "preso" só conta depois dele.
     */
    const porPedir = () => {
      const st = usePlayer.getState();
      return !st.isPlaying && st.activeBackend === 'resolving' && !estadoDoDownload(id);
    };
    const pararTudo = () => {
      terminado = true;
      pararRelogio();
      pararVisibilidade();
      pararOuvirDownloads();
      pararOuvirLeitor();
      emCurso.forEach((x) => x?.stop());
      orbitar(false);
      respirar(false);
    };

    // Já em disco (é o caso da maioria), ou em pausa e por pedir: a caixa aparece montada, sem animação.
    const emDisco = cachedAudioFile(id)?.exists === true;
    let aDormir = !emDisco && porPedir();
    /** Nasceu montada: carregar no play não a desmonta, só passa a contar o tempo. */
    const jaMontada = aDormir;
    if (emDisco || aDormir) {
      a.pecas.forEach((p) => p.setValue(1));
      a.opacidades.forEach((o) => o.setValue(1));
      a.contorno.setValue(0); a.luzBase.setValue(0); a.luzPulso.setValue(0);
      a.recuoAtivo.setValue(0); a.voo.setValue(1); a.encaixe.setValue(1);
      setPreso(null);
      a.proxima.setValue(-1);
      if (emDisco) return pararTudo;
    } else {
      a.pecas.forEach((p) => p.setValue(0));
      a.opacidades.forEach((o) => o.setValue(0));
      a.voo.setValue(0); a.encaixe.setValue(0); a.recuoAtivo.setValue(0); a.luzPulso.setValue(0);
      a.proxima.setValue(-1);
      a.contorno.setValue(0);
      a.luzBase.setValue(0);
    }

    let pedidoLocal = Date.now();
    let bocadosVistos = 0;
    const encaixadas = [false, false, false];
    const feito = [{ passo: -1, limite: -1 }, { passo: -1, limite: -1 }, { passo: -1, limite: -1 }];
    let presoAtual: Preso = null;
    let faseAtual: FaseDoArranque | null = null;
    let proximaAtual: number | null = null;

    const terminar = () => {
      if (terminado) return;
      pararTudo();
      if (jaMontada) { setPreso(null); return; }
      // O som chegou antes de as arestas encaixarem (o Smart Cache já tinha o
      // início, por exemplo): as que faltam entram pela ordem, ao seu passo, e a
      // face só bate depois delas (21/12, o João: "chega a meio e termina").
      // Antes entravam todas de uma vez, e lia-se como um salto.
      const faltam = [0, 1].filter((i) => !encaixadas[i]);
      const esperaDaFace = faltam.length ? faltam.length * ENTRE_PECAS_MS + 120 : 0;
      [0, 1, 2].forEach((i) => {
        if (i < 2 && encaixadas[i]) return;
        emCurso[i]?.stop();
        if (quieto) { a.pecas[i].setValue(1); a.opacidades[i].setValue(1); return; }
        // A face chega a ACELERAR, de onde estava, e bate: é o contacto que
        // empurra a caixa (lib/recuoDoEncaixe.ts). As arestas pousam como sempre.
        Animated.timing(a.pecas[i], i === 2
          ? { toValue: 1, duration: RECUO_DO_ENCAIXE.baterMs, delay: esperaDaFace, easing: Easing.in(Easing.cubic), useNativeDriver: true }
          : { toValue: 1, duration: ENCAIXAR_MS, delay: faltam.indexOf(i) * ENTRE_PECAS_MS, easing: SAIDA, useNativeDriver: true }).start();
        para(a.opacidades[i], 1, 250);
      });
      para(a.contorno, 0, 300); para(a.luzBase, 0, 250); para(a.luzPulso, 0, 250); para(a.recuoAtivo, 0, 250);
      if (quieto) {
        a.voo.setValue(1);
        a.encaixe.setValue(1);
      } else {
        // No fotograma do contacto: a caixa recua e desce numa mola, e volta a
        // flutuar aos poucos. Uma curva só, percorrida pelo relógio.
        const contacto = esperaDaFace + RECUO_DO_ENCAIXE.baterMs;
        // A 120 Hz do bater ao fim do voo (A3 da análise de 28/11): é o momento
        // que se vê. A aproximação lenta e os ciclos da luz ficam nos 60 Hz.
        pedirFluidez(contacto + Math.max(RECUO_DO_ENCAIXE.duracaoMs, RECUO_DO_ENCAIXE.vooDepoisMs + RECUO_DO_ENCAIXE.vooMs) + 100);
        Animated.sequence([
          Animated.delay(contacto),
          Animated.timing(a.encaixe, { toValue: 1, duration: RECUO_DO_ENCAIXE.duracaoMs, easing: Easing.linear, useNativeDriver: true }),
        ]).start();
        Animated.sequence([
          Animated.delay(contacto + RECUO_DO_ENCAIXE.vooDepoisMs),
          Animated.timing(a.voo, { toValue: 1, duration: RECUO_DO_ENCAIXE.vooMs, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]).start();
      }
      setPreso(null);
      a.proxima.setValue(-1);
    };

    const avaliar = () => {
      if (terminado || !appEstaVisivel()) return;
      const st = usePlayer.getState();
      if (st.current?.sourceId !== id) return;
      if (aDormir) {
        if (porPedir()) return;
        aDormir = false;
        pedidoLocal = Date.now();
        pararRelogio = intervaloComAppVisivel(avaliar, 1000);
      }
      const d = estadoDoDownload(id);
      if (d) bocadosVistos = Math.max(bocadosVistos, d.bocados);
      const noDisco = cachedAudioFile(id)?.exists === true;
      const pronta = noDisco || (st.activeBackend !== 'resolving' && !st.buffering);
      const leitura: LeituraDoDownload = d ? { ...d, bocados: Math.max(d.bocados, bocadosVistos) } : null;
      const fase = faseDoArranque({ emDiscoAoComecar: false, pronta, download: leitura });
      if (fase === 'pronta') { terminar(); return; }

      const arranque = arranqueAtual();
      // Acordada pelo play, conta dele: o pedido foi ao abrir a app.
      const pedidoEm = arranque?.videoId === id && !jaMontada ? arranque.pedidoEm : pedidoLocal;
      // Em segundo plano o relógio não conta: não se vê o ecrã, e voltar podia
      // encontrar um "preso" que era só a app suspensa.
      const novoPreso = AppState.currentState === 'active'
        ? estadoPreso({ fase, agora: Date.now(), pedidoEm, download: leitura })
        : presoAtual;
      if (jaMontada) {
        if (novoPreso !== presoAtual) { presoAtual = novoPreso; setPreso(novoPreso); }
        return;
      }
      const alvos = alvosDasPecas(fase, leitura);
      const retomar = presoAtual === 'preso-a-meio' && novoPreso !== 'preso-a-meio';

      alvos.forEach((alvo, i) => {
        if (alvo.encaixada) {
          if (!encaixadas[i]) {
            encaixadas[i] = true;
            emCurso[i]?.stop();
            if (quieto) { a.pecas[i].setValue(1); a.opacidades[i].setValue(1); return; }
            pedirFluidez(ENCAIXAR_MS + 100);
            emCurso[i] = Animated.timing(a.pecas[i], { toValue: 1, duration: ENCAIXAR_MS, easing: SAIDA, useNativeDriver: true });
            emCurso[i]!.start();
            para(a.opacidades[i], 1, 250);
          }
          return;
        }
        if (!alvo.visivel) return;
        // Só para a frente: se o bocado encolher (um 403 do CDN), os passos
        // recalculados podiam ficar atrás dos que já se mostraram.
        const passoNovo = alvo.passo > feito[i].passo;
        if (!passoNovo && alvo.limite <= feito[i].limite && !retomar) return;
        const passo = Math.max(alvo.passo, feito[i].passo, 0);
        const limite = Math.max(alvo.limite, feito[i].limite);
        feito[i] = { passo, limite };
        emCurso[i]?.stop();
        if (quieto) { a.pecas[i].setValue(passo); a.opacidades[i].setValue(0.25); return; }
        // O bocado põe-na no passo depressa; depois aproxima-se devagar do limite.
        const passos: Animated.CompositeAnimation[] = [];
        if (passoNovo && passo > 0) {
          pedirFluidez(ENCAIXAR_MS + 100);
          passos.push(Animated.timing(a.pecas[i], { toValue: passo, duration: ENCAIXAR_MS, easing: SAIDA, useNativeDriver: true }));
        }
        passos.push(Animated.timing(a.pecas[i], { toValue: limite, duration: APROXIMAR_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }));
        emCurso[i] = Animated.sequence(passos);
        emCurso[i]!.start();
        para(a.opacidades[i], Math.min(1, 0.15 + limite * 1.1), 1200);
      });

      const indice = alvos.findIndex((x) => !x.encaixada && x.visivel);
      const novaProxima = indice >= 0 ? indice : null;
      if (novaProxima !== proximaAtual) { proximaAtual = novaProxima; a.proxima.setValue(novaProxima ?? -1); }

      if (novoPreso === presoAtual && fase === faseAtual) return;
      // O contorno e a luz: antes de haver download, a luz dá a volta ao lugar
      // da face; se não começar, pára e pulsa.
      if (fase === 'a-preparar') {
        para(a.contorno, 0.16, 300);
        if (novoPreso === 'nao-comecou') {
          orbitar(false); para(a.luzBase, 0, 300); para(a.luzPulso, 1, 300); respirar(true);
        } else {
          orbitar(true); para(a.luzBase, quieto ? 0 : 0.9, 300); para(a.luzPulso, 0, 300);
        }
      } else {
        orbitar(false); para(a.luzBase, 0, 250); para(a.luzPulso, 0, 250); para(a.contorno, 0.13, 300);
      }
      if (novoPreso === 'preso-a-meio') {
        if (proximaAtual !== null) emCurso[proximaAtual]?.stop();
        para(a.recuoAtivo, 1, 500);
        respirar(true);
      } else {
        para(a.recuoAtivo, 0, 400);
        if (novoPreso !== 'nao-comecou') respirar(false);
      }
      presoAtual = novoPreso;
      faseAtual = fase;
      setPreso(novoPreso);
    };

    pararOuvirDownloads = ouvirDownloads(avaliar);
    pararOuvirLeitor = usePlayer.subscribe((s, p) => {
      if (s.activeBackend !== p.activeBackend || s.buffering !== p.buffering || s.current !== p.current
        || (aDormir && s.isPlaying !== p.isPlaying)) avaliar();
    });
    if (!aDormir) pararRelogio = intervaloComAppVisivel(avaliar, 1000);
    pararVisibilidade = ouvirVisibilidade((visivel) => {
      if (visivel) { avaliar(); return; }
      if (jaMontada) return;
      // Não basta ignorar o tique: o temporizador e os ciclos nativos da luz
      // também param. Os avisos do download serão lidos de uma vez ao voltar.
      emCurso.forEach((x) => x?.stop());
      orbitar(false); respirar(false);
      Object.values(a).flat().forEach((valor) => valor.stopAnimation());
      encaixadas.fill(false);
      feito.forEach((x) => { x.passo = -1; x.limite = -1; });
      faseAtual = null;
    });
    avaliar();
    return pararTudo;
  }, [sourceId, animar, reduzido, a]);

  // Os avisos do arranque não são props do cubo: mantêm-se os mesmos objetos
  // e nós nativos enquanto os bocados chegam, inclusive durante a abertura.
  const animacao = useMemo<AnimacaoDaMontagem>(() => ({
    pecas: a.pecas,
    opacidades: a.opacidades,
    recuos: derivados.recuos,
    contorno: a.contorno,
    luz: { fase: a.luzFase, opacidade: derivados.luzOpacidade },
    voo: a.voo,
    encaixe: a.encaixe,
    assentar: derivados.assentar,
    fecho: derivados.fecho,
    aterrar: derivados.aterrar,
  }), [a, derivados]);
  return { animacao, preso };
}
