/**
 * As escalas de letra e de raio (20/10, revisão de qualidade B1).
 *
 * Cada plataforma tem a sua: o PC o `TIPO` e o `RAIO` de `desktop/tokens.web.ts`
 * (4/8/14/pílula), o iPhone o `type` e o `radii` de `theme/index.ts`
 * (6/8/12/18/24/pílula desde 20/12). Andavam por fora delas meios pontos de letra (11,5,
 * 12,5, 13,5, 14,5) e raios de 5, 6, 7, 9, 10, 11 e 17 -- cada um escolhido à
 * mão num componente que já tinha um equivalente na escala. O B1 pô-los no
 * degrau do equivalente (uma capa pequena como o `Artwork`/a `TrackRow`, uma
 * linha de menu como o `MenuDeContexto`, um controlo como o `IconButton`).
 *
 * Este teste falha se um deles voltar. Ficam os círculos e as pílulas (o raio
 * é metade do lado: o ponto de online, o emblema), e as exceções de baixo.
 *
 * No iPhone, desde 20/12 (a fase 2 da auditoria de design), a lista é fechada: a letra,
 * os pesos e os raios só da escala, e cada valor de fora com o nome e o motivo.
 *
 * Lê os ficheiros como TEXTO. Correr: node --experimental-strip-types scripts/test-escalas.ts
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Ficheiro → porque é que ali fica. */
const EXCECOES: Record<string, string> = {
  'src/components/PlayerRoot.tsx': 'o leitor do iPhone não se mexe sem o João pedir',
  'src/components/PlayerRoot.estilos.tsx': 'o leitor do iPhone não se mexe sem o João pedir',
  // A letra do aviso do handoff está toda fora da escala (9, 11, 10,5, 13):
  // dobrar só o 10,5 deixava a terceira linha maior do que a segunda.
};
const RAIOS_SOLTOS = new Set([5, 6, 7, 9, 10, 11, 17]);

function ficheiros(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const f = join(pasta, n).replace(/\\/g, '/');
    return statSync(f).isDirectory() ? ficheiros(f) : /\.tsx?$/.test(f) ? [f] : [];
  });
}
/** Sem comentários: contar a história de um valor que saiu não é usá-lo. */
const semComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
  .replace(/(^|[\s;{}(,])\/\/.*$/gm, '$1');

/** O objeto de estilo (ou o bloco de CSS) à volta de uma posição. */
function blocoEm(texto: string, i: number): string {
  let a = i, b = i, prof = 0;
  for (; a > 0; a--) { const c = texto[a]; if (c === '}') prof++; else if (c === '{') { if (prof === 0) break; prof--; } }
  for (prof = 0; b < texto.length; b++) { const c = texto[b]; if (c === '{') prof++; else if (c === '}') { if (prof === 0) break; prof--; } }
  return texto.slice(a, b + 1);
}
/** Um círculo ou uma pílula: o raio é metade de um lado (arredondado para cima). */
function eRedondo(bloco: string, raio: number): boolean {
  const lados = [...bloco.matchAll(/(?:^|[^a-zA-Z-])(?:width|height|minWidth|minHeight|min-width|min-height)\s*:\s*(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  return lados.some((l) => Math.ceil(l / 2) === raio);
}

// --- O iPhone: as escalas fechadas (20/12, a fase 2 da auditoria de design) ----------
// Oito tamanhos de letra, os pesos 400/500 no texto corrido e 600/800 para destacar
// (600 no texto, 800 nos títulos), e os raios 6 · 8 · 12 · 18 · 24 · pílula, mais os
// círculos. O PC tem a sua escala (`desktop/tokens.web.ts`) e fica de fora.
const LETRA_DO_IPHONE = new Set([11, 12, 13, 15, 17, 22, 28, 32]);
const PESOS_DO_IPHONE = new Set(['400', '500', '600', '800']);
const RAIOS_DO_IPHONE = new Set([0, 6, 8, 12, 18, 24, 999]);
// Os espaços entre peças e as transparências do branco (28/12, a auditoria): eram 22 e 46
// valores, muitos a um ponto uns dos outros. Encaixaram no degrau de baixo (nos espaços, para
// nada deixar de caber) ou no mais perto (no branco).
const ESPACOS_DO_IPHONE = new Set([0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 32]);
const BRANCOS_DO_IPHONE = new Set([0, 0.05, 0.08, 0.1, 0.12, 0.14, 0.18, 0.22, 0.28, 0.35, 0.45, 0.55, 0.62, 0.72, 0.85, 0.92, 1]);
/** Ficheiros do iPhone que ficam de fora das escalas fechadas, e porquê. */
const FORA_DO_IPHONE: Record<string, string> = {
  'src/components/PlayerRoot.tsx': 'o leitor do iPhone não se mexe sem o João pedir',
  'src/components/PlayerRoot.estilos.tsx': 'o leitor do iPhone não se mexe sem o João pedir',
  'src/components/CapaFlutuante3D.tsx': 'o leitor', 'src/components/CapaAcrilico.tsx': 'o leitor', 'src/components/ArtworkLyricsCube.tsx': 'o leitor',
  'src/components/OcultacaoDaCapa.tsx': 'o leitor', 'src/components/DuasLuas.tsx': 'o leitor',
  'src/components/PlayerControlRow.tsx': 'o leitor', 'src/components/ProgressBar.tsx': 'o leitor',
  'src/components/LetraSobACapa.tsx': 'o leitor', 'src/components/LyricsView.tsx': 'o leitor',
  'src/components/DiscoDeMetal.tsx': 'o leitor', 'src/components/BarraVelocidade.tsx': 'o leitor',
  'src/lib/aparencia.ts': 'os tamanhos da letra à escolha (pequena, média, grande): juntá-los apagava a escolha',
};
/** Um valor fora da escala que fica, por ficheiro, com o motivo. */
const VALORES_DE_FORA: Record<string, { letra?: number[]; raio?: number[]; espaco?: number[]; branco?: number[]; motivo: string }> = {
  // A letra abaixo de 11: as mesmas exceções do `test-letra-minima.ts`.
  'src/components/BotaoDasMensagens.tsx': { letra: [10], motivo: 'o número no emblema das mensagens' },
  'src/screens/ListeningStatsScreen.tsx': { letra: [8], motivo: 'a escala do gráfico' },
  'src/screens/SearchScreen.tsx': { raio: [26], motivo: 'a capa redonda de um artista (52)' },
  // A letra de cartaz, acima da escala.
  'src/components/ProfileHero.tsx': { letra: [10, 42], motivo: 'o número no emblema do perfil; o nome no cabeçalho' },
  'src/components/SeccoesDoArtista.tsx': { letra: [58, 40], motivo: 'o nome do artista no cabeçalho' },
  'src/components/PaginasDoResumo.tsx': { letra: [44], motivo: 'o número grande de uma página do Your 2026' },
  'src/components/DiscoDoAno.tsx': { letra: [36], motivo: 'o "26" gravado no disco de metal' },
  'src/screens/RetrospetivaScreen.tsx': { letra: [48, 8], motivo: 'o número grande do ano; os meses do gráfico' },
  'src/screens/VocesOsDoisScreen.tsx': { letra: [64], motivo: 'a percentagem em cartaz' },
  // Círculos com o lado noutro estilo.
  'src/components/AntesDeEscrever.tsx': { raio: [48], motivo: 'a capa redonda de um artista (96)' },
  'src/components/ChatAmigo.tsx': { raio: [20], motivo: 'o anel à volta da cara' },
  'src/components/FolhaDaGaveta.tsx': { raio: [20], motivo: 'a miniatura redonda de um artista' },
  'src/components/PessoasDaPlaylist.tsx': { raio: [13], motivo: 'a cara redonda' },
  // Barras e miniaturas pequenas, em que o 6 as fazia quase redondas.
  'src/components/FolhaDoAmigo.tsx': { raio: [2], motivo: 'o enchimento da barra de 4' },
  'src/components/ModoCarro.tsx': { raio: [4], motivo: 'o enchimento da barra de 8' },
  'src/components/BordaDaGaveta.tsx': { raio: [3.5], motivo: 'a pega da gaveta (15 por 18)' },
  'src/components/SocialOverview.tsx': { raio: [3], motivo: 'a capa de 16' },
  'src/components/BarrasDaFaixa.tsx': { espaco: [3], motivo: 'o desenho das três barras' },
  'src/components/LeitorDoOutroAparelho.tsx': { espaco: [44], motivo: 'os três botões do leitor, como no leitor' },
  'src/screens/DescobrirScreen.tsx': { espaco: [34], motivo: 'as abas do Discover, a T1 que o João escolheu (9/12)' },
  'src/components/PalavrasDaLetra.tsx': { branco: [0.4], motivo: 'a letra do leitor' },
  'src/lib/metal.ts': { branco: [0.42, 0.46, 0.34, 0.13, 0.07], motivo: 'o desenho do metal (`scripts/gerar-metal.mjs`)' },
  'src/screens/PersonalizarScreen.tsx': { raio: [4, 1.5, 26], espaco: [1, 3, 18, 22], branco: [0.2, 0.94, 0.26, 0.78], motivo: 'a pré-visualização da app em miniatura' },
};
const doIphone = (f: string) => !/\.web\.tsx?$/.test(f) && !f.startsWith('src/desktop/') && !(f in FORA_DO_IPHONE);

const errados: string[] = [];
for (const f of ficheiros('src')) {
  if (f in EXCECOES) continue;
  const texto = semComentarios(readFileSync(f, 'utf8').replace(/\r\n/g, '\n'));
  const linha = (i: number) => texto.slice(0, i).split('\n').length;
  for (const m of texto.matchAll(/(?:fontSize\s*:\s*|font-size\s*:\s*)(\d+\.5)\b/g)) {
    errados.push(`${f}:${linha(m.index!)}  letra ${m[1]} (fora da escala)`);
  }
  for (const m of texto.matchAll(/(?:borderRadius\s*:\s*|border-radius\s*:\s*)(\d+(?:\.\d+)?)(?:px)?\b/g)) {
    const r = Number(m[1]);
    // No iPhone vale a lista fechada de baixo (o 6 entrou na escala dele a 20/12).
    if (doIphone(f)) continue;
    if (!RAIOS_SOLTOS.has(r) || eRedondo(blocoEm(texto, m.index!), r)) continue;
    errados.push(`${f}:${linha(m.index!)}  raio ${r} (fora da escala)`);
  }
}

// O iPhone: a lista fechada.
for (const f of ficheiros('src').filter(doIphone)) {
  const texto = semComentarios(readFileSync(f, 'utf8').replace(/\r\n/g, '\n'));
  const linha = (i: number) => texto.slice(0, i).split('\n').length;
  const fora = VALORES_DE_FORA[f];
  for (const m of texto.matchAll(/fontSize\s*:\s*(\d+(?:\.\d+)?)\b/g)) {
    const v = Number(m[1]);
    if (!LETRA_DO_IPHONE.has(v) && !fora?.letra?.includes(v)) errados.push(`${f}:${linha(m.index!)}  letra ${v} (fora da escala do iPhone)`);
  }
  for (const m of texto.matchAll(/fontWeight\s*:\s*'(\d+)'/g)) {
    if (!PESOS_DO_IPHONE.has(m[1]!)) errados.push(`${f}:${linha(m.index!)}  peso ${m[1]} (600 no texto, 800 nos títulos)`);
  }
  for (const m of texto.matchAll(/border(?:TopLeft|TopRight|BottomLeft|BottomRight|Top|Bottom|Left|Right)?Radius\s*:\s*(\d+(?:\.\d+)?)\b/g)) {
    const r = Number(m[1]);
    if (RAIOS_DO_IPHONE.has(r) || fora?.raio?.includes(r)) continue;
    // Um círculo ou uma pílula: o raio chega a metade de um lado (do próprio estilo:
    // o `height` de um `shadowOffset` lá dentro não conta).
    const proprio = blocoEm(texto, m.index!).slice(1, -1).replace(/\{[^{}]*\}/g, '');
    const lados = [...proprio.matchAll(/(?:^|[^a-zA-Z])(?:width|height|minWidth|minHeight|size)\s*:\s*(\d+(?:\.\d+)?)/g)].map((x) => Number(x[1]));
    if (lados.some((l) => l > 0 && r >= l / 2 - 0.5)) continue;
    errados.push(`${f}:${linha(m.index!)}  raio ${r} (fora da escala do iPhone)`);
  }
  // A história do ano é uma página à parte, com o desenho dela.
  if (f.startsWith('src/wrapped/')) continue;
  for (const m of texto.matchAll(/\b(?:gap|rowGap|columnGap)\s*:\s*(\d+(?:\.\d+)?)\b/g)) {
    const v = Number(m[1]);
    if (!ESPACOS_DO_IPHONE.has(v) && !fora?.espaco?.includes(v)) errados.push(`${f}:${linha(m.index!)}  espaço ${v} (fora da escala do iPhone)`);
  }
  for (const m of texto.matchAll(/rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*([\d.]+)\s*\)/g)) {
    const v = Number(m[1]);
    if (!BRANCOS_DO_IPHONE.has(v) && !fora?.branco?.includes(v)) errados.push(`${f}:${linha(m.index!)}  branco a ${v} (fora da escala do iPhone)`);
  }
}

if (errados.length) {
  console.error(`  FALHOU - valores fora das escalas (TIPO/RAIO no PC, type/radii no iPhone):\n    ${errados.join('\n    ')}`);
  process.exit(1);
}
console.log(`  ok - letra e raios nas escalas, fora dos círculos e das ${Object.keys(EXCECOES).length} exceções; no iPhone, as escalas fechadas (${Object.keys(VALORES_DE_FORA).length} valores nomeados)`);
