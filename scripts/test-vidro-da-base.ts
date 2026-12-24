/**
 * O Liquid Glass da base, refeito (27/11, depois da 7.2.8; `lib/vidroDaBase.ts`).
 * A 7.2.8 punha o mini e os separadores num só cartão de vidro, cortado por uma
 * vista de fora, sem nada a marcar o escolhido. Agora duas cápsulas como a barra
 * do iOS 26, com as medidas tiradas da verdadeira.
 *
 * O vidro em si só se vê num iPhone com o iOS 26: aqui as contas e a montagem.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import {
  botaoEscolhido, DESFOCADO_DO_VIDRO, fundoDoVidro, geometriaDoVidro, MUSICA_NO_VIDRO, rotasComBotao, selecaoDoVidro, separadoresDaBarraNativa,
  SIMBOLOS_DOS_SEPARADORES, VIDRO_DA_BASE,
} from '../src/lib/vidroDaBase.ts';
import { linhas } from './gerar-metal.mjs';
import { BOTAO, luzDoVidro, MARGEM, pintarVidro } from './gerar-vidro.mjs';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

caso('as medidas da barra do iOS 26: 62 pt, a 21 das bordas e do fundo', () => {
  assert.equal(VIDRO_DA_BASE.altura, 62);
  assert.equal(VIDRO_DA_BASE.margem, 21);
  const g = geometriaDoVidro(34, 54);
  assert.deepEqual({ fundo: g.fundo, altura: g.altura, raio: g.raio }, { fundo: 21, altura: 62, raio: 31 });
  // O resto da app conta por cima do insets.bottom: a linha da música fica por cima da cápsula.
  assert.equal(g.separadores + 34, 21 + 62);
});
caso('sem indicador de casa, a 12 do fundo; com a letra grande, a cápsula cresce', () => {
  assert.equal(geometriaDoVidro(0, 54).fundo, 12);
  assert.equal(geometriaDoVidro(0, 54).separadores, 74);
  const grande = geometriaDoVidro(34, 66.4);
  assert.equal(grande.altura, 75);
  assert.equal(grande.raio, 37.5);
});
caso('a cápsula do escolhido: dentro da coluna, com 5 pt de vidro em cima e em baixo', () => {
  const s = selecaoDoVidro(398, 5, 62);
  assert.equal(s.coluna, 78);
  assert.equal(s.largura, 74);
  assert.equal(s.altura, 52);
  assert.equal(s.raio, 26);
  assert.equal(s.topo, 5);
  assert.equal(s.x(0), 6);
  assert.equal(s.x(4), 4 + 78 * 4 + 2);
  assert.equal(selecaoDoVidro(0, 5, 62).coluna, 0, 'antes de medir, nada');
});
caso('a cápsula da música mais baixa do que a dos separadores, com a capa centrada (28/11)', () => {
  const m = MUSICA_NO_VIDRO;
  assert.ok(m.altura < VIDRO_DA_BASE.altura, 'a screenshot 4: a da música era maior do que a barra');
  assert.equal(m.dentro * 2 + m.capa, m.altura, 'a mesma folga em cima, em baixo e à esquerda');
  // O canto redondo da capa longe da ponta da cápsula: o centro do arco do canto,
  // mais o raio, fica dentro do semicírculo da ponta.
  const r = m.altura / 2;
  const centroDoCanto = m.dentro + m.raioDaCapa;
  const distancia = Math.hypot(r - centroDoCanto, r - centroDoCanto);
  assert.ok(distancia + m.raioDaCapa < r - 2, `o canto a ${(r - distancia - m.raioDaCapa).toFixed(1)} pt da curva`);
  // A barra de progresso começa no texto (não passa por baixo da capa) e acaba longe da ponta.
  assert.equal(m.progressoEsquerda, m.dentro + m.capa + 10);
  assert.ok(m.progressoDireita > r - Math.sqrt(r ** 2 - (r - m.progressoFundo) ** 2) + 4);
});
// 23/12, o João: "não achas que estes botões deviam ser vidro como estes?".
caso('os botões redondos do topo são o mesmo vidro da barra de baixo', () => {
  const b = ler('src/components/BotoesDeVidro.tsx');
  assert.match(b, /const deVidro = useVidro\(\);/, 'sem o Liquid Glass fica o círculo de sempre');
  // 24/12, os vídeos da 9.3.0 e da 9.3.1: o botão sobe já em vidro (desenhado), que só sai com o
  // verdadeiro por cima. Nunca o círculo escuro, e nunca um instante sem fundo.
  const forma = b.slice(b.indexOf('function VidroQueSeForma'), b.indexOf('export const SOMBRA_NO_VIDRO'));
  assert.match(forma, /opacity: desenho \}\]\}><VidroDesenhado lado=\{lado\} \/>/);
  assert.doesNotMatch(forma, /styles\.vidro/, 'o disco escuro que depois passava a vidro');
  assert.match(b, /const fundo = fundoDoVidro\(useAparencia\(\(s\) => s\.opacidadeDoVidro\)\);/, 'com a opacidade da Customise');
  assert.match(b, new RegExp(`MARGEM_DO_DESENHO = ${MARGEM} / ${BOTAO};`), 'a margem do PNG');
  assert.ok(Number(/const VIDRO_JA_SE_VE_MS = (\d+);/.exec(b)![1]) >= 250);
  assert.match(b, /delay: formado \? VIDRO_JA_SE_VE_MS : 0/, 'e volta logo, ao sair');
  // 24/12, o João: as opções do vidro do mini aplicam-se também aqui, sem mínimos.
  assert.match(b, /<Vidro interativo=\{!desligado\} style=/);
  assert.match(ler('src/components/Vidro.tsx'), /const opacidade = useAparencia\(\(s\) => s\.opacidadeDoVidro\);/);
  assert.match(b, /<View pointerEvents="none" style=\{\[SOMBRA_NO_VIDRO, desligado && \{ opacity: 0\.5 \}\]\}>\{simbolo\}<\/View>/, 'o toque chega ao vidro, e só o símbolo se apaga');
  assert.match(ler('src/components/ProfileHero.tsx'), /\{deVidro&&<FundoDeVidro lado=\{BOTAO_DE_VIDRO\}\/>\}/);
  // O vidro do iOS não aguenta um pai transparente: quem se apaga à volta dele avisa-o.
  assert.match(ler('src/components/Vidro.tsx'), /useContext\(VidroAVista\) && pedido/);
  for (const f of ['Screen', 'FotoDoArtista', 'PaginaDoQuadrado']) assert.match(ler(`src/components/${f}.tsx`), /<VidroAVista\.Provider value=/, f);
  // 24/12, o João, com um print do leitor: "os botões não estão em vidro". Nenhum fica de fora: onde
  // tudo se apaga por opacidade, o vidro forma-se com a folha parada e desfaz-se antes de ela sair.
  for (const f of ['PlayerRoot', 'ProfileEditor', 'BotoesDeVidro']) assert.doesNotMatch(ler(`src/components/${f}.tsx`), /vidro=\{false\}/, f);
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.equal((leitor.match(/<BolaDoLeitor /g) ?? []).length, 2);
  assert.match(leitor, /if \(alvo && !arrastandoRef\.current\) formarVidroDoLeitor\([^\n]+\n\s+else desfazerVidroDoLeitor\(\);/, 'a fechar, desfaz-se');
  assert.match(leitor, /if \(state === State\.ACTIVE\) \{\n\s+desfazerVidroDoLeitor\(\);/, 'e com o dedo a puxar a folha');
  assert.match(leitor, /const voltarAoSitio = \(vy: number\) => \{\n\s+formarVidroDoLeitor\(/, 'e volta com ela');
  assert.match(ler('src/components/LeitorDoOutroAparelho.tsx'), /<BolaDeVidro icone="chevron-down"/, 'o leitor que comanda o PC');
  assert.match(ler('src/screens/PersonalizarScreen.tsx'), /<FundoDeVidro lado=\{44\} desligado \/>/, 'e a pré-visualização da Customise');
  assert.match(b, /\{montado \? <VidroAVista\.Provider value=\{formado\}>/, 'escondido e montado, gastava a cada fotograma');
});
caso('o vidro desenhado é o que a função desenha hoje (senão: node --experimental-strip-types scripts/gerar-vidro.mjs)', () => {
  const b = readFileSync(new URL('../assets/vidro/botao@3x.png', import.meta.url));
  const i = b.indexOf('IDAT', 0, 'latin1');
  const feitas = inflateSync(b.subarray(i + 4, i + 4 + b.readUInt32BE(i - 4))), certas = Buffer.from(linhas(pintarVidro()));
  assert.equal(feitas.length, certas.length);
  let pior = 0;
  for (let k = 0; k < certas.length; k++) { const d = Math.abs(feitas[k]! - certas[k]!); pior = Math.max(pior, Math.min(d, 256 - d)); }
  assert.ok(pior <= 2, String(pior));
  // O que se mediu no verdadeiro: ~10 % de claro no meio, o rebordo aceso em cima e apagado dos lados,
  // e o fio escuro só dos lados.
  const raio = (BOTAO * 3) / 2;
  assert.ok(Math.abs(luzDoVidro(0, 0).branco - 0.1) < 0.02);
  assert.ok(luzDoVidro(raio - 1, 1).branco > 0.5 && luzDoVidro(raio - 1, 0).branco < 0.1);
  assert.ok(luzDoVidro(raio + 0.5, 0).preto > 0.6 && luzDoVidro(raio + 0.5, 1).preto === 0);
});
caso('de origem, só o vidro limpo; o desfocado por baixo é uma opção (28/11, depois da 7.3.4)', () => {
  // A 7.3.4 punha o material do sistema por baixo sempre: desfocava muito e metia
  // cinzento. Ficou o "Glass blur" da Customise, desligado de origem.
  assert.deepEqual(DESFOCADO_DO_VIDRO, { tint: 'systemUltraThinMaterialDark' });
  const v = ler('src/components/Vidro.tsx');
  assert.match(v, /const desfocado = useAparencia\(\(s\) => s\.desfocadoDoVidro\);/);
  assert.match(v, /\{desfocado > 0 \? \(\n\s+<BlurView pointerEvents="none" tint=\{DESFOCADO_DO_VIDRO\.tint\} intensity=\{desfocado\}/,
    'a intensidade é a da barra "Glass blur"; a 0 não há');
  const desfocado = v.indexOf('<BlurView');
  const escuro = v.indexOf('{fundo ? <View pointerEvents="none"');
  const vidro = v.indexOf('<GlassView glassEffectStyle=');
  assert.ok(desfocado > 0 && desfocado < escuro && escuro < vidro, 'o desfocado por baixo, o escuro a seguir, o vidro por cima');
  // Na barra do sistema: a mesma barra, pela prop `desfocado` (0 a 1). O UIKit não
  // tem intensidade para o desfocado: corre-se a animação dele parada a meio, como
  // o `expo-blur` faz nas outras peças.
  const swift = ler('modules/duotone-separadores/ios/DuotoneSeparadoresModule.swift');
  assert.match(swift, /Prop\("desfocado"\) \{ \(view: DuotoneSeparadoresView, desfocado: Double\) in\n\s+view\.definirDesfocado\(desfocado\)/);
  assert.match(swift, /private let desfocado = DesfocadoComIntensidade\(\)/);
  assert.match(swift, /private let material = UIBlurEffect\(style: \.systemUltraThinMaterialDark\)/);
  assert.match(swift, /novo\.fractionComplete = intensidade/);
  assert.match(swift, /name: UIApplication\.willEnterForegroundNotification/, 'refaz-se ao voltar à app');
  assert.match(swift, /let comDesfocado = intensidadeDoDesfocado > 0\n\s+desfocado\.isHidden = !comDesfocado/);
  assert.ok(swift.indexOf('addSubview(desfocado)') < swift.indexOf('addSubview(fundo)') && swift.indexOf('addSubview(fundo)') < swift.indexOf('addSubview(barra)'),
    'o desfocado por baixo do escuro, e os dois por baixo da barra');
  assert.match(ler('src/navigation/BarraDeSeparadores.tsx'), /desfocado=\{desfocado \/ 100\}/);
  // Nunca se esconde a cápsula nem se lhe mexe no alpha: o UIKit deixava de pôr o vidro.
  assert.doesNotMatch(swift, /capsula\.isHidden|capsula\.alpha/);
});
caso('a opacidade: um fundo escuro por baixo do vidro, nada a 0', () => {
  assert.equal(fundoDoVidro(0), null);
  assert.equal(fundoDoVidro(40), 'rgba(6,6,8,0.4)');
  assert.equal(fundoDoVidro(100), 'rgba(6,6,8,1)');
  assert.equal(fundoDoVidro(250), 'rgba(6,6,8,1)');
  assert.equal(fundoDoVidro(Number.NaN), null);
});
caso('a barra do sistema: os botões sem o Social, e o escolhido pela chave', () => {
  // O Discover no lugar dos Artists (8/12).
  const rotas = ['Search', 'Songs', 'Discover', 'Playlists', 'Profile', 'Social'].map((name) => ({ key: `${name}-k`, name }));
  assert.deepEqual(rotasComBotao(rotas).map((r) => r.name), ['Search', 'Songs', 'Discover', 'Playlists', 'Profile']);
  assert.equal(botaoEscolhido(rotas, 3), 3);
  assert.equal(botaoEscolhido(rotas, 5), -1, 'no Social, nenhum');
  assert.equal(botaoEscolhido(rotas, 9), -1);
  for (const r of rotasComBotao(rotas)) assert.ok(SIMBOLOS_DOS_SEPARADORES[r.name], `${r.name} sem símbolo`);
  // A altura da barra já traz o fundo do ecrã: o resto da app conta por cima do insets.bottom.
  assert.equal(separadoresDaBarraNativa(104, 34), 70);
  assert.equal(separadoresDaBarraNativa(20, 34), 0);
});

caso('a base: duas cápsulas, o raio no próprio vidro, nenhuma vista de fora a cortá-lo', () => {
  const doca = ler('src/components/Doca.tsx');
  assert.match(doca, /<Vidro visivel=\{temMusica\} style=\{\[StyleSheet\.absoluteFill, \{ borderRadius: MUSICA_NO_VIDRO\.altura \/ 2 \}\]\} \/>/);
  assert.match(doca, /<Vidro style=\{\[StyleSheet\.absoluteFill, \{ borderRadius: geo\.raio \}\]\} \/>/);
  assert.doesNotMatch(doca, /flutuante|RAIO_DO_CARTAO/, 'o cartão único da 7.2.8 saiu');
  // A 7.3.0 escurecia o que passava por baixo (até 72% de preto) e o vidro ficava
  // opaco ("é suposto não ser transparente?", 28/11).
  assert.doesNotMatch(doca, /styles\.esbatido|rgba\(0,0,0,0\.72\)/, 'nada a escurecer por trás das cápsulas');
  const estilos = doca.slice(doca.indexOf('const styles = StyleSheet.create'));
  for (const nome of ['capsulaDaMusica', 'capsulaDosSeparadores']) {
    const bloco = estilos.slice(estilos.indexOf(`${nome}:`), estilos.indexOf('}', estilos.indexOf(`${nome}:`)));
    assert.doesNotMatch(bloco, /overflow/, `${nome}: sem overflow`);
  }
  assert.match(doca, /useEffect\(\(\) => \{ if \(vidro && !nativa && linha > 0\) definirAlturaDosSeparadores\(geo\.separadores\); \}/, 'o resto da app conta a cápsula');
  assert.match(doca, /<SelecaoDoVidro state=\{separadores\.state\} position=\{separadores\.position\}/);
});
caso('o escolhido: uma cápsula lisa com rebordo (não de vidro), que anda com o pager', () => {
  const barra = ler('src/navigation/BarraDeSeparadores.tsx');
  const sel = barra.slice(barra.indexOf('export function SelecaoDoVidro'), barra.indexOf('const styles = StyleSheet.create'));
  assert.doesNotMatch(sel, /<Vidro|GlassView/, 'vidro sobre vidro funde-se e desaparece');
  assert.match(sel, /position\.interpolate\(\{ inputRange, outputRange: xs, extrapolate: 'clamp' \}\)/);
  assert.match(sel, /r\.name === 'Social' \? 0 : 1/, 'no Social, que não tem botão, apaga-se');
  assert.match(barra, /publicarSeparadores\(\{ state, navigation, position \}\)/);
  assert.match(barra, /backgroundColor: VIDRO_DA_BASE\.corDaSelecao,\n\s+borderWidth: StyleSheet\.hairlineWidth, borderColor: VIDRO_DA_BASE\.rebordoDaSelecao,/);
});
caso('a barra do sistema: uma UITabBar sozinha, e a app degrada sem ela', () => {
  const swift = ler('modules/duotone-separadores/ios/DuotoneSeparadoresModule.swift');
  assert.match(swift, /private let barra = UITabBar\(frame: \.zero\)/);
  assert.doesNotMatch(swift.replace(/\/\*[\s\S]*?\*\//g, ''), /UITabBarController/, 'sem controlador: o pager do React Navigation fica');
  assert.match(swift, /func tabBar\(_ tabBar: UITabBar, didSelect item: UITabBarItem\)/);
  assert.match(swift, /return vista === self \? nil : vista/, 'fora da barra, o toque passa');
  assert.match(swift, /Events\("onEscolher", "onAltura", "onDiagnostico"\)/);
  // B3 (28/11): o vidro limpo volta logo, e não só no layout seguinte.
  assert.match(swift, /@objc private func voltarALimpar\(\) \{\n\s+DispatchQueue\.main\.async \{ \[weak self\] in self\?\.colocarFundo\(\) \}/);
  assert.match(swift, /func tabBar\(_ tabBar: UITabBar, didSelect item: UITabBarItem\) \{\n\s+\/\/ [^\n]*\n\s+voltarALimpar\(\)/, 'quando a lente pousa');
  assert.match(swift, /barra\.selectedItem = botoes\[escolhido\]\n\s+voltarALimpar\(\)/, 'quando o JavaScript escolhe');
  assert.match(swift, /selector: #selector\(voltarALimpar\), name: UIApplication\.willEnterForegroundNotification/, 'ao voltar à app');
  assert.match(swift, /selector: #selector\(voltarALimpar\), name: UIAccessibility\.reduceTransparencyStatusDidChangeNotification/);
  assert.match(swift, /registerForTraitChanges\(UITraitCollection\.systemTraitsAffectingColorAppearance\)/);
  // A opacidade na barra (28/11, "continua baço"): a cápsula dela no vidro
  // transparente e claro, com o escurecimento por trás; e só se troca vidro por vidro.
  assert.match(swift, /if capsula\.overrideUserInterfaceStyle != \.light \{ capsula\.overrideUserInterfaceStyle = \.light \}/);
  assert.match(swift, /if capsula\.effect is UIGlassEffect, capsula\.effect !== efeitoLimpo \{\n\s+let limpo = UIGlassEffect\(style: \.clear\)/);
  assert.match(swift, /if r\.height < alto - 1, r\.width > largo \/ 2, r\.width \* r\.height > area \{/, 'a cápsula, e não o fundo da barra inteira');
  assert.match(ler('src/navigation/BarraDeSeparadores.tsx'), /registar\('barra_do_sistema', \{ arvore: String\(d\.arvore\)\.slice\(0, 4000\)/);
  assert.doesNotMatch(ler('src/lib/eventos.ts').split('EVENTOS_QUE_O_SERVIDOR_GUARDA')[1].split(']')[0], /barra_do_sistema/,
    'só os eventos do administrador: os dos outros nem saem do aparelho');
  const idx = ler('modules/duotone-separadores/index.ts');
  assert.match(idx, /requireOptionalNativeModule\('DuotoneSeparadores'\)/, 'num binário sem o módulo, null');
  const doca = ler('src/components/Doca.tsx');
  assert.match(doca, /const nativa = vidro && temSeparadoresDoSistema;/);
  assert.match(doca, /\{nativa \? \(/);
  assert.match(doca, /definirAlturaDosSeparadores\(separadoresDaBarraNativa\(alturaNativa, insets\.bottom\)\)/);
  const barra = ler('src/navigation/BarraDeSeparadores.tsx');
  assert.match(barra, /onEscolher=\{\(e\) => \{ const r = visiveis\[e\.nativeEvent\.indice\]; if \(r\) carregarNoSeparador\(state, navigation, r\); \}\}/,
    'o mesmo toque das duas barras: a página principal, ou o topo');
  assert.match(barra, /onPress=\{\(\) => carregarNoSeparador\(state, navigation, route\)\}/);
  assert.match(barra, /titulo: traduzir\(/, 'os nomes no francês também');
});
caso('a capa do mini com cantos redondos só com o vidro: a moldura encolhida leva o raio a dividir pela escala', () => {
  const leitor = ler('src/components/PlayerRoot.tsx');
  // Sem o vidro, os 8 de sempre (cantos quase retos no mini): os redondos eram só para o Liquid Glass (28/11).
  assert.match(leitor, /const raioDaMolduraNoMini = vidro \? MUSICA_NO_VIDRO\.raioDaCapa \* \(ART_FULL \/ ladoDaCapaNoMini\) : radii\.sm;/);
  assert.match(leitor, /outputRange: \[raioDaMolduraNoMini, capaInteira \? 0 : 20\]/);
  assert.match(leitor, /vidMini\.x, vidMini\.y, vidMini\.w, W, H,/, 'o voo refaz-se quando o tamanho da capa do mini muda');
  assert.match(leitor, /capaFlutuante, capaInteira, capaPoster, vidro,\n\s+\]\.join\('\|'\)/, 'e quando o vidro liga ou desliga');
});
caso('a capa do mini nunca pisca ao pousar, e os cantos recortam-se na descida (28/11)', () => {
  const leitor = ler('src/components/PlayerRoot.tsx');
  // Sempre montada: montada no fim da aterragem, o expo-image entrava com 250 ms sobre preto.
  assert.doesNotMatch(leitor, /\{!aberto && \(origemDaEntrada\?\.uri \|\| capaParaLista\(artSource\)\) \?/);
  assert.match(leitor, /\{\(origemDaEntrada\?\.uri \|\| capaParaLista\(artSource\)\) \? \(\n\s+<Animated\.View pointerEvents="none" style=\{\[StyleSheet\.absoluteFill, styles\.capaDoMiniNaMoldura, \{/);
  assert.match(leitor, /borderRadius: aberto \? nos\.raioDaCapaDoMiniAberto : nos\.moldura\.borderRadius,\n\s+opacity: aberto \? nos\.capaDoMiniAberto : 1,/);
  assert.match(leitor, /ligada=\{!origemDaEntrada && !aberto\}/, 'sem passagens escondidas com o leitor aberto');
  // Acende quando a pose já saiu (forcaDaPose a 0 com o aterrar a 1/1,6), e com a abertura a 0.
  assert.match(leitor, /const noMini = anim\.interpolate\(\{ inputRange: \[-0\.02, 0, 0\.02\], outputRange: \[0, 1, 0\], extrapolate: 'clamp' \}\);/);
  // 24/12: a de baixo acende toda antes de a de cima se apagar (test-transicao-do-leitor.ts).
  assert.match(leitor, /const capaDoMiniAberto = Animated\.add\(aterrar\.interpolate\(\{ inputRange: \[0\.6, 0\.625\]/);
  assert.ok(1 / 1.6 === 0.625, 'a grande só se apaga já sem pose');
  assert.match(leitor, /outputRange: \[raioDaCapaGrande, raioDaMolduraNoMini\], extrapolate: 'clamp' \}\);/, 'do raio da grande ao do mini');
  assert.match(leitor, /const raioDaCapaGrande = capaFlutuante \? CAPA_FLUTUANTE\.raio : capaInteira \? 0 : 20;/);
  assert.match(leitor, /raio=\{capaFlutuante \? CAPA_FLUTUANTE\.raio : capaInteira \? 0 : 20\} pose3D=\{pose3D\}/, 'o mesmo raio que o cubo tem');
  // A grande apaga-se pela do mini, que está por baixo dela.
  // A escala da batida (item 10, 7/12) vai na mesma caixa, e só com a opção.
  assert.match(leitor, /<Animated\.View pointerEvents=\{aberto \? 'auto' : 'none'\} style=\{\[StyleSheet\.absoluteFill, \{ opacity: aberto \? nos\.capaGrandeAberto : 0 \},\s*(?:\/\/[^\n]*\n\s*)?respiracao \? \{ transform: \[\{ scale: respiracao \}\] \} : null\]\}>\n\s+<CapaDoLeitor/);
  assert.ok(leitor.indexOf('styles.capaDoMiniNaMoldura, {') < leitor.indexOf('<CapaDoLeitor\n'), 'a do mini por baixo da grande');
  const transicao = ler('src/state/transicaoDoLeitor.ts');
  assert.match(transicao, /aterrar\.interpolate\(\{ inputRange: \[0, 1 \/ 1\.6\], outputRange: \[1, 0\], extrapolate: 'clamp' \}\)/);
});
caso('a linha da música dentro da cápsula, e a capa que voa parte do sítio novo', () => {
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.match(leitor, /x: vidro \? MUSICA_NO_VIDRO\.margem \+ MUSICA_NO_VIDRO\.dentro : 16,/);
  assert.match(leitor, /styles\.mini,\n\s+vidro && styles\.miniNoVidro,/);
  // Os botões de baixo do leitor soltos, sem a cápsula de vidro (28/11: "um retângulo que não pedi").
  assert.doesNotMatch(leitor, /capsulaDosBotoes|<Vidro /, 'sem o retângulo à volta dos botões');
  const outro = ler('src/components/OutroAparelho.tsx');
  assert.match(outro, /style=\{\[estilos\.mini, vidro && estilos\.miniNoVidro,/);
});

console.log(falhas ? `\n  ${falhas} caso(s) falharam.\n` : '\n  Todos os casos passaram.\n');
process.exit(falhas ? 1 : 0);
