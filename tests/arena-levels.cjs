'use strict';
// Deterministic solo exercises. No browser, shared scores or live matches.
const assert=require('node:assert/strict'),S=require('../arcade/sim.js');
const {sub,unit,length,basis,axesOf,dot,wrap,clamp}=S;
let checks=0;
function check(name,ok){assert.ok(ok,name);console.log(++checks,name);}
const fly=(s,n,input={})=>{for(let i=0;i<n&&!s.ended;i++)S.tick(s,input);};
function pilot(s,boost){
  const u=s.u,f=axesOf(u)[2];
  if(u.respawn)return {};
  const cost=e=>length(sub(e.p,u.p))+2400*(1-dot(unit(sub(e.p,u.p)),f));
  const g=s.mode==='circuit'?s.gates[s.gate]:s.enemies.filter(e=>!e.respawn&&!e.safe).sort((a,b)=>cost(a)-cost(b))[0];
  if(!g)return {x:.8,brake:true};
  const d=sub(g.p,u.p);
  const [x,y,z]=g.v?sub(S.lead({j:g,d,range:length(d)}),u.p):d;
  const r=Math.hypot(x,y,z),yaw=wrap(Math.atan2(x,z)-u.yaw),climb=Math.atan2(y,Math.hypot(x,z))-u.pitch;
  return {x:clamp(yaw*2.8,-1,1),y:clamp(climb*4,-1,1),brake:Math.abs(yaw)>.58,
    boost:r>1400||boost&&Math.abs(yaw)<.18&&Math.abs(climb)<.22,
    fire:Math.abs(yaw)<.072&&r<1210&&Math.abs(climb)<.067&&u.gunHeat<.82,
    lock:u.lock<1&&r>550,flare:s.warning&&s.warning.dist<430,reward:u.support&&u.health<60?1:0};
}
const finish=(s,fn)=>{
  while(!s.ended){
    S.tick(s,fn(s));
    assert.ok(s.tick<=60*s.limit+1&&s.shotsInAir.length<=14);
    if(s.tick%60===0)for(const j of s.actors)assert.ok(j.p.every(Number.isFinite));
  }
  return s;
};
const legacy=S.start(48,'combat'),warm=S.start(48,'combat',0);
fly(legacy,118,{fire:true});fly(warm,118,{fire:true});
check('unspecified challenge rules retain the original practice opening',legacy.u.kills===1&&legacy.score===warm.score&&warm.u.gunHeat===0);
for(const level of [1,2]){
  const s=S.start(2,'combat',level);
  const p=S.lead(S.contact(s));
  const travel=length(sub(p,s.enemies[0].p))/length(s.enemies[0].v);
  assert.ok(Math.abs(length(sub(p,s.u.p))-1670*travel)<.01);
  check('moving targets have a forward aiming cue '+level,p[2]>s.enemies[0].p[2]);
  fly(s,1,{fire:true});
  check('shots travel in world space before hitting '+level,s.shotsInAir.length===1&&!s.hits);
  for(let i=0;i<240&&!s.u.jammed;i++)S.tick(s,{fire:true});
  const bullets=s.shots;
  fly(s,22,{fire:true});
  check('continuous fire locks the hot cannon '+level,s.u.jammed&&s.shots===bullets);
  fly(s,110);
  check('ceasing fire restores control '+level,!s.u.jammed&&s.u.gunHeat<.1);
  const a=S.start(23,'combat',level);
  fly(a,75,{lock:true});assert.equal(a.u.lock,1);
  const target=a.u.locked;target.counter=0;S.tick(a);
  for(let i=0;i<240&&!a.blocks;i++)S.tick(a);
  check('a ready rival can decoy one missile and must recharge '+level,a.blocks===1&&a.missilesFired===1&&target.counter>10&&a.flares.length>=6);
  const course=S.start(21,'circuit',level);
  assert.deepEqual(course.gates,S.start(21,'circuit',level).gates);
  assert.notDeepEqual(course.gates,S.start(22,'circuit',level).gates);
  fly(course,151);
  check('a clean pass earns a precision chain '+level,course.gate===1&&course.chain===1&&course.perfect===1&&course.splits.length===1);
  const gate=course.gates[1];
  course.u.p=S.add(gate.p,basis(gate.yaw,0)[2],70);S.tick(course);
  assert.ok(course.recovering&&course.chain===0&&course.missed===1);
  const before=course.score;
  for(let i=0;i<280&&course.gate<2;i++)S.tick(course);
  check('recovery cannot earn a free precision bonus '+level,course.passed===2&&course.chain===0&&course.perfect===1&&course.score===before+100);
  for(let i=0;i<200;i++){
    const gates=S.start((i*3345229)>>>0,'circuit',level).gates;
    assert.equal(gates.length,18);assert.equal(gates.filter(g=>g.precision).length,4);
    for(const g of gates){
      const [x,y,z]=g.p;
      assert.ok(Math.max(Math.abs(x),Math.abs(z))<4100);
      assert.ok(y-g.r>S.floor(x,z)+29);
      const forward=basis(g.yaw,0)[2];
      for(let j=1;j<=10;j++){
        const [a,b,c]=S.add(g.p,forward,-44*j);
        assert.ok(b>S.floor(a,c)+32);
      }
    }
  }
  check('200 courses and all reset approaches clear the ground '+level,true);
  let wins=0;
  for(let j=0;j<12;j++){
    const seed=(39146217*j+1)>>>0;
    const idle=finish(S.start(seed,'combat',level),()=>({fire:true}));
    assert.ok(!idle.win);
    const battle=finish(S.start(seed,'combat',level),s=>pilot(s,false));
    if(battle.win)wins++;
    const route=finish(S.start(seed,'circuit',level),s=>pilot(s,true));
    assert.ok(route.win&&route.passed===18&&route.bestChain>3&&!route.dead&&route.splits.length===18);
    if(level===2)assert.ok(!finish(S.start(seed,'circuit',level),s=>pilot(s,false)).win);
  }
  check('burst fire and steering beat holding the trigger '+level,wins>=8);
  check('12 boosted runs finish with accurate chains '+level,true);
}
console.log(checks+' harder flight checks passed');
