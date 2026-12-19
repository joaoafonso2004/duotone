import React from 'react';
import { FICHAS_DA_BIBLIOTECA, type FichaDaBiblioteca } from '../lib/fichasDaBiblioteca';
import { AbasDeTexto } from './AbasDeTexto';

/**
 * As secções da Library (Playlists · Artists · Albums · Podcasts) em abas de texto
 * (19/12, a A · Abas em texto de `docs/library-fichas-maquete.html`). Tocar na
 * escolhida não faz nada. A peça é a `AbasDeTexto`, a mesma da Home.
 */
export function AbasDaBiblioteca({ valor, aoEscolher }: { valor: FichaDaBiblioteca; aoEscolher: (f: FichaDaBiblioteca) => void }) {
  return <AbasDeTexto abas={FICHAS_DA_BIBLIOTECA} valor={valor} aoEscolher={aoEscolher} />;
}
