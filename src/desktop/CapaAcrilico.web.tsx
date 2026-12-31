import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { LyricsView } from '../components/LyricsView';
import { usePaletaDaCapa } from '../hooks/usePaletaDaCapa';
import { traduzir } from '../i18n';
import {
  ACRILICO, coresDoAcrilico, detalhe, FisicaDoAcrilico, matrizDoAcrilico, ondeNaFace, valoresDoAcrilico, versoAVista,
} from '../lib/acrilico';
import { MARGEM_DO_RATO, PAUSA_QUE_NAO_LANCA_MS, transformDaCaixa } from '../lib/capaMetal3D';
import { FRASES_DOS_ESTADOS } from '../lib/frasesDosEstados';
import { acceptsCubeSwipe } from '../lib/lyricsCubeGesture';
import { RitmoDoAcrilico } from '../lib/ritmoDoAcrilico';
import { comCatalogo, garantirCatalogo } from '../state/catalogoDeFaixas';
import { lyricsCacheKey, useLyrics } from '../state/lyrics';
import { usePlayer } from '../state/player';
import type { Track } from '../types';
import { AcrilicoGl } from './acrilicoGl.web';
import { ouvirAVista, semNinguemAVer } from './aVista.web';
import { GlitchArtwork } from './glitch/GlitchArtwork.web';
import { ficarCom, LADO_DA_IMAGEM, quadradoDaCapa } from './quadradosDaCapa.web';
import { capaQueVaiAparecer } from './useCapaGrande.web';
import { A_VOAR } from './vooDaCapa.web';

/**
 * A capa em acrílico do Now Playing do PC (30/12, o João, com `docs/capa-3d-nova-maquete.html`: "Avança
 * com o acrílico e a seda como opção"). **Desligada de origem**; é uma forma da "3D cover": sem ela fica
 * a `CapaMetal3D` de sempre.
 *
 * O bloco e a seda são desenhados pela placa (`acrilicoGl.web.ts`); a letra continua a ser a
 * `LyricsView`, numa face de CSS com a mesma pose. PARADA não desenha nada: o ciclo acaba quando a
 * física assenta (`lib/acrilico.ts`), e só o rato, uma volta, outra música ou o aviso o acordam. Não
 * flutua. Tapada por outra janela, nem com o rato.
 *
 * Por baixo do vidro está a capa lisa, em CSS: é ela que voa da barra e de volta (`vooDaCapa.web.ts`),
 * e é o que se vê enquanto a placa compila. O bloco nasce à volta dela depois de pousar.
 */
let ligada = false;
/** A placa não deu: fica a 3D cover de sempre até a app voltar a abrir. */
let semPlaca = false;
const ouvintes = new Set<() => void>();
const avisarTodos = () => ouvintes.forEach((f) => f());
export function definirCapaAcrilico(v: boolean): void {
  if (v === ligada) return;
  ligada = v;
  avisarTodos();
}
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
const ler = () => ligada && !semPlaca;
export function useCapaAcrilico(): boolean { return useSyncExternalStore(assinar, ler, ler); }

const POSE = {
  deslocacaoX: ACRILICO.desvioX, deslocacaoY: ACRILICO.desvioY, escala: ACRILICO.escala, rotateZ: (ACRILICO.rotZ * 180) / Math.PI,
};
const graus = (r: number) => (r * 180) / Math.PI;
/** Com a música a tocar há este tempo, preparam-se as capas da seguinte e da anterior. */
const PREPARAR_DEPOIS_MS = 400;
/** O ritmo é do computador, e não de cada vez que o Now Playing abre. */
const ritmo = new RitmoDoAcrilico();
const agoraS = () => performance.now() / 1000;
const menosMovimento = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

/** O aviso impresso na seda: branco sobre preto, no sítio dele. */
function imprimir(texto: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = LADO_DA_IMAGEM;
  const x = c.getContext('2d');
  if (!x) return c;
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  x.scale(LADO_DA_IMAGEM / 343, LADO_DA_IMAGEM / 343);
  x.textAlign = 'center'; x.fillStyle = '#fff';
  x.font = `600 14px ${getComputedStyle(document.body).fontFamily || 'system-ui'}`;
  x.fillText(texto, 171.5, 316, 300);
  return c;
}
/** A cor da capa que cai no chão: desfocada uma vez, numa tela pequena, e não a cada imagem. */
function pintarAPoca(tela: HTMLCanvasElement, capa: ImageBitmap): void {
  tela.width = 120; tela.height = 64;
  const x = tela.getContext('2d');
  if (!x) return;
  x.filter = 'blur(9px) saturate(1.5)';
  x.translate(0, 64); x.scale(1, -1);
  x.drawImage(capa, 0, capa.height * 0.55, capa.width, capa.height * 0.45, 18, 14, 84, 36);
}

type Arrasto = { id: number; x: number; y: number; p: [number, number]; eixo: 'x' | 'y' | null; rasto: [number, number][] };
/** Onde o rato esteve por último: a capa nasce já inclinada para ele, sem um salto ao primeiro movimento. */
let rato: { x: number; y: number } | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener('pointermove', (e) => { rato = { x: e.clientX, y: e.clientY }; }, { passive: true });
  document.documentElement?.addEventListener('pointerleave', () => { rato = null; });
}

export function CapaAcrilico({ track, size, capa, showLyrics, onChange, sentido }: {
  track: Track;
  size: number;
  /** A capa grande (`useCapaGrande`). */
  capa: string | null;
  showLyrics: boolean;
  onChange: (letra: boolean) => void;
  /** Por que lado entra a capa nova: 1 a seguinte, -1 a anterior. */
  sentido: () => number;
}) {
  const palcoRef = useRef<HTMLDivElement | null>(null);
  const caixaRef = useRef<HTMLDivElement | null>(null);
  const telaRef = useRef<HTMLCanvasElement | null>(null);
  const sombraRef = useRef<HTMLDivElement | null>(null);
  const pocaRef = useRef<HTMLCanvasElement | null>(null);
  const [aRodar, setARodar] = useState(false);
  const chave = `${track.source}:${track.sourceId}`;
  const letra = useLyrics((s) => s.entries[lyricsCacheKey(track)]);
  const semLetra = letra?.status === 'missing' || !!letra?.data?.instrumental;
  const aviso = traduzir((letra?.data?.instrumental ? FRASES_DOS_ESTADOS.instrumental : FRASES_DOS_ESTADOS.semLetra).titulo);
  const paleta = usePaletaDaCapa(track.artworkUrl);

  const [f] = useState(() => {
    const nova = new FisicaDoAcrilico();
    nova.lado = showLyrics ? 1 : 0;
    nova.vira = nova.lado * Math.PI;
    nova.reduzido = menosMovimento();
    return nova;
  });
  const atual = useRef({ size, showLyrics, onChange, semLetra });
  atual.current = { size, showLyrics, onChange, semLetra };
  const cores = useRef<number[] | null>(null);
  const coresAlvo = useRef<number[]>([]);
  const gl = useRef<AcrilicoGl | null>(null);
  const comImagem = useRef(false);
  const acordarRef = useRef<() => void>(() => {});

  useEffect(() => {
    const palco = palcoRef.current, caixa = caixaRef.current, tela = telaRef.current;
    if (!palco || !caixa || !tela) return undefined;
    const raiz = document.documentElement;
    const U = new Float32Array(52);
    let vivo = true, raf = 0, antes = 0, espera = 0, aCompilar = 0, arrasto: Arrasto | null = null, rodando = false;
    let porVer: { x: number; y: number } | null = null, aVer = 0;
    const placa = AcrilicoGl.criar(tela);
    const desistir = () => { semPlaca = true; avisarTodos(); };
    if (!placa) { desistir(); return undefined; }
    const compilar = () => {
      if (!vivo) return;
      const p = placa.pronto();
      if (p === null) { desistir(); return; }
      if (!p) { aCompilar = window.setTimeout(compilar, 40); return; }
      gl.current = placa;
      palco.dispatchEvent(new Event('duotone:placa'));
    };
    f.nasce = 0;
    f.nasceAlvo = raiz.hasAttribute(A_VOAR) ? 0 : 1;

    const desenhar = () => {
      const { size: lado } = atual.current;
      caixa.style.transform = transformDaCaixa(lado, graus(ACRILICO.rotX + f.inclina[0]), graus(ACRILICO.rotY + f.inclina[1]), graus(f.vira), POSE);
      // De lado, a sombra e a cor no chão estreitam com o bloco.
      const deLado = Math.abs(Math.cos(f.vira));
      if (sombraRef.current) sombraRef.current.style.transform = `rotate(7deg) scaleX(${(0.31 + 0.69 * deLado).toFixed(3)})`;
      if (pocaRef.current) pocaRef.current.style.transform = `rotate(7deg) scaleX(${(0.32 + 0.68 * deLado).toFixed(3)})`;
      if (!gl.current || !comImagem.current) return;
      const k = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(2 * ACRILICO.meiaLargura * lado * k), h = Math.round(2 * ACRILICO.meiaAltura * lado * k);
      if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
      const cena = { pivoNaFrente: false, lod: detalhe(placa.lados.capa, lado * k), lodNova: detalhe(placa.lados.nova, lado * k) };
      placa.desenhar(valoresDoAcrilico(f, cena, cores.current ?? coresAlvo.current, U), versoAVista(matrizDoAcrilico(f).M));
      if (!palco.dataset.acrilico) palco.dataset.acrilico = 'vidro';
    };
    const tique = (t: number) => {
      // Antes de largar o `raf`: um `acordar` daqui não pode abrir um segundo ciclo.
      if (porVer) { const p = porVer; porVer = null; seguirORato(p.x, p.y); }
      raf = 0;
      if (!ritmo.desenhar(t)) { raf = requestAnimationFrame(tique); return; }
      const dt = Math.min(0.05, (t - antes) / 1000);
      antes = t;
      let assente = f.avancar(dt, agoraS(), atual.current.showLyrics && !atual.current.semLetra);
      // As cores da luz passam às da capa nova.
      const c = cores.current, alvo = coresAlvo.current;
      if (c && alvo.length) {
        const passo = 1 - Math.exp(-dt * 6);
        let falta = 0;
        for (let i = 0; i < alvo.length; i++) { const d = alvo[i]! - c[i]!; c[i] = c[i]! + d * passo; falta = Math.max(falta, Math.abs(d)); }
        if (falta < 0.004) cores.current = [...alvo]; else assente = false;
      }
      if (f.troca >= 1) { placa.assentarANova(); f.troca = 0; }
      desenhar();
      if (rodando !== f.aVirar) { rodando = f.aVirar; setARodar(rodando); }
      if (!assente) { raf = requestAnimationFrame(tique); return; }
      // Assente: nada corre até o rato, um gesto ou o aviso.
      const falta = f.acordarDaquiA(agoraS());
      window.clearTimeout(espera);
      if (falta !== null) espera = window.setTimeout(acordar, falta * 1000 + 20);
    };
    const acordar = () => {
      if (!vivo || semNinguemAVer()) return;
      ritmo.mexeu(performance.now());
      if (raf) return;
      ritmo.acordou();
      antes = performance.now() - 8;
      raf = requestAnimationFrame(tique);
    };
    acordarRef.current = acordar;

    const naFace = (x: number, y: number): [number, number] => {
      const r = palco.getBoundingClientRect(), { size: lado } = atual.current;
      return ondeNaFace((x - r.left - r.width / 2) / lado, (y - r.top - r.height / 2) / lado, f, false);
    };
    const seguirORato = (x: number, y: number): void => {
      if (f.reduzido || arrasto) return;
      const p = naFace(x, y), perto = p.every((v) => v > -MARGEM_DO_RATO && v < 1 + MARGEM_DO_RATO);
      const [a, b] = f.inclinaAlvo;
      if (perto) f.afundar(p, 1); else f.endireitar();
      if (Math.abs(a - f.inclinaAlvo[0]) + Math.abs(b - f.inclinaAlvo[1]) > 0.002) acordar();
    };
    // Um rato de jogo avisa mil vezes por segundo: mede-se a página uma vez por imagem, e não por aviso.
    const aoMoverORato = (e: PointerEvent) => {
      porVer = { x: e.clientX, y: e.clientY };
      if (raf || aVer) return;
      aVer = requestAnimationFrame(() => {
        aVer = 0;
        const p = porVer;
        porVer = null;
        if (p && vivo) seguirORato(p.x, p.y);
      });
    };
    const aoSairDaJanela = () => { f.endireitar(); acordar(); };

    const aoPremir = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const p = naFace(e.clientX, e.clientY);
      arrasto = { id: e.pointerId, x: e.clientX, y: e.clientY, p, eixo: null, rasto: [[performance.now(), e.clientX]] };
      f.agarrar(p);
      acordar();
    };
    const aoArrastar = (e: PointerEvent) => {
      const a = arrasto;
      if (!a || a.id !== e.pointerId) return;
      // Sem o botão premido não há arrasto: largado fora da capa, o gesto acabou lá.
      if ((e.buttons & 1) === 0) { aoLargar(e); return; }
      const dx = e.clientX - a.x, dy = e.clientY - a.y;
      if (!a.eixo) {
        if (acceptsCubeSwipe(dx, dy)) a.eixo = 'x';
        // Só para baixo ou para cima: um arrasto lento para o lado chega aqui antes dos 12 px de cima.
        else if (f.noPano && Math.hypot(dx, dy) > 8 && Math.abs(dx) <= Math.abs(dy) * 1.4) a.eixo = 'y';
        else return;
        caixa.setPointerCapture?.(e.pointerId);
        caixa.style.cursor = 'grabbing';
      }
      e.preventDefault();
      e.stopPropagation();
      if (a.eixo === 'y') f.puxar(a.p, naFace(e.clientX, e.clientY));
      else {
        a.rasto.push([performance.now(), e.clientX]);
        if (a.rasto.length > 6) a.rasto.shift();
        f.arrastarParaOLado(dx / atual.current.size);
      }
      acordar();
    };
    const aoLargar = (e: PointerEvent) => {
      const a = arrasto;
      if (!a || a.id !== e.pointerId) return;
      arrasto = null;
      caixa.style.cursor = '';
      if (a.eixo === 'x') {
        e.preventDefault();
        e.stopPropagation();
        const [t0, x0] = a.rasto[0]!, [t1, x1] = a.rasto[a.rasto.length - 1]!, { size: lado, showLyrics: letras, onChange: mudar } = atual.current;
        const parada = performance.now() - t1 > PAUSA_QUE_NAO_LANCA_MS || e.type === 'pointercancel';
        const v = parada ? 0 : ((x1 - x0) / Math.max(1, t1 - t0)) * (1000 / lado);
        const pousa = f.largarAVolta((e.clientX - a.x) / lado, v, agoraS()) === 1;
        if (pousa !== letras) mudar(pousa);
      } else f.largar(a.eixo === 'y');
      seguirORato(e.clientX, e.clientY);
      acordar();
    };
    const semArrastoNativo = (e: DragEvent) => e.preventDefault();
    const aoPerderOContexto = (e: Event) => { e.preventDefault(); if (vivo) desistir(); };
    /** O voo de fechar leva uma fotografia do bloco: pedida e lida no mesmo instante. */
    const aoFotografar = () => { if (palco.dataset.acrilico) desenhar(); };

    // A capa pousou (ou outra coisa a levantou): o bloco nasce à volta dela.
    const voo = new MutationObserver(() => {
      if (raiz.hasAttribute(A_VOAR)) return;
      f.nasceAlvo = 1;
      acordar();
    });
    voo.observe(raiz, { attributes: true, attributeFilter: [A_VOAR] });
    const deixarDeOuvir = ouvirAVista(() => { if (!semNinguemAVer()) acordar(); });
    document.addEventListener('pointermove', aoMoverORato, { passive: true });
    raiz.addEventListener('pointerleave', aoSairDaJanela);
    caixa.addEventListener('pointerdown', aoPremir, true);
    caixa.addEventListener('pointermove', aoArrastar, true);
    window.addEventListener('pointerup', aoLargar, true);
    window.addEventListener('pointercancel', aoLargar, true);
    caixa.addEventListener('dragstart', semArrastoNativo, true);
    tela.addEventListener('webglcontextlost', aoPerderOContexto);
    tela.addEventListener('duotone:fotografar', aoFotografar);
    if (rato) { seguirORato(rato.x, rato.y); f.inclina = [f.inclinaAlvo[0], f.inclinaAlvo[1]]; }
    desenhar();
    compilar();
    return () => {
      vivo = false;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(aVer);
      window.clearTimeout(espera);
      window.clearTimeout(aCompilar);
      voo.disconnect();
      deixarDeOuvir();
      document.removeEventListener('pointermove', aoMoverORato);
      raiz.removeEventListener('pointerleave', aoSairDaJanela);
      caixa.removeEventListener('pointerdown', aoPremir, true);
      caixa.removeEventListener('pointermove', aoArrastar, true);
      window.removeEventListener('pointerup', aoLargar, true);
      window.removeEventListener('pointercancel', aoLargar, true);
      caixa.removeEventListener('dragstart', semArrastoNativo, true);
      tela.removeEventListener('webglcontextlost', aoPerderOContexto);
      tela.removeEventListener('duotone:fotografar', aoFotografar);
      gl.current = null;
      placa.largar();
    };
  }, [f]);

  // A imagem da capa. A mesma música com uma imagem melhor troca sem se dar por isso; outra
  // música entra pelo lado do skip, com a sombra da que vem a tapar (a Ocultação, no shader).
  const daMusica = useRef<string | null>(null);
  const oSentido = useRef(sentido);
  oSentido.current = sentido;
  useEffect(() => {
    const palco = palcoRef.current;
    if (!palco) return undefined;
    let vivo = true;
    let imagem: ImageBitmap | null = null;
    const por = () => {
      const placa = gl.current;
      // Largada entretanto (largura 0): já não é esta a música.
      if (!vivo || !placa || !imagem?.width) return;
      // A mesma música com uma imagem melhor, a meio da troca: é a que vem a entrar.
      const aEntrar = f.troca > 0 && daMusica.current === chave;
      if (f.troca > 0 && !aEntrar) { placa.assentarANova(); f.troca = 0; }
      const outra = comImagem.current && daMusica.current !== chave && !semNinguemAVer();
      placa.carregar(outra || aEntrar ? 'nova' : 'capa', imagem);
      if (outra) f.trocar(oSentido.current());
      if (pocaRef.current) pintarAPoca(pocaRef.current, imagem);
      imagem = null;
      daMusica.current = chave;
      comImagem.current = true;
      acordarRef.current();
    };
    palco.addEventListener('duotone:placa', por);
    // Sem a imagem (sem rede, ou de um sítio que não a deixa ler) fica a capa lisa por baixo.
    const falhou = () => { if (!vivo) return; comImagem.current = false; delete palco.dataset.acrilico; };
    if (capa) quadradoDaCapa(capa).then((b) => { imagem = b; por(); }).catch(falhou);
    else falhou();
    return () => { vivo = false; palco.removeEventListener('duotone:placa', por); };
  }, [capa, chave, f]);

  // As capas da seguinte e da anterior, prontas antes do skip (31/12).
  const shuffle = usePlayer((s) => s.shuffle), repetir = usePlayer((s) => s.repeatMode);
  useEffect(() => {
    let vivo = true;
    const t = window.setTimeout(() => {
      if (semNinguemAVer()) return;
      const p = usePlayer.getState();
      const faixas = [p.proximaFaixa(), p.faixaAnterior()].filter((x): x is Track => !!x && x.source !== 'podcast');
      void garantirCatalogo(faixas).then(async () => {
        const uris = await Promise.all(faixas.map((x) => capaQueVaiAparecer(comCatalogo(x))));
        if (!vivo) return;
        ficarCom([capa, ...uris]);
        for (const uri of uris) if (uri && vivo) await quadradoDaCapa(uri).catch(() => {});
      }).catch(() => {});
    }, PREPARAR_DEPOIS_MS);
    return () => { vivo = false; window.clearTimeout(t); };
  }, [chave, capa, shuffle, repetir]);
  useEffect(() => () => ficarCom([]), []);

  useEffect(() => {
    if (!paleta && coresAlvo.current.length) return;
    coresAlvo.current = coresDoAcrilico(paleta);
    cores.current ??= [...coresAlvo.current];
    acordarRef.current();
  }, [paleta]);

  const musicaDaLetra = useRef(chave);
  useEffect(() => {
    f.mudarLetra(semLetra, musicaDaLetra.current !== chave, agoraS());
    musicaDaLetra.current = chave;
    acordarRef.current();
  }, [semLetra, chave, f]);
  useEffect(() => {
    const palco = palcoRef.current;
    if (!semLetra || !palco) return undefined;
    const por = () => { gl.current?.carregar('letras', imprimir(aviso)); acordarRef.current(); };
    por();
    palco.addEventListener('duotone:placa', por);
    return () => palco.removeEventListener('duotone:placa', por);
  }, [semLetra, aviso]);

  // O lado mudou por outra porta (os pontos, o teclado, outra música).
  useEffect(() => {
    f.virarPara(showLyrics ? 1 : 0, agoraS());
    // Com menos movimento não roda: a face nova acende-se.
    if (f.reduzido) palcoRef.current?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 200 });
    acordarRef.current();
  }, [showLyrics, f]);
  useLayoutEffect(() => { acordarRef.current(); }, [size]);

  const meio = size * ACRILICO.meiaEspessura;
  const comLetra = (showLyrics || aRodar) && !semLetra;
  const largura = 2 * ACRILICO.meiaLargura * size, altura = 2 * ACRILICO.meiaAltura * size;
  return (
    <div data-dt="m3-palco" ref={palcoRef} style={{ width: size, height: size, perspective: `${Math.round(size * ACRILICO.perspectiva)}px` }}>
      <div data-dt="m3-chao" aria-hidden="true" style={{ width: size, height: size }}>
        <canvas data-dt="ac-poca" ref={pocaRef} style={{ left: size * -0.02, top: size * 0.74, width: size * 1.12, height: size * 0.5 }} />
        <div data-dt="m3-sombra" ref={sombraRef} style={{ left: size * 0.06, top: size * 0.9, width: size * 0.98, height: size * 0.17, opacity: 0.8, transform: 'rotate(7deg)' }} />
      </div>
      <canvas data-dt="ac-vidro" data-efeito="acrilico" ref={telaRef} aria-hidden="true"
        style={{ width: largura, height: altura, left: (size - largura) / 2, top: (size - altura) / 2 }} />
      <div data-dt="m3-caixa" ref={caixaRef} role="group" tabIndex={0}
        aria-label={!showLyrics ? 'Album artwork' : semLetra ? aviso : 'Lyrics'}
        aria-roledescription="Drag sideways to turn"
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) { e.preventDefault(); onChange(!showLyrics); }
          else if (e.key === 'Escape' && showLyrics) { e.preventDefault(); onChange(false); }
        }}
        style={{ width: size, height: size }}>
        <div data-dt="m3-face ac-frente" aria-hidden={showLyrics} style={{ transform: `translateZ(${meio}px)` }}>
          <GlitchArtwork uri={capa} lado={size} modo="off" intensidade="normal" raio={0} />
        </div>
        <div data-dt="m3-face ac-verso" aria-hidden={!showLyrics}
          style={{ transform: `rotateY(180deg) translateZ(${meio + 1}px)`, pointerEvents: showLyrics && !aRodar ? 'auto' : 'none' }}>
          {/* O que voa de volta à barra se o Now Playing fechar com o verso à frente. */}
          {capa ? <img data-dt="m3-verso-capa ac-verso-capa" src={capa} alt="" /> : null}
          {comLetra ? (
            <View style={[StyleSheet.absoluteFill, { padding: Math.round(size * 0.034) }]}>
              <LyricsView key={chave} track={track} visible={showLyrics && !aRodar} />
            </View>
          ) : null}
        </div>
      </div>
    </div>
  );
}
