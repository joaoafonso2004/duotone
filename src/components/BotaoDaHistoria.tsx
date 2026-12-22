import React from 'react';
import { abrirHistoriaDoAno } from './HistoriaDoAno';
import { PilulaDeMetal } from './PlayDeMetal';

/**
 * "Watch your 2026": a entrada da story do ano no Year in review (iPhone e PC). O metal dos
 * plays da app (22/12), como o "26" do perfil: tinha um gradiente seu, do metal de antes.
 */
export function BotaoDaHistoria({ ano, style }: { ano: number; style?: object }) {
  return <PilulaDeMetal icone="play" rotulo={`Watch your ${ano}`} onPress={() => abrirHistoriaDoAno(ano)} altura={48} barra style={style} />;
}
