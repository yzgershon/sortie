'use strict';
// Fly the same physics as the client, without a clock, rendering or real accounts.
const assert=require('node:assert/strict'),S=require('../arcade/sim.js'),Ops=require('../arcade/operations.js');
const {sub,length,axesOf,unit,dot,clamp,wrap}=S;
let checks=0;
function check(name,ok){assert.ok(ok,name);console.log(++checks,name);}
const flight=(format='quick',opts={})=>S.start(382,'combat',1,format,opts);
function hit(s,owner,target){
  target.health=1;target.safe=0;
  s.incoming.push({p:target.p.slice(),dir:axesOf(target)[2],life:.85,owner,damage:10});
  S.tick(s);
}
{
  const heights=S.arenas.map((a,i)=>{
    const l=S.region(i),pts=[];
    for(let c=-36;c<=36;c+=8)for(let r=-32;r<=32;r+=8){
      const x=c*l.grid.step,z=r*l.grid.step;
      assert.equal(l.surface(x,z),Math.max(0,l.terrainVertex(c,r)));
      pts.push(l.surface(x,z).toFixed(2));
    }
    return pts.join(',');
  });
  check('three different meshes agree with the surface used for collision',new Set(heights).size===3);
  check('switching region preserves the first mesh',flight().land===S.region(0)&&flight('team',{area:2}).land===S.region(2));
  for(const style of ['quick','dogfight','team'])for(let seed=1;seed<=120;seed++){
    const s=S.start(seed,'combat',1,style,{area:seed%3});
    assert.equal(S.contact(s),null);
    assert(s.actors.every(j=>j.p[1]>s.land.floor(j.p[0],j.p[2])+95));
  }
  check('360 entries without a free first shot or a terrain collision',true);
}
{
  const planes=[0,1,2,4,5,6,7];
  check('seven physically distinct aircraft',new Set(planes.map(n=>{
    const f=S.fit(n);return [f.pace,f.accel,f.turn,f.fuel].join(',');
  })).size===planes.length);
  for(const invalid of [[5,0,0],[2,2,3],[.1,0,0],[-1,0,0],['4',1,1],[],null])assert.deepEqual(S.kit(invalid),[2,2,2]);
  const s=flight('quick',{kit:[4,0,2],plane:1}),u=s.u;
  check('chosen missiles and gun allocation are loaded before flight',u.missiles===6&&u.ammo===300&&u.fuel===S.fit(1,[4,0,2]).fuel);
  const reserve=u.fuel;
  for(let i=0;i<30;i++)S.tick(s,{boost:true});
  check('boost consumes reserve',u.boost&&u.fuel<reserve);
  u.fuel=0;S.tick(s,{boost:true});check('dry tank leaves normal flight available',!u.boost&&u.speed>0);
  u.support=1;u.ammo=u.missiles=0;S.tick(s,{reward:2});
  check('resupply respects the current kit',u.ammo===300&&u.missiles===6&&u.fuel===reserve);
}
{
  // Isolate the speed carried out of a pitch maneuver by leveling all
  // three jets before applying the same steering input.
  function turnAfter(pitch){
    const s=flight(),u=s.u;
    u.p[1]=1200;u.pitch=pitch;u.speed=183*u.fit.pace;
    const step=input=>{s.tick++;S.player(s,input);};
    for(let i=0;i<90;i++)step({});
    u.pitch=u.climb=0;
    for(let i=0;i<30;i++)step({});
    const speed=u.speed,yaw=u.yaw;
    let distance=0;
    for(let i=0;i<30;i++){step({x:1});distance+=u.speed*S.STEP;}
    return {speed,radius:distance/Math.abs(wrap(u.yaw-yaw))};
  }
  const climb=turnAfter(Math.PI/6),level=turnAfter(0),dive=turnAfter(-Math.PI/6);
  check('a half second after leveling, speed still reflects the climb or dive',
    climb.speed<level.speed*.92&&dive.speed>level.speed*1.08);
  check('the same turn is tighter after a climb and wider after a dive',
    climb.radius<level.radius*.88&&dive.radius>level.radius*1.12);
  const s=flight(),u=s.u;
  u.pitch=-.6;u.speed=225;
  S.player(s,{brake:true,boost:true});
  check('airbrake keeps its original deceleration and overrides boost in a dive',
    !u.boost&&Math.abs(u.speed-(225+(94-225)*2.7*S.STEP))<1e-9);
}
for(const y of [-1,1]){
  const held=flight(),jet=held.u;
  jet.p=[0,1100,0];
  for(let i=0;i<18;i++)S.player(held,{x:y*.67,y:y*.7});
  const {bank,pitch,yaw}=jet;
  for(let i=0;i<90;i++)S.player(held,{});
  check('released controls hold bank and pitch exactly '+y,
    bank*y>.3&&pitch*y>.12&&jet.bank===bank&&jet.pitch===pitch&&!jet.climb);
  check('a held bank keeps turning in the chosen direction '+y,wrap(jet.yaw-yaw)*y>.4);
  for(let i=0;i<12;i++)S.player(held,{x:-y});
  check('countersteering changes bank without changing pitch '+y,jet.bank*y<0&&jet.pitch===pitch);
  const newBank=jet.bank;
  for(let i=0;i<12;i++)S.player(held,{y:-y});
  check('pitch correction leaves the bank alone '+y,jet.bank===newBank&&(jet.pitch-pitch)*y<0);
  const s=flight(),u=s.u;
  u.p[1]=1250;
  let previous=axesOf(u)[2],inverted=false,complete=false;
  for(let n=0;n<455;n++){
    s.tick++;S.player(s,{y});
    const f=axesOf(u)[2];
    assert(dot(f,previous)>.995);previous=f;
    if(Math.cos(u.pitch)<0)inverted=true;
    if(u.loops&&Math.abs(u.pitch)<.04){complete=true;break;}
  }
  check('sustained pitch '+y+' completes a continuous loop',inverted&&complete&&!u.respawn);
  const h=flight(),j=h.u;j.pitch=y*2.2;
  const before=axesOf(j)[2];S.player(h,{});
  check('release while inverted holds the nose and stays inverted '+y,
    dot(before,axesOf(j)[2])>.99999&&j.pitch===y*2.2&&!j.recoverRoll);
  const a=flight(),c=flight(),right=axesOf(a.u)[0];
  for(let t=0;t<70;t++){S.player(a,{roll:t===0?y:0});S.player(c,{});}
  check('barrel roll displaces across the flight path '+y,dot(sub(a.u.p,c.u.p),right)*y>15&&a.u.spin===0&&a.u.rollWait>0);
}
{
  const s=flight();
  for(const [age,level] of [[1319,1],[2639,2],[4319,3]]){
    s.lifeTicks=age;S.tick(s);assert.equal(s.pressure,level);
  }
  hit(s,s.enemies[0],s.u);
  check('time pressure resets immediately on loss',s.pressure===0&&s.dead===1&&s.lifeTicks===0);
  const r=flight();
  for(const n of [2,4,7]){r.streak=n;S.tick(r);assert.equal(r.pressure,[2,4,7].indexOf(n)+1);}
  check('quick play also rewards a fast streak with harder opposition',r.pressure===3);
  const t=flight('team'),[blue,,red]=t.enemies;
  check('two wings, three opponents and no friendly shots',t.friends.length===2&&!S.hostile(t.u,blue)&&S.hostile(t.u,red));
  const places=new Set();
  for(let form=0;form<4;form++){
    const prev=blue.p;S.tick(t,{formation:form});
    places.add(S.formationPoint(t,blue.id).map(a=>Math.round(a)).join(','));
    assert(length(sub(prev,blue.p))<6);
  }
  check('four formation orders with no teleport',places.size===4&&t.formation===3);
  hit(t,blue,t.u);assert.equal(t.dead,0);hit(t,blue,red);
  check('wingman fire only damages opponents and counts for the entire team',t.points[0]===1&&t.points[1]===0&&t.u.kills===0);
}
{
  const s=flight('dogfight'),rec=Ops.recorder();
  for(let i=0;i<240;i++){S.tick(s);assert(!rec.record(s,1,2));}
  const a=s.enemies[0];
  hit(s,a,s.u);assert(rec.record(s,1,2));
  const middle=rec.view(.45),last=rec.view(1);
  check('bounded replay of the attacker through impact',rec.clip.frames.length<=79&&rec.clip.range<=155&&middle.u.id===a.id&&
    middle.victim.plane===1&&last.victim.respawn>0&&last.bursts.some(b=>b.size>=45));
  check('no duplicate replay on unchanged state',!rec.record(s,1,2));
  a.p[0]+=100;
  check('review cannot mutate an active pilot or retain a stale match',last.u.p[0]!==a.p[0]&&
    !rec.record(flight(),0,0)&&rec.view(.5)===null);
}
// Adapted from the deterministic pilot in arena-levels. No state editing.
function pilot(s){
  const u=s.u,f=axesOf(u)[2];
  if(u.respawn)return {};
  const cost=e=>length(sub(e.p,u.p))+2400*(1-dot(unit(sub(e.p,u.p)),f));
  const g=s.flags?s.flags[Number(s.flags[1].carrier!==u.id)]:s.mode==='circuit'?s.gates[s.gate]:s.enemies.filter(e=>S.hostile(u,e)&&!e.respawn&&!e.safe).sort((a,b)=>cost(a)-cost(b))[0];
  if(!g)return {x:.8,brake:true};
  const d=sub(g.p,u.p);
  const [x,y,z]=g.v?sub(S.lead({j:g,d,range:length(d)}),u.p):d;
  const r=Math.hypot(x,y,z),yaw=wrap(Math.atan2(x,z)-u.yaw),climb=Math.atan2(y,Math.hypot(x,z))-u.pitch;
  return {x:clamp(yaw*2.8,-1,1),y:clamp(climb*4,-1,1),brake:Math.abs(yaw)>.58,
    boost:s.flags?r>550&&Math.abs(yaw)<.54:r>1400,
    fire:Math.abs(yaw)<.072&&r<1210&&Math.abs(climb)<.067&&u.gunHeat<.82,
    lock:u.lock<1&&r>550,flare:!!s.warning?.dial?.ok,reward:u.support&&u.health<60?1:0};
}
assert.equal(S.missions.length,36);
for(const [mission,task] of S.missions.entries()){
  const run=(active,plane=0)=>{
    const s=flight('quick',{mission,plane});
    for(let t=0;t<task.limit*60+1&&!s.ended;t++)S.tick(s,active?pilot(s):{});
    return s;
  };
  const idle=run(false),flown=run(true),second=run(true,1);
  assert(second.win,'second starter can complete chapter '+task.chapter);
  check('chapter '+(mission+1)+' requires participation and is winnable with the starter plane',
    idle.ended&&!idle.win&&S.stars(idle)===0&&flown.win&&S.stars(flown)>0&&flown.area===task.area);
}
console.log(checks+' flight, campaign and replay checks passed');
