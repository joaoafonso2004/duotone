import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { fotoDoArtista, fotoJaConhecida } from '../api/catalogo';
import { lerReproducoes } from '../api/listeningStats';
import { menosMovimentoAgora } from '../hooks/useReducedMotion';
import { idiomaAtual, traduzir } from '../i18n';
import { paginaComDados } from '../lib/anoEmMusica';
import { avisarErro, avisarInfo } from '../lib/avisoDeRemocao';
import { lerMetal } from '../lib/metal';
import { dadosDaPagina, type FotoParaAPagina } from '../lib/paginaDoMes';
import { partilharImagem } from '../lib/partilharImagem';
import { getResumoVistoEm, setResumoVistoEm } from '../lib/prefs';
import { guardarJaNaConta, prefsDaConta } from '../lib/prefsSync';
import {
  calcularResumoDoMes, chaveDoMes, inicioDaLeitura, mesAnterior, mostrarResumo, nomeDoMes,
  type ResumoDoMes as Resumo,
} from '../lib/resumoDoMes';
import { useAbertura } from '../state/abertura';
import { useAuth } from '../state/auth';
import { pedirFluidez } from '../state/fluidez';
import { fotoEscolhida } from '../state/fotosDosArtistas';
import { usePlayer } from '../state/player';
import type { Track } from '../types';
import { RESUMO_DO_MES_HTML } from '../wrapped/resumoDoMes.gerado';
import { useAlgoAFrente } from './dentroDeUmModal';
import { useHistoriaDoAnoAFrente } from './HistoriaDoAno';
import { metalDaHistoria, PalcoDaHistoria, type ControloDoPalco } from './PalcoDaHistoria';

/** A barra da janela do PC: o X da página fica abaixo dela, onde o rato não arrasta a janela. */
const ALTURA_DA_BARRA_DA_JANELA = 38;

/**
 * Pedir o resumo outra vez, de fora (as estatísticas: "Your October"). Antes
 * ele mostrava-se uma vez e perdia-se.
 */
const usePedidoDoResumo = create<{ pedido: number }>(() => ({ pedido: 0 }));
export function abrirResumoDoMes(): void {
  usePedidoDoResumo.setState((s) => ({ pedido: s.pedido + 1 }));
}
/** O nome do mês que o resumo mostra agora ("October" durante novembro). */
export function nomeDoResumo(agora = new Date()): string {
  return nomeDoMes(mesAnterior(agora));
}

/**
 * "O teu mês" (7/10; em seda desde 1/1/2027, `docs/resumo-do-mes-seda-maquete.html`):
 * seis páginas por cima de tudo, na primeira abertura do mês (nos primeiros sete
 * dias). Dá para a rever nas estatísticas (`abrirResumoDoMes`).
 *
 * A página é o `src/wrapped/mes.html`; o que se lhe manda, o `lib/paginaDoMes.ts`; as
 * contas, o `lib/resumoDoMes.ts`, das escutas que já se liam (zero pedidos novos à base).
 *
 * Marca-se como visto ao MOSTRAR: mudar de separador ou reabrir a app não o
 * traz outra vez. Um mês sem música que chegue (`MINIMO_DE_ESCUTAS`) não
 * mostra nada.
 */
export function ResumoDoMes() {
  const sessao = useAuth((s) => s.session);
  const tapado = useAbertura((s) => s.aFrente);
  // Em dezembro a story do ano vem primeiro; o mês aparece quando ela fechar.
  const anoAFrente = useHistoriaDoAnoAFrente((s) => s.aFrente);
  const pedido = usePedidoDoResumo((s) => s.pedido);
  const [resumo, setResumo] = useState<Resumo | null>(null);

  useEffect(() => {
    if (!sessao) return;
    let vivo = true;
    void (async () => {
      const agora = new Date();
      const visto = await getResumoVistoEm().catch(() => null);
      if (!vivo || !mostrarResumo(agora, visto)) return;
      // Numa app acabada de instalar o "já visto" vem da conta (25/12).
      if (!await prefsDaConta(sessao.user.id, 10_000) || !vivo) return;
      if (!mostrarResumo(agora, await getResumoVistoEm().catch(() => null))) return;
      const { rows, unavailable } = await lerReproducoes(inicioDaLeitura(agora));
      if (!vivo || unavailable) return;
      const mes = mesAnterior(agora);
      const r = calcularResumoDoMes(rows, mes);
      void guardarJaNaConta(setResumoVistoEm(chaveDoMes(mes)));
      if (r) setResumo(r);
    })();
    return () => { vivo = false; };
  }, [sessao]);

  // Pedido pelas estatísticas: um pedido de leitura por toque, o mesmo da abertura.
  useEffect(() => {
    if (!pedido || !sessao) return;
    let vivo = true;
    void (async () => {
      const agora = new Date();
      const { rows, unavailable } = await lerReproducoes(inicioDaLeitura(agora));
      if (!vivo) return;
      const r = unavailable ? null : calcularResumoDoMes(rows, mesAnterior(agora));
      if (r) setResumo(r);
      else avisarInfo(`Not enough music in ${nomeDoResumo(agora)} for a recap.`);
    })();
    return () => { vivo = false; };
  }, [pedido, sessao]);

  if (!resumo || tapado || anoAFrente) return null;
  return <StoryDoResumo resumo={resumo} aoFechar={() => setResumo(null)} />;
}

/**
 * O palco: a página em seda (`src/wrapped/mes.html`), numa WebView no iPhone e num
 * iframe no PC, onde enche a janela. Ela desenha e trata dos toques; daqui vão os
 * dados e as fotos que chegam depois, e de lá vêm o fechar, o tocar e o partilhar.
 */
function StoryDoResumo({ resumo, aoFechar }: { resumo: Resumo; aoFechar: () => void }) {
  useAlgoAFrente(true);
  const safe = useSafeAreaInsets();
  const palco = useRef<ControloDoPalco>(null);
  const [visivel, setVisivel] = useState(false);
  const pc = Platform.OS === 'web';
  // Uma vez ao abrir: uma rotação ou uma escolha nas Definições não refaz a página a meio.
  const [html] = useState(() => paginaComDados(RESUMO_DO_MES_HTML, dadosDaPagina(resumo, {
    modo: pc ? 'pc' : 'telefone', metal: lerMetal(metalDaHistoria()), lingua: idiomaAtual(), reduzido: menosMovimentoAgora(),
    margens: { topo: pc ? ALTURA_DA_BARRA_DA_JANELA : safe.top }, t: traduzir, foto: fotoParaAPagina,
  })));

  // Uma WebView que não diz "pronta" mostra-se na mesma.
  useEffect(() => {
    const t = setTimeout(() => setVisivel(true), PRONTA_NO_MAXIMO_MS);
    return () => clearTimeout(t);
  }, []);

  const aoMensagem = useCallback((m: unknown) => {
    const msg = m as { tipo?: string; imagem?: unknown; nome?: unknown } | null;
    if (msg?.tipo === 'pronta') {
      setVisivel(true);
      pedirFluidez(1500);
      for (const a of resumo.artistas) {
        if (fotoParaAPagina(a.nome)) continue;
        void fotoDoArtista(a.nome).then((url) => { if (url) palco.current?.fotos({ [a.nome.toLowerCase()]: url }); }).catch(() => {});
      }
    } else if (msg?.tipo === 'fechar') {
      aoFechar();
    } else if (msg?.tipo === 'tocarTop5') {
      const faixas: Track[] = resumo.musicas.map((f) => ({
        source: f.source as Track['source'], sourceId: f.sourceId, title: f.titulo, artist: f.artista,
        album: null, artworkUrl: f.capa, durationSeconds: f.durationSeconds,
      }));
      if (!faixas.length) return;
      void usePlayer.getState().tocarLista(faixas, false, false, { tipo: 'prateleira', nome: `Your ${resumo.nome}` });
      aoFechar();
    } else if (msg?.tipo === 'partilhar' && typeof msg.imagem === 'string' && msg.imagem.startsWith('data:image/')) {
      const nome = typeof msg.nome === 'string' && /^[\w.-]+$/.test(msg.nome) ? msg.nome : 'your-month-on-duotone.jpg';
      partilharImagem(msg.imagem, nome).catch(() => avisarErro("Couldn't share the image."));
    } else if (msg?.tipo === 'semImagem') {
      avisarErro("Couldn't share the image.");
    }
  }, [resumo, aoFechar]);

  return <PalcoDaHistoria ref={palco} html={html} titulo={`Your ${resumo.nome}`} visivel={visivel} janelaToda aoMensagem={aoMensagem} aoFechar={aoFechar} />;
}

/** Uma página que não responde não deixa o ecrã às escuras para sempre. */
const PRONTA_NO_MAXIMO_MS = 4000;

/** A que a pessoa escolheu (com o enquadramento dela), ou a oficial se já se souber. Nunca a capa de uma música. */
function fotoParaAPagina(nome: string): FotoParaAPagina | null {
  const minha = fotoEscolhida(nome);
  if (minha) return minha;
  const url = fotoJaConhecida(nome);
  return url ? { url } : null;
}
