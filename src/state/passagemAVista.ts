import { useSyncExternalStore } from 'react';
import type { AutomixAVista } from '../lib/duasLuas';
import type { Track } from '../types';

/**
 * A passagem que o motor anunciou, para quem a desenha (as Duas luas, C9). O motor só
 * diz quando começa, quanto dura e quando é desfeita: as luas andam sozinhas, no
 * motor nativo (iPhone) ou no compositor (PC), e não há nada a correr por fotograma.
 * Com o ecrã bloqueado ou o leitor fechado, isto é escrever um objeto e mais nada.
 */
export type PassagemAVista = {
  id: number;
  /** A faixa que sai. */
  de: string;
  para: Track;
  /** `Date.now()` do instante em que os volumes começam a cruzar. */
  comecaEm: number;
  duracaoMs: number;
  automix: AutomixAVista | null;
};

let atual: PassagemAVista | null = null;
let contador = 0;
let noEcra = false;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
const ouvir = (f: () => void) => {
  ouvintes.add(f);
  return () => { ouvintes.delete(f); };
};

export function anunciarPassagem(p: Omit<PassagemAVista, 'id'>): void {
  atual = { ...p, id: ++contador };
  avisar();
}

/** A passagem foi desfeita: um seek, uma pausa no AutoMix, outra música. */
export function desfazerPassagem(): void {
  if (!atual) return;
  atual = null;
  avisar();
}

/** As luas acabaram de se desenhar. */
export function esquecerPassagem(id: number): void {
  if (atual?.id !== id) return;
  atual = null;
  avisar();
}

export function usePassagemAVista(): PassagemAVista | null {
  return useSyncExternalStore(ouvir, () => atual);
}

/** A passagem a decorrer, fora do React (o botão de saltar a seguinte do cartão). */
export const passagemAtual = (): PassagemAVista | null => atual;

/**
 * Onde o AutoMix decidiu fazer entrar a seguinte (11/12), em segundos na faixa que SAI
 * (o `inicioS` do plano). A contagem do carro (`useAtividadeAoVivo`) conta até aqui: o
 * AutoMix entra numa frase antes do fim, e a contar até ao fim a seguinte começava com
 * a contagem a dez segundos. `null` sem plano (o crossfade de sempre).
 */
type InicioDaSeguinte = { de: string; para: string; inicioS: number };
let inicio: InicioDaSeguinte | null = null;
const ouvintesDoInicio = new Set<() => void>();

export function marcarInicioDaSeguinte(m: InicioDaSeguinte | null): void {
  if (inicio?.de === m?.de && inicio?.para === m?.para && inicio?.inicioS === m?.inicioS) return;
  inicio = m;
  ouvintesDoInicio.forEach((f) => f());
}

/** O ponto do plano, só se for desta faixa para a seguinte que está na fila agora. */
export function inicioDaSeguinte(de: string, para: string | null | undefined): number | null {
  return inicio && inicio.de === de && inicio.para === para ? inicio.inicioS : null;
}

export function ouvirInicioDaSeguinte(f: () => void): () => void {
  ouvintesDoInicio.add(f);
  return () => { ouvintesDoInicio.delete(f); };
}

/**
 * Há luas no ecrã. Quem anima a troca de música (o recuo da capa no iPhone, a
 * Ocultação no PC) fica quieto: a música já chegou à vista de todos.
 */
export const luasNoEcra = (): boolean => noEcra;

export function marcarLuasNoEcra(v: boolean): void {
  noEcra = v;
}
