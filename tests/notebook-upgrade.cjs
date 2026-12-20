// Actual v27, v28, v29, v30, v31, v32, v33, v34, v35, v36, v38, v39, v40, v41, v42, v43, v44, v44.1 or v45 service-worker update, disposable IndexedDB and synthetic records.
// No production origin, real account, image upload or API charge.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {browser,root}=require('./support.cjs');
const from45=process.argv.includes('--v45');
const from441=process.argv.includes('--v44.1');
const from44=from441||process.argv.includes('--v44');
const from43=process.argv.includes('--v43');
const from42=process.argv.includes('--v42');
const from41=process.argv.includes('--v41');
const from40=process.argv.includes('--v40');
const from39=process.argv.includes('--v39');
const maintenance=from44||from43||from42||from41||from40||from39||process.argv.includes('--v38');
const baseline=from45?'ee2b93c':from441?'5635a73':from44?'eb06376':from43?'7645138':from42?'ffb43cd':from41?'e3815b8':from40?'0f30a8f':from39?'74664b3':maintenance?'7c40577':process.argv.includes('--v36')?'484946e':process.argv.includes('--v35')?'8fb7487':process.argv.includes('--v34')?'ed48568':process.argv.includes('--v33')?'35fa2b6':process.argv.includes('--v32')?'4beda87':process.argv.includes('--v31')?'8819aa8':process.argv.includes('--v30')?'c5f95bb':process.argv.includes('--v29')?'1364871':process.argv.includes('--v28')?'c3c8c82':'5f86b85', current=JSON.parse(fs.readFileSync(path.join(root,'release-manifest.json'),'utf8')).version;
const old={};
for(const name of cp.execFileSync('git',['ls-tree','-r','--name-only',baseline],{cwd:root,encoding:'utf8'}).trim().split('\n')){
 if(/^(js\/|css\/|arcade\/|icons\/.*\.png$|index\.html$|sw\.js$|manifest\.webmanifest$|release-manifest\.json$)/.test(name))old[name]=cp.execFileSync('git',['show',baseline+':'+name],{cwd:root,maxBuffer:10*1024*1024});
}
const oldVersion=JSON.parse(old['release-manifest.json']).version;
const priorNotice=from45?'v45':from44?'v44':from43?'v43':maintenance?'v38':oldVersion==='sortie-v36'?'v31':oldVersion==='sortie-v30'?'v29':'v23';
let b,mode='old',broken=false,checks=0;
const check=(name,value)=>{assert.ok(value,name);console.log('PASS '+name);checks++;};
const snapshot="JSON.stringify({flights:Store.all(),questions:Store.questions(true).filter(q=>!['q_departure','q_self_grade'].includes(q.id)),shelf:Store.nextGoals(),workspace:Workspace.all(),profile:Store.settings().pilotProfile,course:Store.courseId()})";
async function update(){return b.ev(`(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();const w=r.installing;if(!w)return r.waiting?'installed':'unchanged';return new Promise(resolve=>{const check=()=>{if(['installed','redundant'].includes(w.state))resolve(w.state)};w.addEventListener('statechange',check);check()})})()`);}
(async()=>{
 assert.notEqual(current,oldVersion,'Candidate needs its own cache version');
 b=await browser({worker:true,respond:(req,res,p)=>{if(mode==='new'&&broken&&p==='/js/app.js'){res.writeHead(503);res.end('synthetic interrupted release');return true;}},source:(file,data)=>mode==='old'?(old[path.relative(root,file).replace(/\\/g,'/')]||data):data});
 await b.until('!!navigator.serviceWorker.controller');
 await b.ev(`(async()=>{
  Store.setCourse('mitkadem');Store.set('releaseSeen',${JSON.stringify(priorNotice)});Store.set('startDismissed',true);
  Store.updateQuestion('q_subject',{label:'נושא אישי'});Store.addQuestion({id:'custom',label:'שאלה אישית',type:'textarea',stage:'debrief'});
  await Store.save({id:'saved',flownAt:'2026-10-01',stage:'done',answers:{q_subject:'בדיקת שדרוג',custom:'תשובה קיימת',q_goals:[{id:'g',text:'יעד קודם',status:'missed'}]}});
  await Store.save({id:'waiting',flownAt:'2026-10-02',stage:'brief',answers:{q_subject:'תדריך שמור'}});
  Store.saveDraft({id:'saved',answers:{q_subject:'טיוטת תחקיר פרטית'}},'debrief');Store.addNextGoal('יעד ממתין');
  const folder=Workspace.folder('תיקייה קיימת');Workspace.saveNote({title:'מחברת פרטית',body:'תוכן שנשמר',folder:folder.id,priority:2});
  Workspace.milestone({title:'אבן דרך',course:'mitkadem'});Store.set('pilotProfile',{name:'שם לבדיקה',callsign:'TEST',focus:'מיקוד'});
 })()`);
 const before=await b.ev(snapshot),savedDraft=await b.ev('JSON.stringify(Store.readDraft("saved","debrief"))');
 await b.route('brief','[data-q=q_subject]');await b.type('[data-q=q_subject]','טיוטה בזמן עדכון');await b.type('[data-goalinput=q_goals]','עוד לא לחצתי הוספה');
 await b.ev('window.oldEditingDocument=true');mode='new';broken=true;
 check('partial candidate download is rejected before replacing previous shell',await update()==='redundant');
 check('interrupted download preserves active unsaved form',await b.ev('window.oldEditingDocument===true'));
 await b.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});await b.send('Page.reload');
 await b.until("typeof oldEditingDocument==='undefined'&&!!document.querySelector('[data-goalinput=q_goals]')");
 check('previous version still opens offline with unfinished Add text',await b.ev("document.querySelector('[data-goalinput=q_goals]').value==='עוד לא לחצתי הוספה'"));
 await b.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});broken=false;await b.ev('window.waitingForUpdate=true');
 check('complete candidate waits while the cadet is editing',await update()==='installed');
 check('completed download does not replace the active form',await b.ev('window.waitingForUpdate===true'));
 await b.until("!!document.querySelector('.toast__b')");await b.click('.toast__b');
 await b.until("typeof waitingForUpdate==='undefined'&&!!document.querySelector('[data-notebook-import]')");
 check('both new fields are present exactly once',await b.ev("Store.questions(true).filter(q=>['q_self_grade','q_departure'].includes(q.id)).map(q=>q.role).sort().join()==='departure,selfGrade'"));
 check('flight history, custom questions, shelf, notebook, folders, milestones and profile are identical',await b.ev(snapshot)===before);
 check('separate saved-flight draft is identical',await b.ev('JSON.stringify(Store.readDraft("saved","debrief"))')===savedDraft);
 check('active brief and unfinished Add text survive activation',await b.ev("document.querySelector('[data-q=q_subject]').value==='טיוטה בזמן עדכון'&&document.querySelector('[data-goalinput=q_goals]').value==='עוד לא לחצתי הוספה'"));
 check('production endpoint is present in the verified candidate shell',await b.ev('NotebookImport.configured()'));
 await b.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});await b.ev('window.newDocument=true');await b.send('Page.reload');
 await b.until("typeof newDocument==='undefined'&&!!document.querySelector('[data-notebook-import]')");
 check('the installed app, Apple touch icon and shortcuts get the new icons offline',await b.ev(`(async()=>{
  const manifest=await (await fetch(document.querySelector('link[rel=manifest]').href)).json();
  const apple=document.querySelector('link[rel=apple-touch-icon]');
  const icons=[...manifest.icons,...manifest.shortcuts[0].icons,{src:apple.href,sizes:'180x180'},document.querySelector('link[rel=icon]')];
  const release=await (await caches.open(${JSON.stringify(current+'-shell')})).match('./release-manifest.json').then(r=>r.json());
  for(const {src,href,sizes} of icons){
    const url=new URL(src||href,document.baseURI), bytes=await (await fetch(url)).arrayBuffer();
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
    const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
    if(release.files['./icons/'+url.pathname.split('/').pop()]!==hash || image.width+'x'+image.height!==String(sizes))return false;
  }
  return manifest.icons.some(icon=>icon.purpose==='maskable');
 })()`));
 await b.click('[data-notebook-import]');await b.type('#scanText','בטיחות:\nתוספת לבדיקה');await b.click('[data-scan-parse]');
 await b.ev("document.querySelector('[data-scan-checked]').click()");await b.click('[data-scan-apply]');
 check('offline pasted text adds only to the draft',await b.ev("Store.readDraft().answers.q_safety_b==='תוספת לבדיקה'")&&await b.ev(snapshot)===before);
 check('current and previous verified caches remain available',await b.ev(`caches.keys().then(k=>k.includes(${JSON.stringify(oldVersion+'-shell')})&&k.includes(${JSON.stringify(current+'-shell')}))`));
 await b.route('next','#nextFlight');
 await b.click('#nextFlight [href="#/notebook"]');await b.until("!!document.querySelector('[data-newnote]')");
 check('original notebook is reachable from Next flight offline',await b.ev("document.querySelector('#noteRows').textContent.includes('מחברת פרטית')")&&await b.ev(snapshot)===before);
 await b.route('scan','#cameraTab');
 check('camera tab available offline without requesting a stream on reload',await b.ev("!document.querySelector('#cameraTab video').srcObject && document.querySelector('[data-paste]').checkVisibility() && !!document.querySelector('.capture__draft')"));
 await b.click('[data-paste]');await b.type('#scanText','יעדים:\nיעד מהמחברת');await b.click('[data-scan-parse]');
 await b.click('[data-scan-checked]');await b.click('[data-scan-apply]');await b.until("!!document.querySelector('[data-q=q_subject]')");
 check('offline camera-tab review preserves old draft, incomplete input and journal',await b.ev("Store.readDraft().answers.q_goals.some(g=>g.text==='יעד מהמחברת') && document.querySelector('[data-goalinput=q_goals]').value==='עוד לא לחצתי הוספה' && document.querySelector('[data-q=q_subject]').value==='טיוטה בזמן עדכון'") && await b.ev(snapshot)===before);
 await b.route('next','#nextFlight');
 await b.click('#nextFlight [href="#/brief"]');await b.until("!!document.querySelector('[data-q=q_subject]')");
 check('resuming an upgraded draft from Next flight preserves the edits',await b.ev("document.querySelector('[data-q=q_subject]').value==='טיוטה בזמן עדכון'&&Store.readDraft().answers.q_safety_b==='תוספת לבדיקה'"));
 check('an update does not interrupt editing or Next flight',await b.ev("!document.querySelector('#sheet').open")&&await b.ev('Store.settings().releaseSeen')===priorNotice);
 await b.route('home');
 if(!from45){
  await b.until("!!document.querySelector('#sheet[open] [data-release-close]')");
  await b.click('[data-release-close]');
 }
 check(from45?'renumbering v45 keeps the notice dismissed and preserves all data':'offline v45 notice dismisses on Home without a tour or data change',await b.ev("!document.querySelector('#sheet').open&&Store.settings().releaseSeen==='v45'&&!Tour.active()&&document.body.dataset.route==='home'")&&await b.ev(snapshot)===before);
 await b.ev('window.wasHome=true');await b.send('Page.reload');
 await b.until("typeof wasHome==='undefined'&&document.body.dataset.route==='home'");
 check('offline reopening respects the dismissal',await b.ev("!document.querySelector('#sheet').open&&Store.settings().releaseSeen==='v45'"));
 if(from45){
  const visibleVersion=current.slice('sortie-'.length);
  assert.match(visibleVersion,/^v\d+\.\d+\.\d+$/);
  await b.route('settings','.app-footer');
  check('Settings shows the dotted release while offline', (await b.ev("document.querySelector('.app-footer').textContent")).includes(visibleVersion));
  await b.route('whatsnew','.release__version');
  check('manual release notes show the current version',await b.ev("document.querySelector('.release__version').textContent")===visibleVersion);
  await b.click('[data-understood]');await b.until("document.body.dataset.route==='home'&&!document.querySelector('#sheet').open");
 }
 await b.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await b.click('[data-topact=shahak]');
 await b.until("!!document.querySelector('.ak[data-phase=hangar]')");
 check('an upgraded device can open the full game from verified cache offline',await b.ev("typeof WingModels==='object'&&typeof Shahak.mount==='function'&&!!document.querySelector('.ak-world')"));
 check('automatic landscape and in-game menu work from the updated offline shell',await b.ev("document.querySelector('.ak-screen').dataset.turn==='1'&&!!document.querySelector('[data-ak=settings]')"));
 await b.click('[data-ak=settings]');await b.click('[data-ak=langEN]');await b.click('[data-ak=return]');
 check('offline shell includes 36 missions, radio, controls and seven cockpit textures',
   await b.ev(`(async()=>{
     const images=[...WingModels.roster.map(id=>WingCockpit.warm(id)),...['actions','navigation','systems'].map(name=>{
       const art=new Image();art.src='arcade/'+name+'.webp';return art;
     })];
     await Promise.all(images.map(v=>v.decode()));
     return WingLanguage.english&&document.documentElement.lang==='he'&&images.length===10&&images.every(v=>v.naturalWidth>0)&&
       WingSim.missions.length===36&&!!WingRadio.clips.warning&&WingRadio.mp3.length>50000;
   })()`));
 await b.click('[data-ak=start]');await b.until("!!document.querySelector('.ak[data-phase=flight]')");
 await b.click('[data-ak=pause]');await b.click('[data-ak=exit]');
 check('flying offline never edits journal, profile or drafts',await b.ev(snapshot)===before&&await b.ev('JSON.stringify(Store.readDraft("saved","debrief"))')===savedDraft);
 check('no runtime exceptions',b.errors.length===0);
 console.log(checks+' '+oldVersion+' notebook release preservation checks passed');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>b?.close());
