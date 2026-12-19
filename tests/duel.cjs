'use strict';
const assert=require('node:assert/strict');
const M=require('../multiplayer/match.cjs'),S=require('../arcade/sim.js');
const {Room,validControl,neutral,REJOIN,OFFER,HANGAR,COUNT}=require('../multiplayer/room.cjs');
const {practiceRound}=require('../multiplayer/preview.cjs');
let count=0;
const check=(label,v)=>{assert.ok(v,label);console.log(++count,label);};
const empty=()=>M.create(171,[0,2]);
function run(m,ticks,a={},b={}){
  for(let n=0;n<ticks&&!m.ended;n++)M.step(m,[a,b].map((input,id)=>typeof input==='function'?input(m.sides[id],n):input));
  return m;
}
function trainer(s){
  const j=s.u,d=S.sub(s.enemies[0].p,j.p);
  const x=S.wrap(Math.atan2(d[0],d[2])-j.yaw);
  return {x:S.clamp(x*4,-1,1),fire:true,lock:j.lock<1&&S.length(d)>1150};
}
const idle=run(empty(),5500);
check('no bots, synchronized time limit and a real tie',idle.sides.every(s=>s.enemies.length===1)&&idle.tick===5400&&idle.winner===-1&&idle.reason==='time');
const trade=run(empty(),220,{fire:true},{fire:true});
check('same-tick hits give both pilots credit',trade.score.every(n=>n===1)&&trade.pause>0);
run(trade,trade.pause);
check('fresh pass restores both pilots and clears weapons',trade.pass===1&&trade.sides.every(s=>s.u.health===100)&&!trade.rockets.length);
const before=run(empty(),250,(_,t)=>({lock:t<20}));
check('early release fires nothing',before.sides[0].u.missiles===4&&before.sides[1].u.health===100);
for(const action of ['hit','roll','flare']){
  const m=run(empty(),250,(_,t)=>({lock:t<50}),(_,t)=>({flare:action==='flare'&&t===60,roll:action==='roll'&&t===146?1:0}));
  check('live missile '+action,m.sides[0].u.missiles===3&&m.sides[1].u.health===(action==='hit'?42:100));
}
for(const hit of [true,false]){
  const m=empty();m.timedFlares=true;
  run(m,51,(_,t)=>({lock:t<50}));
  const r=m.rockets[0];
  assert.ok(r&&Number.isInteger(r.born)&&M.snapshot(m).rockets[0].born===r.born);
  for(let n=0;n<40&&S.timing(m.seed,r.key,r.born,m.tick,true).ok===hit;n++)run(m,1);
  const dial={key:r.key,tick:m.tick};
  run(m,1,{}, {flare:true,dial});
  const j=m.sides[1].u;
  check('shared keyboard timing '+(hit?'miss takes damage':'success diverts the incoming missile'),
    j.health===(hit?42:100)&&j.flareCount===4&&m.rockets.every(x=>!x.homing));
}
// Full stick now completes an outside loop. Sustained partial deflection
// tests terrain contact without looping back above the ground.
const crash=run(empty(),5400,{y:-.22});
check('three terrain losses end a round',crash.reason==='goal'&&crash.winner===1&&crash.score[1]===3);
const fair=[];
for(let n=1;n<=18;n++){
  const l=run(M.create(n,[n%3,2]),5400,trainer,{}),r=run(M.create(n,[2,n%3]),5400,{},trainer);
  assert.deepEqual(l.score,[3,0]);assert.deepEqual(r.score,[0,3]);fair.push(Math.abs(l.tick-r.tick));
}
check('switching ports and aircraft never alters the winning pass in 36 scripted duels',Math.max(...fair)<=1);
const snap=M.snapshot(crash),copy=JSON.stringify(snap);
check('wire frame carries only current duel state',copy.length<9000&&!/uid|journal|flightId|email|brief|token|name/.test(copy)&&snap.ended&&snap.events.length);
run(crash,20,{fire:true});
check('terminal results are immutable and effects drain',!M.snapshot(crash).events.length&&crash.tick===snap.tick);
check('invalid and forged control packets rejected',validControl(neutral())&&[{score:42},{x:Infinity},{y:2},{fire:1},{roll:9},{lock:'true'},{x:null}].every(o=>!validControl({...neutral(),...o})));
let clock=1000;
const messages=[[],[]],r=new Room((id,packet)=>messages[id].push(packet));
const advance=n=>{clock+=n;r.advance(clock);};
const msg=(seat,type,props)=>r.handle(seat,{type,id:r.id,...props},clock);
r.attach(0,clock);msg(0,'offer');
check('a challenger must have an online partner',r.phase==='idle'&&!r.attach(0,clock));
r.attach(1,clock);msg(1,'offer');msg(1,'accept');msg(0,'offer');
check('no self-acceptance or racing second offer',r.phase==='offer'&&r.from===1);
const old=r.id;
msg(0,'leave');check('decline clears pending state',r.phase==='idle'&&r.notice==='declined');
msg(1,'offer');msg(1,'leave');check('withdrawal clears pending state',r.notice==='cancelled');
msg(1,'offer');msg(0,'accept',{id:old});
check('a stale acceptance cannot open the hangar',r.phase==='offer');
advance(OFFER);
check('invites expire and neither party is readied',r.phase==='idle'&&r.notice==='timeout');
const join=()=>{msg(0,'offer');msg(1,'accept');};
join();msg(1,'ready',{plane:7});msg(0,'ready',{plane:1,outfit:{id:7,paint:3,extra:'ignored'}});
check('cosmetic selection is bounded independently of the compatible base slot',r.ready[0]===1&&JSON.stringify(r.outfits[0])===JSON.stringify({id:7,paint:3}));
check('requires two valid aircraft',r.phase==='hangar'&&r.ready[1]===null);
msg(0,'ready',{plane:null});msg(1,'ready',{plane:1,outfit:{id:3,paint:6}});
check('withdrawal clears the chosen skin and invalid cosmetic combinations are discarded',r.outfits.every(v=>v===null));
check('readiness can be withdrawn',r.phase==='hangar'&&r.ready[0]===null);
advance(HANGAR);check('unattended hangar eventually closes',r.phase==='idle');
join();msg(0,'ready',{plane:2});msg(1,'ready',{plane:1});
advance(COUNT-1);check('no motion until both count down',r.phase==='count'&&r.match.tick===0);
advance(1);check('both receive the identical server frame',r.phase==='flight'&&JSON.stringify(messages[0].at(-1))===JSON.stringify(messages[1].at(-1)));
msg(0,'controls',{seq:1,input:{...neutral(),fire:true,flare:true,roll:1}});
msg(0,'controls',{seq:2,input:neutral()});
advance(100);
const quick=r.match.sides[0].u;
check('taps shorter than a server tick fire exactly once and retain one-shot actions',
  quick.ammo===299&&quick.flareCount===4&&quick.spin>0&&!r.pad[0].fire&&!r.pad[0].flare&&!r.pad[0].roll);
msg(0,'controls',{seq:3,input:{...neutral(),fire:true}});
msg(0,'neutral');advance(100);
check('blur discards pending taps and sustained inputs',quick.ammo===299&&!r.trigger[0]);
const controls=(seq,input)=>msg(1,'controls',{seq,input:{...neutral(),...input}});
controls(2,{lock:true});controls(1,{fire:true});controls(3,{health:10000,fire:true});
check('control messages neither replay nor set game state',r.seq[1]===2&&r.pad[1].lock&&!r.pad[1].fire);
for(let n=3;n<13;n++){controls(n,{lock:true});advance(100);}
check('lock can be held across snapshots',r.match.sides[1].u.lock===1);
advance(390);
check('an abandoned lock times out without firing',r.match.sides[1].u.missiles===4&&r.match.sides[1].u.lock===0);
controls(14,{fire:true});r.detach(0,clock);
const stopped=r.match.tick;
advance(REJOIN-1);check('disconnect freezes the match, clears both pads and starts grace',stopped===r.match.tick&&!r.pad[1].fire&&r.remaining(clock)===1);
r.attach(0,clock);advance(100);
check('reconnect restores the same two aircraft and clock',r.phase==='flight'&&r.match.tick===stopped+6&&r.match.planes.join()==='2,1');
const frame=()=>messages[0].at(-1);
for(let n=0;n<1000&&r.phase==='flight';n++){
  controls(n,{fire:true,y:-.22});
  advance(50);
}
check('ordinary inputs reach an authoritative final result for both clients',r.phase==='result'&&frame().ended&&frame().winner===0&&frame().pilots[0].kills===3);
const first=r.id;
msg(0,'again');check('one pilot cannot start a rematch',r.phase==='result'&&r.again[0]);
msg(1,'again');check('consensual rematch starts clean with a new id',r.phase==='hangar'&&first!==r.id&&!r.match&&r.ready.every(v=>v===null));
msg(0,'ready',{plane:0});msg(1,'ready',{plane:2});advance(COUNT);r.detach(1,clock);advance(REJOIN);
check('grace expiry awards the connected player a walkover',r.phase==='result'&&frame().winner===0&&frame().reason==='offline'&&r.closed[1]);
msg(0,'leave');r.attach(1,clock);join();
msg(1,'leave');check('leaving the hangar awards nobody a win',r.phase==='idle'&&r.notice==='cancelled');
join();msg(0,'ready',{plane:0});msg(1,'ready',{plane:1});advance(COUNT);msg(1,'leave');
check('leaving in flight forfeits only the current match',r.phase==='result'&&frame().winner===0&&frame().reason==='left');
msg(0,'leave');check('last exit returns the pair to idle',r.phase==='idle'&&!r.id);
const cards=[null,null],p=practiceRound((id,m)=>{if(m.type==='practice')cards[id]=m;});
p.handle(0,{action:'send',seed:5,score:3000,mode:'circuit'});
p.handle(0,{action:'reply',seed:5,score:3800});
check('practice challenges are visible to both synthetic friends and cannot be self-answered',cards[0].round.mine&&!cards[1].round.mine&&cards[1].round.answer===-1);
p.handle(1,{action:'reply',seed:5,score:3450});
check('practice match and live scores are separate',cards[0].round.series[1]===1&&cards[1].round.series[0]===1&&cards[0].best===3450&&!r.match);
// The production preview adapter gets one held-key update, then no new
// animation frames. Advance real Room physics while only its timer can run.
{
  const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
  let time=10000,channel,live,beat,nextBeat,boot;
  const host='127.0.0.1:41961',out=[];
  const client={
    location:{hostname:'127.0.0.1',host,href:'http://'+host+'/'},URL,
    document:{currentScript:{dataset:{deck:'http://127.0.0.1:41960',seat:'0'}},querySelector:()=>({click(){}})},
    Cloud:{},Friends:{liveChanged(){},badge(){}},Store:{},performance:{now:()=>time},
    Arena:{active:()=>Boolean(live),canStartMatch:()=>!live,open:options=>{live=options.live;}},
    MutationObserver:class{constructor(fn){boot=fn;}observe(){}disconnect(){}},
    WebSocket:class{constructor(){channel=this;this.readyState=1;}
      send(raw){const m=JSON.parse(raw);out.push(m);sim.handle(0,m,time);}},
    addEventListener(){},queueMicrotask:fn=>fn(),setInterval(fn,ms){beat=fn;nextBeat=time+ms;}
  };
  client.parent=client.window=client;
  const sim=new Room((id,m)=>{if(id===0)channel.onmessage({data:JSON.stringify(m)});});
  vm.createContext(client);
  for(const name of ['controls','client'])vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../multiplayer',name+'.js'),'utf8'),client);
  boot();sim.attach(0,time);sim.attach(1,time);
  function peer(type,data){sim.handle(1,{type,id:sim.id,...data},time);}
  peer('offer');client.LiveDuel.card('pilot-1',()=>'').actions.acceptLive();
  peer('ready',{plane:1});live.ready(0);time+=COUNT;sim.advance(time);
  function stall(ms){
    for(let n=0;n<ms;n+=10){
      time+=10;
      if(time>=nextBeat){beat();nextBeat=time+90;}
      sim.advance(time);
    }
  }
  live.input({...neutral(),lock:true},true);stall(840);
  const pilot=sim.match.sides[0].u;
  check('renewal sustains a held key across 840 ms without a rendered frame',pilot.lock===1&&sim.pad[0].lock);
  live.input(neutral(),true);stall(40);
  check('release immediately after a stall launches one missile',pilot.missiles===3&&!sim.pad[0].lock);
  live.input({...neutral(),roll:1,flare:true,boost:true},true);stall(800);
  check('renewals repeat held controls but never repeat rolls or flares',
    sim.pad[0].boost&&out.filter(m=>m.input?.flare).length===1&&out.filter(m=>m.input?.roll).length===1);
  live.neutral();const stop=out.length;stall(450);
  check('neutral drops the heartbeat immediately',out.length===stop&&!sim.pad[0].boost);
  live.input({...neutral(),fire:true},true);stall(1350);
  check('a completely abandoned input expires even with a running timer',!sim.pad[0].fire);
  live.input({...neutral(),fire:true},true);sim.detach(1,time);const detached=out.length;stall(420);
  check('no controls leak into the reconnect window',out.length===detached&&!sim.pad[0].fire);
}
console.log(count+' duel simulation and lobby checks passed.');
