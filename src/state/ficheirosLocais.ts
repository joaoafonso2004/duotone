import { useMemo } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { esquecerAfinidade } from '../api/afinidade';
import { lerFicheirosDaConta, registarFicheiros, sessaoDosFicheiros } from '../api/ficheirosLocais';
import { esquecerFaixasDasPlaylists } from '../api/playlistSnapshot';
import { avisarErro, avisarFeito, avisarInfo } from '../lib/avisoDeRemocao';
import { esquecerBiblioteca } from '../lib/cacheDaBiblioteca';
import { capaDaqui, nomeDaCapa } from '../lib/capaLocal';
import * as disco from '../lib/discoDosFicheiros';
import type { Escolhido, RespostaDoServidor } from '../lib/discoDosFicheirosTipos';
import { lerEtiquetas } from '../lib/etiquetasDoAudio';
import {
  avisoDaImportacao, emHexa, esperaDoEnvio, estadoDoFicheiro, extensaoDe, faixaDoFicheiro, idDoFicheiro, juntarListas, MAXIMO_DE_FICHEIROS, porEnviar,
  proximaAEnviar, recusar, SERVIDOR_DOS_FICHEIROS, tituloDoNome, visiveis, type EstadoDoFicheiro, type FicheiroLocal, type RecusaDoFicheiro, type SituacaoDosFicheiros,
} from '../lib/ficheirosLocais';
import { verificarMudancas } from '../lib/oQueMudou';
import { traduzir } from '../i18n';
import { avisarFicheirosDaPessoa } from '../lib/youtubeCache';
import type { Track } from '../types';
import { useConnectivity } from './connectivity';
import { usePlayer } from './player';
import { useSaved } from './saved';

/**
 * Os ficheiros da pessoa ("Your files", 24/12): importar, enviar, descarregar e apagar, nas
 * duas plataformas. As regras puras estão em `lib/ficheirosLocais.ts`, o disco e o servidor
 * em `lib/discoDosFicheiros`.
 *
 * O original de quem importou fica neste aparelho; o outro aparelho recebe a lista e
 * descarrega cada música quando ela toca. Sobe uma de cada vez, e o que não subiu (a app
 * fechou, a rede caiu) continua ao voltar.
 *
 * O custo no Supabase: uma leitura da lista ao abrir a app, outra só quando o `o_que_mudou`
 * (que já se pede) diz que outro aparelho mexeu nela, e um pedido por importação.
 */
export const FICHEIROS_LIGADOS = !!SERVIDOR_DOS_FICHEIROS && disco.PODE_ESCOLHER;

type Estado = {
  conta: string | null;
  /** A lista deste aparelho já se leu: antes disso não se diz "nada aqui". */
  lida: boolean;
  lista: FicheiroLocal[];
  noDisco: Record<string, true>;
  capas: Record<string, true>;
  aEnviar: string | null;
  /** A percentagem do que está a subir. */
  enviado: number;
  /** Porque é que uma não subiu: a rede tenta-se outra vez sozinha. */
  falhados: Record<string, 'rede' | 'recusa'>;
  aBaixar: Record<string, number>;
  /** A importar: quantas já se leram, de quantas. */
  importacao: { feitas: number; total: number } | null;
};
const VAZIO: Estado = { conta: null, lida: false, lista: [], noDisco: {}, capas: {}, aEnviar: null, enviado: 0, falhados: {}, aBaixar: {}, importacao: null };
export const useFicheirosLocais = create<Estado>()(() => VAZIO);
const ler = useFicheirosLocais.getState;
const mudar = useFicheirosLocais.setState;

const semId = <T,>(r: Record<string, T>, id: string): Record<string, T> => { if (!(id in r)) return r; const { [id]: _, ...resto } = r; return resto; };
const online = () => !useConnectivity.getState().offline;
const chave = (conta: string) => `ficheiros:${conta}`;
function gravar(): void {
  const { conta, lista } = ler();
  if (conta) void AsyncStorage.setItem(chave(conta), JSON.stringify(lista)).catch(() => {});
}
function mudarLista(f: (l: FicheiroLocal[]) => FicheiroLocal[]): void { mudar((s) => ({ lista: f(s.lista) })); gravar(); }

const indices = new WeakMap<FicheiroLocal[], Map<string, FicheiroLocal>>();
/** Cada linha pergunta pela sua: um índice por lista, e não uma procura por linha. */
function porId(lista: FicheiroLocal[]): Map<string, FicheiroLocal> {
  let m = indices.get(lista);
  if (!m) indices.set(lista, m = new Map(lista.map((f) => [f.id, f])));
  return m;
}

const faixas = new WeakMap<FicheiroLocal, { comCapa: boolean; faixa: Track }>();
/** A faixa de um ficheiro: a mesma enquanto nada nele muda, para as listas não redesenharem. */
export function faixaDe(f: FicheiroLocal, capas = ler().capas): Track {
  const comCapa = !!capas[f.id], ja = faixas.get(f);
  if (ja && ja.comCapa === comCapa) return ja.faixa;
  const faixa = faixaDoFicheiro(f, comCapa ? capaDaqui(nomeDaCapa(f.id)) : null);
  faixas.set(f, { comCapa, faixa });
  return faixa;
}
export const ficheiroDaFaixa = (t: Pick<Track, 'source' | 'sourceId'> | null | undefined): FicheiroLocal | null =>
  (t?.source === 'local' ? porId(ler().lista).get(t.sourceId) ?? null : null);

/** O que o menu de uma música precisa de saber dela (`lib/menuDaFaixa.ts`); nada se não é um ficheiro. */
export function ficheiroNoMenu(t: Pick<Track, 'source' | 'sourceId'> | null | undefined): { meu: boolean; falhou: boolean; registado: boolean } | null {
  if (t?.source !== 'local') return null;
  const f = ficheiroDaFaixa(t);
  return { meu: !!f, falhou: !!f && !f.enviado && !!ler().falhados[f.id], registado: !!f && !f.porRegistar };
}

// ------------------------------------------------------------ importar

let aImportar: Promise<unknown> = Promise.resolve();
/** Uma importação de cada vez: largar mais ficheiros a meio junta-se ao fim. */
export function importar(escolhidos: readonly Escolhido[]): Promise<void> {
  const vez = aImportar.then(() => importarTodos(escolhidos));
  aImportar = vez.catch(() => {});
  return vez;
}
export async function escolherEImportar(): Promise<void> {
  try {
    const escolhidos = await disco.escolherFicheiros();
    if (escolhidos.length) await importar(escolhidos);
  } catch { avisarErro("Couldn't open your files. Try again."); }
}

const utf8 = (s: string) => Uint8Array.from(unescape(encodeURIComponent(s)), (c) => c.charCodeAt(0));

async function importarTodos(escolhidos: readonly Escolhido[]): Promise<void> {
  const conta = ler().conta;
  if (!conta || !escolhidos.length) return;
  const recusas: RecusaDoFicheiro[] = [], novos: FicheiroLocal[] = [];
  let jaEstavam = 0, cheio = false, semDisco = false;
  mudar({ importacao: { feitas: 0, total: escolhidos.length } });
  try {
    for (const [i, x] of escolhidos.entries()) {
      try {
        if (ler().conta !== conta) return;
        const recusa = recusar(x.nome, x.tamanho, Platform.OS !== 'web');
        if (recusa) { recusas.push(recusa); continue; }
        const bytes = await x.ler();
        const e = lerEtiquetas(bytes);
        if (!e) { recusas.push('audio'); continue; }
        if (e.semPerdasDaApple && Platform.OS === 'web') { recusas.push('alac'); continue; }
        const sha256 = emHexa(await disco.sha256(bytes));
        const id = idDoFicheiro(await disco.sha256(utf8(`${conta}:${sha256}`)));
        const antes = ler().lista.find((f) => f.id === id);
        if (antes && ler().noDisco[id]) { jaEstavam++; continue; }
        if (!antes && ler().lista.length >= MAXIMO_DE_FICHEIROS) { cheio = true; break; }
        const capa = e.capa ? await disco.capaPequena(e.capa) : null;
        const extensao = antes?.extensao ?? extensaoDe(x.nome)!;
        try { await disco.guardar(id, extensao, bytes, capa); } catch { semDisco = true; break; }
        // A mesma música, que já tinha vindo do outro aparelho: fica também com o ficheiro daqui.
        const f: FicheiroLocal = antes ? { ...antes, daqui: true } : {
          id, sha256, titulo: e.titulo ?? tituloDoNome(x.nome), artista: e.artista, album: e.album, duracaoS: e.duracaoS === null ? null : Math.round(e.duracaoS),
          bytes: bytes.length, extensao, temCapa: !!capa, criadoEm: Date.now() + i, enviado: false, porRegistar: true, daqui: true,
        };
        if (antes) jaEstavam++; else novos.push(f);
        mudar((s) => ({
          noDisco: { ...s.noDisco, [id]: true }, capas: capa ? { ...s.capas, [id]: true } : s.capas,
          lista: antes ? s.lista.map((g) => (g.id === id ? f : g)) : [f, ...s.lista],
        }));
      } catch { recusas.push('vazio'); } finally {
        x.largar?.();
        mudar({ importacao: { feitas: i + 1, total: escolhidos.length } });
      }
    }
  } finally { mudar({ importacao: null }); gravar(); avisarFicheirosDaPessoa(); }

  const naoCoube = await registar();
  if (cheio || naoCoube) { avisarErro("You've reached 1000 songs. Delete some to add more."); return; }
  if (semDisco) { avisarErro("There isn't enough space on this device."); return; }
  const aviso = avisoDaImportacao(novos.length, recusas, jaEstavam, traduzir);
  if (!aviso.mal) avisarFeito(aviso.texto); else if (novos.length) avisarInfo(aviso.texto); else avisarErro(aviso.texto);
}

let aRegistar: Promise<boolean> | null = null;
/** Diz à base as que ainda não sabe. `true`: não couberam (o teto da conta), e saíram daqui. */
function registar(): Promise<boolean> {
  aRegistar ??= (async () => {
    const { conta, lista } = ler();
    const novos = lista.filter((f) => f.porRegistar);
    if (!conta || !novos.length || !online()) return false;
    try {
      const { registados, enviados } = await registarFicheiros(novos);
      if (ler().conta !== conta) return false;
      mudarLista((l) => l.map((f) => (registados.has(f.id) ? { ...f, porRegistar: false, enviado: f.enviado || enviados.has(f.id) } : f)));
      return false;
    } catch (e) {
      // P0001 é o teto da conta, contado com as do outro aparelho. O resto tenta-se ao voltar.
      if ((e as { code?: string })?.code !== 'P0001' || ler().conta !== conta) return false;
      await tirarDaqui(novos.map((f) => f.id));
      return true;
    }
  })().finally(() => { aRegistar = null; void enviarTudo(); });
  return aRegistar;
}

// ------------------------------------------------------------ enviar

const situacao = (): SituacaoDosFicheiros => ler();
let enviando = false;
let acordar: (() => void) | null = null;
/** Espera o tempo pedido, ou até alguém acordar a fila (voltou a rede, o "Retry"). */
const esperar = (ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); acordar = () => { clearTimeout(t); r(); }; }).finally(() => { acordar = null; });

async function enviarTudo(): Promise<void> {
  if (enviando || !FICHEIROS_LIGADOS) return;
  enviando = true;
  const conta = ler().conta, tentativas = new Map<string, number>();
  try {
    while (conta && ler().conta === conta && online()) {
      const f = proximaAEnviar(ler().lista, situacao());
      if (!f) return;
      const sessao = await sessaoDosFicheiros();
      if (!sessao) return;
      mudar((s) => (s.aEnviar === f.id ? s : { aEnviar: f.id, enviado: 0 }));
      let r: RespostaDoServidor;
      try { r = await disco.enviar(f.id, f.temCapa, sessao, (pct) => { if (ler().aEnviar === f.id && pct !== ler().enviado) mudar({ enviado: pct }); }); } catch { r = { estado: 400, erro: 'ficheiro', espera: null }; }
      if (ler().conta !== conta) return;
      if (r.estado === 200) { mudarLista((l) => l.map((g) => (g.id === f.id ? { ...g, enviado: true } : g))); continue; }
      // Já não está na conta: apagada no outro aparelho enquanto subia.
      if (r.estado === 404) { await sincronizar(); if (ler().lista.some((g) => g.id === f.id)) mudar((s) => ({ falhados: { ...s.falhados, [f.id]: 'recusa' } })); continue; }
      const n = r.estado === 429 ? tentativas.get(f.id) ?? 0 : (tentativas.get(f.id) ?? 0) + 1;
      tentativas.set(f.id, n);
      const ms = esperaDoEnvio(n, r.estado, r.espera);
      if (ms === null) { mudar((s) => ({ falhados: { ...s.falhados, [f.id]: r.estado >= 400 && r.estado < 500 ? 'recusa' : 'rede' } })); continue; }
      mudar({ enviado: 0 });
      await esperar(ms);
    }
  } finally {
    enviando = false;
    if (ler().aEnviar) mudar({ aEnviar: null, enviado: 0 });
    // Trocou-se de conta a meio: a fila da nova encontrou esta ocupada.
    if (ler().conta && ler().conta !== conta) void enviarTudo();
  }
}
export function tentarOutraVez(id: string): void {
  mudar((s) => ({ falhados: semId(s.falhados, id) }));
  acordar?.();
  void registar();
}

// ------------------------------------------------------------ descarregar

const aChegar = new Map<string, Promise<void>>();
const NAO_CHEGOU = "Couldn't download this song. Check your connection and try again.";
/** Descarrega uma música para aqui. Dois pedidos da mesma são um só. */
export function baixar(id: string): Promise<void> {
  const ja = aChegar.get(id);
  if (ja) return ja;
  const p = (async () => {
    const f = ler().lista.find((g) => g.id === id);
    // A de outra conta (uma playlist partilhada): só o dono a tem.
    if (!f) throw new Error("This song isn't available. Only the person who added it can play it.");
    if (ler().noDisco[id]) return;
    if (!f.enviado) throw new Error("This song hasn't synced from your other device yet.");
    mudar((s) => ({ aBaixar: { ...s.aBaixar, [id]: 0 } }));
    try {
      for (let tentativa = 1; ; tentativa++) {
        const sessao = online() ? await sessaoDosFicheiros() : null;
        if (!sessao) throw new Error('This song is not available offline. Download it while you are online.');
        let r: RespostaDoServidor;
        try { r = await disco.baixar(id, f.extensao, f.bytes, sessao, (pct) => mudar((s) => (s.aBaixar[id] === undefined || s.aBaixar[id] === pct ? s : { aBaixar: { ...s.aBaixar, [id]: pct } }))); } catch { throw new Error("There isn't enough space on this device."); }
        if (r.estado === 200) break;
        const espera = r.estado === 429 ? Math.min(20, r.espera ?? 5) * 1000 : 1500;
        if (tentativa >= 2 || (r.estado >= 400 && r.estado < 500 && r.estado !== 429 && r.estado !== 401)) throw new Error(NAO_CHEGOU);
        await new Promise((ok) => setTimeout(ok, espera));
      }
      mudar((s) => ({ noDisco: { ...s.noDisco, [id]: true } }));
    } finally {
      mudar((s) => ({ aBaixar: semId(s.aBaixar, id) }));
      avisarFicheirosDaPessoa();
    }
  })().finally(() => aChegar.delete(id));
  aChegar.set(id, p);
  return p;
}
const motivos = new Map<string, string>();
/** O motor vai tocá-la: tem de estar no disco. A frase da falha fica para o leitor (`porqueNaoToca`). */
export async function garantirNoDisco(id: string): Promise<void> {
  motivos.delete(id);
  if (ler().noDisco[id]) return;
  await arranque;
  if (ler().noDisco[id]) return;
  try { await baixar(id); } catch (e) { motivos.set(id, (e as Error).message); throw e; }
}
export const porqueNaoToca = (id: string): string => motivos.get(id) ?? "Couldn't play this song.";
/** Liberta espaço. Só numa que veio do outro aparelho: a daqui é o original. */
export async function tirarDownload(id: string): Promise<void> {
  const f = ler().lista.find((g) => g.id === id);
  if (!f || f.daqui || !f.enviado) return;
  mudar((s) => ({ noDisco: semId(s.noDisco, id) }));
  try { await disco.tirar(id, false); } catch { mudar((s) => ({ noDisco: { ...s.noDisco, [id]: true } })); avisarErro("Couldn't remove this download. Try again."); }
  avisarFicheirosDaPessoa();
}

let aBuscarCapas = false;
/** As capas das que vieram do outro aparelho: uma de cada vez, e uma vez na vida de cada. */
async function buscarCapas(): Promise<void> {
  if (aBuscarCapas) return;
  aBuscarCapas = true;
  const conta = ler().conta;
  let novas: string[] = [];
  const entregar = () => { if (novas.length) { const n = novas; novas = []; mudar((s) => ({ capas: { ...s.capas, ...Object.fromEntries(n.map((id) => [id, true as const])) } })); } };
  try {
    for (const f of ler().lista.filter((g) => g.temCapa && g.enviado && !ler().capas[g.id])) {
      if (ler().conta !== conta || !online()) return;
      const sessao = await sessaoDosFicheiros();
      if (!sessao) return;
      const r = await disco.baixar(f.id, 'jpg', 0, sessao, () => {}).catch(() => null);
      if (r?.estado === 200) novas.push(f.id); else if (r?.estado !== 404) return;
      // Aos grupos: cada uma redesenhava as listas todas.
      if (novas.length >= 8) entregar();
    }
  } finally { aBuscarCapas = false; if (ler().conta === conta) entregar(); }
}

// ------------------------------------------------------------ apagar

/** O que a app ainda sabe destas músicas, depois de a base as ter tirado de todo o lado. */
function esquecerNaApp(ids: readonly string[]): void {
  const s = usePlayer.getState(), fora = new Set(ids);
  const indices = s.queue.flatMap((t, i) => (t.source === 'local' && fora.has(t.sourceId) && i !== s.queueIndex ? [i] : []));
  if (indices.length) s.tirarVarias(indices);
  for (const id of ids) if (useSaved.getState().keys.has(`local:${id}`)) useSaved.getState().markSaved({ source: 'local', sourceId: id }, false);
  esquecerBiblioteca();
  esquecerFaixasDasPlaylists();
  esquecerAfinidade();
  avisarFicheirosDaPessoa();
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.dispatchEvent(new Event('duotone:refresh-library'));
}
async function tirarDaqui(ids: readonly string[]): Promise<void> {
  const fora = new Set(ids);
  mudarLista((l) => l.filter((f) => !fora.has(f.id)));
  mudar((s) => {
    const sem = <T,>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).filter(([k]) => !fora.has(k)));
    return { noDisco: sem(s.noDisco), capas: sem(s.capas), falhados: sem(s.falhados) };
  });
  for (const id of ids) await disco.tirar(id, true).catch(() => {});
  esquecerNaApp(ids);
}
/** Apaga de todos os aparelhos. Sai da lista no toque; uma falha põe-na de volta. */
export async function apagar(id: string): Promise<void> {
  const f = ler().lista.find((g) => g.id === id);
  if (!f) return;
  mudarLista((l) => l.filter((g) => g.id !== id));
  if (!f.porRegistar) {
    const sessao = online() ? await sessaoDosFicheiros() : null;
    const r = sessao ? await disco.apagarNoServidor(id, sessao).catch(() => null) : null;
    if (r?.estado !== 200) {
      mudarLista((l) => (l.some((g) => g.id === id) ? l : [...l, f].sort((a, b) => b.criadoEm - a.criadoEm)));
      avisarErro("Couldn't delete this song. Check your connection and try again.");
      return;
    }
  }
  await tirarDaqui([id]);
}

// ------------------------------------------------------------ a conta

let ultimaLeitura = 0;
let aSincronizar: Promise<void> | null = null;
function sincronizar(): Promise<void> {
  aSincronizar ??= (async () => {
    const conta = ler().conta;
    if (!conta || !online()) return;
    const g = await verificarMudancas(['ficheiros']);
    if (ultimaLeitura && !g.mudou) return;
    let daBase: FicheiroLocal[];
    try { daBase = await lerFicheirosDaConta(conta); } catch { return; }
    if (ler().conta !== conta) return;
    ultimaLeitura = Date.now();
    g.confirmar();
    const { lista, sairam } = juntarListas(daBase, ler().lista);
    mudarLista(() => lista);
    if (sairam.length) await tirarDaqui(sairam);
  })().finally(() => { aSincronizar = null; });
  return aSincronizar;
}
/** O que há a fazer ao abrir, ao voltar à app e quando a rede volta. */
async function porEmDia(): Promise<void> {
  if (!ler().conta || !online()) return;
  mudar((s) => (Object.values(s.falhados).includes('rede') ? { falhados: Object.fromEntries(Object.entries(s.falhados).filter(([, p]) => p !== 'rede')) } : s));
  acordar?.();
  await registar();
  await sincronizar();
  void enviarTudo();
  void buscarCapas();
}
/** A aba abriu: pergunta se o outro aparelho mandou alguma coisa. */
export const atualizarFicheiros = (): void => { void porEmDia(); };

let arranque: Promise<void> = Promise.resolve();
export function iniciarFicheirosLocais(conta: string): () => void {
  if (!FICHEIROS_LIGADOS) return () => {};
  ultimaLeitura = 0;
  mudar({ ...VAZIO, conta });
  arranque = (async () => {
    const [texto, no] = await Promise.all([AsyncStorage.getItem(chave(conta)).catch(() => null), disco.noDisco().catch(() => ({ audios: [], capas: [] }))]);
    if (ler().conta !== conta) return;
    let lista: FicheiroLocal[] = [];
    try { const l = JSON.parse(texto ?? '[]'); if (Array.isArray(l)) lista = l.filter((f) => f?.id && f.titulo); } catch { /* a base repõe */ }
    const marcas = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, true as const]));
    mudar({ lista, noDisco: marcas(no.audios), capas: marcas(no.capas), lida: true });
    avisarFicheirosDaPessoa();
  })();
  void arranque.then(porEmDia);
  const largar = useConnectivity.subscribe((s, a) => { if (!s.offline && a.offline) void porEmDia(); });
  const aoVoltar = AppState.addEventListener('change', (e) => { if (e === 'active') void porEmDia(); });
  return () => { largar(); aoVoltar.remove(); acordar?.(); mudar(VAZIO); };
}

// ------------------------------------------------------------ os ecrãs

export type LinhaDosFicheiros = { ficheiro: FicheiroLocal; faixa: Track };
/** As que se mostram, da mais recente para a mais antiga. */
export function useLinhasDosFicheiros(): LinhaDosFicheiros[] {
  const lista = useFicheirosLocais((s) => s.lista), noDisco = useFicheirosLocais((s) => s.noDisco), capas = useFicheirosLocais((s) => s.capas);
  return useMemo(() => visiveis(lista, noDisco).map((ficheiro) => ({ ficheiro, faixa: faixaDe(ficheiro, capas) })), [lista, noDisco, capas]);
}
/** O estado e a percentagem de uma: só a linha dela redesenha enquanto sobe ou desce. */
export function useEstadoDoFicheiro(id: string | null): { estado: EstadoDoFicheiro; pct: number } | null {
  const estado = useFicheirosLocais((s) => { const f = id ? porId(s.lista).get(id) : null; return f ? estadoDoFicheiro(f, s) : null; });
  const pct = useFicheirosLocais((s) => (!id ? 0 : s.aBaixar[id] ?? (s.aEnviar === id ? s.enviado : 0)));
  return useMemo(() => (estado ? { estado, pct } : null), [estado, pct]);
}
export const usePorEnviar = (): number => useFicheirosLocais((s) => porEnviar(s.lista, s));
