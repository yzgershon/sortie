/* SHAHAK is an isolated, full-screen arcade panel. The host supplies only
   an alias and challenge settings, or an optional real-time match channel. */
(function (root) {
  'use strict';
  const S=root.WingSim, W=root.WingWorld, frames=root.WingModels.frames;
  const {clamp,PI,TAU}=S;
  const C=root.WingCareer,{roster,paints,unlocked}=root.WingModels;
  const Ops=root.WingOps;
  const glyphs={
    copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16h-.5A1.5 1.5 0 0 1 3 14.5v-10A1.5 1.5 0 0 1 4.5 3h10A1.5 1.5 0 0 1 16 4.5V5"/>',
    map:'<path d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17"/>',
    loadout:'<path d="m12 2 3 9 7 3v2l-8-1v4l2 2v1l-4-1-4 1v-1l2-2v-4l-8 1v-2l7-3zM4 7V4m-2 2h4m13-2v4m-2-2h4"/>',
    replay:'<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/><path d="m11 9 5 3-5 3z" fill="currentColor"/>',
    campaign:'<path d="m12 2 9 4v6c-1 5-5 8-9 10-4-2-8-5-9-10V6zM7 13l5-5 5 5m-10 4 5-5 5 5"/>',
    group:'<path d="m9 8 3-5 3 5-3-1zm-7 9 3.5-6L9 17l-3.5-1zM15 17l3.5-6 3.5 6-3.5-1zm-6 3h6"/>',
    hangar:'<path d="M2 21V8l10-5 10 5v13M5 20V10h14v10M6 13h12M6 16h12M1 21h22"/>',
    padlock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 6v-2"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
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
    const career=!live?.paired&&root.Insignia?.pilot?.()||{
      xp:()=>live?.paired?0:C.clean(storage.xp),
      equipment:()=>live?.paired?{}:storage,
      award(amount){const before=this.xp();storage.xp=before+amount;remember();return {amount,before,after:this.xp(),persisted:true};},
      equip(plane,paint){if(!live?.paired){Object.assign(storage,{plane,paint});remember();}}
    };
    const equipment=career.equipment(),rank=C.info(career.xp()).index;
    const prefs=career.operations?.()||storage.operations||{};
    const setup={
      area:S.region(prefs.area).id,
      formation:Number.isInteger(prefs.formation)&&S.formations[prefs.formation]?prefs.formation:0,
      stars:S.missions.map((_,i)=>Math.min(3,C.clean(prefs.stars?.[i]))),
      kits:frames.map((_,i)=>S.kit(prefs.kits?.[i]))
    };
    let mission=-1,desk=null,tape=Ops.recorder(),playback=null,mapOpen=false,combatArea=-1;
    let lastTap=null,taps=new Map(),lastDirection=1;
    function saveOps(){
      if(career.saveOperations)return career.saveOperations(setup);
      storage.operations=setup;remember();return true;
    }
    function unlockedMission(){const i=setup.stars.findIndex(n=>!n);return i<0?S.missions.length-1:i;}
    let browsing=null;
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
    const o={t:0,id:unlocked(equipment.plane,rank)?equipment.plane:0,paint:paints[equipment.paint]?.unlock<=rank?equipment.paint:0,menu:true,orbit:0,
      calm:reduced||document.documentElement.dataset.theme==='calm',input:blank(),
      cockpit:false,zoom:1,touch:phone||touchUI(),target:args.target,sunset:online?!!(args.seed%2):storage.sunset!==false};
    let format=storage.format==='dogfight'?'dogfight':'quick';
    let netKey='',mode=live?'duel':(online?args.mode:storage.mode)==='circuit'?'circuit':'combat';
    let w=0,h=0,phase='boot',state=S.start(args.seed||1,mode,level,'timed',{area:solo?setup.area:0}),cam;
    let raf=0,last=0,bank=0,countdown=0,closed=false,saved=false,muted=true;
    let filming=false,zooming=false,rotating=null,stick=null;
    let menuClock=0,scale=1,framesCost=0,samples=0,focusGraceUntil=-Infinity;
    let controls={},disp={},held=new Set(),manual=new Map();
    const panels=[];
    let side=storage.landscapeSide===-1?-1:1;
    let social=null,parked=null,turn=phone?side:0,rotation=0;
    let sensitivity=[0,2].includes(storage.sensitivity)?storage.sensitivity:1;
    const touchControls=['brake','boost','fire','lock','flare'];
    const bindings={brake:'בלם אוויר',boost:'לחיצה ממושכת למבער',fire:'ירי',lock:'לחיצה ממושכת לנעילה, שחרור לשיגור',flare:'נורים'};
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
      combatArea=state.area||0;
      try{renderer=W.create(scene,low,!!live,combatArea);}
      catch(e) {
        if(low)throw e;
        const replacement=scene.cloneNode();
        scene.replaceWith(replacement);scene=replacement;
        renderer=W.create(scene,true,!!live,combatArea);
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
      if(!next)host.querySelector('.ak-phone-hint')?.remove();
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
      if(combatArea!==(state.area||0)){
        const low=renderer.kind==='canvas';renderer.free();
        if(renderer.kind==='webgl'){
          try{renderer=W.create(scene,false,!!live,state.area||0);combatArea=state.area||0;}
          catch(_){fallback();}
        }else{renderer=W.create(scene,low,!!live,state.area||0);combatArea=state.area||0;}
      }
      const cockpit=(o.cockpit||!!playback)&&!o.menu;
      if(cockpitVisible!==cockpit){host.classList.toggle('ak-cockpit',cockpit);cockpitVisible=cockpit;}
      const frame=playback?tape.view(playback.time/playback.duration):null;
      const view=frame?{...o,menu:false,id:frame.u.plane??3,paint:frame.u.paint||0,replay:true,
        cockpit:true,orbit:0,lookY:0,zoom:1,t:frame.time,input:blank()}:o;
      cam=W.camera(frame||state,view,w,h);renderer.draw(cam);
      hud.draw(cam,frame||state,view);
    }
    function resetKeys() {
      held.clear();manual.clear();taps.clear();lastTap=null;
      zooming=false;filming=false;stick=null;rotating=null;
      o.input=blank();o.cursor=null;o.lookY=0;o.orbit=0;o.zoom=1;
      if(controls.knob)controls.knob.style.transform='';
    }
    function stage(next,html,preserve=false) {
      if(!preserve)panels.length=0;
      if(mapOpen)closeChart();
      if(playback)stopReplay();
      phase=next;host.dataset.phase=phase;
      if(next==='hangar')announce.textContent='';
      if(next!=='count')host.classList.remove('ak-opening');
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
      const label=b.classList.contains('ak-sortie')?'משחק אונליין':'אתגר חבר';
      b.setAttribute('aria-label',count?label+' · הזמנות חדשות '+count:label);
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
        '<th scope="col">מהיר</th><th scope="col">דו־קרב</th><th scope="col">שערים</th><th scope="col">אתגר</th></tr></thead><tbody>'+
        S.levels.map((v,n)=>'<tr'+(solo&&level===n?' class="ak-selected"':'')+'><th scope="row">'+v.name+'</th>'+
          ['quick','dogfight','circuit','combat'].map(k=>'<td dir="ltr">'+(high(k,n)?high(k,n).toLocaleString('en-US'):'—')+'</td>').join('')+'</tr>').join('')+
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
    function rankButton(){
      const p=C.info(career.xp());
      return '<button type="button" data-ak="rank" class="ak-career" dir="ltr">'+C.patch(p.xp)+
        '<span><strong>'+p.name+'</strong><b>'+p.xp.toLocaleString('en-US')+' XP</b>'+
        '<progress max="100" value="'+p.percent+'" aria-label="התקדמות בדרגה"></progress></span></button>';
    }
    function careerScreen(){
      const p=C.info(career.xp());
      const path=C.steps.map((v,i)=>{
        const jet=roster.find(n=>frames[n].unlock===i),style=paints.find(n=>n.unlock===i);
        const reward=i===0?'F-15I · F-16I':jet!=null?frames[jet].model:style?'צבע '+style.name:'';
        return '<li'+(i===p.index?' aria-current="step"':'')+' class="'+(i<=p.index?'earned':'')+'">'+
          C.patch(v)+'<b dir="ltr">'+C.names[i]+'</b><span dir="ltr">'+v.toLocaleString('en-US')+' XP</span><em>'+reward+'</em>'+
          icon(i<=p.index?'check':'padlock')+'</li>';
      });
      panel('rank','<div class="ak-dim"><section class="ak-card ak-ranks">'+heading('דרגות טיסה')+
        '<p dir="ltr">'+p.name+'　/　'+p.xp.toLocaleString('en-US')+' XP</p>'+
        '<p>'+(root.Insignia?'כל שעת טיסה ביומן מעניקה 60 XP וכל תדריך מעניק 25 XP. ':'')+
        'נקודות משחק מתקבלות בסוף סיבוב לפי הביצועים ורמת הקושי.</p><ol>'+path.join('')+'</ol></section></div>');
      const item=layer.querySelector('[aria-current=step]');
      if(item&&p.index>2)layer.querySelector('ol').scrollTop=item.offsetTop-item.offsetHeight*2;
    }
    function equip(id,paint){
      const rank=C.info(career.xp()).index;
      if(!unlocked(id,rank)||!paints[paint]||paints[paint].unlock>rank)return false;
      o.id=id;o.paint=paint;career.equip(id,paint);
      return true;
    }
    function airframe(ready=false){
      const jet=frames[o.id];
      return '<div class="ak-tail" dir="ltr">'+(ready?'':small('prev','המטוס הקודם','back','ak-flip'))+
        '<button type="button" class="ak-nameplate" data-ak="bay" '+(ready?'disabled':'')+'>'+
        '<span><b>'+jet.model+'</b><small dir="rtl">'+jet.name+'</small></span>'+
        '<em>'+icon('hangar')+'האנגר</em></button>'+(ready?'':small('next','המטוס הבא','back'))+'</div>';
    }
    function bay(){
      if(live?.status.readyMe)return;
      const p=C.info(career.xp());
      if(!browsing)browsing={id:o.id,paint:o.paint};
      const jet=frames[o.id],ok=unlocked(o.id,p.index),color=paints[o.paint];
      const showFlight=ok&&color.unlock<=p.index,need=Math.max(jet.unlock,color.unlock);
      const body='<div class="ak-deck ak-bay">'+
        '<header class="ak-deck-head">'+small('discard','חזרה','exit')+rankButton()+'</header>'+
        '<div class="ak-bay-caption" dir="ltr">'+small('prev','המטוס הקודם','back','ak-flip')+
        '<span><b>'+jet.model+'</b><small>'+jet.name+'　/　'+(roster.indexOf(o.id)+1)+' · '+roster.length+'</small></span>'+
        small('next','המטוס הבא','back')+'</div>'+
        (solo?'<div class="ak-bay-spec">'+specStrip(o.id,setup.kits[o.id])+'</div>':'')+
        '<section class="ak-briefing"><h2>האנגר</h2><div class="ak-fleet" role="group" aria-label="מטוסים">'+roster.map(id=>
          '<button dir="ltr" type="button" data-ak="craft'+id+'" aria-pressed="'+(o.id===id)+'">'+frames[id].model+
          (unlocked(id,p.index)?'':icon('padlock'))+'</button>').join('')+'</div>'+
        '<div class="ak-paint-title">צביעה <strong>'+color.name+'</strong></div>'+
        '<div class="ak-finishes" role="group" aria-label="צביעה">'+paints.map((v,n)=>
          '<button type="button" data-ak="paint'+n+'" aria-label="'+v.name+'" title="'+v.name+'" aria-pressed="'+(o.paint===n)+'">'+
          '<svg viewBox="0 0 44 26" aria-hidden="true"><path fill="'+v.swatch[0]+'" d="M0 0h44v26H0z"/>'+
          '<path fill="'+v.swatch[1]+'" d="M21 0h23v26H6z"/><path fill="'+v.swatch[2]+'" d="M31 0h5L21 26h-5z"/></svg>'+
          (v.unlock>p.index?icon('padlock'):'')+'</button>').join('')+'</div>'+
        (showFlight?btn('equip','בחירה לטיסה','check','ak-launch'):'<div class="ak-locked">'+icon('padlock')+'<span>נפתח בדרגת <bdi>'+C.names[need]+'</bdi></span><bdi>'+C.steps[need].toLocaleString('en-US')+' XP</bdi></div>')+
        '</section></div>';
      stage('bay',body);render();
    }
    function exitBay(accept){
      if(!browsing)return;
      const prior=browsing;
      if(!accept||!equip(o.id,o.paint))Object.assign(o,prior);
      browsing=null;hangar();
    }
    function specStrip(id,items){
      const f=S.fit(id,items);
      const vals=[['מהירות',Math.round(295*f.pace*3.6),1175],['זריזות',Math.round(f.turn*100),118],['דלק להאצה',f.fuel,46]];
      return '<div class="ak-specs"><div><bdi>'+frames[id].model+'</bdi> <span>'+f.title+'</span></div>'+
        vals.map(([name,value,max],i)=>'<span>'+name+'<bdi>'+value+[' קמ״ש','',' שנ׳'][i]+'</bdi><progress value="'+value+'" max="'+max+'"></progress></span>').join('')+
        '</div>';
    }
    function mapArt(sel,area){
      const el=$(sel);if(el)Ops.chart(el,null,false,area,true);
    }
    function operationScreen(select=unlockedMission()){
      if(!solo)return;
      mission=clamp(select,0,unlockedMission());
      const at=S.missions[mission],points=setup.stars.reduce((a,b)=>a+b,0);
      const html='<div class="ak-ops ak-campaign"><header>'+small('menu','חזרה','exit')+'<h2>מערכה</h2>'+
        '<div class="ak-medals" dir="ltr">'+points+' / '+(3*S.missions.length)+' '+icon('campaign')+'</div></header>'+
        '<div class="ak-chapters">'+S.missions.map((m,i)=>
          '<button type="button" data-ak="mission'+i+'" '+(i>unlockedMission()?'disabled':'')+' aria-pressed="'+(i===mission)+'">'+
          '<bdi>'+m.chapter+'</bdi><span>'+m.name+'</span>'+
          (i>unlockedMission()?icon('padlock'):'<b class="ak-stars" dir="ltr" aria-label="'+setup.stars[i]+' כוכבים">'+
             '★'.repeat(setup.stars[i])+'<i>'+'★'.repeat(3-setup.stars[i])+'</i></b>')+'</button>').join('')+'</div>'+
        '<article><canvas width="640" height="450" aria-hidden="true"></canvas><div class="ak-mission-copy">'+
        '<span>'+S.arenas[at.area]+'　 /　'+S.levels[at.level].name+'　 /　'+at.limit+' שנ׳</span>'+
        '<h3>'+at.name+'</h3><p>'+at.text+'</p>'+
        '<small>כוכב על השלמה, כוכב על '+(at.kind==='circuit'?'מעבר נקי':'טיסה ללא נפילה')+' וכוכב בסיום תוך '+Math.floor(at.limit*.68)+' שנ׳.</small>'+
        '</div></article><footer>'+btn('goMission','יציאה למשימה','jet','ak-launch')+btn('setup','חימוש','loadout')+'</footer></div>';
      const was=phase==='campaign'?$('.ak-chapters').scrollTop:0;
      stage('campaign',html);mapArt('.ak-campaign canvas',at.area);
      $('.ak-chapters').scrollTop=was;
      const el=$('[data-ak=mission'+mission+']');if(el)el.scrollIntoView({block:'nearest'});
    }
    let teamBase=null,joinKey='',roomPosted=false;
    function gateRoom(key=''){
      if(live||online||!args.teamTicket)return;
      joinKey=key;
      const active=!!root.WingTeam.keyOf(key);
      const add=active?'':'<label class="ak-code">קיבלתם קישור?<input type="text" maxlength="400" dir="ltr" autocomplete="off" spellcheck="false" placeholder="הדביקו קישור לחדר" /></label>';
      stage('teamGate',modal(active?'הזמנה לקרב קבוצות':'חדר קבוצות פרטי',
        '<div class="ak-team-code">'+icon('group')+'<bdi>1 × 1 &nbsp; / &nbsp; 2 × 2 &nbsp; / &nbsp; 3 × 3</bdi></div>'+
        '<p>המארח בוחר גודל קבוצה ומצב משחק. בוחרים צד ומסמנים מוכנות. הקרב נמשך עד הניצחון, ללא שעון.</p>'+
        '<p>רק בעלי חשבון מורשה וקישור לחדר יוכלו להצטרף. תופיעו בכינוי זמני, בלי פרטים מהיומן.</p>'+add+
        '<p class="ak-code-error" role="status">'+(key&&!active?'הקישור אינו תקין. הדביקו קישור חדש.':'')+'</p>',
        (active?'':btn('teamHost','פתיחת חדר','group','ak-launch'))+
        btn('teamJoin',active?'הצטרפות לחדר':'הצטרפות בקישור','jet',active?'ak-launch':'')+
        btn('team','חזרה','back','ak-link')));
    }
    function enterRoom(key){
      if(!solo||phase!=='teamGate')return;
      if(key!==null&&!root.WingTeam.keyOf(key)){
        $('.ak-code-error').textContent='הדביקו קישור לחדר קבוצות בשחק.';$('.ak-code input')?.focus();return;
      }
      activateSound();resetKeys();teamBase=args;
      const client=root.WingTeam.connect(args.teamTicket,key===null?'':root.WingTeam.keyOf(key));
      configure({...args,live:client});
      netKey='';roomPosted=false;mode='combat';format='team';mission=-1;level=1;
      tape=Ops.recorder();saved=false;syncRoom();
    }
    function quitRoom(){
      if(!live?.team)return;
      if(!teamBase){close(false);return;}
      live.leave();desk=null;resetKeys();sound.level(false);
      configure(teamBase);teamBase=null;roomPosted=false;joinKey='';
      level=[0,2].includes(storage.difficulty)?storage.difficulty:1;
      mode=storage.mode==='circuit'?'circuit':'combat';format='quick';
      netKey='';scale=1;o.cockpit=false;o.sunset=storage.sunset!==false;
      hangar();
    }
    function sendKit(ready){
      const data={plane:o.id,paint:o.paint,kit:setup.kits[o.id]};
      if(ready==null)live.send('outfit',data);
      else {
        const {area,kind,size,mine,forms}=live.status;
        live.send('ready',{...data,ready,area,kind,size,team:mine.team,formation:forms[mine.team]});
      }
    }
    function roomLobby(n){
      const me=n.mine,home=n.host,capacity=n.size;
      const modes=['dogfight','quick','circuit'],race=n.kind==='circuit';
      const rule=(key,selected,disabled,text)=>'<button type="button" data-ak="'+key+'" aria-pressed="'+selected+'" '+(!home||disabled?'disabled':'')+'>'+text+'</button>';
      const rules='<div class="ak-match-rules"><div role="group" aria-label="טייסים בכל קבוצה" dir="ltr">'+[1,2,3].map(v=>
        rule('teamSize'+v,v===capacity,[0,1].some(side=>n.crew.filter(p=>p.team===side).length>v),v+' × '+v)).join('')+'</div><div role="group" aria-label="מצב משחק">'+
        modes.map((k,i)=>rule('teamMode'+i,n.kind===k,false,['דו־קרב','משחק מהיר','מרוץ שערים'][i])).join('')+'</div></div>';
      const focus=page.activeElement?.dataset.ak,y=$('.ak-room-main')?.scrollTop||0;
      const vs=team=>{
        const list=n.crew.filter(a=>a.team===team);
        const slot=(a,i)=>a?'<li class="'+(a.seat===me.seat?'is-self ':'')+(a.ready?'ready':'')+'">'+
          '<bdi>'+safeText(a.name)+'</bdi><span>'+(a.seat===me.seat?'אני':a.seat===n.captain?'מארח':i===0?'מוביל':'')+'</span>'+
          '<small dir="ltr">'+frames[a.plane].model+'</small><strong>'+(!a.here?'מנותק':a.swap?'החלפה':a.ready?'מוכן':'בהכנה')+'</strong></li>':
          '<li class="ak-room-free">'+icon('jet')+'<span>מקום פנוי</span></li>';
        return '<section class="ak-crew side-'+team+'"><h3>'+icon('group')+(team?'אדומים':'כחולים')+
          '<bdi>'+list.length+' / '+capacity+'</bdi></h3><ol>'+[0,1,2].slice(0,capacity).map(i=>slot(list[i],i)).join('')+'</ol></section>';
      };
      const other=n.crew.filter(a=>a.team!==me.team);
      const switchLabel=me.swap?'ביטול החלפה':other.some(p=>p.swap)?'אישור החלפה':other.length===capacity?'בקשת החלפה':'מעבר צד';
      const toggle=(key,ic,title,disabled=false)=>'<button type="button" data-ak="'+key+'" '+(disabled?'disabled':'')+'>'+icon(ic)+title+'</button>';
      const ruleText=race?'הראשון לחצות 18 שערים מנצח.':(capacity===1?'הראשון':'המבנה הראשון')+' ל־'+(n.kind==='quick'?10:3)+' הפלות מנצח.';
      const note=n.canStart?home?'כולם מוכנים. אפשר להמריא.':'ממתינים להמראה של המארח.':
        me.swap?'ממתינים לאישור החלפה מהקבוצה השנייה.':other.some(p=>p.swap)?'הצד השני מבקש להחליף מקום.':
        n.crew.length<capacity*2?'הזמינו עוד '+(capacity*2-n.crew.length)+' לחדר.':other.length*2!==n.crew.length?'כדי להמריא צריך מספר זהה של טייסים בכל צד.':
        'ממתינים למוכנות של כל הטייסים.';
      announce.textContent='';
      stage('room','<div class="ak-ops ak-room"><header>'+small('teamQuit','יציאה מהחדר','exit')+
        '<h2>'+(n.direct&&opponent?'מול '+opponent:'חדר פרטי')+'</h2><bdi title="זמן להצטרפות" class="ak-room-time"><span>הצטרפות</span><time>'+root.WingHUD.timeLabel(n.left)+'</time></bdi>'+
        '<span class="ak-room-id" dir="ltr">'+me.name+'</span></header>'+
        '<div class="ak-room-main">'+rules+'<div class="ak-room-sides">'+vs(0)+vs(1)+'</div>'+
        '<div class="ak-room-settings">'+toggle('teamArea','map',S.arenas[n.area],!home)+
                  (capacity>1&&!race?toggle('teamForm','group','מבנה '+S.formations[n.forms[me.team]],!n.leader):'')+
        toggle('teamCraft','jet','<bdi>'+frames[o.id].model+'</bdi>',me.ready)+toggle('teamGear','loadout','חימוש',me.ready)+'</div>'+
        '<p class="ak-room-note" role="status"><b>'+ruleText+'</b> '+note+'</p></div>'+
        '<footer>'+ (n.canStart&&home?btn('teamStart','המראה','jet','ak-launch'):'')+
        btn('teamReady',me.ready?'ביטול מוכנות':'מוכן לקרב',me.ready?'exit':'check',me.ready?'':'ak-launch')+
        (capacity>1?btn('teamSwap',switchLabel,'again'):'')+(live.link?btn('teamShare','שיתוף קישור','send')+
        small('teamCopy','העתקת קישור','copy'):'')+'</footer></div>');
      $('.ak-room-main').scrollTop=y;
      if(focus)layer.querySelector('[data-ak="'+focus+'"]:not(:disabled)')?.focus({preventScroll:true});
    }
    async function inviteRoom(copy){
      if(!live?.team||phase!=='room')return;
      const client=live,url=client.link;
      const result=()=>client===live&&phase==='room'&&$('.ak-room-note');
      if(!copy&&navigator.share){
        try{await navigator.share({title:'שחק · קרב קבוצות',url});return;}
        catch(e){if(e.name==='AbortError')return;}
      }
      try{
        await navigator.clipboard.writeText(url);
        if(result())result().textContent='הקישור לחדר הועתק.';
      }catch{
        if(!result())return;
        const input=page.createElement('input');
        input.readOnly=true;input.value=url;input.dir='ltr';input.setAttribute('aria-label','קישור לחדר');
        result().replaceChildren(input);input.focus();input.select();
      }
    }
    function roomAction(k){
      if(k==='teamGate'){gateRoom();return;}
      if(k==='teamHost'){enterRoom(null);return;}
      if(k==='teamJoin'){enterRoom($('.ak-code input')?.value||joinKey);return;}
      if(!live?.team)return;
      if(k==='teamQuit'){quitRoom();return;}
      if(k==='teamAgain'&&phase==='result'){
        const n=live.status;
        if(n.connected&&n.canRematch)live.send('again',{accept:!n.mine.again});
        return;
      }
      if(phase!=='room')return;
      const n=live.status;
      if(n.host&&/^team(Size[123]|Mode[012])$/.test(k)){
        const option=Number(k.slice(-1));
        live.send('rules',{size:k.startsWith('teamSize')?option:n.size,kind:k.startsWith('teamMode')?['dogfight','quick','circuit'][option]:n.kind});return;
      }
      switch(k){
        case 'teamShare':case 'teamCopy':inviteRoom(k==='teamCopy');break;
        case 'teamReady':sendKit(!n.mine.ready);break;
        case 'teamSwap':live.send('switch');break;
        case 'teamStart':live.send('start');break;
        case 'teamArea':if(n.host)live.send('settings',{area:(n.area+1)%3});break;
        case 'teamForm':if(n.leader)live.send('formation',{form:(n.forms[n.mine.team]+1)%4});break;
        case 'teamCraft':{
          if(n.mine.ready)return;
          const rank=C.info(career.xp()).index,available=roster.filter(id=>unlocked(id,rank));
          equip(available[(available.indexOf(o.id)+1)%available.length],o.paint);sendKit();break;
        }
        case 'teamGear':if(!n.mine.ready)flightDesk();break;
      }
    }
    function rematchText(n){
      const votes=n.crew.filter(p=>p.again).length;
      return (n.mine.again?'ביטול':'משחק נוסף')+(votes?' · '+votes+'/'+n.crew.length:'');
    }
    function syncRoom(){
      const n=live.status;
      if(phase==='result'&&n.phase==='result'){
        const button=$('[data-ak="teamAgain"]');
        if(button){
          button.hidden=!n.canRematch||!n.connected;
          const label=button.querySelector('span'),text=rematchText(n);
          if(label.textContent!==text)label.textContent=text;
          button.setAttribute('aria-pressed',String(n.mine.again));
        }
        return;
      }
      const key=[n.id,n.phase,n.failed,n.connected,n.phase==='lobby'?JSON.stringify([n.captain,n.crew,n.forms,n.area,n.size,n.kind]):''].join('|');
      if(n.phase==='lobby'&&phase==='room'){
        const timer=$('.ak-room-time time'),left=root.WingHUD.timeLabel(n.left);
        if(timer&&timer.textContent!==left)timer.textContent=left;
      }
      if(key===netKey)return;
      if(n.failed||!n.connected){
        resetKeys();sound.level(false);desk=null;
        const text={account:'החדר מיועד לחשבונות מורשים. בדקו את החיבור והשלימו את הסנכרון במסך הבית.',
          full:'כל המקומות בחדר תפוסים.',occupied:'החדר כבר פתוח בחלון אחר של החשבון הזה.',
          closed:'ההזמנה הסתיימה או שהקרב כבר התחיל.',limit:'הזירה הגיעה למגבלת המשחקים. אפשר לשחק מול המחשב.',
          network:'לא ניתן להתחבר לחדר. בדקו את החיבור לאינטרנט.'};
        const title=n.failed?'לא ניתן להיכנס לחדר':n.phase==='joining'?'מתחברים לחדר':'מנסים להתחבר מחדש';
        stage(n.failed?'lost':'joining',modal(title,'<p>'+(n.failed?text[n.failed]:n.phase==='joining'?'מכינים את הזירה.':'המקום שלכם שמור ל־15 שניות. הקרב ממשיך בינתיים.')+'</p>',
          btn('teamQuit',n.failed?'חזרה לתפריט':'ביטול','back')));
      }else if(n.phase==='lobby'){
        if(phase==='result'){tape=Ops.recorder();saved=false;resetKeys();}
        if(!roomPosted){
          roomPosted=true;
          if(!n.mine.ready)sendKit();
          if(n.host&&setup.area!==n.area)live.send('settings',{area:setup.area});
          if(n.leader&&setup.formation!==n.forms[n.mine.team])live.send('formation',{form:setup.formation});
        }
        if(phase!=='setup'||!desk)roomLobby(n);
      }else{
        const sample=live.sample(0,sound.play);
        if(!sample||n.phase==='result'&&!sample.ended)return;
        state=sample;desk=null;mode=state.mode;level=1;
        o.id=state.u.plane;o.paint=state.u.paint;o.menu=false;o.t=state.time;
        if(n.phase==='result'){
          tape.record(state,o.id,o.paint);resetKeys();sound.level(false);render();
          const tie=state.winner===-1,duel=n.size===1,race=state.mode==='circuit';
          const headline=tie?'תיקו':duel?state.win?'ניצחת בקרב':'היריב ניצח':state.win?'המבנה שלכם ניצח':'המבנה היריב ניצח';
          const reason=state.reason==='abandon'?'הצד השני יצא':race?'מרוץ שערים':n.kind==='dogfight'?'דו־קרב':'משחק מהיר';
          const leaders=state.actors.slice().sort((a,b)=>race?b.gate-a.gate:b.kills-a.kills||a.id-b.id);
          const detail=race?'שערים שלי '+state.gate+' · מעברים במרכז '+state.perfect:
            'הפלות שלי '+state.u.kills+(leaders[0].kills?' · מוביל הקרב <bdi>'+safeText(leaders[0].name)+'</bdi> ('+leaders[0].kills+')':'');
          const award=payout();
          stage('result',modal(headline,
            '<div class="ak-duel-score"><div><strong>'+state.points[0]+'</strong>'+(duel?'אני':'המבנה שלי')+'</div><span>VS</span><div><strong>'+
            state.points[1]+'</strong>'+(duel?'היריב':'היריבים')+'</div></div><p>'+detail+'</p>'+receipt(award),
            (n.canRematch?btn('teamAgain',rematchText(n),'again','ak-launch'):'')+
            btn('teamQuit',teamBase?'חזרה לתפריט':'חזרה לחברים','back',n.canRematch?'':'ak-launch')+replayAction(),reason));
          celebration(state.win,tie,award);announce.textContent=headline;
        }else if(phase!=='quit'||!netKey){
          if(!['count','flight'].includes(phase)){
            resetKeys();o.cockpit=storage.cockpit===true;playfield(n.phase);sizeWorld();
            announce.textContent=mode==='circuit'?'הראשון ל־18 שערים מנצח.':'יעד הקרב '+state.goal+' הפלות.';
          }else if(n.phase==='flight'&&phase==='count'){
            phase='flight';host.dataset.phase=phase;controls.count.hidden=true;sound.play('go');
          }
          countdown=Math.max(1,n.left);
        }
      }
      netKey=key;
    }
    function teamScreen(){
      if(!solo)return;
      const gear=setup.kits[o.id];
      stage('squad','<div class="ak-ops ak-wing"><header>'+small('menu','חזרה','exit')+
        '<h2>קרב קבוצות</h2><bdi>3 × 3</bdi></header>'+
        '<div class="ak-formation-view"><canvas width="680" height="500"></canvas><div>'+
        '<h3>'+S.arenas[setup.area]+'</h3><p>אתם ושני טייסי מחשב מול שלושה יריבים. הקבוצה הראשונה לעשר הפלות מנצחת.</p></div></div>'+
        '<section><h3>מבנה פתיחה</h3>'+squadOptions(setup.formation)+
        '<small>אפשר לשנות מבנה דרך המפה בזמן הקרב.</small></section><footer>'+
        btn('goTeam','מול המחשב','jet','ak-launch')+(args.teamTicket?btn('teamGate','חדר אונליין','pilots','ak-room-enter'):'')+btn('setup','חימוש ומפה','loadout')+'</footer></div>');
      const team=S.start(773,'combat',level,'team',{area:setup.area,formation:setup.formation,kit:gear,plane:o.id});
      const canvas=$('.ak-wing canvas');
      Ops.chart(canvas,null,false,setup.area,true);
      const g=canvas.getContext('2d');
      g.save();g.translate(340,193);
      g.strokeStyle='#baffeeb3';g.setLineDash([4,8]);g.lineWidth=2;
      const lead=team.u,axes=S.basis(lead.yaw,0);
      const xy=team.friends.map(v=>[S.dot(S.sub(v.p,lead.p),axes[0]),-S.dot(S.sub(v.p,lead.p),axes[2])]);
      for(const [x,y] of xy){
        g.beginPath();g.moveTo(0,0);g.lineTo(x,y*.48);g.stroke();
      }
      g.setLineDash([]);
      for(const [i,[x,y]] of [[0,0],...xy].entries()){
        g.save();g.translate(x,y*.48);if(setup.formation===3&&i)g.rotate(i===1?-.68:.68);
        g.fillStyle=i?'#7cefd8':'#ffca70';g.strokeStyle='#091926';g.lineWidth=2;
        g.beginPath();g.moveTo(0,-27);for(const v of [[5,-4],[25,10],[24,14],[6,10],[7,20],[11,25],[0,23],[-11,25],[-7,20],[-6,10],[-24,14],[-25,10],[-5,-4]])g.lineTo(...v);
        g.closePath();g.fill();g.stroke();g.restore();
      }
      g.restore();
    }
    function squadOptions(current){
      return '<div class="ak-order" role="group" aria-label="בחירת מבנה">'+S.formations.map((v,i)=>
        '<button type="button" data-ak="wing'+i+'" aria-pressed="'+(current===i)+'">'+
        '<svg viewBox="0 0 36 32" aria-hidden="true">'+[[[18,6],[8,21],[28,21]],[[18,13],[6,13],[30,13]],[[18,3],[18,13],[18,23]],[[18,7],[5,22],[31,16]]][i].map(([x,y])=>
          '<path fill="currentColor" transform="translate('+x+' '+y+')" d="M0-4l5 9-5-2-5 2z"/>').join('')+'</svg>'+v+'</button>').join('')+'</div>';
    }
    function flightDesk(){
      if(!desk)desk={returnTo:phase,area:live?.team?live.status.area:setup.area,kit:setup.kits[o.id].slice()};
      const crew=desk.returnTo==='room',lockedMap=crew&&!live.status.host;
      const forMission=desk.returnTo==='campaign',fixed=forMission?S.missions[mission].area:desk.area;
      const f=S.fit(o.id,desk.kit),free=6-desk.kit.reduce((a,b)=>a+b,0);
      const before=phase==='setup'?$('.ak-payload').scrollTop:0;
      const items=[['טילים',f.missiles,'lock'],['דלק למבער',f.fuel+' שנ׳','boost'],['פגזים',f.ammo,'fire']];
      const layout='<div class="ak-ops ak-setup"><header>'+small('dropSetup','ביטול','exit')+'<h2>חימוש ומפה</h2>'+
        '<bdi>'+frames[o.id].model+'</bdi></header><div class="ak-payload"><div class="ak-desk-title"><h3>חלוקת משקל</h3>'+
        '<output aria-live="polite">'+(free?free+' נק׳ פנויות':'6 / 6')+'</output></div>'+
        '<p>הפחיתו פריט אחד כדי לפנות מקום לפריט אחר.</p>'+
        items.map(([name,value,ic],i)=>'<div class="ak-allocate">'+icon(ic)+'<div><strong>'+name+'</strong><bdi>'+value+'</bdi>'+
          '<div dir="ltr">'+[0,1,2,3].map(n=>'<i class="'+(n<desk.kit[i]?'set':'')+'"></i>').join('')+'</div></div>'+
          '<button type="button" aria-label="הוספת '+name+'" data-ak="inc'+i+'" '+(!free||desk.kit[i]>=4?'disabled':'')+'>+</button>'+
          '<button type="button" aria-label="הפחתת '+name+'" data-ak="dec'+i+'" '+(!desk.kit[i]?'disabled':'')+'>−</button></div>').join('')+
        '<button type="button" class="ak-default" data-ak="defaults">'+icon('again')+'חימוש מאוזן</button></div>'+
        '<div class="ak-sector">'+(forMission?'<h3>זירת המשימה</h3>':lockedMap?'<h3>הזירה של המארח</h3>':'<h3>בחירת זירה</h3>')+
        '<div class="ak-territory">'+S.arenas.map((a,i)=>'<button type="button" data-ak="area'+i+'" aria-pressed="'+(i===fixed)+'" '+(forMission||lockedMap?'disabled':'')+'>'+
          '<canvas width="224" height="156" aria-hidden="true"></canvas><span>'+a+'</span></button>').join('')+'</div>'+
        specStrip(o.id,desk.kit)+'</div>'+
        '<footer>'+btn('applySetup','שמירה','check','ak-launch')+
        btn('launchSetup',crew?'שמירה ומוכנות':forMission?'יציאה למשימה':desk.returnTo==='squad'?'המראה':'משחק מהיר','jet')+'</footer></div>';
      stage('setup',layout);$('.ak-payload').scrollTop=before;
      for(let i=0;i<S.arenas.length;i++)mapArt('[data-ak=area'+i+'] canvas',i);
    }
    function leaveDesk(save,launch=false){
      const dest=desk.returnTo;
      if(dest==='room'){
        if(save){
          setup.kits[o.id]=desk.kit.slice();saveOps();
          if(live.status.host&&live.status.area!==desk.area)live.send('settings',{area:desk.area});
          sendKit(launch?true:null);
        }
        desk=null;netKey='';syncRoom();return;
      }
      if(save){
        setup.area=desk.area;setup.kits[o.id]=desk.kit.slice();saveOps();
      }
      desk=null;
      if(launch){
        if(dest==='campaign')launchMission();
        else {mission=-1;format=dest==='squad'?'team':'quick';mode='combat';start();}
      }else if(dest==='campaign')operationScreen(mission);
      else if(dest==='squad')teamScreen();
      else hangar();
    }
    function launchMission(){
      const target=S.missions[mission];
      if(!solo||!target||mission>unlockedMission())return;
      mode=target.kind==='circuit'?'circuit':'combat';format=target.kind;level=target.level;start();
    }
    function homeDeck(){
      const net=live?.status;
      const row=(key,ic,name,meta,primary=false)=>'<button type="button" class="ak-sortie'+(primary?' main':'')+(key==='challenge'?' ak-challenge':'')+'" data-ak="'+key+'">'+
        icon(ic)+'<span>'+name+'<small>'+meta+'</small></span>'+icon('back')+'</button>';
      const tools=(args.standalone?small('help','איך משחקים','help'):small('exit','סגירה','exit'))+
        (live?.paired?'':menuButton()+small('settings','הגדרות טיסה','tune'))+
        (phone?turnButton()+small('direction','סיבוב לצד השני','again','ak-direction'):'')+
        (live?.paired?'':expandButton());
      let choices;
      if(solo){
        choices='<div class="ak-missions">'+row('start','jet','משחק מהיר','6 טייסים · הראשון ל־10 הפלות',true)+
          '<div class="ak-dual-row">'+row('dogfight','combat','דו־קרב','מול המחשב · 3 הפלות')+
            row('team','group','קבוצות',args.teamTicket?'אונליין · מול מחשב':'3 נגד 3')+'</div>'+
          (args.onFriends?row('challenge','pilots','משחק אונליין','בחירת חבר או שיתוף קישור'):args.onPair?row('pair','split','משחק לשניים','מקלדת משותפת'):'')+
          '<div class="ak-dual-row">'+row('campaign','campaign','מערכה',setup.stars.filter(Boolean).length+' / '+S.missions.length+' משימות')+
          row('circuit','circuit','שערים','18 · '+S.levels[level].limit+' שניות')+'</div></div>'+
          '<div class="ak-difficulty" role="group" aria-label="רמת קושי">'+S.levels.map((v,n)=>
            '<button type="button" data-ak="level'+n+'" aria-pressed="'+(n===level)+'"><i aria-hidden="true">'+('<u></u>').repeat(n+1)+'</i>'+v.name+'</button>').join('')+'</div>';
      }else{
        const desc=live?(net.readyMe?'ממתינים ל'+opponent+' לפני ההמראה':'הראשון ל־3 הפלות או המוביל אחרי 90 שניות מנצח.'):
          (mode==='combat'?'5 הפלות ב־90 שניות':'18 שערים ב־110 שניות');
        choices='<div class="ak-opponent"><h2>'+(live?'דו־קרב חי':'אתגר בתורות')+'</h2><p class="ak-versus">'+(!live&&args.target!=null?(mode==='circuit'?'מסלול שערים':'קרב אוויר')+' · ':'')+'מול '+opponent+(!live&&args.target!=null?' · יעד '+(args.target+1)+' נק׳':'')+'</p>'+
          (!live&&args.target==null?'<div class="ak-modes">'+['combat','circuit'].map((k,i)=>'<button type="button" data-ak="'+k+'" aria-pressed="'+(k===mode)+'">'+icon(k)+(i?'מסלול שערים':'קרב אוויר')+'</button>').join('')+'</div>':'')+
          '<p class="ak-lede">'+desc+'</p>'+
          (live?btn('start',net.readyMe?'ביטול המוכנות':'מוכן לקרב',net.readyMe?'exit':'jet',net.readyMe?'ak-standby':'ak-launch')+
            '<div class="ak-lobby-status"><span class="'+(net.readyOther?'ready':'')+'">'+(net.readyOther?'היריב מוכן':'היריב בוחר מטוס')+'</span></div>':
            btn('start','המראה','jet','ak-launch'))+'</div>';
      }
      return '<div class="ak-deck'+(solo?' ak-home-deck':'')+'"><header class="ak-deck-head"><div dir="ltr" class="ak-actions">'+tools+'</div>'+
        (live?.paired?crest:rankButton())+'</header>'+
        '<div class="ak-wordmark" dir="ltr">'+crest+'<strong>SHAHAK</strong><h1>שחק</h1></div>'+
        airframe(net?.readyMe)+(solo?'<button type="button" data-ak="setup" class="ak-prep">'+icon('loadout')+'<span>חימוש ומפה</span><small>'+S.arenas[setup.area]+'</small></button>':'')+'<section class="ak-briefing">'+choices+'</section>'+
        (args.onPair&&solo?btn('pair','שניים על מקלדת אחת','split','ak-shared-key'):'')+
        (live?.paired?btn('help','איך משחקים','help','ak-shared-key'):'')+'</div>';
    }
    function hangar(){
      sound.level(false);resetKeys();
      if(solo){level=[0,2].includes(storage.difficulty)?storage.difficulty:1;mission=-1;}
      tape=Ops.recorder();desk=null;
      if(!o.menu){
        if(!live)scale=1;
        framesCost=samples=0;o.menu=true;
        if(w)sizeWorld();
      }
      o.menu=true;saved=false;
      state=S.start(args.seed||1,mode,level,'timed',{area:solo?setup.area:0});o.t=menuClock;
      const net=live?.status;
      if(net?.readyMe&&net.outfits?.[live.seat])Object.assign(o,net.outfits[live.seat]);
      stage('hangar',homeDeck());
      if(w)render();
    }
    bind(root,'sortie:rank-change',()=>{
      if(closed||live?.paired)return;
      if(phase==='bay')bay();
      else if(phase==='hangar'){
        const current=$('.ak-career');
        if(current)current.outerHTML=rankButton();
      }
    });
    let finishTime=0;
    const granted=new Map();
    function payout(){
      const value=C.reward(state,!!live);
      if(!value||live?.paired)return null;
      const key=live?live.status.id:state;
      if(granted.has(key))return granted.get(key);
      const award=career.award(value);
      granted.set(key,award);
      if(granted.size>24)granted.delete(granted.keys().next().value);
      return award;
    }
    function receipt(award){
      if(!award)return '';
      const p=C.info(award.after);
      return '<div class="ak-game-xp" dir="ltr">'+C.patch(p.xp)+'<div><b>'+p.name+'</b><span>+'+award.amount+' XP</span>'+
        '<progress max="100" value="'+p.percent+'" aria-label="התקדמות בדרגה"></progress></div>'+
        (!award.persisted?'<small>ההתקדמות נשמרת רק עד סגירת המשחק</small>':'')+'</div>';
    }
    function celebration(win,tied,award,fresh=true){
      const d=$('.ak-dim');
      d.dataset.outcome=tied?'draw':win?'win':'loss';
      if(!fresh)return;
      d.classList.add('ak-arrival');
      const p=C.info(award?.after),before=C.info(award?.before);
      sound.finish(win,tied,p.index>before.index);
      // A final hit gets the same breakup as a mid-round kill. Advance
      // particles only, never the match clock, standings or XP.
      finishTime=0;
      if(!o.calm&&state.bursts.some(b=>b.motion&&b.life>.6)){
        finishTime=.94;d.classList.add('ak-final-hit');
      }
      if(!award||p.index<=before.index)return;
      const unlocked=v=>v.unlock>before.index&&v.unlock<=p.index;
      const gained=frames.filter(unlocked).map(j=>j.model).concat(paints.filter(unlocked).map(v=>v.name));
      const toast=page.createElement('div');
      toast.className='ak-promoted';toast.setAttribute('role','status');
      toast.innerHTML='<div>'+C.patch(p.xp)+'<span>עליתם דרגה</span><strong dir="ltr">'+p.name+'</strong>'+
        (gained.length?'<small>חדש בהאנגר　<bdi>'+gained.join(' · ')+'</bdi></small>':'')+'</div>';
      layer.appendChild(toast);
      setTimeout(()=>toast.remove(),3560);
    }
    function clash(){
      const race=mode==='circuit',quick=state.format==='quick';
      const name=opponent||state.mission?.name||(state.points?'קרב קבוצות':race?'מסלול שערים':quick?'טייסת היריבים':safeText(state.enemies[0]?.name||'KITE'));
      const objective=live?.team?(race?'מרוץ · 18 שערים':'הראשון ל־'+state.goal+' הפלות'):race?state.goal+' שערים · '+state.limit+' שניות':live?'הראשון ל־3 הפלות · 90 שניות':
        online?'5 הפלות · 90 שניות':'הראשון ל־'+state.goal+' הפלות';
      const p=C.info(career.xp());
      return '<div class="ak-clash" aria-hidden="true" dir="ltr">'+
        '<div class="ak-clash-you">'+C.patch(p.xp)+'<div><strong>'+frames[o.id].model+'</strong><small>'+p.name+'</small></div></div>'+
        '<div class="ak-clash-other"><div><strong dir="auto">'+name+'</strong><small dir="rtl">'+objective+'</small></div>'+
        icon(race?'circuit':quick||state.points?'pilots':'jet')+'</div><i>'+(race?state.goal:'VS')+'</i></div>';
    }
    function drawChart(force=false){
      if(!controls.mini||!controls.mini.isConnected)return;
      if(!force&&disp.chart===(state.tick>>2))return;
      disp.chart=state.tick>>2;
      if(mapOpen){
        Ops.chart($('.ak-map-full canvas'),state);
        const text=$('.ak-map-objective');
        if(text)text.textContent=objective();
      }else Ops.chart(controls.mini,state,true);
    }
    function objective(){
      if(state.mode==='circuit')return state.passed+' / '+state.goal+' שערים'+(state.mission?.precision?' · '+state.perfect+' / '+state.mission.precision+' במרכז':'');
      if(state.points)return 'המבנה שלי '+state.points[0]+' · יריבים '+state.points[1]+' · יעד '+state.goal;
      return state.u.kills+' / '+state.goal+' הפלות';
    }
    function openChart(){
      if(playback||mapOpen||phase!=='flight'||live?.paired)return;
      resetKeys();state.u.lock=0;state.u.locked=null;live?.neutral();
      mapOpen=true;host.classList.add('ak-map-open');layer.inert=true;
      const map=page.createElement('section');map.className='ak-map-full';
      map.setAttribute('role','dialog');map.setAttribute('aria-label','מפת הזירה');
      map.innerHTML='<canvas width="730" height="730" aria-label="מיקום המטוסים"></canvas>'+
        '<div class="ak-chart-key"><div><small>'+(live?'הקרב ממשיך':'הטיסה מושהית')+'</small><h2>'+S.arenas[state.area||0]+'</h2>'+
        '<p class="ak-map-objective"></p></div>'+
        '<div class="ak-legend"><span>המטוס שלי</span>'+(state.mode==='circuit'?'<span class="friendly">השער הבא</span>':
          (state.points?'<span class="friendly">המבנה שלי</span>':'')+'<span class="hostile">יריב</span><span class="warning">ירי לעברי</span>')+'</div>'+
        (state.points&&state.mode!=='circuit'&&state.actors.length>2?live?.team&&!live.status.leader?'<p class="ak-online-order">המוביל בחר מבנה '+S.formations[state.formation]+'</p>':
          '<div><h3>'+(live?.team?'סימון מבנה לקבוצה':'שינוי מבנה')+'</h3>'+squadOptions(state.formation)+'</div>':'')+
        btn('map','חזרה לטיסה','back','ak-launch')+'</div>';
      surface.appendChild(map);drawChart(true);map.querySelector('[data-ak=map]').focus({preventScroll:true});
      if(!live)sound.level(false);
    }
    function closeChart(){
      if(!mapOpen)return;
      mapOpen=false;$('.ak-map-full')?.remove();host.classList.remove('ak-map-open');
      layer.inert=false;last=0;host.focus({preventScroll:true});resetKeys();
      if(!live&&phase==='flight')sound.level(true);
    }
    function beginReplay(manual=false){
      const clip=tape.clip;
      if(!clip||playback||mapOpen||(!manual&&(o.calm||state.mode==='circuit')))return;
      if(!manual&&(phase!=='flight'||live?.paired||state.ended&&live))return;
      playback={time:0,duration:manual?3.35:live?clamp((live.team?state.u.respawn:state.interval)-.09,.1,2.07):state.ended?2.6:2.01,manual};
      resetKeys();live?.neutral();layer.inert=true;
      host.classList.add('ak-playback');
      const strip=page.createElement('div');strip.className='ak-replay-strip';
      strip.innerHTML='<div class="ak-replay-name"><span>שידור חוזר</span><strong><bdi>'+safeText(clip.name)+'</bdi> · '+
        (clip.method==='missile'?'טיל':'תותח')+'</strong></div>'+btn('skipReplay',manual?'חזרה':'דילוג','back')+
        '<progress max="1" value="0" aria-label="שידור חוזר"></progress>';
      surface.appendChild(strip);announce.textContent='שידור חוזר מנקודת המבט של '+clip.name;
      strip.querySelector('button').focus({preventScroll:true});last=0;
    }
    function stopReplay(){
      if(!playback)return;
      playback=null;$('.ak-replay-strip')?.remove();host.classList.remove('ak-playback');
      layer.inert=false;resetKeys();last=0;
      if(!closed){host.focus({preventScroll:true});render();}
    }
    function sampleFlight(){
      if(!tape.record(state,o.id,o.paint))return;
      if(!state.ended||!live)beginReplay();
    }
    function replayAction(){
      return tape.clip?btn('watchReplay','שידור חוזר','replay','ak-link'):'';
    }
    function playfield(next='flight',opening=true){
      host.querySelector('.ak-phone-hint')?.remove();
      if(next==='count'){focusGraceUntil=performance.now()+150;last=0;}
      const ranked=state.format==='quick'||state.points;
      const label=state.mode==='circuit'?'טבלת שערים בזמן אמת':'טבלת הפלות בזמן אמת';
      stage(next,'<div class="ak-tally'+(ranked?' ak-ranked':'')+'">'+(ranked?'<ol class="ak-leaders" dir="ltr" aria-label="'+label+'"></ol>':'')+
        '<div class="ak-goal-strip" hidden></div></div><nav class="ak-flight-nav">'+(live?small('pause','תפריט הקרב','more'):small('pause','השהיה ותפריט','pause'))+small('view','החלפת תצוגה','view')+'</nav>'+
        (live?.paired?'':'<button type="button" class="ak-mini" data-ak="map" aria-label="פתיחת מפה" title="מפת הזירה (G)"><canvas width="208" height="208"></canvas>'+icon('expand')+'</button>')+
        '<button type="button" class="ak-reward" data-ak="reward" aria-label="בחירת סיוע" hidden>'+icon('support')+'<b></b></button>'+
        '<div class="ak-mobile" dir="ltr">'+
          '<div class="ak-stick"><span></span></div>'+
          touchControls.map(k=>'<button type="button" aria-label="'+bindings[k]+'" data-hold="'+k+'">'+icon(k)+'<b></b></button>').join('')+
        '</div><div class="ak-shortcuts" dir="ltr"><kbd>W</kbd> BOOST &nbsp; <kbd>S</kbd> BRAKE &nbsp; <kbd>H</kbd> HELP</div>'+
        '<div class="ak-guide" hidden></div><div class="ak-count" role="status" hidden></div><div class="ak-scores" hidden></div>');
      if(next==='count'&&opening){
        layer.insertAdjacentHTML('beforeend',clash());
        host.classList.add('ak-opening');
      }else host.classList.remove('ak-opening');
      controls={mini:$('.ak-mini canvas'),goal:$('.ak-goal-strip'),leaders:$('.ak-leaders'),knob:$('.ak-stick span'),base:$('.ak-stick'),guide:$('.ak-guide'),count:$('.ak-count'),scores:$('.ak-scores'),reward:$('.ak-reward')};
      disp={};
      for(const k of touchControls)controls[k]=$('[data-hold="'+k+'"]');
      sound.level(true);
      if(next==='count'&&opening)sound.play('encounter');
    }
    function start(retry=false){
      if(browsing||!unlocked(o.id,C.info(career.xp()).index)&&!live)return;
      resetKeys();activateSound();
      if(live){if(phase==='hangar')live.ready(live.status.readyMe?null:o.id,{id:o.id,paint:o.paint});return;}
      o.menu=false;o.cockpit=storage.cockpit===true;o.t=0;
      // Only keep the fastest run in this series of same-course attempts.
      // A fresh route, closed game or account change drops this reference.
      const repeat=retry&&solo&&mission<0&&mode==='circuit'&&level;
      const last=state;
      tape=Ops.recorder();
      state=S.start(online?args.seed:repeat?last.seed:randomSeed(),mode,level,solo?format:'timed',
        solo?{solo:true,mission,area:setup.area,plane:o.id,paint:o.paint,kit:setup.kits[o.id],formation:setup.formation}:{});
      state.u.plane=o.id;state.u.paint=o.paint;
      if(repeat){
        const a=last.splits,b=last.benchmark||[];
        state.benchmark=a.length>b.length||(a.length===b.length&&a.at(-1)<b.at(-1))?a.slice():b;
      }
      state.events.length=0;
      bank=0;countdown=2.6;
      playfield('count');sizeWorld();
      announce.textContent=mode==='combat'?'קרב אוויר. המטרה היא '+state.goal+' הפלות.':'עברו במרכז השערים.';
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
        stage('quit',modal('תפריט הקרב','<p>הקרב ממשיך בזמן שהתפריט פתוח. '+(live.team?'יציאה תרחיק אתכם מהקרב.':'יציאה תעניק ליריב ניצחון.')+'</p>'+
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
        '<div class="ak-foot">'+replayAction()+btn('help','איך משחקים','help','ak-link')+(args.standalone?'':btn('exit','יציאה','exit','ak-link'))+'</div>',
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
        ['היגוי','גררו בצד שמאל לפנייה. החזיקו למעלה או למטה ללולאה מלאה. שחררו באמצע כדי להתיישר בכיוון ההפוך.'],
        ['מבער ובלם','החזיקו את החצים הכפולים מימין להאצה. שחררו כדי לכבות את המבער. החזיקו את החצים למטה לפנייה הדוקה.'],
        ['תותח',level?'כוונו לעיגול התכלת ולחצו על כפתור הירי למטחים קצרים.':'כוונו בעזרת העיגול במרכז והחזיקו את כפתור הירי.'],
        ['טיל','החזיקו את כפתור הטיל כשהיריב בכוונת. שחררו כשהטבעת ירוקה.'],
        ['נורים','בהתרעת טיל לחצו על הכוכב לפיזור נורים.'],
        ['גלגול','הטו את המוט לצד הרצוי והקישו פעמיים על שטח ריק.'],['מפה','לחצו על המפה הקטנה כדי להרחיב אותה. בקרב קבוצות אפשר לשנות בה את המבנה.'],['תא הטייס','סמל העין מחליף בין מבט חיצוני לתא הטייס.'],
        ['משחק לרוחב','סובבו את הטלפון. אם המסך נשאר לאורך, לחצו על ״לרוחב״ בתפריט. בהגדרות אפשר להפוך את כיוון הסיבוב.']
      ];
      const keys=[
        ['Mouse / ↑ ↓ ← →','כיוון המטוס. החזיקו למעלה או למטה ללולאה מלאה.'],['W / S','מבער ובלם אוויר'],['A / D','גלגול שמאלה או ימינה'],
        ['Click / Enter',level?'תותח. לחצו למטחים קצרים':'תותח. החזיקו לירי רצוף'],['Space','החזיקו לנעילה ושחררו כשהטבעת ירוקה'],
        ['F','נורים נגד טיל מתקרב'],['Right click','לחיצה ממושכת להגדלה'],['V / C','החלפת מבט או החזקה למבט חופשי'],
        ['Tab / Esc','טבלת הפלות או השהיה'],['M','תפריט טיסה'],['G','פתיחת מפה ושינוי מבנה']
      ];
      const keyboard=live?.paired?live.keys:keys;
      const rows=(o.touch?touch:keyboard).filter((_,i)=>{
        if(live?.paired&&o.touch&&(i===6||i===8))return false;
        if(live&&!live.paired&&!o.touch)return i!==8;
        return mode!=='circuit'||!(o.touch?[2,3,4]:[3,4,5,8]).includes(i);
      });
      panel('help',modal('איך משחקים',
        '<div class="ak-tips">'+rows.map(([k,v])=>'<p><bdi dir="'+(o.touch?'rtl':'ltr')+'">'+k+'</bdi><span>'+v+'</span></p>').join('')+
        (mode!=='circuit'?'<p><bdi>כיוון האיום</bdi><span>כתום מסמן ירי, אדום מסמן טיל. שעה 12 היא לפנים ושעה 6 מאחור. המרחק וזמן הפגיעה המשוער משתנים תוך כדי פנייה. פזרו נורים לפני הפגיעה.</span></p>':'')+
        (level&&mode==='combat'?'<p><bdi>ירי מקדים</bdi><span>כוונו לעיגול התכלת שלפני המטוס וירו במטחים קצרים. הקשת סביב הכוונת מראה את חום התותח. אם היריב פיזר נורים, נסו לנעול עליו שוב.</span></p>':'')+
        (mode!=='circuit'?'<p><bdi>התראות</bdi><span>קשת כתומה מצביעה על היורה. קשת אדומה מצביעה על טיל. שעה 12 היא מלפנים, 6 מאחור. הזמן המשוער לפגיעה מתעדכן לפי מהירות הסגירה. הפעילו נורים לפני הפגיעה.</span></p>':'')+
        (mode==='combat'?'<p><bdi>סיוע</bdi><span>אחרי שתי הפלות ברצף זוכים בסיוע. לחצו על הכוכב לבחירת תיקון, חימוש או מגן.</span></p>':'')+
        '<p><bdi>ניקוד</bdi><span>'+(live?'הפלה או התרסקות של היריב מזכה בנקודה. הראשון לשלוש נקודות או המוביל בתום 90 שניות מנצח.':mode==='circuit'?(level?'טוסו דרך המרכז כדי לצבור רצף דיוק. שער זהוב מוסיף 40 נקודות. פספוס מוריד 60 נקודות ומבטל את הבונוס בשער הזה. בניסיון חוזר תראו את הפרש הזמן מול הריצה הטובה ביותר באותו מסלול.':'בכל שער אפשר לקבל עד 200 נקודות. פספוס מחזיר אתכם לגישה ומוריד 60 נקודות.'):'פגיעות, התחמקויות ורצף הפלות מוסיפים נקודות. סיום מהיר ומטוס שלם מזכים בבונוס.')+'</span></p>'+
        '<p><bdi>תצוגה</bdi><span>הפס הירוק מציג את שלמות המטוס והכחול את המבער. החץ מראה לאן לפנות כש'+(mode==='circuit'?'השער':'היריב')+' מחוץ למסך.</span></p></div>',
        btn('return','חזרה','back','ak-launch')));
    }
    function results(){
      resetKeys();sound.level(false);
      const award=payout();
      const rating=S.stars(state);
      if(rating&&mission>=0&&rating>setup.stars[mission]){
        setup.stars[mission]=rating;saveOps();
      }
      const scoreMode=state.mission?'chapter'+mission:solo&&mode==='combat'?format:mode;
      const record=high(scoreMode),score=state.score;
      if(score>record){storage[recordKey(scoreMode)]=score;remember();}
      const rerun=solo&&level&&mode==='circuit'&&!state.mission;
      const answer=args.target!=null;
      const headline=state.mission?(state.win?'המשימה הושלמה':state.reason==='precision'?'חסרים שערי דיוק':state.reason==='personal'?'נדרשות שתי הפלות אישיות':state.reason==='lives'?'אזלו המטוסים':'המשימה נכשלה'):answer?(score>args.target?'ניצחת באתגר':score===args.target?'תיקו':'הפסד באתגר'):
        state.win?(mode==='combat'?'ניצחון באוויר':'המסלול הושלם'):
        state.reason==='defeat'?'היריב ניצח':state.reason==='draw'?'תיקו':'הזמן הסתיים';
      const stats=mode==='combat'?[['הפלות',state.u.kills],['דיוק',Math.round(state.hits*100/(state.shots||1))+'%'],['התחמקויות',state.dodges]]:
        [['שערים',state.passed+'/'+state.goal],['זמן',root.WingHUD.timeLabel(Math.floor(state.time))],['החטאות',state.missed]];
      if(rerun)stats[1][1]=state.time.toFixed(1)+'s';
      const sub=online?(answer?'מול '+opponent+' · '+args.target+' נק׳':'לשלוח את התוצאה ל'+opponent+'?'):S.levels[level].name+' · שיא במכשיר '+high(scoreMode);
      stage('result',modal(headline,
        (state.mission?'<p class="ak-end-mission">'+state.mission.name+' <bdi>'+'★'.repeat(rating)+'<i>'+'★'.repeat(3-rating)+'</i></bdi></p>':'')+
        '<div class="ak-points" dir="ltr">'+score.toLocaleString('en-US')+'</div><p>'+sub+'</p>'+
        '<dl class="ak-stats">'+stats.map(([k,v])=>'<div><dt>'+k+'</dt><dd dir="ltr">'+v+'</dd></div>').join('')+'</dl>'+
        (rerun?'<p class="ak-precision">'+state.perfect+' במרכז · רצף דיוק מרבי '+state.bestChain+'</p>':'')+
        receipt(award)+'<p class="ak-feedback" role="status" hidden></p>',
        (online?btn('submit',answer?'שיתוף התוצאה':'שליחת האתגר','send','ak-launch'):'')+
          (state.mission&&state.win&&mission+1<S.missions.length?btn('nextMission','המשימה הבאה','campaign','ak-launch'):'')+
          btn('restart',state.mission?'שוב באותה משימה':rerun?'שוב באותו מסלול':'טיסה נוספת','again',online||state.mission&&state.win?'':'ak-launch')+
          (rerun?btn('start','מסלול חדש','circuit'):'')+
          (state.mission?btn('campaign','בחירת משימה','campaign'):challengeButton())+btn('menu','בחירת מטוס','jet')+
          '<div class="ak-foot">'+replayAction()+(solo?menuButton():'')+(args.standalone?'':btn('exit','יציאה','exit','ak-link'))+'</div>',
          score>record?'שיא אישי חדש':frames[o.id].name+' · '+frames[o.id].model));
      celebration(answer?score>args.target:state.win,answer?score===args.target:state.reason==='draw',award);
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
      drawChart();
      if(controls.goal){
        const task=state.mission;
        const objective=task?.precision?'דיוק '+state.perfect+' / '+task.precision:
          task?.lives?'מטוסים '+Math.max(0,task.lives-state.dead):
          task?.personal?'הפלות שלי '+state.u.kills+' / '+task.personal:
          state.points?(mode==='circuit'?'שערים '+state.gate+'/'+state.goal:state.actors.length>2?S.formations[state.formation]:''):state.format==='quick'?'דרגת קרב '+(state.pressure+1):'';
        if(disp.objective!==objective){
          controls.goal.hidden=!objective;controls.goal.textContent=objective;disp.objective=objective;
        }
      }
      if(controls.leaders){
        const tally=j=>state.mode==='circuit'?j.gate:j.kills;
        const key=state.actors.map(tally).join('.');
        if(disp.leaders!==key){
          disp.leaders=key;
          controls.leaders.innerHTML=state.actors.slice().sort((a,b)=>(a.team||0)-(b.team||0)||tally(b)-tally(a)||a.id-b.id).map((a,i)=>
            '<li'+(a===j?' class="is-you"':a.team===0?' class="is-wing"':a.team===1?' class="is-rival"':'')+'><span>'+(i+1)+'</span><bdi>'+safeText(a.name)+'</bdi><b>'+tally(a)+'</b></li>').join('');
        }
      }
      if(phase==='count'){
        const v=Math.ceil(countdown);
        if(v!==disp.count) {
          sound.play('count');disp.count=v;
          controls.count.hidden=false;controls.count.textContent=v;
          controls.guide.hidden=false;controls.guide.textContent=state.mission?state.mission.text:state.points?mode==='circuit'?'הראשון שחוצה 18 שערים מנצח':'הראשון ל־'+state.goal+' הפלות':live?'ראשון לשלוש הפלות':mode==='circuit'?'עברו במרכז השערים':'הראשון ל־'+state.goal+' הפלות';
        }
      }else{
        let msg='';
        if(!live&&storage.tips!==false&&!j.respawn&&!state.warning&&!state.enemies.some(e=>e.firingAtYou>state.time)&&state.time<16&&!j.lock){
          if(o.touch&&mode==='combat'&&state.time<4)msg='הטו את המוט והקישו פעמיים בשטח ריק לגלגול';
          else if(mode==='combat'&&level&&state.time<5&&!state.shots)msg='כוונו לעיגול התכלת וירו במטחים קצרים';
          else if(mode==='combat'&&state.time<5&&!state.shots)msg=o.touch?'החזיקו את כפתור הירי האדום':'לחיצה רצופה או Enter לירי';
          else if(mode==='circuit'&&level===2&&state.time<5&&!j.heat)msg=o.touch?'החזיקו את החץ הכפול מימין להאצה':'החזיקו W להפעלת המבער';
          else if(mode==='circuit'&&level&&state.time<5&&!state.missed)msg='טוסו דרך המרכז לבונוס דיוק';
          else if(state.time<7&&Math.abs(j.yaw)<.12)msg=o.touch?'גררו משמאל כדי לכוון':'כוונו בעכבר או בחצים';
          else if(mode==='combat'&&state.time>7&&!state.missilesFired)msg=o.touch?'החזיקו טיל לנעילה ושחררו לשיגור':'החזיקו רווח לנעילה ושחררו לשיגור';
          else if(mode==='circuit'&&state.time>6&&state.time<10&&!j.heat)msg=o.touch?'החזיקו את החץ הכפול מימין להאצה':'החזיקו W להפעלת מבער';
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
      controls.flare.classList.toggle('ready',!!state.warning&&j.flareWait<=0&&j.flareCount>0);
      const eta=state.warning?.eta;
      const flareText=state.warning?(!j.flareCount?'אין נורים':j.flareWait>0?'טעינה '+j.flareWait.toFixed(1):eta==null?'נורים':'≈ '+Math.max(.1,eta).toFixed(1)+'s'):'';
      if(flareText!==disp.flareText){disp.flareText=flareText;controls.flare.dataset.window=flareText;}
      controls.flare.classList.toggle('spent',!!j.flareWait||!j.flareCount);
      const fuel=j.fit?Math.ceil(j.fuel)+'s':'';
      if(disp.fuel!==fuel){controls.boost.querySelector('b').textContent=disp.fuel=fuel;}
      controls.boost.classList.toggle('spent',j.cooling||j.gas===0);
      controls.fire.classList.toggle('spent',j.reload>0||!!j.jammed);
    }
    function resume(){
      activateSound();resetKeys();countdown=Math.max(1,countdown);playfield('count',false);
    }
    function action(k,target){
      if(closed)return;
      if(playback&&k!=='skipReplay')return;
      if(mapOpen&&k!=='map'&&!k.startsWith('wing'))return;
      if(k.startsWith('team')&&k!=='team'){roomAction(k);return;}
      const keyboard=target?.matches(':focus-visible');
      if(phase==='bay'&&/^craft[0-7]$/.test(k)){
        const n=Number(k.slice(-1));if(roster.includes(n)){o.id=n;bay();}return;
      }
      if(phase==='bay'&&/^paint[0-5]$/.test(k)){o.paint=Number(k.slice(-1));bay();return;}
      if(phase==='setup'&&desk){
        const item=Number(k.slice(-1)),delta=k.startsWith('inc')?1:-1;
        if(/^(inc|dec)[012]$/.test(k)){
          const v=desk.kit[item]+delta;
          if(v>=0&&v<=4&&desk.kit.reduce((a,b)=>a+b,0)+delta<=6)desk.kit[item]=v;
        }else if(/^area[012]$/.test(k)&&desk.returnTo!=='campaign')desk.area=item;
        else if(k==='defaults')desk.kit=[2,2,2];
        else if(['dropSetup','applySetup','launchSetup'].includes(k)){leaveDesk(k!=='dropSetup',k==='launchSetup');return;}
        else return;
        flightDesk();if(keyboard)($('[data-ak='+k+']:not(:disabled)')||$('[data-ak=applySetup]')).focus({preventScroll:true});return;
      }
      if(phase==='campaign'&&/^mission[0-5]$/.test(k)){
        operationScreen(Number(k.slice(-1)));if(keyboard)$('[data-ak='+k+']')?.focus();return;
      }
      if(/^wing[0-3]$/.test(k)&&(phase==='squad'||mapOpen&&state.points)){
        const id=Number(k.slice(-1));
        if(live?.team){
          if(live.status.leader)live.send('formation',{form:id});
          return;
        }
        setup.formation=id;saveOps();
        if(mapOpen){
          state.formation=id;
          for(const el of $('.ak-map-full').querySelectorAll('[data-ak^=wing]'))el.setAttribute('aria-pressed',String(el.dataset.ak===k));
        }else {teamScreen();if(keyboard)$('[data-ak='+k+']')?.focus();}
        return;
      }
      switch(k){
        case 'campaign':if(solo)operationScreen(state.mission?mission:unlockedMission());break;
        case 'nextMission':if(phase==='result'&&state.win&&state.mission)operationScreen(mission+1);break;
        case 'goMission':if(phase==='campaign')launchMission();break;
        case 'team':if(solo)teamScreen();break;
        case 'goTeam':if(solo&&phase==='squad'){format='team';mode='combat';mission=-1;start();}break;
        case 'setup':if(solo&&['hangar','campaign','squad'].includes(phase))flightDesk();break;
        case 'map':if(mapOpen)closeChart();else openChart();break;
        case 'skipReplay':stopReplay();break;
        case 'watchReplay':beginReplay(true);break;
        case 'rank':careerScreen();break;
        case 'bay':if(phase==='hangar')bay();break;
        case 'discard':exitBay(false);break;
        case 'equip':exitBay(true);break;
        case 'pair':if(phase==='hangar'&&!live&&!online)args.onPair?.();break;
        case 'exit':if(live?.team)quitRoom();else if(live?.local)live.exit();else close(false);break;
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
          {
            const rank=C.info(career.xp()).index;
            const fleet=browsing?roster:roster.filter(i=>unlocked(i,rank));
            const id=fleet[(fleet.indexOf(o.id)+fleet.length+(k==='next'?1:-1))%fleet.length];
            if(browsing){o.id=id;bay();}else{equip(id,o.paint);hangar();}
          }break;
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
        case 'dogfight':case 'combat':case 'circuit':
          if(solo&&phase==='hangar'){
            mode=k==='circuit'?k:'combat';format=k==='dogfight'?k:'quick';
            storage.mode=mode;storage.format=format;remember();start();break;
          }
          if(!online||args.target==null){
            mode=k;if(!online){storage.mode=mode;remember();}
            hangar();
            if(keyboard)$('[data-ak='+k+']').focus({preventScroll:true});
          }
          break;
        case 'menu':hangar();break;
        case 'restart':start(true);break;
        case 'start':if(solo&&phase==='hangar'){mode='combat';format='quick';storage.mode=mode;storage.format=format;remember();}start();break;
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
      if(playback){stopReplay();return;}
      if(mapOpen){closeChart();return;}
      if(phase==='setup'){leaveDesk(false);return;}
      if(phase==='teamGate'){teamScreen();return;}
      if(live?.team&&['room','joining','lost','result'].includes(phase)){quitRoom();return;}
      if(['squad','campaign'].includes(phase)){hangar();return;}
      if(saved){close(false);return;}
      if(phase==='friends')social?.querySelector('[data-arena-back]')?.click();
      else if(panels.length)back();
      else if(phase==='bay')exitBay(false);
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
      if(mapOpen||playback||phase==='friends'||e.target.closest('[data-ak],.sortie-game-invite'))return;
      const [x,y]=position(e);
      if(phase==='hangar'||phase==='bay'){
        if(e.target.closest('.ak-briefing'))return;
        rotating={id:e.pointerId,x,y,a:o.orbit};
        host.setPointerCapture(e.pointerId);return;
      }
      if(!['flight','count'].includes(phase))return;
      e.preventDefault();
      const button=e.target.closest('[data-hold]');
      if(e.pointerType!=='mouse'&&!o.touch){o.touch=true;host.classList.add('ak-touch');}
      if(e.pointerType!=='mouse'&&!button&&!e.target.closest('.ak-stick,.ak-leaders,.ak-goal-strip')&&phase==='flight'){
        taps.set(e.pointerId,{x,y,when:e.timeStamp});
      }
      if(button){
        const k=button.dataset.hold;
        if(k==='flare')o.input.flare=true;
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
      }
      host.setPointerCapture(e.pointerId);
      flushControls();
    }
    function pointerMove(e) {
      if(playback||mapOpen)return;
      const [x,y]=position(e);
      const tap=taps.get(e.pointerId);
      if(tap&&Math.hypot(x-tap.x,y-tap.y)>15)taps.delete(e.pointerId);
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
        if(Math.abs(o.input.x)>.2)lastDirection=Math.sign(o.input.x);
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
      const tap=taps.get(e.pointerId);taps.delete(e.pointerId);
      if(e.type==='pointercancel')lastTap=null;
      if(tap&&e.type==='pointerup'&&phase==='flight'&&!playback&&!mapOpen&&e.timeStamp-tap.when<235){
        const [x,y]=position(e);
        if(Math.hypot(x-tap.x,y-tap.y)<16){
          if(lastTap&&e.timeStamp-lastTap.when<335&&Math.hypot(x-lastTap.x,y-lastTap.y)<52){
            if(!state.u.rollWait&&!state.u.respawn){
              o.input.roll=Math.abs(o.input.x)>.13?Math.sign(o.input.x):lastDirection;
              sound.play('click');
            }
            lastTap=null;
          }else lastTap={x,y,when:e.timeStamp};
        }
      }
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
      if(e.target?.closest?.('input,textarea,select,[contenteditable]'))return;
      if(['room','teamGate'].includes(phase)||live?.team&&!['flight','count'].includes(phase)&&!playback)return;
      if((k==='KeyG'||playback&&['Space','Enter'].includes(k))&&!e.repeat){
        e.preventDefault();if(playback)stopReplay();else if(mapOpen)closeChart();else openChart();return;
      }
      if(playback||mapOpen)return;
      if(phase==='friends'||e.isComposing||e.target.closest?.('.sortie-game-invite'))return;
      if(host.querySelector('.ak-phone-hint')){host.querySelector('.ak-phone-hint').remove();e.preventDefault();return;}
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
      if((phase==='hangar'||phase==='bay')&&['ArrowLeft','ArrowRight'].includes(k)) {
        e.preventDefault();if(!e.repeat)action(k==='ArrowLeft'?'prev':'next');return;
      }
      if(phase==='hangar'&&k==='Enter'&&!e.target.closest('button')){
        e.preventDefault();if(!e.repeat)action('start');return;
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
      if(live&&!document.hidden&&!playback&&!mapOpen&&(phase==='flight'||phase==='count'))live.input(input(),true);
    }
    function input() {
      const i=o.input;
      i.digital=!o.cursor&&!stick;
      if(i.digital) {
        i.x=Number(held.has('ArrowRight'))-Number(held.has('ArrowLeft'));
        i.y=Number(held.has('ArrowUp'))-Number(held.has('ArrowDown'));
      }
      const actions=Array.from(manual.values());
      i.boost=actions.includes('boost')||held.has('KeyW');
      i.brake=held.has('KeyS')||actions.includes('brake');
      i.fire=filming||held.has('Enter')||actions.includes('fire');
      i.lock=held.has('Space')||actions.includes('lock');
      if(held.has('KeyC')){i.fire=i.lock=false;state.u.lock=0;state.u.locked=null;}
      return i;
    }
    function advance(dt) {
      if(mapOpen){drawChart(true);return;}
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
          sampleFlight();
          state.events.forEach(e=>sound.play(e.type));
        }
        o.t=state.time;
        const magnify=zooming||held.has('ShiftLeft')||held.has('ShiftRight');
        o.zoom=S.mix(o.zoom,magnify?1.62:state.u.boost?.91:1,Math.min(1,dt*7));
        if(state.ended){if(!playback){render();results();}return;}
        sound.engine(state);
      }
      if(['count','flight'].includes(phase))display();
    }
    // The real-time adapter owns the clock, round transitions and aircraft
    // state. Keep its results out of the local high score and friend journal.
    function syncLive(){
      if(live.team){syncRoom();return;}
      const n=live.status;
      if(n.connected&&(['idle','offer'].includes(n.phase)||n.closed?.[live.seat])){close();return;}
      const lost=!n.connected||n.waiting;
      const key=[n.id,n.phase,n.failed,n.lastRound,lost,n.readyMe,n.readyOther,n.asked,n.invited,n.otherGone,n.over,lost?n.left:0].join('|');
      if(key===netKey)return;
      // A disconnect or a ready acknowledgement supersedes an open
      // aircraft preview. A locked preview is never an equipped loadout.
      if(browsing&&(lost||n.failed||n.phase!=='hangar'||n.readyMe)){
        Object.assign(o,browsing);browsing=null;
        panels.length=0;
      }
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
        if(!panels.length&&!browsing)hangar();
      }else{
        const sample=live.sample(0,sound.play);
        if(!sample||n.phase==='result'&&!sample.ended)return;
        state=sample;
        const own=n.outfits?.[live.seat],rival=n.outfits?.[1-live.seat];
        if(own)Object.assign(o,own);
        else if(!unlocked(o.id,C.info(career.xp()).index))o.id=0;
        if(rival)Object.assign(state.enemies[0],{plane:rival.id,paint:rival.paint});
        o.sunset=!!(n.seed%2);o.menu=false;o.t=state.time;
        if(n.phase==='result'){
          tape.record(state,o.id,o.paint);
          resetKeys();sound.level(false);render();
          const headline=state.winner===-1?'תיקו':state.win?'ניצחת בקרב':'היריב ניצח';
          const reason=state.reason==='left'?(state.win?'היריב פרש':'פרשת מהקרב'):state.reason==='offline'?'היריב התנתק':
            state.reason==='time'?'הזמן הסתיים':'דו־קרב חי';
          const message=n.otherGone?'היריב יצא מהזירה':n.lastRound?'לסיבוב נוסף שלחו הזמנה חדשה.':n.asked?'מחכים לאישור היריב':n.invited?'היריב מציע קרב חוזר':'מוכנים לקרב חוזר?';
          const fresh=phase!=='result',award=payout();
          stage('result',modal(headline,
            '<div class="ak-duel-score"><div><strong>'+state.u.kills+'</strong>אני</div><span>VS</span>'+
              '<div><strong>'+state.enemies[0].kills+'</strong>'+opponent+'</div></div>'+receipt(award)+'<p role="status">'+message+'</p>',
            (n.otherGone||n.lastRound?'':btn('again',n.asked?'ביטול הבקשה':n.invited?'אישור קרב חוזר':'סיבוב נוסף',n.asked?'exit':'again',n.asked?'':'ak-launch'))+
            (live.paired?'':replayAction())+btn('exit',live?.local?'בחירת מטוס':'חזרה לחברים','back','ak-link'),reason));
          celebration(state.win,state.winner===-1,award,fresh);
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
      if(!mapOpen&&!playback)live.input(input());
      const sample=live.sample(dt,sound.play);
      if(!sample)return;
      state=sample;
      const net=live.status,rival=net.outfits?.[1-live.seat];
      if(rival)Object.assign(state.enemies[0],{plane:rival.id,paint:rival.paint});
      if(playback&&!(live.team?state.u.respawn:state.interval))stopReplay();
      if(live.team&&mapOpen){
        const order=$('.ak-online-order');
        if(order)order.textContent='המוביל בחר מבנה '+S.formations[state.formation];
        for(const el of $('.ak-map-full').querySelectorAll('[data-ak^=wing]'))el.setAttribute('aria-pressed',String(el.dataset.ak==='wing'+state.formation));
      }
      sampleFlight();
      countdown=Math.max(1,net.left);
      o.t=state.time;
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
      if(playback&&!document.hidden){
        playback.time+=Math.min(.22,delta);
        const bar=$('.ak-replay-strip progress');if(bar)bar.value=playback.time/playback.duration;
        if(playback.time>=playback.duration)stopReplay();
        else if(playback.manual){render();last=t;raf=requestAnimationFrame(loop);return;}
      }
      if(phase==='hangar'||phase==='bay'){
        if(!o.calm&&delta>=1/32){
          watchDuelFrames(delta);
          menuClock+=Math.min(.12,delta);o.t=menuClock;
          if(!rotating)o.orbit=S.wrap(o.orbit)*Math.exp(-delta*1.7);
          render();last=t;
        } else if(!last||o.calm)last=t;
      } else {
        if(!document.hidden&&phase==='result'&&finishTime>0){
          const elapsed=Math.min(.1,delta);
          finishTime-=elapsed;
          for(const b of state.bursts)b.life-=elapsed*(b.kind==='spark'?6:1);
          state.bursts=state.bursts.filter(b=>b.life>0);
          state.traces.length=0;
          render();
        }else if(!document.hidden&&(phase==='flight'||phase==='count')){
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
      args.onFriends(box,args.teamTicket?()=>{
        if(canMatch())match({live:root.WingTeam.connect(args.teamTicket,'')});
      }:null);
    }
    function incoming(){
      if(closed||!solo||!args.onFriends||parked||!['flight','count','hangar','paused','more','result'].includes(phase))return false;
      if(phase==='flight'||phase==='count')pause();
      openFriends();
      return canMatch();
    }
    function canMatch(){
      return !closed&&phase==='friends'&&!!social?.open&&!social.hidden&&!parked;
    }
    function match(options){
      if(!canMatch())return;
      parked={args,mode,level,state,tape,mission,format,bank,countdown,scale,view:{...o},nodes:[...layer.childNodes],panels:panels.splice(0)};
      social.hidden=true;social.inert=true;layer.hidden=false;
      configure(options);roomPosted=false;tape=Ops.recorder();mission=-1;resetKeys();netKey='';saved=false;scale=1;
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
      ({mode,level,state,tape,mission,format,bank,countdown,scale}=backTo);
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
      if(live?.team)live.leave();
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
    if(args.teamKey)gateRoom(args.teamKey);
    resize();
    if(phone&&rotation&&!live?.paired&&(!live||!['count','flight'].includes(live.status.phase))){
      const hint=page.createElement('button');
      hint.type='button';hint.className='ak-phone-hint';hint.dir='rtl';hint.dataset.side=String(side);
      hint.innerHTML='<svg viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">'+
        '<path d="M12 53A50 50 0 0 1 57 10m-8-6 9 6-8 8M108 67a50 50 0 0 1-45 43m8 6-9-6 8-8" stroke="#ffc571"/>'+
        '<g class="ak-phone-body"><rect x="39" y="21" width="42" height="78" rx="7" fill="#0b1923"/><path d="M54 91h12M57 28h6"/></g></g></svg>'+
        '<strong>סובבו את הטלפון לרוחב</strong><small>הקישו לדילוג</small>';
      host.appendChild(hint);
      const dismiss=()=>{if(!hint.isConnected)return;hint.remove();if(!closed)host.focus({preventScroll:true});};
      bind(hint,'click',dismiss);
      bind(hint,'pointerdown',e=>e.stopPropagation());
      const timeout=setTimeout(dismiss,2250);
      bind(ac.signal,'abort',()=>{clearTimeout(timeout);hint.remove();},{once:true});
    }
    raf=requestAnimationFrame(loop);
    return {close,escape,canMatch,match,incoming};
  }
  root.Shahak={mount};
})(window);
