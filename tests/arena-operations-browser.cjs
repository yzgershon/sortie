'use strict';
// Mobile landscape input and replay tests use disposable Chromium profiles.
// No cloud enrollment or real journal data.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {browser}=require('./support.cjs');
const pause=t=>new Promise(r=>setTimeout(r,t));
(async()=>{
 const gpu=!!process.env.SHAHAK_GPU;
 const b=await browser({gpu,canvas:!gpu}),{ev,until,send,click}=b;
 const phase=k=>until("document.querySelector('.ak')?.dataset.phase==='"+k+"'",13500);
 const act=k=>click('[data-ak="'+k+'"]');
 const touch=(type,...touchPoints)=>send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints});
 const key=async code=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:code,code});};
 const shot=async(tag)=>{
    if(!process.env.SHAHAK_SHOTS)return;
    fs.mkdirSync('dev/v45',{recursive:true});
    const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    fs.writeFileSync('dev/v45/op-'+tag+'.png',Buffer.from(data,'base64'));
 };
 let n=0;
 const check=(what,ok)=>{assert.ok(ok,what);console.log(++n,what);};
 try{
   await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
   await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
   const before=await ev('JSON.stringify([Store.all(),Store.drafts(),Workspace.all()])');
   await click('[data-topact=shahak]');await phase('hangar');
   await ev(`(()=>{
     const camera=WingWorld.camera,advance=WingSim.tick;
     WingWorld.camera=(s,v,...args)=>{window.frameState=s;window.lastView=v;return camera(s,v,...args);};
     WingSim.tick=(s,i)=>{window.st=s;window.pad={...i};advance(s,i);};
   })()`);
   await act('setup');await phase('setup');
   await act('dec2');await act('inc0');await act('area2');
   check('budget cannot be exceeded',await ev("document.querySelector('[data-ak=inc1]').disabled"));
   await act('applySetup');await phase('hangar');
   await act('setup');await act('defaults');await act('dropSetup');
   await act('team');await act('wing1');await act('goTeam');await phase('flight');
   await until("window.st?.tick>10");
   check('saved equipment, formation and arena load on the aircraft',await ev("st.area===2&&st.u.ammo===240&&st.u.missiles===5&&st.formation===1&&st.friends.length===2"));
   await act('view');await until("lastView.cockpit===true&&lastView.enter===1");
   await shot('cockpit');await act('map');
   const frozen=await ev('st.tick');await act('wing2');await pause(220);
   check('expanded map pauses solo flight and lets the lead change formation',await ev("st.tick==="+frozen+"&&st.formation===2&&document.querySelector('.ak-map-full canvas').width>=600"));
   await shot('map');await key('KeyG');await until("!document.querySelector('.ak-map-full')&&st.tick>"+frozen);
   await act('view');
   // The Chrome protocol expects the changed contact for a partial touchEnd.
   const stick=await ev("(()=>{const r=document.querySelector('.ak-stick').getBoundingClientRect();return {id:3,x:r.left+r.width/2,y:r.top+r.height/2};})()");
   const left={...stick,x:Math.max(10,stick.x-43)},empty={id:7,x:534,y:174};
   await touch('Start',stick);await touch('Move',left);await until('pad.x<-.55');
   for(let i=0;i<2;i++){await touch('Start',left,empty);await touch('End',empty);}
   await until('st.u.spin>0',2500);
   check('second finger double-tap rolls toward held left stick without firing',await ev('st.u.rollRate===-1&&!pad.fire&&st.shots===0'));
   await touch('End');await until("!pad.x&&!pad.y");
   await until("!st.u.rollWait&&st.tick>180");
   const right={...stick,x:stick.x+46};
   await touch('Start',stick);await touch('Move',right);await until('pad.x>.6');
   for(let i=0;i<2;i++){await touch('Start',right,empty);await touch('End',empty);}
   await until('st.u.spin>0',2500);
   check('roll direction changes with the stick',await ev("st.u.rollRate===1"));
   await touch('End');await until("!pad.x&&!pad.y");
   await until("!st.u.spin&&!st.u.respawn");await pause(120);
   // On the real physics path, inject only the lethal hit at the current
   // position. Do not simulate a click on a placeholder replay panel.
   await ev(`(()=>{
     const u=st.u,e=st.enemies[2];window.killer=e.id;
     u.health=1;u.safe=0;st.incoming.push({p:u.p.slice(),dir:WingSim.axesOf(u)[2],life:.85,owner:e,damage:10});
   })()`);
   await until("frameState?.format==='replay'&&!!document.querySelector('.ak-replay-strip')",4000);
   check('replay camera belongs to the actual attacker and victim is the local aircraft',
     await ev("lastView.cockpit&&frameState.u.id===killer&&frameState.victim.id===st.u.id"));
   await shot('replay');await act('skipReplay');await until("!document.querySelector('.ak-replay-strip')");
   await act('pause');await phase('paused');
   await act('watchReplay');await until("frameState.format==='replay'");
   const replayTick=await ev('st.tick');await pause(150);await act('skipReplay');
   check('manual replay does not advance the original flight or release pause',
     await ev("st.tick==="+replayTick+"&&document.querySelector('.ak').dataset.phase==='paused'&&!document.querySelector('.ak-replay-strip')"));
   await act('menu');await phase('hangar');
   await act('campaign');await phase('campaign');
   check('campaign starts with exactly one chapter unlocked',await ev("document.querySelectorAll('.ak-chapters button:disabled').length===5"));
   await act('goMission');await phase('flight');await until("st.mission?.chapter==='01'");
   // Shorten the test to the last approach. Cross the checkpoint using
   // the real tick, scoring, results, progression and storage code.
   await ev(`(()=>{
     const g=st.gates[st.goal-1],u=st.u;st.gate=st.passed=st.goal-1;
     u.p=WingSim.add(g.p,WingSim.basis(g.yaw,0)[2],-1);u.yaw=g.yaw;u.pitch=0;
   })()`);
   await phase('result');await shot('victory');
   await act('nextMission');await phase('campaign');
   check('a win opens the next chapter and persists earned stars',await ev("document.querySelector('[data-ak=mission1]').getAttribute('aria-pressed')==='true'&&Insignia.pilot().operations().stars[0]===3"));
   await act('menu');await act('exit');await until("!Arena.active()");
   await click('[data-topact=shahak]');await phase('hangar');
   await act('campaign');await phase('campaign');
   check('re-opening preserves chapter access',await ev("document.querySelectorAll('.ak-chapters button:disabled').length===4"));
   await act('menu');await act('exit');await until("!Arena.active()");
   assert.equal(await ev('JSON.stringify([Store.all(),Store.drafts(),Workspace.all()])'),before);
   assert.deepEqual(b.errors,[]);check('no journal changes or browser errors',true);
   console.log(n+' browser operations checks passed');
 }catch(e){
   console.error(b.errors.slice(0,2),await ev("[document.querySelector('.ak')?.dataset.phase,document.querySelector('.ak')?.innerText.slice(0,180),window.st?.tick,window.pad]"));
   await shot('failed');throw e;
 }finally{b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
