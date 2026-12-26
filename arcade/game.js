/* SHAHAK is an isolated, full-screen arcade panel. The host supplies only
   an alias and challenge settings, or an optional real-time match channel. */
(function (root) {
  'use strict';
  const S=root.WingSim, W=root.WingWorld, frames=root.WingModels.frames;
  const {clamp,PI,TAU}=S;
  const C=root.WingCareer,{roster,paints,unlocked}=root.WingModels;
  const Ops=root.WingOps,Lang=root.WingLanguage,L=Lang.t;
  // Three transparent sheets keep every control crisp at phone scale.
  // Glyphs are decorative. Each icon-only action has its own spoken name.
  const glyphs={loadout:'crate',prev:'back',next:'back'};
  function icon(name) {
    // A raised, vented speed brake above the wing, with airflow from the left.
    if(name==='brake')return '<svg class="ak-glyph ak-g-brake" aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round">'+
      '<path d="M2 9h8M5 13h7M2 17h12" stroke="#d9f5ff" stroke-width="2"/>'+
      '<path d="M7 24l21-3 2 3-24 3z" fill="#f1f7ff" stroke="#d6e9ff"/>'+
      '<path d="M20 22l-9-15 6-2 9 15z" fill="#ffb452" stroke="#ffdf9c" stroke-width="1.6"/>'+
      '<path d="M15 9l2-.6m0 4 2-.6m0 4 2-.6" stroke="#58350f" stroke-width="1.7"/></svg>';
    const key=glyphs[name]||name;
    return '<svg class="ak-glyph ak-g-'+key+'" aria-hidden="true" width="24" height="24" viewBox="0 0 24 24"></svg>';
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
    const page=host.ownerDocument,inputWindow=page.defaultView;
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
    sound.prefs(storage);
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
    let mission=-1,flagMenu=false,flagSize=3,flagHost=false,desk=null,tape=Ops.recorder(),playback=null,mapOpen=false,combatArea=-1;
    let lastTap=null;
    const taps=new Map(),tapSlop=5;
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
      calm:reduced||!!storage.calm||document.documentElement.dataset.theme==='calm',input:blank(),
      cockpit:false,enter:0,glance:0,zoom:1,touch:phone||touchUI(),target:args.target,sunset:online?!!(args.seed%2):storage.sunset!==false};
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
    const bindings=()=>({brake:L('בלם אוויר'),boost:L('לחיצה ממושכת למבער'),fire:L('ירי'),lock:L('לחיצה ממושכת לנעילה, שחרור לשיגור'),flare:L('נורים')});
    host.classList.add('ak');
    function language(lang){
      Lang.use(lang);
      host.dir=Lang.english?'ltr':'rtl';
      host.lang=Lang.english?'en':'he';
      if(args.standalone&&!live?.local){
        page.documentElement.lang=host.lang;page.documentElement.dir=host.dir;
        page.title=Lang.english?'Shahak · Sortie':'שחק · Sortie';
      }
      host.setAttribute('aria-label',L('שחק'));
      const shell=host.closest('dialog.shahak-shell');
      shell?.setAttribute('aria-label',L('שחק'));
      if(host.querySelector('.ak-hud'))host.querySelector('.ak-hud').setAttribute('aria-label',L('זירת טיסה תלת־ממדית'));
    }
    language(live?.local&&Lang.english?'en':storage.language);
    host.innerHTML='<div class="ak-screen"><canvas class="ak-world" aria-hidden="true"></canvas>'+
      '<canvas class="ak-hud" aria-label="'+L('זירת טיסה תלת־ממדית')+'" role="img"></canvas>'+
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
    let entering=null;
    function changeView(){
      o.cockpit=!o.cockpit;
      root.WingCockpit.warm(o.id);
      if(o.calm||!['count','flight'].includes(phase)){
        o.enter=Number(o.cockpit);entering=null;
      }else{
        entering={from:o.enter,start:performance.now(),duration:690*clamp(Math.abs(Number(o.cockpit)-o.enter),.25,1)};
        sound.play('click');
      }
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
      if(entering&&!o.menu){
        const t=clamp((performance.now()-entering.start)/entering.duration,0,1);
        o.enter=S.mix(entering.from,Number(o.cockpit),t*t*(3-2*t));
        if(t===1)entering=null;
      }
      const cockpit=(o.cockpit||!!playback)&&!o.menu;
      if(cockpitVisible!==cockpit){host.classList.toggle('ak-cockpit',cockpit);cockpitVisible=cockpit;}
      // View snapshots are restored with Object.assign on leaving the hangar
      // or an invited game. Keep all presentation fields writable.
      o.solo=solo;
      o.flareKey=live?.paired?(live.seat?',':'R'):'F';
      const frame=playback?tape.view(playback.time/playback.duration):null;
      const view=frame?{...o,menu:false,id:frame.u.plane??3,paint:frame.u.paint||0,replay:true,
        cockpit:true,glance:0,orbit:0,lookY:0,zoom:1,t:frame.time,input:blank()}:o;
      cam=W.camera(frame||state,view,w,h);renderer.draw(cam);
      hud.draw(cam,frame||state,view);
    }
    function resetKeys() {
      held.clear();manual.clear();taps.clear();lastTap=null;
      zooming=false;filming=false;stick=null;rotating=null;
      o.input=blank();o.cursor=null;o.lookY=0;o.orbit=0;o.glance=0;o.zoom=1;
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
      else if(['paused','quit'].includes(item.phase))pauseMenu();
      else {
        stage(item.phase,'',true);
        layer.replaceChildren(...item.nodes);
        syncButtons();
      }
      if(item?.focus?.isConnected)item.focus.focus({preventScroll:true});
      else if(item?.focus?.dataset?.ak)layer.querySelector('[data-ak="'+item.focus.dataset.ak+'"]')?.focus({preventScroll:true});
    }
    function activateSound(){
      if(storage.audio!==false&&muted)muted=!sound.set(true);
    }
    function muteButton(){
      return small('sound',muted?L('הפעלת צלילים'):L('השתקה'),muted?'mute':'sound');
    }
    // The modal dialog itself cannot enter the Fullscreen API. Promote
    // the actual game surface, so menus and controls stay in the same layer.
    const expanded=()=>page.fullscreenElement===host;
    function expandButton(){
      if(live?.paired||!page.fullscreenEnabled||!host.requestFullscreen)return '';
      return small('expand',expanded()?L('יציאה ממסך מלא'):L('מסך מלא'),expanded()?'collapse':'expand');
    }
    function syncButtons(){
      const b=$('[data-ak=expand]');
      if(b){
        const label=expanded()?L('יציאה ממסך מלא'):L('מסך מלא');
        b.title=label;b.setAttribute('aria-label',label);
        b.innerHTML=icon(expanded()?'collapse':'expand')+(b.classList.contains('ak-button')?'<span>'+label+'</span>':'');
      }
      const mute=$('[data-ak=sound]');
      if(mute){
        mute.title=muted?L('הפעלת צלילים'):L('השתקה');
        mute.setAttribute('aria-label',mute.title);mute.innerHTML=icon(muted?'mute':'sound');
      }
      const sun=$('[data-ak=light]');
      if(sun){
        sun.title=o.sunset?L('אור יום'):L('שקיעה');
        sun.setAttribute('aria-label',sun.title);sun.innerHTML=icon(o.sunset?'dusk':'sun');
      }
      updateTurns();updateInvites();
    }
    bind(page,'fullscreenchange',syncButtons);
    function turnButton(){
      if(live?.paired)return '';
      return btn('landscape',L('לרוחב'),'rotate','ak-turn');
    }
    function updateTurns(){
      for(const b of layer.querySelectorAll('[data-ak=landscape]')){
        const next=turn?L('משחק לאורך'):L('משחק לרוחב');
        if(b.title===next)continue;
        b.title=next;b.setAttribute('aria-label',next);
        b.innerHTML=icon(turn?'portrait':'rotate')+'<span>'+(turn?L('לאורך'):L('לרוחב'))+'</span>';
      }
      for(const b of layer.querySelectorAll('[data-ak=direction]'))b.hidden=!turn;
    }
    function challengeButton(cls=''){
      return solo&&args.onFriends?btn('challenge',L('אתגר חבר'),'pilots','ak-challenge '+cls):'';
    }
    function updateInvites(){
      const b=layer.querySelector('[data-ak=challenge]');
      if(!b)return;
      const count=args.incoming?.()||0;
      b.classList.toggle('ak-incoming',count>0);
      const label=b.classList.contains('ak-sortie')?L('משחק אונליין'):L('אתגר חבר');
      b.setAttribute('aria-label',count?label+' '+L('· הזמנות חדשות')+' '+count:label);
    }
    bind(inputWindow,'sortie:challenges-changed',updateInvites);
    function menuButton(){
      return '<button type="button" data-ak="settings" class="ak-button ak-settings-button" aria-label="'+L('הגדרות')+'">'+icon('tune')+'<span>'+L('הגדרות')+'</span></button>';
    }
    function heading(title){
      return '<header class="ak-panel-heading">'+small('return',L('חזרה'),'back')+'<h2>'+title+'</h2>'+crest+'</header>';
    }
    function records(){
      panel('records','<div class="ak-dim"><section class="ak-card ak-records">'+heading(L('השיאים שלי'))+
        '<table><caption>'+L('ניקוד השיא במכשיר הזה')+'</caption><thead><tr><th scope="col">'+L('רמה')+'</th>'+
        '<th scope="col">'+L('מהיר')+'</th><th scope="col">'+L('דו־קרב')+'</th><th scope="col">'+L('שערים')+'</th><th scope="col">'+L('אתגר')+'</th></tr></thead><tbody>'+
        S.levels.map((v,n)=>'<tr'+(solo&&level===n?' class="ak-selected"':'')+'><th scope="row">'+L(v.name)+'</th>'+
          ['quick','dogfight','circuit','combat'].map(k=>'<td dir="ltr">'+(high(k,n)?high(k,n).toLocaleString('en-US'):'—')+'</td>').join('')+'</tr>').join('')+
        '</tbody></table></section></div>');
    }
    let topic='general';
    function settings(next){
      if(!['hangar','paused','quit','settings'].includes(phase)||live?.paired)return;
      const first=phase!=='settings';
      if(first){activateSound();topic='general';}
      const changed=next&&next!==topic;
      if(next)topic=next;
      const focus=page.activeElement?.dataset.ak;
      const tabs=[['general','language',L('כללי')],['display','view',L('תצוגה')],['sound','radio',L('צליל וקשר')],['controls','stick',L('בקרות')]];
      const choice=(k,title,hint,on,glyph,disabled=false)=>'<button type="button" data-ak="'+k+'" class="ak-switch" role="switch" aria-checked="'+on+'" '+(disabled?'disabled':'')+'>'+
        icon(glyph)+'<span>'+title+'<small>'+hint+'</small></span><i></i></button>';
      const segments=(name,rows)=>'<div class="ak-select-name">'+name+'</div><div role="group" aria-label="'+name+'" class="ak-segment">'+
        rows.map(([id,txt,on])=>'<button type="button" data-ak="'+id+'" aria-pressed="'+on+'">'+txt+'</button>').join('')+'</div>';
      const volume=(id,name,defaultValue,off)=>{
        const value=Number.isInteger(storage[id])?clamp(storage[id],0,100):defaultValue;
        return '<label class="ak-slider"><span>'+name+'</span><input type="range" min="0" max="100" step="1" data-mix="'+id+'" dir="ltr" value="'+value+'" '+(off?'disabled':'')+'><output dir="ltr">'+value+'%</output></label>';
      };
      let content;
      if(topic==='general'){
        content=segments(L('שפת המשחק'),[['langHE','<bdi lang="he">עברית</bdi>',!Lang.english],['langEN','<bdi lang="en">English</bdi>',Lang.english]])+
          '<p>'+L('השפה משתנה רק בשחק. היומן נשאר בעברית.')+'</p>'+
          (!live?choice('tips',L('עצות בתחילת הטיסה'),L('הסברים קצרים בזמן המשחק'),storage.tips!==false,'help'):'')+
          '<div class="ak-config-actions">'+btn('help',L('איך משחקים'),'book')+btn('records',L('השיאים שלי'),'award')+'</div>';
      }else if(topic==='display'){
        content=choice('camera',L('המראה מתא הטייס'),L('תצוגת ברירת המחדל לטיסה הבאה'),!!storage.cockpit,'view')+
          choice('calm',L('הפחתת תנועה'),reduced?L('פעיל לפי הגדרות המכשיר'):L('מעבר מיידי בין תצוגות ופחות רעידות'),o.calm,'roll',reduced)+
          (solo?choice('night',L('טיסה בשקיעה'),L('במערכה התאורה נקבעת לפי המשימה'),storage.sunset!==false,'dusk'):'')+
          '<div class="ak-config-actions">'+turnButton()+btn('direction',L('היפוך הצד'),'again','ak-direction')+
          (!live?.paired&&page.fullscreenEnabled&&host.requestFullscreen?btn('expand',expanded()?L('יציאה ממסך מלא'):L('מסך מלא'),expanded()?'collapse':'expand'):'')+'</div>';
      }else if(topic==='sound'){
        content=choice('audio',L('צלילי משחק'),L('צלילי מנוע, נשק והתראות'),!muted,muted?'mute':'sound')+
          volume('fx',L('עוצמת אפקטים'),78,muted)+
          choice('radio',L('קשר באנגלית'),L('דיווחים קצרים לפי מה שקורה בטיסה'),storage.radio!==false,'radio',muted)+
          volume('voice',L('עוצמת קשר'),93,muted||storage.radio===false)+
          (storage.audioBlocked?'<p role="status">'+L('הדפדפן לא אישר צלילים. נסו שוב.')+'</p>':'');
      }else{
        content=segments(L('רגישות ההיגוי'), [L('עדינה'),L('רגילה'),L('מהירה')].map((name,i)=>['sens'+i,name,sensitivity===i]))+
          choice('invert',L('היפוך ציר הגובה'),L('משיכה למטה מעלה את אף המטוס'),!!storage.invert,'stick')+
          '<p>'+(o.touch?L('גררו מכל נקודה בחצי השמאלי כדי לכוון. מימין, החזיקו את המבער להאצה או את בלם האוויר להאטה.'):
            L('השתמשו בחצים או בעכבר להיגוי. החזיקו W להאצה ולחצו על F כשהמחוג באזור הירוק.'))+'</p>'+
          '<div class="ak-config-actions">'+btn('help',L('מדריך הטיסה'),'book')+'</div>';
      }
      const html='<div class="ak-dim ak-veil"><section class="ak-config">'+heading(L('הגדרות שחק'))+
        '<nav aria-label="'+L('תחומי הגדרות')+'">'+tabs.map(([id,glyph,name])=>'<button type="button" data-ak="pref-'+id+'" aria-pressed="'+(topic===id)+'">'+icon(glyph)+name+'</button>').join('')+'</nav>'+
        '<div class="ak-config-body">'+(live&&!o.menu?'<div class="ak-ongoing">'+L('הקרב ממשיך')+'</div>':'')+content+'</div></section></div>';
      if(first)panel('settings',html);
      else{
        const y=$('.ak-config-body').scrollTop;
        layer.innerHTML=html;updateTurns();
        $('.ak-config-body').scrollTop=changed?0:y;
        if(focus)$('[data-ak="'+focus+'"]')?.focus({preventScroll:true});
      }
    }
    function rankButton(){
      const p=C.info(career.xp());
      return '<button type="button" data-ak="rank" class="ak-career" dir="ltr">'+C.patch(p.xp)+
        '<span><strong>'+p.name+'</strong><b>'+p.xp.toLocaleString('en-US')+' XP</b>'+
        '<progress max="100" value="'+p.percent+'" aria-label="'+L('התקדמות בדרגה')+'"></progress></span></button>';
    }
    function careerScreen(){
      const p=C.info(career.xp());
      const path=C.steps.map((v,i)=>{
        const jet=roster.find(n=>frames[n].unlock===i),style=paints.find(n=>n.unlock===i);
        const reward=i===0?'F-15I · F-16I':jet!=null?frames[jet].model:style?L('צבע')+' '+L(style.name):'';
        return '<li'+(i===p.index?' aria-current="step"':'')+' class="'+(i<=p.index?'earned':'')+'">'+
          C.patch(v)+'<b dir="ltr">'+C.names[i]+'</b><span dir="ltr">'+v.toLocaleString('en-US')+' XP</span><em>'+reward+'</em>'+
          icon(i<=p.index?'check':'padlock')+'</li>';
      });
      panel('rank','<div class="ak-dim"><section class="ak-card ak-ranks">'+heading(L('דרגות טיסה'))+
        '<p dir="ltr">'+p.name+'　/　'+p.xp.toLocaleString('en-US')+' XP</p>'+
        '<p>'+(root.Insignia?L('כל שעת טיסה ביומן מעניקה 60 XP וכל תדריך מעניק 25 XP.')+' ':'')+
        L('נקודות משחק מתקבלות בסוף סיבוב לפי הביצועים ורמת הקושי.')+'</p><ol>'+path.join('')+'</ol></section></div>');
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
      return '<div class="ak-tail" dir="ltr">'+(ready?'':small('prev',L('המטוס הקודם'),'back','ak-flip'))+
        '<button type="button" class="ak-nameplate" data-ak="bay" '+(ready?'disabled':'')+'>'+
        '<span><b>'+jet.model+'</b><small dir="auto">'+L(jet.name)+'</small></span>'+
        '<em>'+icon('hangar')+L('האנגר')+'</em></button>'+(ready?'':small('next',L('המטוס הבא'),'back'))+'</div>';
    }
    function bay(){
      if(live?.status.readyMe)return;
      const p=C.info(career.xp());
      if(!browsing)browsing={id:o.id,paint:o.paint};
      const jet=frames[o.id],ok=unlocked(o.id,p.index),color=paints[o.paint];
      const showFlight=ok&&color.unlock<=p.index,need=Math.max(jet.unlock,color.unlock);
      const body='<div class="ak-deck ak-bay">'+
        '<header class="ak-deck-head">'+small('discard',L('חזרה'),'back')+rankButton()+'</header>'+
        '<div class="ak-bay-caption" dir="ltr">'+small('prev',L('המטוס הקודם'),'back','ak-flip')+
        '<span><b>'+jet.model+'</b><small>'+L(jet.name)+'　/　'+(roster.indexOf(o.id)+1)+' · '+roster.length+'</small></span>'+
        small('next',L('המטוס הבא'),'back')+'</div>'+
        (solo?'<div class="ak-bay-spec">'+specStrip(o.id,setup.kits[o.id])+'</div>':'')+
        '<section class="ak-briefing"><h2>'+L('האנגר')+'</h2><div class="ak-fleet" role="group" aria-label="'+L('מטוסים')+'">'+roster.map(id=>
          '<button dir="ltr" type="button" data-ak="craft'+id+'" aria-pressed="'+(o.id===id)+'">'+frames[id].model+
          (unlocked(id,p.index)?'':icon('padlock'))+'</button>').join('')+'</div>'+
        '<div class="ak-paint-title">'+L('צביעה')+' <strong>'+L(color.name)+'</strong></div>'+
        '<div class="ak-finishes" role="group" aria-label="'+L('צביעה')+'">'+paints.map((v,n)=>
          '<button type="button" data-ak="paint'+n+'" aria-label="'+L(v.name)+'" title="'+L(v.name)+'" aria-pressed="'+(o.paint===n)+'">'+
          '<svg viewBox="0 0 44 26" aria-hidden="true"><path fill="'+v.swatch[0]+'" d="M0 0h44v26H0z"/>'+
          '<path fill="'+v.swatch[1]+'" d="M21 0h23v26H6z"/><path fill="'+v.swatch[2]+'" d="M31 0h5L21 26h-5z"/></svg>'+
          (v.unlock>p.index?icon('padlock'):'')+'</button>').join('')+'</div>'+
        (showFlight?btn('equip',L('בחירה לטיסה'),'check','ak-launch'):'<div class="ak-locked">'+icon('padlock')+'<span>'+L('נפתח בדרגת')+' <bdi>'+C.names[need]+'</bdi></span><bdi>'+C.steps[need].toLocaleString('en-US')+' XP</bdi></div>')+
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
      const vals=[[L('מהירות'),Math.round(295*f.pace*3.6),1175],[L('זריזות'),Math.round(f.turn*100),118],[L('דלק להאצה'),f.fuel,46]];
      return '<div class="ak-specs"><div><bdi>'+frames[id].model+'</bdi> <span>'+L(f.title)+'</span></div>'+
        vals.map(([name,value,max],i)=>'<span>'+name+'<bdi>'+value+[' '+L('קמ״ש'),'',' '+L('שנ׳')][i]+'</bdi><progress value="'+value+'" max="'+max+'"></progress></span>').join('')+
        '</div>';
    }
    function mapArt(sel,area){
      const el=$(sel);if(el)Ops.chart(el,null,false,area,true);
    }
    const chapters=()=>[L('טבילת אש'),L('משמר החוף'),L('בין המצוקים'),L('מעל האיים'),L('אור אחרון'),L('מבחן הכנפיים')];
    function operationScreen(select=unlockedMission()){
      if(!solo)return;
      const last=unlockedMission(),old=Math.floor(mission/6);
      mission=clamp(select,0,S.missions.length-1);
      const at=S.missions[mission],points=setup.stars.reduce((a,b)=>a+b,0);
      const arc=Math.floor(mission/6),start=arc*6,locked=mission>last;
      const arrow=(dir,label,off)=>'<button type="button" data-ak="'+dir+'" aria-label="'+label+'" '+(off?'disabled':'')+'>'+icon('back')+'</button>';
      const html='<div class="ak-ops ak-campaign"><header>'+small('menu',L('חזרה'),'back')+'<h2>'+L('מערכה')+'</h2>'+
        '<div class="ak-medals" dir="ltr">'+points+' / '+(3*S.missions.length)+' '+icon('campaign')+'</div>'+
        '<div class="ak-bookmark">'+arrow('arcPrev',L('הפרק הקודם'),arc===0)+
        '<strong><bdi>'+(arc+1)+' / '+chapters().length+'</bdi> '+chapters()[arc]+'</strong>'+
        arrow('arcNext',L('הפרק הבא'),arc===chapters().length-1)+'</div></header>'+
        '<div class="ak-chapters">'+S.missions.slice(start,start+6).map((m,n)=>{
          const i=start+n;
          return '<button type="button" data-ak="mission'+i+'" '+(i>last?'disabled':'')+' aria-pressed="'+(i===mission)+'">'+
          '<bdi>'+m.chapter+'</bdi><span>'+L(m.name)+'</span>'+
          (i>last?icon('padlock'):'<b class="ak-stars" dir="ltr" aria-label="'+setup.stars[i]+' '+L('כוכבים')+'">'+
             '★'.repeat(setup.stars[i])+'<i>'+'★'.repeat(3-setup.stars[i])+'</i></b>')+'</button>';
        }).join('')+'</div>'+
        '<article><canvas width="640" height="450" aria-hidden="true"></canvas><div class="ak-mission-copy">'+
        '<span>'+L(S.arenas[at.area])+'　 /　'+L(S.levels[at.level].name)+'　 /　'+at.limit+' '+L('שנ׳')+'</span>'+
        '<h3>'+L(at.name)+'</h3><p>'+L(at.text)+'</p>'+
        '<small>'+(locked?L('השלימו את המשימות הקודמות כדי לפתוח את הפרק.'):
        L('כוכב על השלמה, כוכב על')+' '+(at.kind==='circuit'?L('מעבר נקי'):L('טיסה ללא נפילה'))+' '+L('וכוכב בסיום תוך')+' '+S.starTime(at)+' '+L('שנ׳.'))+'</small>'+
        '</div></article><footer>'+(locked?btn('arcCurrent',L('חזרה למשימה הנוכחית'),'campaign','ak-launch'):
        btn('goMission',L('יציאה למשימה'),'jet','ak-launch')+btn('setup',L('חימוש'),'loadout'))+'</footer></div>';
      const was=phase==='campaign'&&old===arc?$('.ak-chapters').scrollTop:0;
      stage('campaign',html);mapArt('.ak-campaign canvas',at.area);
      $('.ak-chapters').scrollTop=was;
      const el=$('[data-ak=mission'+mission+']');if(el&&host.classList.contains('ak-wide'))el.scrollIntoView({block:'nearest'});
    }
    let teamBase=null,joinKey='',roomPosted=false;
    function gateRoom(key=''){
      if(live||online||!args.teamTicket)return;
      joinKey=key;
      const active=!!root.WingTeam.keyOf(key);
      const add=active?'':'<label class="ak-code">'+L('קיבלתם קישור?')+'<input type="text" maxlength="400" dir="ltr" autocomplete="off" spellcheck="false" placeholder="'+L('הדביקו קישור לחדר')+'" /></label>';
      stage('teamGate',modal(active?L('הזמנה לקרב קבוצות'):L('חדר קבוצות פרטי'),
        '<div class="ak-team-code">'+icon('group')+'<bdi>1 × 1 &nbsp; / &nbsp; 2 × 2 &nbsp; / &nbsp; 3 × 3 &nbsp; / &nbsp; 4 × 4</bdi></div>'+
        '<p>'+L('המארח בוחר גודל קבוצה ומצב משחק. בוחרים צד ומסמנים מוכנות. הקרב נמשך עד הניצחון, ללא שעון.')+'</p>'+
        '<p>'+L('רק בעלי חשבון מורשה וקישור לחדר יוכלו להצטרף. תופיעו בכינוי זמני, בלי פרטים מהיומן.')+'</p>'+add+
        '<p class="ak-code-error" role="status">'+(key&&!active?L('הקישור אינו תקין. הדביקו קישור חדש.'):'')+'</p>',
        (active?'':btn('teamHost',L('פתיחת חדר'),'group','ak-launch'))+
        btn('teamJoin',active?L('הצטרפות לחדר'):L('הצטרפות בקישור'),'jet',active?'ak-launch':'')+
        btn(flagMenu?'flag':'team',L('חזרה'),'back','ak-link')));
    }
    function enterRoom(key){
      if(!solo||phase!=='teamGate')return;
      if(key!==null&&!root.WingTeam.keyOf(key)){
        $('.ak-code-error').textContent=L('הדביקו קישור לחדר קבוצות בשחק.');$('.ak-code input')?.focus();return;
      }
      activateSound();resetKeys();teamBase=args;flagHost=flagMenu&&key===null;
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
        live.send('ready',{...data,protocol:2,ready,area,kind,size,team:mine.team,formation:forms[mine.team]});
      }
    }
    function roomLobby(n){
      const me=n.mine,home=n.host,capacity=n.size;
      const modes=['dogfight','quick','circuit'],race=n.kind==='circuit',flags=n.kind==='flag';
      if(n.protocol>=2)modes.push('flag');
      const rule=(key,selected,disabled,text)=>'<button type="button" data-ak="'+key+'" aria-pressed="'+selected+'" '+(!home||disabled?'disabled':'')+'>'+text+'</button>';
      const rules='<div class="ak-match-rules"><div role="group" aria-label="'+L('טייסים בכל קבוצה')+'" dir="ltr">'+(flags?[2,3,4]:[1,2,3]).map(v=>
        rule('teamSize'+v,v===capacity,[0,1].some(side=>n.crew.filter(p=>p.team===side).length>v),v+' × '+v)).join('')+'</div><div role="group" aria-label="'+L('מצב משחק')+'">'+
        modes.map((k,i)=>rule('teamMode'+i,n.kind===k,k!=='flag'&&[0,1].some(t=>n.crew.filter(p=>p.team===t).length>3),[L('דו־קרב'),L('משחק מהיר'),L('מרוץ שערים'),L('לכידת הדגל')][i])).join('')+'</div></div>';
      const focus=page.activeElement?.dataset.ak,y=$('.ak-room-main')?.scrollTop||0;
      const vs=team=>{
        const list=n.crew.filter(a=>a.team===team);
        const slot=(a,i)=>a?'<li class="'+(a.seat===me.seat?'is-self ':'')+(a.ready?'ready':'')+'">'+
          '<bdi>'+safeText(a.name)+'</bdi><span>'+(a.seat===me.seat?L('אני'):a.seat===n.captain?L('מארח'):i===0?L('מוביל'):'')+'</span>'+
          '<small dir="ltr">'+frames[a.plane].model+'</small><strong>'+(!a.here?L('מנותק'):a.swap?L('החלפה'):a.ready?L('מוכן'):L('בהכנה'))+'</strong></li>':
          '<li class="ak-room-free">'+icon('jet')+'<span>'+L('מקום פנוי')+'</span></li>';
        return '<section class="ak-crew side-'+team+'"><h3>'+icon('group')+(team?L('אדומים'):L('כחולים'))+
          '<bdi>'+list.length+' / '+capacity+'</bdi></h3><ol>'+[0,1,2,3].slice(0,capacity).map(i=>slot(list[i],i)).join('')+'</ol></section>';
      };
      const other=n.crew.filter(a=>a.team!==me.team);
      const switchLabel=me.swap?L('ביטול החלפה'):other.some(p=>p.swap)?L('אישור החלפה'):other.length===capacity?L('בקשת החלפה'):L('מעבר צד');
      const toggle=(key,ic,title,disabled=false)=>'<button type="button" data-ak="'+key+'" '+(disabled?'disabled':'')+'>'+icon(ic)+title+'</button>';
      const ruleText=flags?L('חצו את בסיס היריב וחזרו לבסיס שלכם עם הדגל. שלוש לכידות לניצחון.'):race?L('הראשון לחצות 18 שערים מנצח.'):(capacity===1?L('הראשון'):L('המבנה הראשון'))+' '+L('ל־')+(n.kind==='quick'?10:3)+' '+L('הפלות מנצח.');
      const note=n.canStart?home?L('כולם מוכנים. אפשר להמריא.'):L('ממתינים להמראה של המארח.'):
        me.swap?L('ממתינים לאישור החלפה מהקבוצה השנייה.'):other.some(p=>p.swap)?L('הצד השני מבקש להחליף מקום.'):
        n.crew.length<capacity*2?L('הזמינו עוד')+' '+(capacity*2-n.crew.length)+' '+L('לחדר.'):other.length*2!==n.crew.length?L('כדי להמריא צריך מספר זהה של טייסים בכל צד.'):
        L('ממתינים למוכנות של כל הטייסים.');
      announce.textContent='';
      stage('room','<div class="ak-ops ak-room"><header>'+small('teamQuit',L('יציאה מהחדר'),'exit')+
        '<h2>'+(n.direct&&opponent?L('מול')+' '+opponent:L('חדר פרטי'))+'</h2><bdi title="'+L('זמן להצטרפות')+'" class="ak-room-time"><span>'+L('הצטרפות')+'</span><time>'+root.WingHUD.timeLabel(n.left)+'</time></bdi>'+
        '<span class="ak-room-id" dir="ltr">'+me.name+'</span></header>'+
        '<div class="ak-room-main">'+rules+'<div class="ak-room-sides">'+vs(0)+vs(1)+'</div>'+
        '<div class="ak-room-settings">'+toggle('teamArea','map',L(S.arenas[n.area]),!home)+
                  (capacity>1&&!race?toggle('teamForm','group',L('מבנה')+' '+L(S.formations[n.forms[me.team]]),!n.leader):'')+
        toggle('teamCraft','jet','<bdi>'+frames[o.id].model+'</bdi>',me.ready)+toggle('teamGear','loadout',L('חימוש'),me.ready)+'</div>'+
        '<p class="ak-room-note" role="status"><b>'+ruleText+'</b> '+note+'</p></div>'+
        '<footer>'+ (n.canStart&&home?btn('teamStart',L('המראה'),'jet','ak-launch'):'')+
        btn('teamReady',me.ready?L('ביטול מוכנות'):L('מוכן לקרב'),me.ready?'exit':'check',me.ready?'':'ak-launch')+
        (capacity>1?btn('teamSwap',switchLabel,'again'):'')+(live.link?btn('teamShare',L('שיתוף קישור'),'send')+
        small('teamCopy',L('העתקת קישור'),'copy'):'')+'</footer></div>');
      $('.ak-room-main').scrollTop=y;
      if(focus)layer.querySelector('[data-ak="'+focus+'"]:not(:disabled)')?.focus({preventScroll:true});
    }
    async function inviteRoom(copy){
      if(!live?.team||phase!=='room')return;
      const client=live,url=client.link;
      const result=()=>client===live&&phase==='room'&&$('.ak-room-note');
      if(!copy&&navigator.share){
        try{await navigator.share({title:L('שחק · קרב קבוצות'),url});return;}
        catch(e){if(e.name==='AbortError')return;}
      }
      try{
        await navigator.clipboard.writeText(url);
        if(result())result().textContent=L('הקישור לחדר הועתק.');
      }catch{
        if(!result())return;
        const input=page.createElement('input');
        input.readOnly=true;input.value=url;input.dir='ltr';input.setAttribute('aria-label',L('קישור לחדר'));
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
      if(n.host&&/^team(Size[1234]|Mode[0123])$/.test(k)){
        const option=Number(k.slice(-1));
        const kind=k.startsWith('teamMode')?['dogfight','quick','circuit','flag'][option]:n.kind;
        const size=k.startsWith('teamSize')?option:kind==='flag'?Math.max(2,n.size):Math.min(3,n.size);
        live.send('rules',{size,kind});return;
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
      return (n.mine.again?L('ביטול'):L('משחק נוסף'))+(votes?' · '+votes+'/'+n.crew.length:'');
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
        const text={account:L('החדר מיועד לחשבונות מורשים. בדקו את החיבור והשלימו את הסנכרון במסך הבית.'),
          full:L('כל המקומות בחדר תפוסים.'),occupied:L('החדר כבר פתוח בחלון אחר של החשבון הזה.'),
          closed:L('ההזמנה הסתיימה או שהקרב כבר התחיל.'),limit:L('הזירה הגיעה למגבלת המשחקים. אפשר לשחק מול המחשב.'),
          network:L('לא ניתן להתחבר לחדר. בדקו את החיבור לאינטרנט.')};
        const title=n.failed?L('לא ניתן להיכנס לחדר'):n.phase==='joining'?L('מתחברים לחדר'):L('מנסים להתחבר מחדש');
        stage(n.failed?'lost':'joining',modal(title,'<p>'+(n.failed?text[n.failed]:n.phase==='joining'?L('מכינים את הזירה.'):L('המקום שלכם שמור ל־15 שניות. הקרב ממשיך בינתיים.'))+'</p>',
          btn('teamQuit',n.failed?L('חזרה לתפריט'):L('ביטול'),'back')));
      }else if(n.phase==='lobby'){
        if(phase==='result'){tape=Ops.recorder();saved=false;resetKeys();}
        if(!roomPosted){
          roomPosted=true;
          if(flagHost&&n.host&&n.protocol>=2)live.send('rules',{kind:'flag',size:flagSize});
          flagHost=false;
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
          const headline=tie?L('תיקו'):duel?state.win?L('ניצחת בקרב'):L('היריב ניצח'):state.win?L('המבנה שלכם ניצח'):L('המבנה היריב ניצח');
          const reason=state.reason==='abandon'?L('הצד השני יצא'):race?L('מרוץ שערים'):state.flags?L('לכידת הדגל'):n.kind==='dogfight'?L('דו־קרב'):L('משחק מהיר');
          const leaders=state.actors.slice().sort((a,b)=>race?b.gate-a.gate:b.kills-a.kills||a.id-b.id);
          const detail=state.flags?L('דגלים שהבאתי')+' '+(state.u.captures||0)+' '+L('· הפלות שלי')+' '+state.u.kills:race?L('שערים שלי')+' '+state.gate+' '+L('· מעברים במרכז')+' '+state.perfect:
            L('הפלות שלי')+' '+state.u.kills+(leaders[0].kills?' '+L('· מוביל הקרב')+' <bdi>'+safeText(leaders[0].name)+'</bdi> ('+leaders[0].kills+')':'');
          const award=payout();
          stage('result',modal(headline,
            '<div class="ak-duel-score"><div><strong>'+state.points[0]+'</strong>'+(duel?L('אני'):L('המבנה שלי'))+'</div><span>VS</span><div><strong>'+
            state.points[1]+'</strong>'+(duel?L('היריב'):L('היריבים'))+'</div></div><p>'+detail+'</p>'+receipt(award),
            (n.canRematch?btn('teamAgain',rematchText(n),'again','ak-launch'):'')+
            btn('teamQuit',teamBase?L('חזרה לתפריט'):L('חזרה לחברים'),'back',n.canRematch?'':'ak-launch')+replayAction(),reason));
          celebration(state.win,tie,award);announce.textContent=headline;
        }else if(!netKey||phase!=='quit'&&!panels.some(v=>v.phase==='quit')){
          if(!['count','flight'].includes(phase)){
            resetKeys();o.cockpit=storage.cockpit===true;playfield(n.phase);sizeWorld();
            announce.textContent=state.flags?L('לכידת הדגל. שלוש לכידות לניצחון.'):mode==='circuit'?L('הראשון ל־18 שערים מנצח.'):L('יעד הקרב')+' '+state.goal+' '+L('הפלות.');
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
      const title=flagMenu?L('לכידת הדגל'):L('קרב קבוצות'),size=flagMenu?flagSize:3;
      const choose='<h3>'+L('טייסים בכל קבוצה')+'</h3><div class="ak-flag-size">'+[2,3,4].map(n=>
        '<button type="button" data-ak="seats'+n+'" aria-pressed="'+(n===size)+'">'+n+' × '+n+'</button>').join('')+'</div>';
      const details=flagMenu?L('היכנסו לאזור האדום וטוסו עם הדגל בחזרה לבסיס הכחול. אם תופלו, הדגל יחזור ליריב. הקבוצה הראשונה לשלוש לכידות מנצחת.'):
        L('אתם ושני טייסי מחשב מול שלושה יריבים. הקבוצה הראשונה לעשר הפלות מנצחת.');
      stage('squad','<div class="ak-ops ak-wing'+(flagMenu?' ak-flags':'')+'"><header>'+small('menu',L('חזרה'),'back')+
        '<h2>'+title+'</h2><bdi>'+size+' × '+size+'</bdi></header>'+
        '<div class="ak-formation-view"><canvas width="'+(flagMenu?500:680)+'" height="500"></canvas><div>'+
        '<h3>'+L(S.arenas[setup.area])+'</h3><p>'+details+'</p></div></div>'+
        '<section>'+(flagMenu?choose:'')+'<h3>'+L('מבנה פתיחה')+'</h3>'+squadOptions(setup.formation)+
        (flagMenu?'':'<small>'+L('אפשר לשנות מבנה דרך המפה בזמן הקרב.')+'</small>')+'</section><footer>'+
        btn('goTeam',L('מול המחשב'),'jet','ak-launch')+(args.teamTicket?btn('teamGate',L('חדר אונליין'),'pilots','ak-room-enter'):'')+btn('setup',L('חימוש ומפה'),'loadout')+'</footer></div>');
      const team=S.start(773,'combat',level,flagMenu?'flag':'team',{size,area:setup.area,formation:setup.formation,kit:gear,plane:o.id});
      const canvas=$('.ak-wing canvas');
      Ops.chart(canvas,flagMenu?team:null,false,setup.area,true);
      if(flagMenu)return;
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
      return '<div class="ak-order" role="group" aria-label="'+L('בחירת מבנה')+'">'+S.formations.map((v,i)=>
        '<button type="button" data-ak="wing'+i+'" aria-pressed="'+(current===i)+'">'+
        '<svg viewBox="0 0 36 32" aria-hidden="true">'+[[[18,6],[8,21],[28,21]],[[18,13],[6,13],[30,13]],[[18,3],[18,13],[18,23]],[[18,7],[5,22],[31,16]]][i].map(([x,y])=>
          '<path fill="currentColor" transform="translate('+x+' '+y+')" d="M0-4l5 9-5-2-5 2z"/>').join('')+'</svg>'+L(v)+'</button>').join('')+'</div>';
    }
    function flightDesk(){
      if(!desk)desk={returnTo:phase,area:live?.team?live.status.area:setup.area,kit:setup.kits[o.id].slice()};
      const crew=desk.returnTo==='room',lockedMap=crew&&!live.status.host;
      const forMission=desk.returnTo==='campaign',fixed=forMission?S.missions[mission].area:desk.area;
      const f=S.fit(o.id,desk.kit),free=6-desk.kit.reduce((a,b)=>a+b,0);
      const before=phase==='setup'?$('.ak-payload').scrollTop:0;
      const items=[[L('טילים'),f.missiles,'lock'],[L('דלק למבער'),f.fuel+' '+L('שנ׳'),'boost'],[L('פגזים'),f.ammo,'fire']];
      const layout='<div class="ak-ops ak-setup"><header>'+small('dropSetup',L('ביטול'),'exit')+'<h2>'+L('חימוש ומפה')+'</h2>'+
        '<bdi>'+frames[o.id].model+'</bdi></header><div class="ak-payload"><div class="ak-desk-title"><h3>'+L('חלוקת משקל')+'</h3>'+
        '<output aria-live="polite">'+(free?free+' '+L('נק׳ פנויות'):'6 / 6')+'</output></div>'+
        '<p>'+L('הפחיתו פריט אחד כדי לפנות מקום לפריט אחר.')+'</p>'+
        items.map(([name,value,ic],i)=>'<div class="ak-allocate">'+icon(ic)+'<div><strong>'+name+'</strong><bdi>'+value+'</bdi>'+
          '<div dir="ltr">'+[0,1,2,3].map(n=>'<i class="'+(n<desk.kit[i]?'set':'')+'"></i>').join('')+'</div></div>'+
          '<button type="button" aria-label="'+L('הוספת')+' '+name+'" data-ak="inc'+i+'" '+(!free||desk.kit[i]>=4?'disabled':'')+'>+</button>'+
          '<button type="button" aria-label="'+L('הפחתת')+' '+name+'" data-ak="dec'+i+'" '+(!desk.kit[i]?'disabled':'')+'>−</button></div>').join('')+
        '<button type="button" class="ak-default" data-ak="defaults">'+icon('again')+L('חימוש מאוזן')+'</button></div>'+
        '<div class="ak-sector">'+(forMission?'<h3>'+L('זירת המשימה')+'</h3>':lockedMap?'<h3>'+L('הזירה של המארח')+'</h3>':'<h3>'+L('בחירת זירה')+'</h3>')+
        '<div class="ak-territory">'+S.arenas.map((a,i)=>'<button type="button" data-ak="area'+i+'" aria-pressed="'+(i===fixed)+'" '+(forMission||lockedMap?'disabled':'')+'>'+
          '<canvas width="224" height="156" aria-hidden="true"></canvas><span>'+L(a)+'</span></button>').join('')+'</div>'+
        specStrip(o.id,desk.kit)+'</div>'+
        '<footer>'+btn('applySetup',L('שמירה'),'check','ak-launch')+
        btn('launchSetup',crew?L('שמירה ומוכנות'):forMission?L('יציאה למשימה'):desk.returnTo==='squad'?L('המראה'):L('משחק מהיר'),'jet')+'</footer></div>';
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
        else {mission=-1;format=dest==='squad'?(flagMenu?'flag':'team'):'quick';mode='combat';start();}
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
      const tools=(args.standalone?small('help',L('איך משחקים'),'help'):small('exit',L('סגירה'),'exit'))+
        (live?.paired?'':menuButton())+
        (phone?turnButton()+small('direction',L('סיבוב לצד השני'),'again','ak-direction'):'')+expandButton();
      let choices;
      if(solo){
        choices='<div class="ak-missions">'+row('start','jet',L('משחק מהיר'),L('6 טייסים · הראשון ל־10 הפלות'),true)+
          '<div class="ak-dual-row">'+row('dogfight','combat',L('דו־קרב'),L('מול מחשב · 3 הפלות'))+
            row('team','group',L('קבוצות'),args.teamTicket?L('אונליין · מול מחשב'):L('3 נגד 3'))+'</div>'+
          '<div class="ak-dual-row">'+row('flag','flag',L('לכידת הדגל'),'2×2 · 3×3 · 4×4')+
          (args.onFriends?row('challenge','pilots',L('אונליין'),L('חברים וקישורים')):args.onPair?row('pair','split',L('משחק לשניים'),L('מקלדת משותפת')):row('help','book',L('מדריך'),L('הטסה וקרב')))+'</div>'+
          '<div class="ak-dual-row">'+row('campaign','campaign',L('מערכה'),setup.stars.filter(Boolean).length+' / '+S.missions.length+' '+L('משימות'))+
          row('circuit','circuit',L('שערים'),'18 · '+S.levels[level].limit+' '+L('שניות'))+'</div></div>'+
          '<div class="ak-difficulty" role="group" aria-label="'+L('רמת קושי')+'">'+S.levels.map((v,n)=>
            '<button type="button" data-ak="level'+n+'" aria-pressed="'+(n===level)+'"><i aria-hidden="true">'+('<u></u>').repeat(n+1)+'</i>'+L(v.name)+'</button>').join('')+'</div>';
      }else{
        const desc=live?(net.readyMe?L('ממתינים ל')+opponent+' '+L('לפני ההמראה'):L('הראשון ל־3 הפלות או המוביל אחרי 90 שניות מנצח.')):
          (mode==='combat'?L('5 הפלות ב־90 שניות'):L('18 שערים ב־110 שניות'));
        choices='<div class="ak-opponent"><h2>'+(live?L('דו־קרב חי'):L('אתגר בתורות'))+'</h2><p class="ak-versus">'+(!live&&args.target!=null?(mode==='circuit'?L('מסלול שערים'):L('קרב אוויר'))+' · ':'')+L('מול')+' '+opponent+(!live&&args.target!=null?' '+L('· יעד')+' '+(args.target+1)+' '+L('נק׳'):'')+'</p>'+
          (!live&&args.target==null?'<div class="ak-modes">'+['combat','circuit'].map((k,i)=>'<button type="button" data-ak="'+k+'" aria-pressed="'+(k===mode)+'">'+icon(k)+(i?L('מסלול שערים'):L('קרב אוויר'))+'</button>').join('')+'</div>':'')+
          '<p class="ak-lede">'+desc+'</p>'+
          (live?btn('start',net.readyMe?L('ביטול המוכנות'):L('מוכן לקרב'),net.readyMe?'exit':'jet',net.readyMe?'ak-standby':'ak-launch')+
            '<div class="ak-lobby-status"><span class="'+(net.readyOther?'ready':'')+'">'+(net.readyOther?L('היריב מוכן'):L('היריב בוחר מטוס'))+'</span></div>':
            btn('start',L('המראה'),'jet','ak-launch'))+'</div>';
      }
      return '<div class="ak-deck'+(solo?' ak-home-deck':'')+'"><header class="ak-deck-head"><div dir="ltr" class="ak-actions">'+tools+'</div>'+
        (live?.paired?crest:rankButton())+'</header>'+
        '<div class="ak-wordmark" dir="ltr">'+crest+'<strong>SHAHAK</strong><h1>'+L('שחק')+'</h1></div>'+
        airframe(net?.readyMe)+(solo?'<button type="button" data-ak="setup" class="ak-prep">'+icon('loadout')+'<span>'+L('חימוש ומפה')+'</span><small>'+L(S.arenas[setup.area])+'</small></button>':'')+'<section class="ak-briefing">'+choices+'</section>'+
        (args.onPair&&solo?btn('pair',L('שניים על מקלדת אחת'),'split','ak-shared-key'):'')+
        (live?.paired?btn('help',L('איך משחקים'),'help','ak-shared-key'):'')+'</div>';
    }
    function hangar(){
      sound.level(false);resetKeys();
      if(solo){level=[0,2].includes(storage.difficulty)?storage.difficulty:1;mission=-1;flagMenu=flagHost=false;o.sunset=storage.sunset!==false;}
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
        '<progress max="100" value="'+p.percent+'" aria-label="'+L('התקדמות בדרגה')+'"></progress></div>'+
        (!award.persisted?'<small>'+L('ההתקדמות נשמרת רק עד סגירת המשחק')+'</small>':'')+'</div>';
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
      const gained=frames.filter(unlocked).map(j=>j.model).concat(paints.filter(unlocked).map(v=>L(v.name)));
      const toast=page.createElement('div');
      toast.className='ak-promoted';toast.setAttribute('role','status');
      toast.innerHTML='<div>'+C.patch(p.xp)+'<span>'+L('עליתם דרגה')+'</span><strong dir="ltr">'+p.name+'</strong>'+
        (gained.length?'<small>'+L('חדש בהאנגר')+'　<bdi>'+gained.join(' · ')+'</bdi></small>':'')+'</div>';
      layer.appendChild(toast);
      setTimeout(()=>toast.remove(),3560);
    }
    function clash(){
      const race=mode==='circuit',quick=state.format==='quick';
      const name=opponent||L(state.mission?.name)||(state.flags?L('לכידת הדגל'):state.points?L('קרב קבוצות'):race?L('מסלול שערים'):quick?L('טייסת היריבים'):safeText(state.enemies[0]?.name||'KITE'));
      const objective=state.flags?L('הראשונים לשלוש לכידות'):live?.team?(race?L('מרוץ · 18 שערים'):L('הראשון ל־')+state.goal+' '+L('הפלות')):race?state.goal+' '+L('שערים ·')+' '+state.limit+' '+L('שניות'):live?L('הראשון ל־3 הפלות · 90 שניות'):
        online?L('5 הפלות · 90 שניות'):L('הראשון ל־')+state.goal+' '+L('הפלות');
      const p=C.info(career.xp());
      return '<div class="ak-clash" aria-hidden="true" dir="ltr">'+
        '<div class="ak-clash-you">'+C.patch(p.xp)+'<div><strong>'+frames[o.id].model+'</strong><small>'+p.name+'</small></div></div>'+
        '<div class="ak-clash-other"><div><strong dir="auto">'+name+'</strong><small dir="auto">'+objective+'</small></div>'+
        icon(state.flags?'flag':race?'circuit':quick||state.points?'pilots':'jet')+'</div><i>'+(race?state.goal:'VS')+'</i></div>';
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
    function flagInstruction(){
      return {steal:L('טוסו לדגל היריב'),home:L('הדגל אצלכם · חזרו לבסיס'),escort:L('לוו את נושא הדגל'),recover:L('עצרו את נושא הדגל')}[S.flagTarget(state).order];
    }
    function objective(){
      if(state.flags)return flagInstruction()+' · '+state.points.join(' – ');
      if(state.mode==='circuit')return state.passed+' / '+state.goal+' '+L('שערים')+(state.mission?.precision?' · '+state.perfect+' / '+state.mission.precision+' '+L('במרכז'):'');
      if(state.points)return L('המבנה שלי')+' '+state.points[0]+' '+L('· יריבים')+' '+state.points[1]+' '+L('· יעד')+' '+state.goal;
      return state.u.kills+' / '+state.goal+' '+L('הפלות');
    }
    function openChart(){
      if(playback||mapOpen||phase!=='flight'||live?.paired)return;
      resetKeys();state.u.lock=0;state.u.locked=null;live?.neutral();
      mapOpen=true;host.classList.add('ak-map-open');layer.inert=true;
      const map=page.createElement('section');map.className='ak-map-full';
      map.setAttribute('role','dialog');map.setAttribute('aria-label',L('מפת הזירה'));
      map.innerHTML='<canvas width="730" height="730" aria-label="'+L('מיקום המטוסים')+'"></canvas>'+
        '<div class="ak-chart-key"><div><small>'+(live?L('הקרב ממשיך'):L('הטיסה מושהית'))+'</small><h2>'+L(S.arenas[state.area||0])+'</h2>'+
        '<p class="ak-map-objective"></p></div>'+
        '<div class="ak-legend"><span>'+L('המטוס שלי')+'</span>'+(state.mode==='circuit'?'<span class="friendly">'+L('השער הבא')+'</span>':
          (state.points?'<span class="friendly">'+L('המבנה שלי')+'</span>':'')+'<span class="hostile">'+L('יריב')+'</span><span class="warning">'+L('ירי לעברי')+'</span>')+'</div>'+
        (state.flags?'<p>'+(state.teamIndex?L('הבסיס שלכם אדום. לכדו את הדגל הכחול.'):L('הבסיס שלכם כחול. לכדו את הדגל האדום.'))+'</p>':'')+
        (state.points&&state.mode!=='circuit'&&state.actors.length>2?live?.team&&!live.status.leader?'<p class="ak-online-order">'+L('המוביל בחר מבנה')+' '+L(S.formations[state.formation])+'</p>':
          '<div><h3>'+(live?.team?L('סימון מבנה לקבוצה'):L('שינוי מבנה'))+'</h3>'+squadOptions(state.formation)+'</div>':'')+
        btn('map',L('חזרה לטיסה'),'back','ak-launch')+'</div>';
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
      strip.innerHTML='<div class="ak-replay-name"><span>'+L('שידור חוזר')+'</span><strong><bdi>'+safeText(clip.name)+'</bdi> · '+
        (clip.method==='missile'?L('טיל'):L('תותח'))+'</strong></div>'+btn('skipReplay',manual?L('חזרה'):L('דילוג'),'back')+
        '<progress max="1" value="0" aria-label="'+L('שידור חוזר')+'"></progress>';
      surface.appendChild(strip);announce.textContent=L('שידור חוזר מנקודת המבט של')+' '+clip.name;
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
      return tape.clip?btn('watchReplay',L('שידור חוזר'),'replay','ak-link'):'';
    }
    function playfield(next='flight',opening=true){
      host.querySelector('.ak-phone-hint')?.remove();
      root.WingCockpit.warm(o.id);
      if(opening){entering=null;o.enter=Number(o.cockpit);}
      if(next==='count'){focusGraceUntil=performance.now()+150;last=0;}
      host.dataset.side=state.flags?(state.teamIndex?'red':'blue'):'';
      const ranked=state.format==='quick'||state.points;
      const label=state.flags?L('טבלת לכידות בזמן אמת'):state.mode==='circuit'?L('טבלת שערים בזמן אמת'):L('טבלת הפלות בזמן אמת');
      stage(next,'<div class="ak-tally'+(ranked?' ak-ranked':'')+'">'+(ranked?'<ol class="ak-leaders" dir="ltr" aria-label="'+label+'"></ol>':'')+
        '<div class="ak-goal-strip" hidden></div></div><nav class="ak-flight-nav">'+(live?small('pause',L('תפריט הקרב'),'more'):small('pause',L('השהיה ותפריט'),'pause'))+small('view',L('החלפת תצוגה'),'view')+'</nav>'+
        (live?.paired?'':'<button type="button" class="ak-mini" data-ak="map" aria-label="'+L('פתיחת מפה')+'" title="'+L('מפת הזירה (G)')+'"><canvas width="208" height="208"></canvas>'+icon('expand')+'</button>')+
        '<button type="button" class="ak-reward" data-ak="reward" aria-label="'+L('בחירת סיוע')+'" hidden>'+icon('support')+'<b></b></button>'+
        '<button type="button" class="ak-dial-hit" data-dial="flare" aria-label="'+L('שחרור נורים באזור הירוק')+'" hidden></button>'+
        '<div class="ak-mobile" dir="ltr">'+
          touchControls.map(k=>'<button type="button" aria-label="'+bindings()[k]+'" data-hold="'+k+'">'+icon(k)+'<b></b></button>').join('')+
        '</div><div class="ak-shortcuts" dir="ltr"><kbd>W</kbd> BOOST &nbsp; <kbd>S</kbd> BRAKE &nbsp; <kbd>H</kbd> HELP</div>'+
        '<div class="ak-guide" hidden></div><div class="ak-count" role="status" hidden></div><div class="ak-scores" hidden></div>');
      if(next==='count'&&opening){
        layer.insertAdjacentHTML('beforeend',clash());
        host.classList.add('ak-opening');
      }else host.classList.remove('ak-opening');
      controls={dial:$('.ak-dial-hit'),mini:$('.ak-mini canvas'),goal:$('.ak-goal-strip'),leaders:$('.ak-leaders'),guide:$('.ak-guide'),count:$('.ak-count'),scores:$('.ak-scores'),reward:$('.ak-reward')};
      disp={};
      for(const k of touchControls)controls[k]=$('.ak-mobile [data-hold="'+k+'"]');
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
        solo?{solo:true,mission,size:flagSize,area:setup.area,plane:o.id,paint:o.paint,kit:setup.kits[o.id],formation:setup.formation}:{});
      if(solo)o.sunset=state.mission?!!state.mission.dusk:storage.sunset!==false;
      state.u.plane=o.id;state.u.paint=o.paint;
      if(repeat){
        const a=last.splits,b=last.benchmark||[];
        state.benchmark=a.length>b.length||(a.length===b.length&&a.at(-1)<b.at(-1))?a.slice():b;
      }
      state.events.length=0;
      bank=0;countdown=2.6;
      playfield('count');sizeWorld();
      announce.textContent=state.flags?L('לכידת הדגל. שלוש לכידות לניצחון.'):mode==='combat'?L('קרב אוויר. המטרה היא')+' '+state.goal+' '+L('הפלות.'):L('עברו במרכז השערים.');
    }
    function modal(title,body,actions,tag='') {
      return '<div class="ak-dim"><section class="ak-card">'+(tag?'<div class="ak-tag">'+tag+'</div>':'')+
        '<h2>'+title+'</h2>'+body+'<div class="ak-options">'+actions+'</div></section></div>';
    }
    function pauseMenu(){
      const rows=(k,ic,main,hint,mainAction=false)=>'<button type="button" class="ak-action-row'+(mainAction?' primary':'')+'" data-ak="'+k+'">'+
        icon(ic)+'<span>'+main+'<small>'+hint+'</small></span></button>';
      const title=live?L('תפריט הקרב'):L('הטיסה בהשהיה');
      const name=L(state.mission?.name)||(state.flags?L('לכידת הדגל'):mode==='circuit'?L('מסלול שערים'):state.points?L('קרב קבוצות'):
        state.format==='quick'?L('משחק מהיר'):live?L('קרב אונליין'):state.format==='dogfight'?L('דו־קרב'):L('קרב אוויר'));
      const info=live?L('הקרב ממשיך בזמן שהתפריט פתוח.'):L(state.mission?.text)||L(S.arenas[state.area||0]);
      const buttons=rows(live?'keep':'resume','play',live?L('חזרה לקרב'):L('חזרה לטיסה'),live?L('חזרה מידית לשליטה במטוס'):L('ממשיכים מאותה נקודה'),true)+
        (!live?.paired?rows('settings','tune',L('הגדרות'),L('שפה, תצוגה, צלילים ובקרות')):'')+
        (live?'':rows('restart','again',L('התחלה מחדש'),state.mission?L('איפוס הניסיון הנוכחי בלבד'):L('הניקוד בסיבוב הנוכחי יתאפס')))+
        (solo&&args.onFriends?rows('challenge','pilots',L('אתגר חבר'),L('הטיסה תישאר בהשהיה')):'')+
        (tape.clip&&!live?rows('watchReplay','replay',L('שידור חוזר'),L('צפייה מנקודת המבט של היריב')):'')+
        (live?rows(live.paired?'exit':'confirmLeave','exit',L('יציאה מהקרב'),live.team?L('עזיבת החדר והקבוצה'):L('היריב יקבל ניצחון')):
         rows('menu','hangar',L('חזרה להאנגר'),L('סיום הטיסה ובחירת מטוס אחר')));
      stage(live?'quit':'paused','<div class="ak-dim ak-veil"><section class="ak-stop">'+
        '<header>'+crest+'<h2>'+title+'</h2></header><aside><small dir="ltr">'+frames[o.id].model+'</small>'+
        '<h3>'+name+'</h3><p>'+info+'</p><strong>'+objective()+'</strong></aside>'+
        '<div class="ak-pause-actions">'+buttons+'</div>'+
        '<footer>'+btn('view',o.cockpit?L('מבט חיצוני'):L('תא הטייס'),'view')+
        (!live?btn('help',L('איך משחקים'),'book'):'')+
        (!live&&!args.standalone?btn('exit',L('סגירת המשחק'),'exit','ak-link'):'')+'</footer></section></div>');
    }
    function pause(){
      if(!['flight','count'].includes(phase))return;
      resetKeys();sound.level(false);
      if(live)live.neutral();
      else{state.u.lock=0;state.u.locked=null;}
      pauseMenu();render();
    }
    function rewards(){
      if(phase!=='flight'||!state.u.support||state.u.respawn)return;
      pause();
      const menu=[[L('תיקון המטוס'),L('עד 45 נקודות שלמות'),'repair'],
        [L('חידוש המלאי'),L('תותח, טילים ונורים'),'crate'],[L('מגן'),L('7 שניות ללא נזק מירי'),'shield']];
      const choices=menu.map(([label,desc,ic],n)=>{
        const ready=S.canUse(state,n+1);
        return '<button type="button" class="ak-pick" data-ak="support'+(n+1)+'"'+(ready?'':' disabled')+'>'+
          icon(ic)+'<span>'+label+'<small>'+desc+'</small></span>'+(o.touch?'':'<kbd>'+(n+1)+'</kbd>')+'</button>';
      }).join('');
      stage('reward',modal(L('סיוע באוויר'),'',choices+btn('resume',L('שמירה להמשך'),'back','ak-link'),
        state.u.support>1?L('שתי בחירות זמינות'):L('בחירה אחת זמינה')));
    }
    function selectReward(n){
      if(!S.canUse(state,n))return;
      if(phase==='reward')resume();
      if(phase==='flight'||phase==='count')o.input.reward=n;
    }
    function help(){
      if(live&&!['hangar','settings'].includes(phase))return;
      if(phase==='flight'||phase==='count')pause();
      if(!['hangar','paused','settings'].includes(phase))return;
      const touch=[
        [L('היגוי'),L('גררו בחצי השמאלי כדי לכוון. בהרמת האצבע המטוס שומר על ההטיה ועל זווית האף. גררו בכיוון ההפוך כדי להתיישר.')],
        [L('מבער ובלם'),L('החזיקו את המבער להאצה או את בלם האוויר שלידו להאטה. בטיפוס המהירות יורדת והפנייה מתהדקת. בצלילה המהירות עולה והפנייה מתרחבת.')],
        [L('תותח'),level?L('כוונו לעיגול התכלת ולחצו על כפתור הירי למטחים קצרים.'):L('כוונו בעזרת העיגול במרכז והחזיקו את כפתור הירי.')],
        [L('טיל'),L('החזיקו את כפתור הטיל כשהיריב בכוונת. שחררו כשהטבעת ירוקה.')],
        [L('נורים'),L('הקישו על המחוג או על סמל הנורים רק כשהמחוג באזור הירוק. החמצה גורמת לפגיעת טיל.')],
        [L('מבט לצדדים'),L('הקישו פעמיים בשטח ריק משמאל או מימין למבט של 90° לצד שבחרתם. הקישו שוב פעמיים כדי להביט קדימה.')],[L('מפה'),L('לחצו על המפה הקטנה כדי להרחיב אותה. בקרב קבוצות אפשר לשנות בה את המבנה.')],[L('תא הטייס'),L('לחצו על הקסדה כדי לעבור בין מבט חיצוני לתא הטייס.')],
        [L('משחק לרוחב'),L('סובבו את הטלפון. אם המסך נשאר לאורך, לחצו על ״לרוחב״ בתפריט. בהגדרות אפשר להפוך את כיוון הסיבוב.')]
      ];
      const keys=[
        ['Mouse / ↑ ↓ ← →',L('כיוון המטוס. החזיקו למעלה או למטה ללולאה מלאה.')],['W / S',L('מבער ובלם אוויר')],['A / D',L('גלגול שמאלה או ימינה')],
        ['Click / Enter',level?L('תותח. לחצו למטחים קצרים'):L('תותח. החזיקו לירי רצוף')],['Space',L('החזיקו לנעילה ושחררו כשהטבעת ירוקה')],
        ['F',L('שחרור נורים כשהמחוג באזור הירוק. החמצה גורמת לפגיעת טיל.')],['Right click',L('לחיצה ממושכת להגדלה')],['V / C',L('החלפת מבט או החזקה למבט חופשי')],
        ['Tab / Esc',L('טבלת הפלות או השהיה')],['M',L('הגדרות או השהיה')],['G',L('פתיחת מפה ושינוי מבנה')],
        ['Q / E',L('מבט של 90° שמאלה או ימינה. לחיצה נוספת מחזירה את המבט קדימה.')]
      ];
      const keyboard=live?.paired?live.keys:keys;
      const rows=(o.touch?touch:keyboard).filter((_,i)=>{
        if(live?.paired&&o.touch&&(i===6||i===8))return false;
        if(live&&!live.paired&&!o.touch)return i!==8;
        return mode!=='circuit'||!(o.touch?[2,3,4]:[3,4,5,8]).includes(i);
      });
      panel('help','<div class="ak-dim ak-veil"><section class="ak-config ak-guidebook">'+heading(L('איך משחקים'))+
        '<div class="ak-tips">'+rows.map(([k,v])=>'<p><bdi dir="'+(o.touch?host.dir:'ltr')+'">'+k+'</bdi><span>'+v+'</span></p>').join('')+
        (mode!=='circuit'?'<p><bdi>'+L('כיוון האיום')+'</bdi><span>'+L('קשת כתומה מצביעה על היורה. קשת אדומה מצביעה על טיל. המרחק וזמן הפגיעה המשוער מתעדכנים תוך כדי פנייה.')+'</span></p>':'')+
        (!live?.paired&&mode!=='circuit'?'<p><bdi>'+L('תזמון נורים')+'</bdi><span>'+L('המיקום של האזור הירוק משתנה בכל טיל. בטיסת יחיד הזמן מאט. במשחק אונליין הזמן ממשיך כרגיל.')+'</span></p>':'')+
        (!live?.paired?'<p><bdi>'+L('לכידת הדגל')+'</bdi><span>'+L('היכנסו לאזור של היריב וטוסו עם הדגל לבסיס שלכם. הפלת נושא הדגל מחזירה את הדגל לבסיס. שלוש לכידות לניצחון.')+'</span></p>':'')+
        (level&&mode==='combat'?'<p><bdi>'+L('ירי מקדים')+'</bdi><span>'+L('כוונו לעיגול התכלת שלפני המטוס וירו במטחים קצרים. הקשת סביב הכוונת מראה את חום התותח. אם היריב פיזר נורים, נסו לנעול עליו שוב.')+'</span></p>':'')+
        (solo&&mode==='combat'?'<p><bdi>'+L('סיוע')+'</bdi><span>'+L('אחרי שתי הפלות ברצף זוכים בסיוע. לחצו על הכוכב לבחירת תיקון, חימוש או מגן.')+'</span></p>':'')+
        '<p><bdi>'+L('ניקוד')+'</bdi><span>'+(state.flags?L('הפלה אינה מזכה בנקודה. כדי לצבור נקודה צריך להחזיר את דגל היריב לבסיס.'):live?.team?mode==='circuit'?L('הראשון שחוצה 18 שערים מנצח'):L('הראשון ל־')+state.goal+' '+L('הפלות'):live?L('הפלה או התרסקות של היריב מזכה בנקודה. הראשון לשלוש נקודות או המוביל בתום 90 שניות מנצח.'):mode==='circuit'?(level?L('טוסו דרך המרכז כדי לצבור רצף דיוק. שער זהוב מוסיף 40 נקודות. פספוס מוריד 60 נקודות ומבטל את הבונוס בשער הזה. בניסיון חוזר תראו את הפרש הזמן מול הריצה הטובה ביותר באותו מסלול.'):L('בכל שער אפשר לקבל עד 200 נקודות. פספוס מחזיר אתכם לגישה ומוריד 60 נקודות.')):L('פגיעות, התחמקויות ורצף הפלות מוסיפים נקודות. סיום מהיר ומטוס שלם מזכים בבונוס.'))+'</span></p>'+
        '<p><bdi>'+L('תצוגה')+'</bdi><span>'+L('במבט חיצוני הפס הירוק מציג את שלמות המטוס והכחול את המבער. חץ בשולי המפה מסמן מטרה מחוץ לטווח.')+'</span></p></div></section></div>');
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
      const headline=state.mission?(state.win?L('המשימה הושלמה'):state.reason==='precision'?L('חסרים שערי דיוק'):state.reason==='chain'?L('רצף הדיוק קצר מדי'):state.reason==='missed'?L('המסלול לא היה נקי'):state.reason==='personal'?state.flags?L('לא החזרתם מספיק דגלים'):L('חסרות הפלות אישיות'):state.reason==='lives'?L('אזלו המטוסים'):L('המשימה נכשלה')):answer?(score>args.target?L('ניצחת באתגר'):score===args.target?L('תיקו'):L('הפסד באתגר')):
        state.win?(mode==='combat'?L('ניצחון באוויר'):L('המסלול הושלם')):
        state.reason==='defeat'?L('היריב ניצח'):state.reason==='draw'?L('תיקו'):L('הזמן הסתיים');
      const stats=state.flags?[[L('הקבוצה שלי'),state.points[0]],[L('היריבים'),state.points[1]],[L('דגלים שהבאתי'),state.u.captures||0]]:mode==='combat'?[[L('הפלות'),state.u.kills],[L('דיוק'),Math.round(state.hits*100/(state.shots||1))+'%'],[L('התחמקויות'),state.dodges]]:
        [[L('שערים'),state.passed+'/'+state.goal],[L('זמן'),root.WingHUD.timeLabel(Math.floor(state.time))],[L('החטאות'),state.missed]];
      if(rerun)stats[1][1]=state.time.toFixed(1)+'s';
      const sub=online?(answer?L('מול')+' '+opponent+' · '+args.target+' '+L('נק׳'):L('לשלוח את התוצאה ל')+opponent+'?'):L(S.levels[level].name)+' '+L('· שיא במכשיר')+' '+high(scoreMode);
      stage('result',modal(headline,
        (state.mission?'<p class="ak-end-mission">'+L(state.mission.name)+' <bdi>'+'★'.repeat(rating)+'<i>'+'★'.repeat(3-rating)+'</i></bdi></p>':'')+
        '<div class="ak-points" dir="ltr">'+score.toLocaleString('en-US')+'</div><p>'+sub+'</p>'+
        '<dl class="ak-stats">'+stats.map(([k,v])=>'<div><dt>'+k+'</dt><dd dir="ltr">'+v+'</dd></div>').join('')+'</dl>'+
        (rerun?'<p class="ak-precision">'+state.perfect+' '+L('במרכז · רצף דיוק מרבי')+' '+state.bestChain+'</p>':'')+
        receipt(award)+'<p class="ak-feedback" role="status" hidden></p>',
        (online?btn('submit',answer?L('שיתוף התוצאה'):L('שליחת האתגר'),'send','ak-launch'):'')+
          (state.mission&&state.win&&mission+1<S.missions.length?btn('nextMission',L('המשימה הבאה'),'campaign','ak-launch'):'')+
          btn('restart',state.mission?L('שוב באותה משימה'):rerun?L('שוב באותו מסלול'):L('טיסה נוספת'),'again',online||state.mission&&state.win?'':'ak-launch')+
          (rerun?btn('start',L('מסלול חדש'),'circuit'):'')+
          (state.mission?btn('campaign',L('בחירת משימה'),'campaign'):challengeButton())+btn('menu',L('בחירת מטוס'),'jet')+
          '<div class="ak-foot">'+replayAction()+(args.standalone?'':btn('exit',L('יציאה'),'exit','ak-link'))+'</div>',
          score>record?L('שיא אישי חדש'):L(frames[o.id].name)+' · '+frames[o.id].model));
      celebration(answer?score>args.target:state.win,answer?score===args.target:state.reason==='draw',award);
      announce.textContent=headline+' · '+score+' '+L('נקודות');
    }
    async function submit(){
      if(phase!=='result'||!online||saved)return;
      const round=args, message=$('.ak-feedback');
      const buttons=[...layer.querySelectorAll('button')];
      saved=true;
      buttons.forEach(el=>{el.disabled=el.dataset.ak!=='exit';});
      message.hidden=false;message.textContent=L('שומר את התוצאה…');
      try{
        await args.submit(state.score,mode);
        if(!closed&&args===round)close(true);
      }catch(err){
        if(closed||args!==round)return;
        saved=false;
        buttons.forEach(el=>{el.disabled=false;});
        const stale=['STALE_MATCH','NO_FRIEND','permission-denied'].includes(err.code||err.message);
        if(stale)$('[data-ak=submit]').disabled=true;
        message.textContent=stale?L('האתגר השתנה או אינו זמין עוד. חזרו לרשימת החברים.'):L('לא ניתן לשמור כרגע. בדקו את החיבור ונסו שוב.');
      }
    }
    function scoreboard(){
      const stat=j=>state.flags?j.captures||0:j.kills;
      const sorted=state.actors.slice().sort((a,b)=>stat(b)-stat(a)||b.health-a.health);
      controls.scores.innerHTML='<b>'+(state.flags?L('לכידות'):L('טבלת הפלות'))+'</b>'+sorted.map(j=>'<p><span>'+safeText(j.name)+'</span><strong>'+stat(j)+'</strong></p>').join('');
      controls.scores.hidden=false;
    }
    function display(){
      const j=state.u;
      if(j.respawn||state.interval)o.glance=0;
      drawChart();
      if(controls.goal){
        const task=state.mission;
        const objective=state.flags?flagInstruction():task?.chain?L('רצף')+' '+state.bestChain+' / '+task.chain:task?.clean?L('ללא החמצות'):task?.precision?L('דיוק')+' '+state.perfect+' / '+task.precision:
          task?.lives?L('מטוסים')+' '+Math.max(0,task.lives-state.dead):
          task?.personal?L('הפלות שלי')+' '+state.u.kills+' / '+task.personal:
          state.points?(mode==='circuit'?L('שערים')+' '+state.gate+'/'+state.goal:state.actors.length>2?L(S.formations[state.formation]):''):state.format==='quick'?L('דרגת קרב')+' '+(state.pressure+1):'';
        if(disp.objective!==objective){
          controls.goal.hidden=!objective;controls.goal.textContent=objective;disp.objective=objective;
        }
      }
      if(controls.leaders){
        const tally=j=>state.flags?j.captures||0:state.mode==='circuit'?j.gate:j.kills;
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
          controls.guide.hidden=false;controls.guide.textContent=state.mission?L(state.mission.text):state.flags?L('חזרו עם הדגל לבסיס שלכם שלוש פעמים'):state.points?mode==='circuit'?L('הראשון שחוצה 18 שערים מנצח'):L('הראשון ל־')+state.goal+' '+L('הפלות'):live?L('ראשון לשלוש הפלות'):mode==='circuit'?L('עברו במרכז השערים'):L('הראשון ל־')+state.goal+' '+L('הפלות');
        }
      }else{
        let msg='';
        if(!live&&!state.flags&&storage.tips!==false&&!j.respawn&&!state.warning&&!state.enemies.some(e=>e.firingAtYou>state.time)&&state.time<16&&!j.lock){
          if(o.touch&&mode==='combat'&&state.time<4)msg=L('גררו בצד שמאל כדי לכוון');
          else if(mode==='combat'&&level&&state.time<5&&!state.shots)msg=L('כוונו לעיגול התכלת וירו במטחים קצרים');
          else if(mode==='combat'&&state.time<5&&!state.shots)msg=o.touch?L('החזיקו את כפתור התותח'):L('לחיצה רצופה או Enter לירי');
          else if(mode==='circuit'&&level===2&&state.time<5&&!j.heat)msg=o.touch?L('החזיקו את המבער מימין להאצה'):L('החזיקו W להפעלת המבער');
          else if(mode==='circuit'&&level&&state.time<5&&!state.missed)msg=L('טוסו דרך המרכז לבונוס דיוק');
          else if(state.time<7&&Math.abs(j.yaw)<.12)msg=o.touch?L('הקישו פעמיים למבט הצדה ושוב לחזרה'):L('כוונו בעכבר או בחצים');
          else if(mode==='combat'&&state.time>7&&!state.mission?.guns&&!state.missilesFired)msg=o.touch?L('החזיקו טיל לנעילה ושחררו לשיגור'):L('החזיקו רווח לנעילה ושחררו לשיגור');
          else if(mode==='circuit'&&state.time>6&&state.time<10&&!j.heat)msg=o.touch?L('החזיקו את המבער מימין להאצה'):L('החזיקו W להפעלת מבער');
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
      controls.dial.hidden=!state.warning?.dial||!!j.respawn||!!j.flareWait||!j.flareCount;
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
      controls.flare.classList.toggle('perfect',!!state.warning?.dial?.ok&&j.flareWait<=0&&j.flareCount>0);
      controls.flare.classList.toggle('ready',!!state.warning&&j.flareWait<=0&&j.flareCount>0);
      const eta=S.impactTime(state,solo);
      const flareText=state.warning?(!j.flareCount?L('אין נורים'):j.flareWait>0?L('טעינה')+' '+j.flareWait.toFixed(1):eta==null?L('נורים'):'≈ '+Math.max(.1,eta).toFixed(1)+'s'):'';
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
      if(phase==='settings'&&/^pref-(general|controls|sound|display)$/.test(k)){settings(k.slice(5));return;}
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
      if(phase==='campaign'&&/^arc(Next|Prev|Current)$/.test(k)){
        const start=(Math.floor(mission/6)+(k==='arcNext'?1:-1))*6;
        operationScreen(k==='arcCurrent'?unlockedMission():clamp(unlockedMission(),start,start+5));
        if(keyboard)$('[data-ak='+k+']')?.focus();return;
      }
      if(phase==='campaign'&&/^mission\d+$/.test(k)&&Number(k.slice(7))<=unlockedMission()){
        operationScreen(Number(k.slice(7)));if(keyboard)$('[data-ak='+k+']')?.focus();return;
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
        case 'flag':case 'team':if(solo){flagMenu=k==='flag';teamScreen();}break;
        case 'seats2':case 'seats3':case 'seats4':
          if(solo&&phase==='squad'&&flagMenu){flagSize=Number(k.slice(-1));teamScreen();if(keyboard)$('[data-ak='+k+']')?.focus();}break;
        case 'goTeam':if(solo&&phase==='squad'){format=flagMenu?'flag':'team';mode='combat';mission=-1;start();}break;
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
        case 'langHE':case 'langEN':
          storage.language=k==='langEN'?'en':'he';remember();language(storage.language);settings();break;
        case 'invert':storage.invert=!storage.invert;remember();settings();break;
        case 'calm':storage.calm=!o.calm;o.calm=reduced||storage.calm;remember();settings();break;
        case 'radio':storage.radio=storage.radio===false;remember();sound.prefs(storage);settings();
          if(storage.radio)sound.preview('radio');break;
        case 'confirmLeave':if(phase==='quit')panel('leaving',modal(L('לצאת מהקרב?'),
          '<p>'+(live.team?L('לא תוכלו לחזור לקרב הזה.'):L('היריב יקבל ניצחון.'))+'</p>',
          btn('return',L('ביטול'),'back','ak-launch')+btn('exit',L('יציאה'),'exit')));break;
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
          storage.sunset=storage.sunset===false;if(!state.mission)o.sunset=storage.sunset;remember();render();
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
          storage.audioBlocked=muted&&!sound.set(true);
          if(!muted)sound.set(false);
          muted=!muted||storage.audioBlocked;storage.audio=!muted;remember();
          if(!muted)sound.preview('fx');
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
            announce.textContent=L('הדפדפן לא אישר מעבר למסך מלא.');
          });break;
        case 'view':
          if(phase==='flight')focusGraceUntil=performance.now()+150;
          changeView();if(['paused','quit'].includes(phase))pauseMenu();break;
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
      const button=e.target.closest('[data-hold],[data-dial]');
      if(e.pointerType!=='mouse'&&!o.touch){o.touch=true;host.classList.add('ak-touch');}
      if(e.pointerType!=='mouse'&&!button&&!e.target.closest('.ak-leaders,.ak-goal-strip')&&phase==='flight'){
        taps.set(e.pointerId,{x,y,when:e.timeStamp});
      }
      if(button){
        const k=button.dataset.hold||button.dataset.dial;
        if(k==='flare')launchFlare();
        else manual.set(e.pointerId,k);
      }else if(e.pointerType==='mouse'){
        if(e.button===2)zooming=true;
        else if(e.button===0){filming=true;pointerMove(e);}
      }else if(x<w/2&&!stick){
        // Each left-side contact starts at neutral. Capture keeps that
        // finger in control even if it crosses the middle of the screen.
        stick={id:e.pointerId,x,y,r:clamp(Math.min(w,h)*.1,31,50)};
        o.cursor=null;
        o.input.x=o.input.y=0;
      }
      host.setPointerCapture(e.pointerId);
      flushControls();
    }
    function pointerMove(e) {
      if(playback||mapOpen)return;
      const [x,y]=position(e);
      const tap=taps.get(e.pointerId);
      if(tap&&Math.hypot(x-tap.x,y-tap.y)>tapSlop){taps.delete(e.pointerId);lastTap=null;}
      if(rotating&&rotating.id===e.pointerId){
        o.orbit=rotating.a-(x-rotating.x)/w*TAU;render();return;
      }
      if(!['flight','count'].includes(phase))return;
      if(stick&&stick.id===e.pointerId){
        if(taps.has(e.pointerId))return; // A tap with a little jitter isn't steering.
        const dx=x-stick.x,dy=y-stick.y,r=Math.max(stick.r,Math.hypot(dx,dy));
        // Leave room for small corrections on a phone. At the edge
        // of the stick a full turn still has the same authority.
        const travel=Math.min(1,Math.hypot(dx,dy)/stick.r);
        const response=level?(travel<.047?0:.54+.46*travel):1;
        // Change the response curve, keeping both the dead zone and full
        // deflection so every pilot retains the same turning authority.
        const factor=1+(sensitivity-1)*.48*(1-travel);
        o.input.x=dx/r*response*factor;o.input.y=(storage.invert?dy:-dy)/r*response*factor;
        return;
      }
      if(stick||e.pointerType!=='mouse'||e.target.closest('button')||manual.has(e.pointerId))return;
      if(held.has('KeyC')){
        o.orbit=(x/w-.5)*TAU;o.lookY=clamp((.5-y/h)*2.15,-1.12,1.12);o.cursor=null;
      } else {
        o.cursor=[x,y];
        const radius=Math.max(75,Math.min(w,h)*.40);
        let dx=x-w*.5,dy=y-cam.cy;
        const r=Math.max(radius,Math.hypot(dx,dy));
        const factor=1+(sensitivity-1)*.48*(1-clamp(Math.hypot(dx,dy)/r,0,1));
        o.input.x=Math.abs(dx)<7?0:factor*dx/r;
        o.input.y=Math.abs(dy)<7?0:factor*(storage.invert?dy:-dy)/r;
      }
    }
    function glance(direction){
      if(phase!=='flight'||state.u.respawn||state.interval||held.has('KeyC'))return;
      o.glance=o.glance?0:direction;
      sound.play('click');
    }
    function pointerUp(e){
      const tap=taps.get(e.pointerId);taps.delete(e.pointerId);
      if(e.type==='pointercancel')lastTap=null;
      if(tap&&e.type==='pointerup'&&phase==='flight'&&!playback&&!mapOpen&&e.timeStamp-tap.when<235){
        const [x,y]=position(e);
        if(Math.hypot(x-tap.x,y-tap.y)<=tapSlop){
          const direction=tap.x<w/2?-1:1;
          if(lastTap&&lastTap.direction===direction&&tap.when>=lastTap.when&&e.timeStamp-lastTap.when<335&&Math.hypot(x-lastTap.x,y-lastTap.y)<52){
            glance(direction);
            lastTap=null;
          }else lastTap={x,y,direction,when:e.timeStamp};
        }
      }
      if(rotating&&rotating.id===e.pointerId)rotating=null;
      const cancelled=e.type==='pointercancel'||
        (e.type==='lostpointercapture'&&manual.get(e.pointerId)==='lock');
      manual.delete(e.pointerId);
      if(stick&&stick.id===e.pointerId){
        stick=null;o.input.x=o.input.y=0;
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
        else if(panels.length)back();else settings();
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
      if(!live?.paired&&(k==='KeyQ'||k==='KeyE')){
        e.preventDefault();if(!e.repeat)glance(k==='KeyQ'?-1:1);return;
      }
      if((k==='Enter'||k==='Space')&&e.target.closest?.('button')){
        if(e.target.closest('[data-dial],[data-hold="flare"]')){
          e.preventDefault();
          if(!e.repeat&&phase==='flight'){launchFlare();flushControls();}
        }
        if(e.target.closest('[data-ak],[data-dial],[data-hold="flare"]'))return;
      }
      if(!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','KeyW','KeyS','KeyA','KeyD','Space','Enter','KeyF','KeyC','KeyV','Tab','KeyP','ShiftLeft','ShiftRight'].includes(k))return;
      e.preventDefault();if(e.repeat)return;
      if(k==='KeyP'){pause();return;}
      if(k.startsWith('Arrow')||k==='KeyC'){o.cursor=null;o.input.x=o.input.y=0;}
      if(k==='KeyC'){o.glance=0;live?.neutral();}
      if(k==='KeyV'&&!e.repeat)changeView();
      if(k==='KeyA'||k==='KeyD')o.input.roll=k==='KeyD'?1:-1;
      if(k==='KeyF'&&!e.repeat)launchFlare();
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
    function launchFlare(){
      if(!o.input.flare){o.input.dial=state.warning?.dial||null;o.input.flare=true;}
    }
    function flushControls(){
      if(live&&!document.hidden&&!playback&&!mapOpen&&(phase==='flight'||phase==='count'))live.input(input(),true);
    }
    function input() {
      const i=o.input;
      i.digital=!o.cursor&&!stick;
      if(i.digital) {
        i.x=Number(held.has('ArrowRight'))-Number(held.has('ArrowLeft'));
        i.y=(storage.invert?-1:1)*(Number(held.has('ArrowUp'))-Number(held.has('ArrowDown')));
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
        bank+=dt*(solo?S.timeScale(state):1);
        const i=input();
        while(bank>=S.STEP&&!state.ended) {
          S.tick(state,i);bank-=S.STEP;i.flare=false;i.roll=0;i.reward=0;
          sampleFlight();
          state.events.forEach(e=>sound.play(e.type,e.data));
        }
        o.t=state.time;
        const magnify=zooming||held.has('ShiftLeft')||held.has('ShiftRight');
        o.zoom=S.mix(o.zoom,magnify?1.62:state.u.boost?.91:1,Math.min(1,dt*7));
        if(state.ended){if(!playback){render();results();}return;}
        sound.engine(state,o);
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
        const messages={network:L('החיבור לזירה נקטע. אפשר לנסות לחזור דרך כרטיס החבר.'),
          closed:L('הזמן להצטרפות הסתיים או שהקרב נסגר. אפשר לשלוח הזמנה חדשה.'),
          limit:L('הזירה הגיעה למגבלת המשחקים. אפשר לשחק לבד או לשלוח אתגר בתורות.'),
          occupied:L('הקרב כבר פתוח בחלון אחר. אפשר להמשיך לשחק משם.'),
          removed:L('החיבור בין שני החשבונות כבר אינו פעיל.')};
        stage('lost',modal(L('הקרב נסגר'),'<p>'+messages[n.failed]+'</p>',btn('exit',L('חזרה לחברים'),'back')));
      }else if(n.phase==='joining'||n.phase==='arrival'){
        const arrived=n.phase==='arrival';
        stage('joining',modal(arrived?L('ממתינים ל')+opponent:L('מתחברים לזירה'),
          '<p>'+(arrived?L('ברגע ששניכם תהיו כאן תוכלו לבחור מטוסים.'):L('בודקים את ההזמנה ופותחים חדר פרטי לשניכם.'))+'</p>',
          btn('exit',L('ביטול'),'exit')));
      }else if(lost){
        resetKeys();sound.level(false);
        stage('lost',modal(L('ממתינים לחיבור'),'<p>'+(n.connected?L('החיבור של היריב נותק. המשחק בהמתנה לעוד')+' '+n.left+' '+L('שניות.'):
          L('מנסים להתחבר שוב. אם החיבור יחזור בזמן, הקרב ימשיך מאותה נקודה.'))+'</p>',
          btn('exit',L('יציאה'),'exit')));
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
          const headline=state.winner===-1?L('תיקו'):state.win?L('ניצחת בקרב'):L('היריב ניצח');
          const reason=state.reason==='left'?(state.win?L('היריב פרש'):L('פרשת מהקרב')):state.reason==='offline'?L('היריב התנתק'):
            state.reason==='time'?L('הזמן הסתיים'):L('דו־קרב חי');
          const message=n.otherGone?L('היריב יצא מהזירה'):n.lastRound?L('לסיבוב נוסף שלחו הזמנה חדשה.'):n.asked?L('מחכים לאישור היריב'):n.invited?L('היריב מציע קרב חוזר'):L('מוכנים לקרב חוזר?');
          const fresh=phase!=='result',award=payout();
          stage('result',modal(headline,
            '<div class="ak-duel-score"><div><strong>'+state.u.kills+'</strong>'+L('אני')+'</div><span>VS</span>'+
              '<div><strong>'+state.enemies[0].kills+'</strong>'+opponent+'</div></div>'+receipt(award)+'<p role="status">'+message+'</p>',
            (n.otherGone||n.lastRound?'':btn('again',n.asked?L('ביטול הבקשה'):n.invited?L('אישור קרב חוזר'):L('סיבוב נוסף'),n.asked?'exit':'again',n.asked?'':'ak-launch'))+
            (live.paired?'':replayAction())+btn('exit',live?.local?L('בחירת מטוס'):L('חזרה לחברים'),'back','ak-link'),reason));
          celebration(state.win,state.winner===-1,award,fresh);
          announce.textContent=headline;
        }else if(!netKey||phase!=='quit'&&!panels.some(v=>v.phase==='quit')){
          if(!['count','flight'].includes(phase)){
            resetKeys();o.cockpit=storage.cockpit===true;playfield(n.phase);sizeWorld();
          }else if(n.phase==='flight'&&phase==='count'){
            phase='flight';host.dataset.phase=phase;controls.count.hidden=true;sound.play('go');
          }
          announce.textContent=L('דו־קרב חי. הראשון לשלוש הפלות מנצח.');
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
        if(order)order.textContent=L('המוביל בחר מבנה')+' '+L(S.formations[state.formation]);
        for(const el of $('.ak-map-full').querySelectorAll('[data-ak^=wing]'))el.setAttribute('aria-pressed',String(el.dataset.ak==='wing'+state.formation));
      }
      sampleFlight();
      countdown=Math.max(1,net.left);
      o.t=state.time;
      const magnify=zooming||held.has('ShiftLeft')||held.has('ShiftRight');
      o.zoom=S.mix(o.zoom,magnify?1.62:state.u.boost?.91:1,Math.min(1,dt*7));
      sound.engine(state,o);display();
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
      if(!solo||!args.onFriends||social||!['hangar','paused','result'].includes(phase))return;
      const before=phase,focus=page.activeElement;
      const box=social=page.createElement('dialog');
      box.className='ak-social';box.dir=host.dir;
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
      if(closed||!solo||!args.onFriends||parked||!['flight','count','hangar','paused','result'].includes(phase))return false;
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
    bind(host,'input',e=>{
      const channel=e.target.dataset.mix;
      if(phase!=='settings'||!['voice','fx'].includes(channel))return;
      storage[channel]=clamp(e.target.valueAsNumber,0,100);
      e.target.nextElementSibling.textContent=storage[channel]+'%';
      sound.prefs(storage);remember();
    });
    bind(host,'change',e=>{
      if(e.target.dataset.mix)sound.preview(e.target.dataset.mix==='voice'?'radio':'fx');
    });
    bind(host,'click',e=>{
      const target=e.target.closest('[data-ak]');if(!target)return;
      action(target.dataset.ak,target);
    });
    bind(host,'contextmenu',e=>e.preventDefault());
    bind(host,'pointerdown',pointerDown);
    bind(host,'pointermove',pointerMove);
    for(const event of ['pointerup','pointercancel','lostpointercapture'])bind(host,event,pointerUp);
    bind(host,'pointerleave',e=>{if(e.pointerType==='mouse'&&!stick&&!filming){o.cursor=null; o.input.x=o.input.y=0;}});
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
      hint.type='button';hint.className='ak-phone-hint';hint.dir=host.dir;hint.dataset.side=String(side);
      hint.innerHTML='<svg viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">'+
        '<path d="M12 53A50 50 0 0 1 57 10m-8-6 9 6-8 8M108 67a50 50 0 0 1-45 43m8 6-9-6 8-8" stroke="#ffc571"/>'+
        '<g class="ak-phone-body"><rect x="39" y="21" width="42" height="78" rx="7" fill="#0b1923"/><path d="M54 91h12M57 28h6"/></g></g></svg>'+
        '<strong>'+L('סובבו את הטלפון לרוחב')+'</strong><small>'+L('הקישו לדילוג')+'</small>';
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
  root.Shahak={mount,icon};
})(window);
