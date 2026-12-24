import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { create } from 'zustand';
import { FICHAS_DA_BIBLIOTECA, type FichaDaBiblioteca } from '../lib/fichasDaBiblioteca';
import { getFichaDaBiblioteca, setFichaDaBiblioteca } from '../lib/prefs';
import { semNinguemAVer } from './aVista.web';
import type { Route } from './rotas';
import { COR, FONT } from './tokens.web';
import { marcar } from './ui.web';

/**
 * A Library do PC (8/12, com o Palco da Home, `docs/home-pc-palco-maquete.html`): a
 * lateral deixa de ter Artists, e "Playlists" passa a "Library", como o separador do
 * iPhone (`.claude/decisoes/interface-ios.md`, "A Home A … e a Library"). As três
 * páginas de sempre (Playlists, Artists e os álbuns guardados) ficam, e cada uma tem
 * as secções Playlists · Artists · Albums por baixo do título (em abas de texto desde 19/12).
 *
 * A ficha onde se estava guarda-se no aparelho (a mesma `pref:fichaDaBiblioteca` do
 * iPhone, só do aparelho): a Library da lateral volta a ela, mesmo depois de fechar a app.
 */

/** A rota de cada ficha: as páginas não mudaram de nome. */
export const ROTA_DA_FICHA: Record<FichaDaBiblioteca, 'playlists' | 'artists' | 'albuns' | 'podcasts' | 'ficheiros'> = {
  playlists: 'playlists', artistas: 'artists', albuns: 'albuns', podcasts: 'podcasts', ficheiros: 'ficheiros',
};

const useFicha = create<{ ficha: FichaDaBiblioteca }>(() => ({ ficha: 'playlists' }));
let lida = false;
/** Uma página da Library aberta antes de a leitura chegar ganha a ela. */
let escolheu = false;
/** A última que se escreveu no aparelho: só se escreve outra vez quando muda. */
let gravada: FichaDaBiblioteca | null = null;

/** Lê a ficha guardada uma vez (a lateral, ao montar). */
export function lerFichaDaBiblioteca(): void {
  if (lida) return;
  lida = true;
  void getFichaDaBiblioteca().then((f) => { if (!escolheu) useFicha.setState({ ficha: f }); }).catch(() => {});
}

/** Para onde vai a Library da lateral: a ficha onde se estava. */
export function rotaDaBiblioteca(): Route {
  return { name: ROTA_DA_FICHA[useFicha.getState().ficha] };
}

/** Estar numa página da Library é escolher a ficha dela: a lateral volta para lá. */
export function useFichaDaBiblioteca(ficha: FichaDaBiblioteca): void {
  useEffect(() => {
    escolheu = true;
    if (useFicha.getState().ficha !== ficha) useFicha.setState({ ficha });
    if (gravada === ficha) return;
    gravada = ficha;
    void setFichaDaBiblioteca(ficha).catch(() => {});
  }, [ficha]);
}

type Risca = { x: number; largura: number };
/** Onde a risca estava em cada grupo de abas que vive em várias páginas (a Library). */
const ultimaRisca = new Map<string, Risca>();

/** Uma aba. Com `acao` é um botão no meio delas (o "Your 2026" da Home): não fica escolhida. */
export type AbaDoPc<T extends string> = { id: T; rotulo: string; acao?: () => void; emCor?: boolean; rotuloAcessivel?: string };

/**
 * Abas em texto com a risca branca por baixo da escolhida, que desliza para a seguinte
 * (19/12, o João não gostava das pílulas: a A · Abas em texto de
 * `docs/library-fichas-maquete.html`, na Library e na Home). São as medidas das
 * `AbasEmTexto` (as "All · Favourites" dos Artists), e o caminho da risca é o `desliza`
 * dos separadores (CSS).
 *
 * Com `memoria`, as abas vivem em várias páginas (cada secção da Library é uma) e
 * montam-se de novo a cada troca: a página nova desenha a risca onde a outra a deixou
 * e, dois fotogramas depois, leva-a para a sua aba. Sem medidas ainda não se desenha
 * nada: uma risca em 0 a saltar para o sítio era pior do que não a ter.
 *
 * As medidas leem-se todas do DOM de uma vez (21/12, o João: "a barra não está a seguir
 * corretamente"). O `onLayout` do RNW vem de um ResizeObserver, que só avisa quando uma
 * aba muda de TAMANHO: quando o "Your 2026" chegava depois das outras, Mixes e New andavam
 * para a direita sem aviso, e a risca ficava uma aba atrás. Agora qualquer `onLayout`, e
 * qualquer mudança na lista das abas, mede todas.
 */
export function AbasComRisca<T extends string>({ abas, valor, aoEscolher, aoTocarNaEscolhida, memoria, semLinha, rotulo }: {
  abas: readonly AbaDoPc<T>[];
  valor: T;
  aoEscolher: (id: T) => void;
  aoTocarNaEscolhida?: (id: T) => void;
  memoria?: string;
  /** Sem a linha fina de baixo (no topo da Home, as abas não ocupam a largura toda). */
  semLinha?: boolean;
  rotulo?: string;
}) {
  const [medidas, setMedidas] = useState<Partial<Record<string, Risca>>>({});
  const [risca, setRisca] = useState<Risca | null>(memoria ? ultimaRisca.get(memoria) ?? null : null);
  const nos = useRef(new Map<string, HTMLElement>());
  const chaveDasAbas = abas.map((a) => `${a.id}${a.acao ? '*' : ''}`).join('|');
  const medirTodas = () => {
    const novas: Partial<Record<string, Risca>> = {};
    for (const a of abas) {
      const no = a.acao ? null : nos.current.get(a.id);
      if (no) novas[a.id] = { x: no.offsetLeft, largura: no.offsetWidth };
    }
    setMedidas((m) => (abas.every((a) => m[a.id]?.x === novas[a.id]?.x && m[a.id]?.largura === novas[a.id]?.largura) ? m : novas));
  };
  useLayoutEffect(medirTodas, [chaveDasAbas]);
  const aqui = medidas[valor];
  useEffect(() => {
    if (!aqui) return;
    if (memoria) ultimaRisca.set(memoria, aqui);
    // Dois fotogramas: o primeiro pinta a risca onde estava.
    let segundo = 0;
    const primeiro = requestAnimationFrame(() => { segundo = requestAnimationFrame(() => setRisca(aqui)); });
    return () => { cancelAnimationFrame(primeiro); cancelAnimationFrame(segundo); };
  }, [aqui?.x, aqui?.largura]);
  return <View accessibilityRole={'tablist' as any} accessibilityLabel={rotulo} style={[estilosDasAbas.abas, semLinha && estilosDasAbas.semLinha]}>
    {risca ? <View pointerEvents="none" {...marcar('desliza')}
      style={[estilosDasAbas.risca, { width: risca.largura, transform: [{ translateX: risca.x }] }]} /> : null}
    {abas.map((a) => {
      const aberta = !a.acao && a.id === valor;
      return <Pressable key={a.id} {...marcar('premir')} accessibilityRole={(a.acao ? 'button' : 'tab') as any}
        accessibilityLabel={a.rotuloAcessivel} accessibilityState={a.acao ? undefined : { selected: aberta }}
        ref={(no: any) => { if (no) nos.current.set(a.id, no as HTMLElement); else nos.current.delete(a.id); }}
        onLayout={medirTodas}
        onPress={() => { if (a.acao) a.acao(); else if (aberta) aoTocarNaEscolhida?.(a.id); else aoEscolher(a.id); }} style={estilosDasAbas.aba}>
        {({ hovered, focused }: any) => <Text ref={a.emCor ? andarDevagar as any : undefined} {...(a.emCor ? marcar('palavra-do-ano') : {})}
          style={[estilosDasAbas.abaTexto, (aberta || hovered || focused) && { color: COR.texto }]}>{a.rotulo}</Text>}
      </Pressable>;
    })}
  </View>;
}

/**
 * A cor do "Your 2026" avança 15 vezes por segundo (22/12). A animação do CSS repintava a
 * palavra, e com ela a janela, a cada refresco do ecrã (165 por segundo no do João), sempre
 * que a Home estava aberta. Anda 12 px por segundo: de 15 em 15 avos não se vê a diferença.
 * A animação continua a ser a da casca (com o Reduce Motion não há nenhuma); só o relógio muda.
 */
const PASSO_DA_COR_MS = 1000 / 15;
let relogioDaCor: ReturnType<typeof setInterval> | null = null;
function andarDevagar(no: HTMLElement | null): void {
  if (relogioDaCor) { clearInterval(relogioDaCor); relogioDaCor = null; }
  if (!no || typeof no.getAnimations !== 'function') return;
  let anima: Animation | undefined;
  const passo = () => {
    if (semNinguemAVer()) return;
    // Com a Home guardada (fora da vista) a animação acaba, e ao voltar é outra.
    if (!anima || anima.playState === 'idle') { anima = no.getAnimations()[0]; anima?.pause(); }
    if (anima) anima.currentTime = Number(anima.currentTime ?? 0) + PASSO_DA_COR_MS;
  };
  passo();
  relogioDaCor = setInterval(passo, PASSO_DA_COR_MS);
}

/** As secções da Library por baixo do título das páginas (Playlists · Artists · Albums · Podcasts). */
export function FichasDaBiblioteca({ valor, navigate }: { valor: FichaDaBiblioteca; navigate: (r: Route) => void }) {
  useFichaDaBiblioteca(valor);
  return <AbasComRisca abas={FICHAS_DA_BIBLIOTECA} valor={valor} memoria="biblioteca" rotulo="Library"
    aoEscolher={(id) => navigate({ name: ROTA_DA_FICHA[id] })} />;
}

const estilosDasAbas = StyleSheet.create({
  // As medidas das `AbasEmTexto` (ui.web.tsx), sem a margem: aqui já estão na do título.
  abas: { flexDirection: 'row', alignItems: 'stretch', gap: 26, height: 40, boxShadow: 'inset 0 -1px 0 rgba(233,234,238,.07)' } as any,
  semLinha: { boxShadow: 'none' } as any,
  aba: { justifyContent: 'flex-end', paddingBottom: 11 },
  abaTexto: { fontFamily: FONT.display, fontSize: 16, fontWeight: '650' as any, color: COR.textoMedio },
  risca: { position: 'absolute', left: 0, bottom: 0, height: 2, borderRadius: 1, backgroundColor: COR.texto },
});
