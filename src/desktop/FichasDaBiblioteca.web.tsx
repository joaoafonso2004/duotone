import React, { useEffect } from 'react';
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

/** Uma ficha do PC (as da Home e as da Library): a escolhida a branco. */
export function FichaDoPc({ on, rotulo, aoPremir }: { on: boolean; rotulo: string; aoPremir: () => void }) {
  return <Pressable {...marcar('premir')} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={aoPremir}
    style={({ hovered }: any) => [estilos.ficha, on ? estilos.fichaOn : hovered && estilos.fichaHover]}>
    <Text style={[estilos.fichaTexto, on && { color: COR.fundo }]}>{rotulo}</Text>
  </Pressable>;
}

/** As fichas Playlists · Artists · Albums, por baixo do título das três páginas. */
export function FichasDaBiblioteca({ valor, navigate }: { valor: FichaDaBiblioteca; navigate: (r: Route) => void }) {
  useFichaDaBiblioteca(valor);
  return <View style={estilos.fichas}>
    {FICHAS_DA_BIBLIOTECA.map(({ id, rotulo }) => (
      <FichaDoPc key={id} on={id === valor} rotulo={rotulo}
        aoPremir={() => { if (id !== valor) navigate({ name: ROTA_DA_FICHA[id] }); }} />
    ))}
  </View>;
}

export const estilos = StyleSheet.create({
  fichas: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm },
  ficha: { height: 32, borderRadius: RAIO.pilula, paddingHorizontal: 14, justifyContent: 'center',
    backgroundColor: 'rgba(20,20,26,.72)', borderWidth: 1, borderColor: COR.linha },
  fichaOn: { backgroundColor: COR.texto, borderColor: 'transparent' },
  fichaHover: { backgroundColor: 'rgba(28,28,36,.86)' },
  fichaTexto: { fontFamily: FONT.body, fontSize: 13, fontWeight: '600', color: COR.texto },
});
