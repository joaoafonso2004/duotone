/**
 * Avisa no Discord que saiu uma versão nova (3/12, pedido do João).
 *
 * Corre no fim dos workflows de release (build-ios.yml e
 * release-windows-tauri.yml), depois de a release estar publicada, e também à
 * mão pelo aviso-discord.yml (para testar ou reenviar o aviso de uma tag).
 *
 * Manda uma mensagem por um webhook do Discord. O nome e a imagem do "bot" são
 * os do webhook, escolhidos no Discord ao criá-lo. Diz o que mudou (as notas da
 * release) e se a atualização é obrigatória, pela mesma linha que a app lê:
 *
 *     Minimum version: 7.8.0
 *
 * - mínima igual a esta versão: obrigatória para todos;
 * - com um prazo ("Minimum version: 8.9.0 in 5 hours", 19/12): obrigatória
 *   passadas essas horas;
 * - mínima mais baixa: opcional, mas obrigatória para quem está abaixo dela;
 * - sem a linha: opcional.
 *
 * Variáveis: DISCORD_WEBHOOK_URL (secret; sem ele não faz nada), PLATAFORMA
 * (ios | windows), VERSAO, NOTAS e RELEASE_URL.
 * Ver a mensagem sem a enviar: node scripts/avisar-discord.mjs --previa
 */
import { fileURLToPath } from 'node:url';

// A mesma expressão do `versaoMinimaDasNotas` (src/lib/updates.ts).
const LINHA_DA_MINIMA = /^[ \t\-*]*(?:minimum version|vers[ãa]o m[íi]nima)\s*:\s*v?(\d+(?:\.\d+){1,2})(?:\s+in\s+(\d+(?:\.\d+)?)\s*(?:h|hours?))?\s*$/im;
const LINHA_DO_CHANGELOG = /^\s*(?:full changelog|comparar com)\b.*$/i;
const SECCOES = /^(new|improved|fixed|changed|removed)$/i;

const NOMES = { ios: 'iPhone', windows: 'Windows' };
// O vermelho é o de obrigatória; as opcionais na cor da app.
const COR_OBRIGATORIA = 0xe5484d;
const COR_OPCIONAL = 0xc8c8cc;

export function compararVersoes(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** 'obrigatoria' | 'abaixo' | 'opcional', a mínima lida e as horas do prazo (ou null). */
export function obrigatoriedade(notas, versao) {
  const linha = LINHA_DA_MINIMA.exec(notas ?? '');
  const minima = linha?.[1] ?? null;
  if (!minima) return { tipo: 'opcional', minima: null, horas: null };
  const horas = Number(linha[2]) > 0 ? Number(linha[2]) : null;
  return { tipo: compararVersoes(minima, versao) >= 0 ? 'obrigatoria' : 'abaixo', minima, horas };
}

/** As notas como se leem no Discord: sem a mínima, sem o changelog, sem o título repetido. */
export function notasParaDiscord(notas, plataforma, versao) {
  const titulo = new RegExp(`^\\s*duotone (?:for|para) ${NOMES[plataforma] ?? ''}\\s+${versao.replace(/\./g, '\\.')}\\s*$`, 'i');
  const linhas = String(notas ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => !LINHA_DA_MINIMA.test(l) && !LINHA_DO_CHANGELOG.test(l) && !titulo.test(l))
    .map((l) => (SECCOES.test(l.trim()) ? `**${l.trim()}**` : l));
  const texto = linhas.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  // O Discord aceita até 4096 caracteres na descrição de um embed.
  return texto.length > 4000 ? `${texto.slice(0, 3990).trimEnd()}\n…` : texto;
}

export function montarMensagem({ plataforma, versao, notas, releaseUrl }) {
  const nome = NOMES[plataforma];
  if (!nome) throw new Error(`Plataforma desconhecida: ${plataforma}`);
  const { tipo, minima, horas } = obrigatoriedade(notas, versao);
  const atualizacao =
    tipo === 'obrigatoria' && horas
      ? `🔴 **Required in ${horas} ${horas === 1 ? 'hour' : 'hours'}**: after that, older versions stop working until you update.`
      : tipo === 'obrigatoria'
      ? '🔴 **Required**: older versions stop working until you update.'
      : tipo === 'abaixo'
        ? `🟢 Optional, but **required** if you're on a version below ${minima}.`
        : '🟢 Optional.';
  const embed = {
    title: `Duotone for ${nome} ${versao}`,
    description: notasParaDiscord(notas, plataforma, versao) || 'No notes for this version.',
    color: tipo === 'obrigatoria' ? COR_OBRIGATORIA : COR_OPCIONAL,
    fields: [{ name: 'Update', value: atualizacao }],
    timestamp: new Date().toISOString(),
  };
  if (releaseUrl) embed.url = releaseUrl;
  return {
    content: `A new version of Duotone for ${nome} is out.`,
    embeds: [embed],
    // Nada nas notas pode chamar @everyone nem ninguém.
    allowed_mentions: { parse: [] },
  };
}

async function principal() {
  const previa = process.argv.includes('--previa');
  const mensagem = montarMensagem({
    plataforma: process.env.PLATAFORMA,
    versao: process.env.VERSAO,
    notas: process.env.NOTAS ?? '',
    releaseUrl: process.env.RELEASE_URL,
  });
  if (previa) {
    console.log(JSON.stringify(mensagem, null, 2));
    return;
  }
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) {
    console.log('::notice::Sem o secret DISCORD_WEBHOOK_URL: o aviso no Discord não foi enviado.');
    return;
  }
  // `wait=true` faz o Discord responder com erro em vez de 204 às cegas.
  const r = await fetch(`${url}${url.includes('?') ? '&' : '?'}wait=true`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mensagem),
  });
  if (!r.ok) {
    console.error(`::error::O Discord recusou o aviso (${r.status}): ${(await r.text()).slice(0, 300)}`);
    process.exit(1);
  }
  console.log(`Aviso enviado ao Discord: ${mensagem.embeds[0].title}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  principal().catch((e) => {
    console.error(`::error::${e?.message ?? e}`);
    process.exit(1);
  });
}
