// In-memory, server-ordered snapshots. Real SDK and Chromium coverage lives in cloud-adapter-browser.
const {store,root}=require('./support.cjs'),fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const hash=s=>require('crypto').createHash('sha256').update(s).digest('hex');
const user={email:'cadet@example.test',uid:'a'}, key='sortie:cloud-journal:a';
let passed=0;
function check(name,value){assert.ok(value,name);console.log('PASS '+name);passed++;}
function service(){
 const lists=[new Map(),new Map()], watch=new Set(), history=[], api={
  lists,history,completion:0,
  emit(scope){for(const receive of watch)receive(Boolean(scope),[...lists[scope].values()]);},
  watchAccount(uid,receive){assert.equal(uid,'a');watch.add(receive);api.emit(0);api.emit(1);return ()=>watch.delete(receive);},
  async put(uid,{id,digest,payload},base,privateData,retainOnly){
   const scope=+privateData, bucket=lists[scope], old=bucket.get(hash(id));
   assert.equal(uid,'a');assert.equal(hash(payload),digest);history.push({scope,id,digest,payload});
   if(retainOnly||((old?.digest||null)!==base&&old?.digest!==digest))return {conflict:true};
   bucket.set(hash(id),{id:hash(id),payload,digest});api.emit(scope);return {conflict:false};
  },
  async complete(){if(api.interrupt)throw Error('test interruption');api.completion++;}
 };
 return api;
}
async function device(adapter,mem={},options={}){
 const d=store(mem,options),{g,S}=d;
 for(const name of ['cloud-core','account-sync'])vm.runInContext(fs.readFileSync(path.join(root,'js',name+'.js'),'utf8'),g);
 await S.init();
 const engine=g.AccountSync.create({hash,storage:g.localStorage,adapter,changed:s=>d.status=s,online:()=>!d.offline,editing:()=>d.editing});
 d.engine=engine;d.connect=async()=>{engine.identity(user);await engine.link();await d.run();};
 d.run=async()=>{for(let i=0;i<4;i++){await engine.sync();await new Promise(r=>setImmediate(r));}};
 d.stop=()=>engine.identity(null);
 return d;
}
const flight={id:'a/1',flownAt:'2026-12-15',stage:'brief',course:'mitkadem',answers:{q_subject:'AW 1'}};
(async()=>{
 const api=service(),a=await device(api);
 a.S.setCourse('mitkadem');await a.S.save(flight);
 const legacy=a.g.CloudCore.canonical(a.g.CloudCore.project(a.S.get(flight.id),a.S.questions(true)));
 const digest=hash(legacy);
 api.lists[0].set(hash(flight.id),{id:hash(flight.id),digest,payload:legacy});
 a.mem[key]=JSON.stringify({schema:1,ack:{[flight.id]:digest},conflicts:{},completionPending:true});
 a.W.saveNote({id:'n',title:'note',body:'secret'});
 a.S.saveDraft({draftNew:true,answers:{q_subject:'private'},buffers:{test:'private'}});
 a.S.set('pin',{salt:'pin-secret',hash:'pin-secret'});a.S.addNextGoal('shelf');
 a.S.set('pilotProfile',{name:'secret',callsign:'',focus:'secret'});a.W.saveFeedback({body:'feedback'});
 const b=await device(api);
 await b.connect();
 check('first download on a clean device does not mark a cadet upload',api.completion===0);
 check('legacy cloud training restores before old device reconnects',b.S.count()===1&&b.S.get(flight.id).answers.q_subject==='AW 1');
 await a.connect();await b.run();
 check('legacy pending upload is completed exactly once',api.completion===1);
 check('upgrade retries pending completion without duplicating flight',!JSON.parse(a.mem[key]).completionPending&&!api.history.some(x=>!x.scope));
 check('private data fills the other device',b.W.note('n')?.body==='secret'&&b.S.readDraft(null)?.buffers.test==='private'&&b.S.nextGoals()[0].text==='shelf'&&b.W.feedbackDraft().body==='feedback'&&b.S.settings().pilotProfile.name==='secret');
 check('credentials, PIN, and sessions never leave the device',!JSON.stringify(api.history).includes('pin-secret')&&!b.S.settings().pin);
 b.S.clearDraft(null);b.S.removeNextGoal(b.S.nextGoals()[0].id);b.W.clearFeedback();await b.run();await a.run();
 check('remote draft, feedback and shelf removals reach first device',!a.S.readDraft(null)&&!a.S.nextGoals().length&&!a.W.feedbackDraft());
 a.offline=true;await a.S.save({...flight,answers:{q_subject:'offline'}});await a.run();
 check('offline write stays local',a.status.phase==='offline'&&!api.history.some(x=>x.payload.includes('offline')));
 await b.S.save({...flight,answers:{q_subject:'online'}});await b.run();
 a.offline=false;await a.run();
 check('concurrent edits retained without replacing either side',a.status.phase==='conflict'&&a.S.get(flight.id).answers.q_subject==='offline'&&b.S.get(flight.id).answers.q_subject==='online'&&api.history.some(x=>x.payload.includes('offline')));
 await a.engine.resolve(a.engine.conflicts()[0],'remote');await a.run();
 check('explicit review resolves divergent flight',a.status.phase==='synced'&&a.S.get(flight.id).answers.q_subject==='online');
 a.W.saveNote({id:'n',body:'private local'});b.W.saveNote({id:'n',body:'private remote'});
 await b.run();await a.run();
 check('private conflict stays private',a.status.phase==='conflict'&&api.history.every(x=>x.scope||!x.payload.includes('private')));
 await a.engine.resolve(a.engine.conflicts()[0],'local');await a.run();await b.run();
 check('choose device version propagates to second device',b.W.note('n').body==='private local');
 b.editing=true;await a.S.save({...flight,answers:{q_subject:'next'}});await a.run();await b.run();
 check('open editor defers inbound changes',b.S.get(flight.id).answers.q_subject==='online');
 b.editing=false;await b.run();check('editor exit resumes receive',b.S.get(flight.id).answers.q_subject==='next');
 await b.S.remove(flight.id);await b.run();await a.run();check('deleted record recoverable on second device',!a.S.count()&&a.S.trash()[0].record.id===flight.id);
 await a.S.restore(a.S.trash()[0].record);await a.run();await b.run();
 check('undo reaches other device',b.S.count()===1&&!b.S.trash().length);
 const stable=api.history.length;await a.run();await b.run();check('idle sync does not write again',stable===api.history.length);
 const options={},c=await device(api,{},options);c.engine.identity(user);const linking=c.engine.link();
 options.failWrites=true;await linking;await c.run();check('quota failure does not acknowledge restore',c.status.phase==='error'&&!c.mem[key]&&!c.S.count());
 options.failWrites=false;await c.run();check('retry after space is available',c.S.count()===1);
 c.stop();a.stop();b.stop();
 const blank=service(),empty=await device(blank);
 await empty.connect();
 check('nothing transferred means no local or roster timestamp',!empty.status.lastSync&&!blank.completion);
 empty.W.saveNote({id:'a',body:'only this device'});await empty.run();
 check('private change updates device time only',!!empty.status.lastSync&&!blank.completion);
 empty.stop();
 const race=service(),source=await device(race),other=await device(race);
 await source.S.save(flight);await source.connect();
 await other.connect();await other.run();await other.connect();
 check('opening the same account again never refreshes an old flight timestamp',race.completion===1);
 other.W.saveNote({id:'n',body:'one'});await other.run();await source.run();
 source.W.saveNote({id:'n',body:'first'});other.W.saveNote({id:'n',body:'second'});await source.run();
 await other.S.save({...flight,answers:{q_subject:'Training'}});await other.run();
 check('private conflicts do not suppress a successful training upload',other.status.phase==='conflict'&&race.completion===2);
 source.stop();other.stop();
 const lost=service(),resuming=await device(lost);await resuming.S.save(flight);
 const commit=lost.put;let once=true;lost.put=async(...args)=>{
  const result=await commit(...args);
  if(once){once=false;throw Error('interrupted after commit');}
  return result;
 };
 resuming.engine.identity(user);await resuming.engine.link();resuming.stop();
 const restart=await device(lost,resuming.mem);await restart.connect();
 check('post-commit interruption leaves one upload and one stamp after restart',lost.history.length===1&&lost.completion===1&&!JSON.parse(restart.mem[key]).uploadIntent);
 restart.stop();
 const isolated=service(),d=await device(isolated);
 await d.S.save(flight);isolated.interrupt=true;await d.connect();
 check('completion failure remains durable',d.status.phase==='error'&&JSON.parse(d.mem[key]).completionPending);
 isolated.interrupt=false;await d.run();check('completion retries once',isolated.completion===1&&d.status.phase==='synced');
 d.stop();const victim=await device(isolated);
 victim.engine.identity(user);const pending=victim.engine.link();victim.stop();await pending;await victim.run();
 check('logout cancels pending restore',!victim.S.count());
 const corrupt=service(),e=await device(corrupt);
 const forged=JSON.stringify({schema:1,kind:'draft',id:'sortie:auth',value:{email:'bad'}});
 const id=hash(JSON.stringify(['draft','sortie:auth']));corrupt.lists[1].set(id,{id,payload:forged,digest:hash(forged)});
 await e.connect();check('rejects invalid storage targets',e.status.phase==='error'&&!e.mem['sortie:auth']);e.stop();
 console.log(passed+' account sync checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
