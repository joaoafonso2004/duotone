import { create } from 'zustand';
import type { Track } from '../types';
import { posicaoDoAmigo } from '../lib/posicaoDoAmigo';
import { chaveDaFaixa, decidir, ESPERA_PELA_PASSAGEM_DELE_MS, posicaoProjetada, type FaixaDoAmigo, type FaixaSimples } from '../lib/seguirAmigo';
import { agoraNoServidor as agoraPeloRelogio, type Estimativa } from '../lib/relogioPartilhado';
import { relogioActualizado } from '../api/ouvirJuntos';
import { registarSeguirAmigo, usePlayer } from './player';
import { agoraNoServidor, ouvirPresencas, presencaDe, relerPresencas } from './social';
import { useOuvirJuntos } from './ouvirJuntos';
import { guardarEmSegundoPlano } from '../lib/descarregarFaixa';
import { ouvirEscutaAoVivo, type EscutaAoVivo } from '../lib/escutaAoVivo';
import { mesmaPassagem, type PassagemDoAmigo } from '../lib/passagemDoAmigo';
import { passagemAtual } from './passagemAVista';

/**
 * Seguir um amigo ("Listen along", 27/9). As decisões estão em
 * `lib/seguirAmigo.ts`; aqui liga-se isso à presença dele e ao leitor.
 *
 * - Um tique por segundo, só enquanto se segue (é local: não vai à rede), e
 *   um sempre que chega uma presença dele pelo Realtime.
 * - Tocar noutra música, ou entrar num Jam, deixa de o seguir. Pausar à mão
 *   não: fica-se parado até voltar a carregar em play, e aí vai-se direto para
 *   onde ele estiver.
 * - Enquanto se segue, o fim de uma música NÃO avança a fila pessoal nem chama
 *   o rádio (`registarSeguirAmigo`, na store): quem manda na seguinte é ele.
 * - Anda-se à velocidade DELE (`ritmo`), senão desviava-se uns segundos por
 *   minuto de um slowed.
 * - A hora do servidor é a do Jam (1/10): o relógio medido como o NTP, em vez
 *   da hora que veio com a lista das presenças, que vinha atrasada a viagem de
 *   volta. A posição dos dois lados projeta-se para o instante (`posicaoProjetada`).
 * - As passagens do AutoMix dele também se ouvem (29/12, `lib/passagemDoAmigo.ts`): o
 *   plano chega pelo canal ao vivo, o motor daqui faz a mesma passagem, e no fim dela
 *   (`aoAcabarASeguir`) toca-se a que entrou sem esperar pela presença. Enquanto os dois
 *   não a acabam, a velocidade, o EQ e as próximas ficam como estavam.
 */

type Seguido = { id: string; nome: string };

interface EstadoDeSeguir {
  seguindo: Seguido | null;
  /** A velocidade dele; null sem ninguém a seguir. */
  ritmo: number | null;
  /** As próximas dele (a presença traz até cinco), para o Up next. */
  aSeguir: Track[];
  /** A passagem do AutoMix dele para a música seguinte, quando já a mandou. */
  passagem: PassagemDoAmigo | null;
  /** O que se diz quando se deixa de o seguir sem ser por vontade própria. */
  aviso: string | null;
  iniciar: (id: string, nome: string) => void;
  parar: (aviso?: string | null) => void;
  limparAviso: () => void;
}

/** O tique do motor. Local; a rede só entra pela presença. */
const TIQUE_MS = 1000;
/** Sem notícias dele há isto (o Realtime calou?), relê-se a presença. Ele publica de 75 em 75 s. */
const RELER_SEM_NOTICIAS_MS = 100_000;

/**
 * Uma passagem anunciada ainda conta isto depois do fim previsto (a entrega demora um
 * pouco), e isto antes do início, se ele já está a trocar de música: pode ir à frente.
 */
const FOLGA_DA_PASSAGEM_MS = 1500;
/** Duas velocidades a menos disto são a mesma: mudá-la no iPhone corta o som. */
const MESMO_RITMO = 0.002;

let desligar: (() => void) | null = null;
let entregar: ((p: PassagemDoAmigo) => void) | null = null;

export const useSeguirAmigo = create<EstadoDeSeguir>()((set) => ({
  seguindo: null,
  ritmo: null,
  aSeguir: [],
  passagem: null,
  aviso: null,
  iniciar: (id, nome) => {
    desligar?.();
    set({ seguindo: { id, nome }, ritmo: null, aSeguir: [], passagem: null, aviso: null });
    desligar = ligar(id, nome);
  },
  parar: (aviso = null) => {
    desligar?.();
    desligar = null;
    entregar = null;
    set({ seguindo: null, ritmo: null, aSeguir: [], passagem: null, aviso });
  },
  limparAviso: () => set({ aviso: null }),
}));

/** A passagem dele que sai desta música, para os dois motores. */
export function passagemDeQuemSigo(sourceId: string | null | undefined): PassagemDoAmigo | null {
  const { seguindo, passagem } = useSeguirAmigo.getState();
  return seguindo && passagem && passagem.de === sourceId ? passagem : null;
}
const passagemDaqui = () => passagemDeQuemSigo(usePlayer.getState().current?.sourceId);

/** A música acabou (ou a passagem entregou o lugar): com a dele à vista, toca-se já a que entrou. */
function aoAcabarASeguir(): void {
  const p = passagemDaqui();
  if (p) entregar?.(p);
}

registarSeguirAmigo(() => !!useSeguirAmigo.getState().seguindo, () => useSeguirAmigo.getState().parar(null), {
  seguinte: () => { const p = passagemDaqui(); return p ? paraFaixa(p.para) : null; },
  aoAcabar: aoAcabarASeguir,
});

/** A velocidade a que o motor anda, com alguém a seguir: a dele. null sem ninguém. */
export function ritmoDeQuemSigo(): number | null {
  return useSeguirAmigo.getState().ritmo;
}

function paraFaixa(f: FaixaSimples): Track {
  return {
    source: f.source,
    sourceId: f.sourceId,
    title: f.title,
    artist: f.artist ?? null,
    album: null,
    artworkUrl: f.artworkUrl ?? null,
    durationSeconds: f.durationSeconds ?? null,
  };
}

/** A música dele que ainda vale (a presença traz a validade), esteja ele à frente ou não. */
function faixaDele(id: string): FaixaDoAmigo | null {
  const p = presencaDe(id);
  if (!p?.currently_playing || !p.playing_until) return null;
  if (Date.parse(p.playing_until) <= agoraNoServidor()) return null;
  return p.currently_playing as unknown as FaixaDoAmigo;
}

function ritmoDe(f: FaixaDoAmigo | null): number {
  const r = Number(f?.rate);
  return Number.isFinite(r) && r >= 0.25 && r <= 4 ? r : 1;
}

function mesmaLista(a: readonly Track[], b: readonly FaixaSimples[]): boolean {
  return a.length === b.length && a.every((t, i) => chaveDaFaixa(t) === chaveDaFaixa(b[i]));
}

function ligar(id: string, nome: string): () => void {
  let vivo = true;
  let semFaixaDesde: number | null = null;
  let ultimoAcerto = 0;
  let pausadoPorMim = false;
  /** Ações NOSSAS em curso: o que o leitor fizer entretanto não é do utilizador. */
  let aplicando = 0;
  let ultimaNoticia = Date.now();
  let adiantada: string | null = null;
  let afinacoes = 0;
  /** A última passagem que acabámos aqui: ele pode ainda ir a meio dela. */
  let entregue: { de: string; para: string; em: number } | null = null;
  let aoVivo: { estado: EscutaAoVivo | null; recebidoEm: number; emNoServidor: number } | null = null;
  const faixaActual = () => {
    const banco = faixaDele(id);
    if (!aoVivo) return banco;
    const directa = aoVivo.estado?.faixa ?? null;
    // O canal antecipa a publicação HTTP. Passados 5 s, uma presença caducada
    // ou uma faixa nova ganham ao último pacote; nunca se segue um fantasma.
    const recente = Date.now() - aoVivo.recebidoEm < 5000;
    // Um sinal explícito de paragem/privacidade não pode ser desfeito pela
    // presença antiga. Só uma publicação posterior o pode substituir.
    if (!directa) return Date.parse(banco?.updatedAt ?? '') > aoVivo.emNoServidor ? banco : null;
    if (!banco) return recente ? directa : null;
    const emBanco = Date.parse(banco.updatedAt ?? '');
    const maisNova = !Number.isFinite(emBanco) || Date.parse(directa.updatedAt ?? '') >= emBanco;
    if (chaveDaFaixa(banco) === chaveDaFaixa(directa)) return maisNova ? directa : banco;
    return recente && maisNova ? directa : banco;
  };
  // O relógio do Jam: mede-se ao começar e volta-se a medir quando envelhece
  // (`relogioActualizado` só vai à rede nessa altura). Sem ele, a hora das
  // presenças, como antes.
  let relogio: Estimativa | null = null;
  // Uma medição de cada vez, e sem rede não se insiste a cada tique: são cinco
  // pedidos por ronda.
  let aMedir = false;
  let falhouEm = 0;
  const medirRelogio = () => {
    if (aMedir || (!relogio && Date.now() - falhouEm < 30_000)) return;
    aMedir = true;
    void relogioActualizado(relogio)
      .then((r) => { if (vivo) relogio = r; if (!r) falhouEm = Date.now(); })
      .catch(() => { falhouEm = Date.now(); })
      .finally(() => { aMedir = false; });
  };
  medirRelogio();
  const horaDoServidor = () => (relogio ? agoraPeloRelogio(relogio, Date.now()) : agoraNoServidor());

  const aplicar = (fn: () => unknown) => {
    aplicando++;
    Promise.resolve()
      .then(fn)
      .catch(() => {})
      .finally(() => { aplicando--; });
  };

  const olhar = () => {
    if (!vivo) return;
    // Um Jam é outra coisa: quem entra num deixa de seguir.
    if (useOuvirJuntos.getState().sessao) { useSeguirAmigo.getState().parar(null); return; }

    const dele = faixaActual();
    const agora = Date.now();
    semFaixaDesde = dele ? null : (semFaixaDesde ?? agora);

    const estado = useSeguirAmigo.getState();
    const chaveDele = chaveDaFaixa(dele);
    // A passagem dele que este motor está a fazer (29/12): marcada, ou já a ouvir-se.
    const anunciada = passagemAtual();
    const emCurso = estado.passagem && anunciada && anunciada.de === estado.passagem.de
      && anunciada.para.sourceId === estado.passagem.para.sourceId
      && agora < anunciada.comecaEm + anunciada.duracaoMs + FOLGA_DA_PASSAGEM_MS ? anunciada : null;
    const paraOnde = estado.passagem ? chaveDaFaixa(estado.passagem.para) : null;
    if (entregue && (chaveDele === entregue.para || agora - entregue.em >= ESPERA_PELA_PASSAGEM_DELE_MS)) entregue = null;
    // A passagem já se ouve (ou está em cima da hora, e o motor já não a larga), ou um dos
    // dois acabou-a e o outro ainda não: a daqui fica como está até ao fim, e a passagem
    // também, que é ela que diz para que música se passa.
    const segura = emCurso ? agora >= emCurso.comecaEm - FOLGA_DA_PASSAGEM_MS || chaveDele === paraOnde
      : !!entregue && (!dele || chaveDele === entregue.de);
    const proximas = dele?.aSeguir ?? [];
    if (!segura) {
      const pedido = dele ? ritmoDe(dele) : estado.ritmo ?? 1;
      const ritmo = estado.ritmo !== null && Math.abs(estado.ritmo - pedido) < MESMO_RITMO ? estado.ritmo : pedido;
      const recebida = aoVivo?.estado?.passagem ?? null;
      const nova = recebida && chaveDele === `youtube:${recebida.de}` ? recebida : null;
      const passagem = mesmaPassagem(estado.passagem, nova) ? estado.passagem : nova;
      if (estado.ritmo !== ritmo || estado.passagem !== passagem || (dele && !mesmaLista(estado.aSeguir, proximas))) {
        useSeguirAmigo.setState({ ritmo, passagem, ...(dele ? { aSeguir: proximas.map(paraFaixa) } : {}) });
      }
    }
    const curva = aoVivo?.estado;
    if (!segura) usePlayer.getState()._aplicarEqDaEscuta(curva && chaveDaFaixa(curva.faixa) === chaveDaFaixa(dele) ? curva.ganhos : null);
    if (aplicando > 0) return;
    // A seguinte DELE vem já para o telemóvel (em Wi-Fi, atrás de tudo, como a
    // Daily mix): quando ele passar a ela, não se espera pelo download. Não
    // entra na fila de quem segue -- o crossfade e o Smart Cache passavam a ela
    // sozinhos, e quem manda na seguinte é ele.
    const seguinte = proximas[0] ? chaveDaFaixa(proximas[0]) : null;
    if (seguinte && seguinte !== adiantada) {
      adiantada = seguinte;
      void guardarEmSegundoPlano([paraFaixa(proximas[0])], { opcional: false }).catch(() => 0);
    }

    const s = usePlayer.getState();
    const onde = dele ? posicaoDoAmigo(dele, horaDoServidor()) : null;
    const pronta = s.playbackConfirmed && !s.buffering;
    const acao = decidir({
      dele,
      ondeEle: onde?.ms ?? null,
      semFaixaDesde,
      agora,
      minha: {
        chave: chaveDaFaixa(s.current),
        // Onde vai AGORA, e não onde ia no último aviso do motor.
        posicaoMs: posicaoProjetada({ positionMs: s.positionMs, positionAt: s.positionAt, aSoar: s.isPlaying && pronta, ritmo: useSeguirAmigo.getState().ritmo ?? 1 }, agora),
        aTocar: s.isPlaying,
        pronta,
      },
      pausadoPorMim,
      ultimoAcerto,
      afinacoes,
      passagem: emCurso && paraOnde ? { de: `youtube:${emCurso.de}`, para: paraOnde, aPassar: true, entregueEm: null }
        : entregue ? { de: entregue.de, para: entregue.para, aPassar: false, entregueEm: entregue.em } : null,
    });

    switch (acao.tipo) {
      case 'tocar': {
        // A seguinte acerta-se quando soar (o tique vê-a desviada e salta).
        ultimoAcerto = 0;
        afinacoes = 0;
        const faixa = paraFaixa(acao.faixa);
        // `interno`: não abre o leitor, não passa pelo Jam, não conta como
        // escolha do utilizador para a origem da fila.
        aplicar(() => usePlayer.getState().playTrack(faixa, [faixa], false, true));
        break;
      }
      case 'acertar':
        ultimoAcerto = agora;
        if (acao.afinacao) afinacoes++;
        aplicar(async () => {
          await usePlayer.getState().seekTo(acao.posicaoMs, true);
          // Um motor que chegou ao fim não volta a tocar só por mudar de sítio (24/12): com
          // ele a repetir a música, ou a acabá-la depois, ficava-se em silêncio até à seguinte.
          if (!acao.afinacao && vivo && usePlayer.getState().isPlaying) usePlayer.getState()._forcarReproducao(true);
        });
        break;
      case 'pausar':
        aplicar(() => usePlayer.getState()._forcarReproducao(false));
        break;
      case 'retomar':
        ultimoAcerto = 0;
        aplicar(() => usePlayer.getState()._forcarReproducao(true));
        break;
      case 'sair':
        useSeguirAmigo.getState().parar(`${nome} stopped listening`);
        break;
      default:
        break;
    }
  };

  // A passagem acabou aqui: a que entrou já soa no motor, e a loja passa para ela, com a
  // velocidade e o EQ que ela tem no aparelho dele.
  entregar = (p) => {
    if (!vivo) return;
    entregue = { de: `youtube:${p.de}`, para: chaveDaFaixa(p.para)!, em: Date.now() };
    ultimoAcerto = Date.now();
    afinacoes = 0;
    const { aSeguir } = useSeguirAmigo.getState();
    useSeguirAmigo.setState({
      passagem: null, ritmo: p.taxaDepois,
      aSeguir: chaveDaFaixa(aSeguir[0]) === entregue.para ? aSeguir.slice(1) : aSeguir,
    });
    usePlayer.getState()._aplicarEqDaEscuta(p.ganhos);
    const faixa = paraFaixa(p.para);
    aplicar(() => usePlayer.getState().playTrack(faixa, [faixa], false, true));
  };

  // O que o utilizador faz no leitor. Os nossos passos vêm com `aplicando`.
  const pararDeOuvirOLeitor = usePlayer.subscribe((s, p) => {
    if (!vivo || aplicando > 0) return;
    if (chaveDaFaixa(s.current) !== chaveDaFaixa(p.current)) {
      // Escolheu outra música: deixou de o seguir. Sem aviso -- foi ele.
      if (chaveDaFaixa(s.current) !== chaveDaFaixa(faixaActual())) useSeguirAmigo.getState().parar(null);
      return;
    }
    if (s.isPlaying !== p.isPlaying) pausadoPorMim = !s.isPlaying;
  });

  const pararDeOuvirPresencas = ouvirPresencas((p) => {
    if (p.user_id !== id) return;
    ultimaNoticia = Date.now();
    olhar();
  });
  const pararAoVivo = ouvirEscutaAoVivo(id, (estado) => {
    if (!vivo) return;
    ultimaNoticia = Date.now();
    const emNoServidor = horaDoServidor();
    aoVivo = { recebidoEm: Date.now(), emNoServidor, estado: estado ? {
      ...estado, faixa: { ...estado.faixa, updatedAt: new Date(emNoServidor).toISOString() },
    } : null };
    olhar();
  }, () => { if (vivo) { if (aoVivo?.estado !== null) aoVivo = null; olhar(); } });

  const tique = setInterval(() => {
    medirRelogio();
    if (Date.now() - ultimaNoticia >= RELER_SEM_NOTICIAS_MS) {
      ultimaNoticia = Date.now();
      void relerPresencas().catch(() => {});
    }
    olhar();
  }, TIQUE_MS);

  // Sem a presença dele cá (a lista ainda não foi lida), pede-se já.
  if (!faixaDele(id)) void relerPresencas().then(olhar, () => {});
  else olhar();

  return () => {
    vivo = false;
    clearInterval(tique);
    pararDeOuvirOLeitor();
    pararDeOuvirPresencas();
    pararAoVivo();
    usePlayer.getState()._aplicarEqDaEscuta(null);
  };
}
