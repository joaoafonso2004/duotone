const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { createStore } = require('zustand/vanilla');
let entregar, minha = null, recebida = null, mudouAMinha;
const mocks = {
  './player': { registarOuvirJuntos: () => {}, usePlayer: {} },
  zustand: { create: createStore }, 'react-native': { AppState: {} },
  '../api/ouvirJuntos': { lerSessao: () => new Promise(r => { entregar = r; }), lerFila: async () => [] },
  '../lib/playbackRate': { arredondar: v => Math.round(v * 100) / 100 }, './tomDaVelocidade': { useTomDaVelocidade: { getState: () => ({ manter: false }) }, ouvirOTom() {} },
  '../lib/seguirAmigo': {}, '../lib/passagemDoAmigo': { mesmaPassagem: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  './passagemDoAmigo': { minhaPassagem: () => minha, ouvirMinhaPassagem: f => { mudouAMinha = f; return () => {}; } },
  './passagemDaSala': { esquecerPassagensDaSala() { recebida = null; }, receberPassagemDaSala: p => { recebida = p; }, passagemRecebida: () => recebida },
  './falhasCaladas': { registarFalhaCalada: () => {} }, '../lib/playbackDiagnostics': { registarNaFila() {} }, '../lib/relogioPartilhado': {}, '../lib/sincronizacao': {}, '../lib/appVisibility': {}, '../lib/avisoDeRemocao': { avisarInfo: () => {} },
  '../lib/supabase': {}, '../api/descoberta': {}, '../lib/artistName': {},
  '../api/radio': {}, '../lib/radio': {},
  '../lib/deviceIdentity': { getDeviceId: async () => 'pc' },
  '../lib/jam': { velocidadeNaSessao: (v, s) => (s ? s.velocidade ?? 1 : v), passouParaMim: () => false, percursoDaSessao: p => p },
  '../lib/prefs': { getJamAutoFila: async () => false, getJamDesteAparelho: async () => null, setJamDesteAparelho: async () => {} }, '../lib/shuffle': { trackKey: t => `${t.source}:${t.sourceId}` }, '../lib/eventos': {},
};
const moduleOfStore = { exports: {} };
const file = require('node:path').resolve(__dirname, '../src/state/ouvirJuntos.ts');
const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
vm.runInNewContext(code, { module: moduleOfStore, exports: moduleOfStore.exports,
  require: n => { if (!(n in mocks)) throw Error(n); return mocks[n]; },
  clearInterval, clearTimeout, setTimeout, setInterval, Date, console,
}, { filename: file });
const store = moduleOfStore.exports.useOuvirJuntos;
async function main() {
  const antiga = { id: 'sala', track: null, aTocar: false, acabouEm: null };
  const confirmada = { ...antiga, track: { source: 'youtube', sourceId: 'nova' }, aTocar: true };
  store.setState({ sessao: antiga });
  const pedido = store.getState().actualizar();
  // O callback realtime aplica a confirmação enquanto a leitura antiga está em voo.
  store.setState({ sessao: confirmada });
  entregar(antiga); await pedido;
  assert.equal(store.getState().sessao, confirmada, 'a leitura antiga não repõe a pausa por cima do realtime');
  const normal = store.getState().actualizar();
  const novaPausa = { ...confirmada, aTocar: false };
  entregar(novaPausa); await normal;
  assert.equal(store.getState().sessao, novaPausa, 'uma leitura sem evento concorrente continua a atualizar');
  const filaEmVoo = store.getState().actualizar();
  const filaConfirmada = [{ id: 'nova-na-fila', posicao: 0, track: { source: 'youtube', sourceId: 'adicionada' } }];
  store.setState({ fila: filaConfirmada });
  entregar(novaPausa); await filaEmVoo;
  assert.equal(store.getState().fila, filaConfirmada, 'leitura antiga não apaga uma adição realtime à fila');
  const fim = store.getState().actualizar();
  store.getState().desligar(); entregar(confirmada); await fim;
  assert.equal(store.getState().sessao, null, 'respostas tardias não reabrem a Jam depois de sair');
  const api=mocks['../api/ouvirJuntos'];let filas=0,membros=0,aoEstado;
  api.fecharJamsAbandonadas=async()=>{};api.minhasSessoesAbertas=async()=>[];
  api.lerFila=async()=>{filas++;return [];};api.lerMembros=async()=>{membros++;return [];};api.relogioActualizado=async()=>null;
  api.itemDaLinha=r=>({id:r.id,posicao:r.posicao,track:r.track,postoPor:r.added_by});
  api.membroDaLinha=r=>({userId:r.user_id,pronta:r.ready,percentagem:r.download_pct,vistoEm:Date.parse(r.last_seen)});
  mocks['../lib/jam'].escolherSessao=()=>({escolhida:{sessao:confirmada},sobras:[]});mocks['../lib/jam'].aoAbrirAApp=()=>({voltar:{sessao:confirmada},sair:[]});
  mocks['../lib/jam'].semOApagado=(f,id)=>f.some(i=>i.id===id)?f.filter(i=>i.id!==id):f;
  mocks['../lib/appVisibility'].appEstaVisivel=()=>true;
  mocks['react-native'].AppState.addEventListener=(_n,fn)=>{aoEstado=fn;return {remove:()=>{}};};
  const callbacks=[];const channel={on:(_t,options,fn)=>{callbacks.push({options,fn});return channel;},subscribe:fn=>{fn('SUBSCRIBED');return channel;}};
  mocks['../lib/supabase'].supabase={channel:()=>channel,removeChannel:async()=>{}};
  await store.getState().ligar('guest');await new Promise(r=>setTimeout(r,125));filas=0;membros=0;
  const queueEvent=callbacks.find(c=>c.options.table==='listening_queue'&&c.options.event==='*').fn;
  const memberEvent=callbacks.find(c=>c.options.table==='listening_members'&&c.options.event==='*').fn;
  for(let i=11;i>=0;i--)queueEvent({new:{id:'item'+i,session_id:'sala',posicao:i,track:{source:'youtube',sourceId:'song'+i},added_by:'host'}});
  assert.equal(store.getState().fila.length,12);assert.equal(store.getState().fila[0].track.sourceId,'song0');
  memberEvent({new:{session_id:'sala',user_id:'host',ready:true,download_pct:100,last_seen:new Date().toISOString()}});
  assert.equal(store.getState().membros[0].pronta,true);assert.equal(filas,0);assert.equal(membros,0,'eventos completos não releem a lista');
  callbacks.find(c=>c.options.table==='listening_queue'&&c.options.event==='DELETE').fn({old:{id:'item0'}});
  assert.equal(store.getState().fila.length,11);
  const memberDelete=callbacks.find(c=>c.options.table==='listening_members'&&c.options.event==='DELETE').fn;
  memberDelete({old:{session_id:'outra',user_id:'host'}});assert.equal(store.getState().membros.length,1);
  memberDelete({old:{session_id:'sala',user_id:'host'}});assert.equal(store.getState().membros.length,0);
  for(let i=0;i<12;i++)queueEvent({new:{}});
  await new Promise(r=>setTimeout(r,125));assert.equal(filas,1,'doze eventos incompletos partilham uma recuperação');
  filas=0;aoEstado('inactive');aoEstado('active');await new Promise(r=>setTimeout(r,5));assert.equal(filas,0,'Centro de Controlo não faz nova leitura completa');
  // As passagens do AutoMix (30/12): quem entra pede o plano, e só vale para a primeira da fila.
  // Pelo canal privado delas (supabase/fechar-portas.sql), que leva o dono no nome.
  const enviados=[],privados=[],tirados=[];let comRede=true;
  const supa=mocks['../lib/supabase'].supabase;supa.realtime={isConnected:()=>comRede};
  supa.removeChannel=async c=>{if(c.nome)tirados.push(c.nome);};
  supa.channel=(nome,op)=>{if(!nome.startsWith('jampassa:'))return channel;
    assert.equal(op.config.private,true,'o canal das passagens é privado');
    const c={nome,state:'joined',ouvir:{},on:(t,o,fn)=>{c.ouvir[t+':'+o.event]=fn;return c;},subscribe:fn=>{c.estado=fn;return c;},
      send:async m=>{enviados.push(m);},track:async()=>{enviados.push({event:'estou-ca'});}};
    privados.push(c);return c;};
  mocks['./player'].usePlayer={getState:()=>({automix:true})};
  const plano=(de,para)=>({de,para:{sourceId:para},ganhos:[3,3],taxaEntra:1.2,taxaDepois:1.2,plano:{acertoEntra:1,semitons:0}});
  const ligarComo=async(eu,sessao)=>{callbacks.length=0;enviados.length=0;api.minhasSessoesAbertas=async()=>[];
    mocks['../lib/jam'].aoAbrirAApp=()=>({voltar:{sessao},sair:[]});await store.getState().ligar(eu);
    privados.at(-1).estado('SUBSCRIBED');store.setState({fila:[{id:'i',posicao:1,track:{source:'youtube',sourceId:'seguinte'}}]});};
  const daSala={...confirmada,hostId:'host',eqPartilhado:false};
  const {passagemDaSala,conduzAPassagemDaSala}=moduleOfStore.exports;
  await ligarComo('guest',daSala);
  assert.equal(privados.at(-1).nome,'jampassa:sala:host');
  assert.deepEqual(enviados.map(m=>m.event),['estou-ca'],'quem entra diz que está cá, e não manda mais nada');
  assert.ok(!callbacks.some(c=>c.options.event==='passagem'),'o canal aberto da sala não leva passagens');
  const receber=privados.at(-1).ouvir['broadcast:passagem'];
  receber({payload:{v:1,passagem:plano('nova','seguinte')}});
  assert.equal(passagemDaSala('nova').para.sourceId,'seguinte');assert.equal(passagemDaSala('outra'),null);
  receber({payload:{v:2,passagem:null}});assert.ok(passagemDaSala('nova'),'outra versão ignora-se');
  store.setState({fila:[{id:'j',posicao:1,track:{source:'youtube',sourceId:'mudou'}}]});
  assert.equal(passagemDaSala('nova'),null,'a fila mudou: aquela passagem já não é');
  minha=plano('nova','mudou');mudouAMinha();
  assert.equal(enviados.length,1,'um convidado não manda planos');assert.equal(conduzAPassagemDaSala(),false);
  await ligarComo('host',daSala);
  assert.equal(conduzAPassagemDaSala(),true);
  minha=plano('nova','seguinte');mudouAMinha();mudouAMinha();
  assert.equal(enviados.length,1,'o mesmo plano manda-se uma vez');
  assert.deepEqual([enviados[0].event,enviados[0].payload.passagem.taxaEntra,[...enviados[0].payload.passagem.ganhos]],['passagem',1,[0,0]],'a 1x, e sem o EQ que não partilhou');
  privados.at(-1).ouvir['presence:join']();assert.equal(enviados.length,2,'manda-o a quem entra');
  minha={...minha,plano:{acertoEntra:1.02,semitons:0}};mudouAMinha();
  assert.equal(enviados[2].payload.passagem,null,'um plano que mexa na velocidade desfaz-se na sala');
  recebida=plano('nova','seguinte');assert.equal(passagemDaSala('nova'),null,'o anfitrião usa o dele');
  // A sala muda de dono: outro canal, e o que o anterior mandou já não vale.
  const antes=privados.length;store.setState({sessao:{...daSala,hostId:'outro'}});
  assert.equal(recebida,null);assert.equal(tirados.at(-1),'jampassa:sala:host');assert.equal(privados.at(-1).nome,'jampassa:sala:outro');
  store.setState({sessao:{...daSala,hostId:'outro',aTocar:false}});assert.equal(privados.length,antes+1,'outra mudança da sala não o refaz');
  // Sem rede insiste (o cliente trata disso); recusado três vezes com rede, o SQL falta, e desiste.
  const recusado=privados.at(-1);comRede=false;for(let i=0;i<5;i++)recusado.estado('CHANNEL_ERROR');
  assert.notEqual(tirados.at(-1),recusado.nome);comRede=true;for(let i=0;i<3;i++)recusado.estado('CHANNEL_ERROR');
  assert.equal(tirados.at(-1),recusado.nome);
  store.getState().desligar();assert.equal(recebida,null);
  console.log('ok - AutoMix na Jam: o plano pede-se, manda-se uma vez e só vale para a primeira da fila');
  console.log('ok - Jam: leitura em voo não sobrescreve confirmação realtime nem reabre uma sala abandonada');
  console.log('ok - Realtime: 12 inserções e batimento de membro sem GETs, deletes isolados, recuperação agrupada e retomada estável');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
