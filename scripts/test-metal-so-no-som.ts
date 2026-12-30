/**
 * O metal só para o que faz som (20/12, a fase 7 da auditoria de design do iPhone,
 * docs/auditoria-design-iphone-maquete.html, "Botões e controlos").
 *
 * Tudo o que põe música a tocar (o play, o shuffle de uma vez, o Mix, o "Play here")
 * é de metal escovado e tem o detente háptico: um toque leve ao premir e um clique
 * ao largar. O resto não é de metal. O branco cheio fica para entrar na conta e
 * para pouco mais, com nome.
 *
 * Este teste falha se:
 *  - um ecrã novo do iPhone usar o metal sem dizer que som faz (METAL);
 *  - um play ou uma pílula de metal tiver um rótulo que não toca nada;
 *  - um botão de metal perder o detente;
 *  - aparecer um branco cheio novo (BRANCOS).
 *
 * Lê os ficheiros como TEXTO. Correr: node --experimental-strip-types scripts/test-metal-so-no-som.ts
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok    ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
function ficheiros(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const f = join(pasta, n).replace(/\\/g, '/');
    return statSync(f).isDirectory() ? ficheiros(f) : /\.tsx?$/.test(f) ? [f] : [];
  });
}
const doIphone = (f: string) => !/\.web\.tsx?$/.test(f) && !f.startsWith('src/desktop/');
const semComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
  .replace(/(^|[\s;{}(,])\/\/.*$/gm, '$1').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

/** Quem usa o metal no iPhone, e que som faz. */
const METAL: Record<string, string> = {
  'src/components/PlayDeMetal.tsx': 'o disco e a pílula de metal',
  'src/components/PlayerRoot.tsx': 'o play do leitor (não se mexe sem o João pedir)',
  'src/components/PecaDaGaveta.tsx': 'o play/pausa da peça da música',
  'src/components/YtPlaylistRecommendationSheet.tsx': 'tocar a playlist ou o álbum',
  'src/screens/LibraryGroupScreen.tsx': 'tocar o álbum da biblioteca',
  'src/components/ChatAmigo.tsx': 'tocar uma música da conversa',
  'src/components/FolhaDoReconhecimento.tsx': 'tocar a música reconhecida',
  // 29/12, o João: "há sítios que ainda não têm o botão metálico ... procura mesmo todos os sítios".
  'src/components/HandoffBanner.tsx': 'o "Continue here"',
  'src/components/FolhaDoAmigo.tsx': 'tocar a música do amigo',
  'src/components/FolhaSobreAMusica.tsx': 'tocar a partir do refrão',
  'src/components/LinhaDoEpisodio.tsx': 'tocar um episódio',
  'src/components/PodcastsDaBiblioteca.tsx': 'continuar um episódio',
  'src/components/PesquisaNaLinha.tsx': 'ouvir um resultado antes de o escolher',
  'src/components/MusicasDaConversa.tsx': 'o "Play all" de uma conversa',
  'src/components/ModoCarro.tsx': 'o play/pausa do modo carro',
  'src/components/PaginasDoResumo.tsx': 'o "Play your top 5" do resumo do mês',
  'src/screens/VocesOsDoisScreen.tsx': 'tocar a mistura dos dois',
  'src/screens/LibraryCheckScreen.tsx': 'ouvir a cópia antes de a aceitar',
  'src/components/LeitorDoOutroAparelho.tsx': 'o play/pausa do outro aparelho e o "Play here"',
  'src/components/MelhorResultado.tsx': 'tocar o melhor resultado da pesquisa',
  'src/components/MusicasDoArtistaSheet.tsx': 'tocar e baralhar todas as músicas do artista',
  'src/components/OutroAparelho.tsx': 'o play/pausa do outro aparelho',
  'src/components/SeccoesDoArtista.tsx': 'tocar o artista',
  'src/components/SedaDoPerfil.tsx': 'a música do momento e a que o amigo ouve, no iPhone',
  'src/components/SocialProfileView.tsx': 'tocar o que o amigo ouve e a música do momento',
  'src/components/UltimoEpisodio.tsx': 'tocar o último episódio',
  'src/screens/AlbumScreen.tsx': 'tocar e baralhar o álbum',
  'src/screens/DescobrirScreen.tsx': 'o "Play song"',
  'src/screens/DownloadsScreen.tsx': 'tocar e baralhar o que está no telemóvel',
  'src/screens/PersonalizarScreen.tsx': 'a prévia do "Play button" no Customise',
  'src/screens/PlaylistDetailScreen.tsx': 'tocar a playlist',
  'src/screens/PodcastScreen.tsx': 'tocar o último episódio',
  'src/screens/PrateleiraScreen.tsx': 'tocar a prateleira',
  'src/components/ArtistaNaPesquisa.tsx': 'o Mix do artista no topo da pesquisa',
  'src/screens/SongsScreen.tsx': 'tocar as Liked Songs',
  // 22/12: o "26" de metal que o João escolheu para o perfil (`docs/your-2026-perfil-maquete.html`).
  'src/components/DiscoDoAno.tsx': 'abrir a story do ano (exceção pedida pelo João)',
  'src/components/BotaoDaHistoria.tsx': 'abrir a story do ano: era o último metal de antes (22/12, o João)',
  // 22/12: o João pediu o "Support Duotone" com "botao metalico" (`docs/apoiar-janela-maquete.html`).
  // 23/12: "Estes botões do chat ainda não estão metálicos, faz do género do botão metálico do play" (o João).
  'src/components/EnviarDeMetal.tsx': 'enviar numa conversa e o + do campo (exceção pedida pelo João)',
  'src/components/JanelaDoApoio.tsx': 'abrir a página das doações (exceção pedida pelo João)',
};
/** Rótulos que tocam: um play, um shuffle, um Mix, uma pausa, um "Play here" (e o
 * `acaoDoEpisodio`, que só dá Play, Resume ou Pause). */
const RE_SOM = /^`?(Play|Shuffle|Pause|Resume|Mix|Listen|Continue here)\b|Mix`?$|^`\$\{acaoDoEpisodio\(/;
const ROTULOS_DE_FORA = new Set(['`Watch your ${ano}`']);

const IMPORTA_METAL = /from '(?:\.\.\/components|\.)\/(?:PlayDeMetal|DiscoDeMetal)'/;
const doApp = ficheiros('src').filter(doIphone);

caso('o metal só onde se diz que som faz', () => {
  const sem = doApp.filter((f) => IMPORTA_METAL.test(ler(f)) && !(f in METAL));
  assert.deepEqual(sem, [], 'um ecrã novo com metal: se toca música, entra na lista METAL com o que toca; se não, fica sem metal');
  const mortos = Object.keys(METAL).filter((f) => !doApp.includes(f) || !IMPORTA_METAL.test(ler(f)) && f !== 'src/components/PlayDeMetal.tsx');
  assert.deepEqual(mortos, [], 'a lista tem ficheiros que já não usam o metal');
});

caso('cada play e cada pílula de metal tocam alguma coisa', () => {
  const errados: string[] = [];
  for (const f of doApp) {
    const texto = semComentarios(ler(f));
    for (const m of texto.matchAll(/<(PlayDeMetal|PilulaDeMetal)\b([\s\S]*?)\/>/g)) {
      const atributos = m[2]!;
      const rotulo = /\blabel=\{?(`[^`]*`|"[^"]*"|[\w.]+)\}?/.exec(atributos)?.[1] ?? /\brotulo=\{?(`[^`]*`|"[^"]*")\}?/.exec(atributos)?.[1];
      if (!rotulo) { errados.push(`${f}: ${m[1]} sem rótulo`); continue; }
      const limpo = rotulo.replace(/^"|"$/g, '');
      if (ROTULOS_DE_FORA.has(limpo) || /^[\w.]+$/.test(limpo) && !/^["`]/.test(rotulo)) continue; // passado por prop
      if (!RE_SOM.test(limpo)) errados.push(`${f}: ${m[1]} "${limpo}"`);
    }
  }
  assert.deepEqual(errados, []);
});

caso('o acaoDoEpisodio só diz o que toca', () => {
  assert.match(ler('src/lib/listaDeEpisodios.ts'), /export function acaoDoEpisodio\([^)]*\): 'Pause' \| 'Resume' \| 'Play' \{/);
});

caso('o detente: um toque leve ao premir e um clique ao largar', () => {
  const h = ler('src/lib/haptics.ts');
  assert.match(h, /export const detente = \{\n\s+onPressIn: \(\): void => hapticImpact\(Haptics\.ImpactFeedbackStyle\.Light\),\n\s+onPressOut: \(\): void => hapticSelection\(\),/);
  const p = ler('src/components/PlayDeMetal.tsx');
  assert.equal(p.match(/\{\.\.\.detente\}/g)?.length, 2, 'o PlayDeMetal e a PilulaDeMetal');
});

caso('os plays desenhados dentro de um toque maior também têm o detente', () => {
  for (const [f, n] of [
    ['src/components/ChatAmigo.tsx', 1], ['src/components/SocialProfileView.tsx', 2],
    ['src/screens/DescobrirScreen.tsx', 1], ['src/components/LeitorDoOutroAparelho.tsx', 1],
  ] as const) {
    assert.equal(ler(f).match(/\{\.\.\.detente\}/g)?.length, n, f);
  }
  assert.match(ler('src/components/OutroAparelho.tsx'), /\{\.\.\.\(principal \? detente : \{\}\)\}/);
});

caso('sem clique a dobrar: o que o detente já faz sai do onPress', () => {
  assert.doesNotMatch(ler('src/screens/DownloadsScreen.tsx'), /const tocarTudo = \(baralhar: boolean\) => \{\n\s+if \(!tocaveis\.length\) return;\n\s+hapticSelection\(\);/);
  assert.doesNotMatch(ler('src/screens/AlbumScreen.tsx'), /const tocar = \(aleatorio: boolean\) => \{\n\s+if \(!faixas\?\.length\) return;\n\s+hapticSelection\(\);/);
  assert.doesNotMatch(ler('src/components/LeitorDoOutroAparelho.tsx'), /onPress=\{\(\) => \{ hapticSelection\(\); alternar\(\); \}\}/);
});

/**
 * Os brancos cheios (um botão com fundo branco) que ficam, e porquê. A regra da
 * auditoria é que o branco é para entrar na conta; os dois do Send esperam pelo João.
 */
const BRANCOS: Record<string, string> = {
  'src/screens/AuthScreen.tsx': 'entrar na conta (Sign in)',
  'src/components/RecuperarPassword.tsx': 'entrar na conta',
  'src/components/Equalizador.tsx': 'o preset escolhido (um estado, não um botão)',
  'src/components/ShareFriendSheet.tsx': 'o Send, com o visto de 8/12 (❓ o João: tinta ou fica)',
};
function blocoEm(texto: string, i: number): string {
  let a = i, b = i, prof = 0;
  for (; a > 0; a--) { const c = texto[a]; if (c === '}') prof++; else if (c === '{') { if (prof === 0) break; prof--; } }
  for (prof = 0; b < texto.length; b++) { const c = texto[b]; if (c === '{') prof++; else if (c === '}') { if (prof === 0) break; prof--; } }
  return texto.slice(a, b + 1);
}
caso('o branco cheio só nos sítios com nome', () => {
  const PLAYER = /src\/components\/(PlayerRoot(\.estilos)?|PlayerControlRow|MiniPlayer|DiscoDeMetal|PlayDeMetal)\.tsx$/;
  const achados: string[] = [];
  for (const f of doApp.filter((x) => x.endsWith('.tsx') && !PLAYER.test(x))) {
    const texto = semComentarios(ler(f));
    for (const m of texto.matchAll(/backgroundColor\s*:\s*(?:colors\.text|'#fff'|'#FFF'|'#ffffff'|'#FFFFFF')\b/g)) {
      const b = blocoEm(texto, m.index!);
      const botao = /paddingHorizontal|minHeight|height\s*:\s*(?:3[2-9]|[4-5]\d)\b/.test(b) && !/(?:height|width)\s*:\s*[1-9]\b/.test(b);
      if (botao && !(f in BRANCOS)) achados.push(`${f}:${texto.slice(0, m.index!).split('\n').length}`);
    }
  }
  assert.deepEqual(achados, [], 'um branco cheio novo: se põe música a tocar, é metal (PilulaDeMetal); se não, é tinta');
});

/**
 * E ao contrário (29/12): um play que não é de metal, no iPhone ou no PC. Contam-se os que
 * ficam, com o motivo; um play novo sem metal faz falhar.
 */
const SEM_METAL: Record<string, [quantos: number, motivo: string]> = {
  'src/components/PlayerRoot.tsx': [2, 'o leitor e o mini: seguem o "Play button" do Customise (não se mexem sem o João pedir)'],
  'src/components/LeitorDoOutroAparelho.tsx': [1, 'está dentro do NoMetal, como o do leitor'],
  'src/components/ChatAmigo.tsx': [1, 'um sinal num cartão que não toca'],
  'src/components/ModoCarro.tsx': [1, 'o Botao desenha o principal com o DiscoDePlay'],
  'src/components/MusicasDaConversa.tsx': [1, 'a AcaoDaConversa troca-o pelo DiscoDePlay'],
  'src/desktop/paginas/DescobrirPage.web.tsx': [1, 'em cima da pílula de metal do "Play song"'],
  'src/screens/DescobrirScreen.tsx': [1, 'em cima do metal do "Play song"'],
  'src/screens/PersonalizarScreen.tsx': [1, 'a prévia, dentro do NoMetal'],
};
caso('nenhum play sem metal, no iPhone nem no PC', () => {
  const DE_METAL = /^(PlayDeMetal|PilulaDeMetal|DiscoDePlay|DiscoParado)$/;
  const achados: Record<string, number> = {};
  for (const f of ficheiros('src').filter((x) => x.endsWith('.tsx') && !/\/PlayDeMetal(\.web)?\.tsx$/.test(x))) {
    for (const m of semComentarios(ler(f)).matchAll(/<([A-Za-z]\w*)(?=\s)((?:(?!<[A-Za-z/]|\/>)[\s\S])*?)\b(?:name|icon|icone)=(?:"play"|\{[^{}]*'play'[^{}]*\})/g)) {
      if (!DE_METAL.test(m[1]!)) achados[f] = (achados[f] ?? 0) + 1;
    }
  }
  assert.deepEqual(achados, Object.fromEntries(Object.entries(SEM_METAL).map(([f, [n]]) => [f, n])),
    'um play sem metal: usa o PlayDeMetal, a PilulaDeMetal ou o DiscoDePlay (numa lista do PC, o DiscoParado)');
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
