/* The journal is always recomputed from this signed-in pilot's local
   records. Game activity is an independent private counter per installation.
   Replaying offline deltas or receiving an older snapshot can never add the
   same XP twice, roll back a counter or overwrite another device. */
(function(g){
  'use strict';
  const C=g.WingCareer, {steps,names,info,patch,clean}=C;
  const deviceKey='sortie:shahak:installation',prefix='sortie:shahak:career:';
  let who='',device='',stop=null,service=null,source=()=>({}),persisted=true;
  let counts={},kit={},lastPosted=0,retryTimer=0,retryMs=3500;
  const valid=id=>/^[a-f0-9]{32}$/.test(id);
  const games=()=>Object.values(counts).reduce((sum,v)=>sum+clean(v),0);
  const xp=()=>Math.min(100000000,C.journal(source())+games());
  function scope(){
    return g.Cloud?.careerOwner ? g.Cloud.careerOwner() : 'local';
  }
  function disconnect(){
    if(stop)stop();
    service=stop=null;lastPosted=0;
    if(retryTimer)clearTimeout(retryTimer);
    retryTimer=0;retryMs=3500;
  }
  function read(key){
    try{return JSON.parse(localStorage.getItem(key)||'{}')||{};}catch(_){return {};}
  }
  function merge(map){
    let changed=false;
    for(const [k,v] of Object.entries(map||{})){
      if(valid(k)&&clean(v)>(counts[k]||0)){counts[k]=v;changed=true;}
    }
    return changed;
  }
  function save(){
    if(!who)return;
    try{
      merge(read(prefix+who));
      localStorage.setItem(prefix+who,JSON.stringify(counts));persisted=true;
    }catch(_){persisted=false;}
  }
  function identify(){
    const id=scope();
    if(id===who&&device)return;
    disconnect();who=id;counts={};kit={};persisted=true;
    if(!device){
      try{device=localStorage.getItem(deviceKey);}catch(_){}
      if(!valid(device)){
        device=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
        try{localStorage.setItem(deviceKey,device);}catch(_){}
      }
    }
    if(who){merge(read(prefix+who));kit=read(prefix+who+':kit');}
  }
  function changed(){
    g.dispatchEvent(new CustomEvent('sortie:rank-change'));
  }
  function publish(){
    const api=service,value=counts[device]||0;
    if(!api||value<=lastPosted||who!==api.uid||scope()!==who)return;
    lastPosted=value;
    api.postProgress(device,value).then(()=>{
      if(api===service&&lastPosted===value)retryMs=3500;
    }).catch(()=>{
      if(api!==service||lastPosted!==value)return;
      lastPosted=0;
      // A short outage may never trigger a connectivity event. Retry
      // the latest local total, never replay the original award.
      if(retryTimer||g.navigator?.onLine===false)return;
      retryTimer=setTimeout(()=>{retryTimer=0;publish();},retryMs);
      retryMs=Math.min(120000,retryMs*2);
    });
  }
  function sync(){
    identify();
    let api;
    try{api=g.Cloud.friends();}catch(_){return;}
    if(!api?.watchProgress||api.uid!==who)return;
    if(service?.uid===who){publish();return;}
    disconnect();service=api;
    stop=api.watchProgress(map=>{
      if(service!==api||scope()!==who)return;
      if(merge(map)){save();changed();}
      if(map[device]>=counts[device])lastPosted=map[device];
      publish();
    },()=>{if(service===api)disconnect();});
    publish();
  }
  function pilot(){
    identify();
    const owner=who;
    return {
      xp(){return owner===scope()&&owner===who?xp():0;},
      equipment(){return owner===who?{...kit}:{};},
      operations(){
        return owner&&owner===who&&owner===scope()?read(prefix+owner+':ops'):{};
      },
      saveOperations(config){
        if(!owner||owner!==who||scope()!==owner)return false;
        try{
          const latest=read(prefix+owner+':ops');
          const stars=config.stars.map((n,i)=>Math.max(n,Math.min(3,clean(latest.stars?.[i]))));
          localStorage.setItem(prefix+owner+':ops',JSON.stringify({...config,stars}));
          return true;
        }catch(_){return false;}
      },
      equip(plane,paint){
        if(!owner||owner!==who||scope()!==owner)return;
        kit={plane,paint};
        try{localStorage.setItem(prefix+who+':kit',JSON.stringify(kit));}catch(_){}
      },
      award(amount){
        if(owner!==scope()||owner!==who||!clean(amount)||amount>750)return null;
        if(owner)merge(read(prefix+owner));
        const before=xp();
        counts[device]=clean((counts[device]||0)+amount);
        save();publish();changed();
        return {before,after:xp(),amount,persisted:!!owner&&persisted};
      }
    };
  }
  function totals(fn){source=fn;}
  function current(){
    identify();return xp();
  }
  const friendXP=c=>steps[c.rank]??C.journal(c);
  function formation() {
    const d=Visuals.jetPath('f15');
    return '<svg viewBox="0 0 70 32" class="wing-formation" aria-hidden="true">'+
      '<path fill="currentColor" d="'+d+'" transform="translate(25 0) scale(.20)"/>'+
      [0,1].map(i=>'<path fill="currentColor" d="'+d+'" transform="translate('+(i?49:6)+' 14) scale(.15)"/>').join('')+
      '<path d="M34 21v10m2-10v10M13.5 30v2m43-2v2" stroke="currentColor" opacity=".55"/></svg>';
  }
  function nextText(total){
    const p=info(total);
    return p.to?T.patchNext(p.next,(p.to-p.xp).toLocaleString('en-US')):T.patchComplete;
  }
  function explain(total,show){
    const p=info(total);
    const body='<div class="wing-explain">'+patch(total)+'<strong dir="ltr">'+p.name+'</strong>'+
      '<bdi dir="ltr">'+p.xp.toLocaleString('en-US')+' XP</bdi><span>'+nextText(total)+'</span>'+
      '<span>יומן '+C.journal(source()).toLocaleString('en-US')+' · שחק '+games().toLocaleString('en-US')+'</span></div>'+
      '<ol class="wing-steps">'+steps.map((v,i)=>'<li'+(i===p.index?' aria-current="step"':'')+'>'+patch(v)+
      '<span dir="ltr">'+names[i]+'</span><span dir="ltr">'+v.toLocaleString('en-US')+' XP</span>'+
      (i<=p.index?icon('check'):icon('lock'))+'</li>').join('')+'</ol>';
    show({title:T.patchTitle,text:T.patchHint,body,actions:[{label:T.friendClose,cls:'btn--glass'}]});
  }
  g.addEventListener('online',publish);
  g.addEventListener('storage',e=>{if(who&&e.key===prefix+who&&scope()===who&&merge(read(e.key)))changed();});
  g.addEventListener('sortie:session-ended',disconnect);
  g.Insignia={info,patch,formation,nextText,explain,current,pilot,friendXP,totals,sync,disconnect};
})(window);
