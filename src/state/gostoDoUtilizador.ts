import { escutasNoAparelho } from '../api/listeningStats';
import { ESCUTAS_PARA_O_PERFIL } from '../lib/artistasDasEscutas';
import { chaveDeArtista } from '../lib/artistName';
import { calcularGosto, type GostoDoUtilizador, type LinhaDoGosto } from '../lib/gostoDoUtilizador';
import type { PlayRow } from '../lib/listeningStats';

/**
 * O perfil de gosto do aparelho (`lib/gostoDoUtilizador.ts`), lido do histórico que já
 * está no telemóvel: zero pedidos. `null` com menos de `ESCUTAS_PARA_O_PERFIL` escutas
 * (a Home fica com o que fazia antes: o perfil da conta e as sementes).
 *
 * Calcula-se uma vez por histórico e por dia: o histórico guardado é o mesmo objeto
 * enquanto não muda (`escutasNoAparelho`), e o esquecimento mexe-se de dia para dia.
 */
let memo: { rows: readonly PlayRow[]; dia: number; gosto: GostoDoUtilizador } | null = null;

export function linhasDoGosto(rows: readonly PlayRow[]): LinhaDoGosto[] {
  const linhas: LinhaDoGosto[] = [];
  for (const r of rows) {
    const em = Date.parse(r.playedAt);
    if (!Number.isFinite(em)) continue;
    const nome = r.artistaQueConta === undefined ? r.artist : r.artistaQueConta;
    const conta = !!nome && nome.toLowerCase() !== 'unknown artist';
    linhas.push({
      em,
      hora: new Date(em).getHours(),
      chave: conta ? chaveDeArtista(nome) : '',
      nome: conta ? nome : '',
      faixa: `${r.source}:${r.sourceId}`,
    });
  }
  return linhas;
}

export async function gostoDoAparelho(): Promise<GostoDoUtilizador | null> {
  const rows = await escutasNoAparelho();
  if (!rows || rows.length < ESCUTAS_PARA_O_PERFIL) return null;
  const agora = Date.now();
  const dia = Math.floor(agora / 86_400_000);
  if (memo && memo.rows === rows && memo.dia === dia) return memo.gosto;
  const gosto = calcularGosto(linhasDoGosto(rows), agora);
  memo = { rows, dia, gosto };
  return gosto;
}
