#!/usr/bin/env node
/**
 * A cópia de segurança da base de dados (30/12, a auditoria): o plano grátis do Supabase
 * não faz nenhuma, e sem ela uma tabela apagada por engano não volta.
 *
 *   npm run copia
 *
 * Fica SÓ neste PC, em Documentos\Duotone-copias. O repositório é público: uma cópia tem
 * emails e bibliotecas, e nunca pode ir para o git, nem para os artefactos do GitHub.
 *
 * O endereço da base (com a palavra-passe) lê-se da variável DUOTONE_BASE_URL ou do
 * ficheiro .duotone\base.txt da pasta do utilizador, e nunca se escreve no ecrã. No
 * Supabase: Connect › Session pooler (o "Direct" só tem IPv6, e o Docker não lhe chega).
 *
 * Usa o pg_dump deste PC, ou o do Docker. Ficam as últimas 8 cópias. Custo: 60 a 80 MB de
 * egress por cópia; uma por semana são ~300 MB dos 5 GB do mês. As fotografias e as capas
 * (Storage) não vão. Repor: docs/COPIA-DA-BASE.md.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const COPIAS_A_GUARDAR = 8;
const IMAGEM = 'postgres:17-alpine';
/** Sem estas a cópia não serve, e apaga-se. */
export const TABELAS_QUE_TEM_DE_TER = ['auth users', 'public profiles', 'public playlists', 'public playlist_tracks', 'public library_tracks', 'public plays'];
/** Voltam a encher-se sozinhas: vai a tabela, sem as linhas. */
const SEM_DADOS = ['public.yt_cache', 'public.app_events', 'public.social_presence', 'public.social_presence_sessions',
  'public.user_play_count_changes', 'public.user_playlist_changes', 'auth.refresh_tokens', 'auth.sessions', 'auth.audit_log_entries', 'auth.flow_state', 'auth.one_time_tokens'];

export const argumentosDoDump = () => ['--format=custom', '--compress=9', '--no-owner', '--schema=public', '--schema=auth',
  ...SEM_DADOS.map((t) => `--exclude-table-data=${t}`)];

/** As cópias que já passam da conta: só ficheiros com o nome que este script dá. */
export function aApagar(nomes, guardar = COPIAS_A_GUARDAR) {
  return nomes.filter((n) => /^duotone-\d{4}-\d\d-\d\d-\d{4}\.dump$/.test(n)).sort().reverse().slice(guardar);
}

/** O que falta no índice da cópia (`pg_restore --list`). */
export function emFalta(indice) {
  return TABELAS_QUE_TEM_DE_TER.filter((t) => !new RegExp(`TABLE DATA ${t} `).test(indice));
}

/** O endereço partido nas variáveis do Postgres: assim a palavra-passe não vai na linha de comandos. */
export function ligacaoDe(endereco) {
  const u = new URL(endereco.trim());
  if (!/^postgres(ql)?:$/.test(u.protocol) || !u.hostname || !u.username || !u.password) throw new Error('formato');
  return { PGHOST: u.hostname, PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: u.pathname.slice(1) || 'postgres', PGSSLMODE: 'require' };
}

const parar = (texto) => { console.error(texto); process.exit(1); };
const existe = (programa, ...args) => spawnSync(programa, args, { stdio: 'ignore' }).status === 0;

function principal() {
  const guardado = path.join(homedir(), '.duotone', 'base.txt');
  const endereco = process.env.DUOTONE_BASE_URL ?? (existsSync(guardado) ? readFileSync(guardado, 'utf8') : '');
  if (!endereco.trim()) parar(`Falta o endereço da base. Guarda-o em ${guardado} (Supabase: Connect › Session pooler).`);
  let ligacao;
  try { ligacao = ligacaoDe(endereco); } catch { parar('O endereço da base não está certo: tem de ser postgresql://utilizador:palavra-passe@servidor:5432/postgres'); }

  const local = existe('pg_dump', '--version') && existe('pg_restore', '--version');
  if (!local && !existe('docker', 'info')) parar('Abre o Docker Desktop (ou instala o PostgreSQL 17) e tenta outra vez.');

  const pasta = process.env.DUOTONE_COPIAS ?? path.join(homedir(), 'Documents', 'Duotone-copias');
  mkdirSync(pasta, { recursive: true });
  const d = new Date(), dois = (n) => String(n).padStart(2, '0');
  const nome = `duotone-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}-${dois(d.getHours())}${dois(d.getMinutes())}.dump`;
  const parcial = `${nome}.parcial`;
  const env = { ...process.env, ...ligacao };
  const correr = (programa, args, opcoes = {}) => (local
    ? spawnSync(programa, args, { cwd: pasta, env, maxBuffer: 64 << 20, ...opcoes })
    : spawnSync('docker', ['run', '--rm', ...Object.keys(ligacao).flatMap((k) => ['-e', k]), '-v', `${pasta}:/copias`, '-w', '/copias', IMAGEM, programa, ...args],
      { env, maxBuffer: 64 << 20, ...opcoes }));

  console.log('A copiar a base (1 a 5 minutos)…');
  const feito = correr('pg_dump', [...argumentosDoDump(), `--file=${parcial}`], { stdio: ['ignore', 'inherit', 'inherit'] });
  const caminho = path.join(pasta, parcial);
  const desistir = (texto) => { rmSync(caminho, { force: true }); parar(texto); };
  if (feito.status !== 0) desistir('A cópia falhou. As anteriores ficam como estavam.');
  // Uma cópia que não se lê não é uma cópia.
  const indice = correr('pg_restore', ['--list', parcial]);
  if (indice.status !== 0) desistir('A cópia ficou estragada e foi apagada.');
  const falta = emFalta(String(indice.stdout));
  if (falta.length) desistir(`A cópia não tem: ${falta.join(', ')}. Foi apagada.`);
  renameSync(caminho, path.join(pasta, nome));
  for (const velha of aApagar(readdirSync(pasta))) rmSync(path.join(pasta, velha));
  console.log(`Feita: ${path.join(pasta, nome)} (${(statSync(path.join(pasta, nome)).size / 1e6).toFixed(1)} MB)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
