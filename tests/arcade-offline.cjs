'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),{browser}=require('./support.cjs');
const {build,buildDuo,buildGuide}=require('../tools/build-arcade.cjs');
(async()=>{
 const html=build(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'sortie-earlier-demo-')),file=path.join(dir,'Shahak.html');
 const guide=path.join(dir,'index.html');
 fs.writeFileSync(guide,buildGuide());
 fs.writeFileSync(file,html);
 const b=await browser({gpu:process.env.SHAHAK_WEBGL==='1'}),pair=path.join(dir,'Shahak-Duo.html');
 try{
  await b.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await b.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  const launcher=async name=>{
   await b.send('Page.navigate',{url:pathToFileURL(guide).href});
   await b.until("document.querySelectorAll('tbody tr').length===8");
   assert.ok(await b.ev("document.documentElement.scrollWidth<=innerWidth&&!document.querySelector('script')"));
   assert.ok(await b.ev('document.fonts.load("600 16px Rubik","נועם W").then(r=>r.length>=2)'));
   await b.click('a[href="'+name+'"]');
  };
  await launcher('Shahak.html');
  await b.until("location.protocol==='file:'&&!!document.querySelector('.ak[data-phase=hangar]')",12000);
  assert.ok(await b.ev(`document.fonts.load("700 16px ShahakRubik","טיסה F-15").then(r=>r.length>=2)`));
  assert.ok(await b.ev("!window.Cloud&&!window.Store&&!window.FirebaseAdapter&&!document.querySelector('script[src],link[href],iframe')"));
  assert.deepEqual(await b.ev("performance.getEntriesByType('resource').filter(e=>/^https?:/.test(e.name)).map(e=>e.name)"),[]);
  assert(!await b.ev("!!document.querySelector('[data-ak=exit]')"));
  await b.click('[data-ak=circuit]');
  await b.until("!!document.querySelector('.ak[data-phase=flight]')");
  assert.ok(await b.ev("document.querySelector('.ak').classList.contains('ak-circuit')"));
  await b.click('[data-ak=pause]');await b.click('[data-ak=menu]');
  assert.ok(await b.ev("['circuit','start','dogfight','bay'].every(k=>document.querySelector('.ak[data-phase=hangar] [data-ak='+k+']'))"));
  assert.deepEqual(b.errors,[]);
  console.log('Portable HTML runs offline from file:, with Hebrew/Latin fonts, flight, pause and menu.');
  fs.writeFileSync(pair,buildDuo());
  // Keep the touch counters visible while exercising both keyboard maps.
  await b.send('Emulation.setDeviceMetricsOverride',{width:1200,height:720,deviceScaleFactor:1,mobile:false});
  await launcher('Shahak-Duo.html');
  await b.until("location.protocol==='file:'&&window.DuelLocal&&document.querySelectorAll('iframe').length===2");
  await b.ev("window.panels=[...document.querySelectorAll('iframe')].map(f=>f.contentDocument);true");
  const phase=state=>b.until("panels.every(p=>p.querySelector('.ak')?.dataset.phase==="+JSON.stringify(state)+")",12000);
  const tap=(id,k)=>b.ev("panels["+id+"].querySelector('[data-ak="+k+"]').click()");
  const key=(code,down)=>b.send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:code,code});
  await phase('hangar');
  assert.ok(await b.ev("!window.Cloud&&!window.Store&&!window.FirebaseAdapter&&!document.querySelector('script[src]')"));
  assert.ok(await b.ev('Promise.all(panels.map(p=>p.fonts.load("700 16px ShahakRubik","טיסה F-15").then(r=>r.length>=2))).then(r=>r.every(Boolean))'));
  await tap(1,'next');await tap(1,'start');await tap(0,'start');await phase('count');
  await key('KeyG',true);await key('Space',true);await phase('flight');
  await b.until("panels.every(p=>p.querySelector('[data-hold=lock].ready'))",6000);
  await b.click('#help');
  await b.until("panels.every(p=>!p.querySelector('[data-hold=lock].ready'))");
  assert.ok(await b.ev("panels.every(p=>p.querySelector('[data-hold=lock] b').textContent==='4')"));
  await b.click('dialog button');await key('KeyG',false);await key('Space',false);
  console.log('Portable keyboard guide cancels two full locks without consuming either missile.');
  await key('KeyF',true);await key('Enter',true);
  if(process.env.SHAHAK_SHOTS)await b.shot('ak-portable-flying');
  await b.until("panels.every(p=>Number(p.querySelector('[data-hold=fire] b').textContent)>0&&Number(p.querySelector('[data-hold=fire] b').textContent)<300)",5000);
  await key('KeyF',false);await key('Enter',false);
  await tap(1,'pause');await tap(1,'exit');await phase('result');
  assert.deepEqual(await b.ev("panels.map(p=>p.querySelector('h2').textContent)"),['ניצחת בקרב','היריב ניצח']);
  await tap(0,'again');await tap(1,'again');await phase('hangar');
  assert.ok(await b.ev("[window,...panels.map(p=>p.defaultView)].every(w=>!w.performance.getEntriesByType('resource').some(e=>/^https?:/.test(e.name)))"));
  assert.deepEqual(b.errors,[]);
  console.log('Portable shared-keyboard duels run offline through flight, forfeit and rematch.');
 }catch(e){
  console.error(b.errors.map(v=>v.exception?.description),await b.ev("document.body.innerText.slice(0,240)"));
  await b.shot('ak-portable-error');throw e;
 }finally{
  b.close();if(fs.existsSync(pair))fs.unlinkSync(pair);fs.unlinkSync(file);fs.unlinkSync(guide);fs.rmdirSync(dir);
 }
})().catch(err=>{console.error(err);process.exitCode=1;});
