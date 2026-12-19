'use strict';
// Real local workerd, six independent WebSockets, synthetic identities only.
const assert=require('node:assert/strict'),{fixture,token}=require('./shahak-runtime.cjs');
const WebSocket=require('ws');
const origin='https://tachkir.com';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(test,what){
  const end=Date.now()+8000;
  while(Date.now()<end){if(test())return;await wait(20);}
  throw Error('Timeout waiting for '+what);
}
function enrollment(users){
  const identities=new Map(users.map(name=>[token(name),name]));
  return async req=>{
    const url=new URL(req.url);
    if(url.hostname==='identitytoolkit.googleapis.com'){
      const id=identities.get((await req.json()).idToken);
      if(!id)return Response.json({},{status:400});
      return Response.json({users:[{localId:id,emailVerified:true,validSince:'1',providerUserInfo:[{providerId:'google.com'}]}]});
    }
    const id=identities.get(req.headers.get('authorization')?.slice(7));
    assert.equal(url.hostname,'firestore.googleapis.com');assert.equal(req.method,'GET');
    const name=url.pathname.slice(4),base='projects/sortie-7900c/databases/(default)/documents/';
    if(name===base+'security/instructor'){
      assert.deepEqual(url.searchParams.getAll('mask.fieldPaths'),['uid']);
      return Response.json({name,fields:{uid:{stringValue:'pin'}}});
    }
    assert.equal(name,base+'access/'+id);
    assert.deepEqual(url.searchParams.getAll('mask.fieldPaths'),['active','role']);
    if(id==='stale')return Response.json({},{status:403});
    return Response.json({name,fields:{active:{booleanValue:id!=='disabled'},
      role:{stringValue:['pin','pretender'].includes(id)?'instructor':'cadet'}}});
  };
}
async function run(){
  const ids=Array.from({length:7},(_,n)=>'fixture-'+n);
  // Only the optional renewal run shortens the lease and its guard bands.
  // The match clock and rejoin window still run at their normal rates.
  const lease=process.argv.includes('--lease');
  const sourceTransform=src=>lease?src.replace('SESSION=480000','SESSION=15000')
    .replace('until-Date.now()<140000','until-Date.now()<4000')
    .replace('this.until-now<25000','this.until-now<4000'):src;
  const {mf,url}=await fixture({sourceTransform,outbound:enrollment([...ids,'pin','pretender','stale','disabled'])});
  const sockets=[];let n=0;
  const ok=(v,label)=>{assert.ok(v,label);console.log(++n,label);};
  const request=(uid,body,source=origin)=>fetch(url+'/team',{method:'POST',headers:{Origin:source,
    Authorization:'Bearer '+token(uid),'Content-Type':'application/json'},body:JSON.stringify(body)});
  const grant=async(uid,key)=>{
    const r=await request(uid,key?{key}:{create:true});
    assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
    const t=await r.json();assert.deepEqual(Object.keys(t).sort(),['key','ticket']);
    assert.match(t.key,/^[a-f0-9]{104}$/);assert.match(t.ticket,/^[a-f0-9]{48}\.[a-f0-9]{64}$/);return t;
  };
  async function connect(t){
    const ws=new WebSocket(url.replace('http:','ws:')+'/play',['shahak-v1',t.ticket],{origin,agent:false});
    const p={ws,closed:0,net:null,game:null,frames:0,send(type,data={}){
      ws.send(JSON.stringify({type,...data,id:p.net?.id}));
    }};
    ws.on('message',raw=>{
      const msg=JSON.parse(raw);
      assert.ok(!/fixture-|owner|google|token|email|\/access|ticket|pilot\//i.test(raw.toString()));
      if(msg.type==='squad')p.net=msg;
      else if(msg.type==='frame'){p.frames++;p.game=require('../arcade/frames.js').unpack(msg.game);}
    });
    // Drain a denied upgrade before closing so Windows doesn't reset the
    // workerd socket. A transport failure must never count as a rejection.
    ws.on('unexpected-response',(_req,res)=>{
      res.once('end',()=>{p.rejected=res.statusCode;});res.resume();
    });
    ws.on('close',c=>p.closed=c);ws.on('error',()=>{});
    await until(()=>p.net||p.closed||p.rejected,'socket admit');
    if(!p.rejected)sockets.push(p);
    return p;
  }
  try{
    ok((await request('pin',{create:true},'https://invalid.example')).status===403,'only approved web origins');
    ok((await request('unknown',{create:true})).status===401,'unknown account refused');
    for(const name of ['stale','disabled','pretender'])ok((await request(name,{create:true})).status===403,name+' enrollment refused');
    ok((await request('pin',{create:true,team:1})).status===400,'caller cannot select a server identity');
    const first=await grant('pin'),key=first.key;
    const room=[await connect(first)];
    ok(room[0].net?.seat===0&&room[0].net.captain===0,'pinned instructor admitted as captain');
    ok((await connect(first)).rejected===403,'reusing a ticket returns 403');
    const edited=key.slice(0,-1)+(key.endsWith('e')?'0':'e');
    ok((await request(ids[1],{key:edited})).status===403,'edited room link fails before joining');
    ok((await request(ids[1],{key:key.slice(0,32)+'00000000'+key.slice(40)})).status===403,'expired invitation refused');
    ok((await connect(await grant('pin',key))).closed===4009,'one seat per Google account');
    for(let i=1;i<6;i++)room.push(await connect(await grant(ids[i],key)));
    ok((await connect(await grant(ids[6],key))).closed===4006,'seventh player rejected');
    const all=f=>room.every(f);
    await until(()=>all(p=>p.net.crew.length===6),'six rosters');
    ok(all(p=>p.net.crew.filter(a=>a.team===0).length===3),'six clients see balanced teams and only callsigns');
    room[1].send('settings',{area:2});room[0].send('start');room[4].send('ready',{plane:6,paint:0,kit:[4,4,3],ready:true});
    await wait(110);
    ok(all(p=>p.net.phase==='lobby'&&p.net.area===0&&!p.net.crew[4].ready),'noncaptain arena, early launch and overweight load rejected');
    room[0].send('settings',{area:1});room[1].send('formation',{form:2});room[4].send('switch');
    await until(()=>room[3].net.crew[4].swap,'request swap');
    room[3].send('switch');
    await until(()=>all(p=>p.net.area===1&&p.net.forms[1]===2&&p.net.crew[4].team===1),'swap complete');
    ok(all(p=>p.net.crew[3].team===0),'consensual side swap with full teams');
    room.forEach((p,i)=>p.send('ready',{ready:true,size:3,kind:'quick',area:1,team:p.net.crew[i].team,formation:p.net.forms[p.net.crew[i].team],plane:i%2,paint:i%2,kit:i%2?[4,1,1]:[2,3,1]}));
    await until(()=>all(p=>p.net.canStart),'six ready');
    room[5].send('start');await wait(60);
    ok(all(p=>p.net.phase==='lobby'),'only host launches');
    room[0].send('start');await until(()=>all(p=>p.net.phase==='flight'&&p.game?.tick>0),'match');
    ok(all(p=>p.game.pilots.length===6&&p.game.pilots[5].missiles===6&&p.game.area===1),'shared match with six human aircraft and chosen kits');
    const input={x:.65,y:.23,boost:true,brake:false,lock:false,roll:1,fire:true,flare:true,digital:false};
    room[5].send('controls',{seq:1,input,score:999,health:1});
    await until(()=>all(p=>p.game.pilots[5].flareCount===4),'flight control');
    ok(all(p=>p.game.pilots[5].ammo<240&&p.game.pilots[5].spin>0&&p.game.points.join()==='0,0'),'six views agree on control, server ignores a submitted score');
    const old=room[5].game.tick;
    room[5].ws.close();await until(()=>!room[0].net.crew[5].here,'lost pilot');
    await wait(380);ok(room[0].game.tick>old+8&&!room[0].game.pilots[5].boost,'a lost connection releases controls and play continues');
    room[5]=await connect(await grant(ids[5],key));
    await until(()=>room[5].game?.tick>old,'rejoin');
    ok(room[5].net.seat===5&&room[5].game.pilots[5].flareCount===4,'reconnect preserves seat, progress and countdown');
    ok((await connect(await grant(ids[6],key))).closed===4001,'no new players after start');
    if(lease){
      const expiration=parseInt(key.slice(32,40),16)*1000;
      assert(expiration-Date.now()<15500);
      while(Date.now()<expiration+90){
        for(const p of room)p.send('ping');
        await wait(650);
      }
      ok(all(p=>p.net.phase==='flight'&&p.game?.tick>450),'live play survives the admission deadline');
      ok((await request(ids[6],{key})).status===403,'an unused account cannot join with the expired link');
      ok((await request(ids[5],{key})).status===403,'the active seat cannot be cloned past admission');
      const last=room[5].game.tick;
      room[5].ws.close();await until(()=>!room[0].net.crew[5].here,'late disconnect');
      ok((await request(ids[6],{key})).status===403,'an unused account cannot take over a vacant seat');
      room[5]=await connect(await grant(ids[5],key));
      await until(()=>room[5].game?.tick>last,'late rejoin');
      ok(room[5].net.seat===5&&room[5].game.pilots.length===6,'late rejoin restores only the original pilot in the active game');
    }
    for(const p of room.filter(p=>p.net.crew[p.net.seat].team===1))p.send('leave');
    await until(()=>room[0].net.phase==='result','forfeit');
    ok(room[0].game.ended&&room[0].game.winner===0&&room[0].game.reason==='abandon','a side leaving together ends the match');
    console.log(n+' private squad workerd checks passed');
  }finally{
    // Let every close handshake finish before tearing down the local runtime.
    try{
      for(const p of sockets)if(p.ws.readyState<2)p.ws.close();
      await until(()=>sockets.every(p=>p.ws.readyState===WebSocket.CLOSED),'socket shutdown');
    }finally{await mf.dispose();}
  }
}
module.exports={enrollment};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
