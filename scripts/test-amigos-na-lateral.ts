// Quem aparece na lateral do PC (lib/amigosNaLateral.ts).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { amigosNaLateral, comQuemOuve, ligarOsAmigos, musicaDoAmigo, quantosOuvemComigo, quemOuveComigo } from '../src/lib/amigosNaLateral.ts';

const a = (friendId: string, name: string, over: Record<string, unknown> = {}) =>
  ({ friendId, name, username: name.toLowerCase(), status: 'accepted', online: true, currentlyPlaying: null, musicActivity: null, ...over });

// Como o `state/social.ts` as monta: o `currentlyPlaying` só vem com ele online;
// a música de quem ouve com a app em segundo plano vem no `musicActivity`.
const lista = [
  a('1', 'Zé'),
  a('2', 'Ana', { currentlyPlaying: { title: 'x' } }),
  a('3', 'Rui', { online: false }),
  a('4', 'Bia', { status: 'pending' }),
  a('5', 'Tiago', { currentlyPlaying: { title: 'z' } }),
  a('6', 'Inês'),
  // 8/11: o calito a ouvir com o iPhone no bolso. O Social punha-o em "Listening
  // now" e a lateral deixava-o de fora, por não estar online.
  a('7', 'calito', { online: false, musicActivity: { listening: true, track: { title: 'Careless Whisper' } } }),
  // Ouviu há pouco e parou: é o "Recently played" do Social, não está a ouvir.
  a('8', 'Duda', { online: false, musicActivity: { listening: false, track: { title: 'w' } } }),
];
const r = amigosNaLateral(lista);
assert.deepEqual(r.visiveis.map((x) => x.name), ['Ana', 'calito', 'Tiago', 'Inês', 'Zé'], 'a ouvir primeiro (também no bolso), depois por nome');
assert.equal(r.online, 5, '"N ONLINE" conta quem está na lista (a ouvir com o ecrã bloqueado também); offline parado e pendentes não');
assert.equal(r.resto, 0);
// A música de cada um, de onde vier.
assert.equal(musicaDoAmigo(lista[1])?.title, 'x', 'com a app à frente, o currentlyPlaying');
assert.equal((musicaDoAmigo(lista[6]) as { title: string } | null)?.title, 'Careless Whisper', 'no bolso, a do musicActivity');
assert.equal(musicaDoAmigo(lista[7]), null, 'parado não é a ouvir');
assert.equal(musicaDoAmigo(lista[0]), null);
const muitos = amigosNaLateral(Array.from({ length: 11 }, (_, i) => a(String(i), `A${String(i).padStart(2, '0')}`)));
assert.equal(muitos.visiveis.length, 8);
assert.equal(muitos.resto, 3, 'o resto vai para "+N more online"');
assert.deepEqual(amigosNaLateral([]).visiveis, []);
assert.equal(amigosNaLateral(Array.from({ length: 11 }, (_, i) => a(String(i), `A${i}`)), Infinity).visiveis.length, 11,
  'sem teto, para a fila do iPhone');

// A fila da Pesquisa do iPhone mostra TODOS os online, não só quem está a
// ouvir (1/10: um amigo online e parado não aparecia em lado nenhum).
const fila = readFileSync(new URL('../src/components/AmigosAOuvir.tsx', import.meta.url), 'utf8');
assert.match(fila, /amigosNaLateral\(amigos, Infinity\)/, 'a fila do iPhone usa a mesma escolha da lateral');
assert.doesNotMatch(fila, /!!a\.online && !!a\.currentlyPlaying/, 'a fila não volta a pedir música para mostrar um amigo');
// 8/11: a música de quem ouve com o ecrã bloqueado chega às duas listas, ao menu e ao "ouvir com".
assert.match(fila, /const faixa = musicaDoAmigo\(amigo\);/, 'a fila do iPhone');
const lateral = readFileSync(new URL('../src/desktop/AmigosNaLateral.web.tsx', import.meta.url), 'utf8');
assert.equal((lateral.match(/const faixa = musicaDoAmigo\(a\);/g) ?? []).length, 2, 'a lateral, larga e na régua');
assert.doesNotMatch(lateral, /const faixa = a\.currentlyPlaying/);
assert.match(readFileSync(new URL('../src/desktop/MenuDoAmigo.web.tsx', import.meta.url), 'utf8'), /faixaDoAmigo\(musicaDoAmigo\(amigo\)\)/, 'o menu do amigo');
assert.match(readFileSync(new URL('../src/state/ouvirComAmigo.ts', import.meta.url), 'utf8'), /if \(!musicaDoAmigo\(amigo\)\) return;/, 'o "ouvir com" segue quem ouve no bolso');
// 8/12 (o João: "só dá snap"): a caixa abre e fecha em altura; ao fechar mostra os últimos.
const lateralN = lateral.replace(/\r\n/g, '\n');
assert.match(lateralN, /const \{ montado, aSair \} = useSaida\(temAlguem, SAIR_MS\);/, 'a caixa espera pela saída');
assert.match(lateralN, /if \(temAlguem\) ultimos\.current = atuais;/, 'guarda os últimos à vista');
assert.match(lateralN, /if \(!montado \|\| !visiveis\.length\) return menus;/);
assert.equal((lateralN.match(/\{\.\.\.caixa\}/g) ?? []).length, 2, 'larga e na régua');
const casca = readFileSync(new URL('../src/desktop/casca.web.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
assert.match(casca, /\[data-dt~="amigos-caixa"\]\{ overflow: hidden; interpolate-size: allow-keywords; animation: dt-amigos-abre 300ms var\(--dt-entrada\) both; \}/);
assert.match(casca, /\[data-dt~="amigos-caixa"\]\[data-dt~="a-sair"\]\{ animation: dt-amigos-fecha 220ms var\(--dt-sair\) both; pointer-events: none; \}/);
assert.match(lateralN, /const SAIR_MS = 220;/, 'o mesmo tempo da animação de saída');
// O play de ouvir com um amigo é o disco de metal (10/12, o João: "tenho o botão metálico
// ativado"), na lateral e no Social, com o triângulo da barra do leitor: o centro de massa
// no centro, sem margens (a de 8/12, no glifo do Ionicons, deixava-o 1,5 px à direita).
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
assert.match(ler('src/desktop/AmigosNaLateral.web.tsx'), /<DiscoDePlay lado=\{26\} icone=\{sessoes\.has\(alvo\.friendId\) \? ICONES\.jam : undefined\} \/>/);
assert.match(ler('src/components/SocialOverview.web.tsx'), /<View \{\.\.\.marcar\('vira'\)\} style=\{styles\.vira\}><DiscoDePlay lado=\{26\} icone=\{sigo \? 'close' : undefined\}\/><\/View>/);
const disco = ler('src/components/PlayDeMetal.web.tsx');
assert.match(disco, /<path d=\{SIMBOLO_DO_PLAY\} fill=\{cor\} \/>/);
assert.ok(!/name="play"|marginLeft/.test(disco), 'o triângulo do PC não é o glifo nem leva margem');
assert.match(ler('src/desktop/DiscoDeMetal.web.ts'), /export const SIMBOLO_DO_PLAY = 'M7\.381 4v16l13\.856-8z';/);
// O centro de massa do triângulo (7.381,4), (7.381,20), (21.237,12) é o centro do quadrado de 24.
assert.ok(Math.abs((7.381 * 2 + 21.237) / 3 - 12) < 0.001 && (4 + 20 + 12) / 3 === 12);

// Quem ouve junto fica ligado (10/12, a A · Fio com a H2 da docs/amigos-juntos-maquete.html).
{
  const EU = 'eu';
  const ouve = (com?: string) => ({ currentlyPlaying: { title: 'Unhas Pintadas', ...(com ? { com } : {}) } });
  const raton = a('r', 'raton', ouve());
  const zyn = a('z', 'zyn', ouve('r'));
  const joao = a('j', 'Joao');
  const papeis = (l: ReturnType<typeof ligarOsAmigos>) => l.map((x) => `${x.amigo.name}:${x.papel ?? '-'}${x.anfitriao ? `>${x.anfitriao.name}` : ''}${x.ultimo ? '!' : ''}`);
  assert.equal(comQuemOuve(zyn), 'r');
  assert.equal(comQuemOuve(raton), null);
  assert.equal(comQuemOuve(a('x', 'x', ouve('x'))), null, 'consigo próprio não conta');
  assert.equal(comQuemOuve(a('x', 'x', { online: true, currentlyPlaying: null })), null, 'sem música não há com quem');
  // O ligado passa para logo a seguir ao anfitrião, mesmo que viesse antes pelo nome.
  const aaa = a('a', 'aaa', ouve('r'));
  assert.deepEqual(papeis(ligarOsAmigos(amigosNaLateral([zyn, joao, raton, aaa]).visiveis, EU)),
    ['raton:anfitriao', 'aaa:ligado>raton', 'zyn:ligado>raton!', 'Joao:-']);
  // Em cadeia (B segue C, A segue B): os dois com C.
  const c = a('c', 'c', ouve());
  const b2 = a('b', 'b', ouve('c'));
  const a2 = a('a', 'a', ouve('b'));
  assert.deepEqual(papeis(ligarOsAmigos([a2, b2, c], EU)), ['c:anfitriao', 'a:ligado>c', 'b:ligado>c!']);
  // O anfitrião fora da lista não liga ninguém; uma volta também não.
  assert.deepEqual(papeis(ligarOsAmigos([zyn, joao], EU)), ['zyn:-', 'Joao:-']);
  assert.deepEqual(papeis(ligarOsAmigos([a('p', 'p', ouve('q')), a('q', 'q', ouve('p'))], EU)), ['p:-', 'q:-']);
  // Contigo (a H2): o anel e "Listening with you", sem fio; e o número na tua cara.
  const comigo = [a('r', 'raton', ouve(EU)), a('z', 'zyn', ouve('r')), joao];
  assert.deepEqual(papeis(ligarOsAmigos(comigo, EU)), ['raton:comigo', 'zyn:comigo', 'Joao:-']);
  assert.equal(quantosOuvemComigo(comigo, EU), 2);
  assert.equal(quantosOuvemComigo(comigo, null), 0);
  assert.equal(quantosOuvemComigo([...comigo, a('k', 'k', { status: 'pending', ...ouve(EU) })], EU), 2, 'só amigos aceites');
  // O botão do leitor do iPhone (11/12): quem são, por nome.
  assert.deepEqual(quemOuveComigo(comigo, EU).map((x) => x.name), ['raton', 'zyn']);
  assert.deepEqual(quemOuveComigo([a('z', 'zyn', ouve(EU)), a('g', 'ganzas', ouve(EU))], EU).map((x) => x.name), ['ganzas', 'zyn']);
  assert.deepEqual(quemOuveComigo(comigo, null), []);
  // Sem sessão, ninguém é "comigo".
  assert.deepEqual(papeis(ligarOsAmigos([a('r', 'raton', ouve(EU))], null)), ['raton:-']);

  const lateral = ler('src/desktop/AmigosNaLateral.web.tsx');
  assert.match(lateral, /const linhas = useMemo\(\(\) => ligarOsAmigos\(visiveis, euId\), \[visiveis, euId\]\);/);
  assert.match(lateral, /top: papel === 'anfitriao' \? '50%' : -GAP_DAS_LINHAS,\n\s+bottom: papel === 'ligado' && ultimo \? '50%' : -GAP_DAS_LINHAS/, 'o fio vai do centro de uma cara ao da outra');
  assert.match(lateral, /\{papel === 'comigo' \? 'Listening with you' : `Listening with \$\{nomeDoAlvo\}`\}/);
  assert.match(lateral, /const onde = ligado \? null : posicaoDoAmigo\(faixa, agora\);/, 'o ligado não repete a barra');
  assert.match(lateral, /\{faixa && papel !== 'comigo' \? \(/, 'quem ouve contigo não tem o ▶ (seguias quem te segue)');
  assert.match(lateral, /void ouvirComAmigo\(alvo, sessoes\.get\(alvo\.friendId\)\)/, 'o ▶ de um ligado vai ao anfitrião');
  const casca = ler('src/desktop/casca.web.tsx');
  assert.match(casca, /quantosOuvemComigo\(socialFriends,session\?\.user\.id\)/);
  assert.match(casca, /\$\{ouvemComigo\} listening with you/);
  assert.ok(!/Stop/.test(casca.slice(casca.indexOf('const ouvemComigo'), casca.indexOf('const ouvemComigo') + 600)), 'sem o Stop (o João, 10/12)');
  const fr = ler('src/i18n/fr.ts');
  assert.match(fr, /"Listening with you": /);
  assert.match(fr, /"\{0\} listening with you": /);
  // O leitor do iPhone (11/12, a B): o botão na fila de baixo, só com alguém, fora de uma Jam.
  const comigoIos = ler('src/components/OuvemComigo.tsx');
  assert.match(comigoIos, /numaJam \? \[\] : quemOuveComigo\(amigos, euId\)/);
  assert.match(comigoIos, /!numaJam && quemOuveComigo\(s\.friends, euId\)\.length > 0/, 'o leitor só ouve um booleano');
  assert.match(comigoIos, /\{`\$\{comigo\.length\} with you`\}/);
  assert.match(comigoIos, /titulo="Listening with you"/);
  assert.doesNotMatch(comigoIos, /"(Stop|Remove)"|>(Stop|Remove)</, 'sem Stop nem Remove');
  assert.match(comigoIos, /aoIr\(\{ tipo: 'conversa', kind: 'friend', id: a\.friendId \}\)/);
  const leitor = ler('src/components/PlayerRoot.tsx');
  assert.match(leitor, /useSemSalto\(haQuemOuveComigo\);/);
  assert.match(leitor, /<PlayerControlRow iguais=\{haQuemOuveComigo\}>/);
  assert.match(leitor, /haQuemOuveComigo \? \[<BotaoOuvemComigo key="comigo"/);
  assert.match(leitor, /<FolhaOuvemComigo aoIr=\{\(d\) => \{ setExpanded\(false\); irParaNoIphone\(d\); \}\} \/>/);
  for (const k of ['{0} with you', 'Listening along', 'They hear what you play, where you are in the song.', 'No one is listening with you right now.']) {
    assert.ok(fr.includes(`"${k}": `), k);
  }
}
console.log('Amigos na lateral: passou.');
