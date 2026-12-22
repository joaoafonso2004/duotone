// As contas pequenas do "Depois" do iPhone (22/12): os nomes que não gritam, as capas brancas
// nos mosaicos, a duração que se aprende a ouvir, e o perfil com a seda do seu fundo.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { semGritar } from '../src/lib/semGritar.ts';
import { capaVazia } from '../src/lib/capaVazia.ts';
import { opcoesDoMenuDoAmigo } from '../src/lib/menuDoAmigo.ts';
import { previaDaConversa } from '../src/lib/previaDaConversa.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

assert.equal(semGritar('CUIDADO COM O CÃO'), 'Cuidado com o cão');
for (const nome of ['R&B', 'GYM', 'GYM 24', 'Noites de Verão', '2024 2025', '夜 の 歌', '']) assert.equal(semGritar(nome), nome, nome);

const cor = (v: number) => ({ r: v, g: v, b: v });
assert.equal(capaVazia(Array.from({ length: 16 }, () => cor(255))), true);
assert.equal(capaVazia(Array.from({ length: 16 }, (_, i) => cor(240 + (i % 3) * 5))), true, 'quase branco');
assert.equal(capaVazia([...Array.from({ length: 15 }, () => cor(255)), cor(200)]), false, 'com um desenho');
assert.equal(capaVazia(Array.from({ length: 16 }, () => cor(20))), false, 'uma capa toda preta é uma capa');
assert.equal(capaVazia([]), false);
assert.equal(capaVazia(null), false, 'por ler, mostra-se');

// O módulo liga-se ao leitor e ao aparelho; daqui só interessa a conta.
const fonte = ler('src/state/duracoes.ts');
const corpo = fonte.match(/export function aprender\([^)]*\): Mapa \{\n([\s\S]*?)\n\}/)![1];
const MAXIMO = Number(fonte.match(/const MAXIMO = ([\d_]+)/)![1].replace(/_/g, ''));
const aprender = new Function('MAXIMO', 'mapa', 'id', 'segundos', corpo).bind(null, MAXIMO) as (m: Record<string, number>, id: string, s: number) => Record<string, number>;
const mapa = { a: 100 };
assert.deepEqual(aprender(mapa, 'b', 180), { a: 100, b: 180 });
assert.equal(aprender(mapa, 'a', 100), mapa, 'nada muda: o mesmo mapa, sem voltar a guardar');
assert.equal(aprender(mapa, 'b', NaN), mapa);
assert.equal(aprender(mapa, 'b', 2), mapa, 'os primeiros instantes de um ficheiro não são a duração');
const cheio = Object.fromEntries(Array.from({ length: MAXIMO }, (_, i) => [`v${i}x`, 60]));
const depois = aprender(cheio, 'nova', 200);
assert.equal(Object.keys(depois).length, MAXIMO, 'não cresce para sempre');
assert.ok(!('v0x' in depois) && depois.nova === 200, 'sai a mais antiga');

// O ••• no perfil de um amigo: "You two" no lugar do "View profile"; em todo o lado, o de sempre.
const situacao = { nome: 'Ana', faixa: null, temJam: false, faixaGuardada: false, estouNumJam: false, tenhoFaixa: false, fixado: false, plataforma: 'ios' as const };
const ids = (s: object) => opcoesDoMenuDoAmigo({ ...situacao, ...s }).map((l) => l.id);
assert.ok(ids({}).includes('perfil') && !ids({}).includes('voces'));
assert.ok(ids({ noPerfil: true }).includes('voces') && !ids({ noPerfil: true }).includes('perfil'));

// A frase com a capa ao lado; sem ela (o PC), a de sempre.
const musica = { senderId: 'ana', itemType: 'track', message: null, trackTitle: 'Sky', trackArtist: 'Bo', trackArtwork: 'c' };
assert.equal(previaDaConversa(musica, 'eu', { comCapa: true }).texto, 'Sent Sky');
assert.equal(previaDaConversa(musica, 'eu').texto, 'Sky · Bo');
assert.equal(previaDaConversa({ ...musica, senderId: 'eu' }, 'eu', { comCapa: true }).texto, 'You sent Sky');

// A seda do perfil é a do fundo DELE, e não a da música que toca.
const vista = ler('src/components/SocialProfileView.tsx');
assert.match(vista, /const seda=useSedaDoPerfil\(cover\);/);
assert.match(ler('src/components/SedaDoPerfil.tsx'), /coresDoPerfil\(paleta\)/);
// O play da música do perfil também pausa (22/12): com ela no leitor, carregar não a recomeça.
assert.match(ler('src/components/SedaDoPerfil.tsx'), /const carregar = noLeitor \? \(\) => void usePlayer\.getState\(\)\.togglePlay\(\) : onTocar;/);
assert.match(ler('src/components/SedaDoPerfil.tsx'), /<PlayDeMetal lado=\{44\} label=\{rotulo\} aTocar=\{aTocar\} onPress=\{carregar\}/);
assert.match(vista, /onMenu=\{amigoDele\?setMenuDele:undefined\}/, 'o ••• só no perfil de um amigo');
assert.match(vista, /title="Remove friend\?"/, 'remover pede sempre confirmação');

console.log('os nomes, as capas, as durações, o menu e a seda do perfil passaram');
