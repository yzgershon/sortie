// Real browser SDK persistence and offline restoration; loopback emulators only.
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),esbuild=require('esbuild');
const {browser,root}=require('./support.cjs');
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8188'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9198')throw Error('Run via npm run test:rules');
let b,second,admin,mode='legacy',checks=0;
const config={projectId:'demo-sortie',apiKey:'demo-key',appId:'demo-app',authDomain:'demo-sortie.firebaseapp.com'};
function pass(s,v=true){assert.ok(v,s);checks++;console.log('PASS '+s);}
function bundle(legacy){
 let source=fs.readFileSync(path.join(root,'tools/firebase-adapter.mjs'),'utf8');
 if(legacy)source=source.replace('initializeAuth, indexedDBLocalPersistence,','getAuth, initializeAuth, indexedDBLocalPersistence,').replace('initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] })','getAuth(app)');
 source="import {connectAuthEmulator} from 'firebase/auth';import {connectFirestoreEmulator} from 'firebase/firestore';\n"+source;
 source=source.replace('const db = getFirestore(app);',"const db = getFirestore(app);connectAuthEmulator(auth,'http://127.0.0.1:9198',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8188);");
 return esbuild.buildSync({stdin:{contents:source,resolveDir:root,loader:'js'},bundle:true,write:false,format:'iife',target:['safari16','chrome110']}).outputFiles[0].text;
}
(async()=>{
 const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),{getAuth}=require('firebase-admin/auth');
 admin=initializeApp({projectId:'demo-sortie'},'browser-operator');const db=getFirestore(admin),auth=getAuth(admin);
 await auth.createUser({uid:'sdk-browser',email:'sdk-browser@example.test',emailVerified:false});
 await db.doc('access/sdk-browser').set({role:'cadet',active:true});
 await db.doc('cadets/sdk-browser').set({instructorId:'teacher',course:'mitkadem'});
 const bundles={legacy:bundle(true),current:bundle(false)};
 const open=()=>browser({source:(file,data)=>file.endsWith('index.html')?data.toString().replace("connect-src 'self'","connect-src 'self' http://127.0.0.1:9198 http://127.0.0.1:8188"):data,
  respond:(req,res,p)=>{if(p==='/js/firebase-adapter.js'){res.setHeader('Content-Type','text/javascript');res.end(bundles[mode]);return true;}}});
 b=await open();
 const user=await b.ev(`(async()=>{window.legacyAdapter=FirebaseAdapter(${JSON.stringify(config)});return legacyAdapter.signIn(JSON.stringify({sub:'google-browser',email:'sdk-browser@example.test',email_verified:true}));})()`);
 pass('browser legacy getAuth signs into the pre-provisioned Google account',user.uid==='sdk-browser'&&user.verified);
 await b.ev("window.previousSDK=true");mode='current';await b.send('Page.reload');
 await b.until("typeof previousSDK==='undefined'&&document.body.dataset.route==='home'");
 await b.ev(`window.CLOUD_CONFIG={enabled:true,firebase:${JSON.stringify(config)}}`);
 const restored=await b.ev("Cloud.verifySession('sdk-browser@example.test')");
 pass('new SDK initialization restores the existing IndexedDB identity',restored.uid==='sdk-browser'&&restored.verified);
 pass('server verification records a private offline receipt',await b.ev("JSON.parse(localStorage.getItem('sortie:verified-access')).uid==='sdk-browser'"));
 // Two isolated Chrome profiles, origins and real SDK instances. Seed ONLY
 // the v31 public envelope before the new site has ever visited the old one.
 const hash=text=>require('crypto').createHash('sha256').update(text).digest('hex');
 const flight={id:'legacy/1',stage:'brief',flownAt:'2026-10-04',answers:{q_subject:'AW 3'},course:'mitkadem',createdAt:1,updatedAt:1};
 const payload=await b.ev('CloudCore.canonical(CloudCore.project('+JSON.stringify(flight)+',Store.questions(true),null))');
 const old={payload,digest:hash(payload),receivedAt:new Date()};
 const lastUpload=new Date(old.receivedAt.getTime()+1);
 await db.doc('cadets/sdk-browser').update({lastSyncAt:lastUpload});
 const ref=db.doc('cadets/sdk-browser/flights/'+hash(flight.id));await ref.set(old);await ref.collection('revisions').doc(old.digest).set(old);
 const start=`localStorage.setItem('sortie:auth',JSON.stringify({email:'sdk-browser@example.test',exp:Date.now()+600000}));Cloud.start()`;
 await b.ev("Store.setCourse('mitkadem');"+start);
 await b.until("Cloud.status().phase==='synced'&&Store.count()===1");
 pass('new domain restores legacy training before old device opens',await b.ev("Store.get('legacy/1').answers.q_subject==='AW 3'&&document.body.textContent.includes('AW 3')"));
 second=await open();
 await second.ev(`window.CLOUD_CONFIG={enabled:true,firebase:${JSON.stringify(config)}};Cloud.acceptGoogle(JSON.stringify({sub:'google-browser',email:'sdk-browser@example.test',email_verified:true}),'sdk-browser@example.test')`);
 await second.ev(`Store.setCourse('mitkadem');Store.set('pilotProfile',{name:'Private Pilot',focus:'Private Focus',callsign:''});
   Store.addNextGoal('Private Goal');Store.saveDraft({draftNew:true,answers:{q_subject:'Private Draft'}},'brief');
   Workspace.saveNote({id:'mine',title:'Private Note',body:'Private Text'});Store.set('hoursAdjust',71);
   Store.set('theme','calm');Store.addQuestion({label:'Private question',type:'text'});${start}`);
 await second.until("Cloud.status().phase==='synced'",20000);
 await b.until("Workspace.note('mine')&&Store.readDraft(null)&&Store.settings().hoursAdjust===71&&Store.nextGoals().length===1&&Store.settings().theme==='calm'",20000);
 pass('old device fills new device with private items without reload',await b.ev("Store.readDraft(null).answers.q_subject==='Private Draft'&&Store.settings().pilotProfile.name==='Private Pilot'&&Store.settings().theme==='calm'&&Store.questions().some(q=>q.label==='Private question')"));
 pass('clean sign-in, restoring training and private writes preserve roster time',(await db.doc('cadets/sdk-browser').get()).get('lastSyncAt').toMillis()===lastUpload.getTime());
 const shared=await db.collection('cadets/sdk-browser/flights').get();
 pass('no private values appear in instructor records',shared.size===1&&!shared.docs[0].get('payload').includes('Private'));
 await b.ev("Workspace.saveNote({...Workspace.note('mine'),body:'newer'});Store.clearDraft(null);Store.removeNextGoal(Store.nextGoals()[0].id);Store.save({...Store.get('legacy/1'),answers:{q_subject:'AW 4'}})");
 await second.until("Workspace.note('mine').body==='newer'&&!Store.readDraft(null)&&!Store.nextGoals().length&&Store.get('legacy/1').answers.q_subject==='AW 4'",20000);
 pass('reverse direction handles edits and private deletions');
 await b.until("Cloud.status().phase==='synced'");
 pass('a saved flight edit advances the server upload date',(await db.doc('cadets/sdk-browser').get()).get('lastSyncAt').toMillis()>lastUpload.getTime());
 await second.ev("Store.remove('legacy/1')");
 await b.until("Store.count()===0&&Store.trash()[0].id==='legacy/1'",15000);
 await b.ev("Store.restore(Store.trash()[0].record)");
 await second.until("Store.count()===1&&!Store.trash().length&&Cloud.status().phase==='synced'",15000);
 pass('delete and undo converge on both devices');
 // Simulate a network transition in the app while keeping emulator traffic
 // on loopback. Concurrent edits should require a deliberate choice.
 await second.ev("Object.defineProperty(navigator,'onLine',{value:false,configurable:true});dispatchEvent(new Event('offline'));Workspace.saveNote({id:'mine',body:'my local version'})");
 await b.ev("Workspace.saveNote({id:'mine',body:'another version'})");
 await b.until("Cloud.status().phase==='synced'&&JSON.parse(localStorage.getItem('sortie:cloud-journal:sdk-browser')).privateAck[JSON.stringify(['notes','mine'])]");
 await b.ev("dispatchEvent(new Event('sortie:training-saved'))");
 const privateRef=db.doc('privateCadets/sdk-browser/items/'+hash(JSON.stringify(['notes','mine'])));
 for(let i=0;i<100&&!(await privateRef.get()).get('payload').includes('another version');i++)await new Promise(resolve=>setTimeout(resolve,100));
 assert((await privateRef.get()).get('payload').includes('another version'));
 await second.ev("Object.defineProperty(navigator,'onLine',{value:true,configurable:true});dispatchEvent(new Event('online'))");
 await second.until("Cloud.status().phase==='conflict'");
 await second.route('settings','[data-account-sync]:not([hidden])');
 await second.click('[data-act="account-sync"]');
 await second.until("document.querySelectorAll('.cloud-panel details').length===2");
 pass('cadet can compare both private versions in account settings',await second.ev("document.querySelector('.cloud-panel').textContent.includes('my local version')&&document.querySelector('.cloud-panel').textContent.includes('another version')&&!document.querySelector('.cloud-panel a[href*=instructor]')"));
 await second.click('.cloud-panel details:last-child summary');
 await second.click('.cloud-panel details:last-child button');
 await second.until("Cloud.status().phase==='synced'&&Workspace.note('mine').body==='another version'");
 pass('cadet resolves the conflict without instructor help');
 await second.ev("Cloud.signOut()");
 await b.ev("window.reloadingSync=true");await b.send('Page.reload');
 await b.until("typeof reloadingSync==='undefined'&&document.body.dataset.route==='home'");
 pass('restored local work survives a reload',await b.ev("Store.count()===1&&Store.get('legacy/1').answers.q_subject==='AW 4'&&Workspace.note('mine').body==='another version'&&!Store.readDraft(null)"));
 pass('no second device browser errors',!second.errors.length);
 // Browser metadata emulation is not a real Android/iOS device acceptance test.
 await b.send('Network.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'});
 await b.send('Network.setBlockedURLs',{urls:['http://127.0.0.1:9198/*','http://127.0.0.1:8188/*','https://*.googleapis.com/*','https://apis.google.com/*']});
 await b.ev('window.beforeOfflineRestore=true');await b.send('Page.reload');
 await b.until("typeof beforeOfflineRestore==='undefined'&&document.body.dataset.route==='home'");
 await b.ev(`window.CLOUD_CONFIG={enabled:true,firebase:${JSON.stringify(config)}};Object.defineProperty(navigator,'onLine',{value:false,configurable:true})`);
 const offline=await b.ev("Cloud.verifySession('sdk-browser@example.test')");
 pass('actual SDK restores verified offline access with network requests blocked',offline.offline&&offline.uid==='sdk-browser');
 pass('mobile initialization does not inject third-party scripts',await b.ev("!Array.from(document.scripts).some(s=>s.src.startsWith('https://'))"));
 await b.send('Network.setBlockedURLs',{urls:[]});await b.ev("Object.defineProperty(navigator,'onLine',{value:true,configurable:true})");
 await db.doc('access/sdk-browser').update({role:'instructor'});
 await db.doc('security/instructor').set({uid:'teacher'});
 pass('actual SDK rejects an instructor role not pinned to the owner',await b.ev("Cloud.verifySession('sdk-browser@example.test').then(()=>false,()=>true)"));
 pass('server denial invalidates offline access',await b.ev("!localStorage.getItem('sortie:verified-access')"));
 await b.ev('Cloud.signOut()');
 pass('no uncaught browser errors with the real SDK',b.errors.length===0);
 console.log(checks+' real browser SDK security checks passed');
})().catch(async e=>{console.error(e);for(const device of [b,second])if(device)console.log(await device.ev("JSON.stringify([Cloud.status(),Store.count(),Store.trash().length])").catch(()=>''),device.errors.slice(0,2));process.exitCode=1}).finally(async()=>{b?.close();second?.close();if(admin)await require('firebase-admin/app').deleteApp(admin);});
