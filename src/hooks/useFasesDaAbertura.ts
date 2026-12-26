import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { AppState } from 'react-native';
import { ABERTURA, comoSair } from '../lib/abertura';
import { useAbertura } from '../state/abertura';
import { useAuth } from '../state/auth';
import { pedirFluidez } from '../state/fluidez';

export type SaidaDaAbertura = '' | 'vazio' | 'desvanecer' | 'fim';

/**
 * Quando a abertura sai: a animação acabou E a app está pronta (a sessão lida). Nunca segura a app mais
 * do que o teto; sem as imagens a tempo, não há abertura. Um toque salta-a. Uma app lançada em segundo
 * plano (tarefa de fundo no iPhone, arranque no tabuleiro no PC) não a tem: não há ninguém a olhar.
 *
 * O desenho não espera por isto. Se a thread de JavaScript se atrasar, o logo fica mais um instante, com
 * a luz a andar, e nada pára a meio.
 */
export function useFasesDaAbertura(haAbertura: boolean): {
  saida: SaidaDaAbertura;
  comecou: (em: number, reduzido: boolean) => void;
  sair: () => void;
} {
  const [saida, setSaida] = useState<SaidaDaAbertura>(() => (
    !haAbertura || AppState.currentState === 'background' ? 'fim' : ''
  ));
  const [inicio, setInicio] = useState<{ em: number; reduzido: boolean } | null>(null);
  const [tocou, setTocou] = useState(false);
  const [desistiu, setDesistiu] = useState(false);
  const pronta = useAuth((s) => s.initialized);

  const comecou = useCallback((em: number, reduzido: boolean) => setInicio({ em, reduzido }), []);
  const sair = useCallback(() => {
    setSaida((s) => (s ? s : comoSair(inicio ? Date.now() - inicio.em : null, !!inicio?.reduzido)));
  }, [inicio]);

  // Enquanto está à frente, os avisos que aparecem sozinhos esperam (ver `state/abertura.ts`).
  // Na saída já podem vir: sobem enquanto isto some.
  useLayoutEffect(() => { useAbertura.setState({ aFrente: saida === '' }); }, [saida]);
  useEffect(() => () => useAbertura.setState({ aFrente: false }), []);

  // O teto conta desde que a abertura aparece, comece a animação ou não.
  useEffect(() => {
    const id = setTimeout(() => setDesistiu(true), ABERTURA.tetoMs);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (inicio) return undefined;
    const id = setTimeout(() => setDesistiu(true), ABERTURA.esperaPelasImagensMs);
    return () => clearTimeout(id);
  }, [inicio]);

  // A contar de quando começou de verdade: a notícia pode ter chegado tarde.
  useEffect(() => {
    if (!inicio) return undefined;
    const falta = inicio.reduzido ? 0 : inicio.em + ABERTURA.animacaoMs - Date.now();
    const id = setTimeout(() => setTocou(true), Math.max(0, falta));
    return () => clearTimeout(id);
  }, [inicio]);

  useEffect(() => { if ((tocou && pronta) || desistiu) sair(); }, [tocou, pronta, desistiu, sair]);

  useEffect(() => {
    if (saida !== 'vazio' && saida !== 'desvanecer') return undefined;
    // O trabalho que pode esperar (`depoisDoMovimento`) espera até a app assentar.
    if (saida === 'vazio') pedirFluidez(ABERTURA.assentarMs);
    // Uma folga: o fim fica quieto, tudo aberto, e tirar isto mais tarde não se vê.
    const id = setTimeout(() => setSaida('fim'), (saida === 'vazio' ? ABERTURA.saidaMs : ABERTURA.desvanecerMs) + 60);
    return () => clearTimeout(id);
  }, [saida]);

  return { saida, comecou, sair };
}
