import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import {
  PAUSA_ATE_SAIR_MS, presencaDaFaixa, presencaMudou, type ActividadeDoDiscord,
} from '../lib/presencaDoDiscord';
import { useOuvirJuntos } from '../state/ouvirJuntos';
import { usePlayer } from '../state/player';

/**
 * Publica no Discord o que está a tocar.
 *
 * ## Onde corre
 *
 * Só no PC, e só quando a ponte existe. O Discord expõe-se por um socket
 * local; no iPhone não há nenhum para abrir, e por isso o efeito nem chega a
 * subscrever a store -- não é uma funcionalidade desligada, é uma que não pode
 * existir ali.
 *
 * ## Porque subscreve a store à mão
 *
 * Com `usePlayer(s => ...)` isto redesenhava a cada tique da barra de
 * progresso -- e a posição é justamente o que NÃO deve provocar um envio (ver
 * `presencaMudou`). Com uma subscrição directa, nada nesta árvore volta a
 * renderizar por causa do Discord.
 *
 * ## Falhar é o normal
 *
 * O Discord fechado não é um erro: a ponte devolve `false`, isto desiste em
 * silêncio, e a música continua. Nada aqui pode partir a reprodução.
 */
/**
 * O que a ponte respondeu da última vez, para as Definições do PC dizerem se o
 * Discord está mesmo a mostrar a música (lib/efeitoDasDefinicoes.ts). A ponte
 * já devolvia se a presença pegou; ninguém guardava a resposta, e a opção
 * ligada com o Discord fechado parecia partida.
 */
export const useEstadoDoDiscord = create<{ estado: 'a-mostrar' | 'sem-musica' | 'discord-fechado' | null }>(
  () => ({ estado: null }),
);

export function usePresencaDoDiscord(ligado: boolean, appId: string): void {
  const ultima = useRef<ActividadeDoDiscord | null>(null);

  useEffect(() => {
    const ponte = typeof window !== 'undefined'
      ? window.duotoneDesktop?.definirPresencaNoDiscord
      : undefined;
    if (Platform.OS !== 'web' || !ponte) return;

    // Desligar TEM de limpar o que já lá está, e não só parar de enviar: uma
    // presença fica no perfil até alguém a tirar.
    if (!ligado || !appId) {
      if (ultima.current) { ultima.current = null; void ponte(null, null).catch(() => {}); }
      useEstadoDoDiscord.setState({ estado: null });
      return;
    }

    // Em pausa, o cartão sai ao fim de um minuto (`PAUSA_ATE_SAIR_MS`): ninguém mexe na
    // store durante uma pausa, por isso um relógio volta a publicar no prazo. Ao ligar sem
    // nada a tocar (a última música carregada ao abrir a app) conta como parada há muito.
    let pausadaDesde: number | null = usePlayer.getState().isPlaying ? null : 0;
    let prazo: ReturnType<typeof setTimeout> | null = null;
    const publicar = () => {
      const p = usePlayer.getState();
      if (p.isPlaying) pausadaDesde = null;
      else if (pausadaDesde === null) pausadaDesde = Date.now();
      if (prazo) { clearTimeout(prazo); prazo = null; }
      if (pausadaDesde) {
        const falta = pausadaDesde + PAUSA_ATE_SAIR_MS - Date.now();
        if (falta > 0) prazo = setTimeout(publicar, falta + 50);
      }
      const juntos = useOuvirJuntos.getState();
      // O Jam (o "Participar" do Discord) só onde a casca o recebe. A do Tauri tem-no
      // outra vez desde 21/12 (desktop/src/discord.rs); sem ele, sempre "A ouvir".
      const comJoin = !!window.duotoneDesktop?.onDiscordJoin;
      const jam = comJoin && juntos.sessao && !juntos.sessao.acabouEm
        ? { sessao: juntos.sessao.id, membros: juntos.membros.length }
        : null;
      const actividade = presencaDaFaixa(
        p.current,
        {
          aTocar: p.isPlaying,
          posicaoMs: p.positionMs,
          duracaoMs: p.durationMs || null,
          agora: Date.now(),
          pausadaDesde,
        },
        tituloDaFaixa,
        displayArtist,
        jam,
      );
      if (!presencaMudou(ultima.current, actividade)) return;
      ultima.current = actividade;
      void ponte(appId, actividade as unknown as Record<string, unknown> | null)
        .then((pegou) => {
          useEstadoDoDiscord.setState({
            estado: !pegou ? 'discord-fechado' : actividade ? 'a-mostrar' : 'sem-musica',
          });
        })
        .catch(() => useEstadoDoDiscord.setState({ estado: 'discord-fechado' }));
    };

    publicar();
    const pararPlayer = usePlayer.subscribe(publicar);
    const pararJam = useOuvirJuntos.subscribe(publicar);
    return () => {
      if (prazo) clearTimeout(prazo);
      pararPlayer();
      pararJam();
      // Ao sair, limpa. Fechar a app com a presença de pé deixava-a lá até o
      // Discord dar pela ligação morta.
      ultima.current = null;
      void ponte(null, null).catch(() => {});
    };
  }, [ligado, appId]);
}
