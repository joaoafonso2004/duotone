/**
 * O que se redesenhava sem nada ter mudado (24/12, o relato de bateria da 9.2.2: 424 redesenhos por minuto
 * na conversa). `node --experimental-strip-types scripts/test-conversa-sem-redesenhos.ts`
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { manterIguais } from '../src/lib/amigosIguais.ts';
import { textoDeQuemTrabalha } from '../src/lib/quemTrabalha.ts';

const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

// Os amigos: o que não mudou é o mesmo objeto, e a lista também.
const faixa = (id: string, posicao = 0) => ({ sourceId: id, title: id, positionMs: posicao });
const amigo = (id: string, resto = {}) => ({ friendId: id, name: id, online: true, lastSeenAt: '1', currentlyPlaying: faixa('a') as object | null, musicActivity: { track: faixa('a'), at: 'x', listening: true }, ...resto });
const antes = [amigo('ana'), amigo('rui', { online: false })];
assert.equal(manterIguais(antes, [amigo('ana'), amigo('rui', { online: false })]), antes, 'nada mudou: a mesma lista');
assert.equal(manterIguais(antes, [amigo('ana', { lastSeenAt: '2' }), antes[1]!]), antes, 'online, a última vez não se mostra');
{
  const depois = manterIguais(antes, [amigo('ana', { currentlyPlaying: faixa('b') }), amigo('rui', { online: false })]);
  assert.notEqual(depois, antes);
  assert.notEqual(depois[0], antes[0], 'quem mudou de música muda');
  assert.equal(depois[1], antes[1], 'o outro fica');
}
for (const [porque, novo] of [
  ['saiu', amigo('ana', { online: false })], ['deixou de ouvir', amigo('ana', { currentlyPlaying: null })],
  ['andou na música', amigo('ana', { currentlyPlaying: faixa('a', 9000) })], ['mudou de nome', amigo('ana', { name: 'Ana' })],
  ['um campo novo', amigo('ana', { nota: 1 })],
] as const) assert.equal(manterIguais(antes, [novo, antes[1]!])[0], novo, porque);
assert.equal(manterIguais(antes, [antes[0]!, amigo('rui', { online: false, lastSeenAt: '2' })])[1]!.lastSeenAt, '2', 'offline, a última vez conta');
assert.deepEqual(manterIguais(antes, [antes[1]!, antes[0]!]).map((a) => a.friendId), ['rui', 'ana'], 'a ordem é a nova');
assert.notEqual(manterIguais(antes, [antes[1]!, antes[0]!]), antes);
assert.equal(manterIguais(antes, [antes[0]!]).length, 1, 'um que sai, sai');
assert.match(ler('src/state/social.ts'), /const friendsNow = [^\n]*manterIguais<SocialFriend>\(useSocial\.getState\(\)\.friends,/);

// A conversa: nem a store inteira, nem o rascunho fora do campo, nem as mensagens a cada desenho.
const hub = ler('src/components/SocialHub.tsx');
assert.doesNotMatch(hub, /useSocial\(\)/, 'a store inteira traz o rascunho');
assert.match(hub, /const social=useSocial\(useShallow\(doSocial\)\)/);
assert.doesNotMatch(/const doSocial=[\s\S]*?\}\);/.exec(hub)![0], /drafts/);
assert.match(hub, /<ComRascunho chave=\{key\}>\{draft=>group\?<GroupComposer/);
assert.match(hub, /const ordered=useMemo\(/);
const deps = /desenhar\.current\(m,index\)\}\/>,\n\s+\[([^\]]+)\]\)/.exec(hub)?.[1]?.split(',') ?? [];
for (const d of ['ordered', 'porEnviar', 'reacoes', 'aReagir', 'destacada', 'playlistsDoChat', 'citadasFora', 'idsCitadosFora', 'hoje', 'accent', 'tema', 'group', 'title', 'conversation', 'myId', 'hasOlder', 'older'])
  assert.ok(deps.includes(d), `a lista das mensagens não olha para ${d}`);

// O modo carro está sempre montado: fechado, não segue a posição.
assert.match(ler('src/components/ModoCarro.tsx'), /usePlayer\(\(s\) => \(visivel \? s\.positionMs : ultima\.current\)\)/);

// O relatório: uma visita curta que alocou muito também se vê.
const e = (ms: number, mb: number) => ({ ms, mb, desenhos: 1, quem: new Map() });
const linhas = textoDeQuemTrabalha(new Map([['Longa', e(40_000, 1)], ['Cara', e(5_000, 900)], ['Curta', e(5_000, 3)]])).join('\n');
assert.match(linhas, /Longa/); assert.match(linhas, /Cara/); assert.doesNotMatch(linhas, /Curta/);

// O videoclipe do Discover: pára escondido, desiste quando falha, e não puxa os 120.
const video = ler('modules/duotone-pano/ios/VideoDoCartao.swift'), cartao = ler('modules/duotone-pano/ios/DuotonePanoCartaoView.swift');
assert.match(video, /audiovisualBackgroundPlaybackPolicy = \.pauses/);
assert.match(video, /if item\.status == \.failed, veredicto == \.porSaber \{[^}]*veredicto = \.parado\n/);
assert.match(cartao, /relogio\.sereno = video != nil && !vivo && dedo\?\.embaixo != true/);
assert.match(cartao, /impresso = nil\n\s+porImprimir = true/);

console.log('A conversa, os amigos, o modo carro e o videoclipe: só trabalham quando algo muda.');
