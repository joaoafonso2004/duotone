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
 * Corre no job `obrigar-no-prazo` do build-ios.yml, depois de a release sair.
 * Sem prazo nas notas, sai logo. Um job do GitHub dura no máximo 6 h: um prazo
 * acima de 5 h 30 falha aqui, e a linha reescreve-se à mão.
 *
 * Variáveis: GH_TOKEN, REPO (dono/nome), TAG, PORTFOLIO_TOKEN (opcional).
 */
import { fileURLToPath } from 'node:url';

// A linha com prazo, como o `LINHA_DA_MINIMA` de src/lib/updates.ts a lê.
const LINHA_COM_PRAZO = /^([ \t\-*]*(?:minimum version|vers[ãa]o m[íi]nima)[ \t]*:[ \t]*v?\d+(?:\.\d+){1,2})[ \t]+in[ \t]+(\d+(?:\.\d+)?)[ \t]*(?:h|hours?)[ \t]*$/im;

export const MAIOR_PRAZO_HORAS = 5.5;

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
  if (!REPO || !TAG || !process.env.GH_TOKEN) throw new Error('Faltam REPO, TAG ou GH_TOKEN.');

  const release = await github(`/repos/${REPO}/releases/tags/${encodeURIComponent(TAG)}`);
  const horas = horasDoPrazo(release.body);
  if (horas == null) {
    console.log(`${TAG}: sem prazo nas notas, nada a fazer.`);
    return;
  }
  if (horas > MAIOR_PRAZO_HORAS) {
    throw new Error(`${TAG}: um prazo de ${horas} h passa do limite de um job. Tira o prazo da linha à mão quando acabar.`);
  }
  const prazo = Date.parse(release.published_at) + horas * 60 * 60_000;
  console.log(`${TAG}: obriga às ${new Date(prazo).toISOString()} (${horas} h depois de sair).`);
  while (Date.now() < prazo) {
    const falta = prazo - Date.now();
    console.log(`Faltam ${Math.ceil(falta / 60_000)} min.`);
    await esperar(Math.min(falta, 30 * 60_000));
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
    body: JSON.stringify({ event_type: 'release-published', client_payload: { platform: 'ios', tag: TAG } }),
  }, PORTFOLIO_TOKEN);
  console.log('Portfólio avisado.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  principal().catch((e) => {
    console.error(`::error::${e.message}`);
    process.exit(1);
  });
}
