'use strict';
// Distinct browser contexts, separate origins, the shipped WebSocket protocol
// and the bundled Worker with only Google identity and enrollment stubbed.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {fixture,token}=require('./shahak-runtime.cjs');
const {enrollment}=require('./team-runtime.cjs');
const {browser}=require('./support.cjs');
const pause=t=>new Promise(r=>setTimeout(r,t));
(async()=>{
 const flags=process.argv.includes('--flags'),count=flags?8:6;
 const instance={},pool=[],ids=Array.from({length:count},(_,i)=>'browser-'+i);
 const all=fn=>Promise.all(pool.map(fn));
 const phase=(b,x)=>b.until("document.querySelector('.ak')?.dataset.phase==='"+x+"'",18000);
 const act=(b,k)=>b.click('[data-ak="'+k+'"]');
 const journal=b=>b.ev('JSON.stringify([Store.all(),Store.drafts(),Workspace.all()])');
 const shot=async(b,name)=>{
   if(!process.env.SHAHAK_SHOTS)return;
   fs.mkdirSync('dev/v45',{recursive:true});
   const {data}=await b.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   fs.writeFileSync('dev/v45/multi-'+(flags?'flag-':'')+name+'.png',Buffer.from(data,'base64'));
 };
 let run,endpoint='',n=0;
 const check=(what,ok)=>{assert.ok(ok,what);console.log(++n,what);};
 try{
   const sizeView=async(b,width,height)=>b.send('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:1});
   for(let i=0;i<count;i++){
     const b=await browser({canvas:true,pool:instance,source(file,d){
       if(file.endsWith('index.html'))return d.toString().replace(/<link [^>]*href="https:\/\/fonts\.[^>]*>/g,'').replace("connect-src 'self'","connect-src 'self' http://127.0.0.1:* ws://127.0.0.1:*");
       if(file.endsWith('team.js'))return d.toString().replace('wss://sortie-shahak.yzgershon.workers.dev/play',endpoint);
       return d;
     }});
     pool.push(b);if(flags)console.log('Context',i+1,'ready');await sizeView(b,i===1?568:844,i===1?320:390);
     await b.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
   }
   const before=await all(journal);
   if(flags)await all((p,i)=>i%2?true:p.ev("localStorage.setItem('sortie:shahak:v1',JSON.stringify({language:'en'}))"));
   run=await fixture({extraOrigins:pool.map(b=>new URL(b.base).origin),outbound:enrollment(ids)});
   endpoint=run.url.replace('http:','ws:')+'/play';
   const [a,b,c,d,f,g]=pool;
   await all((p,i)=>p.ev(`(()=>{
     window.tickets=0;
     const send=WebSocket.prototype.send;
     WebSocket.prototype.send=function(msg){
       if(typeof msg==="string"&&JSON.parse(msg).type==="controls"){
         window.roomSocket=this;
         if(window.holdPackets){holdPackets.push(()=>send.call(this,msg));return;}
       }
       return send.call(this,msg);
     };
     Cloud.friends=()=>({uid:'browser-${i}',list:async()=>({friends:[],name:''}),teamTicket:async (key,signal)=>{
       tickets++;
       const r=await fetch('${run.url}/team',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer ${token(ids[i])}'},body:JSON.stringify(key?{key}:{create:true}),signal});
       if(!r.ok)throw Error('TEST_STATUS_'+r.status);
       return r.json();
     }});
     Object.defineProperty(navigator,'share',{value:async data=>{window.invitation=data;}});
   })()`));
   await a.click('[data-topact=shahak]');await phase(a,'hangar');
   if(flags){
     await act(a,'flag');await phase(a,'squad');await act(a,'seats4');
   }else await act(a,'team');
   await act(a,'teamGate');await phase(a,'teamGate');
   await shot(a,'create');
   await act(a,'teamHost');await phase(a,'room');
   if(flags)await a.until("document.querySelector('[data-ak=teamSize4][aria-pressed=true]')&&document.querySelector('[data-ak=teamMode3][aria-pressed=true]')");
   await act(a,'teamShare');
   const invite=await a.ev('invitation');
   check('host shares a game fragment with no credential or journal data',/^#\/team\/[a-f0-9]{104}$/.test(new URL(invite.url).hash));
   const fragment=new URL(invite.url).hash;
   await all(async(p,i)=>{
     if(!i)return;
     await p.ev("location.hash="+JSON.stringify(fragment));await phase(p,'teamGate');
     assert.equal(await p.ev("tickets===0&&location.hash==='#/'"),true);
   });
   check('signed-in players must explicitly join, and the fragment is removed',true);
   await shot(b,'join');
   for(const p of pool.slice(1)){await act(p,'teamJoin');await phase(p,'room');}
   await all(p=>p.until("document.querySelectorAll('.ak-crew li:not(.ak-room-free)').length==="+count));
   check(count+' browser contexts can share one team lobby',true);
   if(flags){
     check('an eight-seat flag room cannot change to a smaller mode',
       (await all(p=>p.ev("document.querySelector('[data-ak=teamMode1]').disabled&&!document.querySelector('[data-ak=teamSize1]')"))).every(Boolean));
     check('the room language is local to each player',
       (await all((p,i)=>p.ev("document.querySelector('.ak').lang==='"+(i%2?'he':'en')+"'"))).every(Boolean));
   }
   await act(a,'teamArea');await act(b,'teamForm');
   await all(p=>p.until("document.querySelector('[data-ak=teamArea]').innerText.includes(WingLanguage.t(WingSim.arenas[1]))"));
   await act(c,'teamCraft');await c.until("document.querySelector('[data-ak=teamCraft]').textContent==='F-16I'");
   await act(g,'teamGear');await phase(g,'setup');
   await act(g,'dec2');await act(g,'inc0');await act(g,'launchSetup');await phase(g,'room');
   await a.until("document.querySelectorAll('.ak-crew li.ready').length===1");
   await all((p,i)=>i!==5?act(p,'teamReady'):true);
   await a.until("!!document.querySelector('[data-ak=teamStart]')");
   await shot(a,'lobby');await shot(b,'tiny');
   check('host sees the start button after all pilots have confirmed their loadout',true);
   await all(p=>p.ev("window.cam=WingWorld.camera;WingWorld.camera=(s,...a)=>{window.observed=s;return cam(s,...a)};true"));
   await act(a,'teamStart');await phase(a,'count');await pause(320);await shot(a,'vs');
   await all(p=>phase(p,'flight'));
   await all(p=>p.until("window.observed?.tick>8&&observed.actors.length==="+count));
   const same=await all(p=>p.ev("observed.area===1&&observed.actors.filter(j=>j.team===0).length==="+(count/2)+"&&observed.actors.find(j=>j.id===2)?.plane===1&&observed.actors.find(j=>j.id===5)?.missiles===5"));
   check('all players see the selected arena, their teammates, aircraft and ordnance',same.every(Boolean));
   await shot(a,'flying');
   // Hold the pilot's outgoing packets until the browser has actually
   // rendered the turn. Network speed cannot mask this regression.
   await a.ev("window.holdPackets=[];window.straight=observed.u.yaw;true");
   const key=(p,code,down)=>p.send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',code,key:code});
   await key(a,'ArrowRight',true);
   await a.until("holdPackets.length>0&&WingSim.wrap(observed.u.yaw-straight)>.008",2500);
   check('the local aircraft responds before steering input reaches the server',true);
   await a.ev("holdPackets.at(-1)();window.holdPackets=null;true");
   await key(a,'ArrowRight',false);
   await key(a,'Enter',true);await key(a,'Enter',false);
   await all(p=>p.until("observed.actors.find(j=>j.id===0).ammo<300"));
   check('a brief trigger tap is applied by the server for every viewer',true);
   await f.ev('roomSocket.close();true');
   await f.until("tickets>1&&document.querySelector('.ak')?.dataset.phase==='flight'&&observed.u.id===4",16000);
   check('browser recovers the same flight after a WebSocket interruption',true);
   const t=await a.ev('observed.tick');await act(a,'map');await act(a,'wing2');
   await c.until("observed.formation===2");await a.until('observed.tick>'+Number(t+20));
   check('leader signals a new formation while the online map stays live',true);
   await shot(a,'map');
   await a.click('.ak-map-full [data-ak=map]');
   const tap=await b.ev("(()=>{const r=document.querySelector('[data-hold=flare]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,id:23};})()");
   await b.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[tap]});
   await b.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await all(p=>p.until("observed.actors.find(j=>j.id===1).flareCount===4"));
   check('a touch in the smallest browser fires visible countermeasures in every client',true);
   await b.send('Page.bringToFront');
   await act(b,'pause');await phase(b,'quit');await act(b,'keep');await phase(b,'flight');
   if(flags){
     await all(p=>p.until("observed.flags?.length===2&&observed.goal===3&&observed.limit===0"));
     check('red and blue pilots see the same two bases from opposite sides',
       await a.ev("JSON.stringify(observed.flags[1].p)")===await b.ev("JSON.stringify(observed.flags[0].p)")&&
       await a.ev("observed.teamIndex===0")&&await b.ev("observed.teamIndex===1"));
     // Send normal pilot input via the browser. No server positions, points
     // or outcomes are injected. The blue formation actually flies the route.
     await all((p,i)=>i%2?true:p.ev(`(()=>{
       const S=WingSim;
       const before=WingWorld.camera;
       const follow=(s,o)=>{
         if(s.ended||!s.flags)return;
         const j=s.u,returning=s.flags[1].carrier===j.id,base=s.flags[returning?0:1];
         const [x,y,z]=S.sub(base.p,j.p),a=S.wrap(Math.atan2(x,z)-j.yaw);
         o.cursor=[250,135];
         o.input.x=S.clamp(a*2.8,-1,1);
         o.input.y=S.clamp((Math.atan2(y,Math.hypot(x,z))-j.pitch)*4,-1,1);
       };
       WingWorld.camera=(s,o,...r)=>{follow(s,o);return before(s,o,...r);};
     })()`));
     await a.until("observed.flags[1].carrier!=null",42000);
     await all((p,i)=>p.until("observed.flags["+(i%2?0:1)+"].carrier!=null",6000));
     await shot(a,'carry');await shot(b,'red');
     check('a steal is visible in every cockpit before the first point',await a.ev("observed.points[0]===0"));
     await a.until("observed.points[0]>0",55000);
     await all((p,i)=>p.until("observed.points["+(i%2?1:0)+"]>0",6000));
     check('one return scores for blue in all eight views',true);
     await a.until("observed.ended",160000);
     await all(p=>phase(p,'result'));
     await shot(a,'win');await shot(b,'loss');
     check('first to three wins with the same score for every pilot',
       (await all((p,i)=>p.ev("observed.points["+(i%2?1:0)+"]===3&&!!observed.win==="+!(i%2)))).every(Boolean));
     await all(p=>act(p,'teamQuit'));await all(p=>phase(p,'hangar'));
     await all(p=>act(p,'exit'));await all(p=>p.until("!Arena.active()"));
     assert.deepEqual(await all(journal),before);
     for(const p of pool)assert.deepEqual(p.errors,[]);
     check('all eight pilots return to the journal without edits or browser errors',true);
     console.log(n+' eight-player capture the flag checks passed');return;
   }
   for(const p of [b,d,g]){await act(p,'pause');await act(p,'confirmLeave');await act(p,'exit');await phase(p,'hangar');}
   await phase(a,'result');await phase(c,'result');await phase(f,'result');await shot(a,'end');
   check('the opposing team leaving concludes the match and idle pilots get no XP',
     await a.ev("observed.win&&observed.reason==='abandon'&&Insignia.current()===0"));
   for(const p of [a,c,f]){await act(p,'teamQuit');await phase(p,'hangar');}
   // Prepare two fresh matches from the same profiles. Verify that the
   // chosen format survives sharing, each aircraft setup and the countdown.
   for(const size of [1,2]){
     const pilots=pool.slice(0,2*size),together=fn=>Promise.all(pilots.map(fn));
     const mode=size===1?0:2;
     await act(a,'team');await act(a,'teamGate');await act(a,'teamHost');await phase(a,'room');
     const choose=async k=>{
       await act(a,k);await a.until("document.querySelector('[data-ak="+k+"]')?.getAttribute('aria-pressed')==='true'");
     };
     await choose('teamSize'+size);await choose('teamMode'+mode);
     await act(a,'teamShare');const link=new URL((await a.ev('invitation')).url).hash;
     for(const p of pilots.slice(1)){
       await p.ev("location.hash="+JSON.stringify(link));await phase(p,'teamGate');
       await act(p,'teamJoin');await phase(p,'room');
     }
     await together(p=>p.until("document.querySelectorAll('.ak-crew li:not(.ak-room-free)').length==="+2*size+"&&document.querySelector('[data-ak=teamMode"+mode+"]')?.getAttribute('aria-pressed')==='true'"));
     await together(p=>act(p,'teamReady'));
     await a.until("!!document.querySelector('[data-ak=teamStart]')");
     await act(a,'teamStart');await together(p=>phase(p,'flight'));
     await together(p=>p.until("observed.tick>8&&observed.actors.length==="+2*size+"&&observed.goal==="+(size===1?3:18)));
     await shot(a,'flight'+size);
     check('online '+size+'v'+size+' with chosen rules, goal and no clock',
       (await together(p=>p.ev("observed.limit===0&&!observed.ended"))).every(Boolean));
     if(size===2){
       await together(p=>p.until("observed.gate>=1&&observed.points[0]>=1&&observed.points[1]>=1",8000));
       await act(a,'map');await shot(a,'race');await a.click('.ak-map-full [data-ak=map]');
       check('race gates update in real time for both teams',true);
       await sizeView(a,354,702);await pause(220);
       await a.until("document.querySelector('.ak').classList.contains('ak-wide')||document.querySelector('.ak-tally')");
       if(await a.ev("document.querySelector('.ak').classList.contains('ak-wide')")){await act(a,'pause');await phase(a,'quit');await act(a,'settings');await act(a,'pref-display');await act(a,'landscape');await act(a,'return');await act(a,'keep');await phase(a,'flight');}
       await pause(220);await shot(a,'portrait');
       check('in portrait the standings, goal, brake and boost are distinct',await a.ev(`(()=>{
         const rect=q=>document.querySelector(q).getBoundingClientRect();
         const brake=rect('[data-hold=brake]'),boost=rect('[data-hold=boost]');
         return rect('.ak-leaders').bottom<=rect('.ak-goal-strip').top&&brake.right<boost.left&&brake.top===boost.top;
       })()`));
       await sizeView(a,844,390);await pause(180);
     }
     for(const p of pilots.filter((_,i)=>i%2)){
       await act(p,'pause');await act(p,'confirmLeave');await act(p,'exit');await phase(p,'hangar');
     }
     for(const p of pilots.filter((_,i)=>!(i%2))){
       await phase(p,'result');await act(p,'teamQuit');await phase(p,'hangar');
     }
   }
   await act(a,'challenge');await phase(a,'friends');
   await a.until("document.querySelector('[data-friend=teamRoom]')");await shot(a,'online');
   await a.click('[data-friend=teamRoom]');await phase(a,'room');
   await act(a,'teamQuit');await phase(a,'friends');await a.click('[data-arena-back]');await phase(a,'hangar');
   check('Play Online offers a private room without requiring a saved friend',true);
   await all(p=>act(p,'exit'));await all(p=>p.until("!Arena.active()"));
   assert.deepEqual(await all(journal),before);
   for(const p of pool)assert.deepEqual(p.errors,[]);
   check('all six return to the journal without edits or browser errors',true);
   console.log(n+' six-player browser squad checks passed');
 }catch(e){
   for(const [i,p] of pool.entries()){
     console.error(i,p.errors.slice(0,1),await p.ev("[document.querySelector('.ak')?.dataset.phase,document.querySelector('.ak')?.innerText.slice(0,120),window.observed?.tick]"));
     if(!i)await shot(p,'failed');
   }
   throw e;
 }finally{pool.forEach(p=>p.close());if(run)await run.mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1;});
