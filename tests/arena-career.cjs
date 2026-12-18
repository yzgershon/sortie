'use strict';
// Isolate the pilot adapter from real accounts and storage. Exercise device
// swaps and out-of-order snapshots as well as the public flight thresholds.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('../arcade/career.js');
require('../arcade/sim.js');require('../arcade/airframes.js');
const {roster,frames,paints,unlocked,build}=globalThis.WingModels;
assert.equal(C.steps.length,21);
assert.deepEqual(C.names,['Bronze','Silver','Gold','Platinum','Diamond','Legend','Grandmaster'].flatMap(n=>['I','II','III'].map(t=>n+' '+t)));
C.steps.forEach((xp,i)=>{
  const p=C.info(xp);
  assert.equal(p.name,C.names[i]);
  assert.equal(p.index,i);
  assert.equal(p.percent,i===20?100:0);
  if(i)assert.equal(C.info(xp-1).index,i-1);
  assert.equal(C.info(p.to??1000000).index,Math.min(i+1,20));
  assert(C.patch(xp).includes('<svg'));
});
assert.equal(C.info(Infinity).xp,0);
assert.equal(C.info(-1000).index,0);
assert.deepEqual(roster.filter(i=>unlocked(i,0)),[0,1]);
assert.equal(roster.length,7);assert.equal(paints.length,6);
assert.equal(unlocked(3,20),false);
for(const i of roster){
  assert(unlocked(i,frames[i].unlock));assert(!unlocked(i,frames[i].unlock-1));
  for(const small of [true,false]){
    const mesh=build(i,small);
    assert(mesh.vertices.length>100&&mesh.vertices.every(Number.isFinite));
    assert(mesh.engines.length);
  }
}
const win={time:40,win:true,ended:true,mode:'combat',level:1,u:{kills:3},hits:6,dodges:0};
assert.equal(C.reward(win),184);
assert(C.reward(win,true)>C.reward(win));
for(const missing of [{ended:false},{reason:'offline'},{reason:'left'},{time:.5},{win:false,hits:0,u:{kills:0}}])assert.equal(C.reward({...win,...missing}),0);
assert.equal(C.reward({...win,u:{kills:100}}),750);
assert.equal(C.journal({tenths:20,briefs:2}),170);
const storage=new Map(),events={},writes=[];
let uid='A',watch,stops=0;
const window={WingCareer:C,Cloud:{careerOwner:()=>uid,friends:()=>({uid,
  watchProgress(fn){watch=fn;return ()=>{stops++};},
  postProgress:async (device,xp)=>{writes.push([device,xp]);}
})},addEventListener:(k,fn)=>events[k]=fn,dispatchEvent:()=>{}};
const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
vm.runInNewContext(fs.readFileSync(require.resolve('../js/insignia.js'),'utf8'),{window,localStorage,crypto:require('node:crypto').webcrypto,CustomEvent:class{}});
const P=window.Insignia;
let journal={tenths:20,briefs:2};
P.totals(()=>journal);P.sync();
const a=P.pilot();
assert.equal(a.xp(),170);assert.equal(a.award(100).after,270);
const [device]=writes[0],remote='1234567890abcdef'.repeat(2);
watch({[device]:50,[remote]:20});
watch({[device]:100,[remote]:10});
assert.equal(a.xp(),290);assert.equal(writes.length,1);
a.equip(1,1);const old=watch;
uid='B';journal={};P.sync();
assert.equal(stops,1);assert.equal(P.current(),0);
assert.equal(a.award(1),null);assert.equal(P.pilot().equipment().plane,undefined);
old({[remote]:900});assert.equal(P.current(),0);
P.pilot().award(30);assert.equal(P.current(),30);
uid='A';P.sync();
assert.equal(P.current(),120);assert.equal(P.pilot().equipment().plane,1);
assert.equal(P.pilot().award(751),null);
assert.equal(P.friendXP({rank:7}),C.steps[7]);
assert.equal(P.friendXP({tenths:20,briefs:2}),170);
events['sortie:session-ended']();
assert.equal(stops,3);
console.log('PASS 21 divisions, unlocks, aircraft meshes, rewards, offline merge and account isolation');
