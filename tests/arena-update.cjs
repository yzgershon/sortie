'use strict';
// Exercise the actual install, waiting and activation lifecycle. Installing
// from a second tab must not throw away an ongoing game or an invitation.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {browser,root}=require('./support.cjs');
const release=require('../release-manifest.json'),version=release.version;
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const future=app.replace("var BUILD = '"+version.slice(7)+"'", "var BUILD = '"+version.slice(7)+"-later'");
assert.notEqual(app,future);
const manifest={version:version+'-later',files:{...release.files,'./js/app.js':crypto.createHash('sha256').update(future).digest('hex')}};
let checks=0;
async function scenario(otherTab) {
  let publish=false;
  const b=await browser({worker:true,gpu:true,respond:(_,res,p)=>{
    if(!publish||p!=='/release-manifest.json')return false;
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify(manifest));return true;
  },source:(file,data)=>{
    if(!publish)return data;
    if(file===path.join(root,'sw.js'))return data.toString().replace(version,manifest.version);
    if(file===path.join(root,'js/app.js'))return future;
    return data;
  }});
  const test=async(name,expr)=>{assert.ok(await b.ev(expr),name);console.log(++checks,name);};
  try{
    await b.until('!!navigator.serviceWorker.controller');
    await b.ev("window.original=true;window.changed=false;navigator.serviceWorker.addEventListener('controllerchange',()=>window.changed=true);true");
    if(otherTab){
      await b.click('[data-topact=shahak]');
      await b.until("!!document.querySelector('[data-ak=start]')");
      await b.click('[data-ak=start]');
      await b.until("!!document.querySelector('.ak[data-phase=flight]')");
    }else{
      await b.click('[data-topact=friends]');await b.until("!!document.querySelector('#sheet[open] .friends')");
    }
    publish=true;
    await b.ev("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)");
    await b.until("navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)",18000);
    await b.ev("new Promise(r=>setTimeout(()=>r(true),200))");
    await test('update waits while '+(otherTab?'flying':'viewing Friends'),"window.original&&!window.changed");
    if(otherTab){
      await b.ev("navigator.serviceWorker.getRegistration().then(r=>{r.waiting.postMessage({type:'ACTIVATE'});return true;})");
      await b.until('!!window.changed');
      await b.ev("new Promise(r=>setTimeout(()=>r(true),240))");
      await test('activation from another window leaves this flight intact',"window.original&&Arena.active()&&!!document.querySelector('.ak[data-phase=flight]')");
      await b.click('[data-ak=pause]');await b.click('[data-ak=exit]');
    }else await b.click('.friends__close');
    await b.until("!window.original&&document.body.dataset.route==='home'&&!document.querySelector('#app').hidden",16000);
    await test('closing the activity releases the update and returns to Home',"!Arena.active()&&!document.querySelector('#sheet').open&&caches.has('"+manifest.version+"-shell')");
    assert.deepEqual(b.errors,[]);
  }finally{b.close();}
}
(async()=>{
  await scenario(false);
  await scenario(true);
  console.log(checks+' real worker checks for active play and Friends passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
