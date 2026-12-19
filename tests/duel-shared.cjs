'use strict';
// Exercise the installed application through the same Home entry on both
// sides of the responsive breakpoint, with all network access shut off.
const assert=require('node:assert/strict'),{browser}=require('./support.cjs');
(async()=>{
  const b=await browser({worker:true,gpu:process.env.SHAHAK_WEBGL==='1'});
  let n=0;
  const check=async(name,expr)=>{assert.ok(await b.ev(expr),name);console.log(++n,name);};
  const size=(width,height)=>b.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const key=(code,down)=>b.send('Input.dispatchKeyEvent',{code,key:code,type:down?'keyDown':'keyUp'});
  const phase=p=>b.until("panels.length===2&&panels.every(d=>d.querySelector('.ak')?.dataset.phase==="+JSON.stringify(p)+")",14000);
  const hangar=()=>b.until("!!document.querySelector('.ak[data-phase=hangar]')");
  const tap=(i,k)=>b.ev('panels['+i+'].querySelector("[data-ak='+k+']").click()');
  const shot=async n=>{if(process.env.SHAHAK_SHOTS)await b.shot('ak-shared-'+n);};
  try{
    await b.until('!!navigator.serviceWorker.controller');
    await b.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await b.ev("Store.save({id:'kept',stage:'brief',answers:{q_subject:'Private subject'}});window.stats=JSON.stringify(Store.get('kept'))");
    await b.click('[data-topact=shahak]');await hangar();
    await check('phone stays on regular solo game',"document.querySelector('[data-ak=pair]').offsetWidth===0");
    await size(1280,760);await b.until("document.querySelector('[data-ak=pair]').offsetWidth>0");
    await shot('menu');
    await b.ev("window.oldPrefs=localStorage.getItem('sortie:shahak:v1')");
    await b.click('[data-ak=pair]');
    await b.until("document.querySelector('.shahak-split')?.contentDocument?.body?.dataset.shared==='true'");
    await b.ev("window.deck=document.querySelector('.shahak-split').contentDocument;window.panels=[...deck.querySelectorAll('iframe')].map(f=>f.contentDocument);true");
    await phase('hangar');
    await check('single keyboard match is offline and free of account data',"!navigator.onLine&&Arena.active()&&!deck.defaultView.Cloud&&!deck.defaultView.Store&&!deck.body.innerText.includes('Private subject')&&panels.every(d=>!d.body.innerText.includes('Private subject'))");
    await check('one control set on each side',"deck.querySelectorAll('article').length===2&&deck.querySelector('article strong').textContent==='טייס 1'&&deck.querySelector('article+article strong').textContent==='טייס 2'");
    for(const [w,h] of [[320,540],[820,395],[940,580],[1280,760]]){
      await size(w,h);await b.ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
      await check('exit stays visible at '+w+'x'+h,"(()=>{const r=deck.querySelector('#back').getBoundingClientRect();return r.width>=44&&r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&deck.body.scrollWidth<=innerWidth+1})()");
    }
    await shot('hangar');
    await b.ev("deck.querySelector('#help').click()");await check('keyboard guide opens',"deck.querySelector('dialog').open");
    await b.ev("deck.querySelector('dialog button').click()");await check('keyboard guide closes',"!deck.querySelector('dialog').open");
    // The desktop HUD is drawn on canvas. Observe the same samples the
    // renderer receives instead of reading hidden mobile controls.
    await b.ev(`(()=>{
      const api=deck.defaultView.DuelScreen,create=api.create;
      window.shots=[false,false];
      api.create=(id,...args)=>{
        const view=create(id,...args),sample=view.sample;
        view.sample=(...params)=>{
          const state=sample(...params);
          if(state?.u?.ammo>0&&state.u.ammo<300)shots[id]=true;
          return state;
        };
        return view;
      };
    })()`);
    await tap(1,'next');await tap(1,'start');await tap(0,'start');await phase('count');
    await b.ev("panels[0].defaultView.focus()");await phase('flight');
    await key('KeyF',true);await key('Enter',true);
    await b.until("shots.every(Boolean)");
    await key('KeyF',false);await key('Enter',false);await shot('flight');
    await tap(1,'pause');await tap(1,'exit');await phase('result');
    await check('flight, two simultaneous inputs, forfeit and result',"panels[0].querySelector('h2').textContent==='ניצחת בקרב'&&panels[1].querySelector('h2').textContent==='היריב ניצח'");
    await tap(1,'again');await tap(0,'again');await phase('hangar');
    await b.ev("deck.querySelector('#back').click()");await hangar();
    await check('return to solo releases the local game and keeps preferences',"!document.querySelector('.shahak-split')&&oldPrefs===localStorage.getItem('sortie:shahak:v1')");
    await b.click('[data-ak=settings]');await b.click('[data-ak=langEN]');await b.click('[data-ak=return]');
    await b.click('[data-ak=pair]');await b.until("document.querySelector('.shahak-split')?.contentDocument?.body?.dataset.shared==='true'");
    await b.ev("window.deck=document.querySelector('.shahak-split').contentDocument;window.panels=[...deck.querySelectorAll('iframe')].map(f=>f.contentDocument);true");
    await phase('hangar');await b.ev("deck.querySelector('#help').click()");
    await check('English preference reaches the offline deck, keyboard guide and both pilots',
      "deck.documentElement.lang==='en'&&deck.querySelector('article strong').textContent==='Pilot 1'&&!/[א-ת]/.test(deck.body.innerText)&&panels.every(p=>p.querySelector('.ak').lang==='en'&&!/[א-ת]/.test(p.body.innerText))");
    await b.route('settings','[data-act]');
    await check('leaving the app view tears down both seats, preserving the journal',"!Arena.active()&&!document.querySelector('.shahak-split')&&JSON.stringify(Store.get('kept'))===stats");
    assert.deepEqual(b.errors,[]);
    console.log(n+' offline shared-keyboard checks passed');
  }catch(error){
    console.error(b.errors.map(e=>e.exception?.description));await b.shot('ak-shared-error');throw error;
  }finally{b.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
