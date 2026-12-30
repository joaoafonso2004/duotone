/** A cópia de segurança (30/12, scripts/copia-da-base.mjs): o que se decide antes e depois do pg_dump. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aApagar, argumentosDoDump, COPIAS_A_GUARDAR, emFalta, ligacaoDe, TABELAS_QUE_TEM_DE_TER } from './copia-da-base.mjs';

const l = ligacaoDe(' postgresql://postgres.abc:p%40l%2Fa@aws-0.pooler.supabase.com:5432/postgres\n');
assert.deepEqual([l.PGHOST, l.PGPORT, l.PGUSER, l.PGPASSWORD, l.PGDATABASE, l.PGSSLMODE],
  ['aws-0.pooler.supabase.com', '5432', 'postgres.abc', 'p@l/a', 'postgres', 'require']);
for (const mau of ['', 'https://x.supabase.co', 'postgresql://postgres@h/postgres', 'postgresql://h:5432/x']) assert.throws(() => ligacaoDe(mau), mau);

// Só apaga cópias suas, e só as mais velhas.
const copias = Array.from({ length: COPIAS_A_GUARDAR + 2 }, (_, i) => `duotone-2026-01-${String(i + 10)}-0900.dump`);
assert.deepEqual(aApagar([...copias, 'fotos.dump', 'duotone-antes.dump', 'duotone-2020-01-01-0900.dump.parcial', 'duotone-2020-01-01.sql']), [copias[1], copias[0]]);
assert.deepEqual(aApagar(copias.slice(0, 3)), []);

const indice = TABELAS_QUE_TEM_DE_TER.map((t, i) => `${i}; 0 16 TABLE DATA ${t} postgres`).join('\n');
assert.deepEqual(emFalta(indice), []);
assert.deepEqual(emFalta(indice.replace('public playlists ', 'public outra ')), ['public playlists']);

// A palavra-passe não vai nos argumentos (vêem-se na lista de processos), nem para o ecrã.
assert.ok(!argumentosDoDump().join(' ').includes('password'));
const fonte = readFileSync(new URL('./copia-da-base.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
assert.ok(!/console\.(log|error)\([^;]*(ligacao|endereco|PGPASSWORD)\b/.test(fonte));
assert.match(fonte, /flatMap\(\(k\) => \['-e', k\]\)/, 'ao Docker vai o nome da variável, e não o valor');
console.log('copia-da-base: OK');
