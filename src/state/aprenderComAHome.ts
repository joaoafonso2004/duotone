import { artistaPrincipal, chaveDeArtista, displayArtist } from '../lib/artistName';
import type { TipoDeOrigem } from '../lib/origemDaFila';
import { esquecerAceites, lerAceitesDaConta, registarAceite } from './aceitesDaHome';
import { usePlayer } from './player';
import { savedKey, useSaved } from './saved';

/**
 * Aprender com o que se guarda da Home (9/12, o João: "a app deve aprender com o que
 * eu seleciono no home e depois vai para os meus favoritos"). Uma música que começa
 * a tocar a partir de uma prateleira ou de uma mistura da Home fica lembrada uns
 * dias; se for guardada (por qualquer coração, aqui ou no leitor), o artista dela
 * passa a ser um "aceite": as descobertas partem mais dele e o New to you procura-o
 * primeiro (`lib/novoParaTi.ts`).
 *
 * Só se olha para as lembradas (poucas), nunca para a biblioteca inteira.
 */
const DA_HOME = new Set<TipoDeOrigem>(['prateleira', 'mistura']);
const LEMBRAR_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_LEMBRADAS = 200;

export function iniciarAprenderComAHome(userId: string): () => void {
  void lerAceitesDaConta(userId);
  const tocadas = new Map<string, { artista: string; nome: string; em: number }>();
  const pararLeitor = usePlayer.subscribe((s, p) => {
    const t = s.current;
    if (!t || t === p.current) return;
    const o = s.origemDaFila;
    if (!o || !DA_HOME.has(o.tipo)) return;
    const nome = artistaPrincipal(displayArtist(t));
    const artista = chaveDeArtista(nome);
    if (!artista) return;
    const k = savedKey(t);
    tocadas.delete(k);
    tocadas.set(k, { artista, nome, em: Date.now() });
    // As mais antigas saem primeiro (o Map guarda a ordem de entrada).
    while (tocadas.size > MAX_LEMBRADAS) tocadas.delete(tocadas.keys().next().value!);
  });
  const pararGuardadas = useSaved.subscribe((s, p) => {
    if (s.keys === p.keys || tocadas.size === 0) return;
    const agora = Date.now();
    for (const [k, t] of tocadas) {
      if (agora - t.em > LEMBRAR_MS) { tocadas.delete(k); continue; }
      if (!s.keys.has(k) || p.keys.has(k)) continue;
      registarAceite({ artista: t.artista, nome: t.nome, faixa: k }, agora);
      tocadas.delete(k);
    }
  });
  return () => { pararLeitor(); pararGuardadas(); tocadas.clear(); esquecerAceites(); };
}
