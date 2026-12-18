// Actual Cloudflare runtime, only synthetic identities and fixture responses.
'use strict';
const {Miniflare}=require('../worker/node_modules/miniflare');
const esbuild=require('../worker/node_modules/esbuild');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const WebSocket=require('ws');
const dir=path.resolve(__dirname,'../worker');
const cfg=JSON.parse(fs.readFileSync(path.join(dir,'shahak.jsonc')));
const json=(obj,status=200)=>Response.json(obj,{status});
const now=Math.floor(Date.now()/1000);
const origin='https://tachkir.com',legacy='https://yzgershon.github.io';
const key='d'.repeat(32),otherKey='9'.repeat(32);
const token=uid=>[{alg:'RS256',kid:'test'},{sub:uid,aud:'sortie-7900c',iss:'https://securetoken.google.com/sortie-7900c',
  auth_time:now-200,exp:now+3600,iat:now-100,email_verified:true,firebase:{sign_in_provider:'google.com'}},'test']
  .map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
function accepted(from,code=key,action='accept',age=1) {
  return {token:{stringValue:'7'.repeat(32)},live:{mapValue:{fields:{
    from:{stringValue:from},key:{stringValue:code},action:{stringValue:action},at:{timestampValue:new Date(1000*(now-age)).toISOString()}
  }}}};
}
async function fixture({outbound,extraOrigins=[],enabled=true,sourceTransform=s=>s}={}) {
  const script=sourceTransform(fs.readFileSync(path.join(dir,'shahak.mjs'),'utf8').replace(
    "const origins=new Set([","const origins=new Set(["+extraOrigins.map(o=>JSON.stringify(o)+',').join('')));
  const result=await esbuild.build({stdin:{contents:script,resolveDir:dir},bundle:true,write:false,format:'esm',platform:'browser',external:['node:buffer']});
  const mf=new Miniflare({modules:true,script:result.outputFiles[0].text,compatibilityDate:cfg.compatibility_date,
    compatibilityFlags:cfg.compatibility_flags,bindings:{GAME_ENABLED:String(enabled),FIREBASE_API_KEY:'fixture',
      DUEL_SIGNING_KEY:crypto.randomBytes(32).toString('hex')},
    durableObjects:Object.fromEntries(cfg.durable_objects.bindings.map(b=>[b.name,{className:b.class_name,useSQLite:true}])),
    outboundService:outbound});
  const url=(await mf.ready).origin;
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
  return {mf,url};
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,timeout=8000){
  const end=Date.now()+timeout;
  while(Date.now()<end){if(fn())return;await delay(25);}
  throw Error('Timeout waiting for '+label);
}
async function run(){
  let n=0,mode='',calls=0;
  const pass=(text,v=true)=>{assert.ok(v,text);console.log(++n,text);};
  const byToken=new Map(['first','second','third','fourth','unlinked'].map(uid=>[token(uid),uid]));
  const outbound=async req=>{
    const url=new URL(req.url);calls++;
    if(url.hostname==='identitytoolkit.googleapis.com'){
      assert.equal(url.pathname,'/v1/accounts:lookup');
      const id=byToken.get((await req.json()).idToken);
      if(!id||mode==='auth-denied')return json({},400);
      return json({users:[{localId:id,emailVerified:true,validSince:String(mode==='revoked'?now:now-500),
        disabled:mode==='disabled',providerUserInfo:[{providerId:'google.com'}]}]});
    }
    assert.equal(url.hostname,'firestore.googleapis.com');
    const id=byToken.get(req.headers.get('Authorization')?.slice(7));
    assert.ok(id);assert.equal(req.method,'GET');
    assert.deepEqual(url.searchParams.getAll('mask.fieldPaths'),['live','token']);
    const name=url.pathname.slice(4);
    const start='projects/sortie-7900c/databases/(default)/documents/friendLinks/'+id+'/peers/';
    assert.ok(name.startsWith(start));
    const peer=name.slice(start.length);
    if(mode==='missing'||id==='unlinked')return json({},404);
    if(mode==='forbidden')return json({},403);
    if(!['first:second','second:first','third:fourth','fourth:third'].includes(id+':'+peer))return json({},403);
    const from=['first','second'].includes(id)?'first':'third';
    const fields=accepted(from,key,mode==='pending'?'offer':'accept',mode==='expired'?550:1);
    return json({name:mode==='mismatch'?name+'x':name,fields});
  };
  const {mf,url}=await fixture({outbound});
  const sockets=[];
  try {
    const post=(me='first',other='second',opts={})=>fetch(url+(opts.path||'/join'),{method:opts.method||'POST',
      headers:{Origin:opts.origin||origin,Authorization:'Bearer '+(opts.token||token(me)),'Content-Type':'application/json'},
      body:opts.method?undefined:JSON.stringify(opts.data||{other,key})});
    const ticket=async (me='first',other='second',base=origin)=>{
      const r=await post(me,other,{origin:base});
      assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
      const grant=await r.json();
      assert.deepEqual(Object.keys(grant).sort(),['seat','ticket']);
      assert.match(grant.ticket,/^[0-9a-f]{48}\.[0-9a-f]{64}$/);
      return grant;
    };
    const connect=(t,at=origin)=>new Promise((resolve,reject)=>{
      const w=new WebSocket(url.replace('http:','ws:')+'/play',['shahak-v1',t.ticket],{origin:at});
      const p={w,seat:t.seat,frames:[],state:{},closed:null,send(type,extra={}){
        w.send(JSON.stringify({type,id:p.state.id,...extra}));
      }};
      sockets.push(p);
      w.on('message',raw=>{
        const m=JSON.parse(raw);
        assert.ok(!/ticket|authorization|friendLinks|first|second|@example/.test(String(raw)));
        if(m.type==='state')p.state=m;
        if(m.type==='frame')p.frames.push(m);
      });
      w.on('close',code=>{p.closed=code;});
      w.on('unexpected-response',(req,res)=>{res.resume();res.once('end',()=>resolve({rejected:res.statusCode}));});
      w.on('error',reject);
      w.once('open',()=>resolve(p));
    });
    assert.equal((await post(null,null,{method:'HEAD'})).status,204);
    const cors=await post(null,null,{method:'OPTIONS',origin:legacy});
    pass('exact legacy preflight, availability does not read Firebase',cors.status===204&&cors.headers.get('access-control-allow-origin')===legacy&&calls===0);
    const denied=await post('first','second',{origin:'https://unknown.test'});
    pass('unknown origin denied',denied.status===403&&!denied.headers.get('access-control-allow-origin'));
    pass('no query credentials',(await post(null,null,{path:'/join?uid=wrong'})).status===404);
    pass('wrong method denied',(await post(null,null,{method:'GET'})).status===405);
    pass('malformed tokens do not contact Google',(await post('first','second',{token:'bad'})).status===401&&!calls);
    for(const other of ['../other','bad?path',null]){
      pass('invalid peer rejected',(await post('first',other)).status===400);
    }
    pass('arbitrary fields refused',(await post(null,null,{data:{key,other:'second',note:'private'}})).status===400);
    pass('bounded body',(await post(null,null,{data:{key,other:'b'.repeat(900)}})).status===400&&!calls);
    for(mode of ['auth-denied','disabled','revoked','pending','expired','forbidden','missing','mismatch']){
      const status=(await post()).status;
      pass(mode+' blocked',status===401||status===403);
    }
    mode='';
    pass('no joining self',(await post('first','first')).status===403);
    pass('no joining strangers',(await post('unlinked','second')).status===403);
    pass('must match invitation key',(await post('first','second',{data:{key:otherKey,other:'second'}})).status===403);
    const [grant,second]=await Promise.all([ticket(),ticket('second','first',legacy)]);
    pass('seat is server assigned',grant.seat===0&&second.seat===1);
    pass('bound to exact origin',(await connect(grant,legacy)).rejected===403);
    pass('tampered grant refused',(await connect({ticket:grant.ticket.slice(0,49)+'a'.repeat(64)})).rejected===403);
    const a=await connect(grant);
    assert.ok(a.w,'first connection failed: '+a.rejected);
    await until(()=>a.state.phase==='arrival','arrival');
    pass('one player waits',a.w.protocol==='shahak-v1'&&!a.frames.length);
    pass('no reuse of a spent ticket',(await connect(grant)).rejected===403);
    const shadow=await connect(await ticket());
    await until(()=>shadow.closed,'duplicate seat denied');pass('cannot evict active pilot',shadow.closed===4009&&!a.closed);
    const b=await connect(second,legacy);
    const x=await connect(await ticket('third','fourth'));
    await until(()=>a.state.phase==='hangar'&&b.state.phase==='hangar'&&x.state.phase==='arrival','hangar');
    pass('isolated pair channels, including identical invitation keys',a.state.id===b.state.id&&a.state.id&&!x.state.id);
    a.send('ready',{plane:8});b.send('ready',{plane:2});
    await until(()=>b.state.ready[1]===2,'one ready');
    pass('requires valid aircraft and mutual consent',a.state.phase==='hangar'&&b.state.ready[0]===null);
    a.send('ready',{plane:0});
    await until(()=>a.state.phase==='flight'&&a.frames.length>8&&b.frames.length>8,'shared takeoff');
    pass('same aircraft, ticks and start',a.frames.at(-1).pilots[1].plane===2&&a.frames[1].tick===b.frames[1].tick);
    a.send('score',{score:9});a.send('controls',{seq:1,input:{...require('../multiplayer/room.cjs').neutral(),fire:true}});
    await until(()=>b.frames.at(-1).pilots[0].ammo<300,'authoritative gun');
    pass('controls propagate, client scores never enter simulation',a.frames.at(-1).pilots.every(v=>v.kills===0)&&x.frames.length===0);
    b.w.close();await until(()=>a.state.waiting,'paused');
    const tick=a.frames.at(-1).tick;await delay(280);
    pass('one disconnect freezes gameplay',a.frames.at(-1).tick===tick);
    const rejoined=await connect(await ticket('second','first',legacy),legacy);
    await until(()=>rejoined.frames.at(-1)?.tick>tick+4&&!a.state.waiting,'rejoin');
    pass('authenticated reconnect retains score and match',a.state.id===rejoined.state.id);
    rejoined.send('leave');
    await until(()=>a.state.phase==='result'&&a.frames.at(-1).ended,'winner');
    pass('forfeit declares correct winner',a.frames.at(-1).winner===0&&a.frames.at(-1).reason==='left');
    a.send('leave');await until(()=>a.closed&&rejoined.closed,'shutdown');
    pass('terminal room rejects stale admission',(await (async()=>{const stale=await connect(await ticket());await until(()=>stale.closed,'retired room');return stale.closed;})())===4001);
    x.w.send('x'.repeat(513));
    await until(()=>x.closed,'payload cap');
    pass('oversized control rejected',x.closed===4002);
    pass('room entry cap protects service',(await Promise.all(Array.from({length:21},()=>post()))).some(r=>r.status===429));
    console.log(n+' game service checks passed with real workerd and synthetic identity responses');
  } finally {
    for(const p of sockets)if(p.w.readyState<2)p.w.close();
    await mf.dispose();
  }
}
module.exports={fixture,token,accepted};
if(require.main===module)run().catch(err=>{console.error(err);process.exitCode=1;});
