/**
 * A contagem do iPhone (19/12, o João: "count-down de 5 horas"): nas notas da
 * release,
 *
 *     Minimum version: 8.9.0 in 5 hours
 *
 * só obriga passadas essas horas desde que a release saiu, e a app da 8.9.0 em
 * diante mostra a contagem no aviso. As versões até à 8.8.0 não leem o prazo
 * (para elas a linha não obriga, e mostra-se como texto). Por isso, no fim das
 * horas, este script reescreve a linha sem o prazo ("Minimum version: 8.9.0"),
 * e aí obriga a todas; depois avisa o portfólio, que copia as notas para o
 * `versions.json`.
 *
 * Corre nos jobs `obrigar-no-prazo`, `-2` e `-3` do build-ios.yml e do
 * release-windows-tauri.yml, uns a seguir aos outros, depois de a release sair. Sem
 * prazo nas notas, sai logo. Um job do GitHub dura no máximo 6 h, por isso cada
 * um espera até 5 h 30 (21/12, a 9.1.0 com 10 h; o terceiro a 24/12, a 9.3.1 com 15 h): se o prazo chega, reescreve; se
 * não, o seguinte continua. O último (`ULTIMO=1`) falha se ainda não chegou, e aí a
 * linha reescreve-se à mão. Um prazo acima de 16 h 30 falha logo no primeiro.
 *
 * Variáveis: GH_TOKEN, REPO (dono/nome), TAG, PORTFOLIO_TOKEN (opcional),
 * PLATAFORMA (ios ou windows, para o portfólio; ios por omissão), ULTIMO.
 */
import { fileURLToPath } from 'node:url';

// A linha com prazo, como o `LINHA_DA_MINIMA` de src/lib/updates.ts a lê.
const LINHA_COM_PRAZO = /^([ \t\-*]*(?:minimum version|vers[ãa]o m[íi]nima)[ \t]*:[ \t]*v?\d+(?:\.\d+){1,2})[ \t]+in[ \t]+(\d+(?:\.\d+)?)[ \t]*(?:h|hours?)[ \t]*$/im;

/** Quanto cada job espera, no máximo (um job dura até 6 h). */
export const ESPERA_POR_JOB_HORAS = 5.5;
/** Os jobs da espera, um a seguir ao outro. */
export const JOBS_DA_ESPERA = 3;
export const MAIOR_PRAZO_HORAS = ESPERA_POR_JOB_HORAS * JOBS_DA_ESPERA;

/** Até quando este job espera: o prazo, ou o fim da espera dele se o prazo for depois. */
export function esperarAte(prazo, inicioDoJob) {
  return Math.min(prazo, inicioDoJob + ESPERA_POR_JOB_HORAS * 60 * 60_000);
}

/** As horas do prazo nas notas, ou null. */
export function horasDoPrazo(notas) {
  const horas = Number(LINHA_COM_PRAZO.exec(String(notas ?? '').replace(/\r\n/g, '\n'))?.[2]);
  return horas > 0 ? horas : null;
}

/** As notas com a linha da mínima sem o prazo: obriga já. */
export function tirarPrazo(notas) {
  return String(notas ?? '').replace(/\r\n/g, '\n').replace(LINHA_COM_PRAZO, '$1');
}

async function github(caminho, opcoes = {}, token = process.env.GH_TOKEN) {
  const r = await fetch(`https://api.github.com${caminho}`, {
    ...opcoes,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opcoes.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!r.ok) throw new Error(`GitHub ${opcoes.method ?? 'GET'} ${caminho}: ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r.status === 204 ? null : r.json();
}

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function principal() {
  const { REPO, TAG, PORTFOLIO_TOKEN } = process.env;
  const plataforma = process.env.PLATAFORMA || 'ios';
  const ultimo = process.env.ULTIMO === '1';
  const inicio = Date.now();
  if (!REPO || !TAG || !process.env.GH_TOKEN) throw new Error('Faltam REPO, TAG ou GH_TOKEN.');

  const release = await github(`/repos/${REPO}/releases/tags/${encodeURIComponent(TAG)}`);
  const horas = horasDoPrazo(release.body);
  if (horas == null) {
    console.log(`${TAG}: sem prazo nas notas, nada a fazer.`);
    return;
  }
  if (horas > MAIOR_PRAZO_HORAS) {
    throw new Error(`${TAG}: um prazo de ${horas} h passa do limite dos jobs (${MAIOR_PRAZO_HORAS} h). Tira o prazo da linha à mão quando acabar.`);
  }
  const prazo = Date.parse(release.published_at) + horas * 60 * 60_000;
  const ate = esperarAte(prazo, inicio);
  console.log(`${TAG}: obriga às ${new Date(prazo).toISOString()} (${horas} h depois de sair); este job espera até ${new Date(ate).toISOString()}.`);
  while (Date.now() < ate) {
    const falta = ate - Date.now();
    console.log(`Faltam ${Math.ceil((prazo - Date.now()) / 60_000)} min para o prazo.`);
    await esperar(Math.min(falta, 30 * 60_000));
  }
  if (Date.now() < prazo) {
    if (ultimo) throw new Error(`${TAG}: o prazo ainda não chegou no último job. Tira o prazo da linha à mão às ${new Date(prazo).toISOString()}.`);
    console.log(`${TAG}: o prazo ainda não chegou; o job seguinte continua a espera.`);
    return;
  }

  // As notas outra vez: podem ter mudado à mão durante a espera.
  const agora = await github(`/repos/${REPO}/releases/${release.id}`);
  if (horasDoPrazo(agora.body) == null) {
    console.log(`${TAG}: a linha já não tem prazo, nada a fazer.`);
    return;
  }
  await github(`/repos/${REPO}/releases/${release.id}`, { method: 'PATCH', body: JSON.stringify({ body: tirarPrazo(agora.body) }) });
  console.log(`${TAG}: a versão mínima obriga a partir de agora.`);

  // Uma release editada com o GITHUB_TOKEN não dispara o release.yml: avisa-se
  // o portfólio aqui, depois de a lista do GitHub deixar de mostrar as notas
  // antigas (~60 s; ver o "Avisar o portfólio" do build-ios.yml).
  if (!PORTFOLIO_TOKEN) {
    console.log('::notice::Sem o PORTFOLIO_TOKEN: o portfólio apanha as notas no sync agendado.');
    return;
  }
  await esperar(75_000);
  await github('/repos/joaoafonso2004/Portfolio/dispatches', {
    method: 'POST',
    body: JSON.stringify({ event_type: 'release-published', client_payload: { platform: plataforma, tag: TAG } }),
  }, PORTFOLIO_TOKEN);
  console.log('Portfólio avisado.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  principal().catch((e) => {
    console.error(`::error::${e.message}`);
    process.exit(1);
  });
}
