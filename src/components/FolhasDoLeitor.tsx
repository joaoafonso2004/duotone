import React, { useEffect } from 'react';
import {
  esquecerAsFolhasDoLeitor, fecharFolhaDoLeitor, fecharMenuDoLeitor, menuDoLeitorFechado, useFolhasDoLeitor, type FolhaDoLeitor,
} from '../state/folhasDoLeitor';
import { contextoDaRecomendacaoAtual, usePlayer } from '../state/player';
import { AddToPlaylistSheet } from './AddToPlaylistSheet';
import { EqualizadorSheet } from './EqualizadorSheet';
import { FolhaDoCorte } from './FolhaDoCorte';
import { FolhaDoTemporizador } from './FolhaDoTemporizador';
import { FolhaSobreAMusica } from './FolhaSobreAMusica';
import { MenuFlutuante } from './MenuFlutuante';
import type { PlayerAction } from './PlayerActionsSheet';
import { RecommendationPreferences } from './RecommendationPreferences';
import { ShareFriendSheet } from './ShareFriendSheet';

const fechar: Record<FolhaDoLeitor, () => void> = {
  playlist: () => fecharFolhaDoLeitor('playlist'),
  sono: () => fecharFolhaDoLeitor('sono'),
  partilhar: () => fecharFolhaDoLeitor('partilhar'),
  recomendacoes: () => fecharFolhaDoLeitor('recomendacoes'),
  sobre: () => fecharFolhaDoLeitor('sobre'),
  corte: () => fecharFolhaDoLeitor('corte'),
  eq: () => fecharFolhaDoLeitor('eq'),
};

/** O menu "…" do leitor e as folhas dele. O leitor não se redesenha quando uma abre (`state/folhasDoLeitor.ts`). */
export function FolhasDoLeitor({ accoes }: {
  /** As linhas do menu, lidas a cada desenho dele: abrir o menu lê-as outra vez. */
  accoes: () => PlayerAction[];
}) {
  const { menu, ancora, aberta } = useFolhasDoLeitor();
  const current = usePlayer((s) => s.current);
  useEffect(() => esquecerAsFolhasDoLeitor, []);
  return (
    <>
      <MenuFlutuante visivel={menu} ancora={ancora} aoFechar={fecharMenuDoLeitor} aoFechado={menuDoLeitorFechado} accoes={accoes()} />
      <AddToPlaylistSheet visible={aberta === 'playlist'} track={current} onClose={fechar.playlist} />
      {/* O temporizador dos botões de baixo (15/11; a folha é de 28/12). */}
      <FolhaDoTemporizador visible={aberta === 'sono'} onClose={fechar.sono} />
      <ShareFriendSheet visible={aberta === 'partilhar'} itemType="track" item={current} onClose={fechar.partilhar} />
      <RecommendationPreferences visible={aberta === 'recomendacoes'} track={current} reason={contextoDaRecomendacaoAtual()?.reason} onClose={fechar.recomendacoes} />
      {/* O About da música que toca (26/11, item 22), e o início e o fim dela (1/12, lib/corteDaFaixa.ts). */}
      <FolhaSobreAMusica visible={aberta === 'sobre'} track={current} onClose={fechar.sobre} />
      <FolhaDoCorte visible={aberta === 'corte'} track={current} onClose={fechar.corte} />
      <EqualizadorSheet visible={aberta === 'eq'} onClose={fechar.eq} />
    </>
  );
}
