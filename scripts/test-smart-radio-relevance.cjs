// Real radio pipeline; only network, account state and external discovery are mocked.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function load(file,mocks={}){
  const module={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(id=>{
    if(id in mocks)return mocks[id];
    if(id.startsWith('.')&&(id.includes('/lib/')||file.startsWith('src/lib/')))
      return load(path.join(path.dirname(file),id).replaceAll('\\','/')+'.ts');
    throw Error('Missing mock '+id);
  },module,module.exports);return module.exports;
}
const t=(id,title,artist='Isak Zigarro')=>({source:'youtube',sourceId:id,title,artist,durationSeconds:180,artworkUrl:null,album:null});
const identity=load('src/lib/identidadeDaMusica.ts');
let library=[],discovered=[],page=[],songRadio=[],flowCalls=0,radioMemo=null,refusing=false,radioOf=null,audioOf=null,censored=new Set();const audioAsks=[];const catalogAsks=[];const radioCalls=[];
const {fetchRadioTracks,radioDasMusicas}=load('src/api/radio.ts',{
  '../state/connectivity':{useConnectivity:{getState:()=>({offline:false})}},
  '../state/recommendationFeedback':{feedbackReady:async()=>{},filterSuggestions:ts=>ts},
  // "Allow explicit content" (1/12): ligada, o filtro deixa tudo passar.
  '../state/versoesClean':{filtroDeExplicitas:async()=>ts=>ts},
  './versaoDeAudio':{versaoDeAudio:async(s,may)=>{if(may)audioAsks.push(s.sourceId);return audioOf?.(s.sourceId,may)??null;},
    eCensurada:(id)=>censored.has('known '+id),
    procurarCensuradas:async(batch,ms)=>{assert.ok(ms<=4000);const f=batch.filter(x=>censored.delete(x.sourceId));f.forEach(x=>censored.add('known '+x.sourceId));return f.length>0;}},
  './library':{getLibrary:async()=>library},'../lib/cacheDaBiblioteca':{lerFaixas:fn=>fn()},
  './plays':{getFlowMix:async()=>{flowCalls++;return [t('bruno','Unrelated','Bruno Mars')];}},
  './albunsDoArtista':{paginaDoArtista:async()=>({musicas:page})},
  './perfilDeRecomendacoes':{lerPerfilDeRecomendacoes:async()=>({escutas:new Map(),externos:new Map()})},
  '../lib/idDaConta':{idDaConta:async()=>'conta-de-teste'},
  '../lib/pedidosAoYouTube':{emRecuo:()=>refusing},
  './descoberta':{candidatasParaDescoberta:async(...a)=>{catalogAsks.push(a[3]);return discovered;}},
  './ytMusic':{lerRadioPeloYtMusic:async(mix)=>{radioCalls.push(mix.playlistId);if(radioOf)return radioOf(mix.videoId);if(radioMemo&&songRadio.length)radioMemo.set(mix.playlistId,songRadio);return songRadio;},
    radioJaLido:(mix)=>radioMemo?.get(mix.playlistId)??null,reproducoesConhecidas:()=>null},
});
(async()=>{
  const current=t('current','Anchor'),heard=t('old-upload','Repeated song','Related artist');
  const blocked=new Set(identity.chavesDaMusica(heard));
  page=[{...heard,sourceId:'another-upload',title:'Repeated song (Official Audio)'}];
  assert.deepEqual(await fetchRadioTracks([current],[current],10,blocked,'session'),[],
    'catalog exhaustion does not reintroduce a recent song under another upload');
  assert.equal(flowCalls,0,'no global taste fallback for Smart/session continuation');
  discovered=[t('fresh','Fresh related song','Related artist'),page[0]];
  let result=await fetchRadioTracks([current],[current],10,blocked,'session');
  assert.deepEqual(result.map(t=>t.sourceId),['fresh'],'a short relevant batch beats padding with repetitions');
  const duplicate={...discovered[0],sourceId:'second-fresh-upload'};
  page=[duplicate];
  result=await fetchRadioTracks([current],[current,discovered[0]],10,new Set(),'session');
  assert.ok(!result.some(t=>t.sourceId==='second-fresh-upload'),'queue identity excludes alternate uploads too');
  discovered=[];page=[];
  assert.deepEqual(await fetchRadioTracks([current],[current],10,new Set(),'session'),[]);
  assert.equal(flowCalls,0,'missing related music stays empty instead of switching to Bruno Mars');
  // With a real video id, the song's own YouTube Music radio fills what the catalog could not (10/10).
  const video=t('sOevdW_9DHk','Fuera Del Planeta','Eloy Ft.Randy');
  songRadio=[video,t('zion-fantas','Fantasma','Zion'),t('jowell-shor','Shorty','Jowell & Randy')];
  result=await fetchRadioTracks([video],[video],10,new Set(),'session');
  assert.equal(radioCalls.at(-1),'RDAMVMsOevdW_9DHk','asks for the radio of that exact song');
  assert.deepEqual(result.map(t=>t.sourceId).sort(),['jowell-shor','zion-fantas'],'related songs, never the one playing');
  assert.equal(flowCalls,0,'still no global taste fallback');
  // The end-of-queue autoplay (15/10): the Flow filled whatever the related batch lacked,
  // and that is how Isak turned into Katy Perry. Related only, repeats as the last resort.
  songRadio=[];discovered=[];page=[];
  assert.deepEqual(await fetchRadioTracks([current],[current],10,new Set()),[],'automatic: nothing related, nothing at all');
  assert.equal(flowCalls,0,'automatic never asks the Flow either');
  discovered=[t('rel-1','Related one','Related artist'),t('rel-2','Related two','Other related')];
  const remembered=new Set(identity.chavesDaMusica(discovered[1]));
  result=await fetchRadioTracks([current],[current],10,remembered);
  assert.deepEqual(result.map(t=>t.sourceId).sort(),['rel-1','rel-2'],'automatic: a short related batch, a remembered related one before any other genre');
  assert.equal(flowCalls,0);
  // 15/10: what was heard in the last 24 h never comes back -- library songs included -- and
  // when repeating is the only way out, the one heard longest ago goes first.
  const now=Date.now(),hour=60*60*1000;
  const heardMap=(pairs)=>{const m=new Map();for(const [tr,at] of pairs)for(const k of identity.chavesDaMusica(tr))m.set(k,at);return m;};
  const fresh=t('fresh-2','Never heard','Other related'),justHeard=t('just-heard','Heard an hour ago','Other related'),
    yesterday=t('yesterday','Heard two days ago','Third related'),oldest=t('oldest','Heard a week ago','Fourth related');
  discovered=[justHeard,fresh,yesterday];
  result=await fetchRadioTracks([current],[current],10,new Set(),'session',heardMap([[justHeard,now-hour],[yesterday,now-48*hour]]));
  assert.deepEqual(result.map(t=>t.sourceId).sort(),['fresh-2','yesterday'],'heard an hour ago stays out; two days ago is fresh again');
  discovered=[justHeard,oldest];
  result=await fetchRadioTracks([current],[current],10,new Set(),'automatic',heardMap([[justHeard,now-hour],[oldest,now-20*hour]]));
  assert.deepEqual(result.map(t=>t.sourceId),['oldest','just-heard'],'last resort: repeats, the one heard longest ago first');
  // 16/10: at most ONE new song radio per batch; the ones already read (kept 2 h)
  // come for free, and the next seed is read only when they run short.
  discovered=[];page=[];songRadio=[t('rrrrrrrrrr1','Radio one','Other related')];radioCalls.length=0;radioMemo=new Map();
  const s1=t('aaaaaaaaaa1','One','Isak'),s2=t('aaaaaaaaaa2','Two','Isak'),s3=t('aaaaaaaaaa3','Three','Isak'),s4=t('aaaaaaaaaa4','Four','Isak');
  await fetchRadioTracks([s1,s2,s3,s4],[s1,s2,s3,s4],10,new Set(),'session');
  assert.deepEqual(radioCalls,['RDAMVMaaaaaaaaaa1'],'one request per batch, for the first seed');
  await fetchRadioTracks([s1,s2,s3,s4],[s1,s2,s3,s4],10,new Set(),'session');
  assert.deepEqual(radioCalls,['RDAMVMaaaaaaaaaa1','RDAMVMaaaaaaaaaa2'],'the first radio comes from memory; still short, so the next seed');
  radioMemo=null;
  // 29/12, a friend of João's: "Songs like this one" said there was nothing, or gave two songs of
  // the same band he already had. Three ways to get there, and each one now finds related music.
  const id=(n)=>`v${String(n).padStart(10,'0')}`,band='Drowning Pool';
  const rise=t(id(1),'Rise Up',band),mine=[t(id(2),'Bodies',band),t(id(3),'Reminded',band)];
  const related=(from)=>Array.from({length:14},(_,n)=>t(id(from+n),`Related ${from+n}`,`Band ${from+n}`));
  const ask=(opts,memory=new Set())=>fetchRadioTracks([rise],[rise],12,memory,'session',new Map(),opts);
  const byHand=(n=3)=>({aMao:true,leituras:{restam:n}});
  const others=(l)=>l.filter(x=>x.artist!==band).length;
  discovered=[];page=[];library=mine;radioCalls.length=0;
  // a) YouTube refused something a moment ago: background work waits, the person who pressed Radio asks once.
  refusing=true;radioOf=()=>related(100);
  assert.deepEqual((await ask()).map(x=>x.artist),[band,band],'in the background it still makes do with the library');
  assert.equal(radioCalls.length,0,'and asks nothing');
  result=await ask(byHand());
  assert.equal(result.length,12);assert.ok(others(result)>=9,'pressed by hand: other bands');
  assert.equal(radioCalls.length,1,'one request, no insisting');
  radioCalls.length=0;radioOf=()=>[];await ask(byHand());
  assert.equal(radioCalls.length,1,'an empty answer while refusing does not become three requests');
  // b) An upload has no radio of its own: another song of the same artist does.
  refusing=false;radioCalls.length=0;radioOf=(v)=>v===rise.sourceId?[]:related(100);
  result=await ask(byHand());
  assert.ok(others(result)>=9,'the radio of a sibling song');
  assert.deepEqual(radioCalls,[`RDAMVM${rise.sourceId}`,`RDAMVM${mine[0].sourceId}`]);
  // the same request never asks again for a video known to have none, even in its next attempt
  const shared={leituras:{restam:1}};radioCalls.length=0;await ask(shared);shared.leituras.restam=1;
  result=await ask(shared);
  assert.deepEqual(radioCalls,[`RDAMVM${rise.sourceId}`,`RDAMVM${mine[0].sourceId}`]);assert.ok(others(result)>=9);
  // c) Everything in this radio was already suggested, or is already saved: walk on to a related song's radio.
  for(const known of [false,true]){
    library=known?[...mine,...related(100)]:mine;radioCalls.length=0;
    radioOf=(v)=>v===rise.sourceId||mine.some(m=>m.sourceId===v)?related(100):related(200);
    result=await ask(byHand(5),known?new Set():new Set(related(100).flatMap(x=>identity.chavesDaMusica(x))));
    const fresh=result.filter(x=>Number(x.sourceId.slice(1))>=200).length;
    assert.ok(fresh>=6,`new music, not only what they have (${known?'saved':'suggested'}: ${fresh})`);
  }
  // Enough at the first try: still one request.
  library=mine;radioCalls.length=0;radioOf=()=>related(100);await ask(byHand());
  assert.equal(radioCalls.length,1,'a good radio costs what it always did');
  // 29/12, João: the song's own radio comes FIRST. One request brings about fifty; the catalogue is
  // one search per song, and that many searches is what got the app refused.
  library=[];radioCalls.length=0;catalogAsks.length=0;radioOf=()=>related(100);
  assert.equal((await ask(byHand())).length,12);
  assert.deepEqual([radioCalls.length,catalogAsks.length],[1,0],'a good radio: one request, no catalogue searches');
  radioOf=()=>related(100).slice(0,9);await ask();
  assert.deepEqual(catalogAsks,[6],'nine of twelve: the catalogue only looks for what is missing');
  catalogAsks.length=0;radioOf=()=>[];await ask();
  assert.deepEqual(catalogAsks,[24],'no radio at all: the catalogue does the whole job, as before');
  // 29/12, João: "the radio is recommending censored songs". A video's radio is all videos, which never
  // say which one is explicit; the radio of the song's AUDIO track brings the marked versions.
  library=[];radioCalls.length=0;audioAsks.length=0;
  audioOf=(v,may)=>may?'audioaudio1':null;radioOf=(v)=>v==='audioaudio1'?related(300):related(100);
  result=await ask(byHand());
  assert.deepEqual(radioCalls,['RDAMVMaudioaudio1'],'starts from the audio track, and never reads the video radio');
  assert.ok(result.every(x=>Number(x.sourceId.slice(1))>=300));assert.deepEqual(audioAsks,[rise.sourceId]);
  refusing=true;radioCalls.length=0;audioAsks.length=0;await ask(byHand());
  assert.deepEqual([audioAsks.length,radioCalls],[0,[`RDAMVM${rise.sourceId}`]],'while refusing: still one request, not two');
  refusing=false;
  // The catalogue says two of them are the clean version: the next ones take their place.
  const [bad1,bad2]=result.slice(3,5);censored=new Set([bad1.sourceId,bad2.sourceId]);radioOf=()=>related(300);
  result=await ask(byHand());
  assert.equal(result.length,12);assert.ok(!result.some(x=>x.sourceId===bad1.sourceId||x.sourceId===bad2.sourceId),'no censored version');
  censored=new Set();audioOf=null;
  // The Smart Shuffle fallback starts from the audio track too, and never suggests that same song back.
  audioOf=(v,may)=>may?'audioaudio1':null;radioCalls.length=0;radioMemo=new Map();songRadio=[{...rise,sourceId:'audioaudio1'},...related(300)];radioOf=null;
  const near=await radioDasMusicas([rise]);radioMemo=null;songRadio=[];audioOf=null;
  assert.deepEqual(radioCalls,['RDAMVMaudioaudio1']);
  assert.equal(near.length,14);assert.ok(!near.some(x=>x.track.sourceId==='audioaudio1'));
  // A song he has as a video comes back as its audio track: still a song he has, not a new one.
  const have=related(100).slice(0,12).map((x,n)=>({...x,sourceId:id(700+n)}));library=have;
  radioOf=(v)=>v===rise.sourceId?related(100).slice(0,12):related(400);
  result=await ask(byHand());
  assert.ok(result.filter(x=>Number(x.sourceId.slice(1))>=400).length>=6,'the other upload of a saved song does not count as new');
  radioOf=null;library=[];
  // The song radio (16/10): a video carries its views in the byline, an audio track does not.
  const {lerRadioDoYtMusic}=load('src/lib/albunsDoArtista.ts',{});
  const item=(id,linha)=>({playlistPanelVideoRenderer:{videoId:id,title:{runs:[{text:id}]},longBylineText:{runs:[{text:linha}]},lengthText:{runs:[{text:'3:00'}]}}});
  const lidos=lerRadioDoYtMusic({a:[item('vvvvvvvvvv1','Bad Bunny • 1.2B views • 2022'),item('aaaaaaaaaa1','Bad Bunny • Un Verano Sin Ti • 2022')]});
  assert.deepEqual(lidos.map(c=>c.reproducoes??null),['1.2B views',null],'views from a video; nothing invented for an audio track');
  console.log('Smart continuation: strict context, no repeated uploads, short batches and no global fallback passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
