'use strict';
// Synthetic two-browser lab. Bind only loopback, serve a narrow set of
// in-memory assets, and never mount the checkout or a real identity provider.
const http=require('node:http');
const {WebSocketServer}=require('ws');
const {Room}=require('../multiplayer/room.cjs');
const {assets,practiceRound}=require('../multiplayer/preview.cjs');
const HOST='127.0.0.1';

async function start({port=41960}={}) {
  const servers=[],origins=[],files=[],tables=new Map();
  const ws=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
  let timer,heartbeat;
  function tableFor(key) {
    if(tables.has(key))return tables.get(key);
    if(tables.size>=12){
      // A presentation can open many different decks in a few minutes.
      // Reclaim only an unused room, oldest first. Preserve both seats
      // during the reconnect window, plus any pending practice round.
      let old=null,earliest=Infinity;
      for(const [name,t] of tables){
        if(t.seats.some(Boolean)||t.room.phase!=='idle'||t.rounds.hasRound)continue;
        if(t.room.lastActivity<earliest){earliest=t.room.lastActivity;old=name;}
      }
      if(old===null)return null;
      tables.delete(old);
    }
    const seats=[null,null];
    const send=(id,msg)=>{
      const c=seats[id];
      if(!c||c.readyState!==1||c.bufferedAmount>65536&&msg.type==='frame'&&!msg.ended)return;
      if(c.bufferedAmount>262144){c.terminate();return;}
      c.send(JSON.stringify(msg));
    };
    const table={seats,room:new Room(send),rounds:practiceRound(send)};
    tables.set(key,table);
    return table;
  }
  function connect(c,id,key) {
    const table=tableFor(key);
    if(!table||table.seats[id]){c.close(4009,'occupied');return;}
    const {room,rounds,seats}=table;
    seats[id]=c;
    c.on('error',()=>c.terminate());
    c.alive=true;
    c.on('pong',()=>{c.alive=true;});
    let epoch=performance.now(),packets=0;
    c.on('message',(raw,binary)=>{
      const now=performance.now();
      if(now-epoch>=1000){epoch=now;packets=0;}
      if(++packets>100||binary){c.close(1008);return;}
      let msg;
      try{msg=JSON.parse(raw);}catch(_){c.close(1007);return;}
      if(msg?.type==='practice')rounds.handle(id,msg);
      else room.handle(id,msg,now);
    });
    c.on('close',()=>{
      if(seats[id]!==c)return;
      seats[id]=null;
      room.detach(id,performance.now());
    });
    room.advance(epoch);
    room.attach(id,epoch);
    rounds.refresh(id);
  }
  function create(n) {
    const valid=req=>req.headers.host===origins[n]?.slice(7);
    const server=http.createServer((req,res)=>{
      const path=req.url.split('?')[0];
      const asset=files[n]?.get(path==='/'?'/index.html':path);
      if(!valid(req)||!asset||!['GET','HEAD'].includes(req.method)){
        res.writeHead(404);res.end();return;
      }
      res.writeHead(200,{'Content-Type':asset.type,'Cache-Control':'no-store',
        'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
        'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()',
        'Content-Security-Policy':[
          "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:", "font-src 'self'", "object-src 'none'",
          "base-uri 'none'", "form-action 'none'", "worker-src 'none'",
          "connect-src 'self' blob: "+origins[n].replace('http:','ws:'),
          'frame-src '+(n?"'none'":origins.slice(1).join(' ')),
          'frame-ancestors '+(n?origins[0]:"'none'")
        ].join('; ')});
      res.end(asset.data);
    });
    server.on('upgrade',(req,socket,head)=>{
      const match=/^\/duel\/(main|[a-f0-9]{24})$/.exec(req.url);
      if(n===0||!match||!valid(req)||req.headers.origin!==origins[n]){
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;
      }
      ws.handleUpgrade(req,socket,head,c=>connect(c,n-1,match[1]));
    });
    return server;
  }
  async function close() {
    clearInterval(timer);clearInterval(heartbeat);
    for(const c of ws.clients)c.terminate();
    ws.close();
    await Promise.all(servers.map(server=>new Promise(resolve=>{
      server.close(resolve);server.closeAllConnections();
    })));
  }
  try{
    for(let n=0;n<3;n++){
      const server=create(n);
      servers.push(server);
      await new Promise((resolve,reject)=>{
        server.once('error',reject);
        server.listen(port?port+n:0,HOST,()=>{server.off('error',reject);resolve();});
      });
      origins.push('http://'+HOST+':'+server.address().port);
    }
    for(let n=0;n<3;n++)files.push(assets(n,origins));
  }catch(e){await close();throw e;}
  timer=setInterval(()=>{
    const now=performance.now();
    for(const [key,t] of tables){
      t.room.advance(now);
      if(!t.seats.some(Boolean)&&now-t.room.lastActivity>5*60000)tables.delete(key);
    }
  },10);
  heartbeat=setInterval(()=>{
    for(const c of ws.clients){
      if(c.readyState!==1)continue;
      if(!c.alive)c.terminate();
      else{c.alive=false;c.ping();}
    }
  },5000);
  return {origins,close,tables};
}
if(require.main===module){
  const port=Number(process.argv[2]||41960);
  if(!Number.isInteger(port)||port<1024||port>65533)throw Error('Choose a base port from 1024 to 65533');
  start({port}).then(({origins,close})=>{
    console.log('SHAHAK • synthetic pilots only • loopback • PID '+process.pid);
    console.log('Dual screen   '+origins[0]+'/');
    console.log('Pilot 1       '+origins[1]+'/');
    console.log('Pilot 2       '+origins[2]+'/');
    process.once('SIGINT',close);process.once('SIGTERM',close);
  }).catch(e=>{console.error(e.message);process.exitCode=1;});
}
module.exports={start};
