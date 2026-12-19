'use strict';
// Exercise the same buttons used on mobile. The pilot, journal, campaign
// save and incoming missiles are local fixtures in a disposable Chrome page.
const assert=require('node:assert/strict'),fs=require('node:fs'),{browser}=require('./support.cjs');
const pause=n=>new Promise(r=>setTimeout(r,n));
(async()=>{
 const b=await browser({canvas:!process.env.SHAHAK_GPU,gpu:!!process.env.SHAHAK_GPU});
 const {send,ev,until,click}=b;
 const ui=k=>'[data-ak="'+k+'"]';
 const act=async k=>{await until('!!document.querySelector('+JSON.stringify(ui(k))+')');await click(ui(k));};
 const phase=k=>until("document.querySelector('.ak')?.dataset.phase==='"+k+"'",14000);
 const size=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
 const tap=async sel=>{
   const p=await ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});el.scrollIntoView({block:'center'});
    const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    if(!r.width||!el.contains(document.elementFromPoint(x,y)))throw Error('Unreachable '+el.outerHTML.slice(0,135));
    return {x,y,id:5};})()`);
   await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
   await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 };
 const shot=async k=>{
   if(!process.env.SHAHAK_SHOTS)return;
   fs.mkdirSync('dev/v45',{recursive:true});
   await pause(170);
   const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   fs.writeFileSync('dev/v45/'+k+'.png',Buffer.from(data,'base64'));
 };
 let n=0;
 const check=(what,ok)=>{assert.ok(ok,what);console.log(++n,what);};
 const clean=async name=>{
   const leaks=await ev(`(()=>{
    const g=document.querySelector('.ak');
    const labels=[g.innerText,...[...g.querySelectorAll('[title],[placeholder],[aria-label]')].flatMap(el=>[el.title,el.placeholder,el.ariaLabel])];
    return labels.filter(s=>/[א-ת]/.test(String(s).replaceAll('עברית',''))).map(s=>s.match(/.{0,14}[א-ת].{0,40}/)?.[0]);
   })()`);
   assert.deepEqual(leaks,[],name+' language leak '+leaks);
 };
 const journal=()=>ev("JSON.stringify([Store.all(),Store.drafts(),Workspace.all(),document.documentElement.lang,document.documentElement.dir])");
 const ready=async()=>{await click('[data-topact=shahak]');await phase('hangar');};
 try{
   await size(844,390);
   await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
   const before=await journal();
   await ev(`(()=>{
     const setup={area:1,formation:1,stars:[2,3,2,2,1,1]};
     Insignia.pilot().saveOperations(setup);
     localStorage.setItem('sortie:shahak:v1',JSON.stringify({quick:284,language:'he'}));
     window.voiceLog=[];window.radioDecodes=0;window.sampleCount=0;
     const decode=AudioContext.prototype.decodeAudioData,play=AudioBufferSourceNode.prototype.start;
     AudioContext.prototype.decodeAudioData=function(...a){
       return decode.apply(this,a).then(buf=>{if(buf.duration>10)window.radioDecodes++;return buf;});
     };
     AudioBufferSourceNode.prototype.start=function(...a){
       sampleCount++;if(this.buffer?.duration>10&&a.length===3)voiceLog.push([a[1],a[2]]);
       return play.apply(this,a);
     };
   })()`);
   await ready();await shot('he-deck');
   check('one named Settings entry even at phone width',await ev("document.querySelectorAll('[data-ak=settings]').length===1&&document.querySelector('[data-ak=settings]').ariaLabel==='הגדרות'"));
   await tap(ui('settings'));await phase('settings');await shot('he-general');
   await tap(ui('langEN'));await until("document.querySelector('.ak').lang==='en'");
   await clean('general');await shot('en-general');
   check('only Shahak switches direction, with four sections',await ev("document.querySelector('.ak').dir==='ltr'&&document.querySelectorAll('.ak-config nav button').length===4&&document.documentElement.lang==='he'"));
   for(const k of ['help','records']){
     await act(k);await phase(k);await clean(k);await shot('en-'+k);await act('return');await phase('settings');
   }
   for(const k of ['display','controls','sound']){
     await tap(ui('pref-'+k));await clean(k);await shot('en-'+k);
   }
   if(await ev("document.querySelector('[data-ak=audio]').ariaChecked!=='true'"))await tap(ui('audio'));
   await until("radioDecodes===1");
   await tap(ui('radio'));
   check('radio can be disabled while effects remain enabled',
     await ev("document.querySelector('[data-mix=voice]').disabled&&!document.querySelector('[data-mix=fx]').disabled"));
   await tap(ui('radio'));await until('voiceLog.length>0');
   await ev("for(const [k,v] of [['voice',66],['fx',47]]){const sl=document.querySelector('[data-mix='+k+']');sl.value=v;sl.dispatchEvent(new Event('input',{bubbles:true}))}");
   check('English clips actually decode and play through Web Audio',await ev('sampleCount>0&&voiceLog.length===1&&Object.values(WingRadio.clips).flat().some(([t,d])=>t===voiceLog[0][0]&&d===voiceLog[0][1])'));
   await act('return');await phase('hangar');await clean('deck');await shot('en-deck');
   await act('rank');await clean('rank');await shot('en-rank');await act('return');
   await act('setup');await clean('setup');await shot('en-setup');await act('dropSetup');
   await act('bay');await clean('hangar');await shot('en-hangar');await act('equip');await phase('hangar');
   await act('campaign');await phase('campaign');await clean('campaign chapter two');await shot('en-chapter');
   check('six earned missions unlock chapter two without changing earlier stars',await ev("document.querySelector('[data-ak=mission6]')?.ariaPressed==='true'&&document.querySelector('[data-ak=mission7]').disabled&&document.querySelector('.ak-medals').innerText.includes('11 / 108')"));
   for(let i=2;i<6;i++){await act('arcNext');await clean('chapter '+(i+1));}
   check('chapter six previews mission 36 and does not allow skipping ahead',await ev("document.querySelector('[data-ak=mission35]').disabled&&!document.querySelector('[data-ak=goMission]')&&WingSim.missions.every(m=>[m.name,m.text].every(t=>t&&WingLanguage.t(t)!==t&&!/[א-ת]/.test(WingLanguage.t(t))))"));
   await shot('en-locked');await act('arcCurrent');await act('menu');
   await act('flag');await phase('squad');await clean('flag');
   for(const n of [2,3,4]){await tap(ui('seats'+n));await until("document.querySelector('[data-ak=seats"+n+"]').ariaPressed==='true'");}
   await shot('en-flag');await act('menu');
   await act('exit');await until('!Arena.active()');
   check('sound levels and locale persist separately from scores',await ev("(()=>{const s=JSON.parse(localStorage.getItem('sortie:shahak:v1'));return s.quick===284&&s.voice===66&&s.fx===47&&s.language==='en'&&s.radio;})()"));
   await ready();await phase('hangar');await clean('reopen');
   await ev(`(()=>{
     const camera=WingWorld.camera,advance=WingSim.tick;
     window.tracks=[];window.stages=[];window.canvasText=[];
     WingWorld.camera=(s,v,...args)=>{
       window.sim=s;window.opt=v;
       const c=window.view=camera(s,v,...args);
       if(!v.menu)tracks.push(c.seat);
       return c;
     };
     const text=CanvasRenderingContext2D.prototype.fillText;
     CanvasRenderingContext2D.prototype.fillText=function(...a){
       if(this.canvas.classList.contains('ak-hud'))canvasText.push(a[0]);
       return text.apply(this,a);
     };
     WingSim.tick=(s,i)=>{
       if(!window.frozen||i.flare||window.stepOnce){advance(s,i);window.stepOnce=false;}
     };
     window.inject=(ok,key)=>{
       const s=sim,S=WingSim;
       window.frozen=true;window.canvasText=[];
       Object.assign(s.u,{health:100,flareCount:5,flareWait:0,safe:0,shield:0,respawn:0});
       const r={key,born:s.tick,owner:s.enemies.at(-1),target:s.u,p:S.add(s.u.p,[0,0,-330]),dir:[0,0,1],speed:435,path:[],age:.99,life:4};
       let dial;
       do dial=S.timing(s.seed,r.key,--r.born,s.tick);while(dial.ok!==ok);
       s.rockets=[r];s.warning={...S.threat(s.u,r.p,[0,0,435],r.owner),dial};
       stages.push([dial.center,dial.needle,S.timeScale(s)]);
     };
   })()`);
   await act('flag');await act('seats4');await act('goTeam');await phase('flight');
   await until('sim.tick>4');await clean('4v4');
   check('4v4 against AI has eight pilots and two bases',await ev("sim.actors.length===8&&sim.flags.length===2&&sim.goal===3&&sim.points.join()==='0,0'"));
   await shot('en-flags-flight');
   await act('view');await until('opt.enter===1&&view.seat===1');
   check('camera traverses intermediate 3D positions entering the jet',await ev("tracks.some(n=>n>0&&n<1)&&opt.cockpit"));
   await until('WingCockpit.warm(opt.id).naturalWidth>0');await shot('en-cockpit');
   check('seven distinct airframe panels decode at full resolution',await ev(`(async()=>{
     const panels=WingModels.roster.map(id=>WingCockpit.warm(id));await Promise.all(panels.map(p=>p.decode()));
     return new Set(panels.map(p=>p.src)).size===7&&panels.every(p=>p.naturalWidth>=1200&&p.naturalHeight>=400);
   })()`));
   await act('map');await clean('flag map');await shot('en-map');
   await click('.ak-map-full [data-ak=map]');await tap(ui('pause'));await phase('paused');
   const tick=await ev('sim.tick');await clean('pause');await shot('en-pause');
   await tap(ui('settings'));await phase('settings');await act('pref-display');await act('calm');await act('return');
   await phase('paused');await act('resume');await phase('flight');
   check('changing view with reduced motion is instant',await ev("(()=>{document.querySelector('[data-ak=view]').click();return opt.calm&&!opt.cockpit&&!opt.enter;})()"));
   await act('pause');await phase('paused');await act('settings');await act('pref-general');await act('langHE');await act('return');
   check('language also changes while paused without advancing gameplay',await ev("document.querySelector('.ak').lang==='he'&&document.querySelector('.ak-stop').innerText.includes('הטיסה בהשהיה')&&sim.tick<"+(tick+32)));
   await act('settings');await act('pref-general');await act('langEN');await act('return');await act('resume');
   await phase('flight');await clean('resumed flight');
   await ev('inject(true,8)');await until("document.querySelector('[data-hold=flare].perfect')&&canvasText.includes('Now')");
   await shot('en-flare-ready');await tap('[data-dial]');
   await until("sim.u.flareCount===4&&!sim.warning");
   check('tapping the dial in the moving green sector diverts the missile',await ev("sim.u.health===100&&sim.dodges===1&&sim.rockets.every(r=>r.target!==sim.u)"));
   await ev('window.stepOnce=true');await until('!stepOnce&&!sim.flareHeld');
   await ev('inject(false,9)');await until("document.querySelector('[data-hold=flare].ready:not(.perfect)')&&canvasText.includes('Tap on green')");
   await shot('en-flare-early');await tap('[data-hold=flare]');
   await until('sim.u.health<100&&sim.u.flareCount===4');
   check('early touch takes an immediate hit and cannot retry the same missile',
     await ev("sim.u.health===64&&!sim.warning&&sim.dodges===1&&stages[0][0]!==stages[1][0]&&stages.every(a=>a[2]<1)&&WingSim.timeScale(sim)===1"));
   await act('pause');await phase('paused');await act('menu');await phase('hangar');
   await act('bay');await act('next');await act('discard');await phase('hangar');
   check('leaving the hangar preview restores the equipped plane',await ev("opt.id===0&&opt.solo"));
   await act('settings');await act('pref-display');await act('landscape');await act('return');
   for(const lang of ['en','he']){
     if(lang==='he'){await act('settings');await act('langHE');await act('return');}
     for(const screen of ['flag','campaign','team','setup']){
       await act(screen);
       for(const [width,height] of [[320,480],[354,702],[390,844],[428,926],[768,1024],[568,320],[844,390]]){
         await size(width,height);
         await ev('new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))');
         const issues=await ev(`(()=>{
           const panel=document.querySelector('.ak-ops');
           if(!panel)return ['no panel'];
           const wide=!!panel.closest('.ak-wide');
           const found=[...panel.querySelectorAll('header h2,header bdi,.ak-medals,header strong,footer button')]
             .filter(el=>el.offsetWidth&&(el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+3)).map(el=>el.innerText);
           if(panel.scrollWidth>panel.clientWidth+2)found.push('horizontal scroll');
           if(wide!==(innerWidth>innerHeight))found.push('unexpected orientation');
           // A scrolled chapter list can extend behind a footer. Intersect
           // with the clipping ancestors before comparing visible hit areas.
           const buttons=[...panel.querySelectorAll('button')].filter(n=>n.offsetWidth);
           const controls=buttons.map(n=>{
             const r=n.getBoundingClientRect().toJSON();
             for(let a=n.parentNode;a&&a!==panel.parentNode;a=a.parentNode){
               const style=getComputedStyle(a),box=a.getBoundingClientRect();
               if(style.overflowX!=='visible'){r.left=Math.max(r.left,box.left);r.right=Math.min(r.right,box.right);}
               if(style.overflowY!=='visible'){r.top=Math.max(r.top,box.top);r.bottom=Math.min(r.bottom,box.bottom);}
             }
             return r;
           }).filter(r=>r.bottom>r.top&&r.right>r.left);
           const scroll=panel.scrollTop;
           for(const n of buttons){
             n.scrollIntoView({block:'nearest',behavior:'instant'});
             const r=n.getBoundingClientRect();
             if(!n.contains(document.elementFromPoint(r.left+r.width*.5,r.top+r.height*.5)))found.push('unreachable '+n.dataset.ak);
           }
           panel.scrollTop=scroll;
           if(controls.some((a,i)=>controls.some((b,j)=>i<j&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)))found.push('button overlap');
           if(!wide){
             const blocks=Array.from(panel.children,n=>n.getBoundingClientRect());
             if(blocks.some((x,i)=>i&&x.top<blocks[i-1].bottom-1))found.push('section overlap');
           }
           return found;
         })()`);
         assert.deepEqual(issues,[],[lang,screen,width,height].join(' '));
       }
       await act(screen==='setup'?'dropSetup':'menu');
     }
   }
   check('56 portrait and landscape layouts keep both languages and controls in bounds',true);
   await act('exit');await until("!Arena.active()");
   check('journal, app language and direction preserved',before===await journal());
   assert.deepEqual(b.errors,[]);console.log(n+' game settings, audio, campaign, cockpit and countermeasure checks passed');
 }catch(e){
   console.error(e,b.errors.slice(0,1),await ev("[document.querySelector('.ak')?.dataset.phase,document.querySelector('.ak')?.innerText.slice(0,230)]"));
   await shot('v45-failed');throw e;
 }finally{b.close();}
})().catch(()=>process.exitCode=1);
