/* SHAHAK is an isolated, full-screen arcade panel. The host supplies only
   an alias and challenge settings, or an optional real-time match channel. */
(function (root) {
  'use strict';
  const S=root.WingSim, W=root.WingWorld, frames=root.WingModels.frames;
  const {clamp,PI,TAU}=S;
  const glyphs={
    more:'<path d="M3 6h18M3 12h18M3 18h18"/>',
    pilots:'<path d="M13 11.5V8l-1.5-4L10 8v3.5L4 15v1.5l6-1.5v3l-2 1.5v1l3.5-.7 3.5.7v-1L13 18v-3l6 1.5V15Z" fill="currentColor" stroke="none"/><path d="M5 4v7m-3-3 3-2 3 2M19 4v7m-3-3 3-2 3 2"/>',
    rotate:'<rect x="3" y="7" width="18" height="11" rx="2.5"/><path d="M17.5 11v3M6.5 4A9 9 0 0 1 17 3.5M15.5 1 18 4l-3 .8M18 21a10 10 0 0 1-10.5-.6M8 23l-2-3 3-.7"/>',
    portrait:'<rect x="6.5" y="2" width="11" height="20" rx="2.5"/><path d="M11 18h2"/>',
    tune:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/>',
    back:'<path d="M9 6l6 6-6 6"/>',
    exit:'<path d="M6 6l12 12M18 6L6 18"/>',
    play:'<path d="M7 4l12 8-12 8Z" fill="currentColor"/>',
    sound:'<path d="M3 9v6h4l5 4V5L7 9H3zm12 0q3 3 0 6m3-9q6 6 0 12"/>',
    mute:'<path d="M3 9v6h4l5 4V5L7 9H3zm13 1 5 5m-5 0 5-5"/>',
    pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
    view:'<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/>',
    help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.01"/>',
    split:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M12 4v16M5 13l2-3 2 3m6 0 2-3 2 3"/>',
    book:'<path d="M12 6v14Q8 17 3 18V4q5-1 9 2 4-3 9-2v14q-5-1-9 2Z"/>',
    combat:'<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
    circuit:'<ellipse cx="9" cy="12" rx="6" ry="9"/><path d="M9 12h12l-4-4m4 4-4 4"/>',
    sun:'<circle cx="12" cy="12" r="4.5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M20 4l-2 2M6 18l-2 2"/>',
    dusk:'<path d="M2 17h20M5 21h14M6 17a6 6 0 1 1 12 0M12 3v4M2 8l3 3m17-3-3 3"/>',
    fire:'<path d="M12 2v5M12 17v5M2 12h5m10 0h5M7 4Q-2 12 7 20M17 4q9 8 0 16"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>',
    lock:'<path d="M20 4c-4-1-5 1-7 3l-7 8 3 3 8-7c2-2 4-3 3-7ZM11 10H6l-3 3h5m6 0v5l-3 3v-5M6 18l-3 3"/>',
    flare:'<path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2Zm7 12v7m-3.5-3.5h7M5 16v4m-2-2h4"/>',
    boost:'<path d="m5 18 7-6 7 6M5 11l7-6 7 6"/>', brake:'<path d="m5 6 7 6 7-6M5 13l7 6 7-6"/>',
    roll:'<path d="M12 3a9 9 0 1 1-8 5M4 3v6h6M12 9v6M9 13l3-2 3 2"/>',
    jet:'<path d="m12 2 1.5 3 .5 4 7.5 6v1L14 14l-.5 4 3 3-4.5-1-4.5 1 3-3-.5-4-7.5 2v-1L10 9l.5-4Z" fill="currentColor"/>',
    support:'<path d="M12 2 15 8l6 1-4.5 4.6 1 6.4L12 17l-5.5 3 1-6.4L3 9l6-1Z" fill="currentColor"/>',
    repair:'<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z"/>',
    crate:'<path d="m12 2 9 5v10l-9 5-9-5V7zm0 10 9-5m-9 5L3 7m9 5v10M7.5 4.5l9 5"/>',
    shield:'<path d="M12 2 3 6v6q.5 6 9 10 8.5-4 9-10V6Z"/><path d="m8 12 3 3 5-6"/>',
    award:'<path d="M6 3h12v5a6 6 0 1 1-12 0ZM5 5H2q0 6 5 6M19 5h3q0 6-5 6M12 14v6m-5 1h10"/>',
    again:'<path d="M3 4v6h6m-5-1a8.5 8.5 0 1 1 1 9"/>',
    send:'<path d="M2 11 22 3l-7 19-4-8-9-3Zm9 3L22 3"/>',
    collapse:'<path d="M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6"/>',
    expand:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>'
  };
  function icon(name) {
    return '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+glyphs[name]+'</svg>';
  }
  const crest='<svg class="ak-crest" aria-hidden="true" viewBox="0 0 92 29" fill="none">' +
    '<path d="M1 5h29l2 4H7zm10 7h22l2 4H17zm11 7h13l3 4h-9zM91 5H62l-2 4h25zm-10 7H59l-2 4h18zM70 19H57l-3 4h9z" fill="currentColor"/>' +
    '<circle cx="46" cy="14.5" r="12" fill="#dcefff"/><path d="m46 5 8 14H38Zm0 19-8-14h16Z" stroke="#14519e" stroke-width="1.7"/></svg>';
  const safeText=v=>String(v).replace(/[<>&"']/g,ch=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[ch]));
  function btn(k,label,ic,cls='') {
    return '<button type="button" class="ak-button '+cls+'" data-ak="'+k+'">'+(ic?icon(ic):'')+'<span>'+label+'</span></button>';
  }
  function small(k,label,ic,cls='') {
    return '<button type="button" class="ak-icon '+cls+'" title="'+label+'" aria-label="'+label+'" data-ak="'+k+'">'+icon(ic)+'</button>';
  }
  function randomSeed(){return crypto.getRandomValues(new Uint32Array(1))[0]>>>1;}
  const blank=()=>({x:0,y:0,boost:false,brake:false,fire:false,roll:0,lock:false,flare:false,reward:0});
  function mount(host,args={}) {
    const inputWindow=host.ownerDocument.defaultView;
    let live,online,opponent,solo;
    function configure(options){
      args=options;live=args.live;online=!!args.opponent&&!live;solo=!live&&!online;
      opponent=args.opponent?'<bdi>'+safeText(args.opponent)+'</bdi>':'';
      host.toggleAttribute('data-duel',!!live);
    }
    configure(args);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ac=new AbortController(),sound=root.WingSound();
    const bind=(el,type,fn,options={})=>el.addEventListener(type,fn,{...options,signal:ac.signal});
    const $=sel=>host.querySelector(sel);
    const key='sortie:shahak:v1';
    let storage={};
    if(!live?.local)try{storage=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch(_){}
    if(!storage||Array.isArray(storage)||typeof storage!=='object')storage={};
    const remember=()=>{if(live?.local)return;try{localStorage.setItem(key,JSON.stringify(storage));}catch(_){}};
    // Older clients can still answer invitations. Those competitions use
    // the original fixed rules and never inherit a solo player's difficulty.
    let level=solo?([0,2].includes(storage.difficulty)?storage.difficulty:1):0;
    const recordKey=(mode,n=level)=>n?mode+':'+n:mode;
    const high=(mode,n=level)=>Number.isSafeInteger(storage[recordKey(mode,n)])?clamp(storage[recordKey(mode,n)],0,99999):0;
    const touchUI=()=>matchMedia('(pointer:coarse)').matches||(!matchMedia('(pointer:fine)').matches&&navigator.maxTouchPoints>0);
    // A phone may keep a portrait viewport even after a physical turn.
    // Start in a wide game viewport without relying on sensor permission.
    const phone=!live?.paired&&Math.min(inputWindow.innerWidth,inputWindow.innerHeight)<=550&&
      (touchUI()||navigator.maxTouchPoints>0);
    const o={t:0,id:[1,2].includes(storage.plane)?storage.plane:0,menu:true,orbit:0,
      calm:reduced||document.documentElement.dataset.theme==='calm',input:blank(),
      cockpit:false,zoom:1,touch:phone||touchUI(),target:args.target,sunset:online?!!(args.seed%2):!!storage.sunset};
    let netKey='',mode=live?'duel':(online?args.mode:storage.mode)==='circuit'?'circuit':'combat';
    let w=0,h=0,phase='boot',state=S.start(args.seed||1,mode,level),cam;
    let raf=0,last=0,bank=0,countdown=0,closed=false,saved=false,muted=true;
    let filming=false,zooming=false,rotating=null,stick=null,boostSwitch=false;
    let menuClock=0,scale=1,framesCost=0,samples=0,focusGraceUntil=-Infinity;
    let controls={},disp={},held=new Set(),manual=new Map();
    const panels=[];
    let side=storage.landscapeSide===-1?-1:1;
    let social=null,parked=null,turn=phone?side:0,rotation=0;
    let sensitivity=[0,2].includes(storage.sensitivity)?storage.sensitivity:1;
    const touchControls=['brake','boost','fire','lock','flare','roll'];
    const bindings={brake:'בלם אוויר',boost:'מבער',fire:'ירי',lock:'לחיצה ממושכת לנעילה, שחרור לשיגור',flare:'נורים',roll:'גלגול'};
    host.classList.add('ak');
    host.dir='rtl';
    host.innerHTML='<div class="ak-screen"><canvas class="ak-world" aria-hidden="true"></canvas>'+
      '<canvas class="ak-hud" aria-label="זירת טיסה תלת־ממדית" role="img"></canvas>'+
      '<div class="ak-safe"></div><div class="ak-layer"></div><div class="ak-announce" aria-live="polite"></div></div>';
    const surface=$('.ak-screen');
    let scene=$('.ak-world');
    const hudCanvas=$('.ak-hud'),layer=$('.ak-layer'),announce=$('.ak-announce');
    const hud=root.WingHUD.create(hudCanvas);
    let renderer,slowTime=0,cockpitVisible=false;
    function fallback(){
      // Replace just the scene. The live clock, player controls, score and
      // native-resolution HUD all survive a lost or overloaded GL context.
      const previous=scene;
      scene=previous.cloneNode();
      previous.replaceWith(scene);renderer.free();
      scale=1;framesCost=samples=slowTime=0;
      makeRenderer(true);sizeWorld();
    }
    function makeRenderer(low){
      try{renderer=W.create(scene,low,!!live);}
      catch(e) {
        if(low)throw e;
        const replacement=scene.cloneNode();
        scene.replaceWith(replacement);scene=replacement;
        renderer=W.create(scene,true);
      }
      host.dataset.renderer=renderer.kind;
      bind(scene,'webglcontextlost',e=>{
        e.preventDefault();
        if(closed||e.currentTarget!==scene||renderer.kind!=='webgl')return;
        if(!live)pause();
        fallback();render();
      });
    }
    makeRenderer(false);
    function sizeWorld() {
      const pixels=live?.paired?(o.menu?1040000:780000):(o.menu?1800000:1370000);
      const pixel=Math.min(devicePixelRatio||1,2,Math.sqrt(pixels/(w*h)))*scale;
      const a=Math.max(2,Math.round(w*pixel)),b=Math.max(2,Math.round(h*pixel));
      if(scene.width!==a)scene.width=a;
      if(scene.height!==b)scene.height=b;
    }
    function resize() {
      if(closed)return;
      const width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight);
      // Only turn the game when the device itself is still upright. Native
      // rotation takes over automatically without rotating the image twice.
      const next=width<height?turn:0;
      const wide=next!==0||width>height;
      if(w&&(rotation!==next||(w>h)!==wide)){
        resetKeys();state.u.lock=0;state.u.locked=null;
        live?.neutral();last=slowTime=0;
      }
      rotation=next;
      w=rotation?height:width;h=rotation?width:height;
      host.classList.toggle('ak-upright',width<height);
      surface.dataset.turn=String(rotation);
      surface.style.width=rotation?w+'px':'';
      surface.style.height=rotation?h+'px':'';
      const pixel=Math.min(devicePixelRatio||1,2);
      sizeWorld();
      hudCanvas.width=Math.round(w*pixel);hudCanvas.height=Math.round(h*pixel);
      const safe=getComputedStyle($('.ak-safe'));
      o.safeTop=parseFloat(safe.paddingTop)||0;o.safeBottom=parseFloat(safe.paddingBottom)||0;
      o.safeLeft=parseFloat(safe.paddingLeft)||0;o.safeRight=parseFloat(safe.paddingRight)||0;
      host.classList.toggle('ak-wide',w>h*1.16);
      host.classList.toggle('ak-touch',o.touch);
      host.classList.toggle('ak-short',h<480);
      host.classList.toggle('ak-tight',w-o.safeRight-o.safeLeft<600);
      host.classList.toggle('ak-crowded',w-2*Math.max(o.safeRight,o.safeLeft)<548);
      updateTurns();
      render();
    }
    function render() {
      if(!w||closed)return;
      const cockpit=o.cockpit&&!o.menu;
      if(cockpitVisible!==cockpit){host.classList.toggle('ak-cockpit',cockpit);cockpitVisible=cockpit;}
      cam=W.camera(state,o,w,h);
      renderer.draw(cam);
      hud.draw(cam,state,o);
    }
    function resetKeys() {
      held.clear();manual.clear();
      boostSwitch=false;zooming=false;filming=false;stick=null;rotating=null;
      o.input=blank();o.cursor=null;o.lookY=0;o.orbit=0;o.zoom=1;
      if(controls.knob)controls.knob.style.transform='';
    }
    function stage(next,html,preserve=false) {
      if(!preserve)panels.length=0;
      phase=next;host.dataset.phase=phase;
      if(next==='hangar')announce.textContent='';
      host.classList.toggle('ak-live',next==='flight'||next==='count');
      host.classList.toggle('ak-circuit',mode==='circuit');
      layer.innerHTML=html;layer.scrollTop=0;
      host.focus({preventScroll:true});
      updateTurns();updateInvites();
    }
    // Save the menu itself, including its return target. Restoring a result
    // must never score it again, and a paused flight must stay paused.
    function panel(next,html){
      panels.push({phase,nodes:[...layer.childNodes],focus:page.activeElement});
      stage(next,html,true);
    }
    function back(){
      const item=panels.pop();
      if(!item||item.phase==='hangar')hangar();
      else {
        stage(item.phase,'',true);
        layer.replaceChildren(...item.nodes);
        syncButtons();
      }
      if(item?.focus?.isConnected)item.focus.focus({preventScroll:true});
      else if(item?.focus?.dataset?.ak)layer.querySelector('[data-ak="'+item.focus.dataset.ak+'"]')?.focus({preventScroll:true});
    }
    function activateSound(){
      if(storage.audio===true&&muted)muted=!sound.set(true);
    }
    function muteButton(){
      return small('sound',muted?'הפעלת צלילים':'השתקה',muted?'mute':'sound');
    }
    // The modal dialog itself cannot enter the Fullscreen API. Promote
    // the actual game surface, so menus and controls stay in the same layer.
    const page=host.ownerDocument;
    const expanded=()=>page.fullscreenElement===host;
    function expandButton(){
      if(live?.paired||!page.fullscreenEnabled||!host.requestFullscreen)return '';
      return small('expand',expanded()?'יציאה ממסך מלא':'מסך מלא',expanded()?'collapse':'expand');
    }
    function syncButtons(){
      const b=$('[data-ak=expand]');
      if(b){
        const label=expanded()?'יציאה ממסך מלא':'מסך מלא';
        b.title=label;b.setAttribute('aria-label',label);
        b.innerHTML=icon(expanded()?'collapse':'expand');
      }
      const mute=$('[data-ak=sound]');
      if(mute){
        mute.title=muted?'הפעלת צלילים':'השתקה';
        mute.setAttribute('aria-label',mute.title);mute.innerHTML=icon(muted?'mute':'sound');
      }
      const sun=$('[data-ak=light]');
      if(sun){
        sun.title=o.sunset?'אור יום':'שקיעה';
        sun.setAttribute('aria-label',sun.title);sun.innerHTML=icon(o.sunset?'dusk':'sun');
      }
      updateTurns();updateInvites();
    }
    bind(page,'fullscreenchange',syncButtons);
    function turnButton(){
      if(live?.paired)return '';
      return btn('landscape','לרוחב','rotate','ak-turn');
    }
    function updateTurns(){
      for(const b of layer.querySelectorAll('[data-ak=landscape]')){
        const next=turn?'משחק לאורך':'משחק לרוחב';
        if(b.title===next)continue;
        b.title=next;b.setAttribute('aria-label',next);
        b.innerHTML=icon(turn?'portrait':'rotate')+'<span>'+(turn?'לאורך':'לרוחב')+'</span>';
      }
      for(const b of layer.querySelectorAll('[data-ak=direction]'))b.hidden=!turn;
    }
    function challengeButton(cls=''){
      return solo&&args.onFriends?btn('challenge','אתגר חבר','pilots','ak-challenge '+cls):'';
    }
    function updateInvites(){
      const b=layer.querySelector('[data-ak=challenge]');
      if(!b)return;
      const count=args.incoming?.()||0;
      b.classList.toggle('ak-incoming',count>0);
      b.setAttribute('aria-label',count?'אתגר חבר · הזמנות חדשות: '+count:'אתגר חבר');
    }
    bind(inputWindow,'sortie:challenges-changed',updateInvites);
    function menuButton(){
      return btn('more','תפריט','more','ak-menu-button');
    }
    function heading(title){
      return '<header class="ak-panel-heading">'+small('return','חזרה','back')+'<h2>'+title+'</h2>'+crest+'</header>';
    }
    function more(){
      if(!['hangar','paused','result'].includes(phase)||live?.paired)return;
      // The menu is a user gesture, so a saved audio preference can be
      // applied before the first takeoff and shown accurately in Settings.
      activateSound();
      const game=solo?'טיסת יחיד':live?'דו־קרב חי':'אתגר בתורות';
      const modeName=mode==='circuit'?'מסלול שערים':'קרב אוויר';
      panel('more','<div class="ak-dim"><section class="ak-card ak-menu">'+heading('תפריט טיסה')+
        '<div class="ak-ident">'+icon('jet')+'<strong>'+frames[o.id].name+' <bdi>'+frames[o.id].model+'</bdi></strong>'+
          '<span>'+game+' · '+modeName+'</span></div>'+
        '<div class="ak-tiles">'+challengeButton()+btn('settings','הגדרות טיסה','tune')+
          btn('records','השיאים שלי','award')+btn('help','איך משחקים','book')+'</div>'+
        '<div class="ak-tools">'+turnButton()+expandButton()+muteButton()+
          (solo?small('light',o.sunset?'אור יום':'שקיעה',o.sunset?'dusk':'sun'):'')+'</div></section></div>');
    }
    function records(){
      panel('records','<div class="ak-dim"><section class="ak-card ak-records">'+heading('השיאים שלי')+
        '<table><caption>ניקוד השיא במכשיר הזה</caption><thead><tr><th scope="col">רמה</th>'+
        '<th scope="col">קרב אוויר</th><th scope="col">מסלול שערים</th></tr></thead><tbody>'+
        S.levels.map((v,n)=>'<tr'+(solo&&level===n?' class="ak-selected"':'')+'><th scope="row">'+v.name+'</th>'+
          ['combat','circuit'].map(k=>'<td dir="ltr">'+(high(k,n)?high(k,n).toLocaleString('en-US'):'—')+'</td>').join('')+'</tr>').join('')+
        '</tbody></table></section></div>');
    }
    function settings(){
      const choice=(k,title,on,glyph)=>'<button type="button" data-ak="'+k+'" class="ak-pref" role="switch" aria-checked="'+on+'">'+
        icon(glyph)+'<span>'+title+'</span><i></i></button>';
      const html='<div class="ak-dim"><section class="ak-card ak-settings">'+heading('הגדרות טיסה')+
        '<div class="ak-preferences">'+choice('audio','צלילי משחק',!muted,muted?'mute':'sound')+
        choice('camera','המראה מתא הטייס',!!storage.cockpit,'view')+
        (!live?choice('tips','עצות בתחילת הטיסה',storage.tips!==false,'help'):'')+
        (solo?choice('night','טיסה בשקיעה',o.sunset,'dusk'):'')+'</div>'+
        (o.touch?'<fieldset class="ak-sensitivity"><legend>רגישות ההיגוי במגע</legend><div>'+
          ['עדינה','רגילה','מהירה'].map((name,i)=>'<button type="button" data-ak="sens'+i+'" aria-pressed="'+(sensitivity===i)+'">'+name+'</button>').join('')+
          '</div></fieldset>':'')+
        '<div class="ak-tools">'+turnButton()+small('direction','סיבוב לצד השני','again','ak-direction')+expandButton()+'</div></section></div>';
      if(phase!=='settings')panel('settings',html);
      else{
        const card=$('.ak-card'),y=card.scrollTop,focus=page.activeElement?.dataset.ak;
        layer.innerHTML=html;updateTurns();
        if(focus)$('[data-ak="'+focus+'"]')?.focus({preventScroll:true});
        $('.ak-card').scrollTop=y;
      }
    }
    function hangar(){
      sound.level(false);resetKeys();
      if(!o.menu){
        if(!live)scale=1;
        framesCost=samples=0;o.menu=true;
        if(w)sizeWorld();
      }
      o.menu=true;saved=false;
      state=S.start(args.seed||1,mode,level);o.t=menuClock;
      const net=live?.status;
      if(net?.readyMe)o.id=net.plane;
      const jet=frames[o.id];
      const modeSwitch=live?'<p class="ak-versus">'+icon('combat')+'דו־קרב חי מול '+opponent+'</p>':online&&args.target!=null?
        '<p class="ak-versus">'+icon(mode)+'<span>'+(mode==='combat'?'קרב אוויר':'מסלול שערים')+' מול '+opponent+
          (args.target!=null?' · יעד '+(args.target+1)+' נק׳':'')+'</span></p>':
        '<div class="ak-modes">'+['combat','circuit'].map((k,i)=>'<button type="button" data-ak="'+k+'" aria-pressed="'+(k===mode)+'">'+icon(k)+(i?'מסלול שערים':'קרב אוויר')+'</button>').join('')+'</div>';
      const levelSwitch=solo?'<div class="ak-levels" role="group" aria-label="רמת קושי">'+S.levels.map((v,n)=>
        '<button type="button" data-ak="level'+n+'" aria-pressed="'+(n===level)+'">'+
        '<span aria-hidden="true">'+('<i></i>').repeat(n+1)+'</span>'+v.name+'</button>').join('')+'</div>':'';
      const mission=mode==='combat'?'5 הפלות ב־90 שניות':'18 שערים ב־'+S.levels[level].limit+' שניות'+(level===2?' · נדרש מבער':'');
      const desc=live?(net.readyMe?'ממתינים ל'+opponent+'. ההמראה תתחיל כששניכם מוכנים.':'הראשון ל־3 הפלות או המוביל אחרי 90 שניות מנצח.'):
        online&&args.target==null?
        'אתגר מול '+opponent+' · '+mission:mission+' · הניקוד הגבוה מנצח.';
      stage('hangar',
        '<div class="ak-scrim"></div><header class="ak-head"><div class="ak-corner">'+(args.standalone?small('help','איך משחקים','help'):small('exit','סגירה','exit'))+turnButton()+
          (phone?small('direction','סיבוב לצד השני','again','ak-direction'):'')+'</div>'+
          '<div class="ak-brand">'+crest+'<span>SORTIE</span></div><div class="ak-head-tools">'+
          (args.onPair&&solo?btn('pair','שניים על מקלדת אחת','split','ak-pair'):'')+
          expandButton()+muteButton()+(solo?small('light',o.sunset?'אור יום':'שקיעה',o.sunset?'dusk':'sun'):'')+
          (live?.paired?'':menuButton())+'</div></header>'+
        '<div class="ak-title"><div dir="ltr"><i></i> SHAHAK <i></i></div><h1>שחק</h1>'+(solo?'<p class="ak-mission">'+mission+'</p>':'')+'</div>'+
        '<div class="ak-airframe" dir="ltr">'+small('prev','המטוס הקודם','back','ak-flip')+
          '<div class="ak-callsign"><strong dir="rtl">'+jet.name+'</strong> <span>'+jet.model+'</span>'+
          '<div class="ak-pips">'+frames.slice(0,3).map((_,i)=>'<i'+(i===o.id?' class="on"':'')+'></i>').join('')+'</div></div>'+
          small('next','המטוס הבא','back')+'</div>'+
        '<section class="ak-select">'+modeSwitch+
          (levelSwitch||'<p class="ak-lede">'+desc+'</p>')+
          (live?btn('start',net.readyMe?'ביטול המוכנות':'מוכן לקרב',net.readyMe?'exit':'jet',net.readyMe?'ak-standby':'ak-launch'):
            '<div class="ak-launch-row">'+btn('start','המראה','jet','ak-launch')+challengeButton()+'</div>')+
          '<div class="ak-baseline">'+btn('help','איך משחקים','help','ak-link')+
          (live?'<span class="'+(net.readyOther?'ready':'')+'">'+(net.readyOther?'היריב מוכן':'בחירת מטוס')+'</span>':
            '<button class="ak-link ak-best" type="button" data-ak="records">'+icon('award')+'שיא במכשיר <b dir="ltr">'+high(mode).toLocaleString('en-US')+'</b></button>')+'</div>'+
        '</section>');
      if(net?.readyMe)for(const b of layer.querySelectorAll('.ak-airframe button'))b.disabled=true;
      if(w)render();
    }
    function playfield(next='flight'){
      if(next==='count'){focusGraceUntil=performance.now()+150;last=0;}
      stage(next,'<nav class="ak-flight-nav">'+(live?small('pause','תפריט הקרב','more'):small('pause','השהיה ותפריט','pause'))+small('view','החלפת תצוגה','view')+'</nav>'+
        '<button type="button" class="ak-reward" data-ak="reward" aria-label="בחירת סיוע" hidden>'+icon('support')+'<b></b></button>'+
        '<div class="ak-mobile" dir="ltr">'+
          '<div class="ak-stick"><span></span></div>'+
          touchControls.map(k=>'<button type="button" aria-label="'+bindings[k]+'" data-hold="'+k+'">'+icon(k)+'<b></b></button>').join('')+
        '</div><div class="ak-shortcuts" dir="ltr"><kbd>W</kbd> BOOST &nbsp; <kbd>S</kbd> BRAKE &nbsp; <kbd>H</kbd> HELP</div>'+
        '<div class="ak-guide" hidden></div><div class="ak-count" role="status" hidden></div><div class="ak-scores" hidden></div>');
      controls={knob:$('.ak-stick span'),base:$('.ak-stick'),guide:$('.ak-guide'),count:$('.ak-count'),scores:$('.ak-scores'),reward:$('.ak-reward')};
      disp={};
      for(const k of touchControls)controls[k]=$('[data-hold="'+k+'"]');
      sound.level(true);
    }
    function start(retry=false){
      resetKeys();activateSound();
      if(live){if(phase==='hangar')live.ready(live.status.readyMe?null:o.id);return;}
      o.menu=false;o.cockpit=storage.cockpit===true;o.t=0;
      // Only keep the fastest run in this series of same-course attempts.
      // A fresh route, closed game or account change drops this reference.
      const repeat=retry&&solo&&mode==='circuit'&&level;
      const last=state;
      state=S.start(online?args.seed:repeat?last.seed:randomSeed(),mode,level);
      if(repeat){
        const a=last.splits,b=last.benchmark||[];
        state.benchmark=a.length>b.length||(a.length===b.length&&a.at(-1)<b.at(-1))?a.slice():b;
      }
      state.events.length=0;
      bank=0;countdown=2.6;
      playfield('count');sizeWorld();
      announce.textContent=mode==='combat'?'קרב אוויר. המטרה היא חמש הפלות.':'עברו במרכז השערים.';
    }
    function modal(title,body,actions,tag='') {
      return '<div class="ak-dim"><section class="ak-card">'+(tag?'<div class="ak-tag">'+tag+'</div>':'')+
        '<h2>'+title+'</h2>'+body+'<div class="ak-options">'+actions+'</div></section></div>';
    }
    function pause(){
      if(!['flight','count'].includes(phase))return;
      resetKeys();sound.level(false);
      if(live){
        live.neutral();
        stage('quit',modal('תפריט הקרב','<p>הקרב ממשיך בזמן שהתפריט פתוח. יציאה תעניק ליריב ניצחון.</p>'+
          '<div class="ak-tools">'+turnButton()+muteButton()+small('view','החלפת תצוגה','view')+expandButton()+'</div>',
          btn('keep','חזרה לקרב','play','ak-launch')+btn('exit','יציאה','exit')));
        return;
      }
      state.u.lock=0;state.u.locked=null;
      stage('paused',modal('הטיסה בהשהיה',
        '<div class="ak-tools">'+turnButton()+muteButton()+small('view','החלפת תצוגה','view')+
          expandButton()+'</div>',
        btn('resume','חזרה לטיסה','play','ak-launch')+
        '<div class="ak-tiles">'+challengeButton()+menuButton()+btn('restart','התחלה מחדש','again')+btn('menu','בחירת מטוס','jet')+'</div>'+
        '<div class="ak-foot">'+btn('help','איך משחקים','help','ak-link')+(args.standalone?'':btn('exit','יציאה','exit','ak-link'))+'</div>',
        online?'מול '+opponent:mode==='circuit'?'מסלול שערים':'קרב אוויר'));
      render();
    }
    function rewards(){
      if(phase!=='flight'||!state.u.support||state.u.respawn)return;
      pause();
      const menu=[['תיקון המטוס','עד 45 נקודות שלמות','repair'],
        ['חידוש המלאי','תותח, טילים ונורים','crate'],['מגן','7 שניות ללא נזק מירי','shield']];
      const choices=menu.map(([label,desc,ic],n)=>{
        const ready=S.canUse(state,n+1);
        return '<button type="button" class="ak-pick" data-ak="support'+(n+1)+'"'+(ready?'':' disabled')+'>'+
          icon(ic)+'<span>'+label+'<small>'+desc+'</small></span>'+(o.touch?'':'<kbd>'+(n+1)+'</kbd>')+'</button>';
      }).join('');
      stage('reward',modal('סיוע באוויר','',choices+btn('resume','שמירה להמשך','back','ak-link'),
        state.u.support>1?'שתי בחירות זמינות':'בחירה אחת זמינה'));
    }
    function selectReward(n){
      if(!S.canUse(state,n))return;
      if(phase==='reward')resume();
      if(phase==='flight'||phase==='count')o.input.reward=n;
    }
    function help(){
      if(live&&!['hangar','more'].includes(phase))return;
      if(phase==='flight'||phase==='count')pause();
      if(!['hangar','paused','more'].includes(phase))return;
      const touch=[
        ['היגוי','גררו בצד שמאל כדי לפנות, לטפס או לצלול. שחררו כדי להתיישר.'],
        ['מבער ובלם','לחיצה על החצים למעלה מפעילה את המבער. לחיצה נוספת מכבה אותו. החזיקו את החצים למטה לפנייה הדוקה.'],
        ['תותח',level?'כוונו לעיגול התכלת ולחצו על כפתור הירי למטחים קצרים.':'כוונו בעזרת העיגול במרכז והחזיקו את כפתור הירי.'],
        ['טיל','החזיקו את כפתור הטיל כשהיריב בכוונת. שחררו כשהטבעת ירוקה.'],
        ['התחמקות','בהתרעת טיל לחצו על הכוכב לפיזור נורים או על החץ המעגלי לגלגול.'],
        ['תא הטייס','סמל העין מחליף בין מבט חיצוני לתא הטייס.'],
        ['משחק לרוחב','סובבו את הטלפון. אם המסך נשאר לאורך, לחצו על ״לרוחב״ בתפריט. בהגדרות אפשר להפוך את כיוון הסיבוב.']
      ];
      const keys=[
        ['Mouse / ↑ ↓ ← →','כיוון המטוס'],['W / S','מבער ובלם אוויר'],['A / D','גלגול שמאלה או ימינה'],
        ['Click / Enter',level?'תותח. לחצו למטחים קצרים':'תותח. החזיקו לירי רצוף'],['Space','החזיקו לנעילה ושחררו כשהטבעת ירוקה'],
        ['F','נורים נגד טיל מתקרב'],['Right click','לחיצה ממושכת להגדלה'],['V / C','החלפת מבט או החזקה למבט חופשי'],
        ['Tab / Esc','טבלת הפלות או השהיה'],['M','תפריט טיסה']
      ];
      const keyboard=live?.paired?live.keys:keys;
      const rows=(o.touch?touch:keyboard).filter((_,i)=>{
        if(live?.paired&&o.touch&&i===6)return false;
        if(live&&!live.paired&&!o.touch)return i!==8;
        return mode!=='circuit'||!(o.touch?[2,3,4]:[3,4,5,8]).includes(i);
      });
      panel('help',modal('איך משחקים',
        '<div class="ak-tips">'+rows.map(([k,v])=>'<p><bdi dir="'+(o.touch?'rtl':'ltr')+'">'+k+'</bdi><span>'+v+'</span></p>').join('')+
        (level&&mode==='combat'?'<p><bdi>ירי מקדים</bdi><span>כוונו לעיגול התכלת שלפני המטוס וירו במטחים קצרים. הקשת סביב הכוונת מראה את חום התותח. אם היריב פיזר נורים, נסו לנעול עליו שוב.</span></p>':'')+
        (mode==='combat'?'<p><bdi>סיוע</bdi><span>אחרי שתי הפלות ברצף זוכים בסיוע. לחצו על הכוכב לבחירת תיקון, חימוש או מגן.</span></p>':'')+
        '<p><bdi>ניקוד</bdi><span>'+(live?'הפלה או התרסקות של היריב מזכה בנקודה. הראשון לשלוש נקודות או המוביל בתום 90 שניות מנצח.':mode==='circuit'?(level?'טוסו דרך המרכז כדי לצבור רצף דיוק. שער זהוב מוסיף 40 נקודות. פספוס מוריד 60 נקודות ומבטל את הבונוס בשער הזה. בניסיון חוזר תראו את הפרש הזמן מול הריצה הטובה ביותר באותו מסלול.':'בכל שער אפשר לקבל עד 200 נקודות. פספוס מחזיר אתכם לגישה ומוריד 60 נקודות.'):'פגיעות, התחמקויות ורצף הפלות מוסיפים נקודות. סיום מהיר ומטוס שלם מזכים בבונוס.')+'</span></p>'+
        '<p><bdi>תצוגה</bdi><span>הפס הירוק מציג את שלמות המטוס והכחול את המבער. החץ מראה לאן לפנות כש'+(mode==='circuit'?'השער':'היריב')+' מחוץ למסך.</span></p></div>',
        btn('return','חזרה','back','ak-launch')));
    }
    function results(){
      resetKeys();sound.level(false);
      const record=high(mode),score=state.score;
      if(score>record){storage[recordKey(mode)]=score;remember();}
      const rerun=solo&&level&&mode==='circuit';
      const answer=args.target!=null;
      const headline=answer?(score>args.target?'ניצחת באתגר':score===args.target?'תיקו':'הפסד באתגר'):
        state.win?(mode==='combat'?'ניצחון באוויר':'המסלול הושלם'):
        state.reason==='defeat'?'היריב ניצח':state.reason==='draw'?'תיקו':'הזמן הסתיים';
      const stats=mode==='combat'?[['הפלות',state.u.kills],['דיוק',Math.round(state.hits*100/(state.shots||1))+'%'],['התחמקויות',state.dodges]]:
        [['שערים',state.passed+'/'+state.goal],['זמן',root.WingHUD.timeLabel(Math.floor(state.time))],['החטאות',state.missed]];
      if(rerun)stats[1][1]=state.time.toFixed(1)+'s';
      const sub=online?(answer?'מול '+opponent+' · '+args.target+' נק׳':'לשלוח את התוצאה ל'+opponent+'?'):S.levels[level].name+' · שיא במכשיר '+high(mode);
      stage('result',modal(headline,
        '<div class="ak-points" dir="ltr">'+score.toLocaleString('en-US')+'</div><p>'+sub+'</p>'+
        '<dl class="ak-stats">'+stats.map(([k,v])=>'<div><dt>'+k+'</dt><dd dir="ltr">'+v+'</dd></div>').join('')+'</dl>'+
        (rerun?'<p class="ak-precision">'+state.perfect+' במרכז · רצף דיוק מרבי '+state.bestChain+'</p>':'')+
        '<p class="ak-feedback" role="status" hidden></p>',
        (online?btn('submit',answer?'שיתוף התוצאה':'שליחת האתגר','send','ak-launch'):'')+
          btn('restart',rerun?'שוב באותו מסלול':'טיסה נוספת','again',online?'':'ak-launch')+
          (rerun?btn('start','מסלול חדש','circuit'):'')+
          challengeButton()+btn('menu','בחירת מטוס','jet')+
          '<div class="ak-foot">'+(solo?menuButton():'')+(args.standalone?'':btn('exit','יציאה','exit','ak-link'))+'</div>',
          score>record?'שיא אישי חדש':frames[o.id].name+' · '+frames[o.id].model));
      announce.textContent=headline+' · '+score+' נקודות';
    }
    async function submit(){
      if(phase!=='result'||!online||saved)return;
      const round=args, message=$('.ak-feedback');
      const buttons=[...layer.querySelectorAll('button')];
      saved=true;
      buttons.forEach(el=>{el.disabled=el.dataset.ak!=='exit';});
      message.hidden=false;message.textContent='שומר את התוצאה…';
      try{
        await args.submit(state.score,mode);
        if(!closed&&args===round)close(true);
      }catch(err){
        if(closed||args!==round)return;
        saved=false;
        buttons.forEach(el=>{el.disabled=false;});
        const stale=['STALE_MATCH','NO_FRIEND','permission-denied'].includes(err.code||err.message);
        if(stale)$('[data-ak=submit]').disabled=true;
        message.textContent=stale?'האתגר השתנה או אינו זמין עוד. חזרו לרשימת החברים.':'לא ניתן לשמור כרגע. בדקו את החיבור ונסו שוב.';
      }
    }
    function scoreboard(){
      const sorted=state.actors.slice().sort((a,b)=>b.kills-a.kills||b.health-a.health);
      controls.scores.innerHTML='<b>טבלת הפלות</b>'+sorted.map(j=>'<p><span>'+safeText(j.name)+'</span><strong>'+j.kills+'</strong></p>').join('');
      controls.scores.hidden=false;
    }
    function display(){
      const j=state.u;
      if(phase==='count'){
        const v=Math.ceil(countdown);
        if(v!==disp.count) {
          sound.play('count');disp.count=v;
          controls.count.hidden=false;controls.count.textContent=v;
          controls.guide.hidden=false;controls.guide.textContent=live?'ראשון לשלוש הפלות':mode==='circuit'?'עברו במרכז השערים':'ראשון לחמש הפלות';
        }
      }else{
        let msg='';
        if(!live&&storage.tips!==false&&!j.respawn&&!state.warning&&state.time<16&&!j.lock){
          if(mode==='combat'&&level&&state.time<5&&!state.shots)msg='כוונו לעיגול התכלת וירו במטחים קצרים';
          else if(mode==='combat'&&state.time<5&&!state.shots)msg=o.touch?'החזיקו את כפתור הירי האדום':'לחיצה רצופה או Enter לירי';
          else if(mode==='circuit'&&level===2&&state.time<5&&!j.heat)msg=o.touch?'לחצו על החץ הכפול להפעלת המבער':'החזיקו W להפעלת המבער';
          else if(mode==='circuit'&&level&&state.time<5&&!state.missed)msg='טוסו דרך המרכז לבונוס דיוק';
          else if(state.time<7&&Math.abs(j.yaw)<.12)msg=o.touch?'גררו משמאל כדי לכוון':'כוונו בעכבר או בחצים';
          else if(mode==='combat'&&state.time>7&&!state.missilesFired)msg=o.touch?'החזיקו טיל לנעילה ושחררו לשיגור':'החזיקו רווח לנעילה ושחררו לשיגור';
          else if(mode==='circuit'&&state.time>6&&state.time<10&&!j.heat)msg=o.touch?'החצים למעלה מפעילים מבער':'החזיקו W להפעלת מבער';
        }
        if(msg!==disp.guide) {controls.guide.hidden=!msg;controls.guide.textContent=msg;disp.guide=msg;}
      }
      const available=phase==='flight'&&!j.respawn?j.support:0;
      if(available!==disp.available){
        controls.reward.hidden=!available;
        controls.reward.querySelector('b').textContent=available;
        disp.available=available;
      }
      if(held.has('Tab')&&mode==='combat'&&disp.scoreTick!==(state.tick>>3)){scoreboard();disp.scoreTick=state.tick>>3;}
      if(!o.touch)return;
      for(const [action,n] of [['fire',j.ammo],['lock',j.missiles],['flare',j.flareCount]]){
        if(disp[action]!==n){
          controls[action].querySelector('b').textContent=n;
          disp[action]=n;
        }
      }
      for(const k of touchControls) controls[k].classList.toggle('active',!!o.input[k]);
      controls.lock.classList.toggle('ready',j.lock>=1);
      controls.lock.classList.toggle('spent',!!j.missileWait||!j.missiles);
      controls.flare.classList.toggle('ready',!!state.warning&&j.flareWait<=0);
      controls.flare.classList.toggle('spent',!!j.flareWait||!j.flareCount);
      controls.roll.classList.toggle('spent',!!j.rollWait);
      controls.boost.classList.toggle('spent',j.cooling);
      controls.fire.classList.toggle('spent',j.reload>0||!!j.jammed);
    }
    function resume(){
      activateSound();resetKeys();countdown=Math.max(1,countdown);playfield('count');
    }
    function action(k,target){
      if(closed)return;
      const keyboard=target?.matches(':focus-visible');
      switch(k){
        case 'pair':if(phase==='hangar'&&!live&&!online)args.onPair?.();break;
        case 'exit':if(live?.local)live.exit();else close(false);break;
        case 'more':more();break;
        case 'records':records();break;
        case 'settings':settings();break;
        case 'challenge':openFriends();break;
        case 'landscape':
          turn=turn?0:side;resize();break;
        case 'direction':
          if(turn){
            side=turn=-turn;
            if(!live?.local){storage.landscapeSide=side;remember();}
            resize();
          }
          break;
        case 'light':case 'night':
          o.sunset=!o.sunset;storage.sunset=o.sunset;remember();render();
          if(phase==='settings')settings();
          else syncButtons();
          break;
        case 'tips':storage.tips=storage.tips===false;remember();settings();break;
        case 'camera':storage.cockpit=!storage.cockpit;remember();settings();break;
        case 'sens0':case 'sens1':case 'sens2':
          storage.sensitivity=sensitivity=Number(k.slice(-1));remember();settings();break;
        case 'prev':case 'next':
          if(live?.status.readyMe)return;
          o.id=(o.id+(k==='next'?1:2))%3;storage.plane=o.id;remember();hangar();break;
        case 'sound':case 'audio':
          muted=!sound.set(muted);storage.audio=!muted;remember();
          if(phase==='settings')settings();else syncButtons();
          break;
        case 'level0':case 'level1':case 'level2':
          if(solo&&phase==='hangar'){
            level=Number(k.slice(-1));storage.difficulty=level;remember();hangar();
            if(keyboard)$('[data-ak='+k+']').focus({preventScroll:true});
          }
          break;
        case 'combat':case 'circuit':
          if(!online||args.target==null){
            mode=k;if(!online){storage.mode=mode;remember();}
            hangar();
            if(keyboard)$('[data-ak='+k+']').focus({preventScroll:true});
          }
          break;
        case 'menu':hangar();break;
        case 'restart':start(true);break;
        case 'start':start();break;
        case 'reward':rewards();break;
        case 'support1':case 'support2':case 'support3':selectReward(Number(k.slice(-1)));break;
        case 'pause':pause();break;
        case 'resume':resume();break;
        case 'keep':netKey='';syncLive();break;
        case 'again':live?.again();break;
        case 'help':help();break;
        case 'return':back();break;
        case 'submit':submit();break;
        case 'expand':
          (expanded()?page.exitFullscreen():host.requestFullscreen()).catch(()=>{
            announce.textContent='הדפדפן לא אישר מעבר למסך מלא.';
          });break;
        case 'view':
          if(phase==='flight')focusGraceUntil=performance.now()+150;
          o.cockpit=!o.cockpit;render();break;
      }
    }
    function escape(){
      if(saved){close(false);return;}
      if(phase==='friends')social?.querySelector('[data-arena-back]')?.click();
      else if(panels.length)back();
      else if(phase==='quit')action('keep');
      else if(phase==='paused'||phase==='reward')resume();
      else if(phase==='flight'||phase==='count')pause();
      else if(live?.local&&phase==='result')live.exit();
      else if(args.standalone)hangar();
      else close(false);
    }
    // Client coordinates are physical. The stick, mouse aim, hangar drag
    // and HUD all operate in the same logical frame as the renderer.
    function position({clientX:x,clientY:y}){
      const r=host.getBoundingClientRect();
      if(rotation===1)return [y-r.top,r.right-x];
      if(rotation===-1)return [r.bottom-y,x-r.left];
      return [x-r.left,y-r.top];
    }
    function pointerDown(e) {
      if(e.pointerType==='touch'&&!o.touch){o.touch=true;host.classList.add('ak-touch');}
      if(phase==='friends'||e.target.closest('[data-ak]'))return;
      const [x,y]=position(e);
      if(phase==='hangar'){
        if(e.target.closest('.ak-select'))return;
        rotating={id:e.pointerId,x,y,a:o.orbit};
        host.setPointerCapture(e.pointerId);return;
      }
      if(!['flight','count'].includes(phase))return;
      e.preventDefault();
      const button=e.target.closest('[data-hold]');
      if(e.pointerType!=='mouse'&&!o.touch){o.touch=true;host.classList.add('ak-touch');}
      if(button){
        const k=button.dataset.hold;
        if(k==='boost')boostSwitch=!boostSwitch;
        else if(k==='flare')o.input.flare=true;
        else if(k==='roll')o.input.roll=o.input.x<0?-1:1;
        else manual.set(e.pointerId,k);
      }else if(e.pointerType==='mouse'){
        if(e.button===2)zooming=true;
        else if(e.button===0){filming=true;if(!e.target.closest('.ak-stick'))pointerMove(e);}
      }else if(x<w*.61&&!stick){
        const r=controls.base.getBoundingClientRect();
        let [dx,dy]=position({clientX:r.left+r.width/2,clientY:r.top+r.height/2});
        if(Math.hypot(x-dx,y-dy)>r.width*.65){dx=x;dy=y;}
        stick={id:e.pointerId,x:dx,y:dy,r:Math.max(31,r.width*.36)};
        pointerMove(e);
      } else if(!stick||stick.id!==e.pointerId)manual.set(e.pointerId,'fire');
      host.setPointerCapture(e.pointerId);
      flushControls();
    }
    function pointerMove(e) {
      const [x,y]=position(e);
      if(rotating&&rotating.id===e.pointerId){
        o.orbit=rotating.a-(x-rotating.x)/w*TAU;render();return;
      }
      if(!['flight','count'].includes(phase))return;
      if(stick&&stick.id===e.pointerId){
        const dx=x-stick.x,dy=y-stick.y,r=Math.max(stick.r,Math.hypot(dx,dy));
        // Leave room for small corrections on a phone. At the edge
        // of the stick a full turn still has the same authority.
        const travel=Math.min(1,Math.hypot(dx,dy)/stick.r);
        const response=level?(travel<.047?0:.54+.46*travel):1;
        // Change the response curve, keeping both the dead zone and full
        // deflection so every pilot retains the same turning authority.
        const factor=1+(sensitivity-1)*.48*(1-travel);
        o.input.x=dx/r*response*factor;o.input.y=-dy/r*response*factor;
        controls.knob.style.transform='translate('+o.input.x*stick.r+'px,'+(-o.input.y)*stick.r+'px)';
        return;
      }
      if(e.pointerType!=='mouse'||e.target.closest('button')||manual.has(e.pointerId))return;
      if(held.has('KeyC')){
        o.orbit=(x/w-.5)*TAU;o.lookY=clamp((.5-y/h)*2.15,-1.12,1.12);o.cursor=null;
      } else {
        o.cursor=[x,y];
        const radius=Math.max(75,Math.min(w,h)*.40);
        let dx=x-w*.5,dy=y-cam.cy;
        const r=Math.max(radius,Math.hypot(dx,dy));
        o.input.x=Math.abs(dx)<7?0:dx/r;
        o.input.y=Math.abs(dy)<7?0:-dy/r;
      }
    }
    function pointerUp(e){
      if(rotating&&rotating.id===e.pointerId)rotating=null;
      const cancelled=e.type==='pointercancel'||
        (e.type==='lostpointercapture'&&manual.get(e.pointerId)==='lock');
      manual.delete(e.pointerId);
      if(stick&&stick.id===e.pointerId){
        stick=null;controls.knob.style.transform='';o.input.x=o.input.y=0;
      }
      if(e.pointerType==='mouse'){
        filming=Boolean(e.buttons&1);zooming=Boolean(e.buttons&2);
      }
      if(cancelled){state.u.locked=null;state.u.lock=0;live?.neutral();}
      flushControls();
    }
    function keyDown(e) {
      if(closed||!host.isConnected||e.altKey||e.metaKey||e.ctrlKey)return;
      const k=e.code;
      if(k==='Escape'){e.preventDefault();if(!e.repeat)escape();return;}
      if(phase==='friends'||e.isComposing)return;
      if(k==='KeyM'&&!e.repeat&&!live?.paired){
        e.preventDefault();
        if(phase==='flight'||phase==='count')pause();
        else if(panels.length)back();else more();
        return;
      }
      if((phase==='flight'||phase==='reward')&&/^(Digit|Numpad)[123]$/.test(k)) {
        e.preventDefault();if(!e.repeat)selectReward(Number(k.slice(-1)));return;
      }
      if(k==='KeyH'&&!e.repeat){
        e.preventDefault();if(phase==='help')action('return');else if(phase!=='result')help();return;
      }
      if(phase==='hangar'&&['ArrowLeft','ArrowRight'].includes(k)) {
        e.preventDefault();if(!e.repeat)action(k==='ArrowLeft'?'prev':'next');return;
      }
      if(phase==='hangar'&&k==='Enter'&&!e.target.closest('button')){
        e.preventDefault();if(!e.repeat)start();return;
      }
      if(!['flight','count'].includes(phase))return;
      if(!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','KeyW','KeyS','KeyA','KeyD','Space','Enter','KeyF','KeyC','KeyV','Tab','KeyP','ShiftLeft','ShiftRight'].includes(k))return;
      e.preventDefault();if(e.repeat)return;
      if(k==='KeyP'){pause();return;}
      if(k.startsWith('Arrow')||k==='KeyC'){o.cursor=null;o.input.x=o.input.y=0;}
      if(k==='KeyC')live?.neutral();
      if(k==='KeyV')o.cockpit=!o.cockpit;
      if(k==='KeyA'||k==='KeyD')o.input.roll=k==='KeyD'?1:-1;
      if(k==='KeyF')o.input.flare=true;
      if(k==='Tab'&&mode==='combat')scoreboard();
      held.add(k);flushControls();
    }
    function keyUp(e){
      const k=e.code;held.delete(k);
      if(k==='Tab'&&controls.scores)controls.scores.hidden=true;
      if(k==='KeyC'){o.orbit=0;o.lookY=0;}
      flushControls();
    }
    // A quick trigger or countermeasure can begin and end between graphics
    // frames. Deliver those transitions immediately, even on a busy GPU.
    function flushControls(){
      if(live&&!document.hidden&&(phase==='flight'||phase==='count'))live.input(input(),true);
    }
    function input() {
      const i=o.input;
      i.digital=!o.cursor&&!stick;
      if(i.digital) {
        i.x=Number(held.has('ArrowRight'))-Number(held.has('ArrowLeft'));
        i.y=Number(held.has('ArrowUp'))-Number(held.has('ArrowDown'));
      }
      const actions=Array.from(manual.values());
      i.boost=boostSwitch||held.has('KeyW');
      i.brake=held.has('KeyS')||actions.includes('brake');
      i.fire=filming||held.has('Enter')||actions.includes('fire');
      i.lock=held.has('Space')||actions.includes('lock');
      if(held.has('KeyC')){i.fire=i.lock=false;state.u.lock=0;state.u.locked=null;}
      return i;
    }
    function advance(dt) {
      if(phase==='count'){
        countdown-=dt;
        if(countdown<=0){
          phase='flight';host.dataset.phase=phase;controls.count.hidden=true;
          sound.play('go');bank=0;
        }
      }
      if(phase==='flight'){
        bank+=dt;
        const i=input();
        while(bank>=S.STEP&&!state.ended) {
          S.tick(state,i);bank-=S.STEP;i.flare=false;i.roll=0;i.reward=0;
          state.events.forEach(e=>sound.play(e.type));
        }
        o.t=state.time;
        const magnify=zooming||held.has('ShiftLeft')||held.has('ShiftRight');
        o.zoom=S.mix(o.zoom,magnify?1.62:state.u.boost?.91:1,Math.min(1,dt*7));
        if(state.ended){render();results();return;}
        sound.engine(state);
      }
      if(['count','flight'].includes(phase))display();
    }
    // The real-time adapter owns the clock, round transitions and aircraft
    // state. Keep its results out of the local high score and friend journal.
    function syncLive(){
      const n=live.status;
      if(n.connected&&(['idle','offer'].includes(n.phase)||n.closed?.[live.seat])){close();return;}
      const lost=!n.connected||n.waiting;
      const key=[n.id,n.phase,n.failed,n.lastRound,lost,n.readyMe,n.readyOther,n.asked,n.invited,n.otherGone,n.over,lost?n.left:0].join('|');
      if(key===netKey)return;
      if(n.failed){
        resetKeys();sound.level(false);
        const messages={network:'החיבור לזירה נקטע. אפשר לנסות לחזור דרך כרטיס החבר.',
          closed:'הזמן להצטרפות הסתיים או שהקרב נסגר. אפשר לשלוח הזמנה חדשה.',
          limit:'הזירה הגיעה למגבלת המשחקים. אפשר לשחק לבד או לשלוח אתגר בתורות.',
          occupied:'הקרב כבר פתוח בחלון אחר. אפשר להמשיך לשחק משם.',
          removed:'החיבור בין שני החשבונות כבר אינו פעיל.'};
        stage('lost',modal('הקרב נסגר','<p>'+messages[n.failed]+'</p>',btn('exit','חזרה לחברים','back')));
      }else if(n.phase==='joining'||n.phase==='arrival'){
        const arrived=n.phase==='arrival';
        stage('joining',modal(arrived?'ממתינים ל'+opponent:'מתחברים לזירה',
          '<p>'+(arrived?'ברגע ששניכם תהיו כאן תוכלו לבחור מטוסים.':'בודקים את ההזמנה ופותחים חדר פרטי לשניכם.')+'</p>',
          btn('exit','ביטול','exit')));
      }else if(lost){
        resetKeys();sound.level(false);
        stage('lost',modal('ממתינים לחיבור','<p>'+(n.connected?'החיבור של היריב נותק. המשחק בהמתנה לעוד '+n.left+' שניות.':
          'מנסים להתחבר שוב. אם החיבור יחזור בזמן, הקרב ימשיך מאותה נקודה.')+'</p>',
          btn('exit','יציאה','exit')));
      }else if(n.phase==='hangar'){
        if(!panels.length)hangar();
      }else{
        const sample=live.sample(0,sound.play);
        if(!sample||n.phase==='result'&&!sample.ended)return;
        state=sample;
        o.id=state.u.plane;o.sunset=!!(n.seed%2);o.menu=false;o.t=state.time;
        if(n.phase==='result'){
          resetKeys();sound.level(false);render();
          const headline=state.winner===-1?'תיקו':state.win?'ניצחת בקרב':'היריב ניצח';
          const reason=state.reason==='left'?(state.win?'היריב פרש':'פרשת מהקרב'):state.reason==='offline'?'היריב התנתק':
            state.reason==='time'?'הזמן הסתיים':'דו־קרב חי';
          const message=n.otherGone?'היריב יצא מהזירה':n.lastRound?'לסיבוב נוסף שלחו הזמנה חדשה.':n.asked?'מחכים לאישור היריב':n.invited?'היריב מציע קרב חוזר':'מוכנים לקרב חוזר?';
          stage('result',modal(headline,
            '<div class="ak-duel-score"><div><strong>'+state.u.kills+'</strong>אני</div><span>VS</span>'+
              '<div><strong>'+state.enemies[0].kills+'</strong>'+opponent+'</div></div><p role="status">'+message+'</p>',
            (n.otherGone||n.lastRound?'':btn('again',n.asked?'ביטול הבקשה':n.invited?'אישור קרב חוזר':'סיבוב נוסף',n.asked?'exit':'again',n.asked?'':'ak-launch'))+
            btn('exit',live?.local?'בחירת מטוס':'חזרה לחברים','back','ak-link'),reason));
          announce.textContent=headline;
        }else if(phase!=='quit'||!netKey){
          if(!['count','flight'].includes(phase)){
            resetKeys();o.cockpit=storage.cockpit===true;playfield(n.phase);sizeWorld();
          }else if(n.phase==='flight'&&phase==='count'){
            phase='flight';host.dataset.phase=phase;controls.count.hidden=true;sound.play('go');
          }
          announce.textContent='דו־קרב חי. הראשון לשלוש הפלות מנצח.';
        }
      }
      netKey=key;
    }
    function liveFrame(dt){
      const sample=live.sample(dt,sound.play);
      if(!sample)return;
      state=sample;countdown=Math.max(1,live.status.left);
      o.t=state.time;
      live.input(input());
      const magnify=zooming||held.has('ShiftLeft')||held.has('ShiftRight');
      o.zoom=S.mix(o.zoom,magnify?1.62:state.u.boost?.91:1,Math.min(1,dt*7));
      sound.engine(state);display();
    }
    function watchDuelFrames(delta){
      if(!live||renderer.kind!=='webgl'||!delta||document.hidden)return;
      // Two simultaneous software GL contexts can starve the browser's
      // input queue. First try fewer pixels. Change renderers only if very
      // slow frames persist at the floor. A single shader compile, tab
      // switch or window resize should never force a quality change.
      // Time over a 12 fps budget also counts alternating stalls and
      // bursts of quick callbacks. Cap any one sample below the threshold.
      slowTime=Math.max(0,slowTime+Math.min(.35,delta)-1/12);
      if(slowTime<.40)return;
      if(scale>.55){
        scale=.54;slowTime=framesCost=samples=0;sizeWorld();
      }else fallback();
    }
    function loop(t) {
      if(closed)return;
      if(live)syncLive();
      if(closed)return;
      const delta=last?Math.max(0,(t-last)/1000):0;
      if(phase==='hangar'){
        if(!o.calm&&delta>=1/32){
          watchDuelFrames(delta);
          menuClock+=Math.min(.12,delta);o.t=menuClock;
          if(!rotating)o.orbit=S.wrap(o.orbit)*Math.exp(-delta*1.7);
          render();last=t;
        } else if(!last||o.calm)last=t;
      } else {
        if(!document.hidden&&(phase==='flight'||phase==='count')){
          if(delta>2&&!live){pause();}
          else {
            watchDuelFrames(delta);
            // Simulation does not depend on render frequency. Drop resolution
            // first on slower phones, leaving text and controls at native scale.
            if(delta>0){framesCost+=Math.min(.25,delta);samples++;}
            const busy=samples>=8&&framesCost/samples>.042;
            if(busy||samples>=45){
              const ms=1000*framesCost/samples;
              const next=clamp(scale*(ms>65?.68:ms>40?.78:ms>31?.89:ms<18.4?1.08:1),.54,1);
              if(Math.abs(next-scale)>.035){scale=next;sizeWorld();}
              framesCost=samples=0;
            }
            if(live)liveFrame(Math.min(.1,delta));else advance(Math.min(.25,delta));
            render();
          }
        }
        last=t;
      }
      raf=requestAnimationFrame(loop);
    }
    // The picker belongs to the same fullscreen surface. A challenge borrows
    // that renderer and leaves the previous solo simulation in memory only.
    function openFriends(){
      if(!solo||!args.onFriends||social||!['hangar','paused','result','more'].includes(phase))return;
      const before=phase,focus=page.activeElement;
      const box=social=page.createElement('dialog');
      box.className='ak-social';box.dir='rtl';
      surface.appendChild(box);
      resetKeys();sound.level(false);
      host.dataset.phase=phase='friends';layer.hidden=true;
      box.addEventListener('close',()=>{
        if(closed||social!==box)return;
        box.remove();social=null;
        host.dataset.phase=phase=before;layer.hidden=false;
        syncButtons();last=0;
        (focus?.isConnected?focus:host).focus({preventScroll:true});
      },{once:true});
      args.onFriends(box);
    }
    function canMatch(){
      return !closed&&phase==='friends'&&!!social?.open&&!social.hidden&&!parked;
    }
    function match(options){
      if(!canMatch())return;
      parked={args,mode,level,state,bank,countdown,scale,view:{...o},nodes:[...layer.childNodes],panels:panels.splice(0)};
      social.hidden=true;social.inert=true;layer.hidden=false;
      configure(options);resetKeys();netKey='';saved=false;scale=1;
      mode=live?'duel':args.mode==='circuit'?'circuit':'combat';level=0;
      o.target=args.target;o.sunset=!!(args.seed%2);o.cockpit=false;o.menu=true;
      state=S.start(args.seed||1,mode,level);
      last=slowTime=framesCost=samples=0;
      if(live)syncLive();else hangar();
      resize();
    }
    function returnToFriends(sent){
      const backTo=parked,done=args.onExit;
      live?.leave();sound.level(false);
      configure(backTo.args);parked=null;netKey='';saved=false;
      ({mode,level,state,bank,countdown,scale}=backTo);
      Object.assign(o,backTo.view,{touch:o.touch});
      resetKeys();last=slowTime=framesCost=samples=0;
      stage('friends','');layer.hidden=true;layer.replaceChildren(...backTo.nodes);
      panels.push(...backTo.panels);
      social.hidden=false;social.inert=false;
      social.querySelector('[data-arena-back]')?.focus({preventScroll:true});
      announce.textContent='';resize();
      done?.(sent);
    }
    function close(sent=false,force=false) {
      if(closed)return;
      if(parked&&!force){returnToFriends(sent);return;}
      closed=true;
      if(parked){live?.leave();configure(parked.args);parked=null;}
      if(social?.open)social.close();
      cancelAnimationFrame(raf);ro.disconnect();ac.abort();
      sound.close();renderer.free();
      if(expanded())page.exitFullscreen().catch(()=>{});
      host.innerHTML='';
      args.onExit?.(sent);
    }
    bind(host,'click',e=>{
      const target=e.target.closest('[data-ak]');if(!target)return;
      action(target.dataset.ak,target);
    });
    bind(host,'contextmenu',e=>e.preventDefault());
    bind(host,'pointerdown',pointerDown);
    bind(host,'pointermove',pointerMove);
    for(const event of ['pointerup','pointercancel','lostpointercapture'])bind(host,event,pointerUp);
    bind(host,'pointerleave',e=>{if(e.pointerType==='mouse'&&!filming){o.cursor=null; o.input.x=o.input.y=0;}});
    bind(inputWindow,'keydown',keyDown);bind(inputWindow,'keyup',keyUp);
    function blur(){
      if(live){resetKeys();live.neutral();return;}
      // An embedded browser can return keyboard focus to its parent in
      // the same gesture that launched a flight or switched views. Drop
      // all inputs even then. Hidden pages and later blurs always pause.
      if((phase==='count'||phase==='flight')&&!page.hidden&&performance.now()<focusGraceUntil){
        focusGraceUntil=-Infinity;
        resetKeys();state.u.lock=0;state.u.locked=null;return;
      }
      pause();
    }
    if(live?.paired)bind(host,'shahak:cancel-input',blur);
    bind(inputWindow,'blur',blur);
    if(inputWindow!==root)bind(root,'blur',blur);
    bind(document,'visibilitychange',()=>{if(document.hidden)blur();last=slowTime=0;});
    const ro=new ResizeObserver(resize);ro.observe(host);
    if(live)syncLive();else hangar();
    resize();
    raf=requestAnimationFrame(loop);
    return {close,escape,canMatch,match};
  }
  root.Shahak={mount};
})(window);
