/**
 * A loja do player, a correr de verdade.
 *
 * Os outros testes exercitam funções puras. Este exercita a `store` inteira --
 * `playTrack`, `next`, `playShuffled`, o shuffle inteligente -- com as folhas
 * que não correm em Node (armazenamento, Supabase, YouTube, o módulo nativo)
 * trocadas por duplos. Ver a nota nos DUPLOS em scripts/resolver-ts.mjs.
 *
 * Porque é que isto passou a existir: num só dia saíram três bugs, e os três
 * viviam aqui. Nenhum era uma conta errada -- eram sequências, quem lê o quê e
 * quando, e por isso nenhuma função pura os podia apanhar. Os casos marcados
 * com REGRESSAO são esses; se algum voltar a falhar, é porque voltou.
 *
 * Corre-se com:
 *   DUOTONE_DUPLOS=1 node --experimental-strip-types \
 *     --import ./scripts/registar-resolver.mjs scripts/test-player-store.ts
 */
import { ATRASO_DA_SUGESTAO_MS, definirPodeTocarSemRede, repeteEstaMusica, usePlayer } from '../src/state/player.ts';
import { registarOuvirJuntos, registarSeguirAmigo } from '../src/state/player.ts';
import type { PonteJam } from '../src/lib/jam.ts';
import { trackKey } from '../src/lib/shuffle.ts';
import { controlo, reporControlo } from './duplos/controlo.ts';
import { guardadas } from './duplos/prefs.ts';
import { guardado as armazenamento } from './duplos/async-storage.ts';
import { naConta } from './duplos/cache.ts';
import { esquecerBiblioteca } from '../src/lib/cacheDaBiblioteca.ts';
import { tituloDeIdentidade } from '../src/lib/identidadeDaMusica.ts';
import { chaveDeArtista, displayArtist } from '../src/lib/artistName.ts';
import { novaEscolha } from '../src/lib/ultimaEscolha.ts';
import type { Track } from '../src/types.ts';

let mau = 0;
const check = (rotulo: string, ok: boolean, extra = '') => {
  if (!ok) mau++;
  console.log(`  ${ok ? 'ok   ' : 'FALHA'} ${rotulo}${extra ? '  -> ' + extra : ''}`);
};
const eq = (rotulo: string, veio: unknown, esperado: unknown) =>
  check(rotulo, veio === esperado, veio === esperado ? '' : `esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);

const faixa = (id: string): Track => ({
  source: 'youtube', sourceId: id, title: id, artist: 'Alguém',
  album: null, artworkUrl: null, durationSeconds: 180,
});
const fila = (...ids: string[]) => ids.map(faixa);
const ids = () => usePlayer.getState().queue.map((t) => t.sourceId);
const atual = () => usePlayer.getState().current?.sourceId ?? null;
/**
 * Deixa a sugestao do shuffle inteligente chegar.
 *
 * Ela deixou de ser esperada pelo `next` -- ver o comentario la -- e por
 * isso os testes que olham para a fila tem de lhe dar o tique que ela
 * precisa. Sem isto assertavam a fila de ANTES da sugestao.
 */
const esperarUmTique = () => new Promise((r) => setTimeout(r, ATRASO_DA_SUGESTAO_MS + 60));

/**
 * Deixa o que ficou pendente resolver-se.
 *
 * O `playShuffled` semeia com `void`, sem esperar, porque a semente não pode
 * atrasar o play. Os duplos resolvem de imediato, por isso duas voltas ao
 * ciclo de eventos chegam -- não é uma espera por tempo, é dar a vez.
 */
const assentar = async () => {
  for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0));
};

/** Põe a loja num ponto conhecido. Sem isto um caso herdava o anterior. */
function preparar(over: Record<string, unknown> = {}) {
  reporControlo();
  // Desligar deita fora a reserva e a espera do Smart Shuffle, que vivem fora da loja.
  usePlayer.getState().setShuffle(false);
  const q = fila('a', 'b', 'c', 'd');
  usePlayer.setState({
    current: q[0], queue: q, queueIndex: 0,
    shuffle: false, shuffleInteligente: false, shuffleOrder: [],
    repeatMode: 'off', desdeASugestao: 0, sugeridas: [], postasAMao: [],
    escutasDaSessao: null,
    autoplayRadio: true, radioActive: false,
    positionMs: 0, durationMs: 180_000, error: null,
    ...over,
  } as any);
}

// ===========================================================================
console.log('\no caminho normal');
// ===========================================================================

preparar({ autoplayRadio: false });
{
  const semear = usePlayer.getState().semearSugestoes;
  let sementes = 0;
  usePlayer.setState({semearSugestoes: async () => { sementes++; return 0; }});
  const modos: string[] = [];
  const deixar = usePlayer.subscribe(s => modos.push(`${s.shuffle}/${s.shuffleInteligente}`));
  usePlayer.getState().toggleShuffle();
  const ordem = usePlayer.getState().shuffleOrder;
  eq('shuffle muda no próprio toque', usePlayer.getState().shuffle, true);
  usePlayer.getState().toggleShuffle();
  eq('smart conserva a ordem já escolhida', usePlayer.getState().shuffleOrder, ordem);
  eq('o botão muda antes da descoberta', sementes, 0);
  await assentar();
  eq('a descoberta corre depois do primeiro estado visível', sementes, 1);
  eq('smart mantém a preferência de shuffle ligada', guardadas.shuffle, true);
  usePlayer.getState().toggleShuffle();
  deixar();
  await assentar();
  usePlayer.setState({semearSugestoes: semear});
  eq('um estado coerente por toque', modos.join(','), 'true/false,true/true,false/false');
  eq('desligar guarda a preferência', guardadas.shuffle, false);
}

preparar();
await usePlayer.getState().next();
eq('next avança para a faixa seguinte', atual(), 'b');
eq('e o índice acompanha', usePlayer.getState().queueIndex, 1);

// Aprender rejeições exige uma recomendação, som confirmado, gesto manual e
// menos de 30 s. Falhas e fins automáticos passam pelo player sem virar gosto.
{
  const contexto = { surface: 'smart_shuffle', reasonCode: 'session_discovery', reason: 'teste' } as const;
  const q = fila('sugerida', 'seguinte');
  preparar();
  await usePlayer.getState().playTrack(q[0], q, false, false, contexto);
  usePlayer.getState()._onYtStateChange('playing');
  usePlayer.getState()._setProgress(12_000, 180_000);
  await usePlayer.getState().next();
  eq('skip precoce de uma recomendação com som alimenta a aprendizagem', controlo.aprendizagem.saltos.join(), 'sugerida');

  preparar();
  await usePlayer.getState().playTrack(q[0], q, false, false, contexto);
  await usePlayer.getState().next();
  eq('sem primeiro som, o skip não é tratado como gosto', controlo.aprendizagem.saltos.length, 0);

  preparar();
  await usePlayer.getState().playTrack(q[0], q, false, false, contexto);
  usePlayer.getState()._onYtStateChange('playing');
  usePlayer.getState()._setProgress(12_000, 180_000);
  await usePlayer.getState().next(false);
  eq('fim ou avanço automático não é uma rejeição', controlo.aprendizagem.saltos.length, 0);

  preparar();
  await usePlayer.getState().playTrack(q[0], q, false, false, contexto);
  usePlayer.getState()._onYtStateChange('playing');
  usePlayer.getState()._setProgress(45_000, 180_000);
  await usePlayer.getState().next();
  eq('passados 30 s, saltar já não é rejeição', controlo.aprendizagem.saltos.length, 0);

  preparar();
  await usePlayer.getState().playTrack(q[0], q);
  usePlayer.getState()._onYtStateChange('playing');
  usePlayer.getState()._setProgress(12_000, 180_000);
  await usePlayer.getState().next();
  eq('saltar uma faixa que não foi recomendada não ensina nada', controlo.aprendizagem.saltos.length, 0);
}

// A paciência que se pede (relatório premium, §1.1): seguinte ou outra música
// antes do primeiro som. Com som, ou num avanço automático, não conta.
{
  const saltos = () => controlo.eventos.filter((e) => e.nome === 'saltou_antes_do_som').map((e) => e.dados.gesto);
  const q = fila('p1', 'p2', 'p3');
  preparar();
  await usePlayer.getState().playTrack(q[0], q);
  await usePlayer.getState().next();
  eq('seguinte antes do som conta', saltos().join(), 'seguinte');
  eq('com o tempo que se esperou', typeof controlo.eventos.find((e) => e.nome === 'saltou_antes_do_som')?.dados.ms, 'number');

  preparar();
  await usePlayer.getState().playTrack(q[0], q);
  usePlayer.getState()._onYtStateChange('playing');
  await usePlayer.getState().next();
  eq('com som já não conta', saltos().length, 0);

  preparar();
  await usePlayer.getState().playTrack(q[0], q);
  await usePlayer.getState().next(false);
  eq('um avanço automático não conta', saltos().length, 0);

  preparar();
  await usePlayer.getState().playTrack(q[0], q);
  await usePlayer.getState().playTrack(faixa('outra'), [faixa('outra')]);
  eq('escolher outra música antes do som conta', saltos().join(), 'outra');

  preparar();
  await usePlayer.getState().playTrack(q[0], q);
  await usePlayer.getState().playTrack(q[0], q);
  eq('voltar a tocar a mesma não conta', saltos().length, 0);
}

preparar({ queueIndex: 3, current: faixa('d') });
await usePlayer.getState().next();
eq('no fim da fila, sem rádio, a faixa NÃO muda', atual(), 'd');
// Duas vezes (24/12): uma procura que falhou repete-se antes de a música parar.
check('e foi mesmo perguntar ao rádio, com uma repetição', controlo.chamadas.radio === 2, String(controlo.chamadas.radio));
// Este é o estado que fazia o crossfade encravar: a reprodução parava e a
// faixa ficava onde estava. Sem crossfade isso via-se; com ele, o segundo
// motor continuava a tocar por cima. Ver a rede de segurança em b16f94e.

preparar({ queueIndex: 3, current: faixa('d') });
controlo.radio = fila('r1', 'r2');
await usePlayer.getState().next();
eq('com rádio, a fila estende-se e avança', atual(), 'r1');
check('as faixas do rádio ficaram na fila', ids().includes('r2'));

preparar({ queueIndex: 3, current: faixa('d'), repeatMode: 'all' });
await usePlayer.getState().next();
eq('repeat all volta ao princípio', atual(), 'a');

// A ordem por sourceId não chega: uma playlist pode ter o videoclipe e o
// Official Audio da mesma música. Eram uploads diferentes e, por isso, o
// shuffle tocava o mesmo tema duas vezes antes de acabar os outros.
{
  const originais = Array.from({ length: 10 }, (_, i): Track => ({
    ...faixa(`tema-${i}-video`), title: `Tema ${i} (Official Video)`, artist: 'Artista',
  }));
  const copia0: Track = { ...faixa('tema-0-audio'), title: 'Tema 0 (Official Audio)', artist: 'Artista' };
  const copia1: Track = { ...faixa('tema-1-audio'), title: 'Tema 1 (Official Audio)', artist: 'Artista' };
  const comCopias = [originais[0], copia0, originais[1], copia1, ...originais.slice(2)];
  preparar({
    current: comCopias[0], queue: comCopias, queueIndex: 0,
    shuffle: true, shuffleOrder: comCopias.map(trackKey), autoplayRadio: false,
  });
  const ouvidas: string[] = [];
  for (let i = 0; i < 10; i++) {
    const faixaAtual = usePlayer.getState().current;
    if (faixaAtual) ouvidas.push(tituloDeIdentidade(faixaAtual.title));
    if (i < 9) await usePlayer.getState().next();
  }
  check('dez saltos de shuffle não repetem a mesma música noutro upload',
    new Set(ouvidas).size === 10, ouvidas.join(', '));
}

// ===========================================================================
console.log('\no shuffle inteligente');
// ===========================================================================

// REGRESSAO (a95b7e9). O `next()` lia a fila ANTES de mandar intercalar a
// sugestão e depois seguia com essa cópia. O percurso já conhecia a chave nova
// e a fila não, por isso o `stepIndex` devolvia null e o `playTrack` -- que
// recebe a fila por argumento e a grava por cima -- apagava a sugestão que
// acabara de entrar. Nunca chegava ao "Up next".
preparar({
  shuffle: true, shuffleInteligente: true, desdeASugestao: 4,
  shuffleOrder: fila('a', 'b', 'c', 'd').map(trackKey),
});
// Esta reprodução já existia antes da versão com memória própria. A primeira
// consulta ao Smart Shuffle tem de a trazer do histórico de escutas -- desde
// 16/10 o do aparelho (`contagensNoAparelho`, sincronizado com a conta), e não
// as últimas 300 pedidas ao Supabase.
controlo.ouvidasNoAparelho = [{
  source: 'youtube', sourceId: 'march-antiga', title: 'Future - March Madness (Official Audio)', artist: 'Future',
  artworkUrl: null, durationSeconds: 180, count: 1, lastPlayed: Date.now(),
}];
controlo.candidatas = [faixa('nova')];
await usePlayer.getState().next();

// A FAIXA MUDA JA, e a sugestao chega a seguir.
//
// Isto era sincrono: o `next` esperava pela sugestao -- duas consultas ao
// Supabase mais uma pesquisa no YouTube -- ANTES de mudar de musica. De quatro
// em quatro faixas, o utilizador carregava em seguinte e ficava a olhar para a
// faixa antiga enquanto a app procurava uma sugestao para dali a umas musicas.
//
// A troca deliberada: a sugestao passa a tocar uma faixa mais tarde, porque se
// insere depois de a fila ja ter avancado. Invisivel para quem ouve; o atraso
// no botao nao era.
eq('a faixa muda já, sem esperar pela rede', atual(), 'b');
await esperarUmTique();
check('a sugestão entra na fila logo a seguir', ids().includes('nova'), ids().join(','));
eq('e fica a seguir à que está a tocar', ids()[usePlayer.getState().queueIndex + 1], 'nova');
// O contador é o das músicas da lista desde a última sugestão TOCADA (24/12): volta a
// zero quando ela toca, e não quando entra na fila.
await usePlayer.getState().next();
eq('a sugestão toca', atual(), 'nova');
eq('e o contador recomeça nela', usePlayer.getState().desdeASugestao, 0);

// Numa lista de 14, nunca à primeira nem encostadas: a primeira ao fim do intervalo.
{
  const longa = fila('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n');
  preparar({
    current: longa[0], queue: longa, shuffle: true, shuffleInteligente: true, desdeASugestao: 1,
    shuffleOrder: longa.map(trackKey),
  });
}
controlo.candidatas = fila('l1', 'l2', 'l3', 'l4');
await usePlayer.getState().next();
await esperarUmTique();
eq('as sugestões ficam à vista, de quatro em quatro',
  usePlayer.getState().upcomingQueue().map((u) => u.track.sourceId).join(','), 'c,d,l1,e,f,g,h,l2,i,j,k,l,l3,m,n');

// 3/12 ("only 3 to 4 songs show and just stay on repeat"): numa lista curta as
// sugestões vêm mais vezes -- com 4 músicas, a cada música.
preparar({
  shuffle: true, shuffleInteligente: true, desdeASugestao: 1,
  shuffleOrder: fila('a', 'b', 'c', 'd').map(trackKey),
});
controlo.candidatas = [faixa('curta')];
await usePlayer.getState().next();
await esperarUmTique();
check('numa lista de 4, sugere já à segunda', ids().includes('curta'), ids().join(','));

// REGRESSAO (15/12, um utilizador: "Smart shuffle always shows 'queue is empty'"):
// uma música tocada sozinha era a fila inteira, e nada entrava até ela acabar.
{
  preparar({ current: null, queue: [], shuffle: true, shuffleInteligente: true, autoplayRadio: false });
  controlo.candidatas = [faixa('s1'), faixa('s2'), faixa('s3'), faixa('s4')];
  const so = faixa('sozinha');
  await usePlayer.getState().playTrack(so, [so]);
  eq('a música toca já, sem esperar pelas sugestões', usePlayer.getState().upcomingQueue().length, 0);
  await esperarUmTique();
  check('uma música sozinha com o Smart Shuffle fica com sugestões a seguir',
    usePlayer.getState().upcomingQueue().length >= 2, ids().join(','));
  await usePlayer.getState().next();
  await usePlayer.getState().next();
  await esperarUmTique();
  check('e a fila volta a encher quando fica curta', usePlayer.getState().upcomingQueue().length >= 2, ids().join(','));

  // Uma lista comprida também mostra logo sugestões, toque-se numa música ou no Shuffle
  // (24/12): só apareciam à quarta música.
  const longa = fila('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j');
  preparar({ current: null, queue: [], shuffle: true, shuffleInteligente: true, autoplayRadio: false });
  controlo.candidatas = [faixa('da-longa')];
  await usePlayer.getState().playTrack(longa[0], longa, false, false, undefined, { tipo: 'playlist', nome: 'Longa', id: 'pl' });
  await esperarUmTique();
  check('tocar numa música de uma lista também traz sugestões', ids().includes('da-longa'), ids().join(','));

  // Com o shuffle normal, nada.
  preparar({ current: null, queue: [], shuffle: true, shuffleInteligente: false, autoplayRadio: false });
  controlo.candidatas = [faixa('nova')];
  await usePlayer.getState().playTrack(so, [so]);
  await esperarUmTique();
  eq('o shuffle normal não semeia', controlo.chamadas.candidatas, 0);
}

// E com repeat, cada volta traz sugestões novas: as da volta que acabou saem da
// fila (fica a que toca), e a volta nova não começa pelas que acabaram de tocar.
{
  const q = fila('a', 'b', 'c', 'd');
  preparar({
    current: faixa('s-velha'), queue: [...q, faixa('s-velha'), faixa('s-outra')], queueIndex: 4,
    shuffle: true, shuffleInteligente: true, repeatMode: 'all', desdeASugestao: 0,
    sugeridas: ['youtube:s-velha', 'youtube:s-outra'],
    shuffleOrder: ['youtube:a', 'youtube:b', 'youtube:s-outra', 'youtube:c', 'youtube:d', 'youtube:s-velha'],
  });
  controlo.candidatas = [faixa('s-nova')];
  await usePlayer.getState().next();
  const depois = ids();
  check('a sugestão da volta que acabou sai da fila', !depois.includes('s-outra'), depois.join(','));
  check('a que tocava fica', depois.includes('s-velha'), depois.join(','));
  check('a volta nova não começa pela que tocou antes desta', atual() !== 'd', String(atual()));
}

preparar({
  shuffle: true, shuffleInteligente: false, desdeASugestao: 9,
  shuffleOrder: fila('a', 'b', 'c', 'd').map(trackKey),
});
controlo.candidatas = [faixa('nova')];
await usePlayer.getState().next();
check('shuffle normal nunca sugere', !ids().includes('nova'));

preparar({
  shuffle: true, shuffleInteligente: true, desdeASugestao: 4,
  shuffleOrder: fila('a', 'b', 'c', 'd').map(trackKey),
});
controlo.offline = true;
controlo.candidatas = [faixa('nova')];
await usePlayer.getState().next();
check('sem rede não entra sugestão nenhuma', !ids().includes('nova'));
check('mas a fila avança na mesma', atual() !== 'a', String(atual()));

preparar({
  shuffle: true, shuffleInteligente: true, desdeASugestao: 4,
  shuffleOrder: fila('a', 'b', 'c', 'd').map(trackKey),
});
controlo.candidatas = [];
await usePlayer.getState().next();
await esperarUmTique();
eq('sem candidatas tenta o rádio das músicas, uma vez', controlo.chamadas.radioDaMusica, 1);
await usePlayer.getState().next();
await esperarUmTique();
eq('e não insiste logo na música seguinte', controlo.chamadas.candidatas, 1);
controlo.candidatas = [faixa('depois-da-espera')];
await usePlayer.getState().next();
await esperarUmTique();
check('mas volta a tentar dali a duas músicas (antes calava-se)', ids().includes('depois-da-espera'), ids().join(','));

// REGRESSAO: o histórico antigo só guardava `youtube:sourceId`. A mesma música
// noutro upload passava por nova e podia aparecer todos os dias.
const maskOff = (id: string): Track => ({
  ...faixa(id), title: `Future - Mask Off (${id === 'mask-a' ? 'Official Video' : 'Official Audio'})`, artist: 'Future',
});
preparar({ shuffle: true, shuffleInteligente: true });
controlo.candidatas = [maskOff('mask-a')];
eq('a primeira Mask Off pode entrar', await usePlayer.getState().semearSugestoes(), 1);
check('a sugestão ficou persistida fora da sessão da fila',
  armazenamento.has('smart-shuffle:historico:v1:utilizador-de-teste'));
preparar({ shuffle: true, shuffleInteligente: true });
controlo.candidatas = [maskOff('mask-b')];
eq('outro upload de Mask Off fica bloqueado', await usePlayer.getState().semearSugestoes(), 0);
check('e não foi escondido na fila com outro id', !ids().includes('mask-b'), ids().join(','));
preparar({ shuffle: true, shuffleInteligente: true });
controlo.candidatas = [{
  ...faixa('march-nova'), title: 'Future - March Madness (Official Video)', artist: 'Future',
}];
eq('o histórico anterior à atualização também bloqueia outro upload',
  await usePlayer.getState().semearSugestoes(), 0);

// REGRESSAO (14/9): sugeria músicas já favoritas. A exclusão comparava só o
// upload, e a leitura das guardadas parava nas 1000 linhas. A favorita está
// aqui noutro upload, com o título escrito de outra maneira.
esquecerBiblioteca();
preparar({ shuffle: true, shuffleInteligente: true });
controlo.biblioteca = [{ ...faixa('lucid-topic'), title: 'Lucid Dreams', artist: 'Juice WRLD - Topic' }];
controlo.candidatas = [{
  ...faixa('lucid-video'), title: 'Juice WRLD - Lucid Dreams (Official Music Video)', artist: 'Juice WRLD',
}];
eq('uma favorita noutro upload não é sugerida', await usePlayer.getState().semearSugestoes(), 0);
preparar({ shuffle: true, shuffleInteligente: true });
controlo.candidatas = [{ ...faixa('robbery'), title: 'Juice WRLD - Robbery (Official Video)', artist: 'Juice WRLD' }];
eq('mas uma do mesmo artista que ele não tem entra', await usePlayer.getState().semearSugestoes(), 1);
esquecerBiblioteca();

// REGRESSAO (14/9): a memória dos 30 dias vivia só no aparelho. Uma sugestão
// saltada não conta como escuta e voltava no outro. O "PC" aqui é uma conta
// sem nada em memória, e a sugestão do "iPhone" está na conta.
preparar({ shuffle: true, shuffleInteligente: true });
controlo.sessao = 'conta-com-dois-aparelhos';
naConta.set('smart-shuffle:historico:v1', [{ em: Date.now(), chaves: ['youtube:do-iphone'] }]);
controlo.candidatas = [faixa('do-iphone')];
eq('uma sugestão feita noutro aparelho não volta', await usePlayer.getState().semearSugestoes(), 0);
preparar({ shuffle: true, shuffleInteligente: true });
controlo.sessao = 'conta-com-dois-aparelhos';
controlo.candidatas = [faixa('nova-no-pc')];
eq('uma sugestão nova entra', await usePlayer.getState().semearSugestoes(), 1);
await assentar();
{
  const guardadaNaConta = JSON.stringify(naConta.get('smart-shuffle:historico:v1'));
  check('e sobe para a conta sem apagar a do outro aparelho',
    guardadaNaConta.includes('youtube:nova-no-pc') && guardadaNaConta.includes('youtube:do-iphone'),
    guardadaNaConta);
}

// ===========================================================================
console.log('\na escolha do Smart Shuffle: pontuação e mínimo de confiança');
{
  const longe = { ancora: 'alguem', propria: false, posicaoNoCatalogo: 15, pontos: 1.9, ronda: 0 };
  preparar({ shuffle: true, shuffleInteligente: true });
  controlo.candidatas = [faixa('longe')];
  controlo.proveniencias.set('longe', longe);
  eq('um semelhante além do 10.º não entra na preparação', await usePlayer.getState().semearSugestoes(), 0);
  check('e a fila fica só com a lista', !ids().includes('longe'), ids().join(','));

  const doAtual = chaveDeArtista(displayArtist(faixa('a')));
  preparar({ shuffle: true, shuffleInteligente: true, desdeASugestao: 1, shuffleOrder: fila('a', 'b', 'c', 'd').map(trackKey) });
  controlo.candidatas = [faixa('de-outro'), faixa('do-atual')];
  controlo.proveniencias.set('de-outro', { ancora: 'outra pessoa', propria: false, posicaoNoCatalogo: 1, pontos: 2, ronda: 0 });
  controlo.proveniencias.set('do-atual', { ancora: doAtual, propria: false, posicaoNoCatalogo: 3, pontos: 1, ronda: 0 });
  eq('a sugestão parte da música que está a tocar', await usePlayer.getState().semearSugestoes(), 2);
  eq('e é essa que entra a seguir, mesmo com menos pontos', ids()[1], 'do-atual');
}

// ===========================================================================
console.log('\no contexto real do Smart Shuffle');
// A fila física B,C,D não é o percurso ouvido B,F,D. Testa as chamadas reais
// à descoberta, não só um helper com a mesma implementação que a store.
{
  preparar({ autoplayRadio: false });
  const q = fila('a', 'b', 'c', 'd', 'e', 'f');
  await usePlayer.getState().playTrack(q[1], q);
  usePlayer.setState({ shuffle: true, shuffleOrder: ['b', 'f', 'd', 'a', 'c', 'e'].map(id => trackKey(faixa(id))) });
  usePlayer.getState()._onYtStateChange('playing');
  await usePlayer.getState().next();
  usePlayer.getState()._onYtStateChange('playing');
  await usePlayer.getState().next();
  usePlayer.getState()._onYtStateChange('playing');
  usePlayer.setState({ shuffleInteligente: true, desdeASugestao: 0 });
  const contexto = () => controlo.contextosDaDescoberta.at(-1)?.map(t => t.sourceId).join(',');
  await usePlayer.getState().semearSugestoes();
  eq('semear segue as últimas reproduções confirmadas B → F → D', contexto(), 'd,f,b');
  // Alterar a fila não altera retroativamente o que se ouviu.
  usePlayer.getState().moveQueueItem(0, 5);
  await usePlayer.getState().semearSugestoes();
  eq('reordenar a fila mantém o contexto ouvido', contexto(), 'd,f,b');

  // Um salto manual no Up next não é um recuo por shuffleOrder. E uma faixa
  // abandonada antes de o motor confirmar som não entra no histórico.
  usePlayer.setState({ shuffleInteligente: false });
  await usePlayer.getState().playTrack(q[2], usePlayer.getState().queue);
  await usePlayer.getState().playTrack(q[0], usePlayer.getState().queue);
  usePlayer.getState()._onYtStateChange('playing');
  usePlayer.getState()._onYtStateChange('paused');
  usePlayer.getState()._onYtStateChange('playing');
  usePlayer.setState({ shuffleInteligente: true });
  await usePlayer.getState().semearSugestoes();
  eq('salto manual ignora C sem som e pausa/retoma não duplica A', contexto(), 'a,d,f');

  // No início só se conhece a faixa escolhida. Não adivinhar o passado pela
  // posição na nova lista; inclui também handoff e sessão restaurada.
  const outra = fila('x', 'y', 'z');
  await usePlayer.getState().playTrack(outra[2], outra);
  await usePlayer.getState().semearSugestoes();
  eq('nova lista começa só pela faixa escolhida, mesmo no índice 2', contexto(), 'z');
  usePlayer.getState()._onYtStateChange('playing');
  const remota = fila('r', 's', 't');
  usePlayer.getState().adoptSession({ track: remota[2], queue: remota, queueIndex: 2, positionMs: 50_000 });
  await usePlayer.getState().semearSugestoes();
  eq('handoff não inventa as músicas anteriores do outro aparelho', contexto(), 't');
  usePlayer.getState()._onYtStateChange('playing');
  await usePlayer.getState().playTrack(remota[0], usePlayer.getState().queue);
  usePlayer.getState()._onYtStateChange('playing');
  controlo.sessao = 'outra-conta';
  await usePlayer.getState().semearSugestoes();
  eq('mudar de conta não reutiliza as escutas da anterior', contexto(), 'r');
  await usePlayer.getState().close();
  eq('fechar o player limpa a memória da sessão', usePlayer.getState().escutasDaSessao, null);
}

console.log('\no perfil que chega à descoberta');
{
  preparar({ shuffle: true, shuffleInteligente: true });
  controlo.artistasDoPerfil = [
    { name: 'Horizonte Novo', plays: 100, externo: true, artworkUrl: null },
    { name: 'Aurora Inicial', plays: 1, externo: true, artworkUrl: null },
    { name: '999', plays: 90, externo: false, artworkUrl: null },
  ];
  for (const acao of ['semearSugestoes'] as const) {
    await usePlayer.getState()[acao]();
    const perfil = controlo.perfisDaDescoberta.at(-1);
    eq(`${acao}: preserva o nome e confiança do Spotify`, perfil?.externos?.get('horizonte novo'), 'Horizonte Novo');
    eq(`${acao}: preserva a escolha inicial`, perfil?.externos?.get('aurora inicial'), 'Aurora Inicial');
    eq(`${acao}: mantém o peso do perfil`, perfil?.escutas?.get('horizonte novo'), 100);
    check(`${acao}: histórico não recebe confiança externa`, !perfil?.externos?.has('999'));
    check(`${acao}: marca a descoberta como contexto de sessão, estrito`, perfil?.contextoDaSessao === 'estrito');
  }
  controlo.falharPerfil = true;
  const anteriores = controlo.chamadas.candidatas;
  await usePlayer.getState().semearSugestoes();
  eq('sem perfil continua a descobrir pelo contexto', controlo.chamadas.candidatas, anteriores + 1);
  eq('falha do perfil não reutiliza artistas externos anteriores', controlo.perfisDaDescoberta.at(-1)?.externos?.size ?? 0, 0);
}

console.log('\nas recomendações que chegam atrasadas');
{
  const adiar = () => {
    let entregar!: (faixas: Track[]) => void;
    const resposta = new Promise<Track[]>(resolve => { entregar = resolve; });
    controlo.candidatasPendentes.push(resposta);
    return entregar;
  };
  const comecar = async (id: string) => {
    preparar({ shuffle: true, shuffleInteligente: true, autoplayRadio: false });
    const q = fila(`${id}-a`, `${id}-b`, `${id}-c`);
    await usePlayer.getState().playTrack(q[0], q);
    usePlayer.setState({ shuffleOrder: q.map(trackKey), desdeASugestao: 0 });
    return q;
  };

  for (const acao of ['semearSugestoes'] as const) {
    for (const mudanca of ['lista', 'handoff', 'fecho', 'modo'] as const) {
      const q = await comecar(`${acao}-${mudanca}`);
      const entregar = adiar();
      const pendente = usePlayer.getState()[acao]();
      await assentar();
      eq(`${acao}/${mudanca}: pedido chegou à descoberta`, controlo.chamadas.candidatas, 1);
      const nova = fila(`${acao}-${mudanca}-nova`);
      if (mudanca === 'lista') await usePlayer.getState().playTrack(nova[0], nova);
      if (mudanca === 'handoff') usePlayer.getState().adoptSession({ track: nova[0], queue: nova, queueIndex: 0, positionMs: 1000 });
      if (mudanca === 'fecho') {
        await usePlayer.getState().close();
        await usePlayer.getState().playTrack(q[0], q);
      }
      if (mudanca === 'modo') {
        usePlayer.getState().setShuffle(false);
        usePlayer.getState().setShuffle(true);
      }
      const antes = ids().join(',');
      const atrasada = faixa(`${acao}-${mudanca}-atrasada`);
      entregar([atrasada]);
      eq(`${acao}/${mudanca}: resposta antiga é descartada`, Boolean(await pendente), false);
      eq(`${acao}/${mudanca}: a fila atual fica intacta`, ids().join(','), antes);
      check(`${acao}/${mudanca}: não marca a faixa como sugerida`, !usePlayer.getState().sugeridas.includes(trackKey(atrasada)));
    }

    // Avançar e reordenar dentro da mesma sessão continua a aceitar a resposta.
    await comecar(`${acao}-continua`);
    const entregar = adiar();
    const pendente = usePlayer.getState()[acao]();
    await assentar();
    await usePlayer.getState().next();
    usePlayer.getState().moveQueueItem(0, 2);
    const aTocar = atual();
    const nova = faixa(`${acao}-sugestao-valida`);
    entregar([nova]);
    eq(`${acao}: next e reordenação na mesma lista aceitam a sugestão`, Boolean(await pendente), true);
    check(`${acao}: sugestão válida fica na fila`, ids().includes(nova.sourceId));
    eq(`${acao}: chegada da sugestão não interrompe a reprodução`, atual(), aTocar);

    await comecar(`${acao}-duplicado`);
    const entregarDuplicada = adiar();
    const duplicada = usePlayer.getState()[acao]();
    await assentar();
    const candidata = faixa(`${acao}-mesma-musica`);
    usePlayer.getState().addToQueue({ ...candidata, sourceId: `${acao}-outro-upload` });
    entregarDuplicada([candidata]);
    eq(`${acao}: relê identidades acrescentadas à fila durante a procura`, Boolean(await duplicada), false);
    check(`${acao}: não insere outra cópia da música entretanto acrescentada`, !ids().includes(candidata.sourceId));
  }

  // O gesto de mudar de lista vem antes da resolução da fonte. Invalidar no
  // gesto e na instalação evita aceitar pedidos feitos durante essa espera.
  await comecar('fonte-em-resolucao');
  const entregarAntesDoGesto = adiar();
  const antesDoGesto = usePlayer.getState().semearSugestoes();
  await assentar();
  let resolverFonte!: (faixa: Track) => void;
  controlo.alternativaPendente = new Promise(resolve => { resolverFonte = resolve; });
  const outraFonte = fila('fonte-nova');
  const troca = usePlayer.getState().playTrack(outraFonte[0], outraFonte);
  entregarAntesDoGesto([faixa('resultado-anterior-ao-gesto')]);
  eq('mudar de lista invalida logo, antes de a fonte nova resolver', await antesDoGesto, 0);
  const entregarDurante = adiar();
  const durante = usePlayer.getState().semearSugestoes();
  await assentar();
  resolverFonte(outraFonte[0]);
  await troca;
  controlo.alternativaPendente = null;
  entregarDurante([faixa('resultado-durante-a-troca')]);
  eq('instalar a lista descarta pedidos feitos durante a resolução', await durante, 0);
  eq('a nova lista não recebe resultados do intervalo de troca', ids().join(','), 'fonte-nova');

  // Uma procura abandonada não bloqueia a lista nova; o finally antigo não
  // pode libertar a vaga ocupada pelo pedido novo e permitir uma terceira ida.
  await comecar('pedido-antigo');
  const entregarAntiga = adiar();
  const antiga = usePlayer.getState().semearSugestoes();
  await assentar();
  const novaFila = fila('pedido-novo-a', 'pedido-novo-b');
  await usePlayer.getState().playTrack(novaFila[0], novaFila);
  const entregarNova = adiar();
  const nova = usePlayer.getState().semearSugestoes();
  await assentar();
  eq('lista nova começa a procurar sem esperar pela resposta antiga', controlo.chamadas.candidatas, 2);
  entregarAntiga([faixa('resultado-da-lista-antiga')]);
  eq('resposta antiga é descartada enquanto a nova está pendente', await antiga, 0);
  const terceira = usePlayer.getState().semearSugestoes();
  await assentar();
  eq('finally antigo não liberta o pedido novo ainda em curso', controlo.chamadas.candidatas, 2);
  entregarNova([faixa('resultado-da-lista-nova')]);
  eq('pedido da lista nova consegue inserir', await nova, 1);
  eq('não começa uma terceira procura concorrente', await terceira, 0);
  check('só entra o resultado da lista nova', ids().includes('resultado-da-lista-nova') && !ids().includes('resultado-da-lista-antiga'));

  // O next agenda a descoberta 2 s depois: tanto o timer como o seu callback
  // de falha pertencem à sessão que os criou.
  await comecar('timer-antigo');
  usePlayer.setState({ desdeASugestao: 4 });
  await usePlayer.getState().next();
  // Com três: uma lista de uma só semeia por ser curta (15/12), e aqui mede-se o timer antigo.
  const aposTimer = fila('outra-lista-antes-do-timer', 'outra-b', 'outra-c');
  await usePlayer.getState().playTrack(aposTimer[0], aposTimer);
  await esperarUmTique();
  eq('só a lista nova procura: o timer da antiga não corre', controlo.chamadas.candidatas, 1);
  eq('e a procura é a dela', controlo.contextosDaDescoberta[0]?.[0]?.sourceId, 'outra-lista-antes-do-timer');

  await comecar('timer-com-resposta');
  const entregarTimer = adiar();
  usePlayer.setState({ desdeASugestao: 4 });
  await usePlayer.getState().next();
  await esperarUmTique();
  eq('pedido agendado começou na lista original', controlo.chamadas.candidatas, 1);
  const aposPedido = fila('outra-lista-durante-o-pedido');
  await usePlayer.getState().playTrack(aposPedido[0], aposPedido);
  usePlayer.setState({ desdeASugestao: 7 });
  entregarTimer([]);
  await assentar();
  eq('conclusão tardia não apaga o contador da nova lista', usePlayer.getState().desdeASugestao, 7);
}

console.log('\no Smart Shuffle até ao fim da lista (24/12)');
// O João: "só costuma recomendar 3 músicas e depois é como se estivesse desativado".
{
  const lista = Array.from({ length: 40 }, (_, i): Track => ({ ...faixa(`lista-${i}`), artist: `Artista ${i % 9}` }));
  const aVista = () => { const s = usePlayer.getState(); return s.upcomingQueue().filter((u) => s.sugeridas.includes(trackKey(u.track))).length; };
  const novas = (prefixo: string, n: number) => Array.from({ length: n }, (_, i): Track => ({ ...faixa(`${prefixo}-${i}`), artist: `${prefixo} ${i}` }));
  const origem = { tipo: 'playlist', nome: 'Longa', id: 'pl-40' } as const;
  preparar({ autoplayRadio: false });
  controlo.candidatas = novas('n', 8);
  await usePlayer.getState().playShuffled(lista, true, origem);
  await assentar();
  eq('seis à vista logo ao começar', aVista(), 6);
  eq('com uma só procura', controlo.chamadas.candidatas, 1);
  check('o contexto leva outros artistas da lista, e não só o que toca',
    new Set(controlo.contextosDaDescoberta[0].map((t) => t.artist)).size === 5, controlo.contextosDaDescoberta[0].map((t) => t.artist).join(','));
  // A rede deixa de responder: as duas que sobraram entram sem ela.
  controlo.candidatas = [];
  let tocadas = 0, nuncaSeguidas = true, anterior = false;
  for (let i = 0; i < 21; i++) {
    await usePlayer.getState().next(false);
    const s = usePlayer.getState(), e = s.sugeridas.includes(trackKey(s.current!));
    if (e) tocadas++;
    if (e && anterior) nuncaSeguidas = false;
    anterior = e;
  }
  await esperarUmTique();
  eq('em 21 músicas tocaram quatro sugestões', tocadas, 4);
  check('nunca duas seguidas', nuncaSeguidas);
  eq('e a reserva repõe sem rede', [aVista(), controlo.chamadas.candidatas].join(), '4,1');

  // Uma que entrou e nunca tocou volta a poder sair ao fim de 3 dias; a que tocou, de 30.
  const memoria = JSON.parse(armazenamento.get('smart-shuffle:historico:v1:utilizador-de-teste')!) as { em: number; chaves: string[] }[];
  const dias = (k: string) => Math.max(...memoria.filter((m) => m.chaves.includes(k)).map((m) => 30 - Math.round((Date.now() - m.em) / 86_400_000)));
  const s = usePlayer.getState();
  const porTocar = s.upcomingQueue().map((u) => trackKey(u.track)).find((k) => s.sugeridas.includes(k))!;
  eq('por tocar: 3 dias', dias(porTocar), 3);
  eq('tocada: 30 dias', dias(s.sugeridas.find((k) => k === trackKey(s.queue.find((t) => t.sourceId === 'n-0')!))!), 30);

  // Sair do inteligente leva as sugestões (o post do Reddit): o normal é só a lista.
  usePlayer.getState().toggleShuffle();
  usePlayer.getState().toggleShuffle();
  eq('desligar e voltar ao shuffle normal deixa só a lista', usePlayer.getState().queue.filter((t) => t.sourceId.startsWith('n-') && trackKey(t) !== trackKey(usePlayer.getState().current!)).length, 0);
  eq('e nada se perdeu dela', usePlayer.getState().queue.filter((t) => t.sourceId.startsWith('lista-')).length, 40);
  await assentar();

  // O catálogo não conhece o artista: o rádio das próprias músicas dá as sugestões.
  preparar({ autoplayRadio: false });
  controlo.radioDaMusica = novas('radio', 5);
  await usePlayer.getState().playShuffled(lista, true, origem);
  await assentar();
  eq('sem catálogo, o rádio da música enche', aVista(), 5);

  // Saltar uma sugestão cedo tira esse artista do que aí vem.
  preparar({ autoplayRadio: false });
  controlo.candidatas = [...novas('gosta', 3), ...Array.from({ length: 3 }, (_, i): Track => ({ ...faixa(`farto-${i}`), artist: 'Farto' }))];
  for (const t of controlo.candidatas) controlo.proveniencias.set(t.sourceId, { ancora: `de ${t.artist}`, propria: false, posicaoNoCatalogo: 1, pontos: 1, ronda: 0 });
  await usePlayer.getState().playShuffled(lista, true, origem);
  await assentar();
  const doFarto = usePlayer.getState().upcomingQueue().find((u) => u.track.artist === 'Farto')!.track;
  await usePlayer.getState().playTrack(doFarto, usePlayer.getState().queue, false, true);
  usePlayer.getState()._onYtStateChange('playing');
  usePlayer.getState()._setProgress(5_000, 180_000);
  await usePlayer.getState().next();
  eq('o artista que se saltou não volta', usePlayer.getState().upcomingQueue().filter((u) => u.track.artist === 'Farto').length, 0);
  check('os outros ficam', aVista() > 0);

  // Reabrir a app: o Up next é o mesmo, com as sugestões no sítio.
  const upNext = () => usePlayer.getState().upcomingQueue().map((u) => trackKey(u.track)).join();
  const antesDeFechar = upNext();
  const percurso = usePlayer.getState().shuffleOrder;
  usePlayer.setState({ shuffle: false, shuffleOrder: [] });
  usePlayer.setState({ shuffleOrder: percurso }); // o que o `merge` repõe
  usePlayer.getState().setShuffle(true);
  eq('reabrir a app não volta a baralhar', upNext(), antesDeFechar);

  // As do Autoplay ficam sempre depois da lista, mesmo com uma ordem nova.
  const doze = lista.slice(0, 12), parecidas = novas('auto', 8);
  preparar({ queue: [...doze, ...parecidas], current: doze[0], doRadio: parecidas.map(trackKey), autoplayRadio: false });
  usePlayer.getState().setShuffle(true);
  const chaves = usePlayer.getState().shuffleOrder;
  check('a lista inteira primeiro, o Autoplay depois', chaves.slice(0, 12).every((k) => k.includes('lista-')) && chaves.slice(12).every((k) => k.includes('auto-')), chaves.join(','));
  usePlayer.setState({ doRadio: [] });
}

console.log('\no play a partir de uma lista');
// ===========================================================================

// REGRESSAO (0d6981b). O botão da barra inferior semeava; o Play das Liked
// Songs e das playlists não -- e ainda monta uma fila nova por cima da que o
// botão pudesse ter semeado. Ficava-se com o modo ligado e nada na fila.
preparar();
controlo.candidatas = fila('n1', 'n2', 'n3');
await usePlayer.getState().playShuffled(fila('x', 'y', 'z', 'w'), true);
await assentar();
check('o smart shuffle semeia ao tocar de uma lista',
  ids().some((i) => i.startsWith('n')), ids().join(','));
eq('e o modo ficou guardado', guardadas.shuffleInteligente, true);

preparar();
controlo.candidatas = fila('n1', 'n2', 'n3');
await usePlayer.getState().playShuffled(fila('x', 'y', 'z', 'w'), false);
await assentar();
check('o shuffle normal não semeia', !ids().some((i) => i.startsWith('n')), ids().join(','));
eq('e o modo também ficou guardado', guardadas.shuffleInteligente, false);

// ===========================================================================
console.log('\na posição e o instante a que ela se refere');
// ===========================================================================

// REGRESSAO (b4706b3). O handoff publicava a hora da ESCRITA ao lado de uma
// posição que podia ser de há um minuto. O par tem de andar sempre junto.
preparar();
const antes = Date.now();
usePlayer.getState()._setProgress(42_000, 180_000);
const st = usePlayer.getState();
eq('a posição é a que se mandou', st.positionMs, 42_000);
check('e traz o instante em que era verdade',
  st.positionAt >= antes && st.positionAt <= Date.now(), String(st.positionAt));

preparar();
await usePlayer.getState().next();
check('mudar de faixa carimba a posição de novo',
  usePlayer.getState().positionAt >= antes && usePlayer.getState().positionMs === 0);

// ===========================================================================
console.log('\ntocar a seguir, em todos os modos');
// ===========================================================================
// A P0 do relatório estratégico: "Play next funciona em fila comum, rádio,
// repeat, shuffle e Jam". O Jam tem os seus (test-jam-store.ts); o resto vive
// aqui, com a store a correr, porque a falha que se viu a conduzir não era uma
// conta errada -- era quem lia a fila e quando. `lib/playerQueue.ts` testa só
// a peça pura (`colocarASeguir`).
const aSeguir = () => usePlayer.getState().peekNextTrack()?.sourceId ?? null;

preparar();
usePlayer.getState().playNext(faixa('x'));
eq('fila comum: entra logo a seguir à atual', ids().join(), 'a,x,b,c,d');
eq('e é por ela que o pré-carregamento espera', aSeguir(), 'x');
await usePlayer.getState().next();
eq('e é ela que toca a seguir', atual(), 'x');

preparar();
usePlayer.getState().playNext(faixa('c'));
eq('uma que já estava por tocar muda de lugar, sem cópia', ids().join(), 'a,c,b,d');
usePlayer.getState().playNext(faixa('c'));
eq('pedir outra vez não duplica nem muda nada', ids().join(), 'a,c,b,d');

preparar({ queueIndex: 3, current: faixa('d'), repeatMode: 'all' });
usePlayer.getState().playNext(faixa('x'));
eq('repeat all, no fim da fila: o pré-carregamento vê a pedida', aSeguir(), 'x');
await usePlayer.getState().next();
eq('repeat all: toca a pedida, e não volta já ao início', atual(), 'x');
await usePlayer.getState().next();
eq('e só depois dá a volta', atual(), 'a');

preparar({ repeatMode: 'one' });
usePlayer.getState().playNext(faixa('x'));
eq('repeat one: a pedida fica logo a seguir', ids().join(), 'a,x,b,c,d');
// No repeat "one" o FIM da faixa repete-a (é o motor que decide); o botão de
// seguinte salta sempre. Por isso não há nada a pré-carregar, mas saltar leva
// à pedida.
eq('repeat one: não se pré-carrega nada', aSeguir(), null);
await usePlayer.getState().next();
eq('repeat one: saltar leva à pedida', atual(), 'x');

preparar({ queueIndex: 3, current: faixa('d') });
controlo.radio = fila('r1', 'r2');
usePlayer.getState().playNext(faixa('x'));
await usePlayer.getState().next();
eq('rádio no fim da fila: a pedida toca antes do rádio', atual(), 'x');
check('e para isso nem se foi ao rádio', controlo.chamadas.radio === 0, String(controlo.chamadas.radio));
await usePlayer.getState().next();
eq('só depois entra o rádio', atual(), 'r1');

preparar({ queueIndex: 3, current: faixa('d') });
controlo.radio = fila('r1', 'r2');
// O rádio estende a fila em ANTECIPAÇÃO (useAutoplayRadio): quando se pede a
// seguinte, as dele já lá estão.
await usePlayer.getState().extendQueueWithRadio();
usePlayer.getState().playNext(faixa('x'));
eq('com o rádio já na fila, a pedida passa-lhe à frente', ids().join(), 'a,b,c,d,x,r1,r2');
await usePlayer.getState().next();
eq('e toca antes dele', atual(), 'x');

// O rádio e a memória de 30 dias (28/9): sem ela repunha sempre as mesmas
// novas no fim de cada lista -- "deaf note" e "Drunk And Nasty" dias a fio,
// sugeridas uma só vez pelo Smart Shuffle.
{
  esquecerBiblioteca();
  preparar({ queueIndex: 3, current: faixa('d') });
  controlo.biblioteca = [faixa('radio-tua')];
  controlo.radio = fila('radio-nova', 'radio-tua');
  await usePlayer.getState().extendQueueWithRadio();
  eq('o rádio estende a fila', ids().join(), 'a,b,c,d,radio-nova,radio-tua');
  const memoria = armazenamento.get('smart-shuffle:historico:v1:utilizador-de-teste') ?? '';
  check('a nova do rádio entra na memória', memoria.includes('youtube:radio-nova'));
  check('a da biblioteca não', !memoria.includes('youtube:radio-tua'));

  // Outra lista, outro fim: o rádio tem de saber o que já trouxe.
  esquecerBiblioteca();
  preparar({ queueIndex: 3, current: faixa('d') });
  controlo.radio = fila('radio-outra');
  await usePlayer.getState().extendQueueWithRadio();
  check('o rádio recebe a memória de 30 dias', !!controlo.radioJaDescobertas?.has('youtube:radio-nova'),
    JSON.stringify([...(controlo.radioJaDescobertas ?? [])].slice(0, 4)));
}

// O "Add to queue" (9/10): logo a seguir à atual, depois das que já se puseram
// à mão -- ia para o FIM, e numa playlist de 500 a pedida tocava 500 depois.
preparar();
usePlayer.getState().addToQueue(faixa('x'));
eq('add to queue: entra logo a seguir à atual', ids().join(), 'a,x,b,c,d');
usePlayer.getState().addToQueue(faixa('y'));
eq('a segunda fica depois da primeira, não à frente dela', ids().join(), 'a,x,y,b,c,d');
usePlayer.getState().playNext(faixa('z'));
eq('o play next continua a passar à frente de todas', ids().join(), 'a,z,x,y,b,c,d');
usePlayer.getState().addToQueue(faixa('w'));
eq('e o add to queue seguinte vai para o fim das postas à mão', ids().join(), 'a,z,x,y,w,b,c,d');
await usePlayer.getState().next();
eq('tocam pela ordem: primeiro a do play next', atual(), 'z');
usePlayer.getState().addToQueue(faixa('v'));
eq('a que já tocou deixa de contar, as outras não', ids().join(), 'a,z,x,y,w,v,b,c,d');

preparar();
usePlayer.getState().addToQueue(faixa('x'));
usePlayer.getState().addToQueue(faixa('y'));
usePlayer.getState().moveQueueItem(1, 4);
usePlayer.getState().addToQueue(faixa('w'));
eq('arrastada para o fundo, deixa de puxar as seguintes atrás dela', ids().join(), 'a,y,w,b,c,x,d');

preparar({ queueIndex: 3, current: faixa('d') });
controlo.radio = fila('r1', 'r2');
await usePlayer.getState().extendQueueWithRadio();
usePlayer.getState().addToQueue(faixa('x'));
eq('com o rádio já na fila, a posta à mão passa-lhe à frente', ids().join(), 'a,b,c,d,x,r1,r2');

preparar({ shuffle: true });
usePlayer.getState()._ensureShuffleOrder();
usePlayer.getState().addToQueue(faixa('x'));
usePlayer.getState().addToQueue(faixa('y'));
eq('shuffle: a primeira posta à mão é a próxima do percurso', aSeguir(), 'x');
await usePlayer.getState().next();
eq('shuffle: toca a primeira', atual(), 'x');
await usePlayer.getState().next();
eq('shuffle: e depois a segunda', atual(), 'y');

// O de uma playlist inteira: o mesmo sítio, pela ordem, de uma vez.
preparar();
usePlayer.getState().addToQueue(faixa('p'));
usePlayer.getState().addManyToQueue(fila('x', 'y'));
eq('uma playlist inteira entra depois das postas à mão, pela ordem', ids().join(), 'a,p,x,y,b,c,d');
eq('e o que toca não muda', atual(), 'a');
usePlayer.getState().addToQueue(faixa('w'));
eq('e conta como posta à mão para a seguinte', ids().join(), 'a,p,x,y,w,b,c,d');
preparar({ current: null, queue: [], queueIndex: 0 });
usePlayer.getState().addManyToQueue(fila('x', 'y'));
eq('com a fila vazia fica pronta na primeira, e as outras atrás', `${atual()}|${ids().join()}`, 'x|x,y');

preparar({ shuffle: true });
usePlayer.getState()._ensureShuffleOrder();
usePlayer.getState().playNext(faixa('x'));
eq('shuffle: o pré-carregamento segue o percurso até à pedida', aSeguir(), 'x');
await usePlayer.getState().next();
eq('shuffle: a pedida é a próxima do percurso', atual(), 'x');

preparar({ current: null, queue: [], queueIndex: 0 });
usePlayer.getState().playNext(faixa('x'));
await assentar();
eq('sem nada a tocar, "a seguir" é agora', atual(), 'x');

// ===========================================================================
console.log('\nquando uma reprodução conta');
// ===========================================================================

// A regra está testada em scripts/test-contagem-de-escuta.ts. Aqui prova-se a
// LIGAÇÃO: que o `playTrack` já não conta no clique e que o `_setProgress` --
// por onde passam os três motores -- conta no limiar. O `_setProgress` lê o
// relógio a sério, por isso a faixa tem 2 s (limiar de 1 s) e as leituras vão
// com o tempo real.
const curta = (id: string): Track => ({ ...faixa(id), durationSeconds: 2 });
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ler = (ms: number) => usePlayer.getState()._setProgress(ms, 2000);

preparar();
await usePlayer.getState().playTrack(curta('k1'), [curta('k1')], false, false,
  { surface: 'smart_shuffle', reasonCode: 'session_discovery', reason: 'teste' });
usePlayer.getState()._setIsPlaying(true);
eq('o clique já não conta', controlo.contagens.plays.length, 0);
eq('mas o início fica registado', controlo.contagens.inicios.join(), 'k1');
ler(0);
await esperar(400); ler(400);
eq('a 400 ms de 2 s ainda não conta', controlo.contagens.plays.length, 0);
await esperar(700); ler(1100);
eq('passada a metade, conta', controlo.contagens.plays.join(), 'k1');
eq('nas duas contagens', controlo.contagens.locais.join(), 'k1');
eq('e a recomendação ouvida alivia a aprendizagem', controlo.aprendizagem.escutas.join(), 'k1');
await esperar(500); ler(1600);
eq('e uma vez só', controlo.contagens.plays.length, 1);

preparar();
await usePlayer.getState().playTrack(curta('k2'), [curta('k2')]);
usePlayer.getState()._setIsPlaying(true);
ler(0);
await esperar(100); ler(1900);
await esperar(100); ler(2000);
eq('arrastar a barra até ao fim não conta', controlo.contagens.plays.length, 0);

preparar({ current: null, queue: [], queueIndex: 0 });
usePlayer.getState().adoptSession({ track: curta('k3'), queue: [curta('k3')], queueIndex: 0, positionMs: 1200 });
usePlayer.getState()._setIsPlaying(true);
ler(1200);
await esperar(600); ler(1800);
eq('um handoff a 60% já contou no outro dispositivo', controlo.contagens.plays.length, 0);

preparar({ current: null, queue: [], queueIndex: 0 });
usePlayer.getState().adoptSession({ track: curta('k4'), queue: [curta('k4')], queueIndex: 0, positionMs: 300 });
usePlayer.getState()._setIsPlaying(true);
ler(300);
await esperar(900); ler(1200);
eq('um handoff a 15% conta aqui quando passa a metade', controlo.contagens.plays.join(), 'k4');

// ===========================================================================
console.log('\no padrão que chega de outro aparelho');
// ===========================================================================

// REGRESSAO (14/9): a velocidade das Definições não passava do iPhone para o
// PC. Com uma faixa carregada, a chegada de uma edição só gravava a memória.
preparar({
  playbackRate: 1.3, padraoRate: 1,
  ajustesPorFaixa: { 'youtube:a': { rate: 1.3, ganhos: null, visto: 1 } },
});
usePlayer.getState()._carregarPadrao({
  'youtube:a': { rate: 1.3, ganhos: null, visto: 1 },
  'padrao:global': { rate: 0.8, ganhos: null, visto: 2 },
});
eq('a velocidade padrão chega', usePlayer.getState().padraoRate, 0.8);
eq('a faixa que toca não muda a meio', usePlayer.getState().playbackRate, 1.3);
usePlayer.getState()._carregarPadrao({ 'youtube:a': { rate: 1.3, ganhos: null, visto: 1 } });
eq('sem padrão na conta, fica o que já cá estava', usePlayer.getState().padraoRate, 0.8);

// ===========================================================================
console.log('\ntocar numa música abre o leitor');
// ===========================================================================
preparar({ expanded: false });
await usePlayer.getState().playTrack(faixa('c'), undefined, true);
eq('uma lista que pede (shouldExpand) abre o leitor', usePlayer.getState().expanded, true);
preparar({ expanded: false });
await usePlayer.getState().next();
eq('o seguinte não abre nada', usePlayer.getState().expanded, false);
preparar({ expanded: false });
await usePlayer.getState().playTrack(faixa('c'));
eq('sem o pedido fica fechado', usePlayer.getState().expanded, false);

// ===========================================================================
console.log('\nsem rede, a fila só pára no que está no telemóvel');
// ===========================================================================
// No telemóvel estão a 'a' e a 'd' (docs/PLANO-OFFLINE-SOCIAL-DESCOBERTA-PC.md).
definirPodeTocarSemRede((t) => t.sourceId === 'a' || t.sourceId === 'd');
preparar();
controlo.offline = true;
await usePlayer.getState().next();
eq('next salta a b e a c', atual(), 'd');
eq('no fim da fila, sem mais nada no telemóvel, não há seguinte', usePlayer.getState().peekNextTrack()?.sourceId ?? null, null);
await usePlayer.getState().prev();
eq('prev volta pela mesma regra', atual(), 'a');
eq('a seguinte a pré-carregar (crossfade) também salta', usePlayer.getState().peekNextTrack()?.sourceId, 'd');
controlo.offline = false;
eq('com rede volta a ser a seguinte', usePlayer.getState().peekNextTrack()?.sourceId, 'b');
preparar({ current: faixa('b'), queueIndex: 1, isPlaying: false });
controlo.offline = true;
eq('sessão restaurada numa faixa fora do telemóvel muda', usePlayer.getState().ajustarSessaoSemRede(), true);
eq('para a primeira da fila que está no telemóvel', atual(), 'd');
eq('e o índice acompanha', usePlayer.getState().queueIndex, 3);
eq('e não volta a mexer se já está numa que toca', usePlayer.getState().ajustarSessaoSemRede(), false);
preparar({ current: faixa('b'), queueIndex: 1, isPlaying: false });
eq('com rede, a sessão restaurada fica onde estava', usePlayer.getState().ajustarSessaoSemRede(), false);
definirPodeTocarSemRede(null);

// ===========================================================================
console.log('\nlimpar o que vem a seguir (o "Clear" do Up next)');
// ===========================================================================
preparar({ current: faixa('b'), queueIndex: 1, autoplayRadio: false });
eq('saem as duas que faltavam', usePlayer.getState().limparProximas(), 2);
eq('fica a que já tocou e a que toca', ids().join(), 'a,b');
eq('a que toca continua a tocar', atual(), 'b');
eq('e o índice não mexe', usePlayer.getState().queueIndex, 1);
eq('já não há seguinte', usePlayer.getState().peekNextTrack(), null);
eq('limpar outra vez não faz nada', usePlayer.getState().limparProximas(), 0);
{
  // Com shuffle, "a seguir" é o percurso: c já tocou (vem antes no percurso),
  // por isso fica, mesmo estando DEPOIS da atual na fila.
  const q = fila('a', 'b', 'c', 'd');
  preparar({
    current: q[1], queue: q, queueIndex: 1, shuffle: true, autoplayRadio: false,
    shuffleOrder: [trackKey(q[2]), trackKey(q[1]), trackKey(q[3]), trackKey(q[0])],
  });
  eq('com shuffle saem as que faltam no percurso', usePlayer.getState().limparProximas(), 2);
  eq('a que já tocou no percurso fica', ids().join(), 'b,c');
  eq('a atual continua a ser a mesma', atual(), 'b');
  eq('e o índice aponta para ela', usePlayer.getState().queue[usePlayer.getState().queueIndex].sourceId, 'b');
  eq('e não sobra nada a seguir', usePlayer.getState().upcomingQueue().length, 0);
}

// ===========================================================================
console.log('\narrastar no Up next (o PC e o iPhone passam posições do que se VÊ)');
// ===========================================================================
{
  // Com shuffle o Up next é o percurso, e era por isso que o PC não deixava
  // arrastar (João, 25/9). Mover mexe no percurso; a fila fica como estava.
  const q = fila('a', 'b', 'c', 'd', 'e');
  preparar({
    current: q[0], queue: q, queueIndex: 0, shuffle: true, autoplayRadio: false,
    shuffleOrder: [trackKey(q[0]), trackKey(q[3]), trackKey(q[1]), trackKey(q[4]), trackKey(q[2])],
  });
  const vistas = () => usePlayer.getState().upcomingQueue().map((p) => p.track.sourceId).join();
  eq('com shuffle, o Up next segue o percurso', vistas(), 'd,b,e,c');
  usePlayer.getState().reordenarProximas(3, 0);
  eq('arrastar a última para o topo', vistas(), 'c,d,b,e');
  eq('a fila em si não mexe', ids().join(), 'a,b,c,d,e');
  eq('a seguinte passa a ser a arrastada', usePlayer.getState().peekNextTrack()?.sourceId, 'c');
  preparar({ current: faixa('a'), queueIndex: 0, shuffle: false, autoplayRadio: false });
  usePlayer.getState().reordenarProximas(0, 2);
  eq('sem shuffle mexe na própria fila', ids().join(), 'a,c,d,b');
}

console.log('\no "Undo" de tirar da fila (3/10)');
// ===========================================================================
{
  preparar({ autoplayRadio: false });
  const foto = usePlayer.getState().fotografiaDaFila();
  usePlayer.getState().removeFromQueue(2);
  eq('saiu a c', ids().join(), 'a,b,d');
  eq('repõe', usePlayer.getState().reporFila(foto), true);
  eq('a fila volta como estava', ids().join(), 'a,b,c,d');
  eq('e a que toca continua a mesma', `${atual()}@${usePlayer.getState().queueIndex}`, 'a@0');

  preparar({ current: faixa('b'), queueIndex: 1, autoplayRadio: false });
  const antesDoClear = usePlayer.getState().fotografiaDaFila();
  eq('o Clear tira as que faltam', usePlayer.getState().limparProximas(), 2);
  await usePlayer.getState().next();
  eq('com o fim da fila, "seguinte" não troca nada', atual(), 'b');
  eq('o Undo do Clear repõe-nas', usePlayer.getState().reporFila(antesDoClear), true);
  eq('todas outra vez, e a b a tocar', `${ids().join()}|${atual()}@${usePlayer.getState().queueIndex}`, 'a,b,c,d|b@1');

  preparar({ autoplayRadio: false });
  const velha = usePlayer.getState().fotografiaDaFila();
  usePlayer.getState().removeFromQueue(3);
  await usePlayer.getState().playTrack(faixa('x'), fila('x', 'y'));
  eq('com outra música a tocar, não repõe nada', usePlayer.getState().reporFila(velha), false);
  eq('e a lista nova fica', ids().join(), 'x,y');
}

console.log('\n"anterior" na primeira faixa recomeça-a (3/10)');
// ===========================================================================
{
  preparar({ autoplayRadio: false, positionMs: 2000 });
  await usePlayer.getState().prev();
  eq('fica na mesma faixa', atual(), 'a');
  eq('e volta ao início', usePlayer.getState().positionMs, 0);
  preparar({ autoplayRadio: false, shuffle: true, shuffleOrder: fila('a', 'b', 'c', 'd').map(trackKey), positionMs: 2000 });
  await usePlayer.getState().prev();
  eq('com shuffle, no início do percurso, também', `${atual()}@${usePlayer.getState().positionMs}`, 'a@0');
}

console.log('\no último toque ganha (2/10, o Mix que chegava depois)');
// ===========================================================================
{
  preparar({ autoplayRadio: false });
  const doMix = novaEscolha();
  await usePlayer.getState().playTrack(faixa('x'), fila('x', 'y'), false, false, undefined, null);
  eq('tocar noutra música faz o Mix que esperava desistir', doMix(), false);
  eq('e a escolhida continua a tocar', atual(), 'x');
  const outro = novaEscolha();
  await usePlayer.getState().next(false);
  eq('o avanço sozinho da fila não é uma escolha', outro(), true);
  await usePlayer.getState().next();
  eq('o seguinte à mão é', outro(), false);
  const antes = novaEscolha();
  await usePlayer.getState().prev();
  eq('o anterior também', antes(), false);
  const primeiro = novaEscolha();
  const segundo = novaEscolha();
  eq('um Mix pedido depois de outro ganha-lhe', `${primeiro()},${segundo()}`, 'false,true');
  const lista = novaEscolha();
  await usePlayer.getState().playShuffled(fila('p', 'q', 'r'));
  await assentar();
  eq('o Play aleatório de uma lista conta', lista(), false);
  const interno = novaEscolha();
  await usePlayer.getState().playTrack(faixa('z'), undefined, false, true);
  eq('uma troca interna (rádio, motor) não conta', interno(), true);
}

// "End of track" no temporizador (16/10): o fim natural para a música em vez
// de avançar, e o motor não prepara a seguinte (sem crossfade por cima do fim).
console.log('\nEnd of song');
{
  preparar({ isPlaying: true });
  usePlayer.getState().setSleepTimerNoFimDaFaixa();
  eq('ligado', usePlayer.getState().pararNoFimDaFaixa, true);
  eq('o motor não prepara a seguinte', usePlayer.getState().proximaFaixaParaOMotor(), null);
  check('a seta "seguinte" continua a ter para onde ir', !!usePlayer.getState().proximaFaixa());
  usePlayer.setState({ repeatMode: 'one' });
  usePlayer.getState()._onYtStateChange('ended');
  await assentar();
  eq('no fim, a mesma faixa (não avançou, nem com o repeat de uma)', atual(), 'a');
  eq('e parou', usePlayer.getState().isPlaying, false);
  eq('e desligou-se', usePlayer.getState().pararNoFimDaFaixa, false);
  usePlayer.getState().setSleepTimerNoFimDaFaixa();
  usePlayer.getState().setSleepTimer(15);
  eq('escolher minutos desliga o fim da faixa', usePlayer.getState().pararNoFimDaFaixa, false);
  usePlayer.getState().setSleepTimer(0);
}

// As falhas caladas e o que a revisão encontrou (25/12).
console.log('\nrepetir e fins de fila (25/12)');
{
  const caladas = () => controlo.eventos.filter((e: any) => e.nome === 'falha_calada').map((e: any) => `${e.dados.tipo}/${e.dados.modo ?? ''}`).join();
  preparar({ repeatMode: 'one' });
  eq('com o repeat de uma, o motor repete', repeteEstaMusica(), true);
  usePlayer.getState().setSleepTimerNoFimDaFaixa();
  eq('com o "End of song" não: o fim tem de chegar', repeteEstaMusica(), false);
  usePlayer.getState().setSleepTimer(0);
  registarSeguirAmigo(() => true);
  eq('nem a seguir um amigo', repeteEstaMusica(), false);
  registarSeguirAmigo(() => false);
  registarOuvirJuntos(() => ({ sessao: { id: 'jam' }, fila: [] }) as any);
  eq('nem numa Jam, onde a sala ficava presa', repeteEstaMusica(), false);
  registarOuvirJuntos(() => null);

  preparar({ durationMs: 0, positionMs: 20_000 });
  await usePlayer.getState().seekTo(30_000);
  eq('sem duração conhecida, avançar não volta ao princípio', usePlayer.getState().positionMs, 30_000);

  const sozinha = fila('so');
  preparar({ queue: sozinha, current: sozinha[0], autoplayRadio: false, repeatMode: 'off', isPlaying: true });
  await usePlayer.getState().next(false);
  eq('o fim de uma fila que se quis assim não é uma falha', caladas(), '');
  preparar({ queue: sozinha, current: sozinha[0], autoplayRadio: true, repeatMode: 'off', isPlaying: true });
  // Uma por tipo de 10 em 10 minutos, e os casos de trás já podem ter gastado a vez.
  const agora = Date.now;
  Date.now = () => agora() + 3_600_000;
  try { await usePlayer.getState().next(false); } finally { Date.now = agora; }
  eq('com o Autoplay ligado e sem nada que juntar, regista-se', caladas(), 'fila-acabou/autoplay');
}

console.log('\nvoltar à fila que se deixou (9/11)');
// ===========================================================================
{
  const guardadas = { tipo: 'guardadas' as const, nome: 'Liked Songs' };
  const anterior = () => usePlayer.getState().filaAnterior;
  preparar({ current: faixa('b'), queueIndex: 1, autoplayRadio: false, positionMs: 42_000, origemDaFila: guardadas, filaAnterior: null });
  await usePlayer.getState().playTrack(faixa('x'), fila('x', 'y'), false, false, undefined, { tipo: 'pesquisa', nome: 'x' });
  eq('tocar de outra lista guarda a que se deixou', anterior()?.queue.map((t) => t.sourceId).join(), 'a,b,c,d');
  eq('com a música, o segundo e as que faltavam', `${anterior()?.faixa.sourceId}@${anterior()?.posicaoMs}|${anterior()?.faltam}`, 'b@42000|2');
  eq('volta', usePlayer.getState().voltarAFilaAnterior(), true);
  eq('a fila de antes, na música onde se ia', `${ids().join()}|${atual()}@${usePlayer.getState().queueIndex}`, 'a,b,c,d|b@1');
  eq('no segundo onde se ia', usePlayer.getState().positionMs, 42_000);
  eq('e de onde vinha', usePlayer.getState().origemDaFila?.nome, 'Liked Songs');
  eq('a que se deixou agora fica no lugar dela', anterior()?.queue.map((t) => t.sourceId).join(), 'x,y');
  eq('voltar outra vez troca as duas', usePlayer.getState().voltarAFilaAnterior() && ids().join(), 'x,y');
  eq('e a primeira fica outra vez guardada', anterior()?.origem?.nome, 'Liked Songs');
  usePlayer.getState().esquecerFilaAnterior();
  eq('o X esquece-a (28/11)', anterior(), null);
  eq('e a fila de agora fica como estava', ids().join(), 'x,y');

  preparar({ autoplayRadio: false, origemDaFila: guardadas, filaAnterior: null });
  await usePlayer.getState().playTrack(faixa('c'), fila('a', 'b', 'c', 'd'), false, false, undefined, guardadas);
  eq('outra música da MESMA lista não guarda nada', anterior(), null);

  preparar({ current: faixa('d'), queueIndex: 3, autoplayRadio: false, origemDaFila: guardadas, filaAnterior: null });
  await usePlayer.getState().playTrack(faixa('x'), fila('x', 'y'), false, false, undefined, { tipo: 'pesquisa', nome: 'x' });
  eq('sem músicas por ouvir, não há para onde voltar', anterior(), null);
  eq('e voltar não faz nada', usePlayer.getState().voltarAFilaAnterior(), false);

  preparar({ autoplayRadio: false, origemDaFila: guardadas, filaAnterior: null });
  await usePlayer.getState().playShuffled(fila('x', 'y', 'z'), false, { tipo: 'playlist', nome: 'Outra', id: 'p1' });
  await assentar();
  eq('o Shuffle de outra lista guarda a de antes, com o shuffle de antes', `${anterior()?.queue.length}|${anterior()?.shuffle}`, '4|false');
  eq('voltar desliga o shuffle que a outra ligou', usePlayer.getState().voltarAFilaAnterior() && usePlayer.getState().shuffle, false);
  eq('e a fila é a de antes', ids().join(), 'a,b,c,d');
}

console.log('\numa Jam ou um amigo por cima da tua fila (24/12)');
// ===========================================================================
{
  const loja = usePlayer.getState;
  const guardadas = { tipo: 'guardadas' as const, nome: 'Liked Songs' };
  let segue = true, deixou = 0;
  registarSeguirAmigo(() => segue, () => { segue = false; deixou++; });
  preparar({ current: faixa('b'), queueIndex: 1, autoplayRadio: false, positionMs: 42_000, origemDaFila: guardadas, filaAnterior: null });
  await loja().playTrack(faixa('dele'), [faixa('dele')], false, true);
  eq('a primeira dele guarda a tua fila', loja().filaAnterior?.queue.map((t) => t.sourceId).join(), 'a,b,c,d');
  eq('a música dele não diz que vem das tuas', loja().origemDaFila, null);
  await loja().playTrack(faixa('dele2'), [faixa('dele2')], false, true);
  eq('a segunda não a troca', loja().filaAnterior?.origem?.nome, 'Liked Songs');
  loja().addToQueue(faixa('n1')); loja().playNext(faixa('n2')); loja().addManyToQueue(fila('n3', 'n4', 'a'));
  eq('o que juntas vai para a tua, e não se perde', loja().filaAnterior?.queue.map((t) => t.sourceId).join(), 'a,b,n2,c,d,n1,n3,n4');
  eq('com as contas certas', loja().filaAnterior?.faltam, 6);
  await loja().next();
  eq('o seguinte não pára a música dele', `${atual()}|${loja().isPlaying}`, 'dele2|true');
  loja().setSleepTimerNoFimDaFaixa(); loja()._onYtStateChange('ended');
  eq('o "End of track" também vale a seguir alguém', loja().isPlaying, false);
  await loja().playTrack(faixa('minha'), fila('minha', 'z'), false);
  eq('escolher outra deixa de o seguir', deixou, 1);
  eq('e toca', atual(), 'minha');
  segue = true;
  await loja().playShuffled(fila('s1', 's2', 's3'), false, guardadas);
  eq('o Shuffle de uma lista também', deixou, 2);
  loja().toggleShuffle?.();
  registarSeguirAmigo(() => false);

  let saiu = 0;
  let sala: PonteJam | null = { sessao: { id: 'jam' }, fila: [], anfitriao: true, convidadosControlam: false, temFaixa: true, semearAoTocar: true,
    sugerir: async () => {}, semearFila: async () => {}, anunciarFaixa: async () => {}, alternarPausa: async () => {}, procurar: async () => {},
    avancar: async () => {}, recuar: async () => false, sairAoFechar: async () => { saiu++; sala = null; return true; }, avisarErro: () => {} };
  registarOuvirJuntos(() => sala);
  preparar({ autoplayRadio: false, origemDaFila: guardadas, filaAnterior: null, shuffle: false });
  await loja().playTrack(faixa('jam1'), [faixa('jam1')], false, true);
  eq('entrar numa Jam também guarda a tua fila', loja().filaAnterior?.faltam, 3);
  usePlayer.setState({ sleepTimerEndsAt: Date.now() - 1 }); loja().checkSleepTimer(); await assentar();
  eq('o temporizador de dormir sai da Jam, senão a música seguinte acordava-te', `${saiu}|${loja().isPlaying}`, '1|false');
  eq('e cá fora a fila volta', loja().voltarAFilaAnterior() && ids().join(), 'a,b,c,d');
  registarOuvirJuntos(() => null);
}

console.log(mau === 0 ? '\n  Todos os casos passaram.\n' : `\n  ${mau} caso(s) a falhar.\n`);
process.exit(mau === 0 ? 0 : 1);
