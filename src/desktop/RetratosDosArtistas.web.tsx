import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useFotoDoArtista } from '../hooks/useVizinhancaDoArtista';
import { fotoNoTamanho } from '../lib/catalogo';
import type { Track } from '../types';
import { CapaDuotone } from './duotone.web';
import { COR } from './tokens.web';
import { capaDaFaixa, marcar, PlayDoCartao } from './ui.web';

/**
 * Os retratos dos Artists do PC (30/10, passo 4 de `docs/PLANO-ELEVAR-PC.md`;
 * maquete `docs/pc-elevar-maquete.html`): o artista é um disco. O retrato é
 * redondo e a dois tons (a cor volta com o rato no cartão), e por trás dele
 * está um vinil, com a capa de uma música dele no centro, que sai para o lado
 * e roda ao passar o rato. O cartão "Most played" à frente da grelha saiu a 22/12:
 * repetia o primeiro artista dela.
 *
 * Nada novo vai à rede: a foto é a do catálogo que a grelha já pedia (e que
 * fica no aparelho).
 */

const LADO = 200;

/** A foto do catálogo a 250 px; sem ela, a capa de uma música dele. */
function imagemDoArtista(foto: string | null, faixa: Track | undefined): string | null {
  return foto ? fotoNoTamanho(foto, 250) : faixa ? capaDaFaixa(faixa) : null;
}

/**
 * O retrato de um cartão. `filhos` são o que fica por cima (o ponto de
 * lançamento novo e o coração), em posições do quadrado de 200 px. `aoMontar`
 * entrega o nó DOM do retrato a quem o quiser levar numa viagem (`viajar`).
 */
export function RetratoDoArtista({ nome, faixas, aoMontar, aoTocar, children }: {
  nome: string; faixas: readonly Track[]; aoMontar?: (no: HTMLElement | null) => void; children?: React.ReactNode;
  /** O play que sobe no canto (30/10): toca as músicas dele da biblioteca. */
  aoTocar?: () => void;
}) {
  const foto = useFotoDoArtista(nome);
  const imagem = imagemDoArtista(foto, faixas[0]);
  // A capa do vinil é de outra música dele, se houver.
  const disco = faixas[1] ? capaDaFaixa(faixas[1]) : faixas[0] ? capaDaFaixa(faixas[0]) : null;
  return <View style={estilos.quadro}>
    <View {...marcar('vinil')} style={estilos.vinil} aria-hidden pointerEvents="none">
      {disco ? <View style={estilos.rotulo}><CapaDuotone uri={disco} viva style={{ borderRadius: 100 }} /></View> : null}
      <View style={estilos.furo} />
    </View>
    <View ref={aoMontar as any} style={estilos.retrato}>
      <CapaDuotone uri={imagem} brilho style={{ borderRadius: LADO / 2 }} />
    </View>
    {aoTocar ? <PlayDoCartao aoTocar={aoTocar} rotulo={`Play ${nome}`} /> : null}
    {children}
  </View>;
}

const estilos = StyleSheet.create({
  quadro: { width: LADO, height: LADO },
  retrato: { position: 'absolute', left: 0, top: 0, width: LADO, height: LADO, borderRadius: LADO / 2, overflow: 'hidden', zIndex: 2,
    boxShadow: '0 14px 30px rgba(0,0,0,.45)' } as any,
  // O vinil por trás do retrato: um pouco mais pequeno, para só aparecer ao sair.
  vinil: { position: 'absolute', left: 10, top: 10, width: LADO - 20, height: LADO - 20, borderRadius: LADO, zIndex: 1,
    backgroundImage: 'conic-gradient(#060608, #26262c, #060608 18%, #1f1f25 32%, #060608 50%, #2a2a31 68%, #060608 84%, #26262c, #060608)',
    boxShadow: '0 8px 20px rgba(0,0,0,.5)', alignItems: 'center', justifyContent: 'center' } as any,
  rotulo: { width: 80, height: 80, borderRadius: 40, overflow: 'hidden' },
  furo: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: '#060608' },
});
