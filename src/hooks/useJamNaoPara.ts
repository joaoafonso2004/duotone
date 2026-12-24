import { useEffect } from 'react';
import { usePlayer } from '../state/player';
import { aEsperaDeMusica, MINIMO_NA_FILA, manterRelogio, pedirParaContinuar, useOuvirJuntos } from '../state/ouvirJuntos';
import {
  acabouHa, esperaParaEncher, TENTATIVAS_DE_ENCHER, VIGIA_DO_ANFITRIAO_MS, VIGIA_DO_CONVIDADO_MS,
} from '../lib/jam';
import { agoraNoServidor } from '../lib/relogioPartilhado';
import { registarNaFila } from '../lib/playbackDiagnostics';

/** Encher espera isto depois de a música mudar: o arranque dela primeiro. */
const ANTES_DE_ENCHER_MS = 1500;
const VIGIA_MS = 2000;
/** Uma tentativa de cada vez: a anterior pode ainda estar a caminho. */
const ENTRE_TENTATIVAS_MS = 12_000;
/** Com o motor ainda a tocar o fim, ninguém avança por ele -- até isto. */
const PACIENCIA_COM_O_MOTOR_MS = 30_000;

/**
 * A Jam não pára (24/12).
 *
 * Havia dois sítios onde ela morria calada. A fila só se enchia quando alguém AVANÇAVA:
 * aberta com uma música, acabava ali. E o fim de uma música é um aviso só, a um só
 * aparelho: se o pedido falhasse, ou se a app do anfitrião tivesse morrido, a sala
 * inteira ficava em silêncio. Agora olha-se para o ESTADO e não para o acontecimento.
 */
export function useJamNaoPara(): void {
  const id = useOuvirJuntos((s) => s.sessao?.id);
  const faixa = useOuvirJuntos((s) => (s.sessao?.track ? `${s.sessao.track.source}:${s.sessao.track.sourceId}` : null));
  const anfitriao = useOuvirJuntos((s) => !!s.souAnfitriao());
  const curta = useOuvirJuntos((s) => s.fila.length < MINIMO_NA_FILA);
  const enche = useOuvirJuntos((s) => !s.sessao?.filaAutomaticaPausada && (s.sessao?.radio === true || s.autoFila));

  // Fila curta: enche-se, tenha ela ficado curta como for. Sem nada, volta-se a tentar.
  useEffect(() => {
    if (!id || !faixa || !anfitriao || !curta || !enche) return;
    let vivo = true, falhas = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tentar = async () => {
      const r = await useOuvirJuntos.getState().encherSeSecar();
      if (!vivo) return;
      falhas = r === 'juntou' ? 0 : falhas + 1;
      if (falhas < TENTATIVAS_DE_ENCHER) timer = setTimeout(() => { void tentar(); }, esperaParaEncher(falhas));
    };
    timer = setTimeout(() => { void tentar(); }, ANTES_DE_ENCHER_MS);
    return () => { vivo = false; clearTimeout(timer); };
  }, [id, faixa, anfitriao, curta, enche]);

  // A vigia: local, só vai à rede quando a música já devia ter dado lugar à seguinte.
  useEffect(() => {
    if (!id) return;
    let tentouEm = 0;
    // Dois convidados não perguntam no mesmo instante.
    const desencontro = Math.random() * 4000;
    const timer = setInterval(() => {
      void manterRelogio();
      const s = useOuvirJuntos.getState();
      if (s.sessao?.id !== id || !s.sessao.track || Date.now() - tentouEm < ENTRE_TENTATIVAS_MS) return;
      const p = usePlayer.getState();
      const mesma = p.current?.sourceId === s.sessao.track.sourceId && p.current.source === s.sessao.track.source;
      const doMotor = mesma ? p.durationMs : 0;
      const souEu = s.souAnfitriao();

      // Parou por não haver mais nada, e já há: segue sozinha.
      if (souEu && s.fila.length > 0 && aEsperaDeMusica()) {
        tentouEm = Date.now();
        void s.avancarPelaFila().catch(() => {});
        return;
      }

      const ha = acabouHa(s.sessao, s.relogio ? agoraNoServidor(s.relogio, Date.now()) : null, doMotor);
      if (ha === null || ha < (souEu ? VIGIA_DO_ANFITRIAO_MS : VIGIA_DO_CONVIDADO_MS + desencontro)) return;
      const aindaSoa = mesma && p.isPlaying && p.playbackConfirmed && !p.buffering && p.positionMs < p.durationMs - 2000;
      if (aindaSoa && ha < PACIENCIA_COM_O_MOTOR_MS) return;
      tentouEm = Date.now();
      registarNaFila(`Jam: the song ended ${Math.round(ha / 1000)}s ago and nothing came next, trying again`);
      if (souEu) p._onYtStateChange('ended');
      else void pedirParaContinuar().catch(() => {});
    }, VIGIA_MS);
    return () => clearInterval(timer);
  }, [id]);
}
