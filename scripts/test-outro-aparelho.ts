/**
 * O outro aparelho a tocar (1/11, `docs/continuar-aqui-maquete.html`): o aviso
 * é só a chegada, o X marca a sessão como vista (já não cala 15 min), e fica um
 * sítio a que se volta -- o botão na barra do PC, a lingueta e o mini do
 * iPhone. Tudo lê a mesma sessão: nada de pedidos novos. As regras são puras
 * (`lib/handoff.ts`); a ligação lê-se como TEXTO.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-outro-aparelho.ts
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { deveAvisar, marcaDoAparelho, vistosQueFicam, type RemoteSession } from '../src/lib/handoff.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok    ${nome}`); }
  catch (e) { falhas++; console.log(`  FALHA ${nome}\n        ${(e as Error).message}`); }
}
// Os finais de linha do Windows (o CI faz checkout com CRLF): tudo em LF.
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

const sessao = (deviceId: string): RemoteSession => ({
  deviceId, deviceName: '', deviceKind: 'desktop',
  track: { source: 'youtube', sourceId: 'x', title: 'Song', artist: 'Artist', album: null, artworkUrl: null, durationSeconds: 161 },
  queue: [], queueIndex: 0, positionMs: 0, isPlaying: true, updatedAt: new Date(0).toISOString(), idadeMs: 0, lidaEm: 0, ritmo: 1,
} as RemoteSession);

console.log('\no X marca como visto');
caso('uma oferta por ver avisa; vista, não', () => {
  assert.equal(deveAvisar(sessao('pc'), []), true);
  assert.equal(deveAvisar(sessao('pc'), ['pc']), false);
  assert.equal(deveAvisar(null, []), false);
});
caso('o visto fica enquanto a sessão desse aparelho fica, e sai quando ela sai', () => {
  assert.deepEqual(vistosQueFicam(['pc'], sessao('pc')), ['pc']);
  assert.deepEqual(vistosQueFicam(['pc'], null), [], 'parou de vez: da próxima vez avisa outra vez');
  assert.deepEqual(vistosQueFicam(['pc'], sessao('ipad')), []);
});

console.log('\na ligação');
const sync = ler('src/lib/sessionSync.ts');
caso('o X chama o verOAviso, e os 15 min ficam só para quem assume', () => {
  assert.match(sync, /const dismiss = useCallback\(\(\) => \{\n\s+if \(oferta\) verOAviso\(oferta\.deviceId\);/);
  assert.match(sync, /dismissDevice\(session\.deviceId\);/, 'o takeOverSession continua a silenciar a origem');
  assert.match(sync, /useOutroAparelho\.setState\(oferta \? \{ oferta, aviso \} : \{ oferta: null, aviso: false, aberto: false, leitor: false \}\);/);
});
caso('uma só leitura das sessões: o hook só se chama nos dois avisos', () => {
  const todos = (pasta: string): string[] => readdirSync(pasta).flatMap((n) => {
    const f = join(pasta, n);
    return statSync(f).isDirectory() ? todos(f) : /\.tsx?$/.test(n) ? [f.replace(/\\/g, '/')] : [];
  });
  const chamam = todos('src').filter((f) => /useHandoffSession\(\)/.test(ler(f)) && !f.endsWith('lib/sessionSync.ts'));
  assert.deepEqual(chamam.sort(), ['src/components/HandoffBanner.tsx', 'src/components/HandoffBanner.web.tsx']);
  for (const f of ['src/components/OutroAparelho.tsx', 'src/components/LeitorDoOutroAparelho.tsx', 'src/desktop/OutroAparelho.web.tsx', 'src/state/outroAparelho.ts', 'src/lib/comandarOutro.ts']) {
    assert.ok(!/fetchOtherSessions|supabase\./.test(ler(f)), `${f} não vai à rede por si`);
  }
});
caso('PC: o botão com o nome do aparelho na barra, e a barra dele sem nada a tocar aqui', () => {
  const casca = ler('src/desktop/casca.web.tsx');
  // Sem música aqui, a barra é a do outro aparelho (com o lugar da de cá a fechar-se antes, 22/11).
  assert.match(casca, /if \(!p\.current\) return <>\{saidaDaBarra\}<BarraDoOutroAparelho \/><\/>;/);
  assert.match(casca, /<BotaoDoOutroAparelho \/>\n\s+<BarraDoVolume \/>/);
  const aviso = ler('src/components/HandoffBanner.web.tsx');
  assert.match(aviso, /if \(!session \|\| !aviso\) return null;/);
  assert.match(aviso, /document\.getElementById\(ID_DO_BOTAO\)/, 'o X voa para o botão');
  assert.match(aviso, /prefers-reduced-motion: reduce/);
});
caso('iPhone: a lingueta com música aqui, o mini do outro sem ela, e a folha', () => {
  const doca = ler('src/components/Doca.tsx');
  assert.match(doca, /\{modo === 'separadores' && comMusicaNaLoja \? <LinguetaDoOutroAparelho alturaDoVidro=\{altura\} \/> : null\}/);
  assert.match(doca, /\{modo !== 'escondida' && !comMusicaNaLoja \? <MiniDoOutroAparelho \/> : null\}/);
  assert.match(doca, /const temMusica = \(comMusicaNaLoja && !aFechar\) \|\| \(doOutro && !comMusicaNaLoja\);/);
  assert.match(ler('src/navigation/RootNavigator.tsx'), /<HandoffBanner \/>[\s\S]{0,200}<FolhaDoOutroAparelho \/>/);
  const aviso = ler('src/components/HandoffBanner.tsx');
  assert.match(aviso, /if \(!session \|\| !musica \|\| !aviso \|\| expanded\) return null;/);
  assert.ok(!/Control .* from here/.test(aviso), 'a linha solta "Control PC from here" saiu');
});
caso('iPhone: a música do PC mostra-se como o PC a mostra, pelo catálogo, e toca-se a crua (20/12)', () => {
  const estado = ler('src/state/outroAparelho.ts');
  assert.match(estado, /export function useMusicaDoOutroAparelho\(sessao: RemoteSession \| null \| undefined\): Track \| null \{/);
  // Só o PC: um iPhone mostra-se como se mostra (o leitor dele já passa pelo catálogo).
  assert.match(estado, /const doPc = sessao\?\.deviceKind === 'desktop' && !!faixa;/);
  assert.match(estado, /const mostrada = useComCatalogo\(doPc \? faixa : null\);/);
  assert.match(estado, /return doPc \? mostrada : faixa;/);
  // O hook pede o catálogo da primeira vez, e um episódio não se procura lá.
  const catalogo = ler('src/state/catalogoDeFaixas.ts');
  assert.match(catalogo, /const chave = faixa && faixa\.source !== 'podcast' && faixa\.source !== 'local' \? chaveDoCatalogo\(faixa\.source, faixa\.sourceId\) : '';/);
  assert.match(catalogo, /if \(chave && faixa\) void garantirCatalogo\(\[faixa\]\);/);
  const aviso = ler('src/components/HandoffBanner.tsx');
  const outro = ler('src/components/OutroAparelho.tsx');
  const leitor = ler('src/components/LeitorDoOutroAparelho.tsx');
  for (const [f, t] of [['HandoffBanner', aviso], ['OutroAparelho', outro], ['LeitorDoOutroAparelho', leitor]] as const) {
    assert.ok(!/(?:session|oferta|sessao)\.track\.artworkUrl/.test(t), `${f}: a capa vem da música do outro, não da faixa crua`);
    assert.ok(!/(?:tituloDaFaixa|displayArtist)\((?:session|oferta|sessao)\.track\)/.test(t), `${f}: o título e o artista também`);
  }
  assert.equal(outro.match(/useMusicaDoOutroAparelho\(oferta\)/g)?.length, 3, 'a lingueta, o mini e a folha');
  // O coração guarda a faixa crua, como o "Continue here" a toca.
  assert.match(leitor, /<BotaoGuardar track=\{sessao\.track\}/);
});
caso('iPhone: o mini do PC é um disco com o anel e a marca, com o artista por baixo, e abre o leitor (20/12)', () => {
  const outro = ler('src/components/OutroAparelho.tsx');
  const mini = outro.slice(outro.indexOf('export function MiniDoOutroAparelho'), outro.indexOf('export function FolhaDoOutroAparelho'));
  assert.match(mini, /<DiscoDoOutroAparelho capa=\{capa\} fracao=\{fracao\}/);
  assert.match(mini, /marca=\{marcaDoAparelho\(oferta\)\}/);
  assert.match(mini, /<Text numberOfLines=\{1\} style=\{estilos\.miniArtista\}>\{displayArtist\(musica\)\}<\/Text>/);
  assert.doesNotMatch(mini, />Playing on \{nome\}</, 'o "Playing on PC" escrito saiu: o disco já diz onde toca');
  assert.match(mini, /accessibilityLabel=\{`Playing on \$\{nome\}: /, 'o VoiceOver continua a dizer onde toca');
  assert.match(mini, /abrirLeitorDoOutroAparelho\(\)/);
  assert.doesNotMatch(mini, /abrirOutroAparelho\(\)/);
  // A lingueta (com música aqui e lá) volta a abrir o aviso, que se recolhe sozinho (20/12, a B).
  const lingueta = outro.slice(outro.indexOf('export function LinguetaDoOutroAparelho'), outro.indexOf('export function MiniDoOutroAparelho'));
  assert.match(lingueta, /reverOAviso\(oferta\.deviceId\)/);
  assert.doesNotMatch(lingueta, /abrirOutroAparelho\(\)/);
  assert.equal(marcaDoAparelho(sessao('pc')), 'PC');
  assert.equal(marcaDoAparelho({ deviceKind: 'phone', deviceName: 'iPad' } as RemoteSession), 'iPad');
});
caso('iPhone: o ⏯ do PC muda no toque e volta atrás sozinho', () => {
  const outro = ler('src/components/OutroAparelho.tsx');
  assert.match(outro, /useEffect\(\(\) => \{ if \(aviso\) setPedido\(null\); \}, \[aviso\]\);/, 'um pedido recusado volta atrás');
  assert.match(outro, /const t = setTimeout\(\(\) => setPedido\(null\), 4000\);/, 'sem resposta, volta ao que a sessão diz');
  assert.match(outro, /onPress=\{\(\) => \{ hapticSelection\(\); alternar\(\); \}\}/);
});
caso('iPhone: o leitor do PC diz onde toca, sem se confundir com o de cá (a V3)', () => {
  const leitor = ler('src/components/LeitorDoOutroAparelho.tsx');
  assert.match(leitor, /\{aTocar \? `Playing on \$\{nome\}` : `Paused on \$\{nome\}`\}/, 'a pílula no lugar do "Playing from"');
  assert.equal((leitor.match(/style=\{\[StyleSheet\.absoluteFill, estilos\.semCor\]\}/g) ?? []).length, 2, 'a capa e o fundo sem cor');
  assert.match(leitor, /semCor: \{ backgroundColor: '#808080', mixBlendMode: 'saturation' \}/);
  assert.match(leitor, /`Controlling Duotone on \$\{nome\}`/);
  // O "Play here" faz som: a pílula de metal, com o detente (20/12, a fase 7).
  assert.match(leitor, /<PilulaDeMetal icone="phone-portrait-outline" rotulo="Play here" onPress=\{\(\) => void continuarAqui\(\)\} \/>/);
  assert.match(leitor, /comandar\(tipo\)/, 'os botões comandam o outro aparelho');
  assert.doesNotMatch(leitor, /usePlayer|state\/player/, 'nada toca aqui sem o "Play here"');
  assert.match(ler('src/navigation/RootNavigator.tsx'), /<FolhaDoOutroAparelho \/>[\s\S]{0,200}<LeitorDoOutroAparelho \/>/);
  // Some a sessão (ou passa para aqui): o leitor fecha, e não reabre sozinho com a próxima.
  assert.match(ler('src/lib/sessionSync.ts'), /useOutroAparelho\.setState\(\{ aberto: false, leitor: false \}\);\r?\n\s+if \(oferta\) await takeOverSession\(oferta\);/);
});
caso('o leitor do iPhone (Now Playing e o mini de cá) não mudou', () => {
  assert.ok(!/OutroAparelho|outroAparelho/.test(ler('src/components/PlayerRoot.tsx')));
});

caso('iPhone: o cartão do PC recolhe sozinho ao fim de 4 s, e a lingueta volta a abri-lo (20/12, a B)', () => {
  const aviso = ler('src/components/HandoffBanner.tsx');
  // A conta: 4 s, ou 15 s com o VoiceOver; um toque no cartão recomeça-a.
  assert.match(aviso, /contar\(leitor \? 15_000 : 4_000\)/);
  assert.match(aviso, /relogio = setTimeout\(\(\) => recolher\(false\), ms\)/);
  assert.match(aviso, /onTouchStart=\{\(\) => setMexido\(\(n\) => n \+ 1\)\}/);
  assert.match(aviso, /\}, \[visivel, session\?\.deviceId, mexido, recolher\]\);/);
  // O X usa o mesmo caminho, com o háptico; a conta não.
  assert.match(aviso, /onPress=\{\(\) => recolher\(true\)\}/);
  assert.match(aviso, /if \(aRecolher\.current\) return;/, 'o X e a conta não recolhem duas vezes');
  // A animação refinada: sem encolher para um ponto.
  assert.doesNotMatch(aviso, /outputRange: \[1, 0\.2\]/);
  assert.match(aviso, /Easing\.bezier\(0\.3, 0, 0\.8, 0\.15\)/);
  // Os hooks vêm antes do return null.
  assert.ok(aviso.indexOf('const recolher = useCallback') < aviso.indexOf('if (!session || !musica || !aviso || expanded) return null;'));
  // Rever o aviso tira o aparelho dos vistos, e o deveAvisar volta a dar true.
  const estado = ler('src/state/outroAparelho.ts');
  assert.match(estado, /export function reverOAviso\(deviceId: string\): void \{/);
  assert.match(estado, /vistos: vistos\.filter\(\(id\) => id !== deviceId\)/);
  assert.equal(deveAvisar(sessao('pc'), []), true);
});

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\ntudo certo');
