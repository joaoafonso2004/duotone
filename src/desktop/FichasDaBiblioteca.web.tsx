import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { create } from 'zustand';
import { FICHAS_DA_BIBLIOTECA, type FichaDaBiblioteca } from '../lib/fichasDaBiblioteca';
import { getFichaDaBiblioteca, setFichaDaBiblioteca } from '../lib/prefs';
import type { Route } from './rotas';
import { COR, ESP, FONT, RAIO } from './tokens.web';
import { marcar } from './ui.web';

/**
 * A Library do PC (8/12, com o Palco da Home, `docs/home-pc-palco-maquete.html`): a
 * lateral deixa de ter Artists, e "Playlists" passa a "Library", como o separador do
 * iPhone (`.claude/decisoes/interface-ios.md`, "A Home A … e a Library"). As três
 * páginas de sempre (Playlists, Artists e os álbuns guardados) ficam, e cada uma tem
 * as fichas Playlists · Artists · Albums por baixo do título.
 *
 * A ficha onde se estava guarda-se no aparelho (a mesma `pref:fichaDaBiblioteca` do
 * iPhone, só do aparelho): a Library da lateral volta a ela, mesmo depois de fechar a app.
 */

/** A rota de cada ficha: as páginas não mudaram de nome. */
export const ROTA_DA_FICHA: Record<FichaDaBiblioteca, 'playlists' | 'artists' | 'albuns' | 'podcasts'> = {
  playlists: 'playlists', artistas: 'artists', albuns: 'albuns', podcasts: 'podcasts',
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

/** Uma ficha do PC (as da Home; as da Library eram assim até 19/12): a escolhida a branco. */
export function FichaDoPc({ on, rotulo, aoPremir }: { on: boolean; rotulo: string; aoPremir: () => void }) {
  return <Pressable {...marcar('premir')} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={aoPremir}
    style={({ hovered }: any) => [estilos.ficha, on ? estilos.fichaOn : hovered && estilos.fichaHover]}>
    <Text style={[estilos.fichaTexto, on && { color: COR.fundo }]}>{rotulo}</Text>
  </Pressable>;
}

type Risca = { x: number; largura: number };
/** Onde a risca estava na última página da Library: a seguinte começa aí e desliza. */
let ultimaRisca: Risca | null = null;

/**
 * As secções da Library por baixo do título das páginas, em abas de texto (19/12, o
 * João não gostava das pílulas: escolheu a A · Abas em texto de
 * `docs/library-fichas-maquete.html`). É a forma das `AbasEmTexto` (as "All ·
 * Favourites" dos Artists), com a risca branca por baixo da escolhida.
 *
 * Cada secção é uma página, por isso as abas montam-se de novo a cada troca. Para a
 * risca deslizar em vez de aparecer no sítio novo, a página nova desenha-a primeiro
 * onde a outra a deixou (`ultimaRisca`) e só depois a leva para a sua aba; o
 * `desliza` (a regra de CSS dos separadores) faz o caminho. Sem medidas ainda não se
 * desenha nada: uma risca em 0 a saltar para o sítio era pior do que não a ter.
 */
export function FichasDaBiblioteca({ valor, navigate }: { valor: FichaDaBiblioteca; navigate: (r: Route) => void }) {
  useFichaDaBiblioteca(valor);
  const [medidas, setMedidas] = useState<Partial<Record<FichaDaBiblioteca, Risca>>>({});
  const [risca, setRisca] = useState<Risca | null>(ultimaRisca);
  const aqui = medidas[valor];
  useEffect(() => {
    if (!aqui) return;
    ultimaRisca = aqui;
    // Dois fotogramas: o primeiro pinta a risca onde a outra página a deixou.
    let segundo = 0;
    const primeiro = requestAnimationFrame(() => { segundo = requestAnimationFrame(() => setRisca(aqui)); });
    return () => { cancelAnimationFrame(primeiro); cancelAnimationFrame(segundo); };
  }, [aqui?.x, aqui?.largura]);
  return <View accessibilityRole={'tablist' as any} accessibilityLabel="Library" style={estilosDasAbas.abas}>
    {risca ? <View pointerEvents="none" {...marcar('desliza')}
      style={[estilosDasAbas.risca, { width: risca.largura, transform: [{ translateX: risca.x }] }]} /> : null}
    {FICHAS_DA_BIBLIOTECA.map(({ id, rotulo }) => {
      const aberta = id === valor;
      return <Pressable key={id} {...marcar('premir')} accessibilityRole={'tab' as any} accessibilityState={{ selected: aberta }}
        onLayout={(e: any) => {
          const { x, width } = e.nativeEvent.layout;
          setMedidas((m) => (m[id]?.x === x && m[id]?.largura === width ? m : { ...m, [id]: { x, largura: width } }));
        }}
        onPress={() => { if (!aberta) navigate({ name: ROTA_DA_FICHA[id] }); }} style={estilosDasAbas.aba}>
        {({ hovered, focused }: any) => <Text style={[estilosDasAbas.abaTexto, (aberta || hovered || focused) && { color: COR.texto }]}>{rotulo}</Text>}
      </Pressable>;
    })}
  </View>;
}

const estilosDasAbas = StyleSheet.create({
  // As medidas das `AbasEmTexto` (ui.web.tsx), sem a margem: aqui já estão na do título.
  abas: { flexDirection: 'row', alignItems: 'stretch', gap: 26, height: 40, boxShadow: 'inset 0 -1px 0 rgba(233,234,238,.07)' } as any,
  aba: { justifyContent: 'flex-end', paddingBottom: 11 },
  abaTexto: { fontFamily: FONT.display, fontSize: 16, fontWeight: '650' as any, color: COR.textoMedio },
  risca: { position: 'absolute', left: 0, bottom: 0, height: 2, borderRadius: 1, backgroundColor: COR.texto },
});

export const estilos = StyleSheet.create({
  fichas: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm },
  ficha: { height: 32, borderRadius: RAIO.pilula, paddingHorizontal: 14, justifyContent: 'center',
    backgroundColor: 'rgba(20,20,26,.72)', borderWidth: 1, borderColor: COR.linha },
  fichaOn: { backgroundColor: COR.texto, borderColor: 'transparent' },
  fichaHover: { backgroundColor: 'rgba(28,28,36,.86)' },
  fichaTexto: { fontFamily: FONT.body, fontSize: 13, fontWeight: '600', color: COR.texto },
});
