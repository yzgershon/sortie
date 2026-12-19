'use strict';
// One shared keyboard. Both displays have independent viewports
// and controls. Run the real Room engine once in the parent event loop.
const {Room}=require('./room.cjs');
// This document contains the fixed, offline two-seat controls only.
const lang=window.WingLanguage;
try{lang.use(JSON.parse(localStorage.getItem('sortie:shahak:v1')||'{}').language);}catch{}
if(lang.english){
  document.documentElement.lang='en';document.documentElement.dir='ltr';
  document.title='Shahak · Shared keyboard';
  for(const pane of document.querySelectorAll('.mast,nav,article,dialog')){
    const walk=document.createTreeWalker(pane,NodeFilter.SHOW_TEXT);
    while(walk.nextNode()){
      const text=walk.currentNode,tag=text.nodeValue.trim();
      if(tag)text.nodeValue=text.nodeValue.replace(tag,lang.t(tag));
    }
  }
  for(const el of document.querySelectorAll('button,iframe')){
    for(const attr of ['title','aria-label'])if(el.hasAttribute(attr))el.setAttribute(attr,lang.t(el.getAttribute(attr)));
  }
}
const seats=[0,1],names=Array.from(document.querySelectorAll('article strong'),el=>el.textContent.trim()),hosts=[];
function dispatch(i,code,down){
  const host=hosts[i];
  if(!host||!['count','flight'].includes(host.dataset.phase))return;
  host.dispatchEvent(new host.ownerDocument.defaultView.KeyboardEvent(down?'keydown':'keyup',{bubbles:true,cancelable:true,code}));
}
function start(frames,update,key){
  const scene=[null,null],views=[null,null];
  const now=()=>performance.now();
  const room=new Room((id,m)=>{
    if(m.type==='state'){
      if(m.id!==views[id]?.id)scene[id]=null;
      views[id]=m;update(id,m);
    }else if(m.type==='frame'){
      if(!scene[id])scene[id]=DuelScreen.create(id,names[1-id]);
      scene[id].push(m);
    }
  },{timedFlares:true});
  function choose(){
    room.begin(now());room.until=0;
    room.publish(now());
  }
  function controller(id){
    const command=(type,data)=>room.handle(id,{type,id:room.id,...data},now());
    return {local:true,paired:true,seat:id,keys:DuelControls.help(id),
      get status(){
        const s=views[id];
        return {...s,connected:true,...DuelControls.view(s,id),over:s.phase==='result'};
      },
      ready:(plane,outfit)=>command('ready',{plane:plane>2?(plane===6?0:1):plane,outfit}),again:()=>command('again'),
      sample:(dt,play)=>scene[id]?.sample(dt,play),
      input(i){
        room.capture(id,DuelControls.pad(i),now(),i.dial);
        i.flare=false;i.roll=0;
      },
      neutral(){room.neutralize(id);},
      exit(){
        if(['count','flight'].includes(room.phase)){
          room.finish(now(),'left',1-id);room.publish(now());
        }else choose();
      }
    };
  }
  async function mount(){
    const html=document.getElementById('flight-pane').innerHTML;
    await Promise.all(frames.map((frame,id)=>new Promise(resolve=>{
      frame.onload=()=>{
        const doc=frame.contentDocument;
        if(!doc?.querySelector('main'))return;
        hosts[id]=doc.querySelector('main');
        frame.contentWindow.addEventListener('keydown',key,true);
        frame.contentWindow.addEventListener('keyup',key,true);
        resolve();
      };
      frame.srcdoc=html;
    })));
    for(const id of seats)room.attach(id,now());
    choose();
    for(const id of seats)Shahak.mount(hosts[id],{standalone:true,opponent:names[1-id],live:controller(id)});
    // Collect both inputs from the same animation frame before advancing.
    // This keeps the two perspectives in sync even on slower GPUs.
    function step(){
      const time=now();
      if(room.phase==='hangar'||room.phase==='result')room.until=0;
      room.advance(time);
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  mount().catch(e=>{document.getElementById('hint').textContent=lang.t('לא ניתן לפתוח את הזירה במכשיר הזה.');console.error(e);});
}
function cancel(id) {
  const host=hosts[id];
  if(host)host.dispatchEvent(new host.ownerDocument.defaultView.Event('shahak:cancel-input'));
}
window.DuelLocal={start,dispatch,cancel};
