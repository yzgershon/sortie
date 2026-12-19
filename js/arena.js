/* Sortie app boundary. The flight scene loads only when someone chooses
   to fly. All its code comes from the versioned, same-origin offline shell. */
(function(root){
  'use strict';
  let pending=null,current=null;
  const renderer=['airframes.js','operations.js','world.js','language.js','cockpit.js','hud.js','radio.js','audio.js','duel-screen.js','frames.js','team.js','game.js'];
  function load() {
    if(pending)return pending;
    function attach(path) {
      return new Promise((resolve,reject)=>{
        const css=path.endsWith('.css');
        const el=document.createElement(css?'link':'script');
        if(css){el.rel='stylesheet';el.href='arcade/'+path;}
        else {el.async=false;el.src='arcade/'+path;}
        el.onload=resolve;
        el.onerror=()=>{el.remove();reject(Error('ARENA_UNAVAILABLE'));};
        document.head.appendChild(el);
      });
    }
    pending=Promise.all(['style.css','sim.js',...renderer].map(attach))
      .catch(err=>{pending=null;throw err;});
    return pending;
  }
  // The in-game picker is the only place where another player can join
  // an existing game surface. Keep the editor and update guards active.
  function canStartMatch(){return !current||current.canMatch();}
  function open(options={}) {
    if(current){
      if((options.opponent||options.live)&&current.canMatch())current.match(options);
      return;
    }
    const el=document.createElement('dialog');
    el.className='shahak-shell';
    const prefersEnglish=()=>{
      try{return JSON.parse(localStorage.getItem('sortie:shahak:v1')||'{}').language==='en';}catch{return false;}
    };
    const english=prefersEnglish();
    el.setAttribute('aria-label',english?'Shahak':T.arena);
    el.innerHTML='<div class="shahak-loading" tabindex="-1" role="status"></div>';
    let mount=el.firstElementChild;
    mount.lang=english?'en':'he';mount.dir=english?'ltr':'rtl';
    mount.textContent=english?'Loading Shahak…':T.arenaLoading;
    document.body.appendChild(el);
    let closed=false,run,aborted=false,swap=false,timer;
    const leave=(submitted=false)=>{
      if(closed||swap)return;
      clearTimeout(timer);closed=true;current=null;
      options.live?.leave();
      if(el.open)el.close();
      el.remove();
      if(!aborted)options.onExit?.(submitted);
      root.dispatchEvent(new CustomEvent('sortie:editor-closed'));
    };
    current={
      canMatch:()=>!closed&&!!run?.canMatch(),
      match:opts=>run.match(opts),
      incoming:()=>!closed&&!!run?.incoming(),
      close:()=>{aborted=true;if(run)run.close(false,true);else leave();}
    };
    el.addEventListener('cancel',e=>{e.preventDefault();if(run)run.escape();else leave();});
    el.addEventListener('close',()=>{if(!closed)current?.close();});
    el.showModal();
    function solo(){
      if(closed)return;
      mount=document.createElement('div');mount.tabIndex=-1;
      el.replaceChildren(mount);
      const teamTicket=(key,signal)=>{
        const service=root.Cloud.friends();
        if(!service.teamTicket)throw Error('SYNC_REQUIRED');
        return service.teamTicket(key,signal);
      };
      run=root.Shahak.mount(mount,{...options,teamTicket,onExit:leave,onPair:options.opponent||options.live?null:split});
    }
    function split(){
      if(closed||!run)return;
      // Stay in the same modal while exchanging renderers. The PWA updater
      // must never see an idle app between the menu and the local match.
      swap=true;
      try{run.close();}finally{swap=false;run=null;}
      const frame=document.createElement('iframe');
      frame.title=prefersEnglish()?'Shahak · Shared keyboard':'שחק · שניים על מקלדת אחת';
      frame.className='shahak-split';
      frame.allow='fullscreen';
      frame.onload=()=>{
        if(closed||!frame.isConnected)return;
        clearTimeout(timer);
        const doc=frame.contentDocument;
        if(!doc?.body?.dataset.shared)return unavailable(Error('SPLIT_UNAVAILABLE'));
        doc.getElementById('back').onclick=()=>{if(!closed&&frame.isConnected)solo();};
        frame.focus();
      };
      frame.srcdoc='<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8">'+
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'+
        '<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'; form-action \'none\'">'+
        '<title>'+frame.title+'</title></head><body>'+
        ['shared.js',...renderer].map(n=>'<script src="arcade/'+n+'"></script>').join('')+'</body></html>';
      timer=setTimeout(()=>unavailable(Error('SPLIT_TIMEOUT')),25000);
      el.replaceChildren(frame);
    }
    function unavailable(error){
      if(closed)return;
      console.error('Arcade failed to start',error);
      mount.className='shahak-loading';mount.textContent=prefersEnglish()?'Shahak couldn’t load. Check your connection and try again.':T.arenaError;el.replaceChildren(mount);
      const button=document.createElement('button');
      button.className='btn btn--glass';button.textContent=prefersEnglish()?'Close':T.friendClose;button.onclick=()=>leave();
      mount.appendChild(button);button.focus();
    }
    load().then(solo).catch(unavailable);
  }
  root.Arena={open,canStartMatch,prepareInvite:()=>!current||current.canMatch()||current.incoming(),close:()=>current?.close(),active:()=>!!current};
})(window);
