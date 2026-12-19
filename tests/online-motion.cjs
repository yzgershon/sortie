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
  const crew=Array.from({length:6},(_,id)=>({team:id%2,plane:id%2,paint:0,kit:[2,2,2],name:'W'+id,slot:id}));
  const roster=team?{crew,area:1,kind:'quick',forms:[0,2]}:null;
  const match=team?Team.create(402,crew,1,[0,2]):Duel.create(402,[0,1]);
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
  console.log((team?'6':'2')+' pilots '+halfLag*2+'ms RTT '+Hz+'Hz'+(jitter?' + jitter':'')+'  before / after',report(old),report(modern));
  assert.ok(modern.start!==null&&modern.start<=Math.ceil(1000/Hz)+17,'immediate steering response');
  if(halfLag>30)assert.ok(modern.start<old.start,'own motion no longer gated on server turnaround');
  if(jitter)assert.ok(modern.frozen<old.frozen*.38,'steady opponent motion');
  assert.ok(modern.steady<.017,'local heading converges on the authoritative pose');
  assert.ok(modern.yawJump<1.42*60/Hz*.027,'no jerky orientation correction');
  assert.ok(modern.remoteJump<9*60/Hz,'bounded opponent correction');
}
console.log('Columns: steering response (ms), duplicate opponent positions, largest position step (m), largest turn (rad), final heading error (rad)');
for(const team of [false,true]){
  round(team,5,false);round(team,60,true);round(team,90,true,30);round(team,80,true,120);
}
console.log('Online steering, interpolation and reconciliation checks passed');
