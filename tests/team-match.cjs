'use strict';
const assert=require('node:assert/strict'),C=require('../arcade/career.js');
const S=require('../arcade/sim.js'),M=require('../multiplayer/team-match.cjs');
const {Squad}=require('../multiplayer/squad.cjs'),{neutral,REJOIN}=require('../multiplayer/room.cjs');
let checks=0;
function check(name,ok){assert.ok(ok,name);console.log(++checks,name);}
const wire=require('../arcade/frames.js');
{
  const match=M.create(22,Array.from({length:6},(_,i)=>({plane:i%2,paint:0,team:i%2,kit:[2,2,2]})),0,[0,0],'quick');
  let bytes=0,packed=0;
  for(let t=0;t<600;t++){
    M.step(match,match.ids.map(i=>({...neutral(),x:Math.sin(t*.01+i),y:Math.cos(t*.01),fire:true})));
    if(t%3!==2)continue;
    const f=M.snapshot(match);
    const text=JSON.stringify(f),data=JSON.stringify(wire.pack(f));
    bytes+=Buffer.byteLength(text);packed+=Buffer.byteLength(data);
    assert.deepEqual(wire.unpack(JSON.parse(data)),JSON.parse(text));
  }
  check('lossless six-player snapshots, '+bytes+' to '+packed+' bytes over ten seconds',packed<bytes*.62);
  const race=M.create(15,[0,1].map(team=>({plane:team,paint:0,team,kit:[1,2,3]})),0,[0,0],'circuit');
  M.step(race,[neutral(),neutral()]);
  const f=M.snapshot(race);
  assert.deepEqual(wire.unpack(JSON.parse(JSON.stringify(wire.pack(f)))),JSON.parse(JSON.stringify(f)));
  assert.throws(()=>wire.unpack({...wire.pack(f),pilots:[[1]]}));
  check('checkpoint state survives the wire format and truncated frames are rejected',true);
}
const kit={plane:1,paint:2,kit:[2,3,1]};
const roster=size=>Array.from({length:size*2},(_,i)=>({...kit,team:i%2,name:'P'+i}));
const battle=(size,kind)=>M.create(622,roster(size),2,[0,1],kind);
function fly(m,ticks,index={},fn){
  const inputs=m.ids.map(i=>({...neutral(),...index[i]}));
  for(let i=0;i<ticks&&!m.ended;i++){
    if(fn)fn(inputs,m);
    M.step(m,inputs);
    if(i%3===0)M.snapshot(m);
  }
}
function line(m){
  for(const i of m.ids){
    const j=m.sides[i].u;
    // Blue wingman in front of blue leader, only the red target is hostile.
    j.p=i===2?[0,920,235]:i===1?[0,920,640]:i===0?[0,920,0]:[1440,1030,1650];
    j.yaw=j.pitch=j.bank=0;j.v=[0,0,176];j.speed=176;
  }
}
for(const size of [1,2,3,4]){
  for(const [kind,goal] of Object.entries(M.MODES)){
    if(kind==='flag'?size===1:size===4)continue;
    const m=battle(size,kind);
    fly(m,12000);
    check(size+'v'+size+' '+kind+' remains live over 200 seconds without a winner',
      m.tick===12000&&!m.ended&&m.goal===goal&&M.snapshot(m).limit===0&&Math.max(...m.score)<goal);
  }
}
{
  const m=battle(2,'quick');line(m);
  const [a,b,c]=m.sides;
  fly(m,10,{0:{fire:true}});
  check('friendly in the reticle cannot take a hit',c.u.health===100&&b.u.health<100);
  fly(m,47,{0:{lock:true}});
  assert.equal(a.u.locked,b.u);assert.equal(a.u.lock,1);
  fly(m,1);
  check('lock and missile release target an opponent only',m.rockets[0].target===1&&a.u.missiles===3);
  const r=m.rockets[0];
  while(!S.timing(m.seed,r.key,r.born,m.tick,true).ok)fly(m,1);
  const dial={tick:m.tick,key:r.key};
  fly(m,9); // server validates displayed tick after 150 ms transport
  fly(m,1,{1:{flare:true,dial}});
  check('flare breaks tracking without affecting another player',!m.rockets[0].homing&&b.u.flareCount===4&&c.u.flareCount===5);
  fly(m,190,{0:{fire:true}});
  check('one elimination counted and credited to the correct shooter',b.u.loss.attacker===0&&b.u.respawn>0&&m.score.join()==='1,0'&&a.u.kills===1);
  fly(m,120);
  check('return to a new position with a fresh loadout',!b.u.respawn&&b.u.health===100&&b.u.flareCount===5&&b.u.ammo===240);
}
for(const size of [1,2,3]){
  const m=battle(size,'circuit'),index=size*2-1;
  fly(m,9000,{},inputs=>{
    const s=m.sides[index],u=s.u;
    if(u.respawn)return;
    const [x,y,z]=S.sub(s.gates[s.gate].p,u.p);
    inputs[index]={...neutral(),digital:false,x:S.clamp(S.wrap(Math.atan2(x,z)-u.yaw)*2.8,-1,1),
      y:S.clamp((Math.atan2(y,Math.hypot(x,z))-u.pitch)*4,-1,1)};
  });
  const result=M.snapshot(m);
  const points=id=>C.reward({...m.sides[id],ended:true,reason:'finish',win:true,u:result.pilots[id]},true);
  check('no idle XP for the first gate or a teammate win '+size,points(0)===0&&points(index)>0);
  check('first player through 18 gates wins for team size '+size,m.ended&&m.reason==='finish'&&m.winner===1&&m.score[1]===18);
}
{
  const m=battle(3,'dogfight');line(m);
  m.score=[2,2];m.sides[1].u.health=m.sides[0].u.health=5;
  m.sides[1].u.yaw=Math.PI;m.sides[2].u.p[0]=700;
  fly(m,1,{0:{fire:true},1:{fire:true}});
  check('simultaneous final hits keep combat alive at a tie',!m.ended&&m.score.join()==='3,3');
  const u=m.sides[2].u,v=m.sides[3].u;
  u.p=[500,900,0];v.p=[500,900,440];v.health=5;
  fly(m,1,{2:{fire:true}});
  check('an extra point decides a tied dogfight',m.ended&&m.winner===0&&m.reason==='goal'&&m.score.join()==='4,3');
}
function room(size=3,direct=false){
  const packets=[],r=new Squad((seat,p)=>packets.push([seat,p]),0,480000,881,direct);
  const send=(seat,type,data={},now=5)=>r.handle(seat,{id:r.id,type,...data},now);
  const config=p=>({...kit,team:p.team,size:r.size,kind:r.kind,area:r.area,formation:r.forms[p.team],ready:true});
  const add=i=>{
    const seat=r.admit('owner'+i,i===0,0);assert(seat>=0);r.attach(seat,0);return seat;
  };
  if(direct)r.bindPair(['owner0','owner1'],0);
  else {
    add(0);send(0,'rules',{size,kind:'quick'},0);
    for(let i=1;i<size*2;i++)add(i);
  }
  return {r,packets,send,config,add,ready:()=>r.members().forEach(p=>send(p.seat,'ready',config(p)))};
}
{
  for(const older of [0,1,4]){
    const {r,send,config}=room(2);
    for(const p of r.members())send(p.seat,'ready',{...config(p),protocol:p.seat<older?undefined:2});
    send(0,'start');assert.equal(r.phase,'count');
    const m=r.match;
    line(m);fly(m,48,{0:{lock:true}});fly(m,1);
    const shot=M.snapshot(m).rockets[0];
    assert.ok(shot);
    assert.equal(shot.born!=null,!older);
    fly(m,1,{1:{flare:true,dial:older?null:{key:shot.key,tick:m.tick}}});
    check('ready handshake selects matching flare display and physics with '+older+' older clients',
      m.sides[1].u.health===(older?100:42)&&m.sides[1].u.flareCount===4);
  }
}
{
  const {r,send,config,ready}=room(2);
  send(0,'rules',{size:1,kind:'circuit'});
  send(1,'rules',{size:2,kind:'circuit'});
  send(0,'rules',{size:2,kind:['circuit']});
  send(2,'formation',{form:3});
  check('only the host and wing leads change valid settings',r.size===2&&r.kind==='quick'&&r.forms[0]===0);
  const old=config(r.seats[0]);ready();send(0,'rules',{size:2,kind:'dogfight'});
  send(0,'ready',old);send(1,'start');
  check('mode changes reset readiness and out-of-date votes do not launch',r.phase==='lobby'&&r.members().every(a=>!a.ready));
  send(0,'switch');send(1,'switch');
  check('swapping seats between full teams needs both pilots',r.seats[0].team===1&&r.seats[1].team===0);
  ready();send(0,'start');assert.equal(r.phase,'count');
  r.detach(2,800);assert.equal(r.phase,'lobby');
  const seat=r.admit('owner2',false,1000);r.attach(seat,1000);
  check('preflight disconnect cancels countdown and retains seat',seat===2&&!r.launchable());
}
{
  const {r,send,packets,ready}=room(3);
  send(0,'switch');r.detach(1,20,true);send(0,'switch');send(0,'switch');
  if(r.seats[0].team===0)send(0,'switch');
  r.detach(2,25,true);send(0,'rules',{size:2,kind:'quick'},26);
  check('cannot hide a third pilot by shrinking an unbalanced group',r.group(1).length===3&&r.size===3);
  send(0,'switch',{},28);send(0,'rules',{size:2,kind:'quick'},29);
  ready();send(0,'start');r.advance(3010);
  check('sparse seats are mapped onto compact flight slots',r.phase==='flight'&&r.seats[5].slot===3&&r.roster.length===4);
  send(5,'controls',{seq:1,input:{...neutral(),x:.84,fire:true,boost:true}},3011);r.advance(3050);
  send(5,'controls',{seq:2,input:{...neutral(),x:1.1}},3051);
  send(5,'controls',{seq:1,input:neutral()},3051);
  check('invalid and stale controls cannot overwrite the current input',r.seats[5].input.x===.84&&r.match.sides[3].u.boost);
  r.advance(3460);assert(!r.match.sides[3].u.boost);
  r.detach(5,3500);assert.equal(r.admit('owner5',false,3750),5);r.attach(5,3750);
  check('rejoin sends an authoritative snapshot and releases all held controls',packets.at(-1)[1].type==='frame'&&!r.seats[5].input.fire);
  r.detach(5,3800);r.advance(3800+REJOIN);
  check('one expired pilot does not end a team game or leave a target',r.match.gone.has(3)&&r.phase==='flight'&&r.admit('owner5',false,20000)<0);
  const mate=r.group(r.seats[5].team).find(p=>p.here);r.detach(mate.seat,20001,true);
  check('abandonment only applies after the whole opposing team leaves',r.phase==='result'&&!r.rematch(20002)&&r.match.reason==='abandon');
}
for(const direct of [false,true]){
  const {r,send,ready}=room(direct?1:3,direct);
  ready();if(!direct)send(0,'start');
  r.advance(3010);assert.equal(r.phase,'flight');
  const was=r.id;
  r.match.score[0]=r.match.goal;M.end(r.match,'goal');r.advance(3030);
  for(const p of r.members().slice(1))send(p.seat,'again',{accept:true},3050);
  assert.equal(r.phase,'result');
  send(0,'again',{accept:true},3100);
  check((direct?'direct':'group')+' rematch requires unanimous opt-in and a new readiness check',!r.match&&r.id!==was&&r.phase==='lobby'&&r.members().every(p=>!p.ready&&!p.again));
  send(0,'rules',{kind:'circuit',size:3,id:was},3110);assert.notEqual(r.kind,'circuit');
}
{
  for(const stale of [false,true]){
    const m=battle(2,'dogfight');line(m);
    fly(m,48,{0:{lock:true}});fly(m,1);
    const r=m.rockets[0];
    if(stale)while(!S.timing(m.seed,r.key,r.born,m.tick,true).ok)fly(m,1);
    const dial={tick:m.tick,key:r.key,ok:true};
    if(stale)fly(m,19);
    fly(m,1,{1:{flare:true,dial}});
    check('a '+(stale?'stale green':'mistimed')+' sample cannot fake a dodge',
      m.sides[1].u.health===42&&m.sides[1].u.flareCount===4&&!m.rockets.length);
  }
}
{
  const {r,send,config,add}=room(2);
  for(const pair of [[1,'flag'],[4,'quick'],[4,'circuit'],[4,'dogfight'],[5,'flag']])
    send(0,'rules',{size:pair[0],kind:pair[1]});
  assert.equal(r.kind,'quick');assert.equal(r.size,2);
  send(0,'rules',{size:4,kind:'flag'});
  for(let i=4;i<8;i++)add(i);
  assert.equal(r.admit('full',false,5),-6);
  assert.equal(new Set(r.members().map(p=>p.name)).size,8);
  for(const p of r.members())send(p.seat,'ready',config(p));
  check('a client without flag support cannot be launched into a 4v4',!r.launchable());
  for(const p of r.members())send(p.seat,'ready',{...config(p),protocol:2});
  send(0,'start',{},9);r.advance(3010);
  const m=r.match;assert.equal(r.phase,'flight');
  m.sides[7].u.p=m.flags[0].p.slice();
  r.advance(3030);assert.equal(m.flags[0].carrier,7);
  r.detach(7,3040);
  check('disconnect immediately returns the flag without gifting a point',
    m.flags[0].carrier===null&&m.sides[7].u.away&&!m.score.some(Boolean));
  r.attach(7,3050);assert(!m.sides[7].u.away);
}
for(const size of [2,3,4]){
  const m=battle(size,'flag'),pilot=size*2-1,red=m.sides[pilot].u;
  const step=()=>M.step(m,m.ids.map(neutral));
  const [blueBase,redBase]=m.flags;
  red.p=S.add(blueBase.p,[0,S.FLAG_HEIGHT+10,0]);step();
  assert.equal(blueBase.carrier,null);
  for(let turn=0;turn<3;turn++){
    while(m.tick<blueBase.unlock){red.p=redBase.p.slice();step();}
    red.p=blueBase.p.slice();step();
    assert.equal(blueBase.carrier,pilot);assert.equal(m.score[1],turn);
    const frame=M.snapshot(m);
    assert.deepEqual(wire.unpack(JSON.parse(JSON.stringify(wire.pack(frame)))),JSON.parse(JSON.stringify(frame)));
    red.p=redBase.p.slice();step();
    assert.equal(blueBase.carrier,null);assert.equal(m.score[1],turn+1);
    assert.equal(m.ended,turn===2);
  }
  check(size+'v'+size+' scores only on delivery and wins at three',m.winner===1&&red.captures===3&&red.kills===0);
}
console.log(checks+' online rules and flight checks passed');
