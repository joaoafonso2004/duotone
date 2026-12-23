/**
 * A pesquisa da Home abre a crescer do campo (26/11, o resto do item 16 do plano,
 * `docs/maquetes-da-lista-2026-11-25.html#m16`): o cabeçalho compacta-se (o título
 * sobe e o campo com ele), a Home recua (0,94) e apaga-se por baixo, e o que se
 * pesquisa abre por cima, encostado ao campo. O Cancel faz o contrário.
 *
 * O movimento só se vê no iPhone. Aqui fixa-se o que o faz funcionar sem saltos.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ecra = ler('src/screens/SearchScreen.tsx');
const conteudo = ecra.slice(ecra.indexOf('<KeyboardAvoidingView'), ecra.indexOf('</KeyboardAvoidingView>'));

caso('o cabeçalho diz quanto falta para ficar compacto', () => {
  const screen = ler('src/components/Screen.tsx');
  assert.match(screen, /distancia: number;/);
  assert.match(screen, /useEffect\(\(\) => \{ if \(g\) definirDistancia\(g\.distancia\); \}, \[g, definirDistancia\]\);/);
});

caso('ao entrar e ao sair da pesquisa: a rolagem até à distância, e de volta à da Home', () => {
  assert.match(ecra, /const modoPesquisa = isFocused \|\| query\.trim\(\)\.length >= 2;/);
  assert.match(ecra, /const alvo = modoPesquisa \? d : casa;/);
  assert.match(ecra, /Animated\.spring\(cab\.rolagem, \{ toValue: alvo, \.\.\.ENTRADA, useNativeDriver: true \}\)/);
  assert.match(ecra, /Animated\.spring\(recuo, \{ toValue: modoPesquisa \? 1 : 0, \.\.\.ENTRADA, useNativeDriver: true \}\)/);
  assert.match(ecra, /pedirFluidez\(700\)/);
  // Com Reduzir movimento, sem animação.
  assert.match(ecra, /if \(reduzido\) \{\n\s+recuo\.setValue/);
  // A Home já rolada para lá da distância: o cabeçalho fica onde está.
  assert.match(ecra, /const mexeCabecalho = d > 0 && casa < d;/);
});

caso('a Home recua (0,94, 30 pt, apaga-se) e fica montada por baixo', () => {
  assert.match(ecra, /outputRange: \[1, 0\.94\]/);
  assert.match(ecra, /outputRange: \[0, 30\]/);
  const camada = conteudo.indexOf("style={[StyleSheet.absoluteFill, { transformOrigin: 'top' }, estiloDaCasa]}");
  assert.ok(camada > 0, 'a camada da Home');
  assert.ok(conteudo.indexOf('ref={topoDaPagina}') > camada, 'a Home dentro da camada');
  assert.ok(conteudo.indexOf('{!modoPesquisa ? null :') > conteudo.indexOf('ref={topoDaPagina}'), 'a pesquisa por cima dela');
  assert.match(conteudo, /pointerEvents=\{modoPesquisa \? 'none' : 'box-none'\}/);
  assert.match(conteudo, /onScroll=\{modoPesquisa \? undefined : cab\.onScroll\}/);
  assert.match(conteudo, /onMomentumScrollEnd=\{guardarRolagemDaCasa\}/);
});

caso('o que se pesquisa encosta ao campo e não mexe no cabeçalho', () => {
  const pesquisa = conteudo.slice(conteudo.indexOf('{!modoPesquisa ? null :'));
  assert.doesNotMatch(pesquisa, /cab\.onScroll/, 'nenhuma lista da pesquisa mexe na rolagem');
  assert.doesNotMatch(pesquisa, /cab\.espaco/, 'todas começam por baixo do cabeçalho compacto');
  assert.match(ecra, /const topoDaPesquisa = Math\.max\(0, cab\.espaco - cab\.distancia\);/);
  // Dentro da camada da Home, o comentário vai entre chavetas: um /* */ solto entre
  // filhos de JSX é texto, e parte no iPhone.
  assert.match(conteudo, /estiloDaCasa\]\}\n\s+>\n\s+\{\/\* Default state - Show Recommendations \*\/\}/);
});

caso('o campo entra no lugar do título, e o título apaga-se em vez de saltar (20/12)', () => {
  assert.match(ecra, /noLugarDoTitulo=\{\n\s+<View style=\{styles\.linhaDaPesquisa\}>/);
  assert.match(ecra, /trocaDoTitulo=\{troca\}\n(?:\s+fundoDaBarra=.*\n)?\s+tituloTrocado=\{emPesquisa\}/);
  assert.match(ecra, /const emPesquisa = pesquisaAberta \|\| isFocused \|\| query\.length > 0;/);
  assert.match(ecra, /Animated\.spring\(troca, \{ toValue: emPesquisa \? 1 : 0, \.\.\.ENTRADA, useNativeDriver: true \}\)/);
  assert.match(ecra, /setPesquisaAberta\(true\); campo\.current\?\.focus\(\);/, 'a lupa dá o foco ao campo');
  // O ouvido dentro do campo, só sem texto; fora dele, no topo, já não.
  assert.match(ecra, /right=\{!query && podeReconhecer\(\) \? \(/);
  const direita = ecra.slice(ecra.indexOf('      right={\n        <View style={styles.direitaDaHome}>'), ecra.indexOf('<KeyboardAvoidingView'));
  assert.ok(direita.length > 0 && !/ear-outline/.test(direita), 'o ouvido saiu dos ícones do topo');
  assert.match(ecra, /onPress=\{fecharPesquisa\}/);
  const screen = ler('src/components/Screen.tsx');
  assert.match(screen, /troca \? \{ opacity: troca\.sai \} : null/);
  // O botão da gaveta sai com o título, e o campo começa na margem (22/12).
  assert.match(screen, /marginRight: 12, transform: \[\{ translateY: anim\.voltar \}\] \}, troca \? \{ opacity: troca\.sai \} : null\]/);
  assert.match(screen, /left: spacing\.xl,\n\s+height: voltar\?\.height \?\? 44/);
  assert.match(screen, /transform: \[\{ translateY: anim\.voltar \}, \{ translateX: troca\.desliza \}\]/);
  assert.doesNotMatch(screen, /scaleX: troca/, 'sem espremer o campo');
});

caso('o botão da gaveta desenha um painel, e não o símbolo da Library (22/12)', () => {
  const gaveta = ler('src/components/BordaDaGaveta.tsx');
  assert.match(gaveta, /desenho=\{<View style=\{styles\.moldura\}><View style=\{styles\.lateral\} \/><\/View>\}/);
  assert.doesNotMatch(gaveta, /icone="albums/);
});

caso('antes de escrever vem primeiro, e as recentes entram em cascata', () => {
  assert.match(conteudo, /\{!modoPesquisa \? null : query\.trim\(\)\.length < 2 \? \(\n\s+\/\/ Antes de escrever/);
  assert.doesNotMatch(conteudo, />Recent searches</, 'as recentes vivem no AntesDeEscrever');
  assert.match(ler('src/components/AntesDeEscrever.tsx'), /<EntradaEmCascata indice=\{indice\+\+\}>/);
});

console.log(falhas ? `\n  ${falhas} caso(s) falharam.\n` : '\n  Todos os casos passaram.\n');
process.exit(falhas ? 1 : 0);
