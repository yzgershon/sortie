'use strict';
const assert=require('node:assert/strict'),{browser}=require('./support.cjs');
const {finishRound}=require('./arcade-fixture.cjs');
(async()=>{
 const b=await browser({gpu:true});let checks=0;
 const ev=b.ev,q=k=>'[data-ak="'+k+'"]',click=k=>b.click(q(k));
 const check=async (name,expr)=>{assert.ok(typeof expr==='string'?await ev(expr):expr,name);console.log(++checks,name);};
 const wait=p=>b.until("document.querySelector('.ak')?.dataset.phase==="+JSON.stringify(p),13000);
 const show=async()=>{await b.click('[data-topact=shahak]');await wait('hangar');};
 const key=async (code,down=true)=>{
   const k=code==='Space'?' ':code.startsWith('Key')?code.slice(3).toLowerCase():code;
   await b.send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',code,key:k,...(down&&code==='Enter'?{text:'\r'}:{}),windowsVirtualKeyCode:{Space:32,Escape:27,Enter:13,Tab:9}[code]});
 };
 const tapKey=async code=>{await key(code);await key(code,false);};
 const sized=async (width,height,touch=false)=>{
   await b.send('Emulation.setTouchEmulationEnabled',{enabled:touch,maxTouchPoints:5});
   await b.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:touch});
   await b.until('window.innerWidth==='+width+'&&innerHeight==='+height);
 };
 const at=k=>ev(`(()=>{const r=document.querySelector(${JSON.stringify(k)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 const touch=(type,pts)=>b.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:pts});
 const hold=id=>'[data-hold='+id+']';
 const delay=n=>new Promise(r=>setTimeout(r,n));
 const exit=async()=>{await click('exit');await b.until("!document.querySelector('.ak')&&!Arena.active()");};
 const record=async()=>ev(`(()=>{
   if(window.cameraProbe)return;
   window.cameraProbe=WingWorld.camera;
   WingWorld.camera=(s,o,w,h)=>{
     window.currentFlight=s;window.inputs=o;
     return window.view=cameraProbe(s,o,w,h);
   };
 })()`);
 // Lock and release input tests need a predictable target. Live starts
 // now deliberately vary the entry heading and do not give a free lock.
 const target=()=>ev(`(()=>{
   const s=currentFlight,j=s.enemies[0];
   Object.assign(s.u,{yaw:0,p:[0,880,-1300],v:[0,0,170]});
   Object.assign(j,{p:[0,880,-230],v:[0,0,170],yaw:0,pitch:0,respawn:0,safe:0});
 })()`);
 const quick=async k=>b.until(k,6000);
 const bounds=`[...document.querySelectorAll('.ak-wordmark,.ak-deck-head,.ak-tail,.ak-briefing,.ak button:not(.ak-phone-hint)')].every(e=>{
   const r=e.getBoundingClientRect();return r.width===0||r.left>=-1&&r.right<innerWidth+1&&r.top>=-1&&r.bottom<innerHeight+1
 })`;
 try{
  await sized(1152,720);
  await check('arcade engine is lazy and the app still opens on Home',`typeof WingSim==='undefined'&&document.body.dataset.route==='home'`);
  await ev(`Store.save({id:'kept',stage:'brief',flownAt:Store.todayISO(),answers:{q_subject:'Private subject'}})`);
  await show();await record();
  await check('arcade uses its own dialog, has no flight details',`document.querySelector('.shahak-shell').open&&
    !document.querySelector('.ak').textContent.includes('Private subject')`);
  await check('fresh pilots start on Combat with an independent high score', "document.querySelector('[data-ak=level1]').getAttribute('aria-pressed')==='true'");
  await ev("document.querySelector('[data-ak=level2]').focus()");await tapKey('Enter');
  await quick("document.querySelector('[data-ak=level2]').getAttribute('aria-pressed')==='true'");
  await check('keyboard difficulty selection retains focus after redrawing', "document.activeElement?.dataset.ak==='level2'&&currentFlight.level===2");
  await check('Elite course names its time limit', "currentFlight.level===2&&document.querySelector('[data-ak=circuit]').textContent.includes('53')");
  await click('circuit');await wait('count');
  await quick('currentFlight.mode===\'circuit\'&&currentFlight.limit===53');
  await check('elite course launches directly with its own time limit', "currentFlight.level===2&&currentFlight.limit===53");
  await click('pause');
  await exit();await show();
  await check('difficulty and route survive reopening the game', "currentFlight.level===2&&currentFlight.mode==='circuit'");
  await click('level1');
  await b.send('Page.bringToFront');
  const toggle=async()=>{
   // A fullscreen event is dispatched on the next frame. Wait until the
   // resized button actually occupies that screen position before tapping.
   await ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
   const pos=await at(q('expand'));
    for(const type of ['mousePressed','mouseReleased'])await b.send('Input.dispatchMouseEvent',{...pos,type,button:'left',clickCount:1});
  };
  await toggle();await quick("document.fullscreenElement===document.querySelector('.ak')&&document.querySelector('[data-ak=expand]').title==='יציאה ממסך מלא'");
  await check('real pointer press expands the game surface inside Sortie', "!!document.querySelector('.shahak-shell[open]')");
  await toggle();await quick("!document.fullscreenElement");
  await check('exiting full screen keeps the hangar open', "document.querySelector('.ak')?.dataset.phase==='hangar'");
  const first=await ev("document.querySelector('.ak-nameplate').innerText");
  await click('next');await tapKey('ArrowRight');
  await check('only the two starter aircraft cycle with buttons or arrow keys',first===await ev("document.querySelector('.ak-nameplate').innerText"));
  await click('settings');await click('pref-display');await click('night');await click('return');await click('next');
  await check('sunset and selection persist independently',`JSON.parse(localStorage.getItem('sortie:shahak:v1')).sunset===false&&inputs.id===1`);
  await click('settings');await click('help');await wait('help');await tapKey('Escape');await wait('settings');await tapKey('Escape');await wait('hangar');
  await ev(`document.querySelector('[data-ak=start]').click();
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'Enter'}));
    window.dispatchEvent(new Event('blur'));true`);
  await check('focus handoff during the launch click preserves the countdown', "document.querySelector('.ak').dataset.phase==='count'");
  await wait('flight');
  await ev("document.querySelector('[data-ak=view]').click();window.dispatchEvent(new Event('blur'));true");
  await check('focus handoff on the cockpit button keeps the flight going', "document.querySelector('.ak').dataset.phase==='flight'&&inputs.cockpit");
  await tapKey('KeyV');
  await check('a launch focus handoff leaves the controls neutral',"!inputs.input.fire&&currentFlight.u.ammo===300");
  await check('first frame exposes desktop controls and five computer rivals',`!inputs.touch&&currentFlight.enemies.length===5`);
  await target();await key('Space');await quick('currentFlight.u.lock===1');await key('Space',false);
  await quick('currentFlight.missilesFired===1');
  await check('real hold and release launches a single missile',`currentFlight.u.missiles===3&&!currentFlight.u.lock`);
  await key('Enter');await key('KeyW');await key('ArrowRight');
  await quick('currentFlight.u.yaw>.12&&currentFlight.u.boost&&currentFlight.u.ammo<299');
  for(const k of ['KeyW','Enter','ArrowRight'])await key(k,false);
  await tapKey('KeyA');await tapKey('KeyF');await tapKey('KeyV');
  await quick('currentFlight.u.rollRate===-1&&currentFlight.u.flareWait>0&&inputs.cockpit');
  await key('Tab');await quick("!document.querySelector('.ak-scores').hidden");
  await key('Tab',false);await quick("document.querySelector('.ak-scores').hidden");
  await check('roll, boost, steering, cannon, flares, cockpit and live standings work',true);
  await b.shot('v38-cockpit');
  await key('KeyC');
  await b.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:246,y:205});
  await quick('Math.abs(inputs.orbit)>1');await key('KeyC',false);
  await quick('!inputs.orbit');
  await b.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'right',buttons:2,x:580,y:314,clickCount:1});
  await quick('inputs.zoom>1.35');
  await b.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'right',buttons:0,x:580,y:314,clickCount:1});
  await check('free look and right-click zoom do not fire the cannon',`!inputs.input.fire`);
  await tapKey('Escape');await wait('paused');const paused=await ev('currentFlight.tick');
  await delay(200);await check('Escape pauses once and stops simulation',paused===await ev('currentFlight.tick'));
  await click('help');await click('return');await wait('paused');await click('resume');await wait('flight');
  await ev("dispatchEvent(new Event('blur'))");await wait('paused');
  await check('focus loss pauses and clears held controls',`!inputs.input.fire&&!inputs.input.boost&&!inputs.input.lock`);
  await exit();
  await sized(390,844,true);await show();
  await check('touch UI available before the first takeoff',`document.querySelector('.ak').classList.contains('ak-touch')`);
  for(const [w,h] of [[320,568],[360,640],[390,844],[768,1024],[667,375],[844,390],[962,560],[1250,745]]){
   await sized(w,h,true);await delay(175);await check('hangar fits '+w+' x '+h,bounds);
  }
  await sized(390,844,true);
  await quick("document.querySelector('.ak-screen').dataset.turn==='1'");
  await check('touch phones open wide by default', "document.querySelector('.ak-screen').dataset.turn==='1'");
  await click('landscape'); // Exercise the optional portrait control layout.
  await click('start');await wait('flight');
  await check('left-side steering has no visible joystick', "!document.querySelector('.ak-stick')");
  const a={x:84,y:294,id:1},c={...await at(hold('fire')),id:2};
  await touch('Start',[a]);
  await touch('Move',[{...a,x:a.x+1}]);
  await check('a fresh contact starts centered', 'Math.abs(inputs.input.x)<.001&&Math.abs(inputs.input.y)<.001');
  await touch('Start',[a,c]);
  const right={...a,x:a.x+23,y:a.y-12};
  await touch('Move',[right,c]);
  await quick('inputs.input.fire&&inputs.input.x>.38&&inputs.input.y>.19&&currentFlight.u.ammo<299');
  await touch('End',[]);await quick('!inputs.input.fire&&inputs.input.x===0&&inputs.input.y===0');
  await check('two real touch points steer and fire simultaneously, then release',true);
  const t=async id=>{await touch('Start',[{...await at(hold(id)),id:3}]);await touch('End',[]);};
  const boost={...await at(hold('boost')),id:3};
  assert.ok(boost.x>195);
  await touch('Start',[a]);await touch('Start',[a,boost]);await touch('Move',[right,boost]);
  await quick('inputs.input.boost&&inputs.input.x>.38&&currentFlight.u.boost');
  await touch('End',[]);await quick('!inputs.input.boost&&!currentFlight.u.boost');
  await touch('Start',[boost]);await quick('inputs.input.boost');await touch('Cancel',[]);await quick('!inputs.input.boost');
  await check('right thumb holds boost while steering, release and cancellation both stop the burner',true);
  const brake={...await at(hold('brake')),id:3};
  await check('the airbrake is next to the burner on the right',brake.x>195&&brake.x<boost.x&&Math.abs(brake.y-boost.y)<1);
  const low={x:108,y:733,id:1};
  await touch('Start',[low]);await quick('!inputs.input.x&&!inputs.input.y');
  await touch('Start',[low,brake]);await touch('Move',[{...low,x:76},brake]);
  await quick('inputs.input.brake&&!inputs.input.boost&&inputs.input.x<-.6&&currentFlight.u.speed<150');
  await touch('Cancel',[]);await quick('!inputs.input.brake&&!inputs.input.x&&!inputs.input.y');
  await check('a lower left drag steers independently of the held airbrake',true);
  await click('pause');await click('menu');
  // A stable practice target stays in range through cancellation and retry.
  // The initial desktop release above also flies under full Combat rules.
  await click('level0');await click('start');await wait('flight');
  await target();await touch('Start',[{...await at(hold('lock')),id:1}]);await quick('currentFlight.u.lock===1');await touch('Cancel',[]);
  await delay(180);await check('cancelled pointer never launches a held missile',`!currentFlight.missilesFired&&!inputs.input.lock`);
  await touch('Start',[{...await at(hold('lock')),id:2}]);await quick('currentFlight.u.lock===1');await touch('End',[]);
  await quick('currentFlight.missilesFired===1');await check('touch missile release works',true);
  // The simulation suite earns its own streaks. Supply one here to exercise
  // touch controls in the existing flight with no key event shortcuts.
  await ev('currentFlight.u.support=1');await quick("!document.querySelector('.ak-reward').hidden");
  await click('reward');await wait('reward');
  await check('a full-health jet cannot accidentally spend its repair', "document.querySelector('[data-ak=support1]').disabled");
  await click('support3');await wait('flight');await quick('currentFlight.u.shield>0&&currentFlight.u.support===0');
  await check('support selection resumes with protection active',true);
  await click('pause');await click('menu');await click('level1');await click('circuit');await wait('flight');
  await check('course mode hides weapons, uses same three-dimensional controls',`document.querySelector('[data-hold=fire]').offsetWidth===0&&currentFlight.gates.length===18`);
  await ev(`(()=>{
    const context=document.querySelector('.ak-hud').getContext('2d'),text=context.fillText;
    window.gateHud={};
    context.fillText=function(value,x,y,...rest){
      if(currentFlight.gate>=1&&/^[0-9]+ m$/.test(value))gateHud.distance={x,y};
      if(/^[+][0-9]+$/.test(value))gateHud.bonus={x,y};
      return text.call(this,value,x,y,...rest);
    };
  })()`);
  await b.shot('v38-gates');await click('view');
  await quick('currentFlight.gate>=1&&gateHud.distance&&gateHud.bonus');
  await check('the gate bonus leaves the next range visible in the cockpit',
    'Math.abs(gateHud.distance.x-gateHud.bonus.x)>61||Math.abs(gateHud.distance.y-gateHud.bonus.y)>25');
  await b.shot('v38-gate-bonus');
  if(await ev("document.querySelector('.ak').dataset.renderer==='webgl'")){
    await ev("document.querySelector('.ak-world').dispatchEvent(new Event('webglcontextlost',{cancelable:true}))");
    await wait('paused');await check('losing WebGL switches to the canvas renderer',`document.querySelector('.ak').dataset.renderer==='canvas'`);
    await click('resume');await wait('flight');await quick('currentFlight.gate>=1');
    await b.shot('v38-recovery');
  }
  const course=await ev('currentFlight.seed');
  await ev('currentFlight.limit=currentFlight.time+0.1');await wait('result');
  await check('a missed deadline shows accuracy, level and retry options', "!!document.querySelector('.ak-precision')&&!!document.querySelector('[data-ak=start]')&&!!JSON.parse(localStorage.getItem('sortie:shahak:v1'))['circuit:1']");
  await b.shot('v40-retry');
  await click('restart');await wait('count');await quick('!currentFlight.ended&&currentFlight.benchmark?.length>0');
  await check('same route keeps the reference splits for this attempt only',await ev('currentFlight.seed')===course&&await ev('currentFlight.benchmark.length>0'));
  await wait('flight');await quick('currentFlight.gate>0');
  await b.shot('v40-pace');
  await ev('currentFlight.limit=currentFlight.time+0.1');await wait('result');
  await click('start');await wait('count');await quick('!currentFlight.ended&&!currentFlight.benchmark');
  await check('new route clears reference splits',await ev('currentFlight.seed')!==course&&await ev('!currentFlight.benchmark'));
  await click('pause');await click('menu');await exit();
  await sized(390,844,true);await show();
  // The classic practice record remains available independently.
  await click('level0');
  const run=await finishRound(b,true);
  await check('solo results and local record have no share action',run.score>0&&await ev("!document.querySelector('[data-ak=submit]')&&JSON.parse(localStorage.getItem('sortie:shahak:v1')).quick>0"));
  await b.shot('v38-results');
  await exit();await show();await b.route('settings','[data-act]');
  await check('route change tears down the game without losing the private entry',`!Arena.active()&&!document.querySelector('.ak')&&Store.get('kept').answers.q_subject==='Private subject'`);
  // Drive the game's frame callback with controlled timestamps. The inputs
  // and renderer are real, without loading down the runner to emulate stalls.
  const overload=await ev(`(()=>{
    const host=document.createElement('main'),request=window.requestAnimationFrame;
    host.style.cssText='position:fixed;inset:0;width:300px;height:390px';host.tabIndex=-1;
    document.body.append(host);
    const s=WingSim.start(8,'combat');s.u.plane=0;s.u.kills=2;
    let callback,mounted,t=1,held=false;
    const live={status:{connected:true,phase:'flight',id:'frames',seed:8},seat:0,paired:true,
      sample:()=>s,input:i=>held=i.lock,neutral:()=>held=false};
    const frame=ms=>callback(t+=ms),sel=q=>host.querySelector(q);
    try{
      window.requestAnimationFrame=fn=>{callback=fn;return 0};
      mounted=Shahak.mount(host,{live,opponent:'Demo'});
      if(host.dataset.renderer!=='webgl')return null;
      const hud=sel('.ak-hud'),layer=sel('.ak-layer'),width=sel('.ak-world').width;
      window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}));
      frame(16);frame(910);
      for(let i=0;i<6;i++)frame(17);
      const brief=host.dataset.renderer==='webgl'&&sel('.ak-world').width===width;
      frame(320);frame(16);frame(340);
      const scaled=host.dataset.renderer==='webgl'&&sel('.ak-world').width<width&&hud.width===width;
      frame(320);frame(16);frame(340);
      const kept=host.dataset.renderer==='canvas'&&hud===sel('.ak-hud')&&layer===sel('.ak-layer')&&held&&
        host.dataset.phase==='flight'&&s.u.kills===2&&sel('.ak-world').width===width;
      window.dispatchEvent(new KeyboardEvent('keyup',{code:'Space'}));
      frame(16);
      return {brief,scaled,kept,released:!held};
    }finally{window.requestAnimationFrame=request;mounted?.close();host.remove();}
  })()`);
  if(overload){
    await check('single stall keeps full-quality WebGL, repeated stalls reduce scene pixels only',overload.brief&&overload.scaled);
    await check('persistent stalls change renderer without resetting duel controls or score',overload.kept&&overload.released);
  }
  assert.deepEqual(b.errors,[]);
  console.log(checks+' Shahak browser checks passed');
 }catch(error){
  console.error(error,b.errors);await b.shot('v38-browser-failed');throw error;
 }finally{b.close();}
})().catch(()=>{process.exitCode=1;});
