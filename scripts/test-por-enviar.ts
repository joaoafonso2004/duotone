// As mensagens que se veem antes de o servidor as ter (23/12): lib/porEnviar.ts, state/porEnviar.ts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comAsPorEnviar, horaDaNova, semAsQueChegaram } from '../src/lib/porEnviar.ts';
import { vaiACaminhoDoPainel } from '../src/lib/menuDoAmigo.ts';

let falhas = 0;
function caso(nome: string, fn: () => void) {
  try { fn(); console.log(`  ok    ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU  ${nome}\n    ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const m = (id: string, s: number, de = 'aparelho') => ({ id, createdAt: new Date(s * 1000).toISOString(), de });

caso('uma por enviar entra no fim, e a do servidor ganha-lhe', () => {
  const por = [{ mensagem: m('c', 30), estado: 'a-enviar' as const }];
  assert.deepEqual(comAsPorEnviar([m('a', 10), m('b', 20)], por).map((x) => x.id), ['a', 'b', 'c']);
  const chegou = comAsPorEnviar([m('a', 10), m('c', 31, 'servidor')], por);
  assert.deepEqual(chegou.map((x) => x.id), ['a', 'c'], 'nunca duas vezes');
  assert.equal(chegou[1]!.de, 'servidor');
});
caso('uma falhada que afinal chegou deixa de estar falhada', () => {
  const por = [{ mensagem: m('c', 30), estado: 'falhou' as const }, { mensagem: m('d', 40), estado: 'falhou' as const }];
  assert.deepEqual(semAsQueChegaram(por, [{ id: 'c' }]).map((p) => p.mensagem.id), ['d']);
});
caso('a hora nunca fica antes da última que se vê', () => {
  const ultima = new Date(100_000).toISOString();
  assert.equal(Date.parse(horaDaNova(50_000, ultima)), 100_001);
  assert.equal(Date.parse(horaDaNova(200_000, ultima)), 200_000);
  assert.equal(Date.parse(horaDaNova(200_000, null)), 200_000);
});
caso('o id é o da linha: repetir não duplica', () => {
  const api = ler('src/api/social.ts');
  assert.match(api, /const jaTinhaChegado = \(error: \{ code\?: string \}, id\?: string\) => !!id && error\.code === '23505';/);
  assert.equal(api.match(/error && !jaTinhaChegado\(error, id\)/g)?.length, 2, 'a dois e em grupo');
  assert.match(api, /id && destinatarios\.length === 1 \? \{ id \} : \{\}/, 'vários destinatários não podem levar o mesmo id');
});
caso('enviar já não relê a conversa inteira, nem o aviso do Realtime da própria', () => {
  const hub = ler('src/components/SocialHub.tsx');
  const envio = hub.slice(hub.indexOf('const send=()=>{'), hub.indexOf('const ouvirJuntosCom='));
  assert.doesNotMatch(envio, /getChatMessages|getGroupMessages|await/);
  assert.match(hub, /minhaDaqui\(nova\)&&!saiuDaqui\(myId\?\?'',key,nova\.id\)/);
  assert.match(hub, /chegaramDoServidor\(myId,key,rows\)/);
});
caso('uma que não seguiu diz-se por baixo dela, com o que se pode fazer', () => {
  const e = ler('src/components/EstadoDoEnvio.tsx');
  assert.match(e, /Not sent/); assert.match(e, /'Try again'/); assert.match(e, /'Delete'/);
  assert.match(e, /<Revelar aberto=/, 'sem salto');
});
caso('o triângulo seguro do submenu do PC', () => {
  const painel = { esquerda: 300, direita: 580, topo: 100, fundo: 500 };
  assert.equal(vaiACaminhoDoPainel({ x: 200, y: 110 }, { x: 240, y: 170 }, painel), true, 'em diagonal para o painel');
  assert.equal(vaiACaminhoDoPainel({ x: 200, y: 110 }, { x: 202, y: 170 }, painel), false, 'a descer pela lista');
  assert.equal(vaiACaminhoDoPainel({ x: 200, y: 110 }, { x: 200, y: 110 }, painel), false, 'parado');
  assert.equal(vaiACaminhoDoPainel({ x: 200, y: 110 }, { x: 160, y: 120 }, painel), false, 'a afastar-se');
  const aEsquerda = { esquerda: 0, direita: 280, topo: 100, fundo: 500 };
  assert.equal(vaiACaminhoDoPainel({ x: 400, y: 110 }, { x: 360, y: 160 }, aEsquerda), true, 'com o painel do outro lado');
});

if (falhas) { console.error(`\n${falhas} caso(s) falharam`); process.exit(1); }
console.log('\nMensagens por enviar, sem duplicados, e o caminho até ao submenu passaram.');
