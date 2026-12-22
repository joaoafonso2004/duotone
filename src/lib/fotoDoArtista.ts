import { artistasDoNome, chaveDeArtista, displayArtist } from './artistName';
import { chaveDoTitulo } from './albunsDoArtista';
import { caminhoValido } from './capasDasPlaylists';

/**
 * A foto de um artista que não tem nenhuma (22/12, o João, com o Isak: "faz o A, mas
 * mete uma foto de origem a que achares melhor e depois sim pode alterar-se";
 * `docs/foto-do-artista-maquete.html`).
 *
 * De origem é uma imagem de um VÍDEO dele (nunca a capa de uma música). As imagens vêm
 * das pesquisas que a página já faz: nenhum pedido a mais. A que se escolhe à mão fica
 * na conta (`state/fotosDosArtistas.ts`) e ganha a tudo.
 *
 * Aqui só a lógica pura (`scripts/test-foto-do-artista.ts`).
 */

/** Um vídeo de uma pesquisa: quem o pôs e o que diz o título. */
export type VideoAchado = { id: string; titulo: string; canal: string; visualizacoes?: string | null };

/** Como a imagem assenta: o ponto que fica (0 a 1, como no `object-position`) e o quanto se aproxima. */
export type Enquadramento = { x: number; y: number; z: number };
/** Uma imagem de um vídeo: ao meio, e um pouco maior, para as legendas de baixo ficarem de fora. */
export const ENQUADRAMENTO_DE_VIDEO: Enquadramento = { x: 0.5, y: 0, z: 1.2 };
export const ZOOM_MAXIMO_DA_FOTO = 3;

const ID_DE_VIDEO = /^[A-Za-z0-9_-]{11}$/;
/** A imagem 16:9 de um vídeo; a `mqdefault` existe sempre, e serve quando a grande falta. */
export const imagemDoVideo = (id: string) => `https://i.ytimg.com/vi/${id}/hq720.jpg`;
export const imagemPequenaDoVideo = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
/** O vídeo de um endereço destes, para trocar de tamanho. */
export function videoDaImagem(url: string | null | undefined): string | null {
  return /^https:\/\/i\.ytimg\.com\/vi\/([A-Za-z0-9_-]{11})\/(?:hq720|mqdefault)\.jpg$/.exec(url ?? '')?.[1] ?? null;
}

/** O canal que a editora faz sozinho: a imagem é a capa do disco. */
const AUTOMATICO = / - Topic$/i;
/** Uma imagem que quase nunca é a cara dele: só letras, uma capa parada, ou outra pessoa. */
const SEM_A_CARA = /\b(lyrics?|letras?|legendad[oa]|karaoke|instrumental|type beat|slowed|sped up|nightcore|8d|visuali[sz]er|audio|cover|reac(?:tion|ts?|ao)|remix|tutorial|full album|playlist)\b/i;
/** Uma sessão, uma entrevista: é ele, mas a imagem costuma levar o nome do programa. */
const COM_LETREIRO = /\b(sessions?|entrevista|interview|podcast|live|ao vivo|freestyle|episodio|ep\.? ?\d+)\b|#\d+/i;
const OFICIAL = /\b(official (?:music )?video|video ?clip|videoclipe?|clip officiel|official mv)\b/i;

const semAcentos = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function quantasVezes(texto: string | null | undefined): number {
  const n = Number((texto ?? '').replace(/[^\d]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/** Os nomes de um vídeo: a lista antes do traço (ou da barra), ou o artista que se lê dele. */
function nomesDoVideo(v: VideoAchado): string[] {
  const antes = /^(.+?)\s+[-–—|]\s+/.exec(v.titulo)?.[1];
  const lista = antes ? antes.split(/\s+x\s+|\s*[,&+]\s*|\s+(?:feat\.?|ft\.?)\s+/i) : [];
  return [...lista, ...artistasDoNome(displayArtist({ source: 'youtube', title: v.titulo, artist: v.canal }))]
    .map((n) => chaveDeArtista(n)).filter(Boolean);
}

/**
 * As imagens dele, da melhor para a pior, e a de origem. Um vídeo prova-se por uma
 * música dele no título, ou por alguém que canta com ele num vídeo já provado (o Isak:
 * "ISAK x ZIGARRO x ARMANDO TELES"). Só pelo nome aparece entre as sugestões, mas nunca
 * de origem: podia ser um homónimo.
 */
export function imagensDosVideos(videos: readonly VideoAchado[], nome: string, titulos: readonly string[], ate = 6): { sugestoes: string[]; origem: string | null } {
  const alvo = chaveDeArtista(nome);
  if (!alvo) return { sugestoes: [], origem: null };
  const musicas = [...new Set(titulos.map((t) => chaveDoTitulo(t)).filter((t) => t.length >= 4))];
  const vistos = new Set<string>();
  const dele = videos.filter((v) => {
    if (!ID_DE_VIDEO.test(v.id) || vistos.has(v.id) || AUTOMATICO.test(v.canal.trim())) return false;
    vistos.add(v.id);
    return true;
  }).map((v) => {
    const nomes = nomesDoVideo(v);
    const titulo = chaveDoTitulo(v.titulo);
    const inteiro = semAcentos(v.titulo).toLowerCase();
    const temOTitulo = musicas.some((m) => titulo.includes(m) || inteiro.includes(m));
    return { v, nomes, temOTitulo };
  }).filter(({ nomes }) => nomes.includes(alvo));
  const companheiros = new Set(dele.filter((d) => d.temOTitulo).flatMap((d) => d.nomes).filter((n) => n !== alvo));
  const pontos = dele.map(({ v, nomes, temOTitulo }, i) => {
    const texto = semAcentos(`${v.titulo} ${v.canal}`);
    const provado = temOTitulo || nomes.some((n) => companheiros.has(n));
    const semCara = SEM_A_CARA.test(texto), letreiro = COM_LETREIRO.test(texto);
    return {
      id: v.id, serve: provado && !semCara,
      valor: (provado ? 10 : 0) - (semCara ? 6 : 0) - (letreiro ? 4 : 0) + (OFICIAL.test(texto) ? 3 : 0)
        + Math.log10(1 + quantasVezes(v.visualizacoes)) - i * 0.01,
    };
  }).sort((a, b) => b.valor - a.valor);
  return { sugestoes: pontos.slice(0, ate).map((p) => p.id), origem: pontos.find((p) => p.serve)?.id ?? null };
}

/**
 * O que se escolheu para um artista: um vídeo, ou o ficheiro de uma fotografia (o
 * caminho no balde das capas, na pasta da conta). `imagem: null` é "voltar à de
 * origem", e fica guardado para o outro aparelho também a tirar.
 */
export type FotoEscolhida = Enquadramento & { imagem: string | null; em: number };
export type FotosEscolhidas = Record<string, FotoEscolhida>;
/** Um teto para o que vai na linha das preferências da conta. */
export const ATE_FOTOS = 200;

const entre = (v: unknown, min: number, max: number, senao: number) =>
  (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(min, Math.min(max, v)) * 1000) / 1000 : senao);

/** Lê o que veio da conta ou do disco, sem confiar em nada. */
export function lerFotosEscolhidas(cru: unknown): FotosEscolhidas {
  if (!cru || typeof cru !== 'object' || Array.isArray(cru)) return {};
  const fora: FotosEscolhidas = {};
  for (const [chave, v] of Object.entries(cru as Record<string, any>)) {
    if (!chave.trim() || !v || typeof v !== 'object' || typeof v.em !== 'number' || !Number.isFinite(v.em)) continue;
    if (v.imagem !== null && !(typeof v.imagem === 'string' && (ID_DE_VIDEO.test(v.imagem) || caminhoValido(v.imagem)))) continue;
    fora[chave] = { imagem: v.imagem, x: entre(v.x, 0, 1, 0.5), y: entre(v.y, 0, 1, 0.5), z: entre(v.z, 1, ZOOM_MAXIMO_DA_FOTO, 1), em: v.em };
  }
  return fora;
}

/** Junta as de dois aparelhos: por artista, a mais recente. As mais antigas saem quando passam do teto. */
export function juntarFotos(a: FotosEscolhidas, b: FotosEscolhidas): FotosEscolhidas {
  const todas = new Map(Object.entries(a));
  for (const [k, v] of Object.entries(b)) { const ja = todas.get(k); if (!ja || v.em > ja.em) todas.set(k, v); }
  return Object.fromEntries([...todas].sort(([ka, va], [kb, vb]) => vb.em - va.em || (ka < kb ? -1 : 1)).slice(0, ATE_FOTOS));
}

export const eFotografiaDaConta = (imagem: string | null | undefined): imagem is string => caminhoValido(imagem);
