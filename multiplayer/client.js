// Local, synthetic two-seat adapter. Never requested by index.html or the SW.
// All messages describe the game. No credential, name or log is serialized.
(function(g){
  'use strict';
  if(location.hostname!=='127.0.0.1'||!document.currentScript?.dataset.deck)return;
  const seat=Number(document.currentScript.dataset.seat),other=1-seat;
  const deck=document.currentScript.dataset.deck,paired=parent!==g;
  const query=new URL(location.href).searchParams;
  const table=paired&&/^[a-f0-9]{24}$/.test(query.get('table'))?query.get('table'):'main';
  if(paired&&table==='main')return;
  const names=['נועם','דניאל'],peer={id:'pilot-'+other,token:'practice',name:names[other],
    tenths:other?826:764,briefs:other?72:66,best:other?2920:2680};
  const roomUrl='ws://'+location.host+'/duel/'+table;
  const channel=packet=>{if(paired)parent.postMessage(packet,deck);};
  let connected=false,occupied=false,active=true,booted=false,seq=0,retry=0,timer,ws;
  let state={phase:'idle',online:[false,false],id:''},recent=null,renderer=null;
  let activePad=null,lastSample=-Infinity;
  let lastInput='',lastSend=-Infinity,suppressed='',ticket,observer,playing=false;
  const incoming=()=>connected&&state.phase==='offer'&&state.from===other;
  const engaged=()=>['hangar','count','flight','result'].includes(state.phase)&&!state.closed?.[seat];
  const send=msg=>{
    if(!connected||ws?.readyState!==1)return false;
    ws.send(JSON.stringify(msg));return true;
  };
  function inform(){
    const phase=!connected?'offline':state.phase;
    playing=connected&&['count','flight'].includes(phase)&&!state.waiting;
    if(!playing)activePad=null;
    channel({type:'stage',phase,waiting:state.waiting,from:state.from,ready:state.ready,closed:state.closed});
    if(booted)Friends.liveChanged();
  }
  function command(type,values={}){
    return send({type,id:state.id,...values});
  }
  // A GPU stall can skip several animation frames. Renew only held
  // controls for a short window, never the single-use roll or flares.
  // An abandoned tab must still drop its lock without launching.
  setInterval(()=>{
    if(!activePad||!active||!playing||document.hidden)return;
    const now=performance.now();
    if(now-lastSample>900){activePad=null;return;}
    if(now-lastSend>=80&&command('controls',{seq:++seq,input:activePad}))lastSend=now;
  },90);
  function practice(values){
    return new Promise((resolve,reject)=>{
      if(ticket||!send({type:'practice',...values})){reject(Error('SYNC_REQUIRED'));return;}
      const finish=ok=>{clearTimeout(delay);ticket=null;if(ok)resolve();else reject(Error('STALE_MATCH'));};
      const delay=setTimeout(()=>finish(false),5000);
      ticket=finish;
    });
  }
  Cloud.friends=()=>({
    uid:'pilot-'+seat,refresh:async()=>true,
    list:async()=>({name:names[seat],pending:[],friends:[peer]}),
    challenge:async(id,token,seed,score,mode)=>practice({action:'send',seed,score,mode}),
    respond:async(id,token,seed,score)=>practice({action:'reply',seed,score}),
    watchIncoming:fn=>{observer=fn;notifyPractice();return ()=>{observer=null;};}
  });
  function notifyPractice(){
    const r=peer.round;
    observer?.(r&&!r.mine&&r.answer===-1?[r.expires]:[],JSON.stringify(r||null));
  }
  function card(id,button){
    if(id!==peer.id)return;
    const on=connected&&state.online[other];
    const pending=state.phase==='offer';
    const notices={declined:'ההזמנה נדחתה',cancelled:'ההזמנה בוטלה',timeout:'זמן ההזמנה הסתיים',offline:'החיבור נותק'};
    let title='דו־קרב חי',desc='הראשון ל־3 הפלות או המוביל אחרי 90 שניות מנצח.',cta='',label;
    if(!connected){
      title=occupied?'חלון משחק נוסף פתוח':'מתחברים לזירה…';
      desc=occupied?'סגרו את החלון השני וחזרו לכאן.':'החיבור מתחדש אוטומטית.';
    }else if(!on){
      title='ממתינים לחיבור של '+peer.name;
      desc=paired?'שני המסכים צריכים להיות מחוברים.':'פתחו גם את מסך הטייס השני כדי לטוס ביחד.';
    }else if(pending){
      label=title=incoming()?peer.name+' מזמין אותך לדו־קרב':'מחכים לאישור של '+peer.name;
      desc='ההזמנה תקפה לדקה אחת.';
      cta=(incoming()?button('acceptLive','קבלת ההזמנה','check','lit'):'')+
        button('leaveLive',incoming()?'דחייה':'ביטול ההזמנה','x','glass');
    }else if(state.phase==='idle'){
      label='מחובר עכשיו · הזמנה לקרב';
      if(notices[state.notice])desc=notices[state.notice]+'. אפשר להזמין שוב.';
      cta=button('inviteLive','הזמנה לדו־קרב חי','fighter','lit');
    }else if(engaged()){
      title='הקרב פתוח';cta=button('joinLive','חזרה לזירה','fighter','lit');
    }else{title='ממתינים ליציאה של '+peer.name;desc='כשהמסך השני ייסגר תוכלו להזמין שוב.';}
    const html='<section class="duel-invite'+(on?' on':'')+'"><header><strong>'+title+
      '</strong><span dir="ltr">1 × 1</span></header><p>'+desc+'</p>'+
      (cta?'<div>'+cta+'</div>':'')+'</section>';
    return {html,label,incoming:incoming(),actions:{
      inviteLive:()=>command('offer'),acceptLive:()=>command('accept'),leaveLive:()=>command('leave'),joinLive:open
    }};
  }
  const live={
    paired,seat,
    keys:DuelControls.help(seat),
    get status(){return {...state,connected,occupied,...DuelControls.view(state,seat),over:recent?.ended};},
    ready:(plane,outfit)=>command('ready',{plane:plane>2?(plane===6?0:1):plane,outfit}),again:()=>command('again'),
    neutral(){activePad=null;command('neutral');lastInput='';},
    leave(){
      if(!engaged())return;
      activePad=null;suppressed=state.id;command('leave');
    },
    input(i,immediate=false){
      if(!connected||state.waiting||!playing||document.hidden||state.id===suppressed)return;
      const now=lastSample=performance.now();
      const pad=DuelControls.pad(i);
      const key=JSON.stringify(pad);
      const repeat=lastInput===key;
      if(!i.roll&&!i.flare&&now-lastSend<(repeat?100:immediate?0:22))return;
      if(command('controls',{seq:++seq,input:pad})){
        lastSend=now;lastInput=key;
        activePad=pad.x||pad.y||pad.fire||pad.lock||pad.brake||pad.boost?{...pad,flare:false,roll:0}:null;
        i.flare=false;i.roll=0;
      }
    },
    sample(dt,play){
      if(!recent||recent.id!==state.id)return null;
      if(!renderer){renderer=DuelScreen.create(seat,peer.name);renderer.push(recent);}
      return renderer.sample(dt,play);
    }
  };
  function open(){
    if(booted&&engaged()&&suppressed!==state.id&&Arena.canStartMatch()){
      Arena.open({opponent:peer.name,live,onExit:()=>Friends.liveChanged()});
    }
  }
  function message(m){
    if(m.type==='state'){
      const key=s=>[s.id,s.online,s.phase,s.from,s.waiting,s.closed,s.notice].join('|');
      const changed=!connected||key(m)!==key(state);
      if(m.id!==state.id){
        renderer=null;recent=null;activePad=null;lastInput='';lastSend=-Infinity;
        if(m.id!==suppressed)suppressed='';
      }
      state=m;connected=true;retry=0;occupied=false;
      if(suppressed===state.id&&engaged())command('leave');
      if(changed)inform();
      else channel({type:'stage',phase:state.phase,waiting:state.waiting,from:state.from,ready:state.ready,closed:state.closed});
      open();
    }else if(m.type==='frame'&&m.id===state.id){
      recent=m;renderer?.push(m);
    }else if(m.type==='practice'){
      peer.round=m.round;peer.best=m.best;notifyPractice();
    }else if(m.type==='practice-reply')ticket?.(m.ok);
  }
  function connect(){
    if(!active||ws&&ws.readyState<2)return;
    const socket=ws=new WebSocket(roomUrl);
    socket.onmessage=e=>{if(ws===socket)message(JSON.parse(e.data));};
    socket.onclose=e=>{
      if(ws!==socket)return;
      connected=false;occupied=e.code===4009;ticket?.(false);inform();
      if(active)timer=setTimeout(connect,occupied?3000:Math.min(3000,275*2**Math.min(retry++,4)));
    };
  }
  g.LiveDuel={card,incoming};
  g.addEventListener('pagehide',()=>{active=false;clearTimeout(timer);ws?.close();});
  g.addEventListener('pageshow',()=>{active=true;connect();});
  // The local page has no identity, external network, camera or service
  // worker. Seed preferences only on a fresh loopback origin.
  const init=Store.init;
  Store.init=async function(){
    await init.call(Store);
    Store.set('releaseSeen','v38');
    if(!Store.coursePicked()){
      Store.setCourse('mitkadem');Store.set('pilotProfile',{name:names[seat]});
      Store.set('installDismissed',true);Store.set('startDismissed',true);
      Store.set('theme','dark');
    }
  };
  function whenReady(){
    const button=document.querySelector('[data-topact=friends]');
    if(!button||document.querySelector('#app').hidden)return;
    booted=true;
    button.click();
    const display=()=>{
      const pilot=document.querySelector('[data-friend=pilot0]');
      if(!pilot)return false;
      pilot.click();open();
      return true;
    };
    // The friend service can finish after a server refresh. Do not assume
    // the list is available one microtask after opening its sheet.
    queueMicrotask(()=>{
      if(display())return;
      const listReady=new MutationObserver(()=>{
        if(display()||!document.querySelector('#sheet')?.open)listReady.disconnect();
      });
      listReady.observe(document.querySelector('#sheet'),{childList:true,subtree:true});
    });
    Friends.badge();
  }
  const boot=new MutationObserver(()=>{if(!booted)whenReady();if(booted)boot.disconnect();});
  boot.observe(document.documentElement,{childList:true,subtree:true});
  connect();
  if(!paired)return;
  const shared=code=>DuelControls.seatFor(code)!==-1;
  const relay=e=>{
    if(!playing||!e.isTrusted||e.metaKey||e.altKey||e.ctrlKey||!shared(e.code))return;
    if(!document.querySelector('.ak[data-phase=flight],.ak[data-phase=count]'))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat)channel({type:'key',down:e.type==='keydown',code:e.code});
  };
  g.addEventListener('keydown',relay,true);g.addEventListener('keyup',relay,true);
  g.addEventListener('message',e=>{
    if(e.origin!==deck||e.source!==parent||!playing)return;
    const m=e.data,el=document.querySelector('.ak');
    if(m?.type==='cancel'){el?.dispatchEvent(new Event('shahak:cancel-input'));return;}
    if(m?.type!=='pilot'||!el||!shared(m.code))return;
    el.dispatchEvent(new KeyboardEvent(m.down?'keydown':'keyup',{bubbles:true,cancelable:true,code:m.code}));
  });
})(window);
