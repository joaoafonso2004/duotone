/**
 * O podcast em destaque na pesquisa normal (14/12) -- src/lib/podcastEmDestaque.ts.
 *
 * Um utilizador pediu os criadores de podcasts na pesquisa de sempre, como os artistas.
 * A lista de podcasts responde a tudo, por isso a regra prova-se com o que ela respondeu
 * de verdade a 14/12 (os seis primeiros de cada pesquisa: título, autor, episódios):
 * quem procura um criador encontra-o, e quem procura uma música não leva com podcasts.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nucleoDoNome, podcastEmDestaque, seguidoEmDestaque } from '../src/lib/podcastEmDestaque.ts';
import type { Podcast } from '../src/lib/podcasts.ts';

let falhas = 0;
const caso = (nome: string, fn: () => void) => {
  try { fn(); console.log('  ok - ' + nome); } catch (e: any) { falhas++; console.log('  FALHOU - ' + nome + '\n    ' + e.message); }
};
const ler = (f: string) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const RESPOSTAS: Record<string, [string, string, number][]> = {
  "alex cooper": [
    ["Call Her Daddy","Alex Cooper",642],
    ["Alex Cooper  - Biography Flash","Inception Point AI",1],
    ["Alex Cooper","Alex Cooper",6],
    ["Fantasy Football 411","Alex Cooper",27],
    ["Music Mondays w/ MAZEMENT Podcast","Alex Cooper",55],
    ["Los Brothers del Wrestling","Alex Cooper and Ricardo Rd",3],
  ],
  "andrew huberman": [
    ["Huberman Lab","Scicomm Media",466],
    ["High Capacity – Nervous System Regulation, Stress Management, Burnout Recovery, Somatic Tools, Anxiety, Boundaries, Overwhe","Michelle Grosser – Inspired by Mel Robbins, Dr. Andrew Huberman, and Dr. Becky Kennedy",506],
    ["Accountable","Hosted By: Amanda McKinney | Inspired By: Mel Robbins, Brene Brown, Steven Bartlett, Andrew Huberman",75],
    ["The Unapologetic Entrepreneur","Hosted By: Amanda McKinney | Inspired By: Mel Robbins, Brene Brown, Steven Bartlett, Andrew Huberman",265],
  ],
  "blinding lights": [
    ["The Blinding Light","Gus",43],
    ["Scott Sigler Slices","Scott Sigler",393],
    ["Learn English Vocabulary","Jack Radford",132],
    ["Stuck Not Broken","Justin Sunseri",377],
    ["The Bobby Bones Show","iHeartPodcasts",2007],
    ["2024TikTok音乐排行榜｜海外版抖音最火热门","煌煌星上兔",241],
  ],
  "call her daddy": [
    ["Call Her Daddy","Alex Cooper",642],
    ["Call Her Daddy","DAFR",437],
    ["Call Her Daddy","juiol",619],
    ["Call Her Shadow Daddy","Call Her Shadow Daddy",15],
  ],
  "diary of a ceo": [
    ["The Diary Of A CEO with Steven Bartlett","DOAC",927],
    ["The Diary of a Praying CEO Podcast","Ade Ojomo and Guest CEO's",62],
    ["The Diary Of A Young CEO","robertjhellwig1",19],
    ["Diary of a Healed CEO","Shafiah Khabeerah",1],
    ["The Diary of a Future CEO","The Perse School Cambridge",15],
    ["The Diary of a Future CEO","The Perse School Cambridge",15],
  ],
  "drake": [
    ["Drake - Biography Flash","Liquid Studios",59],
    ["Drake podcasten","RadioPlay",7],
    ["Drake and the Future of Music: AI, Copyright, and Authenticity","Inception Point AI",2],
    ["October's Very Owned: A Podcast About Drake","VICE",35],
    ["The Drake Shake","Neill Drake",17],
    ["Drake Sports Media Podcast","The Varsity Podcast Network",501],
  ],
  "god's plan": [
    ["Desperate Dependence on God | Discernment, Trust in God, God’s Plan, Decision Making, Overthinking","Dr. Bethany Bravery – Christian Life Coach, Speaker, Bible Teacher & Pastoral Counselor",5],
    ["Abide in the Fire | Bible Study, God’s plan, Trust God with all your heart, Encouragement, Difficult","Riley Shour | Bible Teacher, Author and Trauma Survivor",98],
    ["Her New Christian Walk | Overthinking, Mindset, Personal Growth, God’s Plan, Faith","Daritza Montiel | Christian Podcaster & Entrepreneur",11],
    ["God's Plan for Women | God's Plan, Peace of Mind, Trust in God, Clarity, Discernment","Joyce Averils - Life Purpose Coach",52],
    ["Identify You | Healing, Identity in Christ, Emotional Freedom, Confidence, God’s Plan, Journal Prompts","Shakera Brinson | Christian Life Coach, Identity Coach, Confidence Coach",165],
    ["Confident Christian Influence | Leadership, Intentional, Clarity, God’s Plan, Identity in Christ","Pam Pegram - Leadership and Personal Growth Coach for Christian Women",255],
  ],
  "hello": [
    ["hello","hy",0],
    ["Hello Hyrule: A Legend of Zelda Travelogue","Hello Hyrule",128],
    ["A Right Royal Podcast","Hello! Magazine Ltd",126],
    ["The Hello Someday Podcast For Sober Curious Women","Casey McGuire Davidson",349],
    ["Hello From The Magic Tavern","Arnie Niekamp",612],
    ["Hello Isaac","iHeartPodcasts",42],
  ],
  "huberman": [
    ["Huberman Lab","Scicomm Media",466],
    ["High Capacity – Nervous System Regulation, Stress Management, Burnout Recovery, Somatic Tools, Anxiety, Boundaries, Overwhe","Michelle Grosser – Inspired by Mel Robbins, Dr. Andrew Huberman, and Dr. Becky Kennedy",506],
    ["Accountable","Hosted By: Amanda McKinney | Inspired By: Mel Robbins, Brene Brown, Steven Bartlett, Andrew Huberman",75],
    ["Huberman Lab Recaps","Minipods",3],
    ["Kick In The Tush","Terrie Huberman",28],
    ["HawkeTalk","Erik Huberman",238],
  ],
  "joe rogan": [
    ["The Joe Rogan Experience","Joe Rogan",2000],
    ["The Joe Rogan AI Experience","Joe Rogan AI",7],
    ["Joe Rogan, UFOs, and the CIA: What Do We Know About the Whistleblower Exposing the Deep State's","CWEB",1],
    ["Joe Rogan, Michael Douglas, and Danny DeVito: What Do We Know About the Great Hollywood Escape?","CWEB",1],
    ["Keep Your Eyes Open","Floyd, Simon, Kamar and Chico",500],
    ["Joe Rogan and Spotify: What Do We Know About the $250 Million Handshake That Redefined Podcasting?","CWEB",1],
  ],
  "lex fridman": [
    ["Lex Fridman Podcast","Lex Fridman",506],
    ["Lex Fridman Podcast | 5 minute podcast summaries","5 minute podcast summaries",18],
    ["Lex Fridman Podcast","Fridman Podcast",200],
    ["5 minute podcast summaries of: Tim Ferriss, Hidden Brain, Sam Harris, Lex Fridman, Jordan Peterson","5 minute podcast summaries",104],
    ["Lex Fridman","gUTI",61],
    ["Lex Fridman Podcast","Munfarid Media",340],
  ],
  "stay": [
    ["Stay True with Madison Prewett Troutt","Madison Prewett Troutt",153],
    ["StayWithStay","StayWithStay",1],
    ["Improv'd - A StayFreshStayRaw Podcast","Stay Fresh Stay Raw",5],
    ["Staying Alive with Jon Gabrus & Adam Pally","SmartLess Media",105],
    ["Stay Tranquilo","Stay Tranquilo Network",181],
    ["Stay Wealthy Retirement Podcast","Taylor Schulte, CFP®",297],
  ],
  "steven bartlett": [
    ["The Diary Of A CEO with Steven Bartlett","DOAC",927],
    ["100 CEOs with Steven Bartlett","100 CEOs",5],
    ["Steven Bartlett - Biography Flash","Inception Point AI",1],
    ["Accountable","Hosted By: Amanda McKinney | Inspired By: Mel Robbins, Brene Brown, Steven Bartlett, Andrew Huberman",75],
    ["Diario de un CEO con Steven Bartlett","Steven Bartlett",113],
    ["The Unapologetic Entrepreneur","Hosted By: Amanda McKinney | Inspired By: Mel Robbins, Brene Brown, Steven Bartlett, Andrew Huberman",265],
  ],
  "taylor swift": [
    ["SWIFTIES CORNER","Taylor Swift's Fan club",1],
    ["Taylearning: A Taylor Swift Podcast","Winko Media, Bleav",176],
    ["Taylor Talk: The Taylor Swift Podcast | reputation | 1989 | Red | Speak Now | Fearless | Taylor Swift","TaylorTalk.org - The Taylor Swift Podcast by: Adam Bromberg, Diane, Steve",50],
    ["13: A Taylor Swift Fan Podcast","Ana Szabo, Nick Adams, Amy Nichols and Lacey Gee",516],
    ["We Need to Calm Down: a Taylor Swift Podcast","We Need to Calm Down",56],
    ["Tay To Z: A Taylor Swift Podcast","Devin and Gab",208],
  ],
  "theo von": [
    ["This Past Weekend w/ Theo Von","Theo Von",597],
    ["Sophie Cunningham, Theo Von, and the WNBA Culture Clash","CWEB",1],
    ["Stories from Theo and Matt","Theo and Matt",117],
    ["The Golden Hour","PodcastOne",495],
    ["Theo Von, Druski, and Roll Tide Willie: The Alabama Audition That Hit 2.8 Million Views","CWEB",1],
    ["Theo Von, Netflix, and the Podcast-to-Stage Paradox: What Do We Know About the I'm Doing Fine","CWEB",1],
  ],
};
const p = ([titulo, autor, episodios]: [string, string, number | null], i = 0): Podcast =>
  ({ id: String(i + 1), titulo, autor, capa: null, feed: 'https://a.example/f', episodios });
const daLista = (q: string) => podcastEmDestaque(q, RESPOSTAS[q].map((x, i) => p(x, i)))?.titulo ?? null;

caso('quem procura um criador ou um podcast encontra-o', () => {
  assert.equal(daLista('joe rogan'), 'The Joe Rogan Experience');
  assert.equal(daLista('lex fridman'), 'Lex Fridman Podcast');
  assert.equal(daLista('alex cooper'), 'Call Her Daddy');
  assert.equal(daLista('call her daddy'), 'Call Her Daddy');
  assert.equal(daLista('theo von'), 'This Past Weekend w/ Theo Von');
  assert.equal(daLista('diary of a ceo'), 'The Diary Of A CEO with Steven Bartlett');
});
caso('o autor da lista é uma empresa: conta quem vem no título', () => {
  assert.equal(daLista('steven bartlett'), 'The Diary Of A CEO with Steven Bartlett');
  assert.equal(daLista('huberman'), 'Huberman Lab');
  assert.equal(daLista('andrew huberman'), 'Huberman Lab');
});
caso('quem procura uma música ou um músico não leva com um podcast', () => {
  for (const q of ['drake', 'hello', "god's plan", 'blinding lights', 'taylor swift', 'stay']) assert.equal(daLista(q), null, q);
});
caso('as palavras que não pesam, os acentos e a pontuação não contam', () => {
  assert.equal(nucleoDoNome('The Joe Rogan Experience'), 'joe rogan');
  assert.equal(nucleoDoNome("  Joe  Rogan's PODCAST "), 'joe rogans');
  assert.equal(nucleoDoNome('Extremamente Desagradável'), 'extremamente desagradavel');
  assert.equal(nucleoDoNome('the podcast show'), '');
  assert.equal(podcastEmDestaque('the podcast', [p(['The Podcast', 'x', 300])]), null);
  assert.equal(podcastEmDestaque('', [p(['', '', 300])]), null);
});
caso('um abandonado ou uma cópia não aparece, e o apelido só vale no primeiro e se for grande', () => {
  assert.equal(podcastEmDestaque('hello', [p(['hello', 'hy', 9])]), null);
  assert.equal(podcastEmDestaque('hello', [p(['hello', 'hy', null])]), null);
  assert.equal(podcastEmDestaque('andrew huberman', [p(['Huberman Lab', 'x', 99])]), null);
  assert.equal(podcastEmDestaque('andrew huberman', [p(['Outro', 'x', 300]), p(['Huberman Lab', 'x', 300], 1)]), null);
  const sexto = Array.from({ length: 6 }, (_, i) => p([i === 5 ? 'Joe Rogan' : `Outro ${i}`, 'x', 300], i));
  assert.equal(podcastEmDestaque('joe rogan', sexto), null);
});
caso('os que se seguem aparecem com o princípio do nome, sem contar episódios', () => {
  const meus = [p(['The Joe Rogan Experience', 'Joe Rogan', null]), p(['Huberman Lab', 'Scicomm Media', null], 1)];
  assert.equal(seguidoEmDestaque('joe r', meus)?.titulo, 'The Joe Rogan Experience');
  assert.equal(seguidoEmDestaque('hub', meus)?.titulo, 'Huberman Lab');
  assert.equal(seguidoEmDestaque('andrew huberman', meus)?.titulo, 'Huberman Lab');
  assert.equal(seguidoEmDestaque('jo', meus), null, 'duas letras é cedo');
  assert.equal(seguidoEmDestaque('hey joe', meus), null, 'uma música com o nome lá dentro');
  assert.equal(seguidoEmDestaque('rogan', meus), null);
});
caso('só pergunta à lista quem já usa podcasts, depois de parar de escrever, e uma vez por pergunta', () => {
  const hook = ler('src/hooks/usePodcast.ts');
  assert.match(hook, /const pergunta = ativo && jaUsa && !seguido && q\.length >= 3 \? q : '';/);
  assert.match(hook, /const ESPERA_DO_DESTAQUE_MS = 500;/);
  assert.equal(hook.match(/procurarPodcasts\(/g)?.length, 1, 'a ficha e o cartão perguntam pela mesma memória');
  assert.match(hook, /if \(respostas\.get\(chave\) === pedido\) respostas\.delete\(chave\);/, 'uma falha não fica');
  const estado = ler('src/state/podcasts.ts');
  assert.match(estado, /export function usaPodcasts[\s\S]{0,140}if \(s\.seguidos\.length\) return true;\n\s+for \(const _ in s\.posicoes\) return true;\n\s+return false;/);
});
caso('o cartão está na pesquisa das duas apps, só nas Songs e por baixo do artista, sem saltar', () => {
  const ios = ler('src/screens/SearchScreen.tsx');
  assert.match(ios, /usePodcastEmDestaque\(query, tipoAtivo === 'musicas'\);\n\s+useSemSalto\(podcast\?\.id \?\? ''\);/);
  assert.match(ios, /\{cartaoDoDestaque\}\n\s+\{podcast \? <PodcastEmDestaque podcast=\{podcast\} \/> : null\}/);
  assert.match(ios, /ListHeaderComponent=\{cartaoDoDestaque \|\| podcast \|\|/);
  const pc = ler('src/desktop/paginas/BibliotecaPages.web.tsx');
  assert.match(pc, /usePodcastEmDestaque\(query, tipoAtivo === 'musicas'\)/);
  assert.match(pc, /<Revelar aberto=\{!!podcast\}>\{\(\) => <PodcastEmDestaque podcast=\{podcast!\} navigate=\{navigate\} \/>\}<\/Revelar>/);
  assert.ok(pc.indexOf('<ArtistaEmDestaque artista={destaque}') < pc.indexOf('<PodcastEmDestaque podcast={podcast!}'));
});

console.log(falhas ? `\n${falhas} falharam` : '\ntudo bem');
process.exit(falhas ? 1 : 0);
