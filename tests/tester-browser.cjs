// Disposable local sign-in callback, no Google or Firebase network activity.
const {browser}=require('./support.cjs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const email='tester@example.test',hash=crypto.createHash('sha256').update(email).digest('hex');
const uid='fixture-tester',identity={uid,email,verified:true};
let enabled=false,b,checks=0;
const files={
 '/js/auth-config.js':'window.AUTH_CONFIG='+JSON.stringify({clientId:'fixture',allow:[hash],courses:{[hash]:null}}),
 '/js/cloud-config.js':'window.CLOUD_CONFIG={enabled:true,firebase:{projectId:"demo-sortie",apiKey:"fake"}};',
 '/js/firebase-adapter.js':`window.FirebaseAdapter=()=>({
  restore:async()=>(${JSON.stringify(identity)}),signIn:async()=>(${JSON.stringify(identity)}),
  onUser:fn=>fn(${JSON.stringify(identity)}),access:async()=>({role:'cadet',active:true,tester:true}),
  put:async()=>({conflict:false}),complete:async()=>{},signOut:async()=>{}
 });`
};
function check(name,ok){assert.ok(ok,name);checks++;console.log('PASS '+name);}
async function reload(ready){await b.ev('window.preReload=true');await b.send('Page.reload');await b.until('typeof preReload==="undefined"&&'+ready);}
(async()=>{
 b=await browser({respond(req,res,p){if(!enabled||!files[p])return;res.setHeader('Content-Type','text/javascript');res.end(files[p]);return true;}});
 await b.ev("Store.set('course',null);Store.set('releaseSeen','v31')");
 enabled=true;await reload("!!document.querySelector('#gateActs button')");
 check('single Google sign-in button on first visit',await b.ev("document.querySelectorAll('#gateActs button').length===1&&document.querySelector('#gateActs button').textContent===T.gateSignIn"));
 const nonce=await b.ev("new URL(Auth.authUrl()).searchParams.get('nonce')");
 const payload=Buffer.from(JSON.stringify({nonce,iss:'https://accounts.google.com',aud:'fixture',email_verified:true,email:email.toUpperCase(),exp:Date.now()/1000+600})).toString('base64url');
 await b.ev("history.replaceState(null,'',location.pathname+'#id_token=fixture."+payload+".fixture')");
 await reload("!!document.querySelector('#courseActs [data-coursego]')");
 check('tester gets both courses after the verified callback',await b.ev("!!document.querySelector('#courseActs [data-course=mitkadem]')&&!!document.querySelector('#courseActs [data-course=rishoni]')"));
 await b.click('#courseActs [data-course=mitkadem]');await b.click('#courseActs [data-coursego]');
 await b.until("document.body.dataset.route==='home'&&Cloud.status().role==='cadet'");
 check('advanced course opens without an instructor role',await b.ev("Store.courseId()==='mitkadem'&&!document.querySelector('#topbar a[href=\"#/cloud\"]').checkVisibility()"));
 await b.ev("Store.save({id:'example',stage:'brief',flownAt:'2026-12-15',answers:{q_subject:'AW'}})");
 await b.route('settings','[data-coursepick=rishoni]');await b.click('#courseSettings summary');await b.click('[data-coursepick=rishoni]');await b.click('#sheet [data-act="0"]');
 await b.until("Store.courseId()==='rishoni'");
 check('primary course works and retains advanced history',await b.ev("Store.get('example').course==='mitkadem'&&Store.courseId()==='rishoni'"));
 await reload("document.body.dataset.route==='settings'");
 check('returning tester skips sign-in and course selection',await b.ev("Store.courseId()==='rishoni'&&document.querySelector('#coursePicker').hidden&&document.querySelector('#authGate').hidden"));
 check('no browser exceptions',!b.errors.length);
 console.log(checks+' two-course tester checks passed');
})().catch(err=>{console.error(err.message);process.exitCode=1}).finally(()=>b?.close());