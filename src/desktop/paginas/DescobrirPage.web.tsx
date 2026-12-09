import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { fetchLyrics } from '../../api/lyrics';
import { saveToLibrary } from '../../api/library';
import { CoracaoAnimado } from '../../components/CoracaoAnimado';
import { COR_DO_ICONE_NO_METAL } from '../../components/DiscoDeMetal';
import { FriendAvatar } from '../../components/FriendAvatar';
import { useCoracaoAoCarregar } from '../../hooks/useCoracaoAoCarregar';
import { musicaDoAmigo } from '../../lib/amigosNaLateral';
import { artistaPrincipal, chaveDeArtista, displayArtist, tituloDaFaixa } from '../../lib/artistName';
import { avisarErro, avisarFeito, avisarInfo } from '../../lib/avisoDeRemocao';
import { capaQuadradaGrande } from '../../lib/capaGrande';
import { contextoDaPrateleira } from '../../lib/contextoDaDescoberta';
import {
  acaoDoDiscover, ASSENTAR_NO_PC_MS, ESPERA_DA_CARTA_MS, ladoDaCapa, letraDoNome, LINHAS_QUE_VEM, passoDaRoda, RODA_MS, VEU_DO_DISCOVER,
} from '../../lib/discoverNoPc';
import { deveGuardar, duploToque, JANELA_DO_DUPLO_TOQUE_MS } from '../../lib/duploToque';
import {
  ABAS_DO_FEED, acabouPorSi, cartasDoNovo, cartasDosAmigos, cartasParaTi, faixaDaCarta, naoVistasPrimeiro, partesDoTitulo,
  posicaoDoRefraoMs, textoDaContagem, tituloDoCartao, type AbaDoFeed, type CartaDoFeed, type MusicaDeAmigo, type TipoDaCarta,
} from '../../lib/feedDescobrir';
import { alternarGuardada } from '../../lib/guardarFaixa';
import { estadoDaLetraSobACapa } from '../../lib/letraSobACapa';
import { lyricsIdentity } from '../../lib/lyricsMatch';
import type { LyricLine } from '../../lib/lyricsParser';
import { mensagemDeErro } from '../../lib/mensagemDeErro';
import { PRE_ESCUTA_S } from '../../lib/refrao';
import { useDestinos } from '../../navigation/destinos';
import { generoDaFaixa } from '../../state/catalogoDeFaixas';
import { chaveDoArtistaPrincipal, faixasDoLancamento } from '../../state/lancamentosNoRadio';
import { useNovosLancamentos } from '../../state/novosLancamentos';
import { lerOuvidasDosAmigos, useOuvidasDosAmigos } from '../../state/ouvidasDosAmigos';
import { usePlayer } from '../../state/player';
import { refrescarDescobertas, useRecomendacoes } from '../../state/recomendacoes';
import { ouvirRefrao, pararRefrao, prepararRefrao, temRefrao, useRefrao } from '../../state/refrao';
import { useSalaDoPalco } from '../../state/salaDoPalco';
import { savedKey, useSaved } from '../../state/saved';
import { useSocial } from '../../state/social';
import type { Track } from '../../types';
import { CaixaDaCapa } from '../CaixaDaCapa.web';
import { useCapaMetal } from '../CapaMetal3D.web';
import { estilos as estilosDasFichas, FichaDoPc } from '../FichasDaBiblioteca.web';
import type { CommonPageProps } from '../rotas';
import { SalaDoPalco } from '../SalaDoPalco.web';
import { COR, ESP, FONT, RAIO } from '../tokens.web';
import { Button, capaDaFaixa, comDica, Empty, IconButton, marcar } from '../ui.web';
import { tomarTeclasDaJanela } from '../useAtalhosDaJanela.web';
import { preCarregarCapaGrande, useCapaGrande } from '../useCapaGrande.web';
import { useSaida } from '../useSaida.web';

/**
 * O Discover do PC (9/12, a A · Palco de `docs/discover-pc-maquete.html`, escolhida
 * pelo João): o do iPhone (`screens/DescobrirScreen.tsx`) com rato, teclado e a sala.
 * Uma música de cada vez, em grande: a capa à esquerda (em caixa, `CaixaDaCapa`) e o
 * resto à direita, a tocar do refrão 15 s. As cartas são as mesmas
 * (`lib/feedDescobrir.ts`), e a pré-escuta é a do PC (`state/refrao.ts`, o IFrame de
 * `PreEscutaDoRefrao.web.tsx`): a música que tocava fica mais baixa por baixo.
 *
 * A roda, ↑ ↓ ou as setas da direita passam de música; o Espaço cala; o Enter toca a
 * música inteira; L guarda; Q põe na fila. Um clique na capa cala, dois guardam, e o
 * botão direito abre o menu da música. A sala pinta-se com a capa da carta.
 *
 * Só toca com o Discover à frente e a janela visível, e a rodar depressa não toca nada
 * a meio (`ESPERA_DA_CARTA_MS`): só a carta em que se pára.
 */

const NOMES = { titulo: (t: Track) => tituloDaFaixa(t), artista: (t: Track) => displayArtist(t) };

const ICONE_DO_PORQUE: Record<TipoDaCarta, keyof typeof Ionicons.glyphMap> = {
  descobrir: 'sparkles', amigos: 'people', raros: 'diamond', novo: 'disc', amigo: 'person',
};

/**
 * As letras das cartas: só as sincronizadas do lrclib, como no iPhone. Sem o `videoId`,
 * o `fetchLyrics` não vai ao YouTube Music: nenhum pedido ao YouTube por carta.
 */
const letrasDasCartas = new Map<string, LyricLine[] | null>();
const LETRAS_ATE = 60;

async function letraDaCarta(t: Track): Promise<LyricLine[] | null> {
  const k = savedKey(t);
  if (letrasDasCartas.has(k)) return letrasDasCartas.get(k) ?? null;
  const id = lyricsIdentity(t);
  try {
    const d = await fetchLyrics(id.title, id.artist, t.durationSeconds ?? undefined);
    const linhas = d?.timingAvailable && !d.instrumental && d.parsedLines.length ? d.parsedLines : null;
    letrasDasCartas.set(k, linhas);
    for (const chave of letrasDasCartas.keys()) {
      if (letrasDasCartas.size <= LETRAS_ATE) break;
      letrasDasCartas.delete(chave);
    }
    return linhas;
  } catch {
    return null;
  }
}

function useLetraDaCarta(faixa: Track | null, ler: boolean): { linhas: LyricLine[] | null; lida: boolean } {
  const k = faixa ? savedKey(faixa) : null;
  const [, setVersao] = useState(0);
  useEffect(() => {
    if (!ler || !faixa || !k || letrasDasCartas.has(k)) return;
    let viva = true;
    void letraDaCarta(faixa).then(() => { if (viva) setVersao((v) => v + 1); });
    return () => { viva = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, ler]);
  return { linhas: k ? letrasDasCartas.get(k) ?? null : null, lida: !faixa || (!!k && letrasDasCartas.has(k)) };
}

/** Verdadeiro só depois de `ligado` ficar verdadeiro `ms` seguidos; falso logo que deixa de estar. */
function useAssente(ligado: boolean, ms: number): boolean {
  const [assente, setAssente] = useState(false);
  useEffect(() => {
    if (!ligado) { setAssente(false); return; }
    const t = setTimeout(() => setAssente(true), ms);
    return () => clearTimeout(t);
  }, [ligado, ms]);
  return ligado && assente;
}

/** A janela à vista (não minimizada nem no tabuleiro). */
function useJanelaVisivel(): boolean {
  const [visivel, setVisivel] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const mudou = () => setVisivel(!document.hidden);
    document.addEventListener('visibilitychange', mudou);
    return () => document.removeEventListener('visibilitychange', mudou);
  }, []);
  return visivel;
}

/** O relógio da carta que soa, por prazos absolutos (4 vezes por segundo, e só enquanto soa). */
function useRelogio(ativo: boolean): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!ativo) return;
    let espera: ReturnType<typeof setTimeout>;
    const passo = () => {
      const n = Date.now();
      setAgora(n);
      espera = setTimeout(passo, 250 - (n % 250));
    };
    passo();
    return () => clearTimeout(espera);
  }, [ativo]);
  return agora;
}

/** Há um diálogo ou um menu abertos (as teclas são deles). */
const comDialogo = () => !!document.querySelector('[data-dt~="dialogo"], [role="dialog"], [role="menu"], [aria-modal="true"]');

const editavel = (el: HTMLElement | null) => {
  if (!el?.tagName) return false;
  const tag = el.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable || el.getAttribute?.('role') === 'slider';
};

export function DescobrirPage({ tocarMusica, more, share, salaNaPagina = false, visivel = true, aoAdicionarAPlaylist }: CommonPageProps & {
  /** Com "Now Playing colour: This page", a sala fica só atrás da página. */
  salaNaPagina?: boolean;
  /** Falso com o Now Playing ou o Jam por cima: o Discover cala-se como ao sair. */
  visivel?: boolean;
  aoAdicionarAPlaylist: (t: Track) => void;
}) {
  const { irPara } = useDestinos();
  const capa3D = useCapaMetal();
  const janelaVisivel = useJanelaVisivel();
  const focado = visivel && janelaVisivel;
  const assente = useAssente(focado, ASSENTAR_NO_PC_MS);

  const [aba, setAba] = useState<AbaDoFeed>('paraTi');
  const [indice, setIndice] = useState(0);
  /** Para onde se andou (a cena entra de baixo ou de cima). */
  const [sentido, setSentido] = useState<1 | -1 | 0>(0);
  /** Calou-se na capa ou no Espaço: não volta a soar até mudar de carta. */
  const [calada, setCalada] = useState(false);
  const [medidas, setMedidas] = useState({ largura: 0, altura: 0 });

  // As recomendações: a Home já as pede; quem chega direto ao Discover também.
  useEffect(() => { void useRecomendacoes.getState().carregar(); }, []);
  const descobrir = useRecomendacoes((s) => s.descobrir);
  const raros = useRecomendacoes((s) => s.nuncaLancado);
  const dosAmigos = useRecomendacoes((s) => s.amigos);
  const lancamentos = useNovosLancamentos((s) => s.itens);
  const amigos = useSocial((s) => s.friends);
  const ouvidas = useOuvidasDosAmigos((s) => s.ouvidas);
  const ouvidasLidas = useOuvidasDosAmigos((s) => s.lidasEm > 0);
  const aLerOuvidas = useOuvidasDosAmigos((s) => s.aLer);
  const aceites = useMemo(() => amigos.filter((a) => a.status === 'accepted'), [amigos]);
  const paraLer = useMemo(() => aceites.map((a) => ({ friendId: a.friendId, nome: a.name || a.username, avatarUrl: a.avatarUrl })), [aceites]);

  // As cartas de uma aba ficam como estavam enquanto se está nela (como no iPhone): uma
  // lista que mudasse por baixo trocava a carta à frente. Refrescar volta a montá-la.
  const fixas = useRef(new Map<AbaDoFeed, CartaDoFeed[]>()).current;
  const vistas = useRef(new Set<string>()).current;
  const [revisao, setRevisao] = useState(0);
  const cartas = useMemo(() => {
    void revisao;
    const ja = fixas.get(aba);
    if (ja?.length) return ja;
    let novas: CartaDoFeed[];
    const guardadas = useSaved.getState().keys;
    if (aba === 'paraTi') {
      novas = cartasParaTi({ descobrir, amigos: dosAmigos, raros }, NOMES, {
        generoDe: generoDaFaixa,
        artistaDe: (t) => chaveDeArtista(artistaPrincipal(displayArtist(t))),
        guardada: (t) => guardadas.has(savedKey(t)),
      });
    } else if (aba === 'novo') novas = cartasDoNovo(lancamentos);
    else {
      const aOuvir: MusicaDeAmigo[] = [];
      for (const a of aceites) {
        const m = musicaDoAmigo(a);
        if (m) aOuvir.push({ friendId: a.friendId, nome: a.name || a.username, avatarUrl: a.avatarUrl, musica: m });
      }
      novas = cartasDosAmigos(aOuvir, NOMES, ouvidas, {
        amigosDeAgora: new Set(aceites.map((a) => a.friendId)),
        guardada: (t) => guardadas.has(savedKey(t)),
      });
      if (!ouvidasLidas) return naoVistasPrimeiro(novas, vistas);
    }
    novas = naoVistasPrimeiro(novas, vistas);
    if (novas.length) fixas.set(aba, novas);
    return novas;
  }, [aba, descobrir, raros, dosAmigos, lancamentos, aceites, ouvidas, ouvidasLidas, revisao, fixas, vistas]);
  const n = cartas.length;

  // As recentes dos amigos: só com a aba Friends à frente (e parada).
  useEffect(() => {
    if (aba !== 'amigos' || !assente) return;
    void lerOuvidasDosAmigos(paraLer);
  }, [aba, assente, paraLer]);

  // As músicas de um lançamento: da carta à frente e das duas seguintes (uma ida ao
  // YouTube Music por disco, guardada na sessão), para chegarem à frente já lidas.
  const [resolvidas, setResolvidas] = useState<Map<string, Track | null>>(new Map());
  const aLer = useRef(new Set<string>()).current;
  const carta = cartas[indice] ?? null;
  const cartaSeguinte = cartas[indice + 1] ?? null;
  const faixaDe = useCallback((c: CartaDoFeed | null): Track | null => (c ? c.faixa ?? resolvidas.get(c.chave) ?? null : null), [resolvidas]);
  const faixa = faixaDe(carta);
  const faixaSeguinte = faixaDe(cartaSeguinte);
  const lerLancamento = useCallback((c: CartaDoFeed | null) => {
    const l = c?.lancamento;
    if (!l || resolvidas.has(c.chave) || aLer.has(c.chave)) return;
    const chave = c.chave;
    aLer.add(chave);
    void faixasDoLancamento(l).then((fs) => {
      setResolvidas((m) => new Map(m).set(chave, faixaDaCarta(fs, l.chave, chaveDoArtistaPrincipal)));
    }).catch(() => {}).finally(() => aLer.delete(chave));
  }, [resolvidas, aLer]);
  const depoisDaSeguinte = cartas[indice + 2] ?? null;
  useEffect(() => {
    if (!assente) return;
    for (const c of [carta, cartaSeguinte, depoisDaSeguinte]) if (c?.lancamento && !resolvidas.has(c.chave)) lerLancamento(c);
  }, [carta, cartaSeguinte, depoisDaSeguinte, assente, resolvidas, lerLancamento]);
  useEffect(() => { if (carta && focado) vistas.add(carta.chave); }, [carta, focado, vistas]);

  // A capa grande da seguinte já pedida (a maxres do YouTube, como no Now Playing).
  useEffect(() => { if (focado) preCarregarCapaGrande(faixaSeguinte); }, [focado, faixaSeguinte]);

  // A sala com a capa da carta, e um pouco mais escura do que no topo da Home.
  const capaPequena = carta ? (carta.capa ?? (faixa ? capaDaFaixa(faixa) : null)) : null;
  useEffect(() => {
    useSalaDoPalco.setState({ foco: capaPequena ? { capa: capaPequena, faixa } : null });
  }, [capaPequena, faixa]);
  useEffect(() => {
    useSalaDoPalco.setState({ veu: VEU_DO_DISCOVER });
    return () => useSalaDoPalco.setState({ foco: null, veu: 0 });
  }, []);

  // A pré-escuta da carta à frente: com o Discover parado à frente e a janela à vista,
  // e só na carta em que se pára. A de uma carta que já ficou para trás cala-se logo.
  const doFeed = useRef<string | null>(null);
  useEffect(() => {
    const soa = useRefrao.getState().faixa;
    if (soa && soa.sourceId === doFeed.current && soa.sourceId !== faixa?.sourceId) pararRefrao();
    if (!assente || calada || !faixa || !temRefrao(faixa)) return;
    if (useRefrao.getState().faixa?.sourceId === faixa.sourceId) return;
    const t = setTimeout(() => {
      if (useRefrao.getState().faixa?.sourceId === faixa.sourceId) return;
      doFeed.current = faixa.sourceId;
      ouvirRefrao(faixa);
    }, ESPERA_DA_CARTA_MS);
    return () => clearTimeout(t);
  }, [assente, calada, faixa]);
  // Sair (o Now Playing por cima, a janela escondida) cala a do Discover; a de outro sítio fica.
  useEffect(() => {
    if (focado) return;
    const f = useRefrao.getState().faixa;
    if (f && f.sourceId === doFeed.current) pararRefrao();
  }, [focado]);
  useEffect(() => () => {
    const f = useRefrao.getState().faixa;
    if (f && f.sourceId === doFeed.current) pararRefrao();
    prepararRefrao(null);
  }, []);
  // A seguinte preparada (o ponto do refrão já sabido), depois de a da frente soar.
  const somAFrente = useRefrao((s) => !!faixa && s.faixa?.sourceId === faixa.sourceId && s.ate != null);
  const podePreparar = assente && (somAFrente || calada || !faixa || !temRefrao(faixa));
  useEffect(() => {
    if (!focado) { prepararRefrao(null); return; }
    if (!podePreparar) return;
    if (cartaSeguinte?.lancamento && !faixaSeguinte) { lerLancamento(cartaSeguinte); return; }
    prepararRefrao(faixaSeguinte);
  }, [focado, podePreparar, cartaSeguinte, faixaSeguinte, lerLancamento]);

  const indiceRef = useRef(indice);
  indiceRef.current = indice;
  const ir = useCallback((alvo: number) => {
    const de = indiceRef.current;
    if (alvo < 0 || alvo >= n || alvo === de) return;
    setSentido(alvo > de ? 1 : -1);
    setIndice(alvo);
    setCalada(false);
  }, [n]);

  // No fim dos 15 s, a seguinte (só quando acabou por si: ver `acabouPorSi`).
  const seguinte = useRef(() => {});
  seguinte.current = () => ir(indiceRef.current + 1);
  useEffect(() => {
    let antes = useRefrao.getState();
    return useRefrao.subscribe((s) => {
      const era = antes;
      antes = s;
      if (!era.faixa || s.faixa || era.faixa.sourceId !== doFeed.current) return;
      if (acabouPorSi(era.ate, Date.now())) seguinte.current();
    });
  }, []);

  const aoPrimeiro = () => { setSentido(0); setIndice(0); setCalada(false); };
  const calarDoFeed = () => {
    const f = useRefrao.getState().faixa;
    if (f && f.sourceId === doFeed.current) pararRefrao();
  };

  // O refresh (como no iPhone): as cartas já vistas passam para o fim; o For you vai
  // buscar descobertas novas quando restam poucas por ver; o Friends volta a ler.
  const [aRefrescar, setARefrescar] = useState(false);
  const aRefrescarRef = useRef(false);
  const abaRef = useRef(aba);
  abaRef.current = aba;
  const avisarSeNadaNovo = useRef(false);
  const refrescar = async () => {
    if (aRefrescarRef.current) return;
    aRefrescarRef.current = true;
    setARefrescar(true);
    const qual = aba;
    if (carta) vistas.add(carta.chave);
    const porVer = (fixas.get(qual) ?? cartas).filter((c) => !vistas.has(c.chave)).length;
    const rede = qual === 'paraTi' && porVer < 10
      ? refrescarDescobertas(vistas)
      : qual === 'amigos' ? lerOuvidasDosAmigos(paraLer, true) : Promise.resolve();
    await Promise.all([rede.catch(() => {}), new Promise((r) => setTimeout(r, 450))]);
    aRefrescarRef.current = false;
    setARefrescar(false);
    if (abaRef.current !== qual) return;
    calarDoFeed();
    fixas.delete(qual);
    avisarSeNadaNovo.current = true;
    aoPrimeiro();
    setRevisao((r) => r + 1);
  };
  useEffect(() => {
    if (!avisarSeNadaNovo.current) return;
    avisarSeNadaNovo.current = false;
    if (!cartas.length || vistas.has(cartas[0]!.chave)) avisarInfo('No new songs right now');
  }, [cartas, vistas]);

  const escolherAba = (a: AbaDoFeed) => {
    if (a === aba) { void refrescar(); return; }
    calarDoFeed();
    setAba(a);
    aoPrimeiro();
    setRevisao((r) => r + 1);
  };

  // As ações da carta à frente (os botões, as teclas e a capa).
  const calar = () => {
    if (!faixa || !temRefrao(faixa)) return;
    const soa = useRefrao.getState().faixa?.sourceId === faixa.sourceId;
    if (soa) { setCalada(true); pararRefrao(); } else { setCalada(false); doFeed.current = faixa.sourceId; ouvirRefrao(faixa); }
  };
  const tocarInteira = () => {
    if (!faixa) return;
    void tocarMusica(faixa, [faixa], contextoDaPrateleira(carta?.lancamento ? 'nuncaLancado' : 'descobrir'));
  };
  const guardar = (f: Track) => alternarGuardada(f).catch((e) => avisarErro(mensagemDeErro(e, "Couldn't update your library.")));
  /** Dois cliques na capa: só guarda, nunca tira (como no iPhone). */
  const gostar = (f: Track) => {
    if (!deveGuardar(useSaved.getState().keys.has(savedKey(f)))) return;
    useSaved.getState().markSaved(f, true);
    void saveToLibrary(f).catch((e) => {
      useSaved.getState().markSaved(f, false);
      avisarErro(mensagemDeErro(e, "Couldn't update your library."));
    });
  };
  const porNaFila = (f: Track) => { usePlayer.getState().addToQueue(f); avisarFeito('Added to queue', tituloDaFaixa(f)); };

  // As teclas, com o Discover à frente.
  const acoes = useRef({ calar, tocarInteira, gostar, porNaFila, ir, faixa, indice });
  acoes.current = { calar, tocarInteira, gostar, porNaFila, ir, faixa, indice };
  useEffect(() => {
    if (!focado || n === 0) return;
    return tomarTeclasDaJanela((e) => {
      const a = acoes.current;
      const alvo = e.target as HTMLElement | null;
      const acao = acaoDoDiscover({
        key: e.key, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey, repetida: e.repeat,
        editavel: editavel(alvo),
        emBotao: !!alvo?.closest?.('button, a, [role="button"], [role="link"], [role="tab"], [role="checkbox"]'),
        comDialogo: comDialogo(),
        comRefrao: temRefrao(a.faixa),
      });
      if (!acao) return false;
      if (acao === 'seguinte') a.ir(a.indice + 1);
      else if (acao === 'anterior') a.ir(a.indice - 1);
      else if (acao === 'calar') a.calar();
      else if (acao === 'inteira') a.tocarInteira();
      else if (a.faixa && acao === 'guardar') void guardar(a.faixa);
      else if (a.faixa && acao === 'fila') a.porNaFila(a.faixa);
      return true;
    });
  }, [focado, n]);

  // A roda do rato: uma música por gesto.
  const corpo = useRef<View | null>(null);
  useEffect(() => {
    const el = corpo.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    let ate = 0;
    const rodar = (e: WheelEvent) => {
      const agora = performance.now();
      const passo = passoDaRoda(e.deltaX, e.deltaY);
      if (!passo) return;
      e.preventDefault();
      if (agora < ate) return;
      ate = agora + RODA_MS;
      acoes.current.ir(acoes.current.indice + passo);
    };
    el.addEventListener('wheel', rodar, { passive: false });
    return () => el.removeEventListener('wheel', rodar);
  }, [n > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const vazio = aba === 'paraTi'
    ? { icon: 'compass-outline' as const, title: 'Nothing new yet', body: 'Play a few songs and new music for you shows up here.' }
    : aba === 'novo'
      ? { icon: 'disc-outline' as const, title: 'No new releases yet', body: 'New songs from the artists you play show up here.' }
      : aceites.length === 0
        ? { icon: 'people-outline' as const, title: 'No friends yet', body: 'Add friends to see what they play.', action: <Button onPress={() => irPara({ tipo: 'social' })}>Find friends</Button> }
        : { icon: 'people-outline' as const, title: 'Nothing from your friends yet', body: 'Songs your friends play show up here.' };
  const aCarregar = aba === 'amigos' && n === 0 && !ouvidasLidas && (aLerOuvidas || aceites.length > 0);

  const lado = ladoDaCapa(medidas.largura, medidas.altura);
  return (
    <View style={estilos.raiz}>
      {salaNaPagina ? <SalaDoPalco onde="pagina" /> : null}
      <View style={estilos.topo}>
        <View style={estilosDasFichas.fichas}>
          {ABAS_DO_FEED.map((a) => <FichaDoPc key={a.id} on={a.id === aba} rotulo={a.rotulo} aoPremir={() => escolherAba(a.id)} />)}
        </View>
        <View style={estilos.direitaDoTopo}>
          {/* As teclas acendem com as cartas (nada aparece aos saltos). */}
          <View {...marcar('dc-teclas', n > 0 ? '' : 'apagadas')} aria-hidden={n === 0} style={estilos.teclas}>
            <Tecla teclas={['↑', '↓']} rotulo="Browse" />
            <Tecla teclas={['Space']} rotulo="Mute" />
            <Tecla teclas={['Enter']} rotulo="Play song" />
          </View>
          <Pressable {...comDica('New picks', undefined, 'premir')} accessibilityRole="button"
            accessibilityLabel="New picks" onPress={() => void refrescar()}
            style={({ hovered }: any) => [estilos.redondo, hovered && estilos.redondoHover]}>
            <View {...marcar(aRefrescar ? 'dc-roda' : '')}><Ionicons name="refresh" size={16} color={COR.texto} /></View>
          </Pressable>
        </View>
      </View>

      <View ref={corpo} style={estilos.corpo}
        onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setMedidas({ largura: Math.round(width), altura: Math.round(height) }); }}>
        {n === 0 ? (
          <View {...marcar('dc-surge')} style={estilos.vazio}>
            {aCarregar ? <ActivityIndicator color={COR.textoFraco} /> : <Empty {...vazio} />}
          </View>
        ) : carta && medidas.altura > 0 ? <>
          <Cena key={`${aba}:${carta.chave}`} carta={carta} faixa={faixa} lido={!carta.lancamento || resolvidas.has(carta.chave)}
            sentido={sentido} lado={lado} capa3D={capa3D} calada={calada} lerLetra={focado}
            aoCalar={calar} aoGostar={gostar} aoTocarInteira={tocarInteira}
            aoArtista={() => irPara({ tipo: 'artista', nome: carta.artista })}
            aoGuardar={guardar} aoPlaylist={aoAdicionarAPlaylist} aoFila={porNaFila}
            aoPartilhar={(f) => share?.({ itemType: 'track', item: f, name: tituloDaFaixa(f) })}
            aoMenu={(f) => void more(f, contextoDaPrateleira(carta.lancamento ? 'nuncaLancado' : 'descobrir'), { de: { tipo: 'prateleira', nome: 'Discover' } })} />
          {/* A letra da seguinte já pedida: chega à frente arrumada. */}
          <LetraDeTras faixa={faixaSeguinte} ler={focado} />
          <View {...marcar('dc-surge')} style={estilos.nav}>
            <Seta nome="chevron-up" rotulo="Previous song" desligada={indice === 0} aoPremir={() => ir(indice - 1)} />
            <Text style={estilos.contagem}>{`${indice + 1} of ${n}`}</Text>
            <Seta nome="chevron-down" rotulo="Next song" desligada={indice >= n - 1} aoPremir={() => ir(indice + 1)} />
          </View>
          <ASeguir carta={cartaSeguinte} aoPremir={() => ir(indice + 1)} />
        </> : null}
      </View>
    </View>
  );
}

/** A seguinte, pequena, em baixo à direita: acende a chegar e apaga na última carta. */
function ASeguir({ carta, aoPremir }: { carta: CartaDoFeed | null; aoPremir: () => void }) {
  const { montado, aSair } = useSaida(!!carta, 200);
  const ultima = useRef<CartaDoFeed | null>(null);
  if (carta) ultima.current = carta;
  const c = ultima.current;
  if (!montado || !c) return null;
  return <Pressable {...marcar('premir', 'dc-seguinte', aSair ? 'a-sair' : '')} accessibilityRole="button" disabled={aSair}
    accessibilityLabel={`Next: ${c.titulo}`} onPress={aoPremir} style={estilos.seguinte}>
    <View key={c.chave} {...marcar('dc-surge')} style={estilos.seguinteDentro}>
      {c.capa ? <img src={c.capa} alt="" draggable={false} style={estiloDaMiniatura} /> : <View style={estilos.semMiniatura} />}
      <View style={{ minWidth: 0, flexShrink: 1 }}>
        <Text style={estilos.seguinteRotulo}>Next</Text>
        <Text numberOfLines={1} style={estilos.seguinteNome}>{`${c.titulo} · ${c.artista}`}</Text>
      </View>
    </View>
  </Pressable>;
}

const estiloDaMiniatura: React.CSSProperties = { width: 36, height: 36, borderRadius: RAIO.ctrl, objectFit: 'cover', opacity: 0.85, flex: 'none' };

/** A letra da carta de trás, pedida antes de chegar à frente (não desenha nada). */
function LetraDeTras({ faixa, ler }: { faixa: Track | null; ler: boolean }) {
  useLetraDaCarta(faixa, ler);
  return null;
}

function Tecla({ teclas, rotulo }: { teclas: string[]; rotulo: string }) {
  return <View style={estilos.tecla}>
    {teclas.map((t) => <Text key={t} style={estilos.kbd}>{t}</Text>)}
    <Text style={estilos.teclaRotulo}>{rotulo}</Text>
  </View>;
}

function Seta({ nome, rotulo, desligada, aoPremir }: { nome: keyof typeof Ionicons.glyphMap; rotulo: string; desligada: boolean; aoPremir: () => void }) {
  return <Pressable {...comDica(rotulo, undefined, 'premir')} accessibilityRole="button" accessibilityLabel={rotulo} disabled={desligada} onPress={aoPremir}
    style={({ hovered }: any) => [estilos.redondo, hovered && !desligada && estilos.redondoHover, desligada && { opacity: 0.35 }]}>
    <Ionicons name={nome} size={16} color={COR.texto} />
  </Pressable>;
}

/** A carta à frente: a capa em caixa e, à direita, o nome, de onde vem, a letra e os botões. */
function Cena({
  carta, faixa, lido, sentido, lado, capa3D, calada, lerLetra,
  aoCalar, aoGostar, aoTocarInteira, aoArtista, aoGuardar, aoPlaylist, aoFila, aoPartilhar, aoMenu,
}: {
  carta: CartaDoFeed; faixa: Track | null; lido: boolean; sentido: 1 | -1 | 0; lado: number; capa3D: boolean; calada: boolean; lerLetra: boolean;
  aoCalar: () => void; aoGostar: (t: Track) => void; aoTocarInteira: () => void; aoArtista: () => void;
  aoGuardar: (t: Track) => Promise<unknown>; aoPlaylist: (t: Track) => void; aoFila: (t: Track) => void; aoPartilhar: (t: Track) => void;
  aoMenu: (t: Track) => void;
}) {
  const quadrada = capaQuadradaGrande(carta.capa, 800);
  const grande = useCapaGrande(faixa ?? { source: '', sourceId: '', artworkUrl: null });
  const uri = quadrada ?? (faixa ? grande : null) ?? carta.capa;
  const titulo = tituloDoCartao(carta, faixa, lido, tituloDaFaixa);
  const partes = titulo != null ? partesDoTitulo(titulo) : null;
  const minha = useRefrao((s) => !!faixa && s.faixa?.sourceId === faixa.sourceId);
  const ate = useRefrao((s) => (faixa && s.faixa?.sourceId === faixa.sourceId ? s.ate : null));
  const inicioS = useRefrao((s) => (faixa && s.faixa?.sourceId === faixa.sourceId ? s.inicioS : null));
  const letra = useLetraDaCarta(faixa, lerLetra);
  const semLetra = letra.lida && !letra.linhas;
  const guardada = useSaved((s) => (faixa ? s.keys.has(savedKey(faixa)) : false));
  const coracao = useCoracaoAoCarregar(guardada, () => (faixa ? aoGuardar(faixa) : undefined));

  // Os 15 s enchem o Play da esquerda para a direita, por um prazo absoluto (o `ate`),
  // numa transição de CSS: nada disto passa pelo React a cada fotograma. O Play é de
  // metal (9/12, a M1: no PC o play é sempre o metal): o que já tocou fica polido, e o
  // fio de luz vai num trilho da largura do botão, que anda pela própria largura
  // (o translateX em percentagem), com a mesma transição. Só transform: a maquete
  // mexia o `left` e a sombra a cada fotograma, e via-se aos saltos.
  const enche = useRef<View | null>(null);
  const trilho = useRef<View | null>(null);
  useEffect(() => {
    const el = enche.current as unknown as HTMLElement | null;
    const fio = trilho.current as unknown as HTMLElement | null;
    if (!el?.style) return;
    el.style.transition = 'none';
    if (fio?.style) fio.style.transition = 'opacity 200ms linear';
    if (ate == null) {
      el.style.transform = 'scaleX(0)';
      if (fio?.style) { fio.style.opacity = '0'; }
      return;
    }
    const total = PRE_ESCUTA_S * 1000;
    const falta = Math.max(0, ate - Date.now());
    const f = 1 - falta / total;
    el.style.transform = `scaleX(${f})`;
    if (fio?.style) { fio.style.transition = 'none'; fio.style.transform = `translateX(${f * 100}%)`; }
    void el.offsetWidth;
    el.style.transition = `transform ${falta}ms linear`;
    el.style.transform = 'scaleX(1)';
    if (fio?.style) {
      fio.style.transition = `transform ${falta}ms linear, opacity 200ms linear`;
      fio.style.transform = 'translateX(100%)';
      fio.style.opacity = '1';
    }
  }, [ate]);

  // Um clique na capa cala ou volta a tocar; dois guardam. O clique sozinho espera a
  // janela do duplo (300 ms) para saber qual é.
  const ultimoClique = useRef(0);
  const umClique = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (umClique.current) clearTimeout(umClique.current); }, []);
  const clicarNaCapa = () => {
    const agora = Date.now();
    if (!duploToque(ultimoClique.current, agora)) {
      ultimoClique.current = agora;
      if (umClique.current) clearTimeout(umClique.current);
      umClique.current = setTimeout(() => { umClique.current = null; aoCalar(); }, JANELA_DO_DUPLO_TOQUE_MS);
      return;
    }
    ultimoClique.current = 0;
    if (umClique.current) { clearTimeout(umClique.current); umClique.current = null; }
    if (faixa) aoGostar(faixa);
  };

  const tipo = carta.tipo ?? 'descobrir';
  const letraDoTitulo = partes ? letraDoNome(titulo!) : 40;
  return (
    <View {...marcar(sentido > 0 ? 'dc-de-baixo' : sentido < 0 ? 'dc-de-cima' : 'dc-surge')} style={estilos.cena}>
      <Pressable {...marcar('dc-moldura')} accessibilityRole="button"
        accessibilityLabel={minha ? 'Stop chorus preview' : 'Play chorus preview'}
        onPress={clicarNaCapa}
        // O react-native-web passa o onContextMenu ao DOM.
        onContextMenu={((e: any) => { if (!faixa) return; e.preventDefault(); aoMenu(faixa); }) as any}
        style={{ width: lado, height: lado }}>
        <CaixaDaCapa uri={uri} lado={lado} capa3D={capa3D}>
          <View {...marcar('dc-calado', calada ? 'ligado' : '')} pointerEvents="none" style={estilos.calado}>
            <View style={estilos.circuloDoCalado}><Ionicons name="volume-mute" size={24} color="#fff" /></View>
          </View>
        </CaixaDaCapa>
      </Pressable>

      <View style={[estilos.info, semLetra && estilos.infoSemLetra]}>
        {partes ? (
          <Text numberOfLines={2} style={[estilos.titulo, { fontSize: letraDoTitulo, lineHeight: Math.round(letraDoTitulo * 1.08) }]}>
            {partes.nome}{partes.convidado ? <Text style={estilos.convidado}>{` ${partes.convidado}`}</Text> : null}
          </Text>
        ) : <View style={estilos.tituloALer} />}
        <View style={estilos.sub}>
          <Pressable {...marcar('premir')} accessibilityRole="link" onPress={aoArtista} style={{ flexShrink: 0, maxWidth: '50%' }}>
            {({ hovered }: any) => <Text numberOfLines={1} style={[estilos.artista, hovered && { textDecorationLine: 'underline' }]}>{carta.artista}</Text>}
          </Pressable>
          <Text style={estilos.ponto}>·</Text>
          <View style={estilos.porque}>
            {tipo === 'amigo'
              ? <FriendAvatar avatarUrl={carta.avatar} name={carta.quem ?? carta.porque} size={18} />
              : <View style={estilos.circuloDoPorque}><Ionicons name={ICONE_DO_PORQUE[tipo]} size={10} color="#9cc0f5" /></View>}
            <Text numberOfLines={1} style={estilos.textoDoPorque}>{carta.porque}</Text>
          </View>
        </View>
        {semLetra ? null : <Verso linhas={letra.linhas} inicioS={inicioS} ate={ate} />}
        <View style={estilos.acoes}>
          <Pressable {...marcar('premir', 'dc-play')} accessibilityRole="button" accessibilityLabel="Play the whole song"
            disabled={!faixa} onPress={aoTocarInteira}
            style={[estilos.play, !faixa && { opacity: 0.5 }]}>
            <View {...marcar('dc-escovado')} pointerEvents="none" />
            <View ref={enche} {...marcar('dc-enche')} pointerEvents="none" style={estilos.enche} />
            <View {...marcar('dc-brilho')} pointerEvents="none" />
            <View ref={trilho} {...marcar('dc-trilho')} pointerEvents="none"><View {...marcar('dc-fio')} /></View>
            <View style={estilos.dentroDoPlay}>
              <Ionicons name="play" size={15} color={COR_DO_ICONE_NO_METAL} />
              <Text style={estilos.playTexto}>Play song</Text>
              <View style={estilos.contagemDoPlay}>
                {minha && ate == null
                  ? <ActivityIndicator size="small" color={COR_DA_CONTAGEM_NO_METAL} />
                  : <Contagem ate={ate} />}
              </View>
            </View>
          </Pressable>
          <IconButton name={coracao.mostrada ? 'heart' : 'heart-outline'} label={coracao.mostrada ? 'Saved' : 'Save'} atalho="L"
            onPressIn={coracao.onPressIn} onPress={coracao.onPress} onPressOut={coracao.onPressOut} active={coracao.mostrada}
            desenho={(cor) => <CoracaoAnimado guardada={coracao.mostrada} pulso={coracao.pulso} tamanho={20} cor={cor} corCheio={cor} />} />
          <IconButton name="add-circle-outline" label="Add to playlist" onPress={faixa ? () => aoPlaylist(faixa) : undefined} />
          <IconButton name="list-outline" label="Add to queue" atalho="Q" onPress={faixa ? () => aoFila(faixa) : undefined} />
          <IconButton name="paper-plane-outline" label="Share" onPress={faixa ? () => aoPartilhar(faixa) : undefined} />
        </View>
      </View>
    </View>
  );
}

/** "0:12" dentro do Play: só a carta que soa tem relógio. */
/** A contagem por cima do metal: o escuro do ícone, mais apagado. */
const COR_DA_CONTAGEM_NO_METAL = 'rgba(20,20,24,0.58)';

function Contagem({ ate }: { ate: number | null }) {
  const agora = useRelogio(ate != null);
  return <Text style={estilos.contagemTexto}>{textoDaContagem(ate, agora, PRE_ESCUTA_S)}</Text>;
}

/**
 * A letra (a A1 do iPhone): a linha que se canta no refrão que soa, a branco, e até
 * quatro das seguintes apagadas por baixo, inteiras. Cada linha nova acende e sobe um
 * pouco (`dc-acende`). Só com letra sincronizada; antes de soar, as primeiras do refrão
 * ainda não se sabem e o espaço fica (para nada saltar quando chegam).
 */
function Verso({ linhas, inicioS, ate }: { linhas: LyricLine[] | null; inicioS: number | null; ate: number | null }) {
  const agora = useRelogio(!!linhas && ate != null);
  let indice = -1;
  if (linhas && inicioS != null && ate != null) {
    indice = estadoDaLetraSobACapa(linhas, posicaoDoRefraoMs(inicioS, ate - PRE_ESCUTA_S * 1000, agora), 'uma').indice;
  }
  const texto = indice >= 0 ? linhas![indice]!.text : null;
  const vem = indice >= 0 ? linhas!.slice(indice + 1, indice + 1 + LINHAS_QUE_VEM).map((l) => l.text).filter(Boolean) : [];
  return <View {...marcar('dc-letra')} style={estilos.letra}>
    {texto ? <View key={indice} {...marcar('dc-acende')}>
      <Text style={estilos.linhaAgora}>{texto}</Text>
      {vem.map((l, i) => <Text key={i} style={estilos.linhaQueVem}>{l}</Text>)}
    </View> : null}
  </View>;
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, minHeight: 0, position: 'relative' },
  topo: { flexDirection: 'row', alignItems: 'center', gap: ESP.sm, paddingHorizontal: ESP.xxl, paddingTop: ESP.xs, paddingBottom: ESP.md, zIndex: 2 },
  direitaDoTopo: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: ESP.md },
  teclas: { flexDirection: 'row', alignItems: 'center', gap: ESP.md },
  tecla: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  kbd: { fontFamily: FONT.body, fontSize: 11, fontWeight: '600', color: COR.textoMedio, borderWidth: 1, borderColor: COR.linha, borderRadius: RAIO.ctrl, paddingHorizontal: 6, paddingVertical: 1 },
  teclaRotulo: { fontFamily: FONT.body, fontSize: 12, color: COR.textoFraco, marginLeft: 2 },
  redondo: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COR.linha, backgroundColor: 'rgba(10,10,14,0.5)' },
  redondoHover: { backgroundColor: 'rgba(30,30,38,0.8)' },
  corpo: { flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' },
  vazio: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cena: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 46, paddingLeft: 56, paddingRight: 112, paddingBottom: 30 },
  calado: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  circuloDoCalado: { width: 58, height: 58, borderRadius: 29, backgroundColor: 'rgba(6,6,8,0.55)', alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, minWidth: 0, maxWidth: 480 },
  infoSemLetra: { justifyContent: 'center' },
  titulo: { fontFamily: FONT.display, fontWeight: '800', letterSpacing: -1.2, color: COR.texto },
  convidado: { color: 'rgba(233,234,238,0.42)' },
  tituloALer: { height: 40, width: '60%', borderRadius: RAIO.ctrl, backgroundColor: 'rgba(233,234,238,0.08)' },
  sub: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, minWidth: 0 },
  artista: { fontFamily: FONT.body, fontSize: 14, fontWeight: '600', color: COR.texto },
  ponto: { color: COR.textoMedio, opacity: 0.6 },
  porque: { flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0, flexShrink: 1 },
  circuloDoPorque: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(110,155,224,0.22)' },
  textoDoPorque: { fontFamily: FONT.body, fontSize: 14, color: COR.textoMedio, flexShrink: 1 },
  letra: { marginTop: 26, height: 140, overflow: 'hidden' },
  linhaAgora: { fontFamily: FONT.body, fontSize: 21, lineHeight: 30, fontWeight: '700', color: COR.texto, marginBottom: 2 },
  linhaQueVem: { fontFamily: FONT.body, fontSize: 17, lineHeight: 25, fontWeight: '600', color: 'rgba(233,234,238,0.40)' },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 26 },
  // O metal, o polido, o brilho e o fio estão nas regras dc-play da casca (os degradês não passam pelo RNW).
  play: { position: 'relative', overflow: 'hidden', height: 46, minWidth: 196, borderRadius: 23, marginRight: 12 },
  enche: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  dentroDoPlay: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, zIndex: 1 },
  playTexto: { fontFamily: FONT.body, fontSize: 14, fontWeight: '700', color: COR_DO_ICONE_NO_METAL },
  contagemDoPlay: { marginLeft: 'auto', minWidth: 30, alignItems: 'flex-end' },
  contagemTexto: { fontFamily: FONT.body, fontSize: 13, fontWeight: '600', color: COR_DA_CONTAGEM_NO_METAL, fontVariant: ['tabular-nums'] },
  nav: { position: 'absolute', right: 34, top: '50%', transform: [{ translateY: -70 }], alignItems: 'center', gap: 10, zIndex: 3 },
  contagem: { fontFamily: FONT.body, fontSize: 12, fontWeight: '600', color: COR.textoFraco, fontVariant: ['tabular-nums'] },
  seguinte: { position: 'absolute', right: 28, bottom: 26, maxWidth: 260, zIndex: 3 },
  seguinteDentro: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  semMiniatura: { width: 36, height: 36, borderRadius: RAIO.ctrl, backgroundColor: COR.elevado },
  seguinteRotulo: { fontFamily: FONT.body, fontSize: 12, color: COR.textoFraco },
  seguinteNome: { fontFamily: FONT.body, fontSize: 12, fontWeight: '600', color: COR.textoMedio },
});
