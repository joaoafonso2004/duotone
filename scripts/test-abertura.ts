/**
 * A abertura (o eclipse, 26/12): o guião de `lib/abertura.ts`, as imagens de `assets/abertura`, e os
 * dois que o tocam (o Swift e o `Abertura.web.tsx`) têm de concordar. Nada os liga a não ser isto.
 *
 * O que mais se prende aqui é o que a faz não encravar: imagens paradas, com os quadros já feitos, e
 * só `transform` e `opacity`. A geometria do logo confere-a o `gerar-abertura.py --verificar`.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import {
  ABERTURA, FUNDO_DA_ABERTURA, LOGO, LUZ_NO_FIM, TAMANHOS, VAZIO_FEITO_MS, comoSair, escalaParaAbrir, guiaoDaAbertura, ladoDaAbertura, raioDaAbertura,
  type Peca, type Quadros,
} from '../src/lib/abertura.ts';

let bad = 0;
const check = (label: string, cond: boolean, extra = '') => {
  if (!cond) bad++;
  console.log(`  ${cond ? 'ok   ' : 'FALHA'} ${label}${extra ? '  -> ' + extra : ''}`);
};
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const semComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

// ---------------------------------------------------------------- os tempos
// Com 1000 + 450 ms o João achou-a um segundo comprida demais (27/12). Não volta a crescer.
check('o logo está feito depressa', ABERTURA.animacaoMs <= 600, `${ABERTURA.animacaoMs} ms`);
check('e a app toda à vista ao fim de um segundo', ABERTURA.animacaoMs + ABERTURA.saidaMs <= 1000, `${ABERTURA.animacaoMs + ABERTURA.saidaMs} ms`);
check('o teto e a espera pelas imagens não cresceram', ABERTURA.tetoMs <= 4000 && ABERTURA.esperaPelasImagensMs <= 1500);

// ---------------------------------------------------------------- as imagens
/** O tamanho de um WebP com alfa (o cabeçalho VP8X), e se é animado. */
function webp(b: Buffer) {
  const certo = b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 16) === 'WEBPVP8X';
  const u24 = (o: number) => b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16);
  return { certo, alfa: (b[20]! & 0x10) !== 0, animado: (b[20]! & 0x02) !== 0, w: u24(24) + 1, h: u24(27) + 1 };
}
const nomes = Object.keys(TAMANHOS) as (keyof typeof TAMANHOS)[];
const lista = ler('src/lib/imagensDaAbertura.ts');
let peso = 0, memoria = 0;
for (const nome of nomes) {
  const caminho = new URL(`../assets/abertura/${nome}.webp`, import.meta.url);
  if (!existsSync(caminho)) { check(`existe a ${nome}`, false); continue; }
  const b = readFileSync(caminho), i = webp(b), [w, h] = TAMANHOS[nome];
  peso += b.length; memoria += i.w * i.h * 4;
  check(`${nome}: parada, com alfa, na proporção do guião e pedida`,
    i.certo && i.alfa && !i.animado && Math.abs(i.w / i.h - w / h) < 0.02 && lista.includes(`assets/abertura/${nome}.webp`), `${i.w}x${i.h}`);
}
check('não há imagens a mais', readdirSync(new URL('../assets/abertura', import.meta.url)).length === nomes.length);
// Abrem-se todas antes de começar: é o que a abertura custa ao arranque.
check('pesam pouco', peso <= 300 * 1024, `${(peso / 1024).toFixed(0)} KB`);
check('e abertas também', memoria <= 16 * 1024 * 1024, `${(memoria / 1048576).toFixed(1)} MB`);

// ---------------------------------------------------------------- o guião
const ECRAS = [[393, 852, true], [320, 568, true], [440, 956, true], [1280, 772, false], [1920, 1080, false], [3440, 1440, false], [900, 600, false]] as const;
const todas = (p: Peca): Peca[] => [p, ...(p.filhos ?? []).flatMap(todas)];
const CHAVES = ['x', 'y', 'escala', 'escalaX', 'rodar', 'opacidade'] as const;
const certos = (q: Quadros) => q.t[0] === 0 && q.t[q.t.length - 1] === 1 && q.t.every((t, i) => i === 0 || t > q.t[i - 1]!)
  && CHAVES.every((k) => !q[k] || (q[k]!.length === q.t.length && q[k]!.every(Number.isFinite)))
  && (q.opacidade ?? []).every((o) => o >= 0 && o <= 1);
for (const [w, h, pequeno] of ECRAS) {
  const g = guiaoDaAbertura(w, h, pequeno), pecas = [...todas(g.peca), ...todas(g.parado)];
  const quadros = [...pecas.flatMap((p) => [p.entrada, p.saida]), g.assentar].filter((q): q is Quadros => !!q);
  check(`${w}x${h}: os quadros estão certos`, quadros.every(certos), `${quadros.length} séries`);
  check(`${w}x${h}: e o pedido é pequeno`, JSON.stringify(g).length <= 64 * 1024 && pecas.length <= 40, `${(JSON.stringify(g).length / 1024).toFixed(0)} KB, ${pecas.length} peças`);
}

const g = guiaoDaAbertura(393, 852, true), pecas = todas(g.peca);
const daImagem = (nome: string) => pecas.filter((p) => p.imagem === nome);
/** O valor de uma série a um instante da entrada, em ms. */
const aos = (q: Quadros, k: (typeof CHAVES)[number], ms: number) => {
  const t = ms / g.entradaMs, i = Math.max(1, q.t.findIndex((x) => x >= t)), a = q.t[i - 1]!, b = q.t[i]!;
  return q[k]![i - 1]! + (q[k]![i]! - q[k]![i - 1]!) * ((t - a) / (b - a));
};
check('a entrada dura para lá do teto (com a rede lenta a luz nunca pára)', g.entradaMs >= ABERTURA.tetoMs + 1000, `${g.entradaMs} ms`);
{
  const leque = daImagem('leque')[1]!.entrada!, metal = daImagem('metal')[1]!.entrada!, fio = daImagem('fio')[0]!.entrada!;
  const anda = (q: Quadros) => { const r = [1500, 2000, 2500, 3000, 3500, 4000].map((ms) => aos(q, 'rodar', ms)); return Math.max(...r) - Math.min(...r); };
  check('à espera, a luz anda e o metal fica quieto', anda(leque) > 0.3 && anda(fio) > 2
    && Math.abs(aos(metal, 'x', 2600) - aos(metal, 'x', ABERTURA.animacaoMs)) < 0.01);
  // O `logo.webp` tem esta luz pintada: noutra, via-se a troca ao sair.
  const feito = ABERTURA.animacaoMs;
  const e = daImagem('leque')[0]!.entrada!;
  check('acaba com a luz que está pintada no logo',
    Math.abs(aos(e, 'rodar', feito) - LUZ_NO_FIM.lequeE) < 0.02 && Math.abs(aos(leque, 'rodar', feito) - LUZ_NO_FIM.lequeD) < 0.02
    && Math.abs(aos(fio, 'rodar', feito) - LUZ_NO_FIM.fioAngulo) < 0.02 && Math.abs(aos(leque, 'opacidade', feito) - LUZ_NO_FIM.lequeNoFim) < 0.02);
  // E o logo já está no sítio quando a saída começa: o que sobra de um disco para o lugar não se vê.
  check('o metal chegou ao sítio', Math.abs(aos(metal, 'x', feito - 40)) < 0.5, aos(metal, 'x', feito - 40).toFixed(2));
  // Nada salta: nenhum quadro dos 120 por segundo muda a luz de repente. O arco nasce como um ponto.
  const saltos = pecas.filter((p) => p.imagem !== 'arco').flatMap((p) => (p.entrada?.opacidade ?? []).slice(1, 73).map((o, i) => Math.abs(o - p.entrada!.opacidade![i]!)));
  check('nada acende nem se apaga aos saltos', Math.max(...saltos) < 0.28, Math.max(...saltos).toFixed(2));
}

// ---------------------------------------------------------------- a saída pelo vazio
/** O ponto (em `u`, do meio do logo) está dentro do vazio? É dentro dos dois círculos que cortam. */
const noVazio = (x: number, y: number) => Math.hypot(x - LOGO.corteEx, y - LOGO.corteEy) <= LOGO.corteEr && Math.hypot(x - LOGO.corteDx, y - LOGO.corteDy) <= LOGO.corteDr;
for (const [w, h, pequeno] of ECRAS) {
  const u = raioDaAbertura(w, h), escala = guiaoDaAbertura(w, h, pequeno).peca.saida!.escala!;
  const cantos = (e: number) => [-1, 1].every((sx) => [-1, 1].every((sy) => noVazio((sx * w) / 2 / u / e, (sy * h) / 2 / u / e)));
  check(`${w}x${h}: no fim os quatro cantos já passaram pelo vazio`, cantos(escala.at(-1)!) && !cantos(1), `${escala.at(-1)!.toFixed(1)}x`);
  check(`${w}x${h}: e o logo só cresce`, escala[0] === 1 && escala.every((e, i) => i === 0 || e >= escala[i - 1]!));
}
check('medidas impossíveis não dão NaN', escalaParaAbrir(0, 0, 0) === 1 && Number.isFinite(escalaParaAbrir(-5, 100, 70)));
check('o logo tem o tamanho de antes', ladoDaAbertura(393, 852) === 236 && ladoDaAbertura(1920, 1080) === 320);
check('a app assenta no lugar, e acaba lá', g.assentar.escala!.at(-1) === 1 && g.assentar.escala![0]! >= 0.9 && g.assentar.escala!.every((e) => e <= 1.0001));
check('e assentar não passa de um instante depois da saída', ABERTURA.assentarMs - ABERTURA.saidaMs <= 250);

check('com menos movimento não há ampliação', comoSair(5000, true) === 'desvanecer' && todas(g.parado).length === 1);
check('um toque cedo, ou sem ter começado, desvanece', comoSair(200, false) === 'desvanecer' && comoSair(null, false) === 'desvanecer');
check('a tempo, sai pelo vazio', comoSair(ABERTURA.animacaoMs, false) === 'vazio' && VAZIO_FEITO_MS < ABERTURA.animacaoMs);

// ---------------------------------------------------------------- quem o toca
const swift = ler('modules/duotone-abertura/ios/DuotoneAberturaModule.swift'), lib = ler('src/lib/abertura.ts');
const camposDoSwift = (nome: string) => [...swift.match(new RegExp(`struct ${nome}: Decodable \\{([\\s\\S]*?)\\n\\}`))![1]!.matchAll(/var (\w+): ([^\n]+)/g)].map((m) => `${m[1]}${m[2]!.trim().endsWith('?') ? '?' : ''}`).sort();
const camposDoTipo = (nome: string) => [...semComentarios(lib.match(new RegExp(`export type ${nome} = \\{([\\s\\S]*?)\\n\\};`))![1]!).matchAll(/(\w+)(\??):/g)].map((m) => `${m[1]}${m[2]}`).sort();
// Um campo a mais ou a menos e o iPhone não lê o guião: não havia abertura, sem erro nenhum.
for (const [tipo, estrutura] of [['Quadros', 'QuadrosDaAbertura'], ['Peca', 'PecaDaAbertura'], ['Guiao', 'GuiaoDaAbertura']]) {
  check(`o Swift lê o ${tipo} inteiro`, camposDoSwift(estrutura!).join() === camposDoTipo(tipo!).join(), camposDoSwift(estrutura!).join(' '));
}
const [r, gr, b] = [1, 3, 5].map((i) => parseInt(FUNDO_DA_ABERTURA.slice(i, i + 2), 16));
check('o fundo é o mesmo no Swift', swift.includes(`UIColor(red: ${r} / 255, green: ${gr} / 255, blue: ${b} / 255`));
check('o Swift anda no Core Animation e abre as imagens fora da thread principal',
  /CAKeyframeAnimation\(/.test(swift) && /concurrentPerform/.test(swift) && !/CADisplayLink|Timer\.|UIView\.animate/.test(swift));

const ios = semComentarios(ler('src/components/Abertura.tsx')), pc = semComentarios(ler('src/components/Abertura.web.tsx'));
check('o iPhone não anima nada no JavaScript', !/Animated|requestAnimationFrame|setInterval/.test(ios));
check('sem o módulo no binário não há abertura', /useFasesDaAbertura\(AberturaNativa != null\)/.test(ios));
check('o PC também não', !/Animated|requestAnimationFrame|setInterval/.test(pc) && /\.animate\(/.test(pc));
{
  const quadro = pc.slice(pc.indexOf('const quadro: Keyframe'), pc.indexOf('return quadro;'));
  const mexe = [...quadro.matchAll(/quadro\.(\w+) =/g)].map((m) => m[1]).sort().join();
  check('e só mexe em transform e opacity (é o compositor que os anda)', mexe === 'opacity,transform', mexe);
}
check('a app volta ao normal depois (sem a camada à parte)', (pc.match(/willChange = ''/g) ?? []).length === 3);

const fases = ler('src/hooks/useFasesDaAbertura.ts');
check('só sai com a animação feita e a sessão lida, ou no teto', /if \(\(tocou && pronta\) \|\| desistiu\) sair\(\)/.test(fases));
check('os avisos esperam enquanto está à frente', /if \(saida === ''\) \{ useAbertura\.setState\(\{ aFrente: true \}\)/.test(fases));
// O React Native só entrega a saída ao iOS no fim da tarefa. O resto acordado na mesma tarefa
// segurava-a uns 0,4 s, com o logo parado.
check('e o resto da app só acorda depois de a saída ir a caminho',
  /setTimeout\(\(\) => useAbertura\.setState\(\{ aFrente: false \}\), ACORDAR_O_RESTO_MS\)/.test(fases));

// A seda dos botões compila na placa a meio da entrada. Perguntar-lhe seja o que for antes de estar
// pronta prendia a página e a placa uns 300 ms, com a abertura parada (medido a 26/12).
{
  const seda = ler('src/desktop/sedaDosBotoes.web.ts');
  const laco = seda.slice(seda.indexOf('function laco('), seda.indexOf('function acordar('));
  check('a seda dos botões espera pela placa sem a prender',
    /COMPLETION_STATUS_KHR/.test(seda) && laco.indexOf('fita.pronta()') > 0 && laco.indexOf('fita.pronta()') < laco.indexOf('fita.desenhar('));
}

console.log(bad ? `\n  ${bad} falha(s)` : '\n  Todos os casos passaram.');
process.exit(bad ? 1 : 0);
