'use strict';
// Opt-in endurance run. Four private rooms on a local workerd only.
// Six or eight simulated clients per room. Synthetic accounts and no external I/O.
const assert=require('node:assert/strict'),WS=require('ws');
const {fixture,token}=require('./shahak-runtime.cjs'),{enrollment}=require('./team-runtime.cjs');
const {neutral}=require('../multiplayer/room.cjs'),{unpack}=require('../arcade/frames.js');
const origin='https://tachkir.com';
const wait=t=>new Promise(r=>setTimeout(r,t));
async function until(test,ms,what){
  const until=performance.now()+ms;
  while(!test()){
    if(performance.now()>until)throw Error('Timeout waiting for '+what);
    await wait(50);
  }
}
async function run(){
  const flags=process.argv.includes('--flags'),size=flags?4:3,kind=flags?'flag':'quick',count=size*2;
  const users=Array.from({length:count*4},(_,n)=>'load'+n);
  const {mf,url}=await fixture({outbound:enrollment(users)});
  const rooms=[[],[],[],[]],pilots=[],gaps=[],delivery=[];
  let received=0,bytes=0,errors=[],clock;
  async function join(group,i,key){
    const user=users[group*count+i],res=await fetch(url+'/team',{method:'POST',
      headers:{Origin:origin,Authorization:'Bearer '+token(user),'Content-Type':'application/json'},
      body:JSON.stringify(key?{key}:{create:true})});
    assert.equal(res.status,200);
    const {key:invite,ticket}=await res.json();
    const ws=new WS(url.replace('http:','ws:')+'/play',['shahak-v1',ticket],{origin});
    const p={user,ws,seq:0,received:0,sent:new Map(),send(type,data={}){
      if(ws.readyState===1)ws.send(JSON.stringify({type,id:p.room.id,...data}));
    }};
    rooms[group].push(p);pilots.push(p);
    ws.on('error',e=>errors.push(e.message));
    ws.on('message',data=>{
      const msg=JSON.parse(data);
      if(msg.type==='squad'){
        p.room=msg;
        if(msg.seat!==i||msg.id!==rooms[group][0].room?.id)errors.push('room identity changed');
      }else if(msg.type==='frame'){
        const now=performance.now(),game=unpack(msg.game);
        if(p.room.id!==msg.id||game.pilots.length!==count||flags&&game.flags?.length!==2)errors.push('incorrect roster');
        if(game.tick&&p.game?.tick){
          if(game.tick<p.game.tick)errors.push('clock moved backwards');
          gaps.push(now-p.last);p.received++;received++;bytes+=data.length;
        }
        const ack=game.acks?.[i];
        if(p.sent.has(ack)){
          delivery.push(now-p.sent.get(ack));
          for(const n of p.sent.keys())if(n<=ack)p.sent.delete(n);
        }
        p.game=game;p.last=now;
      }
    });
    await until(()=>p.room?.phase==='lobby',7000,'seat '+user);
    return invite;
  }
  try{
    await Promise.all(rooms.map(async(_,g)=>{
      const k=await join(g,0);
      if(flags){
        const host=rooms[g][0];
        host.send('rules',{kind,size});
        await until(()=>host.room.kind===kind&&host.room.size===size,4000,'flag rules');
      }
      for(let i=1;i<count;i++)await join(g,i,k);
    }));
    await until(()=>pilots.every(p=>p.room.crew.length===count),4000,'full lobbies');
    assert.equal(new Set(pilots.map(p=>p.room.id)).size,4);
    for(const p of pilots)p.send('ready',{kind,size,protocol:2,area:0,team:p.room.seat%2,formation:0,plane:p.room.seat%2,paint:0,kit:[2,2,2],ready:true});
    await until(()=>pilots.every(p=>p.room.canStart),4000,'launch confirmation');
    for(const room of rooms)room[0].send('start');
    await until(()=>pilots.every(p=>p.game?.tick>0),7500,'start');
    console.log('Started four',size+'v'+size,kind,'rooms');
    const start=performance.now();
    clock=setInterval(()=>{
      const elapsed=(performance.now()-start)/1000;
      for(const [i,p] of pilots.entries()){
        const seq=++p.seq;
        const input={...neutral(),x:.61*Math.sin(i*.45+elapsed*.7),y:.12*Math.cos(elapsed*.45+i),
          digital:false,boost:seq%250<26,roll:seq%151===0?(i%2?1:-1):0,flare:seq%249===0,fire:seq%151<3};
        p.sent.set(seq,performance.now());
        p.send('controls',{seq,input});
      }
    },60);
    for(const t of [12,45,94]){
      await wait(Math.max(1,t*1000-(performance.now()-start)));
      const low=Math.min(...pilots.map(p=>p.game.tick));
      console.log('Elapsed',t+'s, earliest frame',low,'packets',received,'issues',errors.length);
      assert.deepEqual(errors,[]);
      assert(pilots.every(p=>p.ws.readyState===1&&p.room.phase==='flight'&&!p.game.ended&&p.game.limit===0));
    }
    clearInterval(clock);
    const metrics=arr=>{
      arr.sort((a,b)=>a-b);
      return [50,95,99,100].map(n=>+arr[Math.min(arr.length-1,Math.floor(arr.length*n/100))].toFixed(1));
    };
    console.log('Delivery gaps ms [p50,p95,p99,max]',metrics(gaps));
    console.log('Ack ms [p50,p95,p99,max]',metrics(delivery));
    console.log('Average downstream bytes per frame',Math.round(bytes/received));
    assert(pilots.every(p=>p.received>1400&&p.game.tick>90*60&&p.game.pilots.every(j=>j.p.every(Number.isFinite))));
    assert(delivery.length>20000);
    for(const room of rooms)for(const p of room)if(p.room.seat%2)p.send('leave');
    const winners=pilots.filter(p=>p.room.seat%2===0);
    await until(()=>winners.every(p=>p.room.phase==='result'&&p.game.ended),5000,'result');
    assert(winners.every(p=>p.game.reason==='abandon'&&p.game.winner===0));
    console.log('All',pilots.length,'simulated pilots stayed connected past 90 seconds and the rooms resolved independently.');
  }finally{
    clearInterval(clock);
    for(const p of pilots)if(p.ws.readyState<2)p.ws.close();
    await mf.dispose();
  }
}
run().catch(err=>{console.error(err);process.exitCode=1;});
