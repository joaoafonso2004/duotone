/**
 * O alarme da extração (3/12, `supabase/alarme-da-extracao.sql`): o SQL que
 * avisa o João quando a reprodução começa a falhar para várias pessoas.
 *
 * Correr: node --experimental-strip-types scripts/test-alarme-da-extracao.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const sql = ler('supabase/alarme-da-extracao.sql');
const eventos = ler('src/lib/eventos.ts');
const filtro = ler('supabase/caber-no-plano-gratis.sql');

caso('conta só eventos que o servidor guarda de todos (os outros nem saem do aparelho)', () => {
  const guardados = eventos.slice(eventos.indexOf('EVENTOS_QUE_O_SERVIDOR_GUARDA'), eventos.indexOf(']);'));
  for (const nome of ['app_aberta', 'caiu_no_embed', 'extracao_bloqueada']) {
    assert.ok(guardados.includes(`'${nome}'`), `${nome} não está na lista da app`);
    assert.ok(filtro.includes(`'${nome}'`), `${nome} não está no filtro do servidor`);
  }
  assert.match(sql, /where nome in \('app_aberta', 'caiu_no_embed', 'extracao_bloqueada'\)\n\s+and em > now\(\) - interval '1 hour';/, 'pelo índice (nome, em), só a última hora');
});

caso('os limiares ficam acima do normal medido (pior hora: 7 problemas)', () => {
  assert.match(sql, /v_mau := \(v_embed \+ v_bloqueadas >= 8 and v_contas >= 3\) or v_contas_bloq >= 2;/);
  assert.match(sql, /v_aberto\.lembrado_em < now\(\) - interval '6 hours'/, 'lembra de 6 em 6 horas, não a cada hora');
  assert.match(sql, /v_aberturas >= 3 and v_embed \+ v_bloqueadas <= 2/, 'uma noite sem ninguém não fecha o alarme');
});

caso('o URL do webhook vive no Vault, nunca no repositório público', () => {
  assert.match(sql, /from vault\.decrypted_secrets\n\s+where name = 'duotone_alarme_webhook'/);
  assert.doesNotMatch(sql, /discord(app)?\.com\/api\/webhooks\/\d/);
  assert.doesNotMatch(sql, /net\.http_post\(url := '/, 'nenhum destino escrito à mão');
});

caso('ninguém de fora o chama, e corre de hora a hora pelo pg_cron', () => {
  assert.match(sql, /revoke all on function public\.vigiar_a_extracao\(boolean\) from public, anon, authenticated;/);
  assert.match(sql, /alter table public\.alarmes_da_extracao enable row level security;/);
  assert.match(sql, /cron\.schedule\('vigiar-a-extracao', '7 \* \* \* \*', 'select public\.vigiar_a_extracao\(\)'\)/);
  assert.match(sql, /select cron\.unschedule\('vigiar-a-extracao'\);/, 'diz como se desliga');
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
