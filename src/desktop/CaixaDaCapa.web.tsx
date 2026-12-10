import React, { useEffect, useRef } from 'react';
import { geometriaDaLateral } from '../lib/capaFlutuante3D';
import { ESPESSURA_DA_CAIXA, PERSPETIVA_DA_CAIXA, ratoNaCaixa, transformDaCaixa } from '../lib/discoverNoPc';
import type { LadoDaCaixa } from '../lib/ocultacao';
import { FaixaDaCapa, lateral, NO_IPHONE, PARA_TRAS } from './CapaMetal3D.web';
import { useRecorteDaCapa } from './glitch/GlitchArtwork.web';

const menosMovimento = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/** A face: a capa com o mesmo recorte das laterais (a maxres do YouTube traz barras). */
function FaceDaCapa({ uri, lado }: { uri: string | null; lado: number }) {
  const recorte = useRecorteDaCapa(uri);
  if (!uri) return null;
  const escala = recorte ? lado / recorte.lado : 0;
  const imagem: React.CSSProperties = recorte
    ? { position: 'absolute', width: recorte.largura * escala, height: recorte.altura * escala, left: -recorte.x * escala, top: -recorte.y * escala }
    : { position: 'absolute', left: 0, top: 0, width: lado, height: lado, objectFit: 'cover' };
  return <img src={uri} alt="" draggable={false} style={imagem} />;
}

const LADOS: readonly LadoDaCaixa[] = ['esq', 'dir', 'cima', 'baixo'];

/**
 * A capa do Discover do PC em caixa (9/12, a A · Palco de `docs/discover-pc-maquete.html`;
 * o João: "a capa 3d deve ter as bordas como o currently playing, grossas").
 *
 * É a caixa do Now Playing (`CapaMetal3D`) sem o resto: a face, e as quatro laterais
 * com a faixa da borda da capa espelhada (`FaixaDaCapa`, `geometriaDaLateral`) e o véu
 * da frente para trás. Sem rodar a arrastar, sem letra no verso, sem o brilho vivo.
 *
 * A pose (`lib/discoverNoPc.ts`): com a "3D cover" ligada, de frente, e o canto do lado
 * do rato cai para trás, a mostrar as laterais do lado de lá; desligada, plana e parada
 * (10/12, o João: "sem a 3D cover não deve haver 3D nenhum"). O rato mexe o transform
 * direto no DOM, um fotograma por movimento, sem passar pelo React. Com o Reduce
 * Motion, só o repouso.
 */
export function CaixaDaCapa({ uri, lado, capa3D, children }: {
  uri: string | null; lado: number; capa3D: boolean;
  /** Por cima da face (o sinal de calado). */
  children?: React.ReactNode;
}) {
  const palco = useRef<HTMLDivElement | null>(null);
  const caixa = useRef<HTMLDivElement | null>(null);
  const t = Math.round(lado * ESPESSURA_DA_CAIXA * 100) / 100;

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    el.style.transform = transformDaCaixa(capa3D, 0, 0);
    if (!capa3D || menosMovimento()) return;
    let pedido = 0;
    let ultimo: { x: number; y: number } | null = null;
    const aplicar = () => {
      pedido = 0;
      const p = palco.current;
      if (!p || !caixa.current) return;
      if (!ultimo) { caixa.current.style.transform = transformDaCaixa(capa3D, 0, 0); return; }
      const r = p.getBoundingClientRect();
      if (!r.width) return;
      const { dx, dy } = ratoNaCaixa(ultimo, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      caixa.current.style.transform = transformDaCaixa(capa3D, dx, dy);
    };
    const pedir = () => { if (!pedido) pedido = requestAnimationFrame(aplicar); };
    const mexer = (e: PointerEvent) => { ultimo = { x: e.clientX, y: e.clientY }; pedir(); };
    // O rato saiu da janela: a caixa volta ao repouso.
    const saiu = (e: MouseEvent) => { if (!e.relatedTarget) { ultimo = null; pedir(); } };
    window.addEventListener('pointermove', mexer, { passive: true });
    document.addEventListener('mouseout', saiu);
    return () => {
      window.removeEventListener('pointermove', mexer);
      document.removeEventListener('mouseout', saiu);
      cancelAnimationFrame(pedido);
    };
  }, [capa3D]);

  return (
    <div ref={palco} data-dt="dc-palco" style={{ width: lado, height: lado, perspective: `${Math.round(lado * PERSPETIVA_DA_CAIXA)}px` }}>
      <div data-dt="dc-chao" aria-hidden="true" />
      <div ref={caixa} data-dt="dc-caixa" style={{ width: lado, height: lado }}>
        <div data-dt="m3-face" style={{ transform: `translateZ(${t / 2}px)` }}>
          <FaceDaCapa uri={uri} lado={lado} />
          {children}
        </div>
        {LADOS.map((qual) => {
          const g = geometriaDaLateral(NO_IPHONE[qual], lado, t);
          return (
            <div key={qual} data-dt={`m3-lado m3-${qual}`} style={lateral(qual, lado, t)}>
              <FaixaDaCapa uri={uri} qual={qual} lado={lado} espessura={t} />
              <div data-dt="m3-veu" style={{ background: `linear-gradient(${PARA_TRAS[qual]}, rgba(0,0,0,${g.veu.frente}), rgba(0,0,0,${g.veu.tras}))` }} />
              <div data-dt="dc-labio" data-l={qual} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
