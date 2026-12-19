'use strict';
// Feed identical server poses to the original packet-to-packet view and the
// network presentation. Test clock is independent of the host GPU and RTT.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const S=require('../arcade/sim.js'),Duel=require('../multiplayer/match.cjs'),Team=require('../multiplayer/team-match.cjs');
const idle=require('../multiplayer/room.cjs').neutral;
let now=0;
const codec=require('../arcade/frames.js'),win={WingSim:S,WingFrames:codec};
vm.runInNewContext(fs.readFileSync('arcade/duel-screen.js','utf8'),{window:win,performance:{now:()=>now}});
const same=(a,b)=>Math.abs(a-b)<.00001;
function round(team,halfLag,jitter,Hz=60){
  const count=team==='flag'?8:6,kind=count===8?'flag':'quick';
  const crew=Array.from({length:count},(_,id)=>({team:id%2,plane:id%2,paint:0,kit:[2,2,2],name:'W'+id,slot:id}));
  const roster=team?{crew,area:1,kind,forms:[0,2],size:count/2,seed:402}:null;
  const match=team?Team.create(402,crew,1,[0,2],kind):Duel.create(402,[0,1]);
  const views=[false,true].map(smooth=>({screen:win.DuelScreen.create(0,'RIVAL',roster,smooth),frozen:0,
    gap:0,start:null,prior:null,turn:0,err:0,steady:0,remoteJump:0,yawJump:0}));
  let input=idle(),sequence=0,serverSeq=0,moveAt=-1,packet=0,until=0,lastTime=0;
  const output=[],commands=[],server=team?Team:Duel;
  const length=7.5;
  now=0;
  for(const p of views)p.screen.push(server.snapshot(match));
  const sendPad=(time,i)=>{
    commands.push({when:time+halfLag,seq:++sequence,input:i});
    for(const v of views)v.screen.sent?.(sequence);
  };
  for(let n=0;n<length*Hz;n++){
    now=n*1000/Hz;
    const ms=now-lastTime;lastTime=now;
    const local={...idle(),x:now>=700&&now<1480?.82:now>=2100&&now<3280?-.67:0,
      y:now>=3700&&now<4300?.58:0,boost:now>=2100&&now<2250,digital:false};
    if(n%Math.max(1,Math.round(Hz/20))===0)sendPad(now,local);
    views.forEach(v=>v.screen.command?.(local));
    while((match.tick+1)*1000/60<=now+.0001){
      const t=(match.tick+1)*1000/60;
      while(commands.length&&commands[0].when<=t){const a=commands.shift();serverSeq=a.seq;input=a.input;}
      server.step(match,match.sides.map((p,i)=>i?{...idle(),x:.34,digital:false}:input));
      if(match.tick%(team?3:2)===0){
        const frame=server.snapshot(match);
        frame.acks=[serverSeq];
        const delay=jitter?[0,28,0,4,56,2,16,2,15,36,0,16,1][packet++%13]:0;
        until=Math.max(until,t+halfLag+delay);
        if(!jitter||packet%17!==2)output.push({frame:team?JSON.parse(JSON.stringify(codec.pack(frame))):frame,when:until});
      }
    }
    while(output.length&&output[0].when<=now){
      const f=output.shift();
      for(const v of views)v.screen.push(f.frame);
    }
    for(const v of views){
      const s=v.screen.sample(ms*.001,()=>{}),u=s.u,q=s.enemies[0],y=u.yaw;
      assert.ok(Number.isFinite(y)&&u.p.every(Number.isFinite));
      if(now<700)v.origin=y;
      if(now>=700&&v.start===null&&Math.abs(S.wrap(y-v.origin))>.0006)v.start=now-700;
      if(v.prior&&now>=600){
        const d=S.length(S.sub(q.p,v.prior.p));
        if(d<.03)v.frozen++;
        v.remoteJump=Math.max(v.remoteJump,d);
        v.yawJump=Math.max(v.yawJump,Math.abs(S.wrap(y-v.prior.yaw)));
        if(now>6000)v.steady=Math.max(v.steady,Math.abs(S.wrap(y-match.sides[0].u.yaw)));
      }
      v.prior={p:q.p.slice(),yaw:y};
    }
  }
  const [old,modern]=views;
  const report=v=>[Math.round(v.start),v.frozen,+v.remoteJump.toFixed(1),+v.yawJump.toFixed(3),+v.steady.toFixed(4)];
  console.log((team?count:2)+' pilots '+halfLag*2+'ms RTT '+Hz+'Hz'+(jitter?' + jitter':'')+'  before / after',report(old),report(modern));
  assert.ok(modern.start!==null&&modern.start<=Math.ceil(1000/Hz)+17,'immediate steering response');
  if(halfLag>30)assert.ok(modern.start<old.start,'own motion no longer gated on server turnaround');
  if(jitter)assert.ok(modern.frozen<old.frozen*.38,'steady opponent motion');
  assert.ok(modern.steady<.017,'local heading converges on the authoritative pose');
  assert.ok(modern.yawJump<1.42*60/Hz*.027,'no jerky orientation correction');
  assert.ok(modern.remoteJump<9*60/Hz,'bounded opponent correction');
}
console.log('Columns: steering response (ms), duplicate opponent positions, largest position step (m), largest turn (rad), final heading error (rad)');
for(const team of [false,true,'flag']){
  round(team,5,false);round(team,60,true);round(team,90,true,30);round(team,80,true,120);
}
console.log('Online steering, interpolation and reconciliation checks passed');

// Follow a live missile from the authoritative room through the wire codec,
// interpolated HUD and input queue. Both pilots see the same outcome.
const {Squad}=require('../multiplayer/squad.cjs');
let seen=0;
for(const size of [1,2,3,4])for(const seat of [0,1])for(const green of [false,true])for(const lag of [0,60,90]){
 const count=2*size,queue=[],kind=size===1?'dogfight':'flag';
 now=0;let state;
 const arena=new Squad((i,m)=>{
  if(i!==seat)return;
  if(m.type==='squad')state=m;
  if(m.type==='frame')queue.push([now+lag,JSON.parse(JSON.stringify(codec.pack(m.game)))]);
 },0,480000,112+size*221,false);
 const send=(i,type,data={})=>arena.handle(i,{id:arena.id,type,...data},now);
 for(let i=0;i<count;i++){
   const index=arena.admit('fake'+i,i===0,now);assert.equal(i,index);arena.attach(i,now);
   if(!i)send(0,'rules',{size,kind});
 }
 for(let i=0;i<count;i++)send(i,'ready',{plane:1,paint:0,kit:[2,2,2],ready:true,area:0,formation:0,protocol:2,size,kind,team:i%2});
 send(0,'start');assert.equal(state.phase,'count');
 const m=arena.match,enemy=1-seat;
 for(let id=0;id<count;id++){
   const j=m.sides[id].u;j.p=id===seat?[0,952,945]:id===enemy?[0,952,0]:[2200,991,2100+id*15];
   j.yaw=j.pitch=j.bank=0;j.v=[0,0,176];j.speed=176;
 }
 now=3000;arena.advance(now);
 const screen=win.DuelScreen.create(seat,'PEER',state,true);
 let tap,acted=false,pressed=false,last;
 for(let f=0;f<231;f++){
   now=3000+f*1000/60;arena.advance(now);
   if(f%3===0&&f<=57)send(enemy,'controls',{seq:f,input:{...idle(),lock:f<51}});
   while(queue.length&&queue[0][0]<=now)screen.push(queue.shift()[1]);
   const view=screen.sample(1/60,()=>{});
   const d=view?.warning?.dial;
   if(d&&d.ok===green&&!tap&&d.tick>52){
     assert.equal(view.u.id,seat);assert.equal(view.teamIndex,seat);
     assert.equal(S.impactTime(view,false),view.warning.eta);
     tap={key:d.key,tick:d.tick,at:now+lag};pressed=true;
   }
   if(pressed&&tap.at<=now){
     // A second packet in this frame must not clear the first tap.
     send(seat,'controls',{seq:f,input:{...idle(),flare:true},dial:{key:tap.key,tick:tap.tick}});
     send(seat,'controls',{seq:f+1,input:idle()});acted=true;pressed=false;
   }
   last=view;
   if(acted&&view?.u.flareCount===4&&!view.warning)break;
 }
 const j=m.sides[seat].u;
 assert.ok(tap&&acted,'dial never reached expected state');
 assert.equal(j.health,green?100:42);assert.equal(j.flareCount,4);
 assert.equal(last.u.health,j.health);assert.equal(last.u.flareCount,j.flareCount);assert(!last.warning);
 assert(!m.rockets.some(r=>r.homing&&r.target===seat));seen++;
}
console.log(seen,'real-time timing cases passed from squad through wire codec, interpolation and controls at 0, 120 and 180 ms RTT');
