// Real browser SDK persistence and offline restoration; loopback emulators only.
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),esbuild=require(process.argv.includes('--duels')?'../worker/node_modules/esbuild':'esbuild');
const withDuels=process.argv.includes('--duels');
const {browser,root}=require('./support.cjs');
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8188'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9198')throw Error('Run via npm run test:rules');
let b,second,admin,mode='legacy',checks=0;
const config={projectId:'demo-sortie',apiKey:'demo-key',appId:'demo-app',authDomain:'demo-sortie.firebaseapp.com'};
function pass(s,v=true){assert.ok(v,s);checks++;console.log('PASS '+s);}
function bundle(legacy){
 let source=fs.readFileSync(path.join(root,'tools/firebase-adapter.mjs'),'utf8');
 if(withDuels)source=source.replace("const token=await auth.currentUser.getIdToken();","const token=window.testMatch.mock;")
   .replace("'https://sortie-shahak.yzgershon.workers.dev/'+path","window.testMatch.http.replace(/join$/,path)");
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
 const open=()=>browser({gpu:withDuels,source:(file,data)=>{
    if(withDuels&&file.endsWith('live-duel.js'))return data.toString().replace('new WebSocket(endpoint,','new WebSocket(window.testMatch.socket,');
    if(file.endsWith('index.html'))return data.toString().replace("connect-src 'self'","connect-src 'self' "+
      (withDuels?"http://127.0.0.1:* ws://127.0.0.1:*":"http://127.0.0.1:9198 http://127.0.0.1:8188"));
    return data;
  },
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
 // Different signed-in members exercise the real UI and SDK over loopback.
 const recipient=await open();
 try {
   await auth.createUser({uid:'sdk-friend',email:'recipient@example.test',emailVerified:false});
   await db.doc('access/sdk-friend').set({role:'cadet',active:true});
   await db.doc('cadets/sdk-friend').set({instructorId:'teacher',course:'mitkadem'});
   await recipient.ev(`window.CLOUD_CONFIG={enabled:true,firebase:${JSON.stringify(config)}};Cloud.acceptGoogle(JSON.stringify({sub:'google-recipient',email:'recipient@example.test',email_verified:true}),'recipient@example.test')`);
   await recipient.ev("Store.setCourse('mitkadem');" + start.replace('sdk-browser@example.test','recipient@example.test'));
   await recipient.until("Cloud.status().phase==='synced'",15000);
   const card=db.doc('friendCards/sdk-browser');
   pass('nonparticipant has no published card',!(await card.get()).exists);
   await b.click('[data-topact=friends]');
   await b.until("!!document.querySelector('[data-friend=new]')");
   const alias=await b.ev("document.querySelector('.friends__alias strong').textContent");
   // Stub just the platform picker, keeping both Firebase clients real.
   await b.ev("Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});Object.defineProperty(navigator,'share',{configurable:true,value:async p=>{window.sentViaPicker=p.url}});");
   await b.click('[data-friend=new]');
   await b.until("!!document.querySelector('.friends input[readonly]')");
   const hash=await b.ev("new URL(window.sentViaPicker).hash");
   pass('confirmed picker URL is the same single-use link shown in the UI',/^#\/friend\/[a-f0-9]{32}$/.test(hash)&&await b.ev("window.sentViaPicker===document.querySelector('.friends input[readonly]').value"));
   await b.click('.friends__close');
   await recipient.ev('location.hash='+JSON.stringify(hash));
   await recipient.until("!!document.querySelector('[data-friend=decline]')");
   pass('only the public callsign is shown on initial visit',await recipient.ev("document.querySelector('.friends').innerText.includes("+JSON.stringify(alias)+")&&!document.querySelector('.friends').innerText.includes('Private')"));
   const other=await recipient.ev("document.querySelector('[data-friend-name]').value");
   await recipient.click('[data-friend=submit]');
   await recipient.until("!!document.querySelector('[data-friend=remove0]')");
   assert.deepEqual((await card.get()).data(),{name:alias,briefs:1,best:0,tenths:12,rank:0});
   pass('two accounts join without a typed name or private profile',other.length>2&&(await db.doc('friendCards/sdk-friend').get()).data().name===other);
   pass('friend gets correct rounded hours from adjustment and no journal data',await recipient.ev("Store.count()===0&&document.querySelector('.friends dd').textContent==='1.2'"));
   await recipient.click('.friends__close');
   await b.ev("Store.set('hoursAdjust',90)");
   await second.until("Store.settings().hoursAdjust===90&&Cloud.status().phase==='synced'",15000);
   await b.until("Cloud.status().phase==='synced'&&Cloud.friends().list().then(d=>d.friends.length===1)");
   await recipient.until("Cloud.friends().list().then(d=>d.friends[0]?.tenths===15)",10000);
   pass('successful journal sync refreshes only shared totals');
   await recipient.click('[data-topact=friends]');await recipient.until("!!document.querySelector('[data-friend=remove0]')");
   // Exercise both ends of a round through buttons in two independent
   // Chrome profiles. The third browser keeps its journal session open.
   const {finishRound}=require('./arcade-fixture.cjs');
   const aSide=db.doc('friendLinks/sdk-browser/peers/sdk-friend');
   const bSide=db.doc('friendLinks/sdk-friend/peers/sdk-browser');
   await b.click('[data-topact=friends]');
   await b.until("!!document.querySelector('[data-friend=pilot0]')");
   await b.click('[data-friend=pilot0]');await b.click('[data-friend=fly]');
   const first=await finishRound(b,true);
   pass('finishing a game never sends a challenge or changes the shared best',first.score>0&&!(await aSide.get()).data().duel&&(await card.get()).data().best===0);
   await b.click('[data-ak=submit]');
   await b.until("!document.querySelector('.ak')&&!!document.querySelector('[data-friend=cancelGame]')",12000);
   await recipient.until("!!document.querySelector('[data-topact=friends].has-incoming')&&!!document.querySelector('.friends__pilot.has-challenge')",12000);
   const sent=(await aSide.get()).data().duel;
   assert.deepEqual(sent,(await bSide.get()).data().duel);
   assert.deepEqual(Object.keys(sent).sort(),['answer','createdAt','from','mode','score','seed','series']);
   pass('explicit share updates both edges and an already open Friends list',sent.score===first.score&&sent.seed===first.seed&&sent.answer===-1&&sent.mode==='combat');
   await second.until('Insignia.current()>115',12000);
   const rank=await b.ev('Insignia.info(Insignia.current()).index');
   await b.until("Cloud.friends().list().then(()=>true)");
   assert.deepEqual((await card.get()).data(),{name:alias,briefs:1,best:first.score,tenths:15,rank});
   pass('game XP follows this account to a second browser only',await b.ev('Insignia.current()')===await second.ev('Insignia.current()')&&await recipient.ev('Insignia.current()')===0);
   await recipient.click('[data-friend=pilot0]');await recipient.click('[data-friend=fly]');
   const reply=await finishRound(recipient,false);
   pass('recipient gets the same seed and a private choice to share',reply.seed===first.seed&&reply.score===0&&(await aSide.get()).data().duel.answer===-1);
   await recipient.click('[data-ak=submit]');
   const ready="!document.querySelector('.ak')&&!!document.querySelector('.friends__versus')&&!document.querySelector('.has-incoming')";
   await recipient.until(ready,12000);await b.until(ready,12000);
   pass('each account sees its own outcome while both sheets remain open',
     await recipient.ev("document.querySelector('.friends__duel').textContent.includes(T.friendLoss)&&Store.count()===0")&&
     await b.ev("document.querySelector('.friends__duel').textContent.includes(T.friendWin)&&Store.count()===1"));
   assert.deepEqual((await aSide.get()).data(),(await bSide.get()).data());
   assert.deepEqual((await aSide.get()).data().duel.series,[1,0,0]);
   pass('zero score is a completed game and never affects the other pilot’s best',(await aSide.get()).data().duel.answer===0&&(await card.get()).data().best===first.score);
   const localRecord="Array.from(document.querySelectorAll('.friends__series bdi'),e=>Number(e.textContent))";
   assert.deepEqual(await b.ev(localRecord),[1,0,0]);assert.deepEqual(await recipient.ev(localRecord),[0,1,0]);
   // Flip the roles. The game type and seed are locked for the second pilot.
   await recipient.click('[data-friend=fly]');await recipient.until("!!document.querySelector('[data-ak=circuit]')");
   await recipient.click('[data-ak=circuit]');
   const race=await finishRound(recipient,false);
   await recipient.click('[data-ak=submit]');
   await recipient.until("!document.querySelector('.ak')&&!!document.querySelector('[data-friend=cancelGame]')",12000);
   await b.until("!!document.querySelector('[data-friend=fly]')&&!!document.querySelector('[data-topact=friends].has-incoming')",12000);
   await b.click('[data-friend=fly]');await b.until("!!document.querySelector('.ak-versus')");
   pass('a rematch can switch to gates and the recipient cannot change modes',race.mode==='circuit'&&await b.ev("!document.querySelector('[data-ak=combat]')&&document.querySelector('.ak-versus').innerText.includes(T.friendCircuit)"));
   const replyRace=await finishRound(b,false);
   assert.equal(replyRace.seed,race.seed);assert.equal(replyRace.score,race.score);
   await b.click('[data-ak=submit]');await b.until(ready,14000);await recipient.until(ready,14000);
   assert.deepEqual(await b.ev(localRecord),[1,0,1]);assert.deepEqual(await recipient.ev(localRecord),[0,1,1]);
   pass('a tied gate race increments the draw counter and retains both standings',await b.ev("document.querySelector('.friends__duel').textContent.includes(T.friendTie)"));
   if(withDuels)await require('./duel-friends.cjs')(b,recipient,aSide,bSide,pass);
   await b.click('.friends__close');
   await recipient.click('[data-friend=back]');await recipient.until("!!document.querySelector('[data-friend=remove0]')");
   await recipient.click('[data-friend=remove0]');await recipient.click('[data-friend=remove]');
   await recipient.until("!!document.querySelector('[data-friend=new]')&&!document.querySelector('.friends__pilot')");
   assert.equal(await recipient.ev('Cloud.friends().list().then(d=>d.friends.length)'),0);
   pass('either user can end sharing without affecting flight history',await b.ev("Cloud.friends().list().then(d=>!d.friends.length&&Store.count()===1)"));
   assert.deepEqual(recipient.errors,[]);
   await b.ev("Store.set('hoursAdjust',71)");
   await second.until("Store.settings().hoursAdjust===71&&Cloud.status().phase==='synced'",15000);
 } catch (error) {
   console.error('Local recipient view',await recipient.ev("[document.querySelector('.friends')?.innerText,document.querySelector('.ak')?.innerText,Cloud.status().phase,window.finishedRound]"),recipient.errors);
   console.error('Local challenge state',(await db.doc('friendLinks/sdk-friend/peers/sdk-browser').get()).data()?.duel);
   throw error;
 } finally { recipient.close(); }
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
