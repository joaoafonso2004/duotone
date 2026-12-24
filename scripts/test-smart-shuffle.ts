import {
  A_CADA,
  chavesDaSugestao,
  chavesRecentesDoSmartShuffle,
  DIAS_SEM_REPETIR,
  foiSugeridaRecentemente,
  intervaloParaALista,
  juntarHistoricos,
  lerHistoricoDoSmartShuffle,
  modoDeShuffle,
  instanteDaNaoOuvida,
  lugaresDasSugestoes,
  proximoModo,
  registarNoHistoricoDoSmartShuffle,
  rotuloDoModo,
  type ModoDeShuffle,
} from '../src/lib/smartShuffle.ts';
import { stepIndex, trackKey } from '../src/lib/shuffle.ts';
import type { Track } from '../src/types.ts';

let mau = 0;
const check = (rotulo: string, ok: boolean, extra = '') => {
  if (!ok) mau++;
  console.log(`  ${ok ? 'ok   ' : 'FALHA'} ${rotulo}${extra ? '  -> ' + extra : ''}`);
};
const eq = (rotulo: string, veio: unknown, esperado: unknown) =>
  check(rotulo, veio === esperado, veio === esperado ? '' : `esperado "${esperado}", veio "${veio}"`);

console.log('\no ciclo do botao');
eq('off vai para normal', proximoModo('off'), 'normal');
eq('normal vai para inteligente', proximoModo('normal'), 'inteligente');
eq('inteligente volta a off', proximoModo('inteligente'), 'off');
// Tres carregadelas voltam ao principio: o botao tem de ser um ciclo fechado,
// senao nao se consegue desligar sem ir as definicoes.
eq('tres carregadelas voltam ao inicio',
  proximoModo(proximoModo(proximoModo('off'))), 'off');

console.log('\no modo a partir do estado guardado');
eq('desligado', modoDeShuffle(false, false), 'off');
// O "inteligente" so existe COM shuffle ligado. Guardado sozinho nao vale.
eq('inteligente sem shuffle nao conta', modoDeShuffle(false, true), 'off');
eq('ligado e normal', modoDeShuffle(true, false), 'normal');
eq('ligado e inteligente', modoDeShuffle(true, true), 'inteligente');

console.log('\nonde entram as sugestoes');
const lugares = (porVir: string, desde: number, intervalo: number, podeNoFim = false) =>
  lugaresDasSugestoes({ porVir: [...porVir].map((c) => c === 'S'), desde, intervalo, podeNoFim }).join(',');
eq('nunca a seguir a primeira, e de quatro em quatro', lugares('.'.repeat(30), 1, 4), '3,7,11,15,19,23');
eq('o intervalo ja passou: logo a seguir', lugares('..........', 4, 4), '0,4,8');
eq('conta a partir das que ja la estao', lugares('...S..........', 1, 4), '8,12');
eq('com seis a vista nao falta nenhuma', lugares('S....S....S....S....S....S.........', 1, 4), '');
eq('lista curta: uma sim, uma nao', lugares('...', 1, 1), '0,1,2');
eq('nunca encosta a uma que ja vem ai', lugares('S....', 9, 4), '');
eq('a lista acaba e pode continuar', lugares('', 1, 1, true), '0,0,0');
eq('a lista acaba e nao pode', lugares('', 1, 1), '');
eq('um intervalo invalido nao poe a cada musica', lugares('.....', 1, 0), '3');
// A frequencia importa: uma em cada duas deixa de ser a playlist do
// utilizador, uma em cada dez nao se nota.
check('o intervalo esta entre 3 e 6', A_CADA >= 3 && A_CADA <= 6, String(A_CADA));

console.log('\na memória entre dias e uploads');
const DIA = 24 * 60 * 60 * 1000;
const AGORA = Date.UTC(2026, 8, 13, 12);
const maskOffA = chavesDaSugestao('youtube:video-a', 'future', 'mask off');
const maskOffB = chavesDaSugestao('youtube:video-b', 'future', 'mask off');
const historico = registarNoHistoricoDoSmartShuffle([], [maskOffA], AGORA);
check('guarda o upload e a identidade da música', historico[0]?.chaves.length === 2,
  historico[0]?.chaves.join(','));
const aos29Dias = chavesRecentesDoSmartShuffle(historico, AGORA + 29 * DIA);
check('outro upload da mesma música fica bloqueado durante 30 dias',
  foiSugeridaRecentemente(maskOffB, aos29Dias));
const aos31Dias = chavesRecentesDoSmartShuffle(historico, AGORA + 31 * DIA);
check('depois da janela pode voltar', !foiSugeridaRecentemente(maskOffB, aos31Dias));
eq('a janela está presa a 30 dias', DIAS_SEM_REPETIR, 30);
const naoOuvida = registarNoHistoricoDoSmartShuffle([], [maskOffA], AGORA, instanteDaNaoOuvida(AGORA));
check('uma que nunca tocou fica de fora 2 dias', foiSugeridaRecentemente(maskOffB, chavesRecentesDoSmartShuffle(naoOuvida, AGORA + 2 * DIA)));
check('e ao 4.º já pode voltar', !foiSugeridaRecentemente(maskOffB, chavesRecentesDoSmartShuffle(naoOuvida, AGORA + 4 * DIA)));
check('persistência estragada não entra no histórico',
  lerHistoricoDoSmartShuffle([{ em: 'ontem', chaves: ['x'] }, null], AGORA).length === 0);

// A memória que vem da conta: o que o outro aparelho sugeriu tem de somar.
const doIphone = registarNoHistoricoDoSmartShuffle([], [maskOffA], AGORA - DIA);
const doPc = registarNoHistoricoDoSmartShuffle([], [chavesDaSugestao('youtube:outra', 'artista', 'outra')], AGORA);
const juntos = juntarHistoricos(doIphone, doPc, AGORA);
eq('juntar dois aparelhos fica com as duas', juntos.length, 2);
eq('a mais recente primeiro', juntos[0]?.chaves[0], 'youtube:outra');
eq('juntar outra vez o mesmo não duplica', juntarHistoricos(juntos, doPc, AGORA).length, 2);
eq('o que vem estragado da conta não parte nada', juntarHistoricos(doPc, { lixo: true }, AGORA).length, 1);

console.log('\na fila depois de a sugestao entrar');
// REGRESSAO. O `next()` lia a fila ANTES de mandar intercalar a sugestao e
// depois continuava com essa copia. O percurso ja conhecia a chave nova e a
// fila velha nao, e daí duas coisas: o `stepIndex` nao encontrava a chave e
// devolvia null (a sugestao era saltada, e ia-se parar ao radio do fim da
// fila), e o `playTrack` -- que recebe a fila por argumento e a grava por
// cima -- apagava a sugestao que acabara de entrar. O modo parecia funcionar
// duas ou tres vezes, que eram as semeadas ao ligar, e calava-se.
const faixa = (id: string): Track => ({
  source: 'youtube', sourceId: id, title: id, artist: null,
  album: null, artworkUrl: null, durationSeconds: 180,
});
{
  const antes = [faixa('a'), faixa('b'), faixa('c')];
  const atual = 0;
  const onde = atual + 1;
  const depois = [...antes.slice(0, onde), faixa('nova'), ...antes.slice(onde)];
  // O percurso, como o `intercalarSugestao` o deixa: a chave nova logo a
  // seguir a da faixa atual.
  const percurso = ['a', 'nova', 'b', 'c'].map((id) => trackKey(faixa(id)));

  eq('com a fila de ANTES a sugestao perde-se',
    stepIndex(percurso, antes, atual, 1), null);

  const alvo = stepIndex(percurso, depois, atual, 1);
  eq('com a fila relida a sugestao e a proxima a tocar',
    alvo === null ? null : trackKey(depois[alvo]), trackKey(faixa('nova')));
}

console.log('\nos rotulos');
const modos: ModoDeShuffle[] = ['off', 'normal', 'inteligente'];
check('cada modo tem rotulo proprio',
  new Set(modos.map(rotuloDoModo)).size === modos.length);
check('nenhum rotulo e um identificador',
  modos.every((m) => !/^[a-z]+$/.test(rotuloDoModo(m))),
  modos.map(rotuloDoModo).join(' | '));

// 3/12, "only 3 to 4 songs show and just stay on repeat": numa lista curta as sugestões vêm mais vezes.
check('lista de 4: a cada música', intervaloParaALista(A_CADA, 4) === 1);
check('lista de 5: a cada música', intervaloParaALista(A_CADA, 5) === 1);
check('lista de 10: a cada duas', intervaloParaALista(A_CADA, 10) === 2);
check('lista de 13 ou mais: a intensidade escolhida', intervaloParaALista(A_CADA, 13) === A_CADA && intervaloParaALista(6, 400) === 6);
check('"muitas" (2) continua a valer numa lista média', intervaloParaALista(2, 10) === 2);

console.log(mau === 0 ? '\n  Todos os casos passaram.\n' : `\n  ${mau} caso(s) a falhar.\n`);
process.exit(mau === 0 ? 0 : 1);
