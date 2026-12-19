// Separate Worker and SQLite namespaces. No access to notebook or push secrets.
// Duels need reciprocal friendship. Private teams use signed links and
// explicit acceptance by each currently enrolled participant. This service
// never has administrator privileges and cannot read a private flight history.
import {verify,PROJECT} from './auth.mjs';
import roomAPI from '../multiplayer/room.cjs';
import squadAPI from '../multiplayer/squad.cjs';
import frames from '../arcade/frames.js';
const {Room,REJOIN}=roomAPI,{Squad,CAPACITY}=squadAPI;
const origins=new Set(['https://tachkir.com','https://yzgershon.github.io','https://sortie-7900c.web.app','https://sortie-7900c.firebaseapp.com']);
const UID=/^[\w-]{1,128}$/, KEY=/^[a-f0-9]{32}$/;
const DAY=86400000, SESSION=480000, TICKET=20000;
const encoder=new TextEncoder();
const hash=async text=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
const fail=status=>Object.assign(Error('Unavailable'),{status});
function reply(origin,status,data) {
  const headers={'Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin'};
  if(origins.has(origin))Object.assign(headers,{
    'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, HEAD',
    'Access-Control-Allow-Headers':'Authorization, Content-Type'
  });
  return new Response(status===204?null:JSON.stringify(data||{error:'Unavailable'}),{status,headers});
}
async function bounded(stream,max) {
  if(!stream)throw fail(400);
  const reader=stream.getReader(),dec=new TextDecoder();
  let text='',size=0;
  const timer=setTimeout(()=>reader.cancel().catch(()=>{}),8000);
  try {
    for(;;) {
      const p=await reader.read();
      if(p.done)break;
      size+=p.value.byteLength;
      if(size>max){reader.cancel().catch(()=>{});throw fail(400);}
      text+=dec.decode(p.value,{stream:true});
    }
    return JSON.parse(text+dec.decode());
  } catch {throw fail(400);} finally {clearTimeout(timer);}
}
// Firestore applies participant(), the fresh-login fence, and the instructor
// pin using the requesting user's ID token. Neither UID comes from a room ID.
// Mask out all asynchronous results and never fetch a card or a roster.
async function authorize(req,env) {
  const auth=req.headers.get('Authorization')||'';
  if(!/^Bearer [\w.-]{20,10000}$/.test(auth))throw fail(401);
  if(Number(req.headers.get('Content-Length'))>512||!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))throw fail(400);
  const data=await bounded(req.body,512);
  if(!data||Object.keys(data).length!==2||typeof data.other!=='string'||!UID.test(data.other)||
     typeof data.key!=='string'||!KEY.test(data.key))throw fail(400);
  const {uid}=await verify(auth.slice(7),env.FIREBASE_API_KEY);
  if(uid===data.other)throw fail(403);
  const name='projects/'+PROJECT+'/databases/(default)/documents/friendLinks/'+uid+'/peers/'+data.other;
  const response=await fetch('https://firestore.googleapis.com/v1/'+name+'?mask.fieldPaths=live&mask.fieldPaths=token',{
    headers:{Authorization:auth},signal:AbortSignal.timeout(8000),redirect:'manual'
  });
  if(!response.ok)throw fail([401,403,404].includes(response.status)?403:503);
  const edge=await bounded(response.body,8192),link=edge?.fields?.token?.stringValue;
  const live=edge?.fields?.live?.mapValue?.fields,from=live?.from?.stringValue;
  const stamp=live?.at?.timestampValue,at=Date.parse(stamp);
  if(edge?.name!==name||!KEY.test(link)||![uid,data.other].includes(from)||live?.action?.stringValue!=='accept'||
     live.key?.stringValue!==data.key||!Number.isFinite(at)||at>Date.now()+5000)throw fail(403);
  const seat=from===uid?0:1;
  const nonce=await hash(JSON.stringify([link,data.key,stamp,from,seat?uid:data.other]));
  const until=Math.floor((at+SESSION)/1000)*1000;
  const code=nonce.slice(0,32)+(until/1000).toString(16).padStart(8,'0');
  const direct=code+await mac(env.DUEL_SIGNING_KEY,'team',code);
  const room=await hash('team/'+direct);
  return {room,seat,until,direct,owner:await hash(room+'/'+uid),pilot:await hash('pilot/'+uid)};
}
async function mac(secret,origin,id,signature) {
  const k=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
  const input=encoder.encode(origin+'|'+id);
  if(signature)return crypto.subtle.verify('HMAC',k,Uint8Array.from(signature.match(/../g),p=>parseInt(p,16)),input);
  return hex(await crypto.subtle.sign('HMAC',k,input));
}
// A team invite carries a server-generated room nonce, absolute expiry and
// signature. Its URL fragment is never sent to Hosting. Each socket still
// needs a fresh Google token, an active enrollment and a one-use pass.
async function teamGrant(req,env) {
  const auth=req.headers.get('Authorization')||'';
  if(!/^Bearer [\w.-]{20,10000}$/.test(auth))throw fail(401);
  if(Number(req.headers.get('Content-Length'))>512||!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))throw fail(400);
  const data=await bounded(req.body,512);
  if(!data||Object.keys(data).length!==1)throw fail(400);
  const create=data.create===true;
  let key=data.key,until;
  if(!create){
    if(typeof key!=='string'||!/^[a-f0-9]{104}$/.test(key))throw fail(400);
    until=parseInt(key.slice(32,40),16)*1000;
    if(until>Date.now()+SESSION||
      !(await mac(env.DUEL_SIGNING_KEY,'team',key.slice(0,40),key.slice(40))))throw fail(403);
  }
  const {uid}=await verify(auth.slice(7),env.FIREBASE_API_KEY);
  // Reuse the access and instructor-pin rules with the caller's credentials.
  // Project just those fields that authorize play, never any journal data.
  async function read(path,fields){
    const name='projects/'+PROJECT+'/databases/(default)/documents/'+path;
    const url='https://firestore.googleapis.com/v1/'+name+'?'+fields.map(v=>'mask.fieldPaths='+v).join('&');
    const res=await fetch(url,{headers:{Authorization:auth},signal:AbortSignal.timeout(8000),redirect:'manual'});
    if(!res.ok)throw fail([401,403,404].includes(res.status)?403:503);
    const doc=await bounded(res.body,2048);
    if(doc?.name!==name||!doc.fields)throw fail(403);
    return doc.fields;
  }
  const acct=await read('access/'+uid,['active','role']);
  const role=acct.role?.stringValue;
  if(acct.active?.booleanValue!==true||!['cadet','instructor'].includes(role))throw fail(403);
  if(role==='instructor'&&(await read('security/instructor',['uid'])).uid?.stringValue!==uid)throw fail(403);
  if(create){
    until=Math.floor((Date.now()+SESSION)/1000)*1000;
    const name=hex(crypto.getRandomValues(new Uint8Array(16)))+(until/1000).toString(16).padStart(8,'0');
    key=name+await mac(env.DUEL_SIGNING_KEY,'team',name);
  }
  const room=await hash('team/'+key);
  return {room,key,until,pilot:await hash('pilot/'+uid),owner:await hash(room+'/'+uid),create};
}
async function gate(env,path,data) {
  const broker=env.PASSES.get(env.PASSES.idFromName('v1'));
  const res=await broker.fetch('https://internal/'+path,{method:'POST',body:JSON.stringify(data)});
  if(!res.ok)throw fail(res.status);
  return res.json();
}
export default {
  async fetch(req,env) {
    const origin=req.headers.get('Origin'),url=new URL(req.url);
    if(!origins.has(origin))return reply(origin,403);
    const team=url.pathname==='/team';
    if(url.search||!['/join','/team','/play'].includes(url.pathname))return reply(origin,404);
    if(req.method==='OPTIONS'&&(team||url.pathname==='/join'))return reply(origin,204);
    if(env.GAME_ENABLED!=='true'||!env.FIREBASE_API_KEY||!env.PASSES||!env.MATCHES||
       !/^[a-f0-9]{64}$/.test(env.DUEL_SIGNING_KEY))return reply(origin,503);
    try {
      if(team||url.pathname==='/join'){
        if(req.method==='HEAD')return reply(origin,204);
        if(req.method!=='POST')return reply(origin,405);
        const grant=team?await teamGrant(req,env):await authorize(req,env);
        if(grant.until<=Date.now()){
          // A long flight can outlast its invitation. Only the already
          // authenticated owner of a temporarily vacant seat in that exact
          // active room may resume. Never renew or redistribute a room link.
          const stub=env.MATCHES.get(env.MATCHES.idFromName(grant.room));
          const check=await stub.fetch('https://internal/resume',{headers:{
            'X-Owner':grant.owner,'X-Until':String(grant.until)}});
          if(!check.ok)throw fail(403);
          grant.resume=true;
        }
        const id=hex(crypto.getRandomValues(new Uint8Array(24)));
        await gate(env,'issue',{...grant,id});
        const sig=await mac(env.DUEL_SIGNING_KEY,origin,id);
        return reply(origin,200,{...(team?{key:grant.key}:{seat:grant.seat}),ticket:id+'.'+sig});
      }
      if(req.method!=='GET'||req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return reply(origin,405);
      const protocols=req.headers.get('Sec-WebSocket-Protocol')||'';
      const parts=/^shahak-v1,\s*([a-f0-9]{48})\.([a-f0-9]{64})$/.exec(protocols);
      if(!parts||!(await mac(env.DUEL_SIGNING_KEY,origin,parts[1],parts[2])))return reply(origin,403);
      const {room,seat,until,owner,create,direct,resume}=await gate(env,'use',{id:parts[1]});
      // Never relay browser headers, a raw UID or a credential to the room.
      const stub=env.MATCHES.get(env.MATCHES.idFromName(room));
      return await stub.fetch('https://internal/play',{headers:{Upgrade:'websocket','Sec-WebSocket-Protocol':'shahak-v1',
        ...(resume?{'X-Resume':'1'}:{}),...(direct?{'X-Seat':String(seat),'X-Duel':direct}:{'X-Create':create?'1':'0'}),'X-Owner':owner,'X-Until':String(until)}});
    } catch(error) {return reply(origin,[400,401,403,409,429].includes(error?.status)?error.status:503);}
  }
};

// Daily ceilings preserve headroom in the account also used for reminders.
// A pass is random, single-use, bound to one browser origin, seat and room.
// Keep only opaque digests and prune unused passes within one bounded map.
export class GamePasses {
  constructor(ctx){this.storage=ctx.storage;}
  async fetch(req) {
    const path=new URL(req.url).pathname,issue=path==='/issue';
    const {id,room,seat,until,pilot,owner,create,direct,cost,resume}=await req.json();
    // Private requests from active rooms debit the same daily capacity as
    // a new two-player room. They never produce a ticket or extend a link.
    if(path==='/span'){
      const allowed=await this.storage.transaction(async tx=>{
        const day=Math.floor(Date.now()/DAY);
        let b=await tx.get('budget');
        if(!b||b.day!==day)b={day,n:0,pilots:{},rooms:{}};
        if(![1,2,3,4].includes(cost)||Object.keys(b.rooms).length+(b.used||0)+cost>90)return false;
        b.used=(b.used||0)+cost;await tx.put('budget',b);return true;
      });
      return Response.json({allowed},{status:allowed?200:429});
    }
    const key=await hash(id);
    const result=await this.storage.transaction(async tx=>{
      const now=Date.now(),day=Math.floor(now/DAY);
      const grants=await tx.get('grants')||{};
      for(const k of Object.keys(grants))if(grants[k].expires<=now)delete grants[k];
      if(!issue){
        const grant=grants[key];
        if(!grant)return {status:403};
        delete grants[key];
        await tx.put('grants',grants);
        return {data:grant};
      }
      let count=await tx.get('budget');
      if(!count||count.day!==day)count={day,n:0,pilots:{},rooms:{}};
      if(count.n>=1800||(count.pilots[pilot]||0)>=100||Object.keys(grants).length>=100||
          (!count.rooms[room]&&Object.keys(count.rooms).length+(count.used||0)>=90)||
          (count.rooms[room]||0)>=22)return {status:429};
      count.n++;
      count.pilots[pilot]=(count.pilots[pilot]||0)+1;
      count.rooms[room]=(count.rooms[room]||0)+1;
      grants[key]={room,owner,...(direct?{direct,seat}:{create}),until,resume,expires:resume?now+TICKET:Math.min(now+TICKET,until)};
      await tx.put({budget:count,grants});
      return {data:{issued:true}};
    });
    return Response.json(result.data||{},{status:result.status||200});
  }
}

// The runner accepts a connection only via its private binding. A room lives
// for one accepted invitation. The only persistent record is a short-lived
// start marker, so an eviction cannot silently restart a half-played game.
export class Airspace {
  constructor(ctx,env) {
    this.ctx=ctx;this.env=env;this.reserved=1;
    this.players=[null,null];this.received=[0,0];
    this.deliver=(seat,m)=>{
      const player=this.players[seat];
      if(!player)return;
      if(m.type==='squad'&&this.direct&&seat<2&&m.size>1)m={...m,invite:this.direct};
      if(m.type==='state'&&!this.begun)m={...m,phase:'arrival'};
      if(m.type==='state'&&m.phase==='result')m={...m,lastRound:!this.canRematch()};
      if(player.socket.readyState!==1)return;
      if(this.team&&m.type==='frame'){
        // A room broadcasts the exact same immutable snapshot to all seats.
        // Build the compact payload once, including for the six-player case.
        if(this.lastPacket!==m){
          this.lastPacket=m;
          this.wire=JSON.stringify({...m,game:frames.pack(m.game)});
        }
        player.socket.send(this.wire);
      }else player.socket.send(JSON.stringify(m));
    };
    this.room=new Room(this.deliver);
    this.ctx.blockConcurrencyWhile(async()=>{this.closed=!!(await this.ctx.storage.get('joined'));});
  }
  canRematch(){
    return this.until-Date.now()>155000 && this.received.every(n=>n<4100);
  }
  drop(player,code,leave=false) {
    if(this.players[player.seat]!==player)return;
    this.players[player.seat]=null;
    try{player.socket.close(code||1000,'');}catch{}
    if(!this.closed)this.room.detach(player.seat,Date.now(),leave);
  }
  finish(code) {
    if(this.closed)return;
    this.closed=true;clearInterval(this.timer);
    for(const p of this.players)if(p)this.drop(p,code);
    this.room.idle();
  }
  async alarm() {
    this.finish(4001);
    await this.ctx.storage.deleteAll();
  }
  // Admission expires independently of ongoing play. A busy room renews
  // its allocation out of the existing daily pool, without awarding a draw
  // or silently accepting any new participants after the invitation expires.
  async reserve(extend,cost){
    if(this.allocating||this.closed)return;
    this.allocating=true;
    try{
      await gate(this.env,'span',{cost});
      if(this.closed)return;
      if(extend){
        this.until=Date.now()+SESSION;
        this.room.deadline=this.until;this.received.fill(0);
        this.reserved=cost;
        await this.ctx.storage.setAlarm(this.until+30000);
      }else this.reserved+=cost;
    }catch{this.finish(4004);}
    finally{this.allocating=false;}
  }
  upgrade(now){
    if(this.team||!this.begun||this.room.phase!=='hangar'||this.room.ready.some(p=>p!=null)||
       !this.players.every(p=>p?.modern))return;
    const owners=this.players.map(p=>p.owner);
    this.team=true;
    while(this.players.length<CAPACITY){this.players.push(null);this.received.push(0);}
    this.room=new Squad(this.deliver,now,this.until,crypto.getRandomValues(new Uint32Array(1))[0]>>>1,true);
    this.room.bindPair(owners,now);
  }
  tick(){
    const now=Date.now();
    if(this.team&&!this.allocating){
      const cost=Math.max(1,Math.ceil(this.players.filter(Boolean).length/2));
      const extend=this.room.phase==='flight'&&(this.until-now<25000||this.received.some(n=>n>=6800));
      if(extend||cost>this.reserved)this.reserve(extend,extend?cost:cost-this.reserved);
    }
    if(now>=this.until||(!this.begun&&now>=this.arrival)){this.finish(4001);return;}
    for(const p of this.players)if(p&&now-p.last>10500)this.drop(p,4003);
    if(this.begun){
      if(this.room.phase==='hangar')this.room.until=Math.min(this.room.until,this.until-110000);
      this.room.advance(now);
      if(this.room.phase==='idle')this.finish(1000);
    }
  }
  receive(player,str) {
    const {seat}=player;
    if(this.closed||this.players[seat]!==player)return;
    const now=Date.now();
    if(now>=this.until){this.finish(4001);return;}
    if(typeof str!=='string'||str.length>512){this.drop(player,4002);return;}
    if(++this.received[seat]>7200){this.finish(4004);return;}
    player.credit=Math.min(80,player.credit+(now-player.last)*.045)-1;
    player.last=now;
    if(player.credit<0){this.drop(player,4002);return;}
    let msg;
    try{msg=JSON.parse(str);}catch{this.drop(player,4002);return;}
    if(msg?.type==='ping'){player.socket.send('{"type":"pong"}');return;}
    if(!this.team&&msg?.type==='teamClient'){
      player.modern=true;this.upgrade(now);return;
    }
    if(this.team){
      if(msg?.type==='leave'&&msg.id===this.room.id){this.drop(player,1000,true);return;}
      this.room.handle(seat,msg,now);return;
    }
    if(!this.begun||!['ready','controls','leave','neutral','again'].includes(msg?.type))return;
    if(msg.type==='again'&&!this.canRematch()){this.room.publish(now);return;}
    if(msg.type==='controls'&&(typeof msg.input!=='object'||msg.input===null))return;
    this.room.handle(seat,msg,now);
    if(this.room.phase==='idle')this.finish(1000);
  }
  canResume(owner,until){
    const now=Date.now();
    if(this.closed||!this.team||this.room.phase!=='flight'||this.until<=now||this.admission!==until)return false;
    return this.room.members().some(p=>p.owner===owner&&!p.here&&!p.gone&&p.lost!=null&&now-p.lost<REJOIN);
  }
  async fetch(req) {
    const direct=req.headers.get('X-Duel'),owner=req.headers.get('X-Owner'),create=req.headers.get('X-Create')==='1';
    let seat=Number(req.headers.get('X-Seat')),until=Number(req.headers.get('X-Until'));
    if(req.url==='https://internal/resume')return new Response(null,{status:this.canResume(owner,until)?204:403});
    const resume=req.headers.get('X-Resume')==='1';
    if(!/^[a-f0-9]{64}$/.test(owner)||direct&&(!/^[a-f0-9]{104}$/.test(direct)||!req.headers.has('X-Seat')||![0,1].includes(seat))||
       !Number.isSafeInteger(until)||(resume?!this.canResume(owner,until):until<=Date.now())||
       req.headers.get('Upgrade')!=='websocket')return new Response(null,{status:403});
    const pair=new WebSocketPair(),client=pair[0],socket=pair[1];
    socket.accept();
    const response=new Response(null,{status:101,headers:{'Sec-WebSocket-Protocol':'shahak-v1'},webSocket:client});
    if(this.closed||(!this.until&&until-Date.now()<140000)){socket.close(4001,'');return response;}
    if(!direct||this.team){
      const now=Date.now();
      if(!this.until&&create){
        this.team=this.begun=true;
        this.players=Array(CAPACITY).fill(null);this.received=Array(CAPACITY).fill(0);
        this.room=new Squad(this.deliver,now,until,crypto.getRandomValues(new Uint32Array(1))[0]>>>1);
      }
      if(!this.team||this.admission&&this.admission!==until){socket.close(4001,'');return response;}
      seat=this.room.admit(owner,create,now);
      if(seat<0){socket.close(4000-seat,'');return response;}
    }else this.direct=direct;
    if(this.players[seat]){socket.close(4009,'');return response;}
    if(!this.until){
      this.until=this.admission=until;
      this.arrival=Date.now()+75000;
      await this.ctx.blockConcurrencyWhile(async()=>{
        await this.ctx.storage.put('joined',true);
        await this.ctx.storage.setAlarm(until+30000);
      });
      this.timer=setInterval(()=>this.tick(),16);
    }
    const player={socket,seat,owner,last:Date.now(),credit:80};
    this.players[seat]=player;
    socket.addEventListener('message',event=>this.receive(player,event.data));
    socket.addEventListener('close',()=>this.drop(player));
    socket.addEventListener('error',()=>this.drop(player,4003));
    const now=Date.now();
    this.room.attach(seat,now);
    if(!this.team&&!this.begun&&this.players.every(Boolean)){
      this.begun=true;
      this.room.begin(now);this.room.publish(now);
    }
    return response;
  }
}
