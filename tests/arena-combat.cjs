'use strict';
const assert=require('node:assert/strict');
const S=require('../arcade/sim.js')
function test(seed,level,x){
  const s=S.start(seed,'combat',level,'dogfight'),j=s.enemies[0];
  Object.assign(s.u,{p:[1300,1100,-1300],yaw:0,v:[0,0,183],speed:183});
  Object.assign(j,{p:[1300,1100,-2050],yaw:0,v:[0,0,183],launch:100,cool:0});
  s.time=7;s.tick=420;
  let shot;
  while(s.time<13){
    S.tick(s,shot?{x}:{});
    if(!shot&&s.incoming.length){shot=s.tick;assert.equal(s.u.health,100);assert.ok(j.firingAtYou>s.time);}
    if(shot&&s.tick-shot>68)break;
  }
  return [s.u.health,shot-420];
}
for(let l=0;l<3;l++){
  let straight=0,turned=0,count=0,first=Infinity;
  for(let i=1;i<=100;i++){
    const [a,f]=test(i*731,l,0),[b]=test(i*731,l,1);
    straight+=100-a;turned+=100-b;if(f>0)count++;if(f>0)first=Math.min(first,f);
  }
  assert.ok(first>=24&&count>50&&straight>0&&turned<straight*.4);
  console.log({level:l,straight,turned,count,first});
}
const ship={p:[0,0,0],yaw:0,v:[0,0,180]};
let first=S.threat(ship,[0,0,-534],[0,0,435],{name:'ECHO'});
assert.equal(first.eta,2);assert.equal(first.source,'ECHO');assert.equal(Math.abs(first.angle),Math.PI);
let next=S.threat(ship,[0,0,344],[0,0,-620],{name:'KITE'},true);
assert.equal(next.eta,.4);assert.equal(S.soonest(first,next),next);
assert.equal(S.threat(ship,[0,0,544],[0,0,435],{name:'ECHO'}).eta,null);
for(const type of ['quick','dogfight']){
 const s=S.start(6242,'combat',1,type);
 assert.equal(s.goal,type==='quick'?10:3);assert.equal(s.enemies.length,type==='quick'?5:1);
 assert.equal(s.limit,0);s.tick=90*60+1;S.tick(s);assert.ok(!s.ended);
 const attacker=s.enemies[0];attacker.kills=s.goal-1;
 s.u.health=4;s.incoming.push({owner:attacker,dir:[0,0,1],p:S.add(s.u.p,[0,0,-5]),life:1,damage:10});
 S.tick(s);assert.equal(attacker.kills,s.goal);assert.ok(s.ended&&!s.win);
 const q=S.start(33,'combat',1,type);q.u.kills=q.goal-1;
 const victim=q.enemies[0];victim.health=1;
 q.shotsInAir.push({dir:[0,0,1],p:S.add(victim.p,[0,0,-10]),life:.77});
 S.tick(q);assert.ok(q.ended&&q.win);assert.equal(q.u.kills,q.goal);
}
const s=S.start(777,'combat',1,'quick');
const enemy=s.enemies[1];
s.rockets.push({owner:enemy,target:s.u,p:S.add(s.u.p,[0,0,-440]),dir:[0,0,1],speed:385,path:[],age:1,life:4});
S.tick(s);assert.ok(s.warning?.eta>1&&s.warning.source===enemy.name);
assert(!s.warning.dial.ok);
assert.equal(S.impactTime(s,false),s.warning.eta);
for(const [eta,expected] of [[null,null],[.63,1.5],[3,2.35/.42+1]]){
 const test={...s,warning:{...s.warning,eta}};
 assert.equal(S.impactTime(test,true),expected);
 assert.equal(S.impactTime(test,false),eta);
 assert.equal(S.impactTime({...test,u:{...s.u,flareCount:0}},true),eta);
}
S.tick(s,{flare:true});assert.equal(s.u.health,64);assert.equal(s.warning,null);assert.equal(s.u.flareCount,4);
console.log('First-to-goal wins and losses, projected closure, launch, flare and warning clearance passed');
