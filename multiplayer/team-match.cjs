'use strict';
// The multiplayer engine owns every hit, respawn and point. Each plane has
// one controller, regardless of the seat it occupied in the staging room.
const S=require('../arcade/sim.js');
const {combat:{pilot,point,clean,effect,move,weapons,missiles},end,resetControls}=require('./match.cjs');
const {sin,cos,PI,min,max}=Math;
const MODES={dogfight:3,quick:10,circuit:18,flag:3},RESPAWN=165;
function spawn(m,id,first){
  const item=m.roster[id],{team,plane,paint,kit,name}=item;
  const s=m.sides[id],j=s.u;
  const slot=m.roster.slice(0,id).filter(v=>v.team===team).length;
  const axis=m.yaw+team*PI,angle=first?axis:axis+(m.rand()-.5)*1.5;
  let yaw=S.wrap(angle+PI+m.offset*(first?1:.4));
  const radius=first?1730:2670;
  let p=[sin(angle)*radius,875,cos(angle)*radius];
  if(first&&slot)p=S.formationPoint({u:{p,yaw},land:s.land,formation:m.forms[team]},slot-1);
  if(!first){
    // Pick the safest available arrival, independent of the opposing side's
    // forward vectors. Brief invulnerability ends on a shot or lock.
    let best=-1;
    for(let n=0;n<8;n++){
      const a=angle+n*PI/4,b=[sin(a)*radius,830+m.rand()*265,cos(a)*radius];
      const gap=min(...m.sides.filter(other=>other.u.team!==team&&!other.u.respawn)
        .map(other=>S.length(S.sub(other.u.p,b))),3000);
      if(gap>best){best=gap;p=b;yaw=S.wrap(a+PI);}
    }
  }
  if(m.flags){
    const home=m.flags[team].p;
    yaw=Math.atan2(-home[0],-home[2]);
    p=S.local(home,S.basis(yaw,0),0,0,80);
    if(slot)p=S.formationPoint({u:{p,yaw},land:s.land,formation:m.forms[team]},slot-1);
  }
  const fit=S.fit(plane,kit);
  Object.assign(j,{id,team,plane,paint,name,fit,p,yaw,speed:176,bank:0,pitch:0,recoverRoll:0,turn:0,climb:0,
    v:S.mul(S.basis(yaw,0)[2],176),trail:[],cool:0,hit:0,health:100,safe:first?0:1.55,respawn:0,boost:false,
    heat:0,cooling:false,spin:0,rollRate:0,rollWait:0,keyTurn:0,keyLift:0,jammed:false,gunHeat:0,ammo:fit.ammo,
    missiles:fit.missiles,missileWait:0,fuel:fit.fuel,gas:1,flareCount:5,flareWait:0,lock:0,locked:null,reload:0});
  s.auto=false;s.sight=null;s.near=p[1]-s.land.floor(p[0],p[2]);
}
function create(seed,roster,area,forms,kind='quick'){
  const rand=S.rng(seed),ids=roster.map((_,i)=>i);
  const race=kind==='circuit';
  const sides=roster.map(p=>S.start(seed,race?'circuit':'combat',1,'timed',{area,solo:race,plane:p.plane,paint:p.paint,kit:p.kit}));
  const m={seed,team:true,timedFlares:true,area,kind,goal:MODES[kind],ids,roster,forms:[...forms],planes:roster.map(p=>p.plane),sides,rand,
    yaw:rand()*2*PI,offset:(rand()<.5?-1:1)*(.28+rand()*.15),tick:0,score:[0,0],serial:0,rockets:[],
    ended:false,reason:'',winner:null,events:[],gone:new Set()};
  if(kind==='flag')m.flags=S.flagHomes(area);
  const all=sides.map(v=>v.u);
  for(const id of ids){
    const s=sides[id];
    if(race){
      const item=roster[id];
      s.limit=0;s.race=true;
      // Each player flies the same gates. A small symmetrical grid offset
      // leaves neighboring aircraft visible without changing the route.
      const shift=roster.length/2;
      const lane=(roster.slice(0,id).filter(p=>p.team===item.team).length+.5)*(item.team?1:-1);
      const x=lane*min(19,47/shift);
      s.u.p[0]+=x;s.u.p[2]+=4*Math.abs(lane);
      Object.assign(s.u,{team:item.team,id,name:item.name});
      continue;
    }
    s.actors=all;s.enemies=all.filter(j=>j!==s.u);
    spawn(m,id,true);
  }
  return m;
}
function setAway(m,id,away){
  if(!m.flags||m.ended)return;
  m.sides[id].u.away=away;
  if(away)for(const [team,h] of m.flags.entries()){
    if(h.carrier!==id)continue;
    h.carrier=null;h.unlock=m.tick+90;
    effect(m,'returned',id,{team});
  }
}
function retire(m,id){
  if(m.ended||m.gone.has(id))return;
  m.gone.add(id);setAway(m,id,true);
  const j=m.sides[id].u;
  j.respawn=86400;j.health=0;j.boost=false;resetControls(m,id);
  m.rockets=m.rockets.filter(v=>v.owner!==id&&v.target!==id);
  if(!m.ids.some(n=>m.sides[n].u.team===j.team&&!m.gone.has(n)))end(m,'abandon',1-j.team);
}
function down(m,id,attacker,method){
  const j=m.sides[id].u;
  j.health=0;j.respawn=RESPAWN*S.STEP;j.boost=false;
  j.loss={tick:m.tick,attacker,method};
  resetControls(m,id);
  if(attacker!=null){
    const p=m.sides[attacker].u;
    if(!m.flags)m.score[p.team]++;
    p.kills++;
  }
  effect(m,'boom',id,{p:point(j.p),attacker,method});
}
function raceStep(m,inputs){
  for(const id of m.ids){
    if(m.gone.has(id))continue;
    const s=m.sides[id],{x,y,boost,brake,roll,digital}=inputs[id];
    S.tick(s,{x,y,boost,brake,roll,digital});
    const team=s.u.team;
    m.score[team]=max(m.score[team],s.gate);
    for(const e of s.events){
      if(e.type==='gate')effect(m,'gate',id,{bonus:e.data});
      if(e.type==='miss'||e.type==='roll'||e.type==='perfect')effect(m,e.type,id);
      if(e.type==='boom')effect(m,'boom',id,{p:point(s.u.p),attacker:null,method:'ground'});
    }
  }
  if(max(...m.score)>=m.goal)end(m,'finish');
}
function step(m,inputs){
  if(m.ended)return;
  m.tick++;
  if(m.kind==='circuit'){raceStep(m,inputs);return;}
  const damage=m.ids.map(()=>[]);
  function queue(target,id,amount,method){
    if(S.hostile(m.sides[id].u,m.sides[target].u))damage[target].push({id,amount,method});
  }
  for(const id of m.ids){
    const s=m.sides[id],j=s.u;
    if(m.gone.has(id))continue;
    if(j.respawn>0){
      j.respawn=max(0,j.respawn-S.STEP);
      if(j.respawn<1e-6)spawn(m,id,false);
      continue;
    }
    j.safe=inputs[id].fire||inputs[id].lock?0:max(0,j.safe-S.STEP);
    move(m,id,inputs[id]);
    if(j.respawn)down(m,id,null,'ground');
  }
  for(const id of m.ids)if(!m.sides[id].u.respawn)weapons(m,id,inputs[id],queue);
  missiles(m,inputs,queue);
  // Dispatch all hits together so opposing pilots can trade. For the same
  // tick credit the largest contribution, rotating precedence on ties.
  for(const id of m.ids){
    const j=m.sides[id].u,hits=damage[id];
    if(!hits.length||j.safe||j.respawn)continue;
    const sorted=hits.sort((a,b)=>b.amount-a.amount||((a.id+m.tick)%m.ids.length)-((b.id+m.tick)%m.ids.length));
    j.health=max(0,j.health-sorted.reduce((sum,v)=>sum+v.amount,0));
    effect(m,'damage',id,{by:sorted.map(v=>v.id)});
    if(!j.health)down(m,id,sorted[0].id,sorted[0].method);
  }
  if(m.flags)S.flagsStep(m.flags,m.sides[0].actors,m.score,m.tick,
    (type,id,team)=>effect(m,type,id,{team}));
  // Equal final volleys go to sudden death instead of forcing a draw.
  if(max(...m.score)>=m.goal&&m.score[0]!==m.score[1])end(m,'goal');
}
function snapshot(m){
  return {tick:m.tick,area:m.area,goal:m.goal,limit:0,kind:m.kind,points:m.score.slice(),
    ...(m.flags?{flags:m.flags.map(h=>({p:point(h.p),carrier:h.carrier,unlock:h.unlock})),captures:m.sides.map(s=>s.u.captures||0)}:{}),
    pilots:m.sides.map((s,id)=>{
      const j=s.u;
      return {...pilot(s,id,m),kills:j.kills,commanded:j.commanded,respawn:clean(j.respawn),safe:clean(j.safe),fuel:clean(j.fuel),
        gunHeat:clean(j.gunHeat),jammed:j.jammed,locked:j.locked?.id??-1,loss:j.loss,
        ...(m.kind==='circuit'?{gate:s.gate,perfect:s.perfect,chain:s.chain,recovering:s.recovering,missed:s.missed}:{})};
    }),
    rockets:m.rockets.map(r=>({key:r.key,...(m.timedFlares?{born:r.born}:{}),p:point(r.p),owner:r.owner,target:r.target,homing:r.homing})),
    events:m.events.splice(0),ended:m.ended,winner:m.winner,reason:m.reason};
}
module.exports={create,step,retire,setAway,snapshot,end,resetControls,MODES,RESPAWN};
