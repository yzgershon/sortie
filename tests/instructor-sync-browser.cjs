// Reproduce the instructor-only v32 omission using the released client, then
// upgrade that origin without exporting or reseeding the original journal.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process'), esbuild = require('esbuild');
const {browser,root} = require('./support.cjs');
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8188' || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9198')
  throw Error('Local Auth and Firestore emulators required');
const config = {projectId:'demo-sortie',apiKey:'demo-key',appId:'demo-app',authDomain:'demo-sortie.firebaseapp.com'};
const uid='instructor-upgrade', email='instructor-upgrade@example.test', base='4beda87';
let phone, site, admin, old=true, checks=0;
function prior(name) {
  return cp.execFileSync('git',['show',base+':'+name],{cwd:root,encoding:'utf8',maxBuffer:5e6});
}
function bundle(source) {
  source = "import {connectAuthEmulator} from 'firebase/auth';import {connectFirestoreEmulator} from 'firebase/firestore';\n"+source;
  source = source.replace('const db = getFirestore(app);',"const db = getFirestore(app);connectAuthEmulator(auth,'http://127.0.0.1:9198',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8188);");
  assert(source.includes('connectAuthEmulator(auth,') && source.includes('connectFirestoreEmulator(db,'));
  return esbuild.buildSync({stdin:{contents:source,resolveDir:root,loader:'js'},bundle:true,write:false,format:'iife',target:['safari16','chrome110']}).outputFiles[0].text;
}
const versions=[bundle(fs.readFileSync(path.join(root,'tools/firebase-adapter.mjs'),'utf8')),bundle(prior('tools/firebase-adapter.mjs'))];
function open(isPhone) {
  return browser({
    source(file,data){
      const name=path.relative(root,file).split(path.sep).join('/');
      if (isPhone && old && (name==='index.html'||/^js\/.+\.js$/.test(name))) data=prior(name);
      if (name==='index.html') return data.toString().replace("connect-src 'self'","connect-src 'self' http://127.0.0.1:9198 http://127.0.0.1:8188");
      return data;
    },
    respond(req,res,name) {
      if(name!=='/js/firebase-adapter.js') return false;
      res.setHeader('Content-Type','text/javascript');res.end(versions[Number(isPhone&&old)]);return true;
    }
  });
}
function check(label,ok){assert.ok(ok,label);console.log('PASS '+label);checks++;}
async function connect(client,restore=false){
  await client.ev('window.CLOUD_CONFIG='+JSON.stringify({enabled:true,firebase:config}));
  if (restore) await client.ev('Cloud.verifySession('+JSON.stringify(email)+')');
  else {
    const credential=JSON.stringify({sub:'instructor-personal',email,email_verified:true});
    await client.ev('Cloud.acceptGoogle('+JSON.stringify(credential)+','+JSON.stringify(email)+')');
    await client.ev("localStorage.setItem('sortie:auth',"+JSON.stringify(JSON.stringify({email,exp:Date.now()+600000}))+")");
  }
  await client.ev('Cloud.start()');
  await client.until("Cloud.status().role==='instructor'&&['instructor','synced','conflict','error'].includes(Cloud.status().phase)",25000);
}
async function reload(client) {
  await client.ev('window.beforeUpdate=true');await client.send('Page.reload');
  await client.until("typeof beforeUpdate==='undefined'&&document.body.dataset.route==='home'");
  await connect(client,true);
}
const copy=`CloudCore.canonical({flights:Store.all(),draft:Store.readDraft(),profile:Store.settings().pilotProfile,
  course:Store.courseId(),questions:Store.questions(true),hours:Store.settings().hoursAdjust,
  notes:Workspace.all(),shelf:Store.nextGoals(),feedback:Workspace.feedbackDraft()})`;
(async()=>{
  admin=require('firebase-admin/app').initializeApp({projectId:'demo-sortie'},'instructor-operator');
  const db=require('firebase-admin/firestore').getFirestore(admin);
  await require('firebase-admin/auth').getAuth(admin).createUser({uid,email,emailVerified:false});
  await db.doc('access/'+uid).set({role:'instructor',active:true});
  await db.doc('security/instructor').set({uid});
  await db.doc('cadets/assigned-instructor-test').set({instructorId:uid,course:'mitkadem',name:'Test Cadet'});
  const own=db.collection('instructorAccounts/'+uid+'/flights');
  phone=await open(true);
  await phone.ev(`(async()=>{
    Store.setCourse('mitkadem');Store.set('hoursAdjust',45);
    Store.set('pilotProfile',{name:'Instructor',callsign:'test',focus:'focus'});
    Store.addQuestion({id:'customPersonal',label:'הערה אישית',type:'text',stage:'brief',hint:'hint'});
    await Store.save({id:'log/א',stage:'brief',flownAt:'2026-12-12',dismissed:{one:true},answers:{q_subject:'AW 3',customPersonal:'original text'}});
    await Store.save({id:'log/ב',stage:'done',flownAt:'2026-12-11',answers:{q_subject:'AW 2',q_minutes:45,q_self_grade:7.2}});
    Store.addNextGoal('goal');Store.saveDraft({draftNew:true,answers:{q_subject:'draft'},buffers:{waiting:'input'}});
    Workspace.saveNote({id:'note',body:'personal'});Workspace.saveFeedback({body:'unsent'});
  })()`);
  const before=await phone.ev(copy);
  await connect(phone);
  check('v32 instructor sign-in leaves both personal flights local',await phone.ev("Store.count()===2&&Cloud.status().phase==='instructor'")&&(await own.get()).empty);
  site=await open(false);await connect(site);
  check('opening the empty new site first cannot erase the phone history',await site.ev("Store.count()===0&&Cloud.status().phase==='synced'")&&await phone.ev(copy)===before);
  old=false;await reload(phone);
  await phone.until("Cloud.status().phase==='synced'&&!!localStorage.getItem('sortie:instructor-journal:instructor-upgrade')",20000);
  await site.until("Cloud.status().phase==='synced'&&Store.count()===2&&Workspace.note('note')&&Store.readDraft()&&Store.nextGoals().length===1",20000);
  check('same signed-in phone upgrades without a data reset',await phone.ev(copy)===before);
  check('all personal fields and both flights arrive in the already open second origin',await site.ev(copy)===before);
  check('personal records use only the scoped instructor collection',(await own.get()).size===2&&!(await db.doc('cadets/'+uid).get()).exists&&(await db.collection('cadets/'+uid+'/flights').get()).empty&&(await db.collection('privateCadets/'+uid+'/items').get()).empty);
  await site.route('settings','[data-act="cloud"]');
  await site.click('[data-act="cloud"]');
  await site.until("document.querySelector('[data-personal-count]')?.textContent.startsWith('2 ')");
  check('instructor sees personal sync count and completion',await site.ev("!!document.querySelector('.cloud-sync-stats')&&document.querySelector('.cloud-state').textContent===T.instructorEnglish.cloudStates.synced"));
  await site.route('instructor','.cloud-cadet');
  check('instructor dashboard contains assigned cadet only',await site.ev("document.querySelectorAll('.cloud-cadet').length===1&&!document.querySelector('#view').textContent.includes('AW 3')"));
  await site.ev("Store.save({...Store.get('log/א'),answers:{q_subject:'AW 4'}})");
  await phone.until("Store.get('log/א').answers.q_subject==='AW 4'",15000);
  check('edits at the new origin reach the original phone',true);
  await phone.ev("Workspace.saveNote({id:'note',body:'updated note'})");
  await site.until("Workspace.note('note').body==='updated note'");
  check('private note updates leave the instructor dashboard open',await site.ev("document.body.dataset.route==='instructor'&&!!document.querySelector('.cloud-cadet')"));
  await site.route('home','[href="#/progress"]');await reload(site);
  check('restored instructor history persists on reload',await site.ev("Store.count()===2&&Store.get('log/א').answers.q_subject==='AW 4'&&Workspace.note('note').body==='updated note'"));
  check('neither origin raised a browser exception',!site.errors.length&&!phone.errors.length);
  console.log(checks+' instructor account upgrade checks passed');
})().catch(async e=>{
  console.error(e.message);
  for(const client of [phone,site])if(client)console.log(await client.ev('JSON.stringify([Cloud.status(),Store.count()])').catch(()=>''),client.errors.length);
  process.exitCode=1;
}).finally(async()=>{phone?.close();site?.close();if(admin)await require('firebase-admin/app').deleteApp(admin);});
