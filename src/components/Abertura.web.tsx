import { Asset } from 'expo-asset';
import React, { useEffect, useRef } from 'react';
import { useFasesDaAbertura } from '../hooks/useFasesDaAbertura';
import { menosMovimentoAgora } from '../hooks/useReducedMotion';
import { ABERTURA, FUNDO_DA_ABERTURA, guiaoDaAbertura, type Guiao, type ImagemDaAbertura, type Peca, type Quadros } from '../lib/abertura';
import { IMAGENS_DA_ABERTURA } from '../lib/imagensDaAbertura';
import { curvaDoPc } from '../lib/molasEmCss';

/**
 * A abertura no PC, a mesma do iPhone (`Abertura.tsx`): o guião de `lib/abertura.ts`, em imagens paradas
 * que só mudam de sítio, de tamanho e de luz. São animações do navegador (`element.animate`, só
 * `transform` e `opacity`), que o compositor corre fora da thread do JavaScript: com a app ocupada a
 * montar-se, não param. Por isso é DOM direto, sem o React a redesenhar nada pelo meio.
 */
type Montada = { pecas: { no: HTMLElement; peca: Peca }[]; guiao: Guiao; app: HTMLElement[] };

/**
 * O navegador arredonda ao pixel o sítio e o tamanho de uma caixa, e a luz ficava um pixel ao lado do
 * metal. As caixas têm medidas inteiras; o resto da conta vai na transformação, que não se arredonda.
 */
const inteira = (medida: number) => 2 * Math.max(1, Math.round(medida / 2));

function transformada(peca: Peca | null, q?: Quadros, i = 0): string {
  const e = q?.escala?.[i] ?? 1;
  const sx = e * (q?.escalaX?.[i] ?? 1) * (peca ? peca.largura / inteira(peca.largura) : 1) * (peca?.espelho ? -1 : 1);
  const sy = e * (peca ? peca.altura / inteira(peca.altura) : 1);
  return `translate(${(peca?.x ?? 0) + (q?.x?.[i] ?? 0)}px, ${(peca?.y ?? 0) + (q?.y?.[i] ?? 0)}px) rotate(${q?.rodar?.[i] ?? 0}rad) scale(${sx}, ${sy})`;
}

function tocar(no: HTMLElement, peca: Peca | null, q: Quadros, ms: number, fica = true): Animation {
  const comMovimento = !!(q.x || q.y || q.escala || q.escalaX || q.rodar);
  return no.animate(q.t.map((offset, i) => {
    const quadro: Keyframe = { offset };
    if (q.opacidade) quadro.opacity = q.opacidade[i];
    if (comMovimento) quadro.transform = transformada(peca, q, i);
    return quadro;
  }), { duration: ms, easing: 'linear', fill: fica ? 'both' : 'backwards' });
}

function montar(peca: Peca, pai: HTMLElement, larguraDoPai: number, alturaDoPai: number, imagens: Map<string, HTMLImageElement>, pecas: Montada['pecas']): void {
  const no = peca.imagem ? (imagens.get(peca.imagem)!.cloneNode() as HTMLElement) : document.createElement('div');
  const w = inteira(peca.largura), h = inteira(peca.altura);
  Object.assign(no.style, {
    position: 'absolute', width: `${w}px`, height: `${h}px`, maxWidth: 'none', pointerEvents: 'none',
    left: `${Math.round((larguraDoPai - w) / 2)}px`, top: `${Math.round((alturaDoPai - h) / 2)}px`,
    transform: transformada(peca),
  });
  if (peca.cheia) no.style.background = FUNDO_DA_ABERTURA;
  if (peca.redonda) no.style.borderRadius = '50%';
  if (peca.corta) no.style.overflow = 'hidden';
  // Só se mexe à saída: a placa já tem a imagem pronta quando ela começa.
  if (peca.imagem && peca.saida) no.style.willChange = 'transform, opacity';
  pai.appendChild(no);
  pecas.push({ no, peca });
  for (const filho of peca.filhos ?? []) montar(filho, no, w, h, imagens, pecas);
}

export function Abertura() {
  const { saida, comecou, sair } = useFasesDaAbertura(true);
  const raiz = useRef<HTMLDivElement>(null);
  const montada = useRef<Montada | null>(null);
  const saiu = useRef(false);

  useEffect(() => {
    const caixa = raiz.current;
    if (!caixa) return undefined;
    let viva = true;
    const imagens = new Map<string, HTMLImageElement>();
    const abrir = (Object.keys(IMAGENS_DA_ABERTURA) as ImagemDaAbertura[]).map((nome) => {
      const img = new window.Image();
      img.draggable = false;
      img.src = Asset.fromModule(IMAGENS_DA_ABERTURA[nome]).uri;
      imagens.set(nome, img);
      return img.decode();
    });
    Promise.all(abrir).then(() => {
      // Já se foi embora: as imagens chegaram tarde.
      if (!viva || saiu.current) return;
      const reduzido = menosMovimentoAgora();
      const guiao = guiaoDaAbertura(window.innerWidth, window.innerHeight, false);
      const pecas: Montada['pecas'] = [];
      montar(reduzido ? guiao.parado : guiao.peca, caixa, window.innerWidth, window.innerHeight, imagens, pecas);
      const app = Array.from(caixa.parentElement?.children ?? []).filter((irma): irma is HTMLElement => (
        irma !== caixa && irma instanceof HTMLElement && irma.offsetWidth === caixa.offsetWidth && irma.offsetHeight === caixa.offsetHeight
      ));
      // A app assenta no lugar durante a saída: fica já numa camada à parte, para isso não a repintar aí.
      if (!reduzido) for (const no of app) no.style.willChange = 'transform';
      montada.current = { pecas, guiao, app };
      let primeira: Animation | undefined;
      for (const { no, peca } of pecas) if (peca.entrada) primeira = tocar(no, peca, peca.entrada, guiao.entradaMs);
      // Conta-se de quando o compositor lhe pegou: com a página ocupada, pode ser bem depois de a pedir.
      void primeira?.ready.then((a) => {
        if (viva) comecou(Date.now() - (performance.now() - Number(a.startTime ?? performance.now())), reduzido);
      });
    }).catch(() => { if (viva) sair(); });
    return () => { viva = false; for (const no of montada.current?.app ?? []) no.style.willChange = ''; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = montada.current, caixa = raiz.current;
    if (!caixa || (saida !== 'vazio' && saida !== 'desvanecer')) return;
    saiu.current = true;
    if (saida === 'desvanecer' || !m) {
      for (const no of m?.app ?? []) no.style.willChange = '';
      caixa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ABERTURA.desvanecerMs, easing: curvaDoPc('sair'), fill: 'both' });
      return;
    }
    // Quem tapa a app passam a ser as peças à volta do vazio.
    caixa.style.background = 'transparent';
    for (const { no, peca } of m.pecas) if (peca.saida) tocar(no, peca, peca.saida, m.guiao.saidaMs);
    // A app por baixo assenta no lugar. Acaba depois de isto sair.
    for (const no of m.app) {
      void tocar(no, null, m.guiao.assentar, m.guiao.assentarMs, false).finished
        .catch(() => undefined).then(() => { no.style.willChange = ''; });
    }
  }, [saida]);

  if (saida === 'fim') return null;
  return (
    <div
      ref={raiz}
      aria-hidden
      onClick={sair}
      style={{
        position: 'absolute', inset: 0, zIndex: 1000, overflow: 'hidden', contain: 'strict',
        background: FUNDO_DA_ABERTURA, pointerEvents: saida ? 'none' : 'auto',
      }}
    />
  );
}
