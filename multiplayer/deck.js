// Two isolated browser origins, one shared keyboard. Only game keys cross
// these frames. Both the sender and the recipient check the exact origin.
(function(){
  'use strict';
  const frames=[...document.querySelectorAll('iframe')];
  const buttons=[...document.querySelectorAll('[data-swap]')];
  const dialog=document.querySelector('dialog');
  const hint=document.getElementById('hint');
  const stages=[{},{}];
  // A reload should reconnect both seats to the same in-flight match.
  // A separately opened deck gets its own pair and never steals controls.
  const {bindings,seatFor}=DuelControls,local=window.DuelLocal;
  const translate=window.WingLanguage?.t||(value=>value);
  let table;
  if(!local){
    table=Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
    try{
      const old=sessionStorage.getItem('duel-table');
      if(performance.getEntriesByType('navigation')[0]?.type==='reload'&&/^[a-f0-9]{24}$/.test(old))table=old;
      sessionStorage.setItem('duel-table',table);
    }catch(_){ /* Storage is optional for a single match. */ }
  }
  function activate(index){
    for(const [id,b] of buttons.entries()){
      b.setAttribute('aria-pressed',String(index===id));
      frames[id].parentElement.classList.toggle('visible',index===id);
    }
  }
  function setHints(){
    const [a,b]=stages;
    let text='מחברים שני טייסים…';
    if(a.waiting||b.waiting)text='ממתינים לחיבור מחדש. השעון עצר.';
    else if(a.phase==='idle'&&b.phase==='idle')text='שלחו הזמנה במסך אחד ואשרו במסך השני.';
    else if(a.phase==='offer')text='אשרו את ההזמנה במסך של '+(a.from?'נועם':'דניאל')+'.';
    else if(a.phase==='hangar')text='בחרו מטוס ולחצו על ״מוכן לקרב״ בשני המסכים.';
    else if(a.phase==='count'||a.phase==='flight')text='הראשון ל־3 הפלות או המוביל בתום 90 שניות מנצח.';
    else if(a.phase==='result')text=a.closed?.some(Boolean)?'צאו מהזירה בשני המסכים כדי לחזור לחברים.':'לקרב חוזר לחצו על ״סיבוב נוסף״ בשני המסכים.';
    text=translate(text);
    if(hint.textContent!==text)hint.textContent=text;
    buttons.forEach((el,index)=>{
      const s=stages[index];
      el.classList.toggle('attention',s.phase==='offer'&&s.from!==index||
        s.phase==='hangar'&&s.ready?.[index]==null&&s.ready?.[1-index]!=null);
    });
  }
  const held=new Set();
  function route(code,down){
    if(dialog.open)return;
    const id=seatFor(code);
    if(id<0||!['count','flight'].includes(stages[id].phase))return;
    if(held.has(code)===down)return true;
    if(down)held.add(code);else held.delete(code);
    if(local)local.dispatch(id,bindings[id][code],down);
    else frames[id].contentWindow.postMessage({type:'pilot',down,code:bindings[id][code]},frames[id].dataset.origin);
    return true;
  }
  function clear(){
    // A normal keyup can launch a missile. Losing focus or opening a
    // dialog must explicitly cancel the affected controls instead.
    const seats=new Set(Array.from(held,seatFor));
    held.clear();
    for(const id of seats){
      if(local)local.cancel(id);
      else frames[id].contentWindow.postMessage({type:'cancel'},frames[id].dataset.origin);
    }
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
  window.addEventListener('blur',clear);
  window.addEventListener('message',e=>{
    const i=frames.findIndex(f=>f.contentWindow===e.source&&f.dataset.origin===e.origin);
    if(i<0)return;
    const data=e.data;
    if(data?.type==='stage'){
      if(data.waiting||!['count','flight'].includes(data.phase))held.clear();
      stages[i]=data;setHints();
      if(data.phase==='flight'&&dialog.open)dialog.close();
    }
    if(data?.type==='key')route(data.code,data.down);
  });
  function key(e){
    if(!e.isTrusted||e.metaKey||e.altKey||e.ctrlKey)return;
    if(e.repeat&&seatFor(e.code)>=0){e.preventDefault();e.stopImmediatePropagation();return;}
    if(route(e.code,e.type==='keydown')){e.preventDefault();e.stopImmediatePropagation();}
  }
  document.addEventListener('keydown',key);
  document.addEventListener('keyup',key);
  const full=document.getElementById('full');
  if(document.fullscreenEnabled&&document.documentElement.requestFullscreen){
    full.hidden=false;
    full.onclick=()=>{
      clear();
      const elem=document.documentElement;
      (document.fullscreenElement?document.exitFullscreen():elem.requestFullscreen()).catch(()=>{
        hint.textContent=translate('הדפדפן לא אישר מעבר למסך מלא.');
      });
    };
    document.addEventListener('fullscreenchange',()=>{
      const active=!!document.fullscreenElement;
      full.setAttribute('aria-pressed',String(active));
      full.title=translate(active?'יציאה ממסך מלא':'מסך מלא');
      full.setAttribute('aria-label',full.title);
    });
  }
  document.getElementById('help').onclick=()=>{clear();dialog.showModal();};
  buttons.forEach((b,i)=>{b.onclick=()=>activate(i);});
  activate(0);
  if(local)local.start(frames,(i,s)=>{
    if(!['count','flight'].includes(s.phase))held.clear();
    stages[i]=s;setHints();
  },key);
  else for(const frame of frames)frame.src=frame.dataset.origin+'/?table='+table;
})();
