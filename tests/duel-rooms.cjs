'use strict';
// Real loopback sockets, small bounded preview. Check room isolation and
// reconnection priority when a presenter opens and closes multiple decks.
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {randomBytes}=require('node:crypto');
const WebSocket=require('ws');
const {start}=require('../tools/duel-preview.cjs');
const {neutral}=require('../multiplayer/room.cjs');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,timeout=10000){
  const end=performance.now()+timeout;
  while(performance.now()<end){
    if(fn())return;
    await delay(20);
  }
  throw Error('Timeout waiting for '+label);
}
const roomKey=()=>randomBytes(12).toString('hex');
let checks=0;
function check(name,ok){assert.ok(ok,name);console.log(++checks,name);}
async function run(){
  const service=await start({port:0}),clients=[],pairs=[];
  let beat;
  try{
    function pilot(key,id){
      const origin=service.origins[id+1];
      const ws=new WebSocket(origin.replace('http:','ws:')+'/duel/'+key,{origin});
      const c={ws,seq:0,state:{},ids:new Set(),frames:new Map(),closed:0,answer:null,
        send(type,values){ws.send(JSON.stringify({type,id:c.state.id,...values}));}};
      clients.push(c);
      ws.on('message',raw=>{
        const m=JSON.parse(raw);
        if(m.type==='state')c.state=m;
        if(m.type==='frame'){
          c.ids.add(m.id);
          c.latest=m;
          if(m.tick>0&&m.tick<210)c.frames.set(m.tick,raw.toString());
        }
        if(m.type==='practice')c.answer=m.round;
      });
      ws.on('close',code=>{c.closed=code;});
      return c;
    }
    async function pair(){
      const key=roomKey(),players=[pilot(key,0),pilot(key,1)];
      await until(()=>players.every(p=>p.state.online?.every(Boolean)),'pair ready');
      pairs.push({key,players});
    }
    for(let i=0;i<12;i++)await pair();
    check('twelve independent tables have two seats each',service.tables.size===12&&
      pairs.every(p=>p.players.every(c=>c.state.phase==='idle')));
    const duplicate=pilot(pairs[0].key,0);
    await until(()=>duplicate.closed,'duplicate rejection');
    check('an extra window cannot take a connected seat',duplicate.closed===4009);
    const extra=pilot(roomKey(),0);
    await until(()=>extra.closed,'capacity rejection');
    check('a full room list declines new tables without displacing pilots',extra.closed===4009&&
      pairs.every(p=>p.players.every(c=>!c.closed)));
    const first=pairs[0];
    first.players[0].send('practice',{action:'send',score:731,seed:17,mode:'circuit'});
    await until(()=>first.players.every(c=>c.answer),'paired challenge');
    check('a turn-based score reaches its two players only',first.players[1].answer.score===731&&
      pairs.slice(1).every(p=>p.players.every(c=>!c.answer)));
    for(const {players} of pairs)players[0].send('offer');
    await until(()=>pairs.every(p=>p.players[1].state.phase==='offer'),'offers');
    for(const {players} of pairs)players[1].send('accept');
    await until(()=>pairs.every(p=>p.players.every(c=>c.state.phase==='hangar')),'hangars');
    const ids=new Set(pairs.map(p=>p.players[0].state.id));
    check('each match has its own id shared by its two pilots',ids.size===12&&
      pairs.every(p=>p.players[0].state.id===p.players[1].state.id));
    for(const [n,{players}] of pairs.entries())players.forEach((p,id)=>p.send('ready',{plane:(n+id)%3}));
    await until(()=>pairs.every(p=>p.players.every(c=>c.state.phase==='count')),'both ready');
    const controls=()=>pairs.forEach(({players},n)=>players.forEach((c,id)=>
      c.send('controls',{seq:++c.seq,input:{...neutral(),fire:id===n%2}})));
    controls();beat=setInterval(controls,90);
    await until(()=>pairs.every(p=>p.players.every(c=>c.latest?.tick>=220)),'all tables finish the first pass',15000);
    clearInterval(beat);
    check('opposite pilots score in alternating rooms with no shared outcomes',pairs.every(({players},n)=>
      players.every(c=>c.ids.size===1&&c.ids.has(c.state.id)&&
        c.latest.pilots[n%2].kills===1&&c.latest.pilots[1-n%2].kills===0)));
    check('each pair sees the same intermediate frames and scores',pairs.every(({players:[a,b]})=>
      a.frames.size>20&&a.frames.size===b.frames.size&&[...a.frames].every(([tick,v])=>v===b.frames.get(tick))));
    async function detach(p){
      await Promise.all(p.players.map(c=>{const done=once(c.ws,'close');c.ws.close();return done;}));
      await until(()=>!service.tables.get(p.key)?.seats.some(Boolean),'seat release');
    }
    await detach(first);
    const other=pilot(roomKey(),1);
    await until(()=>other.closed,'both players in grace period');
    check('even a fully disconnected pair keeps its place during rejoin',other.closed===4009&&
      service.tables.get(first.key).room.lostAt!=null);
    const last=pairs.at(-1);
    last.players[0].send('leave');
    await until(()=>last.players[1].state.phase==='result','forfeit');
    last.players[1].send('leave');
    await until(()=>last.players.every(c=>c.state.phase==='idle'),'idle');
    await detach(last);
    const fresh=pilot(roomKey(),0);
    await until(()=>fresh.closed||fresh.state.phase==='idle','new table after closing old windows');
    check('an abandoned empty deck can be reused immediately',!fresh.closed&&fresh.state.phase==='idle'&&
      service.tables.size===12&&!service.tables.has(last.key));
    const rejoined=[pilot(first.key,0),pilot(first.key,1)];
    await until(()=>rejoined.every(c=>c.state.phase==='flight'&&!c.state.waiting&&c.latest&&c.answer),'rejoined pilots');
    check('capacity pressure preserves the original duel and pending challenge',rejoined.every(c=>
      c.state.id===first.players[0].state.id&&c.latest.pilots[0].kills===1&&c.answer.score===731));
    console.log(checks+' loopback room checks passed (24 local clients, synthetic pilots only).');
  }finally{
    clearInterval(beat);
    for(const c of clients)if(c.ws.readyState===1)c.ws.close();
    await service.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
