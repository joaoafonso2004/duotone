/**
 * A transição do leitor do iPhone (2/10) -- src/lib/transicaoDoLeitor.ts, e
 * as ligações em state/transicaoDoLeitor.ts, PlayerRoot, RootNavigator e app.json.
 *
 * Correr: node --experimental-strip-types scripts/test-transicao-do-leitor.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  amostrasDoDedo, atravesDoCartao, cartaoDoArrasto, deLado, deLadoInverso, destinoNoMini, deveFechar, molaIOS,
  tempoAteAssentar, velocidadeDeAterragem, velocidadeDeVolta, type Geometria,
} from '../src/lib/transicaoDoLeitor.ts';
import { depoisDoFotograma, logoASeguir } from '../src/lib/fotogramas.ts';
import {
  abrirNoToque, registarAberturaNoToque,
} from '../src/state/aberturaNoToque.ts';

let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.error(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}
const perto = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);

// Um iPhone 17 Pro Max: 440 x 956, a capa de 392 e a do mini de 48.
const H = 956;
const geo: Geometria = {
  pivo: { x: 220, y: H * 0.4 },
  capa: { x: 220, y: 314, lado: 392 },
  mini: { x: 42, y: 833, lado: 48 },
};

caso('as molas do iOS: resposta e amortecimento', () => {
  const m = molaIOS(0.5, 0.86);
  perto(m.stiffness, (2 * Math.PI / 0.5) ** 2, 1e-9);
  perto(m.damping, 2 * 0.86 * (2 * Math.PI / 0.5), 1e-9);
  assert.equal(m.mass, 1);
});

caso('para os lados com resistência: um terço no início, nunca mais de 120 pt', () => {
  perto(deLado(0), 0);
  assert.ok(Math.abs(deLado(30) - 10) < 1, `30 pt de dedo dão ~10: ${deLado(30)}`);
  assert.ok(deLado(5000) < 120 && deLado(5000) > 110);
  perto(deLado(-90), -deLado(90));
  for (const x of [-300, -40, 0, 12, 200]) perto(deLadoInverso(deLado(x)), x, 1e-6);
});

caso('o cartão encolhe com o dedo e só para baixo', () => {
  const parado = cartaoDoArrasto(0, 0, H);
  assert.deepEqual(parado, { g: 0, esc: 1, tx: 0, ty: 0 });
  const meio = cartaoDoArrasto(0, 280, H);
  assert.ok(meio.esc < 0.85 && meio.esc > 0.6, `a meio: ${meio.esc}`);
  const fundo = cartaoDoArrasto(0, 2000, H);
  perto(fundo.g, 1); perto(fundo.esc, 0.54, 1e-9);
  const cima = cartaoDoArrasto(0, -400, H);
  assert.equal(cima.g, 0, 'para cima não conta para fechar');
  assert.ok(cima.ty < 0 && cima.ty > -400 * 0.6, 'estica com resistência');
});

caso('a capa aterra exatamente em cima da do mini-player', () => {
  const alvo = destinoNoMini(geo);
  perto(alvo.esc, 48 / 392, 1e-12);
  const centro = atravesDoCartao(geo, alvo, geo.capa.x, geo.capa.y);
  perto(centro.x, geo.mini.x, 1e-9); perto(centro.y, geo.mini.y, 1e-9);
  perto(geo.capa.lado * alvo.esc, geo.mini.lado, 1e-9);
});

caso('largar: fecha com arrasto ou com velocidade, e a aterragem leva a velocidade do dedo', () => {
  const pouco = cartaoDoArrasto(0, 40, H);
  assert.equal(deveFechar(pouco, 100), false, 'pouco e devagar: volta ao sítio');
  assert.equal(deveFechar(pouco, 900), true, 'pouco mas com impulso: fecha');
  assert.equal(deveFechar(cartaoDoArrasto(0, 200, H), 0), true, 'longe: fecha');
  const c = cartaoDoArrasto(0, 220, H);
  assert.equal(velocidadeDeAterragem(geo, c, 0, 0), 0, 'sem impulso, parte do repouso');
  assert.ok(velocidadeDeAterragem(geo, c, 0, 1200) > 0, 'para baixo, na direção do mini');
  assert.equal(velocidadeDeAterragem(geo, c, 0, -1200), 0, 'para cima não empurra para trás');
  assert.ok(velocidadeDeAterragem(geo, c, 0, 1e6) <= 7, 'com teto');
  assert.ok(velocidadeDeVolta(cartaoDoArrasto(0, 60, H), 300) > 0, 'a voltar, continua primeiro o dedo');
});

caso('o dedo no motor nativo: as amostras acertam nas contas exatas (3/10)', () => {
  const a = amostrasDoDedo();
  const interp = (r: { inputRange: number[]; outputRange: number[] }, v: number) => {
    const { inputRange: i, outputRange: o } = r;
    if (v <= i[0]) return o[0];
    for (let k = 1; k < i.length; k++) if (v <= i[k]) return o[k - 1] + ((v - i[k - 1]) / (i[k] - i[k - 1])) * (o[k] - o[k - 1]);
    return o[o.length - 1];
  };
  for (const r of [a.x, a.yFracao, a.g, a.esc])
    for (let k = 1; k < r.inputRange.length; k++) assert.ok(r.inputRange[k] > r.inputRange[k - 1], 'as entradas têm de subir');
  const H = 844;
  let piorX = 0, piorY = 0, piorEsc = 0, piorG = 0;
  for (let dx = -900; dx <= 900; dx += 7) {
    const exato = cartaoDoArrasto(dx, 0, H).tx;
    piorX = Math.max(piorX, Math.abs(interp(a.x, dx) - exato));
  }
  for (let dy = -700; dy <= 900; dy += 5) {
    const c = cartaoDoArrasto(0, dy, H);
    const g = interp(a.g, dy / H);
    piorY = Math.max(piorY, Math.abs(interp(a.yFracao, dy / H) * H - c.ty));
    piorG = Math.max(piorG, Math.abs(g - c.g));
    piorEsc = Math.max(piorEsc, Math.abs(interp(a.esc, g) - c.esc));
  }
  assert.ok(piorX < 3, `para o lado erra ${piorX.toFixed(2)} pt`);
  assert.ok(piorY < 3, `na vertical erra ${piorY.toFixed(2)} pt`);
  assert.ok(piorG < 0.001, `o arrasto erra ${piorG}`);
  assert.ok(piorEsc < 0.01, `a escala erra ${piorEsc.toFixed(4)}`);
});

caso('o gesto de fechar é do Gesture Handler, com o dedo no motor nativo (3/10)', () => {
  const leitor = readFileSync('src/components/PlayerRoot.tsx', 'utf8');
  const estado = readFileSync('src/state/transicaoDoLeitor.ts', 'utf8');
  assert.doesNotMatch(leitor, /dismissPan/, 'o PanResponder do fecho saiu');
  assert.match(leitor, /<PanGestureHandler[\s\S]{0,200}onGestureEvent=\{eventoDoDedo\}/);
  assert.match(leitor, /translationX: dedoX, translationY: dedoY[\s\S]{0,40}useNativeDriver: true/);
  // No fim, o dedo passa para os valores de sempre e volta a 0, juntos.
  assert.match(leitor, /arrasto\.setValue\(c\.g\);\s*dedoX\.setValue\(0\);\s*dedoY\.setValue\(0\);/);
  for (const v of ['cartaoXVisto', 'cartaoYVisto', 'cartaoEscVisto', 'arrastoVisto'])
    assert.match(estado, new RegExp(`export const ${v} =`), v);
  // Os derivados leem o que se vê (com o dedo), não o valor cru.
  assert.doesNotMatch(estado, /suave\(arrasto,/);
  assert.match(readFileSync('App.tsx', 'utf8'), /<GestureHandlerRootView/);
});

caso('as ligações: 120 Hz, a app de trás, o gesto e a pose', () => {
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const app = JSON.parse(ler('app.json'));
  assert.equal(app.expo.ios.infoPlist.CADisableMinimumFrameDurationOnPhone, true, 'sem a chave o iOS prende a app a 60 Hz');
  const nav = ler('src/navigation/RootNavigator.tsx');
  // Sem zoom por trás do leitor (16/11, João): a app de trás só desliza com a
  // gaveta, e já não encolhe quando o leitor abre -- encolhida, deixava ver a
  // gaveta por trás. Continua a escurecer.
  // Desde 28/11 (A2) o recorte com os cantos só existe com a gaveta aberta ou a mexer (`RecorteDaGaveta`).
  assert.match(nav, /<RecorteDaGaveta raio=\{gaveta\.raio\} deslize=\{gaveta\.deslize\}>/, 'a app de trás não encolhe');
  assert.match(nav, /transform: \[\{ translateX: deslize \}\] \}, recorte \? \{ overflow: 'hidden', borderRadius: raio \} : null\]/, 'só desliza, e os cantos só com a gaveta');
  assert.doesNotMatch(nav, /scale: escalaDoFundo|raioDoFundo/, 'nem ganha o raio do leitor');
  assert.match(nav, /opacity: veuDoFundo/, 'e escurece');
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.doesNotMatch(leitor, /translateY: dragY|dragY\.setValue/, 'o arrasto já não é só descer a página');
  assert.match(leitor, /\{ scale: folhaEscala \}/, 'a página cresce ao abrir e encolhe no gesto');
  assert.match(leitor, /Animated\.add\(cartaoXVisto, Animated\.multiply\(Animated\.add\(cartaoEscVisto, -1\), kx\)\)/, 'a capa vai com o cartão');
  assert.match(leitor, /forcaDaPose=\{forcaDaPose\}/, 'a capa perde a pose com o gesto');
  const estado = ler('src/state/transicaoDoLeitor.ts');
  assert.doesNotMatch(estado, /useNativeDriver: false/);
});

caso('a aterragem e a abertura não se atropelam (os bugs da 4.1.6)', () => {
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const leitor = ler('src/components/PlayerRoot.tsx');
  // O leitor fecha-se na store logo no largar: tocar numa música (ou no mini) a
  // meio da aterragem é pedir para abrir, e isso tem de mudar alguma coisa.
  assert.match(leitor, /const minha = \+\+aterragemRef\.current;[\s\S]{0,400}if \(usePlayer\.getState\(\)\.expanded\) setExpanded\(false\);/);
  // Uma aterragem interrompida não acaba depois por cima da abertura (fechava o
  // leitor e deixava a app de trás escurecida).
  assert.match(leitor, /if \(aterragemRef\.current !== minha\) return;\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*anim\.setValue\(0\);/);
  assert.doesNotMatch(leitor, /fecheiAoAterrarRef/, 'o efeito do `expanded` nunca é saltado');
  // Aberto só com faixa: sem ela, a app de trás escurecia sem leitor à frente.
  assert.match(leitor, /const alvo = expanded && temFaixa \? 1 : 0;/);
  assert.match(leitor, /\}, \[expanded, temFaixa\]\);/);
  // A aterrar e fechado: ela acaba sozinha. Pedido para abrir: cancela-a.
  assert.match(leitor, /if \(aterrandoRef\.current\) \{\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*if \(!alvo\) return;[\s\S]{0,200}aterragemRef\.current\+\+;/);
  // O cartão volta ao sítio a animar, nunca por baixo do dedo.
  assert.match(leitor, /if \(alvo && !arrastandoRef\.current\) \{\s*Animated\.parallel\(\[ir\(cartaoX, 0\)/);
  // Até ao fim da aterragem desenha-se o leitor aberto (a capa 3D não troca pela miniatura a meio).
  assert.match(leitor, /const aberto = expanded \|\| aterrando \|\| !!previa;/);
  // A capa fica montada enquanto há música, e só aparece aberta (25/10): montá-la
  // no instante de abrir prendia a interface e a abertura saía aos saltos.
  // Aberta, apaga-se só no fim de uma aterragem, já sem pose, pela capa do mini (28/11).
  // A escala da batida (item 10, 7/12) vai na mesma caixa, e só com a opção.
  assert.match(leitor, /\{faixaDoLeitor \? \(\s*<Animated\.View pointerEvents=\{aberto \? 'auto' : 'none'\} style=\{\[StyleSheet\.absoluteFill, \{ opacity: aberto \? nos\.capaGrandeAberto : 0 \},\s*(?:\/\/[^\n]*\n\s*)?respiracao \? \{ transform: \[\{ scale: respiracao \}\] \} : null\]\}>\s*<CapaDoLeitor/);
  assert.match(leitor, /aFlutuar=\{ap\.flutuar\} aVista=\{aberto && !filaAberta\}/);
  assert.match(leitor, /aFlutuar=\{aFlutuar && aVista\} aVista=\{aVista\}/, 'fechada não flutua');
  assert.match(ler('src/components/CapaFlutuante3D.tsx'), /if \(!recuo \|\| !foreground \|\| !aVista \|\| luasNoEcra\(\)\) return;/, 'fechada não recua no skip');
  assert.match(ler('src/components/ArtworkLyricsCube.tsx'), /aVista\?letrasGuardadas:null/, 'fechada sem letras montadas');
  // Os nós do voo e do mini-player não se refazem a cada desenho.
  assert.match(leitor, /if \(nosRef\.current\?\.chave !== chaveDosNos\) nosRef\.current = \{ chave: chaveDosNos, nos: criarNos\(\) \};/);
  // A6 (29/11): nem a linha tocada nem o abrir e fechar os refazem; entram por valores.
  const chave = leitor.slice(leitor.indexOf('const chaveDosNos = ['), leitor.indexOf("].join('|');"));
  assert.doesNotMatch(chave, /origemDaEntrada|aberto/, 'a chave dos nós só com a geometria e os modos');
  const nos = leitor.slice(leitor.indexOf('const criarNos = () => {'), leitor.indexOf('const chaveDosNos = ['));
  assert.doesNotMatch(nos, /origemDaEntrada|aberto \?|aberto \|\|/, 'os nós não leem a origem nem o aberto');
  assert.match(nos, /Animated\.multiply\(daOrigem, doMini\)/, 'a reta até à linha tocada, por um valor');
  assert.match(leitor, /origemDx\.setValue\(origem\.x \+ origem\.largura \/ 2 - g\.mini\.x\);/);
  assert.match(leitor, /useLayoutEffect\(\(\) => \{ fechadoV\.setValue\(aberto \? 0 : 1\); \}, \[aberto, fechadoV\]\);/);
  assert.match(leitor, /transform: nos\.miniTransform,/);
  assert.doesNotMatch(leitor, /speed: 14,\s*bounciness: 3/, 'o voo da linha usa a mola do iOS');
  // O mini-player desce para o sítio dele no gesto (subia 12 pt e dava um salto no fim).
  const estado = ler('src/state/transicaoDoLeitor.ts');
  assert.match(estado, /const miniSobe = Animated\.multiply\(\s*Animated\.multiply\(suave\(abertura, 0, 0\.3\), suave\(arrastoVisto, 0\.05, 0\.4, true\)\),\s*suave\(aterrar, 0, 0\.3, true\),\s*\);/);
  // O leitor abre com a música nova, e não com a anterior antes das esperas.
  const store = ler('src/state/player.ts');
  assert.doesNotMatch(store, /if \(shouldExpand && !get\(\)\.expanded\) set\(\{ expanded: true \}\);/);
  assert.match(store, /origemDaFila: origemSeguinte,\s*\.\.\.\(abrir \? \{ expanded: true \} : \{\}\),/);
  // A abertura e o raio NUNCA num `Animated.parallel` (2/10): fechar pelo X
  // desmonta a capa, o React Native pára o raio (fica sem quem o use) e o
  // parallel parava a abertura com ele -- a app de trás ficava escura.
  assert.doesNotMatch(leitor, /Animated\.parallel\(\[ir\(anim, alvo\), ir\(animRaio, alvo\)\]\)/);
  assert.match(leitor, /ir\(anim, alvo\)\.start\(/);
  assert.match(leitor, /else if \(!usePlayer\.getState\(\)\.current\) \{ anim\.setValue\(0\); largarALinha\(\); \}/, 'e sem faixa a abertura nunca fica a meio');
  // O X desce primeiro e só depois fecha a música.
  assert.match(leitor, /setExpanded\(false\);\s*setTimeout\(\(\) => \{ if \(!usePlayer\.getState\(\)\.expanded\) void close\(\); \}, FECHAR_DEPOIS_DE_DESCER_MS\);/);
  // As letras montam-se depois da faixa.
  const cubo = ler('src/components/ArtworkLyricsCube.tsx');
  assert.match(cubo, /\{letras\?<LyricsView key=\{letras\.chave\}/);
});

caso('nenhum hook do PlayerRoot depois do return sem leitor (a 7.4.1 deixava o leitor sem abrir)', () => {
  // Um hook depois do return muda o número de hooks entre "sem faixa" e "com faixa":
  // o React rebenta ("Rendered more hooks") e a BarreiraDeErros discreta esconde o
  // leitor 1,5 s e, à terceira, de vez. Foi o fechadoV da A6 (29/11).
  const leitor = readFileSync(new URL('../src/components/PlayerRoot.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const inicio = leitor.indexOf('export function PlayerRoot() {');
  const retorno = leitor.indexOf('\n  if (!faixaDoLeitor) {\n', inicio);
  const fim = leitor.indexOf('\n}\n', retorno);
  assert.ok(inicio >= 0 && retorno > inicio && fim > retorno, 'o PlayerRoot e o return sem faixa');
  const depois = leitor.slice(retorno, fim).split('\n').filter((l) => /^ {2}(?:const [^=]+= )?use[A-Z]\w*\(/.test(l));
  assert.deepEqual(depois, [], `hooks depois do return: ${depois.join(' / ')}`);
  const antes = leitor.slice(inicio, retorno);
  assert.match(antes, /useLayoutEffect\(\(\) => \{ fechadoV\.setValue\(aberto \? 0 : 1\); \}, \[aberto, fechadoV\]\);/, 'o fechadoV antes do return');
});

caso('a primeira música: as molas de abrir esperam que a thread da interface desenhe o leitor (30/11)', () => {
  // O vídeo do João (30/11): sem música antes, o leitor montava-se inteiro no toque, as molas
  // arrancavam com a thread da interface presa ~130 ms, e a abertura via-se já a meio.
  const fila: Array<() => void> = [];
  const g = globalThis as { requestAnimationFrame?: unknown; cancelAnimationFrame?: unknown };
  const antes = { raf: g.requestAnimationFrame, caf: g.cancelAnimationFrame };
  g.requestAnimationFrame = (cb: () => void) => { fila.push(cb); return fila.length; };
  g.cancelAnimationFrame = (id: number) => { fila[id - 1] = () => {}; };
  try {
    let corridas = 0;
    depoisDoFotograma(() => { corridas++; });
    fila.shift()!();
    assert.equal(corridas, 0, 'um fotograma não chega');
    fila.shift()!();
    assert.equal(corridas, 1, 'corre depois do segundo');
    let cancelada = 0;
    const cancelar = depoisDoFotograma(() => { cancelada++; });
    fila.shift()!();
    cancelar();
    while (fila.length) fila.shift()!();
    assert.equal(cancelada, 0, 'cancelada a meio, não corre');
  } finally {
    g.requestAnimationFrame = antes.raf;
    g.cancelAnimationFrame = antes.caf;
  }

  const leitor = readFileSync(new URL('../src/components/PlayerRoot.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  // Só quando o leitor acabou de se montar; com música a tocar, as molas arrancam já.
  assert.match(leitor, /const acabouDeMontar = temFaixa && !tinhaFaixaNaAbertura\.current;/);
  assert.match(leitor, /if \(acabouDeMontar && alvo\) \{\n\s+esperaDaAbertura\.current = depoisDoFotograma\(/);
  assert.match(leitor, /\n\s+return;\n\s+\}\n\s+arrancar\(\);/, 'sem acabar de montar, arranca no mesmo efeito');
  // A entrada pela linha tocada (é sempre a primeira música) também espera, e lê o destino no arranque.
  assert.match(leitor, /esperaDaOrigem\.current = depoisDoFotograma\(\(\) => \{[\s\S]{0,200}const para = st\.expanded && st\.current \? 1 : 0;/);
  // Uma mudança a meio da espera cancela-a, e desmontar também.
  assert.match(leitor, /esperaDaAbertura\.current\?\.\(\);\n\s+esperaDaAbertura\.current = null;/);
  assert.match(leitor, /esperaDaOrigem\.current\?\.\(\);\n\s+esperaDaOrigem\.current = null;/);
  assert.match(leitor, /useEffect\(\(\) => \(\) => \{ esperaDaAbertura\.current\?\.\(\); esperaDaOrigem\.current\?\.\(\); \}, \[\]\);/);
});

caso('o leitor abre no próprio toque, com a música tocada à vista (30/11)', () => {
  // Os vídeos do João (30/11): ~470 ms do dedo a largar até a abertura começar, e
  // ~100 ms presa no primeiro fotograma. As molas arrancavam no efeito do
  // `expanded`, o último a correr depois dos efeitos dos filhos todos.
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const faixa = { source: 'youtube', sourceId: 'abc', title: 'T', artist: 'A' } as any;
  assert.equal(abrirNoToque(faixa), false, 'sem leitor registado (o PC), abre como sempre');
  const pedidas: unknown[] = [];
  const largar = registarAberturaNoToque((f) => { pedidas.push(f); return true; });
  assert.equal(abrirNoToque(faixa), true);
  assert.deepEqual(pedidas, [faixa]);
  largar();
  assert.equal(abrirNoToque(faixa), false, 'desregistado, não chama ninguém');
  registarAberturaNoToque(() => { throw new Error('x'); });
  assert.equal(abrirNoToque(faixa), false, 'nunca atira para dentro do playTrack');

  const store = ler('src/state/player.ts');
  // Antes de qualquer espera e de qualquer `set` do playTrack.
  const pedido = store.indexOf('!interno && shouldExpand && !get().expanded && abrirNoToque(track) ? esperarQueAFolhaArranque() : null;');
  assert.ok(pedido > 0, 'o playTrack pede a abertura');
  assert.ok(pedido < store.indexOf('pauseMountedSourceBeforeChange(anterior, track, get()._yt);'), 'antes de calar o som velho');
  assert.ok(pedido < store.indexOf('await applyPlaybackAlternative(track)'), 'antes da espera das alternativas');

  const leitor = ler('src/components/PlayerRoot.tsx');
  // A prévia pede-se no toque; as molas arrancam quando ela está no ecrã (1/12).
  assert.match(leitor, /fechadoV\.setValue\(0\);\n[\s\S]{0,800}molasNaPrevia\.current = true;\n\s*redeDaPrevia\.current = setTimeout\(arrancarNaPrevia, ESPERA_MAXIMA_DA_PREVIA_MS\);\n\s*const mostrarAPrevia = [\s\S]{0,150}setPrevia\(faixa\);/);
  // O efeito do `expanded` não as volta a arrancar (perdia a velocidade a meio).
  // (2/12: e se a mola já assentou antes de a música entrar, a prévia sai aí.)
  assert.match(leitor, /if \(alvo && abertaNoToque\.current\) \{\n\s*abertaNoToque\.current = false;\n[\s\S]{0,200}if \(molaDeAbrirAssentou\.current\) largarPrevia\(\);\n\s*return;\n\s*\}/);
  // A grande na prévia assim que está em memória (8/12); a da lista enquanto não.
  assert.match(leitor, /const grandeDaPrevia = useSyncExternalStore\(ouvirCapasGrandes, \(\) => \(emPrevia && vistaMostrada \? capaGrandePronta\(vistaMostrada\) : null\)\);/);
  assert.match(leitor, /const artVisto = emPrevia && vistaMostrada \? \(grandeDaPrevia \?\? capaParaLista\(vistaMostrada\.artworkUrl\) \?\? capaDeRecurso\(vistaMostrada\)\) : artSource;/);
  assert.match(leitor, /if \(alvo\) \{ molaDeAbrirAssentou\.current = true; marcarNaAbertura\('fim'\); largarPrevia\(\); \}/);
  assert.match(leitor, /track=\{faixaVista\}[\s\S]{0,300}artSource=\{artVisto\}/);
  // Sem o playTrack a abrir, volta ao mini; e a primeira música abre como antes.
  assert.match(leitor, /if \(usePlayer\.getState\(\)\.expanded\) return;\n\s*\/\/[^\n]*\n\s*largarEsperasDoToque\(\);\n\s*abertaNoToque\.current = false;\n\s*entrouNoToque\.current = false;\n\s*setPrevia\(null\);\n\s*arrancarMolas\(0\);/);
  assert.match(leitor, /const motivo = !ABRIR_NO_TOQUE \? 'desligado' : Platform\.OS !== 'ios' \? 'plataforma'\n\s*: !st\.current && !ultimaRef\.current \? 'sem-leitor' : st\.expanded \? 'ja-aberto'/);
  // A meio da aterragem (fechou-se a arrastar e tocou-se logo noutra) abre na mesma
  // no toque: a aterragem deixa de contar, como no efeito do `expanded` (30/11).
  assert.match(leitor, /if \(aAterrar\) \{\n\s*aterragemRef\.current\+\+;\n\s*aterrandoRef\.current = false;\n\s*setAterrando\(false\);\n\s*\}/);
  assert.doesNotMatch(leitor, /\|\| aterrandoRef\.current \|\| arrastandoRef\.current/, 'a aterragem já não recusa');
  // Abrir fecha o teclado (28/12): numa conversa a escrever, ele ficava por cima do leitor.
  assert.match(leitor, /registarAberturaNoToque\(\(faixa\) => \{\s*const abriu = abrirNoToqueRef\.current\(faixa\);\s*if \(abriu\) Keyboard\.dismiss\(\);\s*return abriu;\s*\}\), \[\]\);/);
  assert.match(leitor, /useEffect\(\(\) => \{ if \(expanded\) Keyboard\.dismiss\(\); \}, \[expanded\]\);/);
});

caso('a mola de abrir assenta à vista aos ~320 ms, e não aos ~690 do repouso do React Native (1/12)', () => {
  const assenta = tempoAteAssentar(0.5, 0.82);
  assert.ok(assenta >= 280 && assenta <= 360, `${assenta} ms`);
  // A 1,5 % fica de fora o ressalto (~1,1 %); o repouso do RN (0,1 %) chega muito depois.
  assert.ok(tempoAteAssentar(0.5, 0.82, 0.001) > 600);
  // Sem ressalto, a mais lenta demora mais a chegar.
  assert.ok(tempoAteAssentar(0.5, 0.999) > assenta);
  const leitor = readFileSync(new URL('../src/components/PlayerRoot.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(leitor, /const mola = alvo \? \{ \.\.\.molaIOS\(MOLA_DE_ABRIR\.resposta, MOLA_DE_ABRIR\.amortecimento\), \.\.\.REPOUSO_DA_ABERTURA \}/);
});

caso('logoASeguir passa à frente do que está na fila, e larga-se (24/12)', () => {
  const g = globalThis as any, fila: { p: number; f: () => void; fora?: boolean }[] = [];
  g.nativeRuntimeScheduler = {
    unstable_ImmediatePriority: 1,
    unstable_scheduleCallback: (p: number, f: () => void) => { const t = { p, f }; fila.push(t); return t; },
    unstable_cancelCallback: (t: any) => { t.fora = true; },
  };
  try {
    const ordem: string[] = [];
    fila.push({ p: 3, f: () => ordem.push('efeitos do leitor') });
    logoASeguir(() => ordem.push('molas'));
    const largar = logoASeguir(() => ordem.push('largada'));
    assert.deepEqual(ordem, [], 'nunca na mesma tarefa: a prévia ainda não seguiu para o ecrã');
    largar();
    fila.filter((t) => !t.fora).sort((a, b) => a.p - b.p).forEach((t) => t.f());
    assert.deepEqual(ordem, ['molas', 'efeitos do leitor']);
  } finally { delete g.nativeRuntimeScheduler; }
});

caso('a fechar, a capa nunca fica transparente (24/12, o vídeo da 9.3.0)', () => {
  const leitor = readFileSync(new URL('../src/components/PlayerRoot.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const mini = /capaDoMiniAberto = Animated\.add\(aterrar\.interpolate\(\{ inputRange: \[([\d.]+), ([\d.]+)\], outputRange: \[0, 1\]/.exec(leitor)!;
  const grande = /capaGrandeAberto: Animated\.add\(suave\(aterrar, ([\d.]+), ([\d.]+)\), noMini\)/.exec(leitor)!;
  const [m0, m1, g0, g1] = [mini[1], mini[2], grande[1], grande[2]].map(Number) as [number, number, number, number];
  const troco = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  for (let i = 0; i <= 200; i++) {
    const x = i / 200, t = troco(x, g0, g1);
    const deBaixo = troco(x, m0, m1), porCima = 1 - t * t * (3 - 2 * t);
    assert.ok(1 - (1 - deBaixo) * (1 - porCima) > 0.999, `aterrar ${x}: vê-se a lista através da capa`);
  }
  assert.ok(m0 >= 0.6, 'a do mini só acende com a grande já quase sem pose');
});

caso('as molas do toque arrancam com a prévia no ecrã, e a música nova entra logo a seguir (8/12, 24/12)', () => {
  // O vídeo do João a 60 fps (1/12, 7.6.0): a folha aparecia já a ~60 % do caminho e,
  // com ela quase no sítio, ficava ~280 ms parada e saltava. As medições: a música
  // nova na store aos ~110 ms, e a thread que desenha presa ~300 ms a partir dos ~250.
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const leitor = ler('src/components/PlayerRoot.tsx');
  // Na tarefa a seguir à da prévia, sem esperar que o JavaScript fique livre, e com rede se ela não chegar.
  assert.match(leitor, /fotogramaDaPrevia\.current = logoASeguir\(\(\) => \{ fotogramaDaPrevia\.current = null; arrancarNaPrevia\(\); \}\);/);
  assert.match(leitor, /pedirFluidez\(900\);\n\s*arrancarMolas\(1\);\n\s*folhaArrancou\(\);\n\s*\};/);
  // 8/12 (o plano da fluidez): nenhum relógio segura a música até a folha assentar.
  assert.doesNotMatch(leitor, /relogioDoAssentar|MUSICA_ENTRA_EM_MS|avisarQueAssentou/);
  // No toque já não há `arrancarMolas(1)`: só o pedido da prévia.
  const toque = leitor.slice(leitor.indexOf('abrirNoToqueRef.current = (faixa: Track) => {'), leitor.indexOf('const arrancarNaPrevia = () => {'));
  assert.doesNotMatch(toque, /arrancarMolas\(1\)/);
  // O playTrack não espera que a folha ASSENTE (8/12); só que ARRANQUE (24/12, test-folha-antes-da-musica.cjs).
  const store = ler('src/state/player.ts');
  assert.doesNotMatch(store, /esperarQueAssente/);
  // A prévia mostra o coração e a barra da música tocada, e não guarda a de antes.
  assert.match(leitor, /const previaSemAStore = emPrevia && !!previa && chaveDoAtual !== `\$\{previa\.source\}:\$\{previa\.sourceId\}`;/);
  const tem = (trecho: string, msg: string) => assert.ok(leitor.includes(trecho), msg);
  tem('const coracaoAceso = previaSemAStore ? previaGuardada : guardadaAgora;', 'o coração da prévia, depois o da música');
  // 2/12: o coração lido no render (do conjunto local), e o play já a tocar na prévia:
  // nenhum dos dois muda quando a música entra na store.
  tem('const guardadaNoConjunto = useSaved((s) => (current && s.loaded ? s.keys.has(savedKey(current)) : null));', 'o coração lido no render');
  tem('const aTocarNoBotao = isPlaying || previaSemAStore;', 'o play já a tocar na prévia');
  tem("name={aTocarNoBotao ? 'pause' : 'play'}", 'o ícone do play segue a prévia');
  tem('deveGuardar(guardadaAgora)', 'o duplo toque lê o mesmo coração que se vê');
  // A capa grande e o fundo dela quando a folha pára à vista (~710 ms), e não no fim da
  // mola do React Native; a grande começa a chegar no toque; o fundo com o raio da grande.
  // Pela mola nativa e não por um relógio: depois de um fotograma preso ela só avança
  // 64 ms, e o relógio largava a prévia com a folha ainda no ressalto.
  tem('const REPOUSO_DA_ABERTURA = { restDisplacementThreshold: 0.0006, restSpeedThreshold: 0.02 } as const;', 'o repouso da abertura a meio ponto');
  tem('{ ...molaIOS(MOLA_DE_ABRIR.resposta, MOLA_DE_ABRIR.amortecimento), ...REPOUSO_DA_ABERTURA }', 'a mola de abrir usa esse repouso');
  tem("if (alvo) { molaDeAbrirAssentou.current = true; marcarNaAbertura('fim'); largarPrevia(); }", 'a prévia sai no fim da mola');
  tem('if (molaDeAbrirAssentou.current) largarPrevia();', 'e quando a música chega depois de a mola assentar');
  assert.ok(!leitor.includes('setTimeout(() => { relogioDaParada'), 'nenhum relógio a largar a prévia');
  // O repouso escolhido acaba a mola aos ~712 ms de mola, com o salto final abaixo de meio ponto.
  {
    const w = (2 * Math.PI) / 0.5, z = 0.82, wd = w * Math.sqrt(1 - z * z), k = z / Math.sqrt(1 - z * z);
    const x = (t: number) => Math.exp(-z * w * t) * (Math.cos(wd * t) + k * Math.sin(wd * t));
    const v = (t: number) => (x(t + 1e-5) - x(t - 1e-5)) / 2e-5;
    let ultimo = 0;
    for (let ms = 0; ms < 3000; ms++) if (Math.abs(x(ms / 1000)) > 0.0006 || Math.abs(v(ms / 1000)) > 0.02) ultimo = ms;
    assert.ok(ultimo + 1 <= 720 && ultimo + 1 >= 690, `a mola de abrir assenta aos ${ultimo + 1} ms`);
  }
  tem('if (!offline) preCarregarCapasGrandes([comCatalogo(faixa)]);', 'a capa grande pedida no toque (a do catálogo, 20/12)');
  tem('const fundo = desfoqueLeve(vistaMostrada ? (candidatasDaCapaGrande(vistaMostrada)[0] ?? artVisto) : artVisto, 64);', 'o fundo sempre com o raio da grande');
  assert.match(leitor, /aoAlternar=\{previaSemAStore \? undefined : saveCurrentToLibrary\}/);
  assert.match(leitor, /previa=\{previaSemAStore \? previa : null\} \/>/);
  // A capa voa da linha tocada (24/12), medida no toque e posta no commit da prévia.
  assert.match(leitor, /const linha = origemValida\(H\);\n\s*linhaDoToque\.current = reducedMotion \? null : linha;\n\s*limparOrigem\(\);\n[\s\S]{0,500}molasNaPrevia\.current = true;/);
  assert.match(leitor, /toqueDx\.setValue\(o\.x \+ o\.largura \/ 2 - g\.mini\.x\);[\s\S]{0,260}\n  \}, \[previa\]\);/);
  assert.match(leitor, /if \(finished\) \{\n\s*largarALinha\(\);/, 'aberta, a próxima vez parte do mini');
  // E a barra diz a duração que as listas já sabem, em vez de 0:00 até ao som.
  assert.match(leitor, /const durationMs = daStore \|\| \(conhecida \?\? 0\) \* 1000;/);
  assert.match(leitor, /if \(previaSemAStore\) return;[\s\S]{0,120}hapticImpact\(\);\n\s*if \(!deveGuardar\(guardadaAgora\)\) return;/);
  // Os toques param na folha enquanto a música nova não entra.
  assert.match(leitor, /pointerEvents=\{\(expanded \|\| previaSemAStore\) && !aterrando \? 'auto' : 'none'\}/);
  assert.match(leitor, /\{previaSemAStore \? <View style=\{StyleSheet\.absoluteFill\} onStartShouldSetResponder=\{\(\) => true\} \/> : null\}/);
});

// A abertura no toque (state/aberturaNoToque.ts): diz se o leitor abriu, e nunca atira.
{
  const faixa = { source: 'youtube', sourceId: 'abc', title: 'T', artist: 'A' } as any;
  try {
    assert.equal(abrirNoToque(faixa), false, 'sem leitor registado, não abre');
    const largar = registarAberturaNoToque(() => true);
    assert.equal(abrirNoToque(faixa), true);
    const largarOutro = registarAberturaNoToque(() => { throw new Error('rebentou'); });
    assert.equal(abrirNoToque(faixa), false, 'um leitor que rebenta não leva o toque com ele');
    largarOutro();
    largar();
    console.log('  ok - a abertura no toque: abre com o leitor registado, e nunca atira');
  } catch (e) {
    falhas++;
    console.error(`  FALHOU - a abertura no toque: ${(e as Error).message}`);
  }
}

caso('sem música o leitor fica montado, parado, e a seguinte abre no toque (1/12)', () => {
  // O vídeo do João (1/12): depois do X o leitor desmontava-se, e a música seguinte
  // montava-o inteiro no toque: ~650 ms do dedo à capa, com o mini sem capa.
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.match(leitor, /const ultimaRef = useRef<Track \| null>\(null\);\n\s*if \(current\) ultimaRef\.current = current;/);
  assert.match(leitor, /const faixaDoLeitor = current \?\? previa \?\? ultimaRef\.current;\n\s*const parado = !current && !previa;/);
  // Parado: não se vê, não recebe toques nem o VoiceOver, e o motor não monta.
  assert.match(leitor, /style=\{\[StyleSheet\.absoluteFill, parado && styles\.parado\]\} pointerEvents=\{parado \? 'none' : 'box-none'\}\n\s*accessibilityElementsHidden=\{parado\}/);
  assert.match(ler('src/components/PlayerRoot.estilos.tsx'), /parado: \{ opacity: 0 \},/);
  assert.match(leitor, /\{tocaNoMotor && current && <View[^\n]*<MotorDeSom track=\{current\} \/>/);
  // A barra da Jam sem música continua lá, e a folha dela é uma só.
  assert.match(leitor, /\{parado \? barraSemMusica : null\}\n\s*<FolhaDaSessao /);
  assert.equal(leitor.match(/<FolhaDaSessao /g)?.length, 2, 'uma no return sem leitor, outra fora da raiz');
  // A prévia sem música na store, e o voo da linha não corre com as molas a meio.
  assert.match(leitor, /const vista: Track \| null = previa && \(!current\n/);
  assert.match(leitor, /entrouNoToque\.current = !st\.current;/);
  assert.match(leitor, /if \(entrouNoToque\.current\) \{ entrouNoToque\.current = false; limparOrigem\(\); return; \}/);
  // O que o leitor desenha é a do leitor; o que age é a da store.
  assert.match(leitor, /const faixaVista = vistaMostrada \?\? faixaMostrada;/);
  assert.match(leitor, /if \(current\) void alternarDownload\(current\);/);
  assert.doesNotMatch(leitor, /current\.artworkUrl|tituloDaFaixa\(current\)|displayArtist\(current\)/);
});

caso('o leitor do iPhone mostra a música pelo catálogo, como o PC, e toca a crua (20/12)', () => {
  const leitor = readFileSync(new URL('../src/components/PlayerRoot.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  // O que se desenha: a capa grande, o fundo, o título, o artista e o mini.
  assert.match(leitor, /const mostrada = useComCatalogo\(current\);/);
  assert.match(leitor, /const artSource = useSyncExternalStore\(ouvirCapasGrandes, \(\) => mostrada \? capaGrande\(mostrada\) : null\);/);
  assert.match(leitor, /const previaMostrada = useComCatalogo\(previa\);/);
  assert.match(leitor, /const faixaMostrada = \(faixaDoLeitor === current \? mostrada : faixaDoLeitor === previa \? previaMostrada : null\) \?\? faixaDoLeitor;/);
  assert.match(leitor, /\{tituloDaFaixa\(faixaMostrada\)\}/);
  assert.match(leitor, /\{displayArtist\(faixaMostrada\)\}/);
  assert.doesNotMatch(leitor, /tituloDaFaixa\(faixaDoLeitor\)|displayArtist\(faixaDoLeitor\)|faixaDoLeitor\.artworkUrl/, 'nada do que se vê sai da crua');
  // A capa do toque e a da seguinte pedem-se já pelo catálogo.
  assert.match(leitor, /preCarregarCapasGrandes\(\[comCatalogo\(faixa\)\]\)/);
  assert.match(leitor, /void garantirCatalogo\(\[seguinte\]\)\.then\(\(\) => \{ if \(viva\) preCarregarCapasGrandes\(\[comCatalogo\(seguinte\)\]\); \}\);/);
  // O que toca e o que se guarda: a crua.
  assert.match(leitor, /<MotorDeSom track=\{current\} \/>/);
  assert.match(leitor, /<SessaoDoHandoff current=\{current\}/);
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam`); process.exit(1); }
console.log('\nTransição do leitor: todos os casos passaram.');
