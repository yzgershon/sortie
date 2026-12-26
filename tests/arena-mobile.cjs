'use strict';
// Real touch events in an isolated Chromium profile. The local Firebase and
// game service fixtures cover the two-account side in duel-friends.cjs.
const {browser}=require('./support.cjs'),{finishRound}=require('./arcade-fixture.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
  const b=await browser({gpu:true}),ev=b.ev;
  const ui=k=>'[data-ak="'+k+'"]',friend=k=>'.ak-social [data-friend="'+k+'"]';
  const present=sel=>b.until('!!document.querySelector('+JSON.stringify(sel)+')?.offsetWidth',13000);
  const phase=p=>b.until("document.querySelector('.ak')?.dataset.phase==="+JSON.stringify(p),18000);
  const layout=()=>ev("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
  const center=async sel=>ev(`(()=>{
    const el=document.querySelector(${JSON.stringify(sel)}),r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    if(!el.contains(document.elementFromPoint(x,y)))throw Error("Obstructed "+${JSON.stringify(sel)}+' at '+[x,y]);
    return {x,y,id:1};
  })()`);
  const touch=(type,points=[])=>b.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:points});
  async function tap(sel){
    await present(sel);await layout();
    await touch('Start',[await center(sel)]);await touch('End');
  }
  const ak=k=>tap(ui(k)),pilot=k=>tap(friend(k));
  let n=0;
  async function check(label,q){assert.ok(typeof q==='string'?await ev(q):q,label);console.log(++n,label);}
  async function screen(width,height,pads){
    await b.send('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:1});
    await ev("['t','b','l','r'].forEach((k,i)=>document.querySelector('.ak').style.setProperty('--ak-safe-'+k,"+JSON.stringify(pads)+"[i]+'px'))");
    await layout();
  }
  const esc=async()=>{
    for(const type of ['keyDown','keyUp'])await b.send('Input.dispatchKeyEvent',{type,code:'Escape',key:'Escape',windowsVirtualKeyCode:27});
  };
  try{
    await check('installed apps allow sensor rotation',JSON.parse(fs.readFileSync(path.join(__dirname,'..','manifest.webmanifest'))).orientation==='any');
    await b.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    await ev(`(async()=>{
      const peer={id:'p',name:'<b>דניאל</b>',best:730,tenths:315,briefs:12,token:'test'};
      const data={name:'בז',pending:[],friends:[peer]};
      window.testPeer=peer;window.testRoster=data;window.offers=[];
      window.service={uid:'test',list:async()=>data,refresh:async()=>true,
        watchIncoming:fn=>{window.notice=fn;fn([],'0');return ()=>{window.notice=null;};},
        challenge:async(id,token,seed,score,mode)=>{offers.push({id,token,seed,score,mode});peer.round={seed,score,mode,mine:true,answer:-1,expires:Date.now()+86400000};},
        create:async name=>'d'.repeat(32)};
      Cloud.friends=()=>service;
      await Store.save({id:'local',stage:'brief',flownAt:Store.todayISO(),answers:{q_subject:'Private subject'}});
      await Friends.refresh(()=>({tenths:0,briefs:1}));
      localStorage.setItem('sortie:shahak:v1',JSON.stringify({combat:1222,'combat:1':2846,'circuit:2':495}));
    })()`);
    await tap('[data-topact=shahak]');await phase('hangar');
    await check('upright rotation cue names the gesture in Hebrew',`document.querySelector('.ak-phone-hint')?.textContent.includes('סובבו את הטלפון לרוחב')`);
    await tap('.ak-phone-hint');
    await ev(`(()=>{
      const camera=WingWorld.camera;
      WingWorld.camera=(s,o,w,h)=>{window.sim=s;window.opts=o;window.bounds=[w,h];return camera(s,o,w,h);};
    })()`);
    await screen(390,844,[54,34,0,0]);
    await ev("window.dispatchEvent(new Event('orientationchange'))");await layout();
    await check('phones open sideways with a locked portrait viewport and no tap',
      "document.querySelector('.ak-screen').dataset.turn==='1'&&innerWidth<innerHeight");
    await ak('direction');await check('the hangar can flip to the other hand',"document.querySelector('.ak-screen').dataset.turn==='-1'");
    await ak('landscape');await check('portrait play stays available',"bounds.join()==='390,844'");
    await ak('landscape');await check('turning sideways again remembers the chosen side',"opts.safeRight===54");
    await ak('direction');
    await check('automatic landscape keeps the notch and home bar outside controls',
      "bounds.join()==='844,390'&&opts.safeLeft===54&&opts.safeRight===34&&opts.safeTop===0&&document.querySelector('.ak').classList.contains('ak-wide')");
    await ak('settings');await ak('records');
    await check('earlier scores are shown separately across all three levels',
      "[...document.querySelectorAll('.ak-records td')].map(t=>t.textContent).join('|')==='—|—|—|1,222|—|—|—|2,846|—|—|495|—'");
    await esc();await phase('settings');
    await ak('tips');await ak('pref-controls');await ak('sens2');await ak('pref-display');await ak('camera');await ak('direction');
    await check('the other landscape direction swaps the safe edges and keeps preferences',
      "opts.safeRight===54&&opts.safeLeft===34&&JSON.parse(localStorage.getItem('sortie:shahak:v1')).sensitivity===2");
    await ak('return');await phase('hangar');
    await ak('start');await phase('flight');
    await check('flight begins in cockpit with instructional tips hidden',"opts.cockpit&&document.querySelector('.ak-guide').hidden");
    async function steer(sign){
      // The logical left half is at the top or bottom in locked portrait.
      const a={id:1,x:195,y:sign>0?210:634},fire={...await center('[data-hold=fire]'),id:2};
      await touch('Start',[a]);await touch('Start',[a,fire]);
      // A logical right and up turn with the device held on either side.
      await touch('Move',[{...a,x:a.x+sign*12,y:a.y+sign*27},fire]);
      await b.until('opts.input.x>.44&&opts.input.y>.2&&opts.input.fire');
      await touch('End');await b.until('!opts.input.x&&!opts.input.y&&!opts.input.fire');
      await check('two fingers steer and fire in '+(sign<0?'left':'right')+' landscape',true);
      // The same physical tap is on opposite sides after a half turn.
      const point={id:4,x:212,y:255};
      for(const direction of [-sign,0]){
        for(let i=0;i<2;i++){await touch('Start',[point]);await touch('End');}
        await check('rotated double tap sets the correct camera direction '+direction,
          'opts.glance==='+direction+'&&!sim.u.spin&&!opts.input.x&&!opts.input.y');
      }
    }
    await steer(-1);
    await ak('pause');await phase('paused');
    await ak('settings');await ak('pref-display');await ak('direction');await ak('return');await phase('paused');
    await ak('resume');await phase('flight');await steer(1);
    await ev('window.activeFlight=sim;window.before=sim.missilesFired');
    await touch('Start',[await center('[data-hold=lock]')]);await b.until('opts.input.lock');
    await screen(844,390,[0,21,48,48]);await touch('Cancel');
    await check('physical rotation cancels held weapons without firing or double rotation',
      "sim===activeFlight&&bounds.join()==='844,390'&&!opts.input.lock&&!sim.u.lock&&sim.missilesFired===before&&document.querySelector('.ak-screen').dataset.turn==='0'");
    await screen(390,844,[54,34,0,0]);await ak('pause');await phase('paused');await ev('window.tick=sim.tick;notice([Date.now()+30000],"new")');
    await check('a new invitation lights the challenge control without opening a sheet',
      "document.querySelector('[data-ak=challenge]').classList.contains('ak-incoming')&&!document.querySelector('#sheet').open");
    await ak('challenge');await phase('friends');await present(friend('pilot0'));
    await check('game picker stays in the same protected surface and excludes journal content',
      "Arena.active()&&Arena.canStartMatch()&&accountEditing()&&!document.querySelector('.ak').innerText.includes('Private subject')&&!document.querySelector('.ak-social [data-friend=remove0]')");
    await pilot('pilot0');await present(friend('fly'));
    await check('an alias is always text and opening the card sends nothing',
      "!document.querySelector('.ak-social-title b')&&document.querySelector('.ak-social-title').innerText.includes('<b>')&&!offers.length");
    await pilot('fly');await phase('hangar');
    await check('fixed-rule play takes over without opening a second renderer or friend picker',
      "!Arena.canStartMatch()&&sim!==activeFlight&&sim.level===0&&document.querySelectorAll('.ak-world').length===1&&!document.querySelector('[data-ak=challenge]')");
    await ak('circuit');const score=await finishRound(b,false);
    await check('a finished challenge is private until submission',!await ev('offers.length'));
    // The result card slides into place. Use its final touch coordinates.
    await ev("Promise.all(document.querySelector('[data-ak=submit]').closest('.ak-card').getAnimations().map(a=>a.finished)).then(()=>true)");
    await ak('submit');await phase('friends');await present(friend('cancelGame'));
    assert.deepEqual(await ev('offers'),[{id:'p',token:'test',seed:score.seed,score:score.score,mode:'circuit'}]);
    await check('exactly one score reaches the chosen friend and the card is restored',true);
    await ev("for(let i=1;i<24;i++)testRoster.friends.push({...testPeer,id:'pilot'+i,name:'טייס '+i,round:null})");
    await esc();await present(friend('pilot0'));await layout();
    const roster=".ak-social .ak-roster";
    const box=await ev("document.querySelector('"+roster+"').getBoundingClientRect().toJSON()");
    const swipe=i=>({x:box.x+box.width*(.2+.06*i),y:box.y+box.height*.32,id:1});
    await touch('Start',[swipe(0)]);
    for(let i=1;i<=10;i++)await touch('Move',[swipe(i)]);
    await touch('End');await layout();
    await check('a swipe along the rotated menu scrolls a long pilot roster',
      "document.querySelector('.ak-roster').scrollTop>30");
    await ev("document.querySelector('.ak-roster').scrollTop=9999");
    await pilot('pilot22');await present(friend('fly'));
    await ev("testRoster.friends.unshift(testRoster.friends.pop())");
    await esc();await present(friend('pilot23'));await layout();
    await check('Back returns to the same pilot after the roster reorders',
      "document.activeElement.dataset.friend==='pilot23'&&document.querySelector('.ak-roster').scrollTop>100&&document.activeElement.innerText.includes('טייס 22')");
    await center(friend('pilot23'));await esc();await phase('paused');
    await check('the solo round survived the challenge at the same tick and camera',
      "sim===activeFlight&&sim.tick===tick&&opts.cockpit&&bounds.join()==='844,390'");
    await ak('settings');await ak('pref-display');await ak('landscape');await ak('return');await check('the portrait setting restores the upright layout',"bounds.join()==='390,844'");
    await ak('resume');await phase('flight');await b.until('sim.tick>tick');
    await ev('sim.limit=sim.time+.12');await phase('result');
    await ev("window.resultText=document.querySelector('.ak-points').innerText;testRoster.friends=[]");
    await ak('challenge');await present(friend('add'));
    await check('empty state includes an invitation option',await ev("!!document.querySelector('.ak-no-pilots')"));
    await pilot('add');await present(friend('new'));await tap('.ak-social .friends__close');await phase('result');
    await check('exiting the picker retains the result without auto-sharing',
      "document.querySelector('.ak-points').innerText===resultText&&offers.length===1");
    await ev("Cloud.friends=()=>{throw Error('SYNC_REQUIRED')}");
    await ak('challenge');await present(friend('retry'));
    await check('offline challenges are recoverable and keep the result',await ev('Arena.active()'));
    await ev('testPeer.round=null;testRoster.friends=[testPeer];Cloud.friends=()=>service');
    await pilot('retry');await pilot('pilot0');await pilot('fly');await phase('hangar');
    await b.route('settings','[data-act]');await b.until('!Arena.active()');
    await check('navigation tears down both layers without changing the log or submitting a second score',
      "!document.querySelector('.shahak-shell')&&Store.get('local').answers.q_subject==='Private subject'&&offers.length===1");
    assert.deepEqual(b.errors,[]);
    console.log(n+' landscape and in-game challenge checks passed');
  }catch(err){
    console.error('Local state',await ev("([document.querySelector('.ak')?.dataset.phase,document.querySelector('.ak')?.innerText?.slice(-160),window.bounds,window.opts?.input])").catch(()=>null),b.errors.slice(0,1));
    throw err;
  }finally{b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
