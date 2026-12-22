import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';
import { apagarCapas, carregarImagem, linksDasImagens } from '../api/capasDasPlaylists';
import { ligarFotosDaPessoa } from '../api/catalogo';
import { updateAccountPrefs } from '../lib/accountPrefs';
import { chaveDeArtista } from '../lib/artistName';
import {
  eFotografiaDaConta, imagemDoVideo, juntarFotos, lerFotosEscolhidas,
  type Enquadramento, type FotoEscolhida, type FotosEscolhidas,
} from '../lib/fotoDoArtista';
import { prepararImagemInteira, type SelectedProfileImage } from '../lib/profileImage';

/**
 * As fotos dos artistas escolhidas à mão, e as de origem tiradas de um vídeo (22/12, a A
 * de `docs/foto-do-artista-maquete.html`; as regras em `lib/fotoDoArtista.ts`).
 *
 * - As ESCOLHIDAS são da conta: vivem na linha do `user_prefs` (`artist_photos_v1`), ao
 *   lado dos favoritos, e juntam-se pela data. Ler não custa nenhum pedido: quem lê a
 *   linha já é o `state/artistasFavoritos.ts` (ao abrir, ao voltar, e pelo Realtime), que
 *   as entrega aqui. Escrever é um pedido por escolha. Sem rede, ficam no aparelho e
 *   seguem na próxima leitura. Uma fotografia da pessoa vai para o balde das capas das
 *   playlists, na pasta dela. Não há SQL novo.
 * - As DE ORIGEM (o vídeo que a página achou melhor) são só do aparelho.
 */
export const CHAVE_NA_CONTA = 'artist_photos_v1';
const NO_DISCO = (conta: string) => `fotos-dos-artistas:v1:${conta}`;
const DE_ORIGEM = 'duotone:fotos-de-videos:v1';
const ATE_DE_ORIGEM = 300;

interface Estado {
  escolhidas: FotosEscolhidas;
  /** Os links das fotografias da conta, por caminho. */
  links: Record<string, string>;
  /** O vídeo de origem por artista. */
  deOrigem: Record<string, string>;
}
export const useFotosDosArtistas = create<Estado>(() => ({ escolhidas: {}, links: {}, deOrigem: {} }));

let conta: string | null = null;
let porEnviar = false;
let aEnviar: Promise<void> | null = null;

export type FotoDaPessoa = Enquadramento & { url: string };

function resolver(s: Estado, chave: string): FotoDaPessoa | null {
  const f = s.escolhidas[chave];
  if (!f?.imagem) return null;
  const url = eFotografiaDaConta(f.imagem) ? s.links[f.imagem] : imagemDoVideo(f.imagem);
  return url ? { url, x: f.x, y: f.y, z: f.z } : null;
}
export const fotoEscolhida = (nome: string): FotoDaPessoa | null => resolver(useFotosDosArtistas.getState(), chaveDeArtista(nome));
const deVideo = (nome: string): string | null => {
  const id = useFotosDosArtistas.getState().deOrigem[chaveDeArtista(nome)];
  return id ? imagemDoVideo(id) : null;
};
ligarFotosDaPessoa({ escolhida: (nome) => fotoEscolhida(nome)?.url ?? null, deVideo });

/** Redesenha quem a mostra quando a foto deste artista muda. A chave junta o que se vê. */
export function useFotoEscolhida(nome: string): FotoDaPessoa | null {
  const chave = chaveDeArtista(nome);
  const texto = useFotosDosArtistas((s) => { const f = resolver(s, chave); return f ? `${f.url}|${f.x}|${f.y}|${f.z}` : ''; });
  if (!texto) return null;
  const [url, x, y, z] = texto.split('|');
  return { url: url!, x: Number(x), y: Number(y), z: Number(z) };
}
export function useFotoDeOrigem(nome: string): string | null {
  const id = useFotosDosArtistas((s) => s.deOrigem[chaveDeArtista(nome)]);
  return id ? imagemDoVideo(id) : null;
}
/** Onde fica a foto num quadrado pequeno (a grelha, a lista): o ponto escolhido, sem o zoom. */
export const focoDe = (f: Enquadramento): `${number}%` => `${Math.round(f.x * 100)}%`;

let origemLida: Promise<void> | null = null;
const lerDeOrigem = () => (origemLida ??= AsyncStorage.getItem(DE_ORIGEM).then((t) => {
  const lidas = t ? JSON.parse(t) : null;
  if (!lidas || typeof lidas !== 'object') return;
  const boas = Object.fromEntries(Object.entries(lidas).filter(([, id]) => typeof id === 'string' && /^[\w-]{11}$/.test(id))) as Record<string, string>;
  useFotosDosArtistas.setState((s) => ({ deOrigem: { ...boas, ...s.deOrigem } }));
}).catch(() => {}));

/** A página escolheu um vídeo para quem não tem foto: a grelha e a Home passam a mostrá-lo. */
export function lembrarDeOrigem(nome: string, video: string): void {
  const chave = chaveDeArtista(nome);
  if (!chave || useFotosDosArtistas.getState().deOrigem[chave]) return;
  useFotosDosArtistas.setState((s) => ({ deOrigem: Object.fromEntries([...Object.entries(s.deOrigem), [chave, video]].slice(-ATE_DE_ORIGEM)) }));
  void lerDeOrigem().then(() => AsyncStorage.setItem(DE_ORIGEM, JSON.stringify(useFotosDosArtistas.getState().deOrigem))).catch(() => {});
}

function guardarNoDisco(): void {
  if (!conta) return;
  void AsyncStorage.setItem(NO_DISCO(conta), JSON.stringify({ escolhidas: useFotosDosArtistas.getState().escolhidas, porEnviar })).catch(() => {});
}

async function assinar(): Promise<void> {
  const s = useFotosDosArtistas.getState();
  const minhas = Object.values(s.escolhidas).map((f) => f.imagem).filter(eFotografiaDaConta);
  if (!minhas.length) return;
  const dona = conta;
  const ha = await linksDasImagens(minhas);
  if (conta !== dona) return;
  const novos = Object.fromEntries(minhas.flatMap((c) => (ha.get(c) ? [[c, ha.get(c)!.url]] : [])));
  if (Object.entries(novos).some(([c, u]) => s.links[c] !== u)) useFotosDosArtistas.setState((x) => ({ links: { ...x.links, ...novos } }));
}

/** O que veio da conta (quem leu a linha entrega-a). O que aqui estava por enviar segue agora. */
export function receberFotosDaConta(deQuem: string, prefs: Record<string, unknown> | null | undefined): void {
  if (!prefs || deQuem !== conta) return;
  const antes = useFotosDosArtistas.getState().escolhidas;
  const juntas = juntarFotos(antes, lerFotosEscolhidas(prefs[CHAVE_NA_CONTA]));
  if (JSON.stringify(juntas) !== JSON.stringify(juntarFotos(antes, {}))) {
    useFotosDosArtistas.setState({ escolhidas: juntas });
    guardarNoDisco();
  }
  void assinar();
  if (porEnviar) void enviar();
}

function enviar(): Promise<void> {
  aEnviar ??= (async () => {
    // Uma escolha feita enquanto o pedido ia segue logo a seguir.
    while (porEnviar && conta) {
      const dona = conta;
      porEnviar = false;
      try {
        await updateAccountPrefs(dona, (atuais) => ({
          ...atuais, [CHAVE_NA_CONTA]: juntarFotos(lerFotosEscolhidas(atuais[CHAVE_NA_CONTA]), useFotosDosArtistas.getState().escolhidas),
        }), () => conta === dona);
      } catch {
        if (conta === dona) { porEnviar = true; guardarNoDisco(); }
        return;
      }
      guardarNoDisco();
    }
  })().finally(() => { aEnviar = null; });
  return aEnviar;
}

/** Vive enquanto a conta estiver aberta (o `App.tsx`, ao lado dos favoritos). */
export function iniciarFotosDosArtistas(userId: string): () => void {
  conta = userId;
  porEnviar = false;
  useFotosDosArtistas.setState({ escolhidas: {}, links: {} });
  void lerDeOrigem();
  void AsyncStorage.getItem(NO_DISCO(userId)).then((t) => {
    if (!t || conta !== userId) return;
    const guardado = JSON.parse(t);
    useFotosDosArtistas.setState((s) => ({ escolhidas: juntarFotos(s.escolhidas, lerFotosEscolhidas(guardado?.escolhidas)) }));
    void assinar();
    if (guardado?.porEnviar) { porEnviar = true; void enviar(); }
  }).catch(() => {});
  return () => {
    if (conta !== userId) return;
    conta = null; porEnviar = false;
    useFotosDosArtistas.setState({ escolhidas: {}, links: {} });
  };
}

function gravar(nome: string, f: Omit<FotoEscolhida, 'em'>): void {
  const chave = chaveDeArtista(nome);
  if (!chave) return;
  const antiga = useFotosDosArtistas.getState().escolhidas[chave];
  const nova = { [chave]: { ...f, em: Math.max(Date.now(), (antiga?.em ?? 0) + 1) } };
  // Pelo mesmo crivo do que vem da conta: os números ficam curtos e dentro dos limites.
  useFotosDosArtistas.setState((s) => ({ escolhidas: juntarFotos(s.escolhidas, lerFotosEscolhidas(nova)) }));
  porEnviar = true;
  guardarNoDisco();
  void enviar().then(() => {
    // Só depois de a conta ter a nova é que a fotografia antiga sai do balde.
    if (!porEnviar && eFotografiaDaConta(antiga?.imagem) && antiga.imagem !== f.imagem) void apagarCapas([antiga.imagem]).catch(() => {});
  });
}

/** Guarda um vídeo como foto; vê-se logo, com ou sem rede. */
export function escolherVideo(nome: string, video: string, e: Enquadramento): void { gravar(nome, { imagem: video, ...e }); }
/** Só a posição mudou. */
export function reposicionarFoto(nome: string, e: Enquadramento): void {
  const f = useFotosDosArtistas.getState().escolhidas[chaveDeArtista(nome)];
  if (f?.imagem) gravar(nome, { imagem: f.imagem, ...e });
}
/** Volta à de origem, nos dois aparelhos. */
export function tirarEscolha(nome: string): void {
  if (useFotosDosArtistas.getState().escolhidas[chaveDeArtista(nome)]?.imagem) gravar(nome, { imagem: null, x: 0.5, y: 0.5, z: 1 });
}
/** Uma fotografia da pessoa: vai primeiro para o balde (pede rede), e só depois se vê. */
export async function escolherFotografia(nome: string, imagem: SelectedProfileImage, e: Enquadramento): Promise<void> {
  const dona = conta;
  if (!dona) throw new Error('Your session has expired.');
  const caminho = await carregarImagem(dona, await prepararImagemInteira(imagem));
  const link = (await linksDasImagens([caminho])).get(caminho)?.url;
  if (conta !== dona) return;
  if (link) useFotosDosArtistas.setState((s) => ({ links: { ...s.links, [caminho]: link } }));
  gravar(nome, { imagem: caminho, ...e });
}

/** Lembra a de origem de quem a página está a mostrar. */
export function useLembrarDeOrigem(nome: string, video: string | null): void {
  useEffect(() => { if (video) lembrarDeOrigem(nome, video); }, [nome, video]);
}
