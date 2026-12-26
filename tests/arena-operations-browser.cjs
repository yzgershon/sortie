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
     WingWorld.camera=(s,v,...args)=>{window.frameState=s;window.lastView=v;return window.lens=camera(s,v,...args);};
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
   const stick={id:3,x:168,y:221},left={...stick,x:125,y:208};
   const tapLeft={id:7,x:240,y:175},tapRight={id:7,x:534,y:174};
   async function twice(point,held){
     // Chrome expects only the changed contact on a partial touchEnd.
     for(let i=0;i<2;i++){
       if(held){await touch('Start',held,point);await touch('End',point);}
       else {await touch('Start',point);await touch('End');}
     }
   }
   const forward='WingSim.dot(lens.axes[2],WingSim.axesOf(st.u)[2])';
   const right='WingSim.dot(lens.axes[2],WingSim.axesOf(st.u)[0])';
   await touch('Start',stick);await touch('Move',left);await until('pad.x<-.55&&st.u.bank<-.2&&st.u.pitch>.01');
   await twice(tapRight,left);
   await until('lastView.glance===1&&'+right+'>.9999');
   check('two right taps while banking left look along the right wing without a roll',
     await ev('Math.abs('+forward+')<.0001&&pad.x<-.55&&!st.u.spin&&!st.u.rollWait&&!pad.fire&&st.shots===0'));
   await touch('End');await until("!pad.x&&!pad.y");
   await ev("window.release={tick:st.tick,pitch:st.u.pitch,bank:st.u.bank,yaw:st.u.yaw}");
   await until("st.tick>release.tick+15");
   check('bank and pitch stay fixed while the flight path curves',await ev('st.u.bank===release.bank&&st.u.pitch===release.pitch&&st.u.yaw!==release.yaw'));
   await twice(tapLeft);await until('!lastView.glance&&'+forward+'>.9999');
   check('the next double tap on either side looks forward',await ev('st.u.pitch===release.pitch&&st.u.bank===release.bank'));
   await act('view');await until('lastView.enter===0');
   await twice(tapLeft);await until('lastView.glance===-1&&Math.abs('+forward+')<.0001');
   check('left double tap looks left in chase view without steering',await ev(right+'<0&&!pad.x&&!pad.y&&!st.u.spin'));
   await twice(tapLeft);await until('!lastView.glance&&'+forward+'>.9999');
   await key('KeyE');await until('lastView.glance===1');await key('KeyQ');await until('!lastView.glance');
   check('keyboard side views also toggle back to forward',await ev('!st.u.rollWait&&!st.shots'));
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
