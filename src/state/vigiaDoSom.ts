import { AppState, Platform } from 'react-native';
import { AMOSTRA_DO_SOM_MS, vigiarOSom, type EstadoDoSom } from '../lib/falhasCaladas';
import { registarNaSaudeDaApp } from '../lib/playbackDiagnostics';
import { useConnectivity } from './connectivity';
import { registarFalhaCalada } from './falhasCaladas';
import { usePlayer } from './player';

/**
 * A música que diz que toca e não anda (25/12). Uma amostra de 20 em 20 segundos, só
 * enquanto toca: em pausa não há relógio nenhum. No iPhone com o ecrã desligado a app já
 * acorda a cada segundo com a posição, e isto não acorda nada a mais.
 *
 * Só regista. Quem tenta recuperar é o motor de cada plataforma.
 */
export function vigiarOSomQueNaoAnda(): () => void {
  let estado: EstadoDoSom | null = null;
  let relogio: ReturnType<typeof setTimeout> | undefined;

  const amostra = () => {
    clearTimeout(relogio);
    relogio = undefined;
    const s = usePlayer.getState();
    const r = vigiarOSom(estado, {
      agora: Date.now(),
      faixa: s.current ? `${s.current.source}:${s.current.sourceId}` : null,
      aTocar: s.isPlaying && !s.closing,
      posicaoMs: s.positionMs,
      explicado: !!s.error || useConnectivity.getState().offline,
      suspensaConta: Platform.OS !== 'web',
    });
    estado = r.estado;
    if (r.parou) {
      const { segundos, aMeio, suspensa } = r.parou;
      const motor = String(s.activeBackend);
      registarFalhaCalada('som-parado',
        `playing but not moving for ${segundos}s (${aMeio ? 'mid-song' : 'before the first sound'}, ${motor}${s.buffering ? ', buffering' : ''}${suspensa ? ', app was suspended' : ''})`,
        { segundos, a_meio: aMeio, suspensa, a_encher: s.buffering, motor, app: String(AppState.currentState) });
    }
    if (r.voltou) registarNaSaudeDaApp(`the song moves again, after ${r.voltou.segundos}s`);
    if (s.isPlaying) relogio = setTimeout(amostra, AMOSTRA_DO_SOM_MS);
  };

  const largar = usePlayer.subscribe((s, p) => {
    if (s.isPlaying === p.isPlaying && s.current === p.current) return;
    if (s.isPlaying) { if (!relogio) amostra(); return; }
    clearTimeout(relogio);
    relogio = undefined;
    estado = null;
  });
  return () => { largar(); clearTimeout(relogio); };
}
