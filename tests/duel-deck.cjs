'use strict';
// Exercise the two real frames through pointer and keyboard events. The
// isolated contexts only read layout and locate the local preview buttons.
const assert=require('node:assert/strict');
const {browser}=require('./support.cjs'),{start}=require('../tools/duel-preview.cjs');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let count=0;
const check=(label,v)=>{assert.ok(v,label);console.log(++count,label);};
async function until(fn,label,timeout=9500){
  const end=Date.now()+timeout;
  while(Date.now()<end){if(await fn())return;await delay(50);}
  throw Error('Timed out waiting for '+label);
}
async function run(){
  const service=await start({port:0});
  let b;
  try{
    b=await browser({gpu:process.env.SHAHAK_WEBGL==='1'});
    const size=(width,height)=>b.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    const shot=async n=>{if(process.env.SHAHAK_SHOTS)await b.shot('ak-deck-'+n);};
    const key=(code,down)=>b.send('Input.dispatchKeyEvent',{code,key:code,type:down?'keyDown':'keyUp'});
    const ctx=[];
    async function contexts(){
      const frames=(await b.send('Page.getFrameTree')).frameTree.childFrames;
      for(let i=0;i<2;i++){
        const frame=frames.find(f=>f.frame.url.startsWith(service.origins[i+1]));
        const {executionContextId}=await b.send('Page.createIsolatedWorld',{frameId:frame.frame.id,worldName:'layout-test'});
        ctx[i]=executionContextId;
      }
    }
    async function ev(i,expression){
      const r=await b.send('Runtime.evaluate',{contextId:ctx[i],expression,returnByValue:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
      return r.result.value;
    }
    const exists=(i,sel)=>ev(i,'!!document.querySelector('+JSON.stringify(sel)+')');
    const both=sel=>until(async()=>await exists(0,sel)&&await exists(1,sel),sel);
    async function click(i,sel){
      await until(()=>exists(i,sel),sel);
      const pos=await ev(i,'(()=>{const a=document.querySelector('+JSON.stringify(sel)+');a.scrollIntoView({block:"nearest",behavior:"instant"});const r=a.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()');
      const [l,t]=await b.ev('(()=>{const r=document.querySelectorAll("iframe")['+i+'].getBoundingClientRect();return [r.left,r.top]})()');
      const x=l+pos[0],y=t+pos[1];
      for(const type of ['mousePressed','mouseReleased'])await b.send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
    }
    const ready='document.getElementById("hint")?.textContent.includes("שלחו")';
    await size(390,844);
    await b.send('Page.navigate',{url:service.origins[0]});
    await b.until(ready);await contexts();await both('[data-friend=inviteLive]');
    await delay(450);
    let [table]=service.tables.keys();
    const r=service.tables.get(table).room;
    check('separate session, local pair ready',table!=='main'&&r.online.every(Boolean));
    for(const [w,h] of [[320,568],[390,844],[668,700],[820,600],[1165,626],[1440,800]]){
      await size(w,h);await delay(100);
      const width=await b.ev('document.body.scrollWidth');
      const overflow=await Promise.all([0,1].map(i=>ev(i,'document.querySelector(".sheet__panel").scrollWidth-document.querySelector(".sheet__panel").clientWidth')));
      check('duel cards fit at '+w+'×'+h,width<=w&&overflow.every(n=>n<2));
    }
    await b.send('Page.bringToFront');
    async function toggleFull(on){
      const p=await b.ev('(()=>{const r=document.querySelector("#full").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()');
      for(const type of ['mousePressed','mouseReleased'])await b.send('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1});
      await b.until('!!document.fullscreenElement==='+on+' && document.getElementById("full").getAttribute("aria-pressed")==="'+on+'"');
    }
    await toggleFull(true);await toggleFull(false);
    check('the full-screen toggle expands both views and retains both connections',r.online.every(Boolean)&&service.tables.size===1);
    await size(320,568);await delay(100);await b.click('#help');await b.until('document.querySelector("dialog").open');
    const guide=await b.ev(`(()=>{
      const d=document.querySelector('dialog'),names=[...d.querySelectorAll('th')];
      const table=[...d.querySelectorAll('tbody tr')].map(row=>[...row.querySelectorAll('kbd')].map(k=>k.innerText));
      return {left:names[2].innerText.includes('נועם')&&names[2].getBoundingClientRect().x<names[1].getBoundingClientRect().x,
        right:names[1].innerText.includes('דניאל'),fit:d.scrollWidth===d.clientWidth,keys:table[1].join()};
    })()`);
    check('key map matches the physical sides and fits the narrowest display',guide.left&&guide.right&&guide.fit&&guide.keys==='Enter,F');
    await shot('keys');await b.click('dialog button');
    await size(390,844);await delay(100);await shot('narrow');
    await click(0,'[data-friend=inviteLive]');
    await b.until("!!document.querySelector('[data-swap=\"1\"].attention')");
    await b.click('[data-swap="1"]');await delay(150);await shot('incoming');
    await click(1,'[data-friend=acceptLive]');
    await both('.ak[data-phase=hangar]');
    check('narrow screens can switch sides and accept an invite',r.phase==='hangar');
    await size(1165,665);await delay(300);
    await click(1,'[data-ak=next]');await click(1,'[data-ak=start]');
    await until(()=>exists(0,'.ak-lobby-status .ready'),'other side ready');
    await shot('current-wait');
    await click(0,'[data-ak=start]');await both('.ak[data-phase=count]');
    // Both triggers must be held BEFORE the first server tick to test
    // simultaneous damage. Two sequential keydowns in flight can legitimately
    // begin on different ticks, producing a single winner instead.
    // Observe the server at receipt. Software GPU capture or a delayed
    // DevTools acknowledgement can take longer than the countdown.
    const capture=r.capture;
    let bothArmed='';
    r.capture=function(...args){
      capture.apply(this,args);
      if(!bothArmed&&this.pad.every(p=>p.fire))bothArmed=this.phase;
    };
    await Promise.all([key('KeyF',true),key('Enter',true)]);
    await until(()=>bothArmed,'shared keyboard firing');
    r.capture=capture;
    check('each frame gets its own fire key',bothArmed==='count');
    await shot('current-count');
    await both('.ak[data-phase=flight]');
    await until(()=>r.match.score.every(n=>n===1),'mutual hit');
    await key('KeyF',false);await key('Enter',false);
    await until(()=>r.pad.every(p=>!p.fire),'release');
    check('single keyboard permits a mutual hit and releases both inputs',r.match.score.join()==='1,1');
    await key('KeyA',true);await key('ArrowRight',true);
    await until(()=>r.pad[0].x===-1&&r.pad[1].x===1,'independent steering');
    check('independent left and right commands from one keyboard',true);
    await key('KeyA',false);await key('ArrowRight',false);
    await until(()=>r.match.pass>0,'next pass');await delay(450);await shot('current-flight');
    const id=r.id;
    await b.send('Page.reload',{ignoreCache:true});
    await b.until('document.getElementById("hint")?.textContent.includes("90")',12000);
    await contexts();await both('.ak[data-phase=flight]');
    check('full deck reload restores the same match and score',r.id===id&&service.tables.size===1&&r.match.score.join()==='1,1');
    await click(0,'[data-ak=pause]');await click(0,'[data-ak=exit]');
    await until(()=>exists(1,'.ak[data-phase=result]'),'other result');
    await click(1,'[data-ak=exit]');await both('[data-friend=inviteLive]');
    await shot('current-menu');
    check('two clean exits and a reusable invitation',r.phase==='idle'&&b.errors.length===0);
    // Holding both lock keys and opening the shared keyboard guide is
    // a cancellation, not an intentional missile release by either pilot.
    await click(0,'[data-friend=inviteLive]');await click(1,'[data-friend=acceptLive]');
    await both('.ak[data-phase=hangar]');
    await click(1,'[data-ak=start]');await click(0,'[data-ak=start]');
    await both('.ak[data-phase=count]');
    await Promise.all([key('KeyG',true),key('Space',true)]);
    await until(()=>r.match?.sides.every(s=>s.u.lock===1),'simultaneous lock');
    await b.click('#help');await b.until('document.querySelector("dialog").open');
    await until(()=>r.pad.every(p=>!p.lock),'cancelled both locks');
    await delay(160);
    check('opening help cancels both full locks without launching',r.match.sides.every(s=>!s.u.lock&&s.u.missiles===4));
    await b.click('dialog button');
    await key('KeyG',false);await key('Space',false);
    await both('.ak[data-phase=flight]');
    await key('KeyR',true);
    await until(()=>r.match.sides[0].u.flareCount===4,'one flare');
    await delay(2100);
    await b.send('Input.dispatchKeyEvent',{type:'keyDown',key:'KeyR',code:'KeyR',autoRepeat:true});
    await key('KeyR',false);await delay(140);
    check('keyboard auto-repeat cannot spend a second flare',r.match.sides[0].u.flareCount===4);
    console.log(count+' shared-screen duel checks passed.');
  }catch(error){
    if(b){console.error(b.errors,await b.ev("document.getElementById('hint')?.innerText"));await b.shot('ak-deck-fail');}
    throw error;
  }finally{b?.close();await service.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
