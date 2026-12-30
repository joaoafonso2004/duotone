import { lembrarSugestoesDoRadio, memoriaDoRadio, registarOuvirJuntos, usePlayer } from './player';
import { create } from 'zustand';
import { AppState } from 'react-native';
import {
  continuoNaSessao, convidar, criarSessao, definirFaixa, entrar, retratoDaSessao, partilharEqualizador,
  juntarAFila, juntarMuitasAFila, lerFila, lerMembros, lerSessao, marcarPronto, membroDaLinha,
  definirAux, definirRadioDoJam, fecharJamsAbandonadas, minhasSessoesAbertas, pausar, mudarVelocidadeDaSessao, permitirControlo, relogioActualizado, retomar,
  medirRelogio, continuarSessaoParada,
  sair, sessaoDaLinha, itemDaLinha, tirarDaFila, avancarFila, procurarNaSessao, limparFilaDaSessao,
  type ItemDaFila, type MembroDaSessao, type SessaoDeEscuta, type TipoDoRadioDaSala,
} from '../api/ouvirJuntos';
import { agoraNoServidor, type Estimativa } from '../lib/relogioPartilhado';
import { comVelocidade, posicaoDaSessao } from '../lib/sincronizacao';
import { arredondar as arredondarRate } from '../lib/playbackRate';
import { ouvirOTom, useTomDaVelocidade } from './tomDaVelocidade';
import { appEstaVisivel } from '../lib/appVisibility';
import { avisarInfo } from '../lib/avisoDeRemocao';
import { supabase } from '../lib/supabase';
import { candidatasParaDescoberta } from '../api/descoberta';
import { chaveDeArtista, displayArtist } from '../lib/artistName';
import { fetchRadioTracks, radioDasMusicas } from '../api/radio';
import { espalharArtistas } from '../lib/radio';
import { ancorasDaSala, foiSaltadaNaSala, relogioPorMedir, anteriorDaSessao, escolherSessao, passouParaMim, percursoDaSessao, porSemear, semOApagado, aoAbrirAApp, sozinhoDesde, velocidadeNaSessao, JAM_SOZINHO_MS } from '../lib/jam';
import { getJamAutoFila, getJamDesteAparelho, setJamAutoFila, setJamDesteAparelho } from '../lib/prefs';
import { getDeviceId } from '../lib/deviceIdentity';
import { trackKey } from '../lib/shuffle';
import { registar } from '../lib/eventos';
import { registarNaFila } from '../lib/playbackDiagnostics';
import { registarFalhaCalada } from './falhasCaladas';
import { chaveDaFaixa, posicaoProjetada } from '../lib/seguirAmigo';
import { mesmaPassagem, type PassagemDoAmigo } from '../lib/passagemDoAmigo';
import { minhaPassagem, ouvirMinhaPassagem } from './passagemDoAmigo';
import {
  anotarEntrega, entrouPelaPassagem, esquecerPassagensDaSala, levarPassagemFeita, passagemRecebida, receberPassagemDaSala,
} from './passagemDaSala';
import type { Track } from '../types';

/**
 * A sessão de escuta partilhada, do lado da app.
 *
 * ## Duas camadas, e não uma
 *
 * As TABELAS levam o que tem de ser verdade para quem chega a meio: quem está
 * na sessão, a faixa actual, as permissões. Chegam por `postgres_changes`, que
 * é durável e um pouco mais lento.
 *
 * A posição não passa por aqui, e é isso que mantém as escritas raras: guarda-se
 * o INSTANTE em que a faixa começou (uma escrita, quando a faixa muda) e cada
 * cliente deriva a posição sozinho. Não é preciso ninguém andar a anunciar onde
 * vai.
 *
 * ## O batimento é para saber quem lá está, não onde vai
 *
 * `continuo_na_sessao` de meio em meio minuto. Serve para a lista de membros
 * não ficar com fantasmas de gente que fechou a app à bruta.
 */

const BATIMENTO_MS = 30_000;

type Estado = {
  sessao: SessaoDeEscuta | null;
  membros: MembroDaSessao[];
  fila: ItemDaFila[];
  relogio: Estimativa | null;
  /** O nosso id, guardado para não o pedir a cada render. */
  euId: string | null;
  /** Início do funil abrir/entrar → áudio pronto. Não leva o id da sala para analytics. */
  entradaComecouEm: number | null;
  origemDaEntrada: OrigemDaEntrada | null;

  souAnfitriao: () => boolean;
  possoControlar: () => boolean;
  /** Onde a sessão está agora, em ms. `null` sem informação suficiente. */
  posicaoAgora: () => number | null;
  /**
   * A sessão acabou agora, e ainda não foi dito a quem cá está.
   *
   * O anfitrião a sair fecha a sessão para todos. Desaparecer a barra sem
   * explicação deixava as pessoas a pensar que a app tinha estoirado.
   */
  acabouSemAviso: boolean;
  limparAviso: () => void;
  /**
   * Uma frase curta que a barra mostra em vez do estado, por uns segundos.
   *
   * Existe porque um toque numa música dentro de uma sessão junta-a à fila em
   * vez de a tocar -- e sem uma palavra isso lê-se como o toque não ter feito
   * nada. A barra é onde a sessão fala; é lá que se diz.
   */
  aviso: string | null;

  /** `preferida`: o Jam em que se acabou de entrar ou que se abriu. */
  ligar: (userId: string, preferida?: string) => Promise<void>;
  desligar: () => void;

  abrir: (track: Track | null, amigos: readonly string[], mensagem?: string) => Promise<string>;
  juntarSe: (sessao: string, origem?: OrigemDaEntrada) => Promise<void>;
  abandonar: () => Promise<void>;
  convidarMais: (amigos: readonly string[], mensagem?: string) => Promise<void>;

  anunciarFaixa: (track: Track) => Promise<void>;
  anunciarPausa: (posicaoMs: number) => Promise<void>;
  anunciarRetoma: () => Promise<void>;
  anunciarPosicao: (ms: number) => Promise<void>;
  /**
   * A velocidade da Jam, para todos (30/12). Quem pode mandar nela, e só com a migração.
   * `manterTom`: o "Keep original pitch" da sala; sem ele fica o que está.
   */
  mudarVelocidade: (velocidade: number, manterTom?: boolean) => Promise<void>;
  darControlo: (pode: boolean) => Promise<void>;
  eqAAlterar: boolean;
  partilharEq: (partilhar: boolean) => Promise<void>;
  /** Liga a roda do aux. So o anfitriao. Ver `supabase/passa-o-aux.sql`. */
  rodarAux: (ligado: boolean) => Promise<void>;
  /** E a minha vez de escolher? Sempre `true` com o aux parado. */
  minhaVez: () => boolean;
  /**
   * Liga ou desliga o Radio da sala (6/10, `supabase/radio-no-jam.sql`).
   * Quem pode mandar na sessão. Ligado, o anfitrião enche a fila partilhada
   * pelo Radio quando ela está a acabar -- depois do que as pessoas puseram.
   */
  /** `tipo` (23/10): o Radio de uma música ou o Mix da sala; só com o radio-tipo-no-jam.sql. */
  ligarRadio: (ligado: boolean, tipo?: TipoDoRadioDaSala) => Promise<void>;
  anunciarProntidao: (pronta: boolean, percentagem?: number) => Promise<void>;

  /** `aSeguir` poe no topo da fila partilhada em vez do fundo. */
  sugerir: (track: Track, aSeguir?: boolean) => Promise<void>;
  /** A lista toda de uma vez, quando se dá play numa playlist cá dentro. */
  semearFila: (tracks: readonly Track[]) => Promise<void>;
  retirarSugestao: (item: string) => Promise<void>;
  /** Só o dono, ou convidados quando têm controlo; preserva a música atual. */
  limparFila: (sessaoEsperada?: string) => Promise<number>;
  /**
   * Tira a primeira da fila e põe-na a tocar. Só quem manda.
   *
   * Devolve `false` quando não havia nada ou a cabeça já mudou. Nunca autoriza
   * um fallback para repeat, rádio ou fila pessoal durante a sessão.
   */
  avancarPelaFila: () => Promise<boolean>;
  /**
   * Enche a fila partilhada quando ela esta a acabar. So o anfitriao. Com o
   * Radio da sala ligado, pelo Radio. `jaAgora` (ao ligar o Radio): um lote
   * mesmo com a fila cheia, depois do que lá está.
   */
  encherSeSecar: (opcoes?: { jaAgora?: boolean }) => Promise<Enchimento>;
  /**
   * A app põe músicas na fila partilhada sem ninguém pedir?
   *
   * Por PESSOA (vem das preferências, não da sessão): manda nos gestos de quem
   * a liga. Ver `getJamAutoFila`.
   */
  autoFila: boolean;
  definirAutoFila: (v: boolean) => void;
  actualizar: () => Promise<void>;
};

/** 'juntou' entraram músicas; 'nada' procurou-se e não veio nada; 'parado' não era para encher. */
export type Enchimento = 'juntou' | 'nada' | 'parado';

export type OrigemDaEntrada = 'app' | 'discord' | 'friend_presence' | 'invite';

let canal: ReturnType<typeof supabase.channel> | null = null;
let batimento: ReturnType<typeof setInterval> | null = null;
let subscricaoDeEstado: { remove: () => void } | null = null;
/** Cresce a cada `ligar`: respostas de uma ligação antiga não escrevem estado. */
let geracao = 0;
let leitura = 0;
let avancando = false;
/** O enchimento em curso: quem pede outro espera por este. */
let aEncher: Promise<Enchimento> | null = null;
/** O que a sala saltou nesta sessão, e os artistas das que a app pôs e a sala saltou (24/12). */
let saltadas = new Set<string>();
let artistasSaltados = new Set<string>();
const limpezasPendentes = new Set<string>();
/**
 * O que o Radio da sala já pôs na fila nesta sessão (23/10): não volta a pôr,
 * nem depois de tocar nem se alguém a tirou. Esquece-se ao mudar de sessão.
 */
let doRadioNaSala = new Set<string>();
let pararLeiturasDaSala: (() => void) | null = null;
/**
 * Abaixo de quantas faixas se enche, e quantas se juntam de cada vez.
 *
 * Tres e nao zero: encher no silencio ja e tarde -- a ida ao YouTube demora, e
 * o que se ouvia era a pausa. Doze de cada vez chega para uns quarenta minutos
 * sem se voltar a pensar no assunto.
 */
export const MINIMO_NA_FILA = 3;
const POR_ENCHIMENTO = 12;
/**
 * Sem o Radio, metade de cada vez (24/12): enche-se logo ao abrir, e um lote curto
 * segue o que a sala vai ouvindo em vez de ficar preso à primeira música.
 */
const POR_ENCHIMENTO_SEM_RADIO = 6;
/** Até seis artistas das músicas que se ouviram realmente nesta sessão. */
const ALVOS_DA_SALA = 6;
let fecho: Promise<boolean> | null = null;
/** O avanço automático em curso: o fim da música e a vigia não avançam os dois. */
let aAvancarSozinha = false;
/** O `comecouEmServidor` da música em que a sala parou por não haver outra. */
let paradaPorFalta: number | null = null;
/** A sala parou por falta de músicas, e não porque alguém carregou na pausa? */
export function aEsperaDeMusica(): boolean {
  const s = useOuvirJuntos.getState().sessao;
  return !!s && !s.aTocar && paradaPorFalta !== null && paradaPorFalta === s.comecouEmServidor;
}
/** No fim com a fila vazia, quanto se espera por uma seguinte antes de pausar a sala. */
const ESPERA_PELA_SEGUINTE_MS = 10_000;

/**
 * Um lote do Radio da sala (23/10, João: "às vezes repete músicas na radio").
 * O Radio de sempre (`fetchRadioTracks`), a partir do que a SALA está a ouvir,
 * agora com a memória dele (as sugestões dos últimos 30 dias e as ouvidas há
 * pouco, `memoriaDoRadio`) e sem NADA do que a sala já ouviu nesta sessão nem
 * do que o Radio já lá pôs -- só excluía a fila e as últimas cinco, e uma
 * música de há meia hora voltava. E não seca, como o Radio de sempre
 * (`tentativasDoRadio`): sem nada novo, tenta a partir do fim da fila, e só
 * depois larga a memória dos 30 dias.
 */
async function loteDoRadioDaSala(contexto: Track[], fila: readonly Track[]): Promise<{ faixas: Track[]; dono: string | null }> {
  let memoria: Awaited<ReturnType<typeof memoriaDoRadio>> = { dono: null, jaDescobertas: new Set<string>(), ouvidas: new Map<string, number>() };
  try { memoria = await memoriaDoRadio(); } catch { /* sem memória, pede-se na mesma */ }
  const jaLa = [...fila, ...percurso, ...contexto];
  const tentativas = [
    { sementes: contexto, comMemoria: true },
    { sementes: [...fila.slice(-3), contexto[0]], comMemoria: true },
    { sementes: contexto, comMemoria: false },
  ];
  for (const t of tentativas) {
    const lote = (await fetchRadioTracks(t.sementes, jaLa, POR_ENCHIMENTO,
      t.comMemoria ? memoria.jaDescobertas : new Set<string>(), 'session', t.comMemoria ? memoria.ouvidas : new Map<string, number>()))
      .filter((x) => !doRadioNaSala.has(trackKey(x)));
    if (lote.length) return { faixas: lote, dono: memoria.dono };
  }
  return { faixas: [], dono: memoria.dono };
}

/**
 * Junta um lote do Radio da sala à fila partilhada, lembra-o (nesta sessão e,
 * com `dono`, na memória dos 30 dias do Radio) e relê a fila.
 */
async function juntarDoRadio(sessao: string, lote: Track[], actual: Track, dono: string | null | undefined, versao?: number): Promise<boolean> {
  const loja = useOuvirJuntos.getState();
  const porJuntar = porSemear(lote, { fila: loja.fila, track: actual }, trackKey);
  if (!porJuntar.length) return false;
  const entraram = await juntarMuitasAFila(sessao, porJuntar, versao !== undefined ? { versao } : undefined);
  if (entraram <= 0) return false;
  for (const t of porJuntar) doRadioNaSala.add(trackKey(t));
  if (dono !== undefined) void lembrarSugestoesDoRadio(dono, porJuntar).catch(() => {});
  if (useOuvirJuntos.getState().sessao?.id === sessao) await useOuvirJuntos.getState().actualizar();
  return true;
}

/** Sem os artistas das sugestões que a sala saltou -- a não ser que não sobre nada. */
function semOsSaltados(lote: Track[]): Track[] {
  if (!artistasSaltados.size) return lote;
  const fica = lote.filter((t) => !artistasSaltados.has(chaveDeArtista(displayArtist(t))));
  return fica.length ? fica : lote;
}

const ESPERAS_DA_LIGACAO_MS = [3_000, 10_000, 30_000];
/** Repete `ler` até resultar, com esperas curtas, enquanto `vale()`. Lança a última falha. */
async function ateResultar<T>(ler: () => Promise<T>, vale: () => boolean): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await ler(); } catch (e) {
      if (i >= ESPERAS_DA_LIGACAO_MS.length || !vale()) throw e;
      await new Promise((r) => setTimeout(r, ESPERAS_DA_LIGACAO_MS[i]));
      if (!vale()) throw e;
    }
  }
}

// ---- a velocidade da Jam (30/12, supabase/velocidade-do-jam.sql) ----

/** Uma barra a ser arrastada muda-a dezenas de vezes: ao servidor vai uma, a última. */
const ESPERA_DA_VELOCIDADE_MS = 250;
/** A que se pediu aqui e o servidor ainda não confirmou: o que chegar entretanto não a desfaz. */
let velocidadePedida: {
  id: string; velocidade: number; manterTom: boolean;
  antes: { velocidade: number; manterTom: boolean }; timer?: ReturnType<typeof setTimeout>;
} | null = null;
/** Quando a sala mudou de velocidade, na música que toca. */
let mudouDeVelocidadeEm = 0;
const DEPOIS_DE_MUDAR_A_VELOCIDADE_MS = 5000;

/** A sala mudou agora de velocidade: a música já vai no sítio, não precisa de um salto que se ouvia. */
export function mudouDeVelocidadeHaPouco(): boolean {
  return Date.now() - mudouDeVelocidadeEm < DEPOIS_DE_MUDAR_A_VELOCIDADE_MS;
}

const horaDaSala = (relogio: Estimativa | null): number | null => (relogio ? agoraNoServidor(relogio, Date.now()) : null);

/** O que veio do servidor, com a velocidade pedida aqui por cima enquanto ele não a confirma. */
function comAPedida(s: SessaoDeEscuta): SessaoDeEscuta {
  const p = velocidadePedida;
  if (!p || p.id !== s.id) return s;
  return { ...comVelocidade(s, p.velocidade, horaDaSala(useOuvirJuntos.getState().relogio)), manterTom: p.manterTom };
}

function esquecerVelocidadePedida(): void {
  clearTimeout(velocidadePedida?.timer);
  velocidadePedida = null;
}

async function mandarVelocidade(p: NonNullable<typeof velocidadePedida>): Promise<void> {
  let falhou = false;
  try { await mudarVelocidadeDaSessao(p.id, p.velocidade, p.manterTom); } catch { falhou = true; }
  // Mudou-se outra vez entretanto (ou saiu-se da Jam): quem fala é a última.
  if (velocidadePedida !== p) return;
  velocidadePedida = null;
  const { sessao, relogio } = useOuvirJuntos.getState();
  if (sessao?.id !== p.id) return;
  if (falhou) {
    useOuvirJuntos.setState({
      sessao: { ...comVelocidade(sessao, p.antes.velocidade, horaDaSala(relogio)), manterTom: p.antes.manterTom },
      aviso: "Couldn't change the Jam speed. Try again.",
    });
  }
  await useOuvirJuntos.getState().actualizar();
}

// O "Keep original pitch" mudado à mão durante uma Jam: o da sala muda com ele.
ouvirOTom((manter) => {
  const { sessao, mudarVelocidade } = useOuvirJuntos.getState();
  if (sessao?.velocidade != null) void mudarVelocidade(sessao.velocidade, manter);
});

// ---- as passagens do AutoMix numa Jam (30/12, state/passagemDaSala.ts) ----

const EVENTO_DA_PASSAGEM = 'passagem';
let passagemMandada: PassagemDoAmigo | null = null;
/**
 * O canal PRIVADO das passagens (30/12, a auditoria; supabase/fechar-portas.sql): só o dono
 * da sala transmite e só quem lá está ouve, e é o Supabase que o garante. Iam pelo canal
 * aberto da sala, onde qualquer conta com o id dela podia mandar uma. O dono vai no nome:
 * quando a sala muda de dono, muda o canal.
 */
let dasPassagens: { nome: string; canal: ReturnType<typeof supabase.channel> | null } | null = null;
/** Recusado tantas vezes com a rede boa é o SQL por correr: desiste-se até à próxima sala. */
const RECUSAS_ATE_DESISTIR = 3;

function ligarCanalDasPassagens(): void {
  const { sessao, euId } = useOuvirJuntos.getState();
  const nome = sessao?.hostId && euId ? `jampassa:${sessao.id}:${sessao.hostId}` : null;
  if ((dasPassagens?.nome ?? null) === nome) return;
  if (dasPassagens?.canal) void supabase.removeChannel(dasPassagens.canal).catch(() => {});
  dasPassagens = null; passagemMandada = null;
  receberPassagemDaSala(null);
  if (!nome) return;
  const c = supabase.channel(nome, { config: { private: true, presence: { key: `${euId}:${Date.now()}`, enabled: true } } });
  const este = { nome, canal: c as typeof c | null };
  dasPassagens = este;
  let recusas = 0;
  c.on('broadcast', { event: EVENTO_DA_PASSAGEM }, ({ payload }) => {
    if (dasPassagens === este && payload?.v === 1) receberPassagemDaSala(payload.passagem);
  })
    // Alguém entrou: ouve já o plano que houver.
    .on('presence', { event: 'join' }, () => { if (dasPassagens === este) mandarPassagem(true); })
    .subscribe((estado) => {
      if (dasPassagens !== este) return;
      if (estado === 'SUBSCRIBED') {
        recusas = 0;
        if (conduzAPassagemDaSala()) mandarPassagem(true);
        else void c.track({ ouvindo: true }).catch(() => {});
      } else if (estado === 'CHANNEL_ERROR' && supabase.realtime.isConnected() && ++recusas >= RECUSAS_ATE_DESISTIR) {
        este.canal = null;
        void supabase.removeChannel(c).catch(() => {});
      }
    });
}

/** Este aparelho é o que calcula a passagem para a sala: o do anfitrião, com o AutoMix ligado. */
export function conduzAPassagemDaSala(): boolean {
  const s = useOuvirJuntos.getState();
  return !!s.sessao && s.souAnfitriao() && !!usePlayer.getState().automix;
}

/** A passagem que o anfitrião mandou, só se sai desta música para a primeira da fila. */
export function passagemDaSala(sourceId: string | null | undefined): PassagemDoAmigo | null {
  const { sessao, fila } = useOuvirJuntos.getState();
  const p = passagemRecebida();
  if (!sessao?.aTocar || !p || conduzAPassagemDaSala()) return null;
  return p.de === sourceId && sessao.track?.sourceId === p.de && fila[0]?.track.sourceId === p.para.sourceId ? p : null;
}

/**
 * O anfitrião manda o plano à sala, pelo canal privado das passagens: um aviso de ~2 KB por
 * música, e nada na base. O EQ dele só vai se a sala o partilha. `aPedido`: alguém entrou.
 */
function mandarPassagem(aPedido = false): void {
  const { sessao, fila } = useOuvirJuntos.getState();
  const c = dasPassagens?.canal;
  if (!c || !sessao || c.state !== 'joined' || !supabase.realtime.isConnected()) return;
  const p = conduzAPassagemDaSala() ? minhaPassagem() : null;
  const serve = !!p && p.de === sessao.track?.sourceId && p.para.sourceId === fila[0]?.track.sourceId
    && p.plano.acertoEntra === 1 && p.plano.semitons === 0;
  const nova = serve ? { ...p, taxaEntra: 1, taxaDepois: 1, ganhos: sessao.eqPartilhado ? p.ganhos : p.ganhos.map(() => 0) } : null;
  if (aPedido ? !nova : mesmaPassagem(passagemMandada, nova)) return;
  passagemMandada = nova;
  void c.send({ type: 'broadcast', event: EVENTO_DA_PASSAGEM, payload: { v: 1, passagem: nova } }).catch(() => {});
}
ouvirMinhaPassagem(() => mandarPassagem());

/** Onde vai a música que toca aqui: o motor, ou a última posição que ele deu, projetada. */
export function posicaoDoLeitorMs(): number | null {
  const p = usePlayer.getState();
  let motor: number | null = null;
  try { motor = p._yt?.posicaoDoMotorMs?.() ?? null; } catch { /* web: usa a amostra */ }
  if (motor != null) return motor;
  return p.positionMs > 0 ? posicaoProjetada({ positionMs: p.positionMs, positionAt: p.positionAt, aSoar: p.isPlaying,
    ritmo: velocidadeNaSessao(1, useOuvirJuntos.getState().sessao) }, Date.now()) : null;
}

/** Onde vai a que entrou: o motor, se bate com o plano; senão o plano (o motor pode ainda não ter trocado). */
function posicaoDaQueEntrou(para: Track): number | null {
  const desde = entrouPelaPassagem(para), p = minhaPassagem();
  const doPlano = desde != null && p?.para.sourceId === para.sourceId
    ? (p.plano.entraEmS + p.plano.duracaoS) * 1000 + (Date.now() - desde) * velocidadeNaSessao(1, useOuvirJuntos.getState().sessao) : null;
  const doMotor = chaveDaFaixa(usePlayer.getState().current) === chaveDaFaixa(para) ? posicaoDoLeitorMs() : null;
  return doMotor != null && (doPlano == null || Math.abs(doMotor - doPlano) < 5000) ? doMotor : doPlano;
}

/** A passagem acabou aqui: o leitor passa já para a que entrou. `null` se não houve passagem. */
function entregarPassagem(): Track | null {
  const { sessao, fila } = useOuvirJuntos.getState();
  const p = usePlayer.getState();
  const feita = levarPassagemFeita(p.current?.sourceId);
  if (!feita || !sessao?.track || (sessao.track.sourceId !== feita.de && sessao.track.sourceId !== feita.para)) return null;
  // Tirada da fila a meio da passagem: vale a de agora, pelo caminho de sempre.
  const para = [sessao.track, ...fila.map((i) => i.track)].find((t) => t.sourceId === feita.para);
  if (!para) return null;
  const dele = passagemRecebida();
  anotarEntrega(p.current, para, sessao.eqPartilhado && dele?.para.sourceId === feita.para ? dele.ganhos : null);
  void p.playTrack(para, [para], false, true);
  return para;
}

/** Só o anfitrião: a sala avança para a que já se ouve, e fica na posição em que ela vai. */
async function avancarComAPassagem(id: string, para: Track): Promise<void> {
  const naSala = () => { const s = useOuvirJuntos.getState().sessao; return s?.id === id ? s.track?.sourceId ?? null : null; };
  const de = naSala();
  if (!de || de === para.sourceId) return;
  const porAvancar = () => naSala() === de;
  await ateResultar(async () => {
    const fila = useOuvirJuntos.getState().fila;
    if (fila[0]?.track.sourceId === para.sourceId && await avancarFila(id, fila[0].id)) return;
    // Puseram outra à frente a meio da passagem, ou já não é a primeira: lê-se de novo.
    await useOuvirJuntos.getState().actualizar();
    if (!porAvancar()) return;
    const item = useOuvirJuntos.getState().fila.find((i) => i.track.sourceId === para.sourceId);
    await definirFaixa(id, para);
    if (item) await tirarDaFila(item.id).catch(() => {});
  }, porAvancar).catch((e) => { if (porAvancar()) throw e; });
  // O servidor conta a música do zero, e ela já vai nos segundos da passagem.
  const aindaE = () => { const s = naSala(); return s === de || s === para.sourceId; };
  await ateResultar(async () => {
    const onde = posicaoDaQueEntrou(para);
    if (onde != null && aindaE()) await procurarNaSessao(id, onde);
  }, aindaE);
  if (naSala()) await useOuvirJuntos.getState().actualizar();
}

let aMedirRelogio = false, medicoesFalhadas = 0, proximaMedicao = 0;
/**
 * Mantém o relógio da sala bom (24/12). Media-se só ao entrar: falhada essa medição, não
 * havia posição nenhuma e o resto da Jam andava sem sincronia. Cinco pedidos por medição,
 * de 30 em 30 min; com a rede má, espera 20 s, 40 s, até 5 min.
 */
export async function manterRelogio(): Promise<void> {
  const agora = Date.now();
  const atual = useOuvirJuntos.getState().relogio;
  if (aMedirRelogio || !useOuvirJuntos.getState().sessao || !relogioPorMedir(atual, agora) || agora < proximaMedicao) return;
  aMedirRelogio = true;
  const minha = geracao;
  try {
    const nova = await medirRelogio().catch(() => null);
    if (minha !== geracao) return;
    const velho = !atual || Date.now() - atual.medidaEm > 30 * 60_000 || atual.medidaEm > Date.now();
    if (nova && (velho || nova.incertezaMs < atual.incertezaMs)) useOuvirJuntos.setState({ relogio: nova });
    medicoesFalhadas = relogioPorMedir(useOuvirJuntos.getState().relogio, Date.now()) ? medicoesFalhadas + 1 : 0;
    proximaMedicao = medicoesFalhadas ? Date.now() + Math.min(300_000, 10_000 * 2 ** medicoesFalhadas) : 0;
  } finally { aMedirRelogio = false; }
}

/** Sem a migração (jam-nao-para.sql) não se volta a perguntar nesta abertura da app. */
let semContinuar = false;
/** Um convidado pede ao servidor que a sala siga (ver `continuarSessaoParada`). */
export async function pedirParaContinuar(): Promise<void> {
  const { sessao, fila } = useOuvirJuntos.getState();
  if (!sessao || semContinuar) return;
  const r = await continuarSessaoParada(sessao.id, fila[0]?.id ?? null);
  if (r === 'sem-migracao') { semContinuar = true; return; }
  registarNaFila(`Jam: the song had ended, asked the server to go on (${r})`);
  await useOuvirJuntos.getState().actualizar();
}


export const useOuvirJuntos = create<Estado>((set, get) => ({
  sessao: null,
  membros: [],
  fila: [],
  // Ligado por omissao, que e o que a app sempre fez. A leitura verdadeira
  // chega logo a seguir, do AsyncStorage.
  autoFila: true,
  relogio: null,
  euId: null,
  entradaComecouEm: null,
  origemDaEntrada: null,
  acabouSemAviso: false,
  aviso: null,
  eqAAlterar: false,

  souAnfitriao: () => {
    const { sessao, euId } = get();
    return !!sessao && !!euId && sessao.hostId === euId;
  },

  possoControlar: () => {
    const { sessao } = get();
    if (!sessao) return false;
    return get().souAnfitriao() || sessao.convidadosControlam;
  },

  limparAviso: () => set({ acabouSemAviso: false }),

  posicaoAgora: () => {
    const { sessao, relogio } = get();
    if (!sessao) return null;
    // Em pausa a posição é absoluta -- `pausadaEmMs` -- e não passa por relógio
    // nenhum. A tocar deriva-se do `started_at`, e aí SEM ESTIMATIVA NÃO HÁ
    // RESPOSTA: o `agoraNoServidor` devolve o relógio local quando não tem
    // desvio medido, e isso não é a posição da sessão, é a posição segundo o
    // relógio deste telemóvel. Dois telemóveis, dois relógios, e o seek de
    // quem arrasta a barra deixa-os a um segundo um do outro sem que a
    // correcção dê por isso -- ela compara contra o mesmo relógio torto.
    //
    // Devolver `null` faz quem chama não saltar, que é o certo: ficar onde se
    // está é melhor do que saltar para um sítio inventado. O `actualizar()`
    // volta a medir a cada leitura enquanto não houver estimativa.
    if (sessao.aTocar && !relogio) return null;
    return posicaoDaSessao(
      {
        comecouEmServidor: sessao.comecouEmServidor,
        pausadaEmMs: sessao.pausadaEmMs,
        aTocar: sessao.aTocar,
        velocidade: sessao.velocidade,
        duracaoMs: (sessao.track?.durationSeconds ?? 0) * 1000,
      },
      agoraNoServidor(relogio, Date.now())
    );
  },

  // -------------------------------------------------------------------------

  ligar: async (userId, preferida) => {
    // A Jam a que já se estava ligado: uma religação (a rede voltou) não a larga.
    const ligadaAgora = get().sessao?.id ?? null;
    get().desligar();
    const minha = ++geracao;
    set({ euId: userId });

    // Reabrir a app não é sair de uma sessão. Mas só se está num Jam de cada
    // vez: com mais do que um aberto, fica o que se escolheu agora (ou o último
    // em que se entrou) e sai-se dos outros, que são restos (28/9, ver
    // `escolherSessao`). Ligava-se ao primeiro que viesse, e um amigo via a
    // fila de um Jam velho dentro do do João.
    // Ao abrir a app, antes de procurar: uma Jam sem sinal há três horas fecha-se
    // (supabase/fechar-jams-abandonadas.sql), e não se volta a ligar a ela.
    if (!preferida) await fecharJamsAbandonadas();
    if (minha !== geracao) return;
    let abertas: Awaited<ReturnType<typeof minhasSessoesAbertas>>;
    let desteAparelho: Awaited<ReturnType<typeof getJamDesteAparelho>>;
    try {
      // Sem conseguir ler, insiste-se (24/12): a rede a voltar aos soluços largava a Jam
      // sem dizer nada. Com uma escolhida à mão, a falha sobe a quem carregou.
      [abertas, desteAparelho] = await Promise.all([
        ateResultar(() => minhasSessoesAbertas(userId), () => minha === geracao), getJamDesteAparelho(),
      ]);
    } catch (e) {
      if (preferida && minha === geracao) throw e;
      return;
    }
    if (minha !== geracao) return;
    let escolhida: (typeof abertas)[number] | null;
    if (preferida) {
      // Entrar numa à mão: fica essa, e sai-se das outras (restos).
      const escolha = escolherSessao(abertas, preferida);
      escolhida = escolha.escolhida;
      for (const resto of escolha.sobras) void sair(resto.id).catch(() => {});
    } else {
      // Ao abrir a app: só a Jam em que ESTE aparelho esteve há pouco (18/10,
      // ver `aoAbrirAApp`), e sai-se só das que ninguém desta conta usa.
      const aoAbrir = aoAbrirAApp(abertas, Date.now(), desteAparelho, ligadaAgora);
      escolhida = aoAbrir.voltar;
      for (const resto of aoAbrir.sair) void sair(resto.id).catch(() => {});
    }
    if (!escolhida) return;
    const sessao = escolhida.sessao;

    const [membros, fila, relogio] = await Promise.all([
      // O que falhar aqui volta a pedir-se mal o Realtime ligue (`recuperarFila`).
      lerMembros(sessao.id).catch(() => [] as MembroDaSessao[]),
      lerFila(sessao.id).catch(() => [] as ItemDaFila[]),
      relogioActualizado(null).catch(() => null),
    ]);
    if (minha !== geracao) return;
    medicoesFalhadas = 0; proximaMedicao = 0;
    set({ sessao, membros, fila, relogio });
    void setJamDesteAparelho({ id: sessao.id, em: Date.now() });

    // Só um fallback por rajada; eventos completos já trazem a linha nova.
    let versaoFila = 0, versaoMembros = 0;
    let timerFila: ReturnType<typeof setTimeout> | null = null;
    let timerMembros: ReturnType<typeof setTimeout> | null = null;
    // Uma leitura falhada não é uma fila vazia: fica a que havia e volta-se a pedir.
    const recuperarFila = (falhas = 0) => {
      if (timerFila) return;
      timerFila = setTimeout(() => {
        timerFila = null; const v = versaoFila;
        void lerFila(sessao.id).then(f => { if (minha === geracao && v === versaoFila) set({ fila: f }); })
          .catch(() => { if (minha === geracao && falhas < 5) recuperarFila(falhas + 1); });
      }, falhas ? 2000 * 2 ** falhas : 100);
    };
    const recuperarMembros = (falhas = 0) => {
      if (timerMembros) return;
      timerMembros = setTimeout(() => {
        timerMembros = null; const v = versaoMembros;
        void lerMembros(sessao.id).then(m => { if (minha === geracao && v === versaoMembros) set({ membros: m }); })
          .catch(() => { if (minha === geracao && falhas < 5) recuperarMembros(falhas + 1); });
      }, falhas ? 2000 * 2 ** falhas : 100);
    };
    let jaSubscrito = false;
    pararLeiturasDaSala = () => { if (timerFila) clearTimeout(timerFila); if (timerMembros) clearTimeout(timerMembros); };

    canal = supabase
      .channel(`sessao:${sessao.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'listening_sessions', filter: `id=eq.${sessao.id}` },
        (evento) => {
          if (minha !== geracao) return;
          const nova = sessaoDaLinha(evento.new as any);
          // Acabou por decisão de outra pessoa -- normalmente o anfitrião a
          // sair. Sai-se sozinho, mas DIZ-SE: uma barra que desaparece sem
          // explicação lê-se como a app ter estoirado.
          if (nova.acabouEm) { get().desligar(); set({ acabouSemAviso: true }); return; }
          const radioAntes = get().sessao?.radio === true;
          set({ sessao: comAPedida(nova) });
          // Alguém ligou o Radio da sala: quem enche (o anfitrião) enche já,
          // mesmo com a fila cheia (senão ligar não fazia nada que se visse).
          if (nova.radio === true && !radioAntes) void get().encherSeSecar({ jaAgora: true });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'listening_members', filter: `session_id=eq.${sessao.id}` },
        evento => {
          if (minha !== geracao) return;
          versaoMembros++;
          const row = evento.new as any;
          if (row?.session_id === sessao.id && typeof row.user_id === 'string' && typeof row.ready === 'boolean') {
            const novo = membroDaLinha(row);
            set({ membros: [...get().membros.filter(m => m.userId !== novo.userId), novo] });
          } else recuperarMembros();
        }
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'listening_members' }, evento => {
        if (minha !== geracao) return;
        const old = evento.old as any;
        if (old?.session_id !== sessao.id || typeof old.user_id !== 'string') return;
        versaoMembros++;
        set({ membros: get().membros.filter(m => m.userId !== old.user_id) });
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'listening_queue', filter: `session_id=eq.${sessao.id}` },
        evento => {
          if (minha !== geracao) return;
          versaoFila++;
          const row = evento.new as any;
          if (row?.session_id === sessao.id && typeof row.id === 'string' && row.track?.source && row.track?.sourceId) {
            const novo = itemDaLinha(row);
            set({ fila: [...get().fila.filter(i => i.id !== novo.id), novo].sort((a,b) => a.posicao-b.posicao || a.id.localeCompare(b.id)) });
          } else recuperarFila();
        }
      )
      // As SAÍDAS da fila (28/9). Um DELETE não chega a uma subscrição com
      // filtro (sem `replica identity full`), e é assim que um item sai quando
      // começa a tocar: as tocadas ficavam no Up next. Sem filtro chega com a
      // chave, de qualquer sessão; só a desta mexe na fila (ver `semOApagado`).
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'listening_queue' },
        (evento) => {
          if (minha !== geracao) return;
          const fila = get().fila;
          const sem = semOApagado(fila, (evento.old as { id?: unknown } | null)?.id);
          if (sem !== fila) { versaoFila++; set({ fila: sem }); }
        }
      )
      .subscribe(status => {
        if (minha !== geracao || status !== 'SUBSCRIBED') return;
        recuperarFila(); recuperarMembros();
        // O canal caiu e voltou: a música pode ter mudado entretanto, e esse aviso
        // perdeu-se (24/12). Relia-se a fila e as pessoas, e não o que está a tocar.
        if (jaSubscrito) void get().actualizar();
        jaSubscrito = true;
      });

    let soDesde: number | null = null, sinalEscondidoEm = Date.now();
    batimento = setInterval(() => {
      const s = get().sessao;
      if (!s) return;
      // Também com o ecrã apagado: é aí que uma Jam aberta sem querer fica esquecida.
      soDesde = get().souAnfitriao() ? sozinhoDesde(get().membros, get().euId, soDesde, Date.now()) : null;
      if (soDesde !== null && Date.now() - soDesde >= JAM_SOZINHO_MS) { void sairDaJamVazia(); return; }
      // Este aparelho está na Jam, veja-se ou não: fechada pelo iPhone a meio de uma
      // hora com o ecrã apagado, a app reabria fora dela.
      void setJamDesteAparelho({ id: s.id, em: Date.now() });
      // Com o ecrã apagado dá-se sinal de 5 em 5 min (12 pedidos por hora, 24/12): sem
      // sinal nenhum, quem ouvia de telemóvel no bolso contava como ausente, e a Jam
      // fechava quando o anfitrião saía.
      if (!appEstaVisivel()) {
        if (Date.now() - sinalEscondidoEm < 5 * 60_000) return;
        sinalEscondidoEm = Date.now();
      }
      void continuoNaSessao(s.id);
    }, BATIMENTO_MS);

    // Ao voltar ao primeiro plano, o relógio pode ter envelhecido e a sessão
    // pode ter mudado sem nós -- o realtime não entrega com a app suspensa.
    let esteveEmSegundoPlano = false;
    let recuperouEm = Date.now();
    subscricaoDeEstado = AppState.addEventListener('change', estado => {
      if (estado === 'background') {
        esteveEmSegundoPlano = true;
        // A última vez que este aparelho esteve na Jam (ver `aoAbrirAApp`).
        const s = get().sessao;
        if (s && minha === geracao) void setJamDesteAparelho({ id: s.id, em: Date.now() });
        return;
      }
      if (estado !== 'active') return;
      if (!appEstaVisivel() || minha !== geracao) return;
      if (!esteveEmSegundoPlano && Date.now() - recuperouEm < 30_000) return;
      esteveEmSegundoPlano = false; recuperouEm = Date.now();
      const s = get().sessao;
      if (!s) return;
      const filaAntes = get().fila, membrosAntes = get().membros;
      // Acordar sem rede por um segundo não é a Jam ter acabado (24/12): insiste-se.
      void ateResultar(() => Promise.all([
        lerSessao(s.id), lerMembros(s.id), lerFila(s.id), relogioActualizado(get().relogio),
      ]), () => minha === geracao && get().sessao?.id === s.id).then(([nova, membros, fila, relogio]) => {
        if (minha !== geracao) return;
        // Uma resposta começada antes de um evento realtime não repõe a
        // pausa/faixa antiga por cima da confirmação que já chegou.
        if (get().sessao !== s) return;
        medicoesFalhadas = 0; proximaMedicao = 0;
        // Acabou enquanto a app estava suspensa: o realtime não entrega aí, e
        // é ao voltar que se descobre.
        if (!nova || nova.acabouEm) { get().desligar(); set({ acabouSemAviso: true }); return; }
        set({ sessao: comAPedida(nova), relogio,
          ...(get().fila === filaAntes ? { fila } : {}),
          ...(get().membros === membrosAntes ? { membros } : {}),
        });
      }).catch(() => {});
    });
  },

  desligar: () => {
    geracao++;
    passagemMandada = null; esquecerPassagensDaSala();
    esquecerVelocidadePedida(); mudouDeVelocidadeEm = 0;
    pararLeiturasDaSala?.(); pararLeiturasDaSala = null;
    if (canal) { void supabase.removeChannel(canal); canal = null; }
    if (batimento) { clearInterval(batimento); batimento = null; }
    subscricaoDeEstado?.remove();
    subscricaoDeEstado = null;
    set({
      sessao: null, membros: [], fila: [], aviso: null, eqAAlterar: false,
      entradaComecouEm: null, origemDaEntrada: null,
    });
  },

  // -------------------------------------------------------------------------

  abrir: async (track, amigos, mensagem) => {
    const comecou = Date.now();
    try {
      const id = await criarSessao(track);
      // A criação começa pausada no servidor. Preservar a audição actual antes
      // de ligar o seguidor; caso contrário o anfitrião pausava ao abrir o Jam.
      const p = usePlayer.getState();
      if (track && p.current?.sourceId === track.sourceId && p.current.source === track.source) {
        const tocava = p.isPlaying;
        await pausar(id, p.positionMs);
        if (tocava) await retomar(id);
      }
      if (amigos.length) await convidar(id, amigos, mensagem);
      const euId = get().euId;
      if (euId) await get().ligar(euId, id);
      set({ entradaComecouEm: comecou, origemDaEntrada: 'app' });
      registar('jam_iniciado', { tem_faixa: !!track, convidados: amigos.length });
      return id;
    } catch (erro) {
      set({ entradaComecouEm: null, origemDaEntrada: null });
      throw erro;
    }
  },

  juntarSe: async (sessao, origem = 'app') => {
    const comecou = Date.now();
    try {
      await entrar(sessao);
      const euId = get().euId;
      if (euId) await get().ligar(euId, sessao);
      set({ entradaComecouEm: comecou, origemDaEntrada: origem });
      registar('jam_entrada_concluida', { origem });
    } catch (erro) {
      set({ entradaComecouEm: null, origemDaEntrada: null });
      registar('jam_entrada_falhou', { origem });
      throw erro;
    }
  },

  abandonar: async () => {
    const s = get().sessao;
    if (!s) return;
    await sair(s.id);
    if (get().sessao?.id === s.id) get().desligar();
    void setJamDesteAparelho(null);
    set({ acabouSemAviso: false });
  },

  convidarMais: async (amigos, mensagem) => {
    const s = get().sessao;
    if (!s || !amigos.length) return;
    await convidar(s.id, amigos, mensagem);
  },

  // -------------------------------------------------------------------------

  anunciarFaixa: async (track) => {
    const s = get().sessao;
    if (!s || !get().possoControlar()) return;
    if (track.source === 'local') { avisarInfo("Your files can't play in a Jam."); return; }
    await definirFaixa(s.id, track);
    if (get().sessao?.id === s.id) await get().actualizar();
  },

  anunciarPausa: async (posicaoMs) => {
    const s = get().sessao;
    if (!s || !get().possoControlar()) return;
    await pausar(s.id, posicaoMs);
    if (get().sessao?.id === s.id) await get().actualizar();
  },

  anunciarRetoma: async () => {
    const s = get().sessao;
    if (!s || !get().possoControlar()) return;
    await retomar(s.id);
    if (get().sessao?.id === s.id) await get().actualizar();
  },

  mudarVelocidade: async (pedida, manterTom) => {
    const s = get().sessao;
    if (!s || s.velocidade == null || !get().possoControlar()) return;
    const velocidade = arredondarRate(pedida);
    // A 1x o tom não se ouve: quem a tira de lá traz o dele. Depois fica o da sala.
    const tom = manterTom ?? (s.velocidade === 1 ? useTomDaVelocidade.getState().manter : !!s.manterTom);
    if (velocidade === s.velocidade && tom === !!s.manterTom) return;
    const antes = velocidadePedida?.antes ?? { velocidade: s.velocidade, manterTom: !!s.manterTom };
    esquecerVelocidadePedida();
    const p: NonNullable<typeof velocidadePedida> = { id: s.id, velocidade, manterTom: tom, antes };
    velocidadePedida = p;
    set({ sessao: comAPedida(s) });
    p.timer = setTimeout(() => { void mandarVelocidade(p); }, ESPERA_DA_VELOCIDADE_MS);
  },

  darControlo: async (pode) => {
    const s = get().sessao;
    if (!s || !get().souAnfitriao()) return;
    await permitirControlo(s.id, pode);
    if (get().sessao?.id === s.id) await get().actualizar();
  },

  /** A opção e o aparelho emissor são do dono; os ganhos não passam no RPC. */
  partilharEq: async (partilhar) => {
    const s = get().sessao, minha = geracao;
    if (!s || !get().souAnfitriao() || s.eqPartilhado == null || get().eqAAlterar) return;
    set({ eqAAlterar: true });
    try {
      const dispositivo = partilhar ? await getDeviceId() : null;
      if (minha !== geracao || get().sessao?.id !== s.id) return;
      const nova = await partilharEqualizador(s.id, partilhar, dispositivo);
      const actual = get().sessao;
      if (minha !== geracao || actual?.id !== s.id || actual.hostId !== s.hostId) return;
      // O RPC só confirma o EQ, nunca repõe a faixa/pausa ou outra escolha
      // de emissor que entretanto tenha chegado por Realtime.
      if (actual.eqEmissao !== s.eqEmissao && actual.eqEmissao !== nova.eqEmissao) return;
      set({ sessao: { ...actual, eqPartilhado: nova.eqPartilhado, eqDispositivo: nova.eqDispositivo, eqEmissao: nova.eqEmissao } });
    } finally {
      if (minha === geracao) set({ eqAAlterar: false });
    }
  },

  /** Põe o aux a rodar ou pára-o. Só o anfitrião. */
  rodarAux: async (ligado) => {
    const s = get().sessao;
    if (!s || !get().souAnfitriao()) return;
    await definirAux(s.id, ligado);
    if (get().sessao?.id === s.id) await get().actualizar();
  },

  ligarRadio: async (ligado, tipo) => {
    const s = get().sessao;
    if (!s || s.radio === null || !get().possoControlar()) return;
    try {
      // O tipo só vai com a migração (a sessão traz `radioTipo`); sem ela é a
      // chamada de sempre, de dois argumentos.
      await definirRadioDoJam(s.id, ligado, s.radioTipo ? tipo : undefined);
    } catch {
      set({ aviso: ligado ? "Couldn't start the Jam Radio. Try again." : "Couldn't stop the Jam Radio. Try again." });
      return;
    }
    if (get().sessao?.id === s.id) await get().actualizar();
    if (ligado) void get().encherSeSecar({ jaAgora: true });
  },

  /**
   * E a MINHA vez de escolher?
   *
   * Com o aux parado e sempre: qualquer membro pode sugerir, que e como era
   * antes de isto existir.
   */
  minhaVez: () => {
    const { sessao, euId } = get();
    if (!sessao) return false;
    return !sessao.auxDe || sessao.auxDe === euId;
  },

  anunciarProntidao: async (pronta, percentagem = 0) => {
    const s = get().sessao;
    if (!s) return;
    await marcarPronto(s.id, pronta, percentagem);
  },

  // Sugerir NAO exige a permissao de controlo, e e essa a diferenca entre
  // ouvir com alguem e assistir a alguem: pôr uma musica na fila nao
  // interrompe ninguem.
  sugerir: async (track, aSeguir = false) => {
    const s = get().sessao;
    if (!s) return;
    // Um episódio só este aparelho o conhece: os outros da sala não o tocavam.
    if (track.source === 'podcast') { avisarInfo("Podcasts can't play in a Jam."); return; }
    if (track.source === 'local') { avisarInfo("Your files can't play in a Jam."); return; }
    if (!get().minhaVez()) { dizerQueNaoEAMinhaVez(s.id); return; }
    await juntarAFila(s.id, track, aSeguir);
    if (get().sessao?.id !== s.id) return;
    await get().actualizar();
    const aviso = `${aSeguir ? 'Playing next' : 'Added'} · ${track.title?.slice(0, 26) ?? 'song'}`;
    set({ aviso });
    setTimeout(() => {
      if (get().sessao?.id === s.id && get().aviso === aviso) set({ aviso: null });
    }, 3500);
  },

  /**
   * Dar play numa playlist dentro do jam põe a playlist na fila de todos.
   *
   * Sem isto só entrava a música tocada e a fila partilhada ficava vazia --
   * quem quisesse ouvir um disco a dois tinha de o acrescentar faixa a faixa,
   * e no fim de cada música a sessão parava à espera de mão humana.
   *
   * Falhar aqui não estraga o play: a faixa já foi anunciada, e a lista é o
   * extra. Por isso o erro só aparece como aviso.
   */
  semearFila: async (tracks) => {
    const s = get().sessao;
    if (!s || !tracks.length) return;
    // Só o que ainda não está lá: ver `porSemear`. Sem isto, tocar três
    // músicas do mesmo álbum punha o álbum três vezes na fila de toda a gente.
    // As que a app lá pôs não contam: escolher uma delas passa-a para a frente.
    const novas = porSemear(tracks.filter((t) => t.source !== 'local' && t.source !== 'podcast'),
      { fila: get().fila.filter((i) => !i.automatica), track: s.track ?? null }, trackKey);
    if (!novas.length) return;
    if (!get().minhaVez()) { dizerQueNaoEAMinhaVez(s.id); return; }
    try {
      const entraram = await juntarMuitasAFila(s.id, novas, s.filaVersao !== undefined ? { versao: s.filaVersao, manual: true } : undefined);
      if (get().sessao?.id !== s.id) return;
      await get().actualizar();
      if (entraram <= 0) return;
      const aviso = `Queued ${entraram} song${entraram === 1 ? '' : 's'}`;
      set({ aviso });
      setTimeout(() => {
        if (get().sessao?.id === s.id && get().aviso === aviso) set({ aviso: null });
      }, 3500);
    } catch {
      if (get().sessao?.id === s.id) set({ aviso: "Couldn't queue the rest of the list." });
    }
  },

  retirarSugestao: async (item) => {
    await tirarDaFila(item);
    await get().actualizar();
  },

  limparFila: async (sessaoEsperada) => {
    const s = get().sessao;
    if (!s || (sessaoEsperada !== undefined && sessaoEsperada !== s.id)
      || !get().euId || !get().possoControlar() || limpezasPendentes.has(s.id)) return 0;
    limpezasPendentes.add(s.id);
    try {
      const removidas = await limparFilaDaSessao(s.id);
      if (get().sessao?.id !== s.id) return removidas.ids.length;
      const ids = new Set(removidas.ids);
      // Conserva adições que já tenham chegado depois da transação do Clear.
      set((estado) => ({ fila: estado.fila.filter((item) => !ids.has(item.id)) }));
      await get().actualizar();
      if (get().sessao?.id === s.id && removidas.ids.length) {
        const aviso = `Cleared ${removidas.ids.length} song${removidas.ids.length === 1 ? '' : 's'}`;
        set({ aviso });
        setTimeout(() => {
          if (get().sessao?.id === s.id && get().aviso === aviso) set({ aviso: null });
        }, 3500);
      }
      return removidas.ids.length;
    } finally {
      limpezasPendentes.delete(s.id);
    }
  },

  anunciarPosicao: async (ms) => {
    const s = get().sessao;
    if (!s || !get().possoControlar()) return;
    await procurarNaSessao(s.id, ms);
    if (get().sessao?.id === s.id) await get().actualizar();
  },

  actualizar: async () => {
    const s = get().sessao;
    if (!s) return;
    const filaAnterior = get().fila;
    const minha = geracao, pedido = ++leitura;
    let nova: SessaoDeEscuta | null, fila: ItemDaFila[];
    // Uma leitura falhada deixa tudo como estava; o Realtime traz o que mudou.
    try { [nova, fila] = await Promise.all([lerSessao(s.id), lerFila(s.id)]); } catch { return; }
    if (minha !== geracao || pedido !== leitura || get().sessao?.id !== s.id) return;
    if (get().sessao !== s) return;
    if (nova?.acabouEm) { get().desligar(); set({ acabouSemAviso: true }); return; }
    if (nova) set({ sessao: comAPedida(nova), ...(get().fila === filaAnterior ? { fila } : {}) });
  },

  /**
   * A FILA NAO SECA.
   *
   * Ate aqui, acabada a fila partilhada, a sessao parava -- e parava a espera
   * de maos humanas, o que numa sala com quatro pessoas e sempre a mesma mao.
   *
   * Quem enche e o ANFITRIAO, e so ele: quatro telemoveis a encher a mesma
   * fila ao mesmo tempo davam quatro vezes as mesmas musicas. E enche-se ANTES
   * de acabar (ver o `MINIMO_NA_FILA`), porque encher no silencio ja e tarde.
   *
   * As âncoras são a música actual e as últimas cinco ouvidas no Jam. O
   * retrato da sala só ordena os semelhantes: transformar o histórico de
   * toda a gente em faixas fictícias fazia entrar artistas sem relação com
   * o que estavam a ouvir. Sem sugestões confirmadas, não se inventa uma fila.
   */
  definirAutoFila: (v) => {
    set({ autoFila: v });
    void setJamAutoFila(v);
  },

  encherSeSecar: async (opcoes) => {
    if (aEncher) return aEncher;
    const s = get().sessao;
    if (s?.filaAutomaticaPausada || (s && limpezasPendentes.has(s.id))) return 'parado';
    // Com o Radio da sala ligado enche-se sempre (6/10); sem ele, desligado o
    // interruptor, a fila só tem o que alguém lá pôs.
    const comRadio = s?.radio === true;
    if (!comRadio && !get().autoFila) return 'parado';
    if (!s || !get().souAnfitriao()) return 'parado';
    // Ao LIGAR o Radio enche-se já (23/10, João: "o radio na jam não funciona
    // direito"): só enchia com menos de três na fila, e com a fila cheia ligar
    // não fazia nada que se visse. O lote entra depois do que lá está.
    const jaAgora = comRadio && !!opcoes?.jaAgora;
    if (!jaAgora && get().fila.length >= MINIMO_NA_FILA) return 'parado';
    const actual = s.track;
    if (!actual) return 'parado';
    const contexto: Track[] = ancorasDaSala(actual, percurso, trackKey, saltadas, doRadioNaSala, ALVOS_DA_SALA);
    const minha = geracao;
    const vigente = () => {
      const agora = get();
      return geracao === minha && (agora.sessao?.radio === true ? comRadio : !comRadio && agora.autoFila) && agora.souAnfitriao()
        && agora.sessao?.id === s.id && !!agora.sessao.track
        && agora.sessao.filaVersao === s.filaVersao && !agora.sessao.filaAutomaticaPausada && !limpezasPendentes.has(s.id)
        && trackKey(agora.sessao.track) === trackKey(actual)
        && (jaAgora || agora.fila.length < MINIMO_NA_FILA);
    };
    const encher = async (): Promise<Enchimento> => {
      // O Mix da sala (23/10): o que a SALA ouve (o retrato dela), e não uma
      // música. É o mesmo caminho do "Queue the whole list" sem Radio.
      const mixDaSala = comRadio && s.radioTipo === 'mix';
      if (comRadio && !mixDaSala) {
        const { faixas, dono } = await loteDoRadioDaSala(contexto, get().fila.map((i) => i.track));
        const doRadio = espalharArtistas(
          semOsSaltados(faixas),
          (t) => chaveDeArtista(displayArtist(t)),
          [...get().fila.slice(-3).map((i) => i.track), actual].map((t) => chaveDeArtista(displayArtist(t))),
        );
        if (!vigente()) return 'parado';
        return doRadio.length && await juntarDoRadio(s.id, doRadio, actual, dono, s.filaVersao) ? 'juntou' : 'nada';
      }
      const retrato = await retratoDaSessao(s.id);
      if (!vigente()) return 'parado';
      // As chaves canonicas, que e o que o `escolherAlvos` espera.
      const escutas = new Map<string, number>();
      for (const [nome, peso] of retrato) {
        const k = chaveDeArtista(nome);
        if (k) escutas.set(k, Math.max(escutas.get(k) ?? 0, peso));
      }
      // Nada do que está na fila, do que a sala já ouviu nesta sessão, nem do
      // que o Radio já lá pôs (23/10: só olhava para as últimas cinco).
      const jaLa = new Set(get().fila.map((i) => trackKey(i.track)));
      for (const t of [...contexto, ...percurso]) jaLa.add(trackKey(t));
      for (const k of doRadioNaSala) jaLa.add(k);
      const quantas = comRadio ? POR_ENCHIMENTO : POR_ENCHIMENTO_SEM_RADIO;
      let novas = semOsSaltados(await candidatasParaDescoberta(
        contexto, jaLa, new Set<string>(), quantas, ALVOS_DA_SALA, escutas,
        undefined, undefined, 'estrito',
      ));
      if (!vigente()) return 'parado';
      // O catálogo não conhece estes artistas (24/12): o rádio das próprias músicas, que é
      // o que salva o Smart shuffle nesses casos. Continua a partir só do que a sala ouve.
      if (novas.length < MINIMO_NA_FILA) {
        const jaVistas = new Set([...jaLa, ...novas.map(trackKey)]);
        const doRadio = (await radioDasMusicas(contexto.slice(0, 3)).catch(() => []))
          .map((x) => x.track).filter((t) => !jaVistas.has(trackKey(t)));
        if (!vigente()) return 'parado';
        novas = [...novas, ...semOsSaltados(doRadio)].slice(0, quantas);
      }
      if (!novas.length) return 'nada';
      return await juntarDoRadio(s.id, novas, actual, mixDaSala ? (await memoriaDoRadio().catch(() => null))?.dono ?? null : undefined, s.filaVersao)
        ? 'juntou' : 'nada';
    };
    aEncher = encher().catch((): Enchimento => 'nada');
    try {
      const r = await aEncher;
      if (r === 'nada') {
        registarNaFila('Jam: nothing found to add to the queue');
        if (!get().fila.length) registarFalhaCalada('jam-sem-musicas', 'the Jam queue is empty and nothing was found to add', { radio: !!get().sessao?.radio, pessoas: get().membros.length });
      }
      return r;
    } finally { aEncher = null; }
  },

  avancarPelaFila: async () => {
    const s = get().sessao;
    if (!s || !get().possoControlar() || avancando) return false;
    // A mesma função alimenta o Smart Cache, o crossfade e o avanço.
    const seguinte = usePlayer.getState().proximaFaixa();
    const primeira = get().fila[0];
    if (!seguinte || !primeira) return false;
    avancando = true;
    try {
      const avancou = await avancarFila(s.id, primeira.id);
      if (get().sessao?.id === s.id) await get().actualizar();
      // Encher depois de andar é do `useJamNaoPara`, que vê a fila curta venha ela de onde vier.
      return avancou;
    } finally { avancando = false; }
  },
}));

/** Só para testes: repõe a store entre casos. */
export function limparOuvirJuntos(): void {
  useOuvirJuntos.getState().desligar();
  useOuvirJuntos.setState({ relogio: null, euId: null });
}

export { membroDaLinha };

// A ponte existe mesmo com o player vazio e durante o primeiro render.
/**
 * O percurso desta sessão, para o "anterior" (ver `percursoDaSessao`).
 *
 * Em módulo e não no estado: não se desenha nada com isto, e pô-lo no estado
 * fazia redesenhar meia app a cada mudança de faixa. Uma subscrição única
 * apanha TODOS os caminhos por onde a faixa da sessão muda -- o realtime, a
 * releitura, o próprio comando -- em vez de haver quatro sítios a lembrar-se.
 */
// A preferencia e lida uma vez, no arranque: e por pessoa e nao por sessao,
// por isso nao tem de esperar por nenhuma.
void getJamAutoFila().then((v) => useOuvirJuntos.setState({ autoFila: v }));

/** Não é a minha vez no aux: diz-se, em vez de o servidor recusar e a app falar de um erro. */
function dizerQueNaoEAMinhaVez(id: string): void {
  const aviso = 'Not your turn with the aux yet';
  useOuvirJuntos.setState({ aviso });
  setTimeout(() => {
    const s = useOuvirJuntos.getState();
    if (s.sessao?.id === id && s.aviso === aviso) useOuvirJuntos.setState({ aviso: null });
  }, 3500);
}

useOuvirJuntos.subscribe((agora, antes) => {
  if (agora.sessao !== antes.sessao || agora.euId !== antes.euId) ligarCanalDasPassagens();
});

let percurso: Track[] = [];
useOuvirJuntos.subscribe((agora, antes) => {
  // O anfitrião saiu e a Jam passou para mim (28/9): diz-se, porque sou eu
  // que passo a avançar a fila. Aqui apanha-se o realtime e as releituras.
  if (passouParaMim(antes.sessao, agora.sessao, agora.euId)) {
    useOuvirJuntos.setState({ aviso: 'You are now the Jam host' });
  }
  if (agora.sessao?.id !== antes.sessao?.id) {
    percurso = []; doRadioNaSala = new Set(); saltadas = new Set(); artistasSaltados = new Set();
    return;
  }
  if (antes.sessao && agora.sessao && antes.sessao.velocidade !== agora.sessao.velocidade) mudouDeVelocidadeEm = Date.now();
  // Mudou de música antes de meio: a sala saltou-a, e não serve de ponto de partida.
  const saiu = antes.sessao?.track, entrou = agora.sessao?.track;
  if (saiu && entrou && trackKey(saiu) !== trackKey(entrou)) {
    mudouDeVelocidadeEm = 0;
    const onde = posicaoDaSessao(
      { ...antes.sessao!, duracaoMs: 0 }, agoraNoServidor(antes.relogio, Date.now()),
    );
    if (foiSaltadaNaSala(onde, (saiu.durationSeconds ?? 0) * 1000)) {
      saltadas.add(trackKey(saiu));
      if (doRadioNaSala.has(trackKey(saiu))) artistasSaltados.add(chaveDeArtista(displayArtist(saiu)));
    } else artistasSaltados.delete(chaveDeArtista(displayArtist(saiu)));
  }
  percurso = percursoDaSessao(
    percurso, antes.sessao?.track ?? null, agora.sessao?.track ?? null, trackKey,
  );
});

/** Sair de uma Jam em que ninguém entrou, sem a música parar: a fila dela passa a ser a de quem ouve. */
async function sairDaJamVazia(): Promise<void> {
  const jam = useOuvirJuntos.getState();
  const faixas = jam.fila.map((i) => i.track);
  try { await jam.abandonar(); } catch { return; } // sem rede: tenta-se no batimento seguinte
  const p = usePlayer.getState();
  if (p.current && p.queue.length <= 1 && faixas.length) usePlayer.setState({ queue: [p.current, ...faixas], queueIndex: 0, shuffleOrder: [] });
  avisarInfo('Your Jam ended', 'Nobody joined, so you are listening on your own');
}

registarOuvirJuntos(() => {
  const s = useOuvirJuntos.getState();
  if (!s.sessao) return null;
  const id = s.sessao.id;
  const aindaAqui = () => useOuvirJuntos.getState().sessao?.id === id;
  return {
    sessao: s.sessao, fila: s.fila,
    anfitriao: s.souAnfitriao(), convidadosControlam: s.sessao.convidadosControlam,
    temFaixa: !!s.sessao.track,
    semearAoTocar: s.autoFila,
    radio: s.sessao.radio === null ? null : { ligado: s.sessao.radio },
    sugerir: s.sugerir, semearFila: s.semearFila, anunciarFaixa: s.anunciarFaixa,
    alternarPausa: async () => {
      if (!aindaAqui()) return;
      const actual = useOuvirJuntos.getState();
      if (actual.sessao?.aTocar) await actual.anunciarPausa(actual.posicaoAgora() ?? usePlayer.getState().positionMs);
      else await actual.anunciarRetoma();
    },
    procurar: s.anunciarPosicao,
    avancar: async (automatico) => {
      if (!aindaAqui()) return;
      let actual = useOuvirJuntos.getState();
      // Com a passagem feita, cada um passa já para a que entrou, e só o anfitrião o diz ao servidor.
      const entrou = automatico ? entregarPassagem() : null;
      if (entrou) {
        if (!actual.souAnfitriao() || aAvancarSozinha) return;
        aAvancarSozinha = true;
        try { await avancarComAPassagem(id, entrou); } finally { aAvancarSozinha = false; }
        return;
      }
      // O fim automático tem um único dono, mesmo com convidados com controlo.
      if (automatico ? !actual.souAnfitriao() : !actual.possoControlar()) return;
      if (automatico && aAvancarSozinha) return;
      if (automatico) aAvancarSozinha = true;
      try {
      const versao = actual.sessao;
      // Uma sugestão pode ter chegado ao servidor antes do evento realtime.
      // Reler também evita consumir a fila antiga depois de uma mudança remota.
      await actual.actualizar();
      if (!aindaAqui()) return;
      actual = useOuvirJuntos.getState();
      if (actual.sessao?.track?.sourceId !== versao?.track?.sourceId ||
          actual.sessao?.comecouEmServidor !== versao?.comecouEmServidor) return;
      if (!usePlayer.getState().proximaFaixa()) {
        // Fila vazia no fim: tenta-se encher antes de calar a sala (24/12), e só uns segundos.
        const inicio = actual.sessao;
        await Promise.race([actual.encherSeSecar(), new Promise((r) => setTimeout(r, ESPERA_PELA_SEGUINTE_MS))]);
        actual = useOuvirJuntos.getState();
        if (!aindaAqui() || actual.sessao?.comecouEmServidor !== inicio?.comecouEmServidor) return;
        if (!usePlayer.getState().proximaFaixa()) {
          if (!automatico) return;
          paradaPorFalta = inicio?.comecouEmServidor ?? null;
          await actual.anunciarPausa(Math.max(usePlayer.getState().durationMs, (inicio?.track?.durationSeconds ?? 0) * 1000));
          return;
        }
      }
      await actual.avancarPelaFila();
      } finally { if (automatico) aAvancarSozinha = false; }
    },
    recuar: async () => {
      if (!aindaAqui()) return false;
      const actual = useOuvirJuntos.getState();
      // A mesma licença do "seguinte" à mão: recuar muda o que TODA a gente
      // ouve. Sem ela, o botão recomeça a faixa, como recomeçava antes.
      if (!actual.possoControlar()) return false;
      const anterior = anteriorDaSessao(percurso);
      if (!anterior) return false;
      // A que estava a tocar volta para a FRENTE da fila: quem recua quer ouvir
      // a de trás, não perder esta.
      const atual = actual.sessao?.track ?? null;
      // Fora da minha vez no aux o servidor recusava-a, e o "anterior" não fazia nada.
      if (atual && actual.minhaVez()) await actual.sugerir(atual, true).catch(() => {});
      if (!aindaAqui()) return false;
      await useOuvirJuntos.getState().anunciarFaixa(anterior);
      return true;
    },
    sairAoFechar: () => {
      if (fecho) return fecho;
      const operacao = (async () => {
        if (!aindaAqui()) return !useOuvirJuntos.getState().sessao;
        await useOuvirJuntos.getState().abandonar();
        return true;
      })();
      fecho = operacao;
      void operacao.then(() => { fecho = null; }, () => { fecho = null; });
      return operacao;
    },
    avisarErro: () => {
      if (aindaAqui()) useOuvirJuntos.setState({ aviso: "Couldn't update Jam. Please try again." });
    },
  };
});
