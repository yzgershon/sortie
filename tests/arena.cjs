'use strict';
// Fixed-step checks, independent of refresh rate, network and rendering.
const assert=require('node:assert/strict'),S=require('../arcade/sim.js');
const {sub,unit,length,basis,axesOf,dot,wrap,clamp}=S;
let checks=0;
function check(label,value){assert.ok(value,label);console.log(++checks,label);}
function step(s,n,input={}){for(let i=0;i<n;i++)S.tick(s,typeof input==='function'?input(s):input);}
function pilot(s) {
 const u=s.u,f=axesOf(u)[2];
 if(u.respawn)return {};
 const rank=e=>length(sub(e.p,u.p))+2400*(1-dot(unit(sub(e.p,u.p)),f));
 const c=s.mode==='circuit'?s.gates[s.gate]:s.enemies.filter(e=>!e.respawn&&!e.safe).sort((a,b)=>rank(a)-rank(b))[0];
 if(!c)return {brake:true,x:.8};
 const [x,y,z]=sub(c.p,u.p),r=length([x,y,z]),yaw=wrap(Math.atan2(x,z)-u.yaw);
 return {x:clamp(yaw*2.8,-1,1),y:clamp((Math.atan2(y,Math.hypot(x,z))-u.pitch)*4,-1,1),
   boost:r>1400,brake:Math.abs(yaw)>.58,fire:Math.abs(yaw)<.2,lock:u.lock<1&&r>1100,flare:!!s.warning?.dial?.ok};
}
for(const yaw of [-2,0,.82,2.7]){
 const [a,b,c]=basis(yaw,1.2,-.8);
 for(const axis of [a,b,c])assert.ok(Math.abs(length(axis)-1)<1e-12);
 assert.ok(dot(S.cross(a,b),c)>.99999999);
}
check('orthogonal aircraft and camera axes',true);
// Both renderers consume one interleaved vertex stream per aircraft.
require('../arcade/airframes.js');
for(let i=0;i<WingModels.frames.length;i++){
 const model=WingModels.build(i),v=model.vertices;
 assert.ok(v instanceof Float32Array&&v.length>0&&v.length%30===0&&v.every(Number.isFinite));
 assert.equal(model.engines.length,model.spec.off?2:1);
 for(let n=0;n<v.length;n+=10)assert.ok(Math.abs(Math.hypot(v[n+3],v[n+4],v[n+5])-1)<1e-5);
}
check('all aircraft have complete finite triangles and normalized lighting vectors',true);
// Compare collision against an independent barycentric evaluation of
// both triangle orientations in every one of the 63,504 terrain cells.
{
 const {step,mid}=S.grid,H=(x,z)=>Math.max(0,Math.fround(S.ground(x*step,z*step)));
 let worst=0;
 for(let x=-mid;x<mid;x++)for(let z=-mid;z<mid;z++){
   const b=H(x+1,z),d=H(x,z+1);
   for(const [u,v,h] of [[.2,.35,.45*H(x,z)+.2*b+.35*d],[.62,.71,.33*H(x+1,z+1)+.38*d+.29*b]]){
     worst=Math.max(worst,Math.abs(h-S.surface((x+u)*step,(z+v)*step)));
   }
 }
 check('collision surface follows 127,008 rendered terrain triangles',worst<.00001);
}
const fast=S.start(),slow=S.start(),basic=S.start();
step(fast,180,{boost:true});step(slow,180,{brake:true});step(basic,180);
check('boost and brake alter actual flight speed',fast.u.speed>basic.u.speed&&basic.u.speed>slow.u.speed);
step(fast,120,{boost:true});
check('burner overheats and cuts thrust',fast.u.cooling&&!fast.u.boost);
step(fast,360);
check('engine recovers',!fast.u.cooling&&fast.u.heat<.1);
const spin=S.start();
step(spin,24,{roll:-1});
check('roll is visible and repeated taps respect the cooldown',S.rollAngle(spin.u)<-1&&spin.u.rollWait>1.9);
step(spin,40);
check('roll completes in steady flight',!spin.u.spin&&S.rollAngle(spin.u)===spin.u.bank);
const aim=S.start();
step(aim,12,{lock:true});S.tick(aim);
check('premature release keeps all missiles',aim.u.missiles===4&&aim.u.lock===0&&!aim.missilesFired);
step(aim,50,{lock:true});
check('hold acquires the forward target',aim.u.lock===1&&aim.u.locked===aim.enemies[0]);
S.tick(aim);
check('release launches exactly one missile',aim.missilesFired===1&&aim.u.missiles===3&&aim.rockets.length===1);
step(aim,125);
check('missile can score and leaves no stuck lock',aim.u.kills===1&&aim.score>500&&aim.hits===1&&!aim.u.locked);
const cannon=S.start();
step(cannon,54,{fire:true});
check('guns use ammo and hits knock out an opponent',cannon.u.ammo<300&&cannon.enemies[0].respawn>0&&cannon.u.kills===1);
cannon.u.ammo=1;step(cannon,10,{fire:true});
check('empty gun automatically reloads',!cannon.u.ammo&&cannon.u.reload>0);
step(cannon,166);check('fresh belt ready',cannon.u.ammo===300);
function incoming(s){
 const u=s.u;
 s.rockets.push({target:u,owner:s.enemies[1],dir:[0,0,1],p:S.add(u.p,[0,0,-110]),age:0,speed:430,life:5,path:[]});
}
const flare=S.start();
incoming(flare);S.tick(flare);assert.ok(flare.warning);
check('a missile slows solo time and opens a moving timing arc',S.timeScale(flare)===.42&&!flare.warning.dial.ok);
while(flare.warning&&!flare.warning.dial.ok)S.tick(flare);
S.tick(flare,{flare:true});S.tick(flare,{flare:true});
assert.equal(S.timeScale(flare),1);
const failed=S.start();
incoming(failed);S.tick(failed);S.tick(failed,{flare:true});
check('missing the arc consumes one flare and registers exactly one hit',
  failed.u.health===64&&!failed.rockets.length&&!failed.warning&&failed.u.flareCount===4);
const a=S.timing(22,0,0,4),b=S.timing(22,1,0,4);
check('each new threat changes the band and the needle returns',a.center!==b.center&&Math.abs(S.timing(22,0,0,32).needle-a.needle)<1e-12);
check('flares break guidance, clear the warning and consume only one charge',flare.u.flareCount===4&&!flare.warning&&flare.dodges===1&&flare.score===45);
const roll=S.start();step(roll,20,{roll:1});incoming(roll);S.tick(roll);
check('timed roll avoids a missile',roll.dodges===1&&roll.u.health===100);
const rewards=S.start(206);
while(!rewards.ended&&rewards.u.kills<2)S.tick(rewards,pilot(rewards));
check('a consecutive pair of knockouts earns a support choice',rewards.u.support===1);
rewards.u.health=100;
S.tick(rewards,{reward:1});
check('repairs cannot waste a charge at full health',rewards.u.support===1);
rewards.u.health=31;S.tick(rewards,{reward:1});
check('repair consumes one charge',rewards.u.health===76&&rewards.u.support===0);
rewards.u.support=2;rewards.u.ammo=0;rewards.u.reload=2;rewards.u.flareCount=0;
S.tick(rewards,{reward:2});
check('a refill cancels reload and replenishes the loadout',rewards.u.ammo===300&&rewards.u.missiles===4&&rewards.u.flareCount===5&&rewards.u.reload===0);
incoming(rewards);S.tick(rewards,{reward:3});
check('a timed shield breaks an incoming lock',!rewards.warning&&rewards.u.shield===7&&!rewards.u.support);
step(rewards,421);check('shield expires after seven simulated seconds',!rewards.u.shield);
const ground=S.start();
ground.u.p=[900,10,-100];ground.u.pitch=-.45;S.tick(ground);
check('terrain collision starts respawn without crediting a rival',ground.dead===1&&ground.u.respawn>0&&ground.actors.every(a=>!a.kills));
step(ground,132);
check('revival returns control and grants brief protection',!ground.u.respawn&&ground.u.health===100&&ground.u.safe>0);
const edge=S.start();edge.u.p=[0,680,4110];step(edge,1);
assert.ok(edge.auto);step(edge,260);
check('automatic arena return ends with control restored',!edge.auto&&Math.hypot(edge.u.p[0],edge.u.p[2])<3910);
const course=S.start(19,'circuit');
step(course,150);assert.equal(course.gate,1);
course.u.p=S.add(course.gates[1].p,[340,0,160]);S.tick(course);
check('missed hoop resets the approach, never counts as a pass',course.recovering&&course.gate===1&&course.missed===1&&course.dead===0);
step(course,90);
check('second approach is on the correct side',!course.recovering&&course.u.p[2]<course.gates[1].p[2]);
const t=S.start();t.tick=S.ROUND*60-1;t.enemies[0].kills=3;S.tick(t);
check('time limit awards the lead to the rival',t.reason==='defeat');
const d=S.start();d.tick=S.ROUND*60-1;S.tick(d);
check('ties at time are distinct',d.reason==='draw');
const repeat=S.start(0),same=S.start(0),different=S.start(7);
step(repeat,600,pilot);step(same,600,pilot);step(different,600,pilot);
check('same challenge seed and actions reproduce the whole simulation',JSON.stringify(repeat)===JSON.stringify(same));
check('a new seed changes the encounter',JSON.stringify(repeat.enemies)!==JSON.stringify(different.enemies));
function bounded(s) {
 assert.ok(Number.isSafeInteger(s.score)&&s.score>=0&&s.score<99999);
 assert.ok(s.bursts.length<=38&&s.flares.length<=24&&s.traces.length<20&&s.rockets.length<=16);
 assert.ok(s.actors.every(j=>[...j.p,...j.v,j.yaw,j.pitch,j.bank].every(Number.isFinite)&&j.health>=0&&j.health<=100&&j.trail.length<=32));
}
let idleWins=0;
for(let n=0;n<24;n++)for(const mode of ['combat','circuit','idle','fire','random']){
 const seed=(Math.imul(n,39146217)+1)>>>0;
 const s=S.start(seed,mode==='circuit'?mode:'combat'),rnd=S.rng(seed);
 let input={};
 for(let tick=0;tick<=s.limit*60&&!s.ended;tick++){
   if(mode==='random'&&tick%15===0)input={x:rnd()*2-1,y:rnd()*2-1,boost:rnd()<.5,fire:rnd()>.35,brake:rnd()<.22,roll:rnd()<.1?1:0,lock:rnd()>.41,flare:rnd()<.06};
   S.tick(s,mode==='idle'?{}:mode==='fire'?{fire:true}:mode==='random'?input:pilot(s));
   if(tick%60===0)bounded(s);
 }
 bounded(s);assert.ok(s.ended);
 if(mode==='circuit')assert.ok(s.win&&s.gate===18&&s.dead===0&&s.missed===0);
 if(mode==='combat')assert.ok(s.win&&s.u.kills===5);
 if(mode==='idle')assert.ok(!s.win&&s.score===0);
 if(mode==='fire'&&s.win)idleWins++;
 const summary=[s.score,s.time,s.reason,s.u.kills];
 step(s,30,{fire:true});
 assert.deepEqual([s.score,s.time,s.reason,s.u.kills],summary);
}
check('120 complete rounds across seeds, two modes, idle and random controls stay bounded',true);
check('holding fire alone rarely wins ('+idleWins+'/24)',idleWins<=3);
console.log(checks+' Shahak simulation checks passed');
