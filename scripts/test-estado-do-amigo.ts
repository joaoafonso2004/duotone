/**
 * Os estados de um amigo (3/12, feedback do João): **a ouvir** · **online** · **offline**,
 * a mesma regra nas duas plataformas (`estadoDaPresenca` e `musicActivity`). O caso do
 * ecrã: parou de ouvir há 5 min e aparecia "no fim da Neon Guts".
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-estado-do-amigo.ts
 */
import assert from 'node:assert/strict';
import { estadoDaPresenca, fimPrevisto, FOLGA_DO_FIM_MS, passouDoFim, type SocialPresence } from '../src/lib/socialPresence.ts';
import { musicActivity } from '../src/lib/socialActivity.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}

const T0 = Date.parse('2026-12-03T20:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const LONGE = T0 + 24 * 3_600_000;

/** Um amigo que anunciou uma música de `duracaoS` na posição `posicaoMs`, em T0. */
function presenca(o: { online?: boolean; duracaoS?: number | null; posicaoMs?: number; rate?: number; tocar?: boolean } = {}): SocialPresence {
  return {
    user_id: 'amigo',
    last_seen_at: iso(T0),
    online_until: o.online === false ? iso(T0 - 1000) : iso(LONGE),
    playing_until: o.tocar === false ? null : iso(LONGE),
    currently_playing: o.tocar === false ? null : {
      source: 'youtube', sourceId: 'neonguts000', title: 'Neon Guts', artist: 'Lil Uzi Vert',
      durationSeconds: o.duracaoS === undefined ? 260 : o.duracaoS, positionMs: o.posicaoMs ?? 0, rate: o.rate ?? 1,
      isPlaying: true, updatedAt: iso(T0),
    } as unknown as SocialPresence['currently_playing'],
    updated_at: iso(T0),
  };
}
const nomeDoEstado = (p: SocialPresence, agora: number) => {
  const e = estadoDaPresenca(p, agora);
  return e.track ? 'a ouvir' : e.online ? 'online' : 'offline';
};

caso('a tabela das transições', () => {
  const linhas: [string, SocialPresence, number, string][] = [
    ['a meio da música', presenca({ posicaoMs: 60_000 }), T0 + 30_000, 'a ouvir'],
    ['mesmo no fim, dentro da folga', presenca({ posicaoMs: 250_000 }), T0 + 10_000 + FOLGA_DO_FIM_MS - 1, 'a ouvir'],
    // O ecrã do João: a Neon Guts acabou e ele parou; 5 min depois.
    ['parou há 5 min, sem outra música', presenca({ posicaoMs: 250_000 }), T0 + 5 * 60_000, 'online'],
    ['a 2x acaba em metade do tempo', presenca({ posicaoMs: 0, rate: 2 }), T0 + 131_000 + FOLGA_DO_FIM_MS, 'online'],
    ['em pausa (anunciou sem música)', presenca({ tocar: false }), T0 + 1000, 'online'],
    ['saiu da app', presenca({ online: false }), T0 + 1000, 'offline'],
    ['offline, mesmo com uma música anunciada a meio', presenca({ online: false, posicaoMs: 60_000 }), T0 + 1000, 'offline'],
    // Sem duração não se adivinha o fim: fica a validade de sempre.
    ['sem duração', presenca({ duracaoS: null, posicaoMs: 250_000 }), T0 + 60 * 60_000, 'a ouvir'],
  ];
  for (const [nome, p, agora, esperado] of linhas) assert.equal(nomeDoEstado(p, agora), esperado, nome);
});

caso('o fim previsto: o anúncio, mais o que faltava, à velocidade dele', () => {
  const f = presenca({ posicaoMs: 200_000, rate: 1.25 }).currently_playing;
  assert.equal(fimPrevisto(f), T0 + (260_000 - 200_000) / 1.25);
  assert.equal(fimPrevisto(presenca({ duracaoS: null }).currently_playing), null);
  assert.equal(fimPrevisto(null), null);
  // Uma posição para lá da duração não dá um fim no passado do anúncio.
  assert.equal(fimPrevisto(presenca({ posicaoMs: 999_000 }).currently_playing), T0);
  assert.equal(passouDoFim(f, T0 + 48_000 + FOLGA_DO_FIM_MS + 1), true);
  assert.equal(passouDoFim(f, T0 + 48_000), false);
});

caso('a atividade em segundo plano segue a mesma regra', () => {
  const p = presenca({ posicaoMs: 250_000 });
  assert.equal(musicActivity(p, T0 + 5_000)?.listening, true);
  assert.equal(musicActivity(p, T0 + 5 * 60_000)?.listening, false, 'passou do fim: já não está a ouvir');
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
