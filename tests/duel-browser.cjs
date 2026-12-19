'use strict';
const assert=require('node:assert/strict');
const {browser}=require('./support.cjs'),{start}=require('../tools/duel-preview.cjs');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let count=0;
const check=(label,v)=>{assert.ok(v,label);console.log(++count,label);};
async function until(ok,label,timeout=12000){
  const end=Date.now()+timeout;
  while(Date.now()<end){if(ok())return;await wait(35);}
  throw Error('Timed out waiting for '+label);
}
const selector=async(b,sel,timeout=8000)=>b.until('!!document.querySelector('+JSON.stringify(sel)+')',timeout);
const click=async(b,sel)=>{await selector(b,sel);await b.click(sel);};
const key=(b,code,down)=>b.send('Input.dispatchKeyEvent',{code,key:code,type:down?'keyDown':'keyUp'});
async function center(b,sel){
  return b.ev('(()=>{const r=document.querySelector('+JSON.stringify(sel)+').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,id:1}})()');
}
async function touch(b,sel,down){
  const p=down?[await center(b,sel)]:[];
  await b.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',touchPoints:p});
}
async function run(){
  const server=await start({port:0}),bs=[],opening=[];
  const [deck,source,dest]=server.origins;
  try{
    check('all three preview addresses stay on loopback',server.origins.every(o=>/^http:\/\/127\.0\.0\.1:\d+$/.test(o)));
    const html=await fetch(source);
    const policy=html.headers.get('content-security-policy')||'';
    check('no external service or worker is enabled',!((await html.text()).includes('https://'))&&policy.includes("worker-src 'none'")&&policy.includes('frame-ancestors '+deck));
    const blocked=await Promise.all(['/sw.js','/package.json','/firestore.rules','/multiplayer/room.cjs'].map(name=>fetch(source+name)));
    check('files outside the asset whitelist stay unavailable',blocked.every(r=>r.status===404));
    check('no external roster or Firebase SDK in either client',(await (await fetch(source+'/js/auth-config.js')).text()).includes('allow:[]')&&
      (await (await fetch(dest+'/js/firebase-adapter.js')).text()).length<100);
    // Independent Chrome processes and profiles. Real game sockets and clock.
    const graphics=process.env.SHAHAK_WEBGL,gpu=graphics==='1';
    const [a,b]=await Promise.all([source,dest].map(async(url,n)=>{
      const p=await browser({canvas:!graphics,gpu});bs.push(p);
      if(gpu)await p.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
      if(!n)await p.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
      await p.send('Page.navigate',{url});
      await selector(p,'[data-friend=inviteLive]');
      return p;
    }));
    const pair=server.tables.get('main'),r=pair.room;
    const both=fn=>Promise.all([a,b].map(fn));
    const phase=p=>both(u=>selector(u,'.ak[data-phase="'+p+'"]'));
    const menu=()=>both(u=>selector(u,'[data-friend=inviteLive]'));
    const shot=async(p,n)=>{if(process.env.SHAHAK_SHOTS)await p.shot('ak-proof-'+n);};
    check('two separate signed-out synthetic clients',r.online.every(Boolean));
    await click(b,'[data-friend=back]');await click(b,'.friends__close');
    await click(a,'[data-friend=inviteLive]');
    await selector(b,'[data-topact=friends].has-incoming');await click(b,'[data-topact=friends]');
    await click(b,'[data-friend=pilot0]');await selector(b,'[data-friend=acceptLive]');
    check('incoming alert on Home opens the specific live invitation',r.phase==='offer'&&r.from===0&&!(await b.ev('Arena.active()')));
    await click(b,'[data-friend=leaveLive]');await menu();
    check('decline returns both pilots to the friend card',r.phase==='idle'&&r.notice==='declined');
    await click(a,'[data-friend=inviteLive]');await click(b,'[data-friend=acceptLive]');await phase('hangar');
    const renderers=await both(u=>u.ev("document.querySelector('.ak').dataset.renderer"));
    check('both pilot views initialized the expected renderer',renderers.every(v=>gpu?v==='webgl':v==='canvas'));
    if(graphics){
      const drivers=await both(u=>u.ev(`(()=>{
        const context=document.querySelector('.ak').dataset.renderer==='webgl'?
          document.querySelector('.ak-world'):document.createElement('canvas');
        const gl=context.getContext('webgl');
        const details=gl?.getExtension('WEBGL_debug_renderer_info');
        const driver=details?gl.getParameter(details.UNMASKED_RENDERER_WEBGL):'unspecified';
        if(!context.isConnected)gl?.getExtension('WEBGL_lose_context')?.loseContext();
        return driver;
      })()`));
      console.log('Local Chrome WebGL',drivers);
    }
    await click(a,'[data-ak=prev]');await click(a,'[data-ak=next]');await click(b,'[data-ak=next]');
    await click(b,'[data-ak=start]');await selector(a,'.ak-lobby-status .ready');
    check('opponent ready without forced start',r.ready[1]===1&&r.phase==='hangar'&&await b.ev('document.querySelector("[data-ak=bay]").disabled&&!document.querySelector("[data-ak=next]")'));
    await click(a,'[data-ak=start]');await phase('count');
    const first=r.id;
    // Track the authoritative snapshots, including transient damage. On a
    // slow machine the browser may acknowledge a touch after a new pass has
    // already restored both jets to full health.
    const original=r.send;
    let firing=null,hit=null,point=null;
    r.send=(id,m)=>{
      if(id===0&&m.id===first&&m.type==='frame'){
        const [pilot,target]=m.pilots;
        if(firing===null&&pilot.ammo<300)firing=m.tick;
        if(hit===null&&target.health<100)hit=m.tick;
        if(point===null&&pilot.kills>0)point=m.tick;
        if(m.tick%60<2&&opening.length<15)opening.push({tick:m.tick,ammo:pilot.ammo,health:target.health,kills:pilot.kills});
      }
      original(id,m);
    };
    // Hold the trigger during the countdown so the first pass starts with
    // a known input even when two software renderers saturate the machine.
    await touch(a,'[data-hold=fire]',true);
    await shot(a,'count');await phase('flight');
    check('shared start and two selected aircraft',r.phase==='flight'&&r.match.planes.join()==='0,1'&&r.match.sides.length===2);
    await until(()=>hit!==null,'first impact');
    await shot(b,'hit');
    await until(()=>point!==null,'first point');
    r.send=original;
    console.log('Opening ticks',JSON.stringify({firing,hit,point}));
    check('the first trigger was followed by actual damage before the kill',firing!==null&&firing<hit&&hit<point);
    await touch(a,'[data-hold=fire]',false);
    check('real touch control damages the aircraft in the other browser',r.match.score.join()==='1,0');
    await click(a,'[data-ak=pause]');await selector(a,'.ak[data-phase=quit]');
    const before=r.match.tick;
    await wait(250);await click(a,'[data-ak=keep]');await phase('flight');
    check('exit prompt keeps the shared clock running',r.match.tick>before);
    pair.seats[1].close(4000,'test reconnect');
    await until(()=>r.lostAt!=null,'dropped connection');
    const frozen=r.match.tick;
    await selector(a,'.ak[data-phase=lost]');
    check('a dropped socket stops the simulation',r.match.tick===frozen);
    await phase('flight');
    await until(()=>r.match.tick>frozen,'restored controls');
    check('automatic reconnect keeps identity, match and points',r.id===first&&r.online.every(Boolean)&&r.match.score.join()==='1,0');
    await b.send('Page.reload',{ignoreCache:true});await selector(b,'.ak[data-phase=flight]',12000);
    await phase('flight');
    check('a full tab reload rejoins without another invitation',r.id===first&&r.match.score[0]===1&&r.match.planes[1]===1);
    await key(b,'ArrowDown',true);
    await until(()=>r.pad[1].y<0,'second pilot steering');
    // With unrestricted pitch, full deflection loops. Pulse the key to
    // maintain a dive instead and let terrain contact end the pass.
    const deadline=Date.now()+29000;
    let pressing=true;
    while(r.phase==='flight'&&Date.now()<deadline){
      const p=r.match.sides[1].u.pitch;
      const next=pressing?p>-.99:p>-.63;
      if(next!==pressing){pressing=next;await key(b,'ArrowDown',pressing);}
      await new Promise(resolve=>setTimeout(resolve,55));
    }
    await until(()=>r.phase==='result','three points from controlled dives',2500);
    await key(b,'ArrowDown',false);await phase('result');
    await shot(a,'winner');await shot(b,'runner');
    const outcomes=await both(u=>u.ev("document.querySelector('.ak h2').innerText+' '+Array.from(document.querySelectorAll('.ak-duel-score strong'),el=>el.innerText).join(',')"));
    check('same final score from opposite perspectives',r.match.reason==='goal'&&outcomes[0]==='ניצחת בקרב 3,0'&&outcomes[1]==='היריב ניצח 0,3');
    await click(a,'[data-ak=again]');
    await b.until("document.querySelector('[data-ak=again]')?.innerText.includes('אישור')");
    await click(b,'[data-ak=again]');await phase('hangar');
    check('both players explicitly rematch with clean aircraft',r.id!==first&&!r.match&&r.ready.every(v=>v===null));
    await both(u=>click(u,'[data-ak=start]'));await phase('count');
    const position=await center(a,'[data-hold=flare]');
    const rematch={maxGap:0,expired:[]};
    // Observe the server's actual input gap separately from DevTools'
    // acknowledgement of a synthetic key event.
    const capture=r.capture,neutralize=r.neutralize;
    r.capture=function(id,pad,now){
      if(id===1){
        if(pad.lock&&!r.pad[id].lock)rematch.holding??=r.match.tick;
        if(rematch.holding!=null&&rematch.received==null){
          if(r.last[id])rematch.maxGap=Math.max(rematch.maxGap,Math.round(now-r.last[id]));
          if(!pad.lock){
            rematch.received=r.match.tick;
            rematch.atRelease=r.match.sides[id].u.lock;
          }
        }
      }
      capture.call(this,id,pad,now);
    };
    r.neutralize=function(id){
      if(id===1&&this.pad[id].lock)rematch.expired.push({tick:this.match.tick,gap:Math.round(performance.now()-this.last[id])});
      neutralize.call(this,id);
    };
    r.send=(id,m)=>{
      if(id===0&&m.type==='frame'&&m.id===r.id){
        for(const e of m.events)if(rematch[e.kind]===undefined)rematch[e.kind]=m.tick;
        if(m.pilots[0].flareCount<5&&rematch.used===undefined)rematch.used=m.tick;
      }
      original(id,m);
    };
    opening.push(rematch);
    rematch.atStart=r.match.tick;
    // A DevTools input acknowledgement can arrive long after the real
    // input. The other browser should not wait for that acknowledgement.
    await Promise.all([
      (async()=>{
        const pressing=key(b,'Space',true);
        await until(()=>rematch.locked!==undefined,'keyboard lock');
        rematch.releasing=r.match.tick;rematch.lock=r.match.sides[1].u.lock;
        await Promise.all([pressing,key(b,'Space',false)]);rematch.releaseAck=r.match.tick;
      })(),
      (async()=>{
        await until(()=>rematch.launch!==undefined,'keyboard launch');
        rematch.atTouch=r.match.tick;
        await a.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[position]});
        rematch.ack=r.match.tick;
        await touch(a,'[data-hold=flare]',false);
        rematch.released=r.match.tick;
        await until(()=>rematch.dodge!==undefined||rematch.impact!==undefined,'touch countermeasure');
      })()
    ]);
    await phase('flight');
    r.send=original;
    r.capture=capture;r.neutralize=neutralize;
    rematch.renderers=await both(u=>u.ev("document.querySelector('.ak').dataset.renderer"));
    console.log('Rematch ticks',JSON.stringify(rematch));
    check('keyboard missile launch and opposing touch flare share the same sky',rematch.launch>0&&rematch.launch<=rematch.dodge&&rematch.flare===rematch.dodge&&rematch.used===rematch.dodge&&!rematch.impact);
    await click(b,'[data-ak=pause]');await click(b,'[data-ak=confirmLeave]');await click(b,'[data-ak=exit]');
    await selector(a,'.ak[data-phase=result]');
    check('forfeit declares a winner and removes the rematch action',r.match.winner===0&&r.match.reason==='left'&&!await a.ev('!!document.querySelector("[data-ak=again]")'));
    await click(a,'[data-ak=exit]');await menu();
    check('live results leave private records, posted records and turn-based challenges alone',
      (await both(u=>u.ev('Cloud.friends().list().then(d=>!d.friends[0].round && Store.count()===0 && !JSON.parse(localStorage.getItem("sortie:shahak:v1")||"{}").duel)'))).every(Boolean));
    check('no page errors across both browser profiles',bs.every(u=>u.errors.length===0));
    console.log(count+' two-browser duel checks passed.');
  }catch(error){
    console.error('Opening snapshots',JSON.stringify(opening));
    for(const b of bs){
      console.error(b.errors.map(e=>e.exception?.description),await b.ev('document.body.innerText.slice(-280)').catch(()=>'-'));
    }
    throw error;
  }finally{for(const b of bs)b.close();await server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
