/**
 * O look da maquete que a 5.5.0 deixou de fora (30/10, o João: "a app está
 * basicamente igual a antes"): a entrada por blocos, o play que sobe nos
 * cartões e os cartões de mistura a cores. Lê o código como TEXTO.
 *
 * Correr: node --experimental-strip-types scripts/test-look-do-pc.ts
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
// Os finais de linha do Windows (o CI faz checkout com CRLF): tudo em LF.
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const UI = ler('src/desktop/ui.web.tsx');
const CASCA = ler('src/desktop/casca.web.tsx');
const BIBLIOTECA = ler('src/desktop/paginas/BibliotecaPages.web.tsx');
const RETRATOS = ler('src/desktop/RetratosDosArtistas.web.tsx');
const PALCO = ler('src/desktop/PalcoDaHome.web.tsx');
const SECCOES = ler('src/desktop/SeccoesDaHome.web.tsx');

console.log('\na entrada por blocos');
caso('as prateleiras e a primeira linha da Home (o "Made for you today" do Palco, 8/12) são blocos', () => {
  assert.equal((UI.match(/return <View \{\.\.\.marcar\('bloco'\)\} style=\{\{ marginBottom: ESP\.xxl \}\}>/g) ?? []).length, 3, 'as três prateleiras');
  assert.match(SECCOES, /return <View \{\.\.\.marcar\('bloco'\)\} style=\{\{ marginBottom: ESP\.xxl \}\}>/, 'e o carrossel das secções da Home com vida');
  assert.match(PALCO, /return <Revelar aberto=\{cartoes\.length > 0\}>\{\(\) => <View \{\.\.\.marcar\('bloco'\)\} style=\{\{ marginBottom: ESP\.xxl \}\}>\n\s+<Text accessibilityRole="header" style=\{estilos\.tituloDaSeccao\}>Made for you today<\/Text>/);
});
caso('cada bloco entra a subir e a acender, um a seguir ao outro (só opacidade e transform)', () => {
  assert.match(CASCA, /@keyframes dt-bloco\{ from\{ opacity: 0; transform: translateY\(16px\); \} to\{ opacity: 1; transform: none; \} \}/);
  assert.match(CASCA, /\[data-dt~="bloco"\]\{ animation: dt-bloco 640ms var\(--dt-curva\) both; \}/);
  assert.match(CASCA, /\[data-dt~="bloco"\]:nth-child\(2\)\{ animation-delay: 60ms; \}/);
  assert.match(CASCA, /\[data-dt~="bloco"\]:nth-child\(n\+7\)\{ animation-delay: 360ms; \}/);
});

console.log('\no play que sobe nos cartões');
caso('com o rato no cartão (ou o foco lá dentro) sobe e acende, em CSS', () => {
  assert.match(CASCA, /\[data-dt~="play-cartao"\]\{ opacity: 0; transform: translateY\(8px\) scale\(\.92\);/);
  assert.match(CASCA, /\[data-dt~="cartao"\]:hover \[data-dt~="play-cartao"\], \[data-dt~="cartao"\]:focus-within \[data-dt~="play-cartao"\]\{ opacity: 1; transform: none; \}/);
});
caso('numa prateleira de músicas é só o convite (o cartão já toca); onde o cartão abre é um botão a sério', () => {
  assert.match(UI, /if \(!aoTocar\) return <View \{\.\.\.marcar\('play-cartao'\)\} pointerEvents="none" aria-hidden style=\{estilo\}>/);
  assert.match(UI, /onPointerDown=\{\(\(e: any\) => e\.stopPropagation\(\)\) as any\}\n\s+onPress=\{\(e: any\) => \{ e\?\.stopPropagation\?\.\(\); aoTocar\(\); \}\}/);
  assert.equal((UI.match(/<PlayDoCartao lado="esquerda" \/>/g) ?? []).length, 2, 'as duas formas da Shelf; à esquerda, porque a direita é do refrão');
});
caso('o artista da grelha toca as músicas dele da biblioteca, e a mistura da Home toca-se com a origem dela', () => {
  assert.match(BIBLIOTECA, /aoTocar=\{\(\) => tocarArtista\(nome, faixas\)\}>/);
  assert.match(RETRATOS, /\{aoTocar \? <PlayDoCartao aoTocar=\{aoTocar\} rotulo=\{`Play \$\{nome\}`\} \/> : null\}/);
  assert.match(BIBLIOTECA, /void leitor\.tocarLista\(\[\.\.\.m\.faixas\], leitor\.shuffle, leitor\.shuffleInteligente, \{ tipo: 'mistura', nome: m\.nome, id: m\.id \}\);/);
  assert.equal((BIBLIOTECA.match(/aoAbrir=\{abrirMistura\} aoTocar=\{tocarMistura\}/g) ?? []).length, (BIBLIOTECA.match(/<MisturasDaHome titulo=/g) ?? []).length, 'todas as secções de misturas');
});

console.log('\nas Liked Songs');
caso('o topo leva uma lavagem de violeta que se esbate para baixo, atrás do cabeçalho', () => {
  assert.match(BIBLIOTECA, /<Page title="Liked Songs" eyebrow="Playlist" lavagem="rgba\(200,205,218,\.2\)" subtitle=\{resumo\}/);
  // A marca `lavagem` (9/11) desfaz-lhe as bordas: ver `test-janela-sem-barras.ts`.
  assert.match(UI, /\{lavagem \? <View \{\.\.\.marcar\('lavagem', 'fundo-da-pagina'\)\} pointerEvents="none" aria-hidden style=\{\[ui\.lavagem, \{ backgroundImage: `linear-gradient\(180deg, \$\{lavagem\}, rgba\(6,6,8,0\)\)` \} as any\]\} \/> : null\}/);
  assert.match(UI, /lavagem: \{ position: 'absolute', top: 0, left: 0, right: 0, height: 300 \}/);
});
caso('o cabeçalho de toda a página entra por blocos, como as prateleiras', () => {
  assert.match(UI, /<View \{\.\.\.marcar\('bloco'\)\} style=\{\[ui\.pageHeader, rolado && ui\.pageHeaderCurto\]\}>/);
});

console.log('\na Home com formas diferentes');
caso('a descoberta é um cartão do "Made for you today" (8/12, o Palco), e as prateleiras são carrosséis, não paredes de quadrados iguais', () => {
  assert.ok(!/<Shelf[^>]*titulo="Discover daily"/.test(BIBLIOTECA), 'a prateleira saiu: é um cartão da primeira linha');
  assert.match(ler('src/desktop/PalcoDaHome.web.tsx'), /nome="Discover daily" legenda=\{`\$\{descobrir\.length\} songs`\}\n\s+capas=\{\[\]\} capaPropria=\{<CapaDoDescobrirDoPc quantas=\{descobrir\.length\} lado=\{lado\} \/>\} aoTocar=\{\(\) => tocar\(descobrir, 'Discover daily'\)\}/);
  assert.match(UI, /\{capa \? capa\(t, ladoDoCarrossel\) : <Artwork track=\{t\} size=\{ladoDoCarrossel\} \/>\}/);
  assert.match(UI, /\[ui\.shelfCard, \{ width: ladoDoCarrossel \}, hovered && ui\.shelfCardHover, pressed && ui\.pressed\]/);
});
caso('as décadas são misturas M2 (uma capa com a risca do nome), como o Your mixes (10/12, a Home com vida)', () => {
  assert.match(BIBLIOTECA, /<MisturasDaHome titulo="Decades" nota="your music from that era" forma="mistura" misturas=\{decadas\}/);
  assert.ok(!/decada-nome|misturaDecada/.test(UI + CASCA), 'os números em contorno saíram');
});

console.log('\nas tabelas');
caso('o cabeçalho de nenhuma tabela leva a faixa escura nem fica preso (com a cor na janela via-se como um bloco preto)', () => {
  assert.match(UI, /tableHeaderPlain: \{ paddingHorizontal: ESP\.sm, borderTopWidth: 1, borderTopColor: COR\.linhaSuave, backgroundColor: 'transparent' \}/);
  assert.ok(!/cabecalhoSolto|tableHeaderSolto/.test(UI + BIBLIOTECA), 'a opção só da página do artista saiu: é assim em toda a app');
  assert.ok(!/rgba\(12,12,16,0\.96\)/.test(UI));
});

console.log('\no Now Playing (a fila como cartão)');
const NP = ler('src/desktop/paginas/NowPlayingPage.web.tsx');
const ESTILOS = ler('src/desktop/estilos.web.ts');
caso('a fila é um cartão redondo de vidro, com uma borda fina (como na maquete)', () => {
  assert.match(ESTILOS, /npFila: \{ flex: 1, minWidth: 300, minHeight: 0, borderRadius: 22, borderWidth: 1, borderColor: COR\.linhaSuave,/);
  assert.match(ESTILOS, /backgroundColor: 'rgba\(8,8,12,\.5\)', paddingHorizontal: ESP\.lg, paddingTop: ESP\.md, overflow: 'hidden'/);
});
caso('o Up next é só a fila: sem a linha da que toca, que repetia a barra de baixo (27/11, a opção A)', () => {
  const fila = ler('src/desktop/FilaDoLeitor.web.tsx');
  assert.match(NP, /\{abaDaFila === 'fila' \? <>[\s\S]{0,700}<RotuloDasProximas fila=\{fila\} \/>\n\s+\{linhas\}/, 'a fila começa nas próximas');
  assert.doesNotMatch(NP, /<AgoraNaFila/, 'no Now Playing não há a linha');
  const painel = ler('src/desktop/PainelDoLeitor.web.tsx');
  assert.match(painel, /<FilaDoLeitor more=\{more\} notify=\{notify\} atual=\{track \? null : identidade\}/, 'no painel também não (sem nada a tocar, o vazio)');
  // A linha fica para a letra do painel (de que música é a letra).
  assert.match(fila, /<View style=\{styles\.npAgora\} accessibilityLabel=\{`Now playing: \$\{tituloDaFaixa\(track\)\}`\}/);
  assert.match(fila, /<View style=\{\[styles\.npFioFeito, \{ transform: \[\{ scaleX: fracao \}\] \}\]\} \/>/, 'o fio cresce no compositor');
  assert.doesNotMatch(ESTILOS, /npAtual:/, 'a barra cinzenta acesa saiu');
});
caso('o cartão tem três abas, "Up next", "Lyrics" e "About" (31/10), no mesmo sítio (a letra é a do painel do leitor)', () => {
  assert.match(NP, /const \[abaDaFila, setAbaDaFila\] = useState<AbaDoCartao>\('fila'\);/);
  assert.match(NP, /<CabecaDaFila fila=\{fila\} abas=\{\{ aba: abaDaFila, aoMudar: setAbaDaFila \}\} \/>/);
  assert.match(NP, /<LyricsView key=\{`\$\{track\.source\}:\$\{track\.sourceId\}`\} track=\{track\} visible \/>/);
  const fila = ler('src/desktop/FilaDoLeitor.web.tsx');
  assert.match(fila, /<AbaDaFila rotulo="Up next" ativa=\{aba === 'fila'\}/);
  assert.match(fila, /<AbaDaFila rotulo="Lyrics" ativa=\{aba === 'letra'\}/);
  assert.match(fila, /<AbaDaFila rotulo="About" ativa=\{aba === 'sobre'\}/);
  assert.match(fila, /style=\{\[styles\.npAba, ativa && ESTADO\.linhaEscolhida\]\}/, 'a linha de aço da aberta');
});
caso('"Next · 12 songs" e quanto falta; o painel e o ecrã estreito ficam sem abas', () => {
  const fila = ler('src/desktop/FilaDoLeitor.web.tsx');
  assert.match(fila, /const tempo = fila\.saida \? null : tempoDaFila\(fila\.upNext\.map\(\(e\) => e\.track\)\);/);
  assert.match(fila, /\{abas \? null : <RotuloDasProximas fila=\{fila\} direita=\{<AcoesDaFila fila=\{fila\} \/>\} \/>\}/);
  assert.match(NP, /const cabecaDaFila = <CabecaDaFila fila=\{fila\} \/>;/);
});
caso('só no ecrã largo (duas colunas): no estreito a fila fica como estava', () => {
  const estreito = NP.slice(NP.indexOf('<ScrollView style={{ flex: 1 }} contentContainerStyle={styles.npEstreito}'));
  assert.ok(!/AgoraNaFila/.test(estreito.slice(0, 400)));
});

console.log('\no cartão de mistura (10/12, a Home com vida: R2 e M2)');
caso('o rádio é o R2 (as caras no quadrado da cor) e as outras misturas o M2 (uma capa com a risca do nome)', () => {
  assert.match(SECCOES, /forma === 'radio'\n\s+\? <CapaDoRadioDoPc /);
  assert.match(SECCOES, /: <CapaDaMisturaDoPc capa=\{capa\} nome=\{m\.nome\} lado=\{LADO\} \/>/);
});
caso('abre no clique e toca no play; o botão direito e o cartão levantado com o menu ficam como estavam', () => {
  assert.match(SECCOES, /onPress=\{\(\) => \{ if \(!arrastou\.current\) aoAbrir\(m\); \}\}/);
  assert.match(SECCOES, /\{\.\.\.marcar\('cartao', escolhido === m\.id \? 'com-menu' : ''\)\}/);
  assert.match(SECCOES, /onContextMenu=\{\(\(e: any\) => \{ if \(!aoMenu\) return; e\.preventDefault\(\); aoMenu\(m, e\); \}\) as any\}/);
  assert.match(SECCOES, /<PlayDoCartao aoTocar=\{\(\) => aoTocar\(m\)\} rotulo=\{`Play \$\{m\.nome\}`\} \/>/);
});
caso('nenhum pedido novo, nada de className nem de backdrop-filter', () => {
  const capas = ler('src/desktop/CapasDaHome.web.tsx');
  assert.ok(!/fetch\(|supabase|className\s*[=:]|backdrop-?[fF]ilter/.test(SECCOES + capas));
});

caso('os ícones com o traço da B (15/12): .026em à volta, pelo font-family em linha', () => {
  assert.match(CASCA, /\[style\*="font-family: ionicons"\],\[style\*="font-family:ionicons"\]\{-webkit-text-stroke:\.026em currentColor\}/);
  // O nome da fonte que o @expo/vector-icons põe no estilo (é o que o seletor procura).
  assert.match(readFileSync('node_modules/@expo/vector-icons/build/Ionicons.js', 'utf8'), /createIconSet\(glyphMap, 'ionicons', font\)/);
});

console.log('\nsem sombras cortadas nos títulos');
// 15/12 (o João: "tem uma sombra feia em Wild Ones (feat. Sia), tira isto e tira de
// qualquer outro sitio"): no RNW o `numberOfLines` é um `overflow: hidden` no texto,
// e uma sombra de texto fica cortada num retângulo. Nenhum texto com linhas contadas
// no PC leva sombra (o nome do artista tem-na num invólucro; o do perfil não corta).
caso('nenhum texto com numberOfLines no PC tem sombra', () => {
  const pastas = ['src/desktop', 'src/desktop/paginas', 'src/components'];
  const ficheiros = pastas.flatMap((p) => readdirSync(p).filter((f) => f.endsWith('.web.tsx')).map((f) => `${p}/${f}`));
  const cortadas: string[] = [];
  for (const f of ficheiros) {
    const texto = ler(f);
    for (const m of texto.matchAll(/<Text\b[^>]*?numberOfLines[^>]*?style=\{\[?\s*(\w+)\.(\w+)/g)) {
      const estilo = new RegExp(`\\b${m[2]}: \\{[^}]*textShadow`);
      if (estilo.test(texto)) cortadas.push(`${f}: ${m[1]}.${m[2]}`);
    }
  }
  assert.ok(ficheiros.length > 50, 'leu os ecrãs do PC');
  assert.deepEqual([...new Set(cortadas)], []);
});

console.log('\na margem da página');
// 15/12, o João: os Artists e os Albums "demasiado perto da esquerda". O `Page` não tem margem
// dos lados: quem a dá é o rolo (`ContentScroll`) e a `songsToolbar`. O que entra direto no
// `Page` sem ela fica 48 px à esquerda do título (as abas "All · Favourites", a grelha dos
// Albums, antes a ficha dos Podcasts).
caso('o que entra direto num Page do PC leva a margem da página', () => {
  const ts = createRequire(import.meta.url)('typescript');
  // Com a margem: o rolo, a barra da pesquisa, as abas (`ui.abasEmTexto`) e o aviso dos
  // favoritos com ela. Os menus e os diálogos flutuam; o vazio do leitor e o Social têm o seu.
  // Um filho à condição (`{x ? <A /> : null}`, `{x ? null : <A />}`) conta pelo que mostra.
  const comMargem = [
    /^<ContentScroll\b/, /^<View style=\{styles\.songsToolbar\}>/, /^<AbasEmTexto\b/,
    /^<ArtistFavoritesSyncStatus style=\{\{ paddingHorizontal: ESP\.xxxl \}\} \/>/,
    /^menu\w*\}$/, /^<MenuDeContexto\b/, /^<Empty\b/, /^<SocialHub\b/,
  ];
  const semCondicao = (t: string) => t.replace(/^\{(?:[^<{}?]*\? (?:null : )?)?/, '');
  const pastas = ['src/desktop', 'src/desktop/paginas'];
  const ficheiros = pastas.flatMap((p) => readdirSync(p).filter((f) => f.endsWith('.web.tsx')).map((f) => `${p}/${f}`));
  const semMargem: string[] = [];
  let paginas = 0;
  for (const f of ficheiros) {
    const fonte = ts.createSourceFile(f, ler(f), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visitar = (n: any): void => {
      if (ts.isJsxElement(n) && n.openingElement.tagName.getText() === 'Page') {
        paginas++;
        for (const filho of n.children) {
          if (ts.isJsxText(filho) || (ts.isJsxExpression(filho) && !filho.expression)) continue;
          const texto = filho.getText().replace(/\s+/g, ' ');
          if (!comMargem.some((r) => r.test(semCondicao(texto)))) semMargem.push(`${f}: ${texto.slice(0, 80)}`);
        }
      }
      ts.forEachChild(n, visitar);
    };
    visitar(fonte);
  }
  assert.ok(paginas > 10, `leu as páginas do PC (${paginas})`);
  assert.deepEqual(semMargem, []);
});
caso('as abas em texto levam a margem da página', () => {
  assert.ok(/abasEmTexto: \{[^}]*marginHorizontal: ESP\.xxxl/.test(UI), 'ui.abasEmTexto sem marginHorizontal: ESP.xxxl');
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
