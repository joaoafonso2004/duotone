import type { Track } from '../types';

/**
 * Os ficheiros da pessoa ("Your files", 24/12): uma música importada num aparelho, que se
 * ouve no outro. O que as duas plataformas partilham e não toca em nada: os limites, o id,
 * a linha da base, a faixa e o estado de cada uma. Sem imports que corram
 * (`scripts/test-ficheiros-locais.ts`); quem manda é o `state/ficheirosLocais.ts`.
 *
 * O contrato com a base e com o servidor está em `supabase/ficheiros-locais.sql` e em
 * `servidor/ficheiros/worker.js`.
 */

/**
 * O servidor dos ficheiros (`servidor/ficheiros/`), sem barra no fim. Vazio enquanto ele não
 * existir: a aba "Your files" não aparece, porque nada do que ela promete funcionava. O PC
 * tem o mesmo em `desktop/src/ficheiros.rs`, e o `test-ficheiros-locais.ts` compara os dois.
 */
export const SERVIDOR_DOS_FICHEIROS = '';

export const EXTENSOES = ['mp3', 'm4a', 'aac', 'flac', 'wav', 'ogg', 'opus'] as const;
export type Extensao = (typeof EXTENSOES)[number];
/** O iOS não abre o contentor Ogg: estas importam-se no PC e só lá tocam. */
export const SO_NO_PC: readonly Extensao[] = ['ogg', 'opus'];
/** 20 MB: o que o servidor consegue devolver. */
export const MAXIMO_DE_BYTES = 20_000_000;
export const MAXIMO_DE_FICHEIROS = 1000;
export const LADO_DA_CAPA = 320;
export const MAXIMO_DA_CAPA = 200_000;
/** Quantos se registam de cada vez (o teto do `registar_ficheiros`). */
export const LOTE_DO_REGISTO = 100;

export type FicheiroLocal = {
  id: string;
  sha256: string;
  titulo: string;
  artista: string | null;
  album: string | null;
  duracaoS: number | null;
  bytes: number;
  extensao: Extensao;
  temCapa: boolean;
  /** Em ms: a lista vai da mais recente para a mais antiga. */
  criadoEm: number;
  /** Já está na conta: o outro aparelho pode descarregá-la. */
  enviado: boolean;
  /** Importada aqui e ainda por dizer à base (sem rede, por exemplo). */
  porRegistar?: boolean;
  /** Importada NESTE aparelho: o original fica cá, e não há download a tirar. */
  daqui?: boolean;
};

export type EstadoDoFicheiro =
  | 'enviar' | 'espera' | 'falhou'
  /** Está na conta e ainda não veio para aqui. */
  | 'nuvem' | 'baixar'
  /** Veio do outro aparelho e já cá está. */
  | 'aqui'
  | 'ok';

export type SituacaoDosFicheiros = {
  noDisco: Readonly<Record<string, unknown>>;
  aEnviar: string | null;
  falhados: Readonly<Record<string, unknown>>;
  aBaixar: Readonly<Record<string, unknown>>;
};

export function estadoDoFicheiro(f: FicheiroLocal, s: SituacaoDosFicheiros): EstadoDoFicheiro {
  if (s.aBaixar[f.id] !== undefined) return 'baixar';
  if (!f.enviado) return s.aEnviar === f.id ? 'enviar' : s.falhados[f.id] ? 'falhou' : 'espera';
  if (!s.noDisco[f.id]) return 'nuvem';
  return f.daqui ? 'ok' : 'aqui';
}

/** As que se mostram: as da conta, e as daqui ainda a subir. A que sobe do OUTRO aparelho não. */
export function visiveis(lista: readonly FicheiroLocal[], noDisco: SituacaoDosFicheiros['noDisco']): FicheiroLocal[] {
  return lista.filter((f) => f.enviado || f.daqui || !!noDisco[f.id]);
}

/** A próxima a subir: a importada há mais tempo, já registada, que está aqui e não falhou. */
export function proximaAEnviar(lista: readonly FicheiroLocal[], s: SituacaoDosFicheiros): FicheiroLocal | null {
  let melhor: FicheiroLocal | null = null;
  for (const f of lista) {
    if (f.enviado || f.porRegistar || !s.noDisco[f.id] || s.falhados[f.id]) continue;
    if (!melhor || f.criadoEm < melhor.criadoEm) melhor = f;
  }
  return melhor;
}

/** Quantas faltam subir (a faixa "Syncing 3 songs"); as que falharam já não contam. */
export function porEnviar(lista: readonly FicheiroLocal[], s: SituacaoDosFicheiros): number {
  return lista.filter((f) => !f.enviado && !!s.noDisco[f.id] && !s.falhados[f.id]).length;
}

export type RecusaDoFicheiro = 'audio' | 'grande' | 'vazio' | 'so-no-pc' | 'alac';

export function extensaoDe(nome: string): Extensao | null {
  const e = /\.([a-z0-9]+)$/i.exec(nome.trim())?.[1]?.toLowerCase() ?? '';
  return (EXTENSOES as readonly string[]).includes(e) ? (e as Extensao) : null;
}

/** Porque é que um ficheiro não entra, ou nada. */
export function recusar(nome: string, bytes: number, noIphone: boolean): RecusaDoFicheiro | null {
  const e = extensaoDe(nome);
  if (!e) return 'audio';
  if (noIphone && SO_NO_PC.includes(e)) return 'so-no-pc';
  if (bytes < 1) return 'vazio';
  return bytes > MAXIMO_DE_BYTES ? 'grande' : null;
}

const quantas = (n: number) => (n === 1 ? '1 song' : `${n} songs`);
const PORQUE: Record<RecusaDoFicheiro, (n: number) => string> = {
  grande: (n) => (n === 1 ? 'one is over 20 MB' : `${n} are over 20 MB`),
  audio: (n) => (n === 1 ? "one isn't a supported audio file" : `${n} aren't supported audio files`),
  vazio: (n) => (n === 1 ? "one couldn't be read" : `${n} couldn't be read`),
  alac: (n) => (n === 1 ? "one is Apple Lossless, which Windows can't play" : `${n} are Apple Lossless, which Windows can't play`),
  'so-no-pc': (n) => (n === 1 ? 'one is an OGG, which only plays on your PC' : `${n} are OGG, which only play on your PC`),
};

/** O aviso depois de importar: as que entraram, as que não, e porquê. Cada pedaço traduz-se sozinho (`t`). */
export function avisoDaImportacao(entraram: number, recusas: readonly RecusaDoFicheiro[], jaEstavam = 0, t: (s: string) => string = (s) => s): { texto: string; mal: boolean } {
  const partes: string[] = [];
  if (entraram) partes.push(t(`${quantas(entraram)} added.`));
  if (jaEstavam) partes.push(t(jaEstavam === 1 ? 'One was already here.' : `${jaEstavam} were already here.`));
  if (recusas.length) {
    const porque = (Object.keys(PORQUE) as RecusaDoFicheiro[])
      .map((r) => [r, recusas.filter((x) => x === r).length] as const)
      .filter(([, n]) => n > 0).map(([r, n]) => t(PORQUE[r](n)));
    partes.push(`${t(recusas.length === 1 ? "One wasn't:" : `${recusas.length} weren't:`)} ${porque.join(', ')}.`);
  }
  return { texto: partes.join(' ') || t('No songs added.'), mal: recusas.length > 0 };
}

/** O título de um ficheiro sem etiquetas: o nome dele, sem a extensão nem o número da faixa. */
export function tituloDoNome(nome: string): string {
  const base = nome.replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ').trim();
  return (base.replace(/^\d{1,3}\s*[-.)]\s*(?=\S)/, '').trim() || base || 'Untitled').slice(0, 500);
}

/**
 * O id de um ficheiro nesta conta: as primeiras 11 letras do base64url de
 * sha256("<conta>:<sha256 do ficheiro>"). O mesmo que o `id_do_ficheiro` da base faz.
 */
export function idDoFicheiro(digest: Uint8Array): string {
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let s = '';
  for (let i = 0; s.length < 11; i += 3) {
    const n = (digest[i] << 16) | (digest[i + 1] << 8) | digest[i + 2];
    s += L[n >> 18] + L[(n >> 12) & 63] + L[(n >> 6) & 63] + L[n & 63];
  }
  return s.slice(0, 11);
}
export const emHexa = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

export const eLocal = (t: { source?: string } | null | undefined): boolean => t?.source === 'local';

/** A faixa de um ficheiro. A capa é o endereço da imagem NESTE aparelho (`lib/capaLocal.ts`). */
export function faixaDoFicheiro(f: FicheiroLocal, capa: string | null): Track {
  return {
    source: 'local', sourceId: f.id, title: f.titulo, artist: f.artista, album: f.album,
    artworkUrl: f.temCapa ? capa : null, durationSeconds: f.duracaoS,
  };
}

/** Uma linha de `ficheiros_locais`, ou nada se não se percebe. */
export function daLinha(r: any): FicheiroLocal | null {
  const extensao = extensaoDe(`x.${r?.extensao ?? ''}`);
  if (typeof r?.id !== 'string' || !/^[\w-]{11}$/.test(r.id) || typeof r.titulo !== 'string' || !extensao) return null;
  return {
    id: r.id, sha256: String(r.sha256 ?? ''), titulo: r.titulo, artista: r.artista ?? null, album: r.album ?? null,
    duracaoS: typeof r.duracao_s === 'number' ? r.duracao_s : null, bytes: Number(r.bytes) || 0, extensao,
    temCapa: !!r.tem_capa, criadoEm: Date.parse(r.criado_em) || 0, enviado: !!r.enviado_em,
  };
}

/**
 * A lista da base junta à que cá está. A base manda no que lá está; o que é daqui (o
 * `daqui`, e as que ainda não se registaram) conserva-se. As que já lá não estão foram
 * apagadas noutro aparelho: saem, e o ficheiro também (`sairam`).
 */
export function juntarListas(daBase: readonly FicheiroLocal[], daqui: readonly FicheiroLocal[]): { lista: FicheiroLocal[]; sairam: string[] } {
  const antes = new Map(daqui.map((f) => [f.id, f]));
  const lista = daBase.map((f) => (antes.get(f.id)?.daqui ? { ...f, daqui: true } : f));
  const naBase = new Set(daBase.map((f) => f.id));
  const sairam: string[] = [];
  for (const f of daqui) {
    if (naBase.has(f.id)) continue;
    if (f.porRegistar) lista.push(f); else sairam.push(f.id);
  }
  return { lista: lista.sort((a, b) => b.criadoEm - a.criadoEm), sairam };
}

/** O que se diz à base de um ficheiro novo (`registar_ficheiros`). */
export const paraRegistar = (f: FicheiroLocal) => ({
  sha256: f.sha256, titulo: f.titulo, artista: f.artista, album: f.album, duracao: f.duracaoS, bytes: f.bytes,
  extensao: f.extensao, capa: f.temCapa,
});

/** Quanto se espera antes de tentar outra vez; `null`: falhou, e mostra-se o "Retry". */
export function esperaDoEnvio(tentativas: number, estado: number, pedida: number | null): number | null {
  // O servidor disse quanto esperar: não conta como falha.
  if (estado === 429) return Math.min(600, Math.max(1, pedida ?? 30)) * 1000;
  // Um ficheiro que ele recusa não passa com outra tentativa.
  if (estado >= 400 && estado < 500 && estado !== 401 && estado !== 408) return null;
  return [4_000, 15_000, 60_000][tentativas - 1] ?? null;
}

/** Pesquisar na lista: título, artista e álbum, sem acentos. */
export function procurarNosFicheiros(lista: readonly FicheiroLocal[], q: string): FicheiroLocal[] {
  const limpo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const palavras = limpo(q).split(/\s+/).filter(Boolean);
  if (!palavras.length) return [...lista];
  return lista.filter((f) => { const t = limpo(`${f.titulo} ${f.artista ?? ''} ${f.album ?? ''}`); return palavras.every((p) => t.includes(p)); });
}
