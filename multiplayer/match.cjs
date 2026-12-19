'use strict';
// Server-owned two-pilot arcade simulation. A pilot may change controls, never
// submit position, damage, a clock, a hit, or a result. Equal aircraft handling.
const S=require('../arcade/sim.js');
const {basis,add,sub,mul,unit,local,length,STEP}=S;
const {min,max,round,sin,cos}=Math;
const GOAL=3, LIMIT=90, INTERMISSION=120;
const clean=n=>round(n*10000)/10000;
const point=p=>p.map(n=>round(n*100)/100);
const IDS=[0,1];

function freshPass(m) {
  const yaw=m.pass*1.62, offset=m.pass?(.11+m.rand()*.07)*(m.rand()<.5?-1:1):0;
  const axis=basis(yaw,0)[2];
  m.rockets=[];
  m.pause=0;
  m.sides=IDS.map(id=>{
    const s=S.start(m.seed,'combat');
    const j=s.u;
    s.mode='duel';
    s.tick=m.tick;s.time=m.tick*STEP;
    j.id=id;
    j.kills=m.score[id];
    j.p=add([0,760,0],axis,id?975:-975);
    j.yaw=S.wrap(yaw+(id?Math.PI:0)+offset);
    j.v=mul(S.axesOf(j)[2],j.speed);
    s.near=j.p[1]-S.floor(j.p[0],j.p[2]);
    return s;
  });
  for(const id of IDS){
    const s=m.sides[id];
    s.actors=m.sides.map(v=>v.u);
    s.enemies=[s.actors[1-id]];
    s.sight=S.contact(s);
  }
}
function create(seed,planes) {
  const m={seed,planes:[...planes],rand:S.rng(seed),tick:0,score:[0,0],pass:0,pause:0,
    sides:[],rockets:[],serial:0,events:[],ended:false,winner:null,reason:''};
  freshPass(m);
  return m;
}
function end(m,reason,winner) {
  if(m.ended)return;
  m.reason=reason;
  m.winner=winner??(m.score[0]===m.score[1]?-1:m.score[0]>m.score[1]?0:1);
  m.ended=true;
}
function resetControls(m,id) {
  if(!m)return;
  const j=m.sides[id].u;
  j.lock=0;j.locked=null;
}
function effect(m,kind,id,details) {
  // Cosmetic events have no bearing on score and do not accumulate on a
  // stalled connection. Every snapshot carries the authoritative outcome.
  if(m.events.length<64)m.events.push({kind,id,...details});
}
function move(m,id,i) {
  const s=m.sides[id],j=s.u;
  s.tick=m.tick;s.time=m.tick*STEP;
  j.cool=max(0,j.cool-STEP);
  s.events.length=s.alerts.length=s.bursts.length=0;
  S.player(s,i);
  for(const e of s.events)if(e.type==='roll')effect(m,'roll',id);
}
function weapons(m,id,i,damage) {
  const s=m.sides[id],j=s.u,c=s.sight=S.contact(s);
  if(m.team){
    j.gunHeat=max(0,j.gunHeat-STEP*(j.jammed?.55:i.fire?.09:.62));
    if(j.gunHeat<=.13)j.jammed=false;
  }
  if(i.lock&&!j.missileWait&&j.missiles&&c){
    if(j.locked!==c.j)j.lock=0;
    const before=j.lock;
    j.locked=c.j;
    j.lock=min(1,j.lock+STEP*(c.facing>.982?1.35:.95));
    if(!before)effect(m,'tracking',id);
    if(j.lock===1&&before<1)effect(m,'locked',id);
  } else {
    if(j.lock===1&&!i.lock&&c&&j.locked===c.j&&!j.missileWait&&j.missiles){
      const dir=unit(add(unit(c.d),S.axesOf(j)[2],.5));
      m.rockets.push({owner:id,target:c.j.id,born:m.tick,key:m.serial++,p:local(j.p,S.axesOf(j),2,-1,3),dir,
        speed:412,life:6.5,homing:true});
      j.missiles--;j.missileWait=1.15;
      effect(m,'launch',id,m.team?{target:c.j.id}:undefined);
    }
    resetControls(m,id);
  }
  if(i.fire&&!j.cool&&j.ammo>0&&!j.jammed){
    if(m.team){
      j.gunHeat=min(1,j.gunHeat+.052);
      if(j.gunHeat>=1)j.jammed=true;
    }
    j.cool=.063;j.ammo--;
    if(!j.ammo)j.reload=2.6;
    const hit=!!c&&c.range<1320&&c.facing>cos(.043+min(.052,21/c.range))&&
      !(c.j.spin>.25&&c.j.spin<.7);
    const axes=S.axesOf(j);
    const from=local(j.p,axes,j.ammo%2?1.8:-1.8,-.24,5);
    const to=hit?c.j.p:local(from,axes,sin(m.tick*8)*10,cos(m.tick*4)*10,1270);
    effect(m,'gun',id,{from:point(from),to:point(to),hit,...(m.team?{aim:c?.j.id??-1}:{})});
    if(hit)damage(c.j.id,id,5,'gun');
  }
}
function missiles(m,inputs,damage) {
  for(const id of m.ids||IDS) {
    const j=m.sides[id].u;
    if(j.respawn||!inputs[id].flare||j.flareWait||!j.flareCount)continue;
    if(m.timedFlares){
      const tap=inputs[id].dial;
      const missile=m.rockets.find(r=>r.homing&&r.target===id&&(!tap||r.key===tap.key));
      if(tap&&!missile)continue; // Hit, spun away or already answered.
      j.flareCount--;j.flareWait=missile ? .55 : 1.4;
      effect(m,'flare',id);
      if(!missile)continue;
      // The local display trails the simulation by a frame plus network
      // transit. Recreate the visible sample on the server, allowing at
      // most 300 ms of transit. Never accept a client-supplied success.
      const tick=tap?.tick??m.tick;
      const onTime=Number.isSafeInteger(tick)&&tick>=missile.born&&tick<=m.tick&&m.tick-tick<=18;
      missile.homing=false;
      if(onTime&&S.timing(m.seed,missile.key,missile.born,tick,true).ok){
        missile.life=1.2;missile.dir=unit(add(missile.dir,[.6,-.6,0]));
        effect(m,'dodge',id);
      }else{
        missile.life=0;
        damage(id,missile.owner,58,'missile');
        effect(m,'impact',id,{p:point(j.p)});effect(m,'mistimed',id);
      }
      continue;
    }
    j.flareCount--;j.flareWait=2;
    effect(m,'flare',id);
    let saved=false;
    for(const r of m.rockets)if((r.target??(1-r.owner))===id&&r.homing){
      saved=true;r.homing=false;r.life=1.2;r.dir=unit(add(r.dir,[.6,-.6,0]));
    }
    if(saved)effect(m,'dodge',id);
  }
  m.rockets=m.rockets.filter(r=>{
    const id=r.target??(1-r.owner),j=m.sides[id].u;
    if(j.respawn||j.safe)r.homing=false;
    if(r.homing){
      const d=sub(j.p,r.p),dist=length(d);
      if(dist<152&&j.spin>.18&&j.spin<.8){
        r.homing=false;r.life=.76;effect(m,'dodge',id);
      }else if(dist<24){
        damage(id,r.owner,58,'missile');effect(m,'impact',id,{p:point(r.p)});return false;
      }else{
        const target=unit(add(d,j.v,min(.85,dist/r.speed*.6)));
        r.dir=unit(add(r.dir,sub(target,r.dir),STEP*7.5));
      }
    }
    r.p=add(r.p,r.dir,r.speed*STEP);r.speed=min(620,r.speed+STEP*83);r.life-=STEP;
    return r.life>0&&r.p[1]>m.sides[id].land.floor(r.p[0],r.p[2]);
  });
}
function step(m,inputs) {
  if(m.ended)return;
  m.tick++;
  if(m.pause){
    if(!--m.pause){m.pass++;freshPass(m);}
  }else{
    const damage=[0,0],hit=(target,attacker,amount)=>{damage[target]+=amount;};
    for(const id of IDS)move(m,id,inputs[id]);
    // Resolve damage after both pilots have acted. Swapping the ports must
    // never give either player an advantage on simultaneous hits.
    for(const id of IDS)if(!m.sides[id].u.respawn)weapons(m,id,inputs[id],hit);
    missiles(m,inputs,hit);
    for(const id of IDS){
      const j=m.sides[id].u;
      if(damage[id]){
        j.health=max(0,j.health-damage[id]);
        effect(m,'damage',id);
      }
      if(!j.health){
        m.score[1-id]++;
        effect(m,'boom',id,{p:point(j.p)});
        m.pause=INTERMISSION;
      }
    }
    if(m.pause){
      m.rockets=[];
      for(const id of IDS)resetControls(m,id);
    }
  }
  if(max(...m.score)>=GOAL)end(m,'goal');
  else if(m.tick>=LIMIT/STEP)end(m,'time');
}
function pilot(s,id,m) {
  const j=s.u;
  return {p:point(j.p),turn:clean(j.turn),climb:clean(j.climb),keyTurn:clean(j.keyTurn||0),keyLift:clean(j.keyLift||0),yaw:clean(j.yaw),pitch:clean(j.pitch),bank:clean(j.bank),recoverRoll:clean(j.recoverRoll||0),speed:round(j.speed),
    plane:m.planes[id],health:j.health,kills:m.score[id],boost:j.boost,heat:clean(j.heat),cooling:j.cooling,
    lock:clean(j.lock),spin:clean(j.spin),rollRate:j.rollRate,rollWait:clean(j.rollWait),ammo:j.ammo,
    reload:clean(max(0,j.reload)),flareCount:j.flareCount,flareWait:clean(j.flareWait),
    missiles:j.missiles,missileWait:clean(j.missileWait),auto:s.auto,near:round(s.near)};
}
function snapshot(m) {
  return {tick:m.tick,pass:m.pass,goal:GOAL,limit:LIMIT,pause:m.pause,
    pilots:m.sides.map((s,id)=>pilot(s,id,m)),
    ...(m.timedFlares?{seed:m.seed}:{}),
    rockets:m.rockets.map(r=>({key:r.key,p:point(r.p),owner:r.owner,homing:r.homing,...(m.timedFlares?{born:r.born}:{})})),
    events:m.events.splice(0),ended:m.ended,winner:m.winner,reason:m.reason};
}
module.exports={create,step,snapshot,end,resetControls,GOAL,LIMIT,INTERMISSION,
  combat:{pilot,point,clean,effect,move,weapons,missiles}};
