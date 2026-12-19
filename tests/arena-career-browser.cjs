'use strict';
// Local deterministic snapshots let the real HUD and menus be inspected at
// exactly the same instant without relying on human reaction or a real account.
const assert=require('node:assert/strict'),fs=require('node:fs'),{browser}=require('./support.cjs');
const wait=t=>new Promise(r=>setTimeout(r,t));
let n=0;
(async()=>{
 const gpu=process.env.SHAHAK_WEBGL==='1';
 const b=await browser({gpu,canvas:!gpu}),e=b.ev;
 const shot=async name=>{
  if(!process.env.SHAHAK_SHOTS)return;
  const png=await b.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  fs.writeFileSync('dev/v44-flight-'+name+'.png',Buffer.from(png.data,'base64'));
 };
 const size=async(width,height)=>{
  await b.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await wait(150);
 };
 const k=key=>b.click('[data-ak="'+key+'"]');
 const phase=key=>b.until("document.querySelector('.ak')?.dataset.phase==='"+key+"'",16000);
 const check=async(label,x)=>{assert.ok(typeof x==='string'?await e(x):x,label);console.log(++n,label);};
 try{
  await b.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await b.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await size(393,852);
  await b.click('[data-topact=shahak]');await phase('hangar');
  await check('upright Hebrew rotation prompt before the wide surface',"document.querySelector('.ak-phone-hint')?.innerText.includes('סובבו את הטלפון לרוחב')");
  await wait(320);await shot('turn');await size(852,393);
  await check('native rotation clears the hint immediately',"!document.querySelector('.ak-phone-hint')&&document.querySelector('.ak-screen').dataset.turn==='0'");
  await check('Home and the hangar have the same division',"document.querySelector('.pilot-patch bdi').textContent===document.querySelector('.ak-career strong').textContent");
  await k('rank');await phase('rank');
  await check('rank screen lists all 21 stages and unlocks one starter pair',"document.querySelectorAll('.ak-ranks li').length===21&&document.querySelectorAll('.ak-ranks li.earned').length===1");
  await shot('rank');await k('return');await k('bay');await k('craft2');
  await check('a locked aircraft can be inspected but cannot be equipped',"!!document.querySelector('.ak-locked')&&!document.querySelector('[data-ak=equip]')");
  await k('craft1');await k('paint3');
  await check('locked paint cannot be equipped on a starter',"!document.querySelector('[data-ak=equip]')");
  await k('paint1');await k('equip');await phase('hangar');
  await check('aircraft and paint are saved together',"Insignia.pilot().equipment().plane===1&&Insignia.pilot().equipment().paint===1");
  await e(`(()=>{
    window.titles=new Set();
    const text=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(...a){if(this.canvas.classList.contains('ak-hud'))titles.add(a[0]);return text.apply(this,a);};
    const stroke=CanvasRenderingContext2D.prototype.stroke;
    CanvasRenderingContext2D.prototype.stroke=function(...a){
      if(this.canvas.classList.contains('ak-hud')&&this.strokeStyle==='#ffb23e')window.shotCue=true;
      return stroke.apply(this,a);
    };
    const S=WingSim,step=S.tick;
    S.tick=(s,i)=>{
      if(!window.round){
        window.round=s;s.time=25;s.tick=1500;
        // Hold heading steady while checking the silent incoming-fire arc.
        Object.assign(s.u,{yaw:0,v:[0,0,170]});
        const a=s.enemies[0],d=s.enemies[1];
        a.p=S.add(s.u.p,[340,13,-200]);a.firingAtYou=26;d.kills=3;
        s.enemies[2].p=S.add(s.u.p,[0,0,410]);
      }
      if(i.flare||window.playOneStep){window.playOneStep=false;step(s,i);}
    };
  })()`);
  await k('start');await phase('count');await wait(395);
  await check('opening versus screen and live ranks are mounted', "!!document.querySelector('.ak-opening .ak-clash')&&!!document.querySelector('.ak-leaders')");
  await shot('clash');await phase('flight');
  await b.until("window.round&&document.querySelector('.ak-leaders li')?.textContent.includes('ONYX')");
  await check('the leaderboard sorts six live pilots by kills', "document.querySelectorAll('.ak-leaders li').length===6&&document.querySelector('.ak-leaders li b').textContent==='3'");
  await check('gunfire has a directional cue without the old clock text',"round.enemies[0].firingAtYou>round.time&&window.shotCue&&![...titles].some(t=>/שעה/.test(String(t)))");
  await shot('gun');
  await e(`(()=>{titles.clear();const s=window.round;const r={owner:s.enemies[0],target:s.u,p:WingSim.add(s.u.p,[0,0,-330]),dir:[0,0,1],speed:435,path:[],age:.99,life:4};
     r.key=8;r.born=s.tick;let dial;
     do dial=WingSim.timing(s.seed,r.key,--r.born,s.tick);while(!dial.ok);
     s.rockets=[r];s.warning={...WingSim.threat(s.u,r.p,[0,0,435],r.owner),dial};})()`);
  await b.until("document.querySelector('[data-hold=flare].ready')?.dataset.window.includes('s')");
  await check('missile dial shows range, time to impact and a green tap opportunity',"titles.has('330 m')&&[...titles].some(t=>/^\\d+\\.\\d s$/.test(t))&&titles.has('עכשיו')&&!document.querySelector('[data-dial]').hidden");
  await shot('missile');await size(568,320);await shot('small-missile');
  await e("round.u.flareWait=1.9;true");await b.until("document.querySelector('[data-hold=flare].spent')?.dataset.window.includes('טעינה')");
  await shot('cooldown');
  await e("round.u.flareWait=0;round.u.flareCount=0;true");await b.until("document.querySelector('[data-hold=flare].spent')?.dataset.window.includes('אין נורים')");
  await check('reloading and empty countermeasures are distinct',true);
  await size(852,393);
  const point=await e(`(()=>{round.u.flareCount=5;
    const b=document.querySelector('[data-hold=flare]').getBoundingClientRect();
    return {x:b.left+b.width/2,y:b.top+b.height/2,id:42};})()`);
  await b.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await b.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await b.until("round.u.flareCount===4&&!round.warning&&!document.querySelector('[data-hold=flare]').dataset.window");
  await check('a real flare input breaks the lock and clears the alert',true);
  const destroy=`(()=>{const s=round,j=s.enemies[2];j.p=WingSim.add(s.u.p,[42,12,410]);j.health=1;j.respawn=0;j.safe=0;s.enemies[0].firingAtYou=0;
    s.shots++;s.shotsInAir.push({dir:[0,0,1],p:WingSim.add(j.p,[0,0,-10]),life:.77});window.playOneStep=true;})()`;
  await e(destroy);await b.until("round.u.kills===1&&round.bursts.some(b=>b.motion)");
  await e("round.bursts.filter(b=>b.motion).forEach(b=>b.life=.75);true");await wait(145);await shot('breakup');
  await check('hit produces debris and a named confirmation',"[...titles].some(t=>String(t).includes('הפלה')&&String(t).includes('LYNX'))");
  await e("round.u.kills=9;true");await e(destroy);
  await phase('result');
  await check('ten kills yield one promotion and an XP receipt', "round.win&&round.u.kills===10&&!!document.querySelector('.ak-promoted')&&document.querySelector('.ak-game-xp').innerText.includes('XP')");
  const xp=await e("Insignia.current()");
  await wait(1380);await shot('promotion');await wait(2220);await shot('results');
  await k('menu');await k('bay');await k('craft4');
  await check('the first earned aircraft is available and the previous result is paid once',xp>=310&&await e("!!document.querySelector('[data-ak=equip]')&&Insignia.current()==="+xp));
  await k('equip');await k('exit');await b.until('!Arena.active()');
  await check('Home shows the earned division and no journal edit', "document.querySelector('[data-patch] bdi').textContent===WingCareer.info(Insignia.current()).name&&Store.count()===0");
  await b.ev('window.reloaded=false');await b.send('Page.reload');await b.until("typeof reloaded==='undefined'&&!!document.querySelector('[data-topact=shahak]')");
  await b.click('[data-topact=shahak]');await phase('hangar');
  await check('unlocked aircraft and XP survive reload',await e("document.querySelector('.ak-nameplate b').textContent==='A-4N'&&Insignia.current()==="+xp));
  assert.deepEqual(b.errors,[]);console.log(n+' promotion, hangar and threat-display checks passed');
 }catch(error){console.error(error,b.errors.slice(0,1));await shot('failed');throw error;}finally{b.close();}
})().catch(()=>process.exitCode=1);
