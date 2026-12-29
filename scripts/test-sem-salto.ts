// O que aparece e some com o ecrã aberto entra e sai suave, e não aos saltos (8/12, o
// João: "quando aparece uma caixa ou uma linha ou qualquer coisa, deve ser de maneira
// smooth e não um snap"). A peça: components/Revelar.tsx (iPhone) e desktop/Revelar.web.tsx (PC).
//
// Correr: node --experimental-strip-types scripts/test-sem-salto.ts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok  ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}

console.log('a peça');
caso('iPhone: o commit em que muda vem com o configureNext (acende, apaga, o resto desliza)', () => {
  const r = ler('src/components/Revelar.tsx');
  assert.match(r, /create: \{ type: LayoutAnimation\.Types\.easeOut, property: LayoutAnimation\.Properties\.opacity \}/);
  assert.match(r, /update: \{ type: LayoutAnimation\.Types\.easeOut \}/);
  assert.match(r, /delete: \{ type: LayoutAnimation\.Types\.easeOut, property: LayoutAnimation\.Properties\.opacity \}/);
  assert.match(r, /pedirFluidez\(REVELAR_MS \+ 150\);\n\s+LayoutAnimation\.configureNext\(ABRIR_E_FECHAR\);/, 'a 120 Hz');
  // No desenho em que muda (um efeito chega tarde), só sem Reduce Motion, e contra o que chegou ao ecrã.
  assert.match(r, /if \(antes\.current !== estado && !reduzido\) animarOProximoDesenho\(\);/);
  assert.match(r, /useLayoutEffect\(\(\) => \{ antes\.current = estado; \}, \[estado\]\);/);
});
caso('PC: o par web é o Revelar da casca, e o hook não faz nada', () => {
  const w = ler('src/components/Revelar.web.tsx');
  assert.match(w, /export \{ Revelar \} from '\.\.\/desktop\/Revelar\.web';/);
  assert.match(w, /export function useSemSalto\(_estado: boolean \| string \| number\): void \{\}/);
  const css = ler('src/desktop/casca.web.tsx');
  assert.match(css, /\[data-dt~="revelar"\]\[data-dt~="a-entrar"\]\{ animation: dt-revelar/);
  assert.match(css, /\[data-dt~="revelar"\]\[data-dt~="a-sair"\]\{ animation: dt-revelar/);
});

console.log('\no iPhone');
const IPHONE: Record<string, RegExp> = {
  AmigosNaHome: /useSemSalto\(haAmigos\);\n\s+if \(!haAmigos\) return null;/,
  AmigosAOuvir: /useSemSalto\(!online\.length \? '' : comCapas \? 'capas' : 'caras'\);\n\s+if \(online\.length === 0\) return null;/,
  FaixaDaLeaderboard: /useSemSalto\(!!resumo\);\n\s+if \(!resumo\) return null;/,
  FaixaSemRede: /useSemSalto\(offline && comSessao\);\n\s+if \(!offline \|\| !comSessao\) return null;/,
  FeitoParaHoje: /useSemSalto\(!!\(temDia \|\| temDescobrir \|\| osLancamentos\.length > 0\)\);\n\s+if \(!temDia/,
  NovosLancamentos: /useSemSalto\(itens\.length > 0\);\n\s+if \(!itens\.length\) return null;/,
  MusicasDaConversa: /useSemSalto\(carregadas >= MINIMO_PARA_A_BARRA\);/,
  PessoasDaPlaylist: /useSemSalto\(!!resumo\);\n\s+if \(!resumo\) return null;/,
  ArtistFavoritesSyncStatus: /useSemSalto\(estado === 'error' \|\| estado === 'pending'\);/,
  OuvirAgora: /useSemSalto\(comJam\.map\(\(a\) => a\.friendId\)\.join\(\)\);/,
  BarraDeSeguir: /useSemSalto\(!!seguindo \|\| \(!!aviso && !compacta\)\);\n\s+if \(!seguindo\) \{/,
  BarraDaSessao: /useSemSalto\(sessao \? !soAvisos \|\| !!aviso : !!acabouSemAviso\);\n\s+if \(!sessao\) \{/,
  ProgressoDaImportacao: /useSemSalto\(!!imp && !haAvisoSocial\);/,
  AvisoDaReproducao: /useSemSalto\(!!visivel\);\n\s+if \(!visivel\) return null;/,
  NotificationBanner: /useSemSalto\(!!item\);\n\s+if \(!item\) return null;/,
  HandoffBanner: /useSemSalto\(!!session && !!aviso && !expanded\);/,
  EscolherIconeDaApp: /useSemSalto\(!!iconeNativo && !!estado\?\.pode\);/,
  VersoesDaApp: /useSemSalto\(!!versoes\?\.length\);/,
  FundoDaMusica: /useSemSalto\(ligado\);\n\s+if \(!ligado\) return null;/,
};
caso('os blocos que chegam com a rede ou com o estado pedem o desenho suave', () => {
  for (const [nome, re] of Object.entries(IPHONE)) {
    const c = ler(`src/components/${nome}.tsx`);
    assert.match(c, re, nome);
    assert.match(c, /import \{ useSemSalto \} from '\.\/Revelar';/, `${nome}: o import`);
  }
});
caso('a Home: as prateleiras que chegam, saem vazias ou trocam o esqueleto pelas capas', () => {
  const h = ler('src/screens/SearchScreen.tsx');
  assert.match(h, /const desenhoDasPrateleiras = \[\n\s+recs\.estado,/);
  assert.match(h, /useSemSalto\(desenhoDasPrateleiras\);/);
});
caso('o Social: uma conversa nova ou quem sobe desliza, mas não a escrever na pesquisa', () => {
  assert.match(ler('src/components/SocialOverview.tsx'), /useSemSalto\(query \? 'pesquisa' : \[/);
});

// Quem se esconde com um `return null` e não pede o desenho suave tem de dizer porquê.
const EXCECOES: Record<string, string> = {
  Abertura: 'a abertura do arranque anima-se sozinha',
  AvisoDeRemocao: 'o aviso sobe e desce sozinho',
  BarraDasEscolhidas: 'sobe e desce sozinha, e só se desmonta depois de sair',
  BarreiraDeErros: 'só aparece num erro',
  BoasVindas: 'um ecrã por cima, com a entrada dele',
  BordaDaGaveta: 'a gaveta mede-se e anima-se sozinha',
  Gaveta: 'a gaveta mede-se e anima-se sozinha',
  OuvemComigo: 'o leitor pede o desenho suave (useSemSalto(haQuemOuveComigo)) e só monta o botão com alguém',
  PrateleirasDaHome: 'a Home pede o desenho suave por todas (useSemSalto(desenhoDasPrateleiras))',
  PecaDaGaveta: 'a gaveta mede-se e anima-se sozinha',
  BotaoDoRefrao: 'vem com a faixa, não chega depois',
  CamadaDaOrbita: 'os voos são a animação',
  CamadaDoQuadrado: 'os voos são a animação',
  PaginaDoQuadrado: 'os voos são a animação',
  VoltaADeslizar: 'os voos são a animação',
  CartaoDaMisturaDoDia: 'sem uso desde a Home A',
  DesfocadoQueEntra: 'anima-se sozinho',
  DuasLuas: 'anima-se sozinha',
  PassagemDaHistoria: 'anima-se sozinha',
  HistoriaDoAno: 'anima-se sozinha',
  PaginasDoResumo: 'anima-se sozinho',
  ResumoDoMes: 'a story entra sozinha',
  Equalizador: 'espera pela largura, sem lugar a abrir',
  PanoDoPerfil: 'sem o módulo não existe; com ele, o pano desenrola-se sozinho e o conteúdo entra a subir',
  PanoDoCartao: 'sem o módulo não existe; com ele, o nativo acende o tecido',
  PanoDaPagina: 'sem o módulo não existe; com ele, o tecido desenrola-se sozinho',
  SedaDaApp: 'sem o módulo não existe; com ele, a seda acende sozinha por trás',
  ProgressBar: 'espera pela onda, sem lugar a abrir',
  SeccoesDoArtista: 'espera pela medida, sem lugar a abrir',
  EscolherMusicaDoPerfil: 'uma página por cima do editor, com a entrada e a saída dela',
  FolhaDoAmigo: 'dentro de uma folha que abre a deslizar',
  ShareFriendSheet: 'dentro de uma folha que abre a deslizar',
  UpdateSheet: 'dentro de uma folha que abre a deslizar',
  ModoCarro: 'um ecrã por cima, com a entrada dele',
  ImportarDaContaDoSpotify: 'fixo (só no iPhone)',
  LetraSobACapa: 'o leitor do iPhone, que não se mexe sem o João pedir',
  YouTubePlayerView: 'o leitor do iPhone, que não se mexe sem o João pedir',
  OutroAparelho: 'entra com a mola dele',
  Screen: 'peça interna do ecrã',
};
caso('quem se esconde sem o desenho suave está nas exceções, com o motivo', () => {
  const pasta = new URL('../src/components/', import.meta.url);
  const sem: string[] = [];
  for (const f of readdirSync(pasta)) {
    if (!f.endsWith('.tsx') || f.endsWith('.web.tsx')) continue;
    const c = readFileSync(new URL(f, pasta), 'utf8');
    if (!/^\s*if \(.*\) return null;/m.test(c) || /useSemSalto\(|<Revelar /.test(c)) continue;
    const nome = f.replace(/\.tsx$/, '');
    if (!EXCECOES[nome]) sem.push(nome);
  }
  assert.deepEqual(sem, [], `aparecem aos saltos (useSemSalto, ou uma exceção com motivo): ${sem.join(', ')}`);
});

console.log('\no PC');
caso('as prateleiras abrem e fecham o lugar (o Revelar por fora)', () => {
  const ui = ler('src/desktop/ui.web.tsx');
  assert.match(ui, /export function Shelf\(props: React\.ComponentProps<typeof ShelfDentro>\) \{\n\s+return <Revelar aberto=\{props\.tracks\.length > 0\}>/);
  assert.match(ui, /export function ShelfDeLancamentos\(props: React\.ComponentProps<typeof ShelfDeLancamentosDentro>\) \{\n\s+return <Revelar aberto=\{props\.itens\.length > 0\}>/);
  // As secções da Home com vida (10/12): cada uma abre o lugar quando chega.
  const seccoes = ler('src/desktop/SeccoesDaHome.web.tsx');
  assert.match(seccoes, /return <Revelar aberto=\{misturas\.length > 0\}>/);
  assert.match(seccoes, /return <Revelar aberto=\{faixas\.length > 0\}>/);
  assert.match(seccoes, /return <Revelar aberto=\{albuns\.length >= 2\}>/);
  assert.match(seccoes, /return <Revelar aberto=\{artistas\.length >= 4\}>/);
});
caso('o Made for you today, o Jump back in, as sugestões e a importação', () => {
  assert.match(ler('src/desktop/PalcoDaHome.web.tsx'), /return <Revelar aberto=\{cartoes\.length > 0\}>/);
  assert.match(ler('src/desktop/VoltarAOuvir.web.tsx'), /<Revelar aberto=\{visiveis\.length >= 2\}>/);
  assert.match(ler('src/desktop/SugestoesDaPlaylist.web.tsx'), /return <Revelar aberto=\{sugestoes\.length > 0\}>/);
  assert.match(ler('src/desktop/ProgressoDaImportacao.web.tsx'), /return <Revelar aberto=\{!!imp\}>\{\(\) => <CartaoDaImportacao imp=\{imp!\} lista=\{lista\} \/>\}<\/Revelar>;/);
});
caso('a Home: as recomendações abrem e o "Preparing…" fecha ao mesmo tempo', () => {
  const b = ler('src/desktop/paginas/BibliotecaPages.web.tsx');
  assert.match(b, /<Revelar aberto=\{temRecomendacoes\(recs\)\}>\{\(\) => <>/);
  assert.match(b, /<Revelar aberto=\{!temRecomendacoes\(recs\) && !misturaDoDiaFaixas\.length\}>\{\(\) => <Empty/);
});
caso('os amigos da lateral', () => {
  assert.match(ler('src/desktop/AmigosNaLateral.web.tsx'), /const \{ montado, aSair \} = useSaida\(temAlguem, SAIR_MS\);/);
});

console.log(falhas ? `\n${falhas} falharam` : '\ntudo bem');
process.exit(falhas ? 1 : 0);
