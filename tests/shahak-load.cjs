// Full-length multi-room check against local workerd only. All identities are fake.
'use strict';
const {fixture,token,accepted}=require('./shahak-runtime.cjs');
const {neutral}=require('../multiplayer/room.cjs');
const assert=require('node:assert/strict'),WebSocket=require('ws');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const players=Array.from({length:24},(_,i)=>({
 uid:'pilot'+i,other:'pilot'+(i^1),from:'pilot'+(i&~1),seat:i%2,key:'a'.repeat(32),
 origin:i%2?'https://tachkir.com':'https://yzgershon.github.io',
 state:{},ticks:[],seq:0,gaps:[],inputs:0,errors:[],send(type,values={}){
  if(this.socket.readyState===1)this.socket.send(JSON.stringify({type,id:this.state.id,...values}));
 }
}));
const users=new Map(players.map(p=>[token(p.uid),p]));
async function outbound(req){
 const url=new URL(req.url);
 if(url.hostname==='identitytoolkit.googleapis.com'){
   const p=users.get((await req.json()).idToken);
   if(!p)return Response.json({},{status:403});
   return Response.json({users:[{localId:p.uid,emailVerified:true,validSince:'0',providerUserInfo:[{providerId:'google.com'}]}]});
 }
 assert.equal(url.hostname,'firestore.googleapis.com');
 const p=users.get(req.headers.get('Authorization')?.slice(7));
 assert.ok(url.pathname.endsWith('/friendLinks/'+p.uid+'/peers/'+p.other));
 return Response.json({name:url.pathname.slice(4),fields:accepted(p.from,p.key)});
}
async function until(fn,label,ms=12000) {
 const end=Date.now()+ms;
 while(Date.now()<end){if(fn())return;await delay(25);}
 throw Error('Timeout '+label+' '+JSON.stringify(players.map(p=>[p.state.phase,p.frame?.tick,p.errors])));
}
async function run(){
 const {mf,url}=await fixture({outbound});
 let inputs;
 try{
   await Promise.all(players.map(async p=>{
     const reply=await fetch(url+'/join',{method:'POST',headers:{Origin:p.origin,Authorization:'Bearer '+token(p.uid),'Content-Type':'application/json'},
       body:JSON.stringify({key:p.key,other:p.other})});
     assert.equal(reply.status,200);
     const {ticket,seat}=await reply.json();
     assert.equal(seat,p.seat);
     const w=p.socket=new WebSocket(url.replace('http:','ws:')+'/play',['shahak-v1',ticket],{origin:p.origin});
     w.on('message',raw=>{
       const m=JSON.parse(raw);
       if(m.type==='state')p.state=m;
       if(m.type==='frame'){
         if(m.id!==p.state.id)p.errors.push('mixed');
         if(m.tick>0){
           const t=performance.now();
           if(p.stamp)p.gaps.push(t-p.stamp);
           p.stamp=t;p.ticks.push(m.tick);
         }
         p.frame=m;
       }
     });
     w.on('close',code=>p.errors.push('close '+code));
     w.on('error',e=>p.errors.push(e.message));
   }));
   await until(()=>players.every(p=>p.state.phase==='hangar'),'hangars');
   assert.equal(new Set(players.map(p=>p.state.id)).size,12);
   players.forEach((p,i)=>assert.equal(p.state.id,players[i^1].state.id));
   console.log('24 clients paired across 12 unique workerd rooms');
   for(const p of players)p.send('ready',{plane:p.seat});
   await until(()=>players.every(p=>p.state.phase==='flight'),'takeoff');
   const started=performance.now();
   inputs=setInterval(()=>{
     for(const p of players){
       if(p.state.phase==='flight'){
         p.send('controls',{input:{...neutral(),x:Math.sin(p.seq/35)*.2},seq:++p.seq});p.inputs++;
       }
     }
   },50);
   await until(()=>players.every(p=>p.frame?.ended),'time limit',109000);
   const ms=Math.round(performance.now()-started);
   for(const p of players){
     assert.deepEqual(p.errors,[]);assert.equal(p.frame.reason,'time');assert.equal(p.frame.winner,-1);
     assert.equal(p.frame.tick,5400);assert.ok(p.ticks.length>=2150);assert.ok(p.inputs>1300);
   }
   const gaps=players.flatMap(p=>p.gaps).sort((a,b)=>a-b);
   console.log(JSON.stringify({ms,rounds:12,players:24,inputs:players.reduce((n,p)=>n+p.inputs,0),
     frames:players.reduce((n,p)=>n+p.ticks.length,0),p95FrameGapMs:Math.round(gaps[Math.floor(gaps.length*.95)]),maxGapMs:Math.round(gaps.at(-1))}));
   for(const p of players)p.send('again');
   await until(()=>players.every(p=>p.state.phase==='hangar'),'rematch');
   console.log('All 12 full 90-second rounds, 24 matching results and mutual rematches passed.');
 } finally {
   clearInterval(inputs);
   for(const p of players)if(p.socket?.readyState===1)p.socket.close();
   await mf.dispose();
 }
}
run().catch(err=>{console.error(err);process.exitCode=1;});
