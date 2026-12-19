/* Friends see a separate card. No journal, profile or identity object is
   passed to the adapter. Only an explicit invitation or acceptance creates it. */
(function (g) {
  'use strict';
  var last = '', queued = Promise.resolve();
  // Subscribe only to the signed-in user's own friend links.
  // No journal or other member directory is queried for this indicator.
  let watcher=null, owner='', expiry=[], alarm, refreshPanel=null, revisionNumber=0;
  // Invitations are scoped to a reciprocal friend edge. Resolve the name
  // from its shared pilot card, never from Google, an email or a journal.
  let notices=new Map(), alertNode=null, alertTimer=null, showingKey='', inviteBusy=false;
  const issued=new Map();
  function hideAlert(){
    clearTimeout(alertTimer);alertNode?.remove();alertNode=null;showingKey='';
  }
  function canShow(){
    if(document.hidden||document.querySelector('#authGate:not([hidden]),#lockScreen:not([hidden]),#app[hidden]'))return;
    const game=document.querySelector('.shahak-shell[open] .ak');
    if(game){
      if(game.hasAttribute('data-duel')||!['hangar','friends','paused','result','more','flight','count'].includes(game.dataset.phase))return;
      const panel=game.querySelector('.ak-social[open]:not([hidden])');
      if(panel?.querySelector('[data-friend="acceptLive"]'))return;
      return panel||game.querySelector('.ak-screen');
    }
    const modal=document.querySelector('dialog[open]');
    if(modal?.querySelector('[data-friend="acceptLive"]'))return;
    if(modal&&!modal.querySelector('.friends'))return;
    return modal||document.body;
  }
  function renderAlert(){
    clearTimeout(alertTimer);
    const now=Date.now();
    for(const [k,n] of notices)if(n.expires<=now)notices.delete(k);
    const notice=notices.values().next().value;
    if(!notice){hideAlert();return;}
    alertTimer=setTimeout(renderAlert,420);
    const slot=canShow();
    if(!slot||!notice.name||inviteBusy){
      if(!slot||!notice.name){showingKey='';alertNode?.remove();}
      return;
    }
    const english=slot.closest('.ak')&&g.WingLanguage?.english;
    const L=english?g.WingLanguage.t:v=>v;
    if(showingKey===notice.key&&alertNode?.parentElement===slot&&alertNode.dir===(english?'ltr':'rtl'))return;
    alertNode?.remove();showingKey=notice.key;
    const node=alertNode=document.createElement('aside');
    node.className='sortie-game-invite';node.dir=english?'ltr':'rtl';
    node.setAttribute('aria-live','polite');node.setAttribute('aria-label',L('הזמנה למשחק בשחק'));
    node.innerHTML='<div>'+icon('fighter')+'<span><bdi></bdi> '+(notice.join?L('הצטרף למשחק'):L('הזמין אותך למשחק'))+'</span></div>'+
      '<div><button type="button" data-duel-reply="accept">'+(notice.join?L('להצטרף'):L('אישור'))+'</button>'+
      '<button type="button" data-duel-reply="decline">'+(notice.join?L('אחר כך'):L('דחייה'))+'</button></div>';
    node.querySelector('bdi').textContent=notice.name;
    node.addEventListener('click',async event=>{
      const btn=event.target.closest('[data-duel-reply]');
      if(!btn||inviteBusy||notice!==notices.get(notice.key)||notice.expires<=Date.now()||notice.uid!==owner||!canShow())return;
      const reply=btn.dataset.duelReply;
      inviteBusy=true;
      node.querySelectorAll('button').forEach(b=>b.disabled=true);
      try{
        const api=Cloud.friends();
        if(api.uid!==notice.uid)return;
        if(!notice.join)await api.liveInvite(notice.id,notice.token,reply,notice.key);
        notices.delete(notice.key);
        if(notice.join)issued.delete(notice.token);
        if(reply==='accept'){
          const c=await api.detail(notice.id);
          if(owner!==api.uid||!c||c.token!==notice.token||c.live?.key!==notice.key||
            c.live.action!=='accept'||c.live.expires<=Date.now()||!canShow())return;
          if(Arena.prepareInvite()){
            // If acceptance opened the in-game picker, keep that pilot's
            // card behind the match. Its pending list read must not win.
            refreshPanel?.(null,c);
            OnlineDuel.start(api,c,()=>refreshPanel?.());
          }
        }
      }catch(_){
        if(node.isConnected){
          node.querySelector('span').textContent=L('לא ניתן להשיב כרגע. נסו שוב דרך החברים.');
          notices.delete(notice.key);
          await new Promise(resolve=>setTimeout(resolve,1800));
        }
      }finally{
        inviteBusy=false;hideAlert();renderAlert();
      }
    });
    slot.appendChild(node);
  }
  function receiveOffers(api,links){
    for(const [token,until] of issued)if(until<Date.now())issued.delete(token);
    const fresh=new Map();
    if(links&&api.detail&&api.liveTicket&&g.OnlineDuel)for(const [id,edge] of links){
      const l=edge.live,join=l?.mine&&l.action==='accept'&&issued.has(edge.token);
      if(!l||l.expires<=Date.now()||!join&&(l.action!=='offer'||l.mine))continue;
      const previous=notices.get(l.key);
      if(previous&&previous.id===id&&previous.token===edge.token){fresh.set(l.key,previous);continue;}
      const notice={id,uid:api.uid,token:edge.token,key:l.key,expires:l.expires,join};
      fresh.set(l.key,notice);
      Promise.resolve().then(()=>api.detail(id)).then(c=>{
        if(owner!==api.uid||notices.get(l.key)!==notice)return;
        if(!c||c.token!==edge.token||c.live?.key!==l.key||c.live.action!==l.action){notices.delete(l.key);}
        else notice.name=c.name;
        renderAlert();
      }).catch(()=>{if(notices.get(l.key)===notice){notices.delete(l.key);renderAlert();}});
    }
    notices=fresh;renderAlert();
  }
  g.addEventListener('visibilitychange',renderAlert);
  g.addEventListener('sortie:session-ended',()=>{issued.clear();disconnect();});
  function pending() {
    return expiry.filter(t=>t>Date.now()).length+Number(!!g.LiveDuel?.incoming());
  }
  function badge() {
    clearTimeout(alarm);
    const now=Date.now();
    expiry=expiry.filter(t=>t>now);
    const count=pending();
    g.dispatchEvent(new CustomEvent('sortie:challenges-changed'));
    const el=document.querySelector('[data-topact="friends"]');
    if(el) {
      el.classList.toggle('has-incoming',count>0);
      el.setAttribute('aria-label',count?T.friendPendingCount(count):T.friends);
    }
    if(expiry.length)alarm=setTimeout(()=>{badge();refreshPanel?.();},Math.min(86400000,Math.min(...expiry)-now+10));
  }
  function disconnect() {
    if(watcher)watcher();
    watcher=null;owner='';expiry=[];last='';notices.clear();hideAlert();badge();
  }
  function watch(api) {
    if(!api.watchIncoming||owner===api.uid)return;
    disconnect();
    owner=api.uid;
    let previous;
    watcher=api.watchIncoming(function (times,revision,links) {
      if(owner!==api.uid)return;
      if(links!==undefined){g.OnlineDuel?.links(api.uid,links);receiveOffers(api,links);}
      expiry=times;badge();
      const key=revision??times.join(',');
      if(key!==previous)revisionNumber++;
      if(previous!==undefined&&key!==previous)refreshPanel?.(links);
      previous=key;
    });
  }
  function refresh(totals) {
    // Serialize aggregate updates and recompute after sync, including changes
    // from other devices. The adapter will not create cards during refresh.
    queued = queued.then(async function () {
      var api = Cloud.friends(), stats = totals();
      var key = api.uid + JSON.stringify(stats);
      if (key === last) return;
      const joined=await api.refresh(stats);
      // Only keep a listener for a person who has chosen to share a card.
      // Account state may have changed while the transaction was pending.
      if (Cloud.friends().uid!==api.uid)return;
      if(joined)watch(api);
      last = key;
    }).catch(function () { last = ''; });
  }
  function open(ui, token) {
    var esc = ui.esc, sheet, root, account, api, generation = 0;
    const game=ui.game;
    const english=game&&g.WingLanguage?.english;
    const L=english?g.WingLanguage.t:v=>v;
    // Keep Sortie’s shared labels and the journal’s language untouched.
    const T=english?new Proxy({}, {get:(_,key)=>L(g.T[key])}):g.T;
    // Both views use the same account checks, listeners and transactions.
    // Never update the picker behind a challenge that is already in flight.
    const busy=()=>game?!Arena.canStartMatch():Arena.active();
    const scrollArea=()=>game?root:sheet.querySelector('.sheet__panel');
    let visiblePeer=null, visibleCard=null, expiryTimer, temporaryName='', rosterPosition=null;
    // Never derive an alias from a private profile, Google identity or email.
    // Nothing is saved by opening the sheet or declining an invitation.
    function publicName(data) {
      if(data.name)return data.name;
      if(!temporaryName){
        const words=[L('בז'),L('סופה'),L('נץ'),L('ברק'),L('שובל'),L('אופק'),L('שחר'),L('עיט')];
        const [word,digits]=crypto.getRandomValues(new Uint16Array(2));
        temporaryName=words[word%words.length]+' '+(100+digits%900);
      }
      return temporaryName;
    }
    let playToken='';
    const inviteUrl=key=>'https://tachkir.com/#/'+(playToken===key?'play/':'friend/')+key;
    function shareData(key){return {title:playToken===key?L('הזמנה לדו־קרב בשחק'):T.friendShareTitle,url:inviteUrl(key)};}
    function canShare(key='0'.repeat(32)){
      try{return typeof navigator.share==='function'&&(!navigator.canShare||navigator.canShare(shareData(key)));}
      catch(_){return false;}
    }
    const gameIcons={fighter:'jet',share:'send',copy:'copy',x:'exit',chevRight:'back',lock:'padlock',check:'check',personPlus:'pilots'};
    const pictogram=key=>game&&g.Shahak?.icon&&Object.hasOwn(gameIcons,key)?g.Shahak.icon(gameIcons[key]):icon(key);
    var privacy = '<p class="friends__privacy">' + pictogram('lock') + '<span>' + T.friendPrivacy + '</span></p>';
    function button(id, label, glyph, cls) {
      return '<button class="btn btn--' + (cls || 'quiet') + '" type="button" data-friend="' + id + '">' +
        (glyph ? pictogram(glyph) : '') + esc(label) + '</button>';
    }
    function active() { return sheet.open && root.isConnected; }
    function apiForAccount() {
      var next = Cloud.friends();
      if (account && account !== next.uid) throw Error('ACCOUNT_MISMATCH');
      account = next.uid; return next;
    }
    function paint(title, html, handlers) {
      clearTimeout(expiryTimer);visiblePeer=null;visibleCard=null;
      sheet.setAttribute('aria-label', title);
      sheet.querySelector(game?'.ak-social-title':'.sheet__title').textContent = title;
      if(game){
        const backButton=sheet.querySelector('[data-arena-back]');
        backButton.onclick=handlers.back||(()=>sheet.close());
        backButton.setAttribute('aria-label',handlers.back?L('חזרה'):L('חזרה למשחק'));
        root.className='friends';
      }
      root.innerHTML = html;
      scrollArea().scrollTop = 0;
      root.querySelectorAll('[data-friend]').forEach(function (b) {
        b.onclick = handlers[b.dataset.friend];
      });
      if (sheet.open && !sheet.contains(document.activeElement)) root.focus({preventScroll:true});
    }
    function note(text) { return '<p class="friends__notice" role="status">' + esc(text) + '</p>'; }
    function numbers(card) {
      return '<dl class="friends__numbers">' +
        [[T.friendHours,(card.tenths/10).toFixed(1)], [T.friendBriefs,card.briefs], [T.friendGameBest,card.best || '—']].map(function (v) {
          return '<div><dt>' + v[0] + '</dt><dd dir="ltr">' + v[1] + '</dd></div>';
        }).join('') + '</dl>';
    }
    function home() { return load(null); }
    function back() { return game?'':button('back', T.friendReturn, null); }
    function unavailable(err, retry, invitation) {
      if (err.message === 'ACCOUNT_MISMATCH') { sheet.close(); return; }
      var msg = {SELF_INVITE:T.friendSelf, ALREADY_FRIENDS:T.friendAlready, INVALID_INVITE:T.friendExpired}[err.message];
      if (invitation && err.code === 'permission-denied') msg = T.friendExpired;
      var offline = err.message === 'SYNC_REQUIRED' || navigator.onLine === false;
      paint(T.friends, note(msg || (offline ? T.friendSync : T.friendError)) +
        (msg ? '' : button('retry', T.retry, '', 'lit')) + (invitation ? back() : ''), {retry:retry, back:home});
      if (offline && Cloud.enabled()) {
        var run = generation;
        var ready = function () {
          if (run !== generation || !active() || !root.querySelector('[data-friend="retry"]')) return cleanup();
          if (Cloud.status().phase === 'synced') { cleanup(); retry(); }
        };
        function cleanup() { g.removeEventListener('sortie:cloud-status', ready); sheet.removeEventListener('close',cleanup); }
        g.addEventListener('sortie:cloud-status', ready); sheet.addEventListener('close',cleanup);
      }
    }
    // Refresh an open list or the same pilot's card only. Never replace a
    // form, confirmation, or game while the player is interacting with it.
    async function cards(service,peer) {
      if(peer&&service.detail) {
        const latest=await service.detail(peer);
        if(latest)return {friends:[latest]};
      }
      return service.list();
    }
    async function updateRounds(links,accepted) {
      if(!active()||busy())return;
      if(accepted&&game){
        generation++;api=apiForAccount();launchKey='';detail(accepted);
        return;
      }
      if(playToken&&links&&root.querySelector('[data-friend="revoke"]')){
        const c=[...links.values()].find(v=>v.token===playToken&&v.live?.mine&&v.live.action==='accept');
        if(c&&c.live.expires>Date.now()){
          issued.delete(playToken);notices.delete(c.live.key);renderAlert();playToken='';
          launchKey=c.live.key;
          return load(null,'',c.id);
        }
      }
      if(visiblePeer===null)return;
      const now=++generation, peer=visiblePeer;
      // Change the action at the same time as its badge. A tap during
      // the account refresh must enter the new round, never the old one.
      if(peer && links && visibleCard){
        const next=links.get(peer);
        if(next?.token===visibleCard.token){
          const panel=scrollArea(),y=panel.scrollTop;
          detail({...visibleCard,...next,live:next.live});
          panel.scrollTop=y;
        }else {load(null);return;}
      }
      try {
        const data=await cards(apiForAccount(),peer);
        if(!active()||generation!==now||peer!==visiblePeer||busy())return;
        apiForAccount();
        const panel=scrollArea(), y=panel.scrollTop;
        const c=data.friends.find(v=>v.id===peer&&!v.unavailable);
        if(c)detail(c);else list(data);
        panel.scrollTop=y;
      } catch (_) { /* Keep the visible view until the next explicit action. */ }
    }
    async function load(invitation, success, peer) {
      var run = ++generation;
      paint(T.friends, note(T.friendLoading), {});
      try {
        if (invitation === 'invalid') throw Error('INVALID_INVITE');
        api = apiForAccount();
        const observed=revisionNumber;
        var result = invitation ? await api.view(invitation) : await cards(api,peer);
        if (!active() || generation !== run) return;
        apiForAccount();
        if(result.name)watch(api);
        if (invitation&&result.linked)load(null,L('כבר חברים. אפשר לשלוח הזמנה ישירה למשחק.'),result.linked);
        else if (invitation) consent(result, invitation);
        else {
          const c=peer&&result.friends.find(v=>v.id===peer&&!v.unavailable);
          if(c)detail(c,success);else list(result,success);
          if(observed!==revisionNumber)updateRounds();
        }
      } catch (err) {
        if (active() && generation === run) unavailable(err, function () { load(invitation); }, invitation);
      }
    }
    async function write(task, complete, invitation) {
      var run = ++generation;
      paint(T.friends, note(T.friendBusy), {});
      try {
        var result = await task(apiForAccount());
        if (active() && generation === run) { apiForAccount();complete(result); }
      } catch (err) {
        if (active() && generation === run) unavailable(err, function () { load(invitation); }, invitation);
      }
    }
    function roundStatus(c) {
      const d=c.round;
      if(!d)return {text:T.friendGameLabel,action:T.friendPlay};
      if(d.answer===-1&&d.expires>Date.now())return d.mine?
        {text:T.friendWaiting,sent:true}:{text:T.friendIncoming,action:T.friendStart,incoming:true};
      if(d.answer<0)return {text:d.answer===-3?T.friendCancelled:d.answer===-2?T.friendDeclined:T.friendExpiredRound,action:T.friendPlay};
      const me=d.mine?d.score:d.answer,other=d.mine?d.answer:d.score;
      return {text:me===other?T.friendTie:me>other?T.friendWin:T.friendLoss,action:T.friendAgain,me,other};
    }
    function face(c) {
      const badge=Insignia.info(Insignia.friendXP(c));
      return Insignia.patch(Insignia.friendXP(c))+'<div class="friends__identity"><strong dir="auto">'+esc(c.name)+
        '</strong><small>'+esc(badge.name)+'</small></div>';
    }
    function flight(c,answer) {
      const key=answer?c.round.seed:crypto.getRandomValues(new Uint32Array(1))[0]>>>1;
      const initialOwner=account;
      Arena.open({
        seed:key,opponent:c.name,target:answer?c.round.score:null,mode:c.round?.mode||'combat',
        submit:async function (score,mode) {
          if(!active()||account!==initialOwner)throw Error('ACCOUNT_MISMATCH');
          const service=apiForAccount();
          if(answer)await service.respond(c.id,c.token,key,score);
          else await service.challenge(c.id,c.token,key,score,mode);
        },
        onExit:function (submitted) {
          if(!active())return;
          load(null,submitted?(answer?T.friendScoreSent:T.friendSent):'',c.id);
        }
      });
    }
    function series(round) {
      const [wins,losses,draws]=round?.series||[0,0,0];
      if(!wins&&!losses&&!draws)return '';
      return '<div class="friends__series"><strong>'+T.friendSeries+'</strong>'+
        [[wins,T.friendWins],[losses,T.friendLosses],[draws,T.friendDraws]].map(([n,label])=>
          '<span>'+label+' <bdi>'+n+'</bdi></span>').join('')+'</div>';
    }
    let launchKey='';
    function liveEntry(c) {
      if(!api?.liveInvite||!api.liveTicket||!g.OnlineDuel)return g.LiveDuel?.card(c.id,button);
      const l=c.live,valid=l&&l.expires>Date.now(),offered=valid&&l.action==='offer';
      const incoming=!!(offered&&!l.mine),accepted=valid&&l.action==='accept';
      const actions={};
      function action(id,title,verb,glyph,cls) {
        actions[id]=()=>{
          if(verb==='join'){join(c);return;}
          write(service=>service.liveInvite(c.id,c.token,verb,l?.key),key=>{
            launchKey=verb==='offer'||verb==='accept'?key:'';
            load(null,'',c.id);
          });
        };
        return button(id,title,glyph,cls);
      }
      let title=L('דו־קרב חי'),label='',desc=L('אחרי האישור בוחרים גודל קבוצה ומצב משחק. נצחו בהפלות, במרוץ שערים או בלכידת הדגל, ללא הגבלת זמן.'),buttons;
      if(offered){
        title=label=incoming?L('הזמנה לדו־קרב חי'):L('מחכים לאישור');
        desc=L('ההזמנה בתוקף עד')+' '+new Date(l.expires).toLocaleTimeString(english?'en-GB':'he-IL',{hour:'2-digit',minute:'2-digit',second:'2-digit'})+'.';
        buttons=(incoming?action('acceptLive',L('קבלת ההזמנה'),'accept','check','lit'):'')+
          action('leaveLive',incoming?L('דחייה'):L('ביטול ההזמנה'),incoming?'decline':'cancel','x','glass');
      }else if(accepted){
        title=label=L('ההזמנה אושרה');
        desc=L('בחרו מטוס וסמנו שאתם מוכנים לקרב.');
        buttons=action('joinLive',L('כניסה לקרב'),'join','fighter','lit')+action('leaveLive',L('סיום'),'end','x','glass');
      }else{
        if(valid&&l.action==='decline'&&l.mine)desc=L('ההזמנה נדחתה. אפשר לשחק בתורות או להזמין שוב בהמשך.');
        else if(l?.action==='offer')desc=L('תוקף ההזמנה פג. אפשר להזמין שוב כששניכם מחוברים.');
        buttons=action('inviteLive',L('הזמנה לדו־קרב חי'),'offer','fighter','lit');
      }
      const html='<section class="duel-invite'+(incoming||accepted?' on':'')+'"><header><strong>'+title+
        '</strong><span dir="ltr">1v1 – 4v4</span></header><p>'+esc(desc)+'</p><div>'+buttons+'</div></section>';
      return {html,actions,incoming,label,expires:offered||accepted?l.expires:null,auto:accepted&&l.key===launchKey};
    }
    function join(c) {
      if(!active()||visiblePeer!==c.id||busy()||!c.live||c.live.action!=='accept')return;
      launchKey='';
      try {
        OnlineDuel.start(apiForAccount(),c,()=>{
          if(!active()||visiblePeer!==c.id||busy())return;
          // An end signal can repaint the card while the room finishes
          // closing. Keep its working Back button and any newer offer.
          if(visibleCard?.live?.key===c.live.key&&visibleCard.live.action==='accept')load(null,'',c.id);
          else updateRounds();
        });
      } catch (err) {unavailable(err,()=>load(null,'',c.id));}
    }
    function detail(c,success) {
      const d=c.round,status=roundStatus(c);
      const duel=liveEntry(c);
      const pending=status.sent||status.incoming;
      const eventName=d?.mode==='circuit'?T.friendCircuit:T.friendCombat;
      let info='';
      if(pending){
        const until=new Date(d.expires).toLocaleString(english?'en-GB':'he-IL',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
        info='<div class="friends__duel"><span>'+eventName+' · '+(status.sent?T.friendScore:T.friendTarget)+'</span><strong dir="ltr">'+d.score+
          '</strong><small>'+T.friendDue+' <bdi>'+esc(until)+'</bdi></small></div>';
      }else if(d&&d.answer>=0) {
        info='<div class="friends__duel"><span>'+eventName+' · '+status.text+'</span><div class="friends__versus">'+
          '<span><strong>'+status.me+'</strong>'+T.friendMine+'</span><small>'+T.friendVersus+'</small>'+
          '<span><strong>'+status.other+'</strong><bdi>'+esc(c.name)+'</bdi></span></div></div>';
      }else if(d)info=note(status.text);
      const cancelLabel=game?(status.sent?L('ביטול'):L('דחייה')):(status.sent?T.friendWithdraw:T.friendDecline);
      const turnActions=(status.action?button('fly',status.action,'fighter','lit'):'')+
        (pending?button('cancelGame',cancelLabel,'x','glass'):'');
      const turnCard=game?'<section class="duel-invite ak-turns'+(status.incoming?' on':'')+'"><header><strong>'+L('אתגר בתורות')+'</strong><span dir="ltr">24h</span></header>'+
        (info||'<p>'+T.friendDuelHint+'</p>')+'<div class="ak-match-actions">'+turnActions+'</div></section>':'';
      const liveCard=duel?.html||'';
      const gameCard=game?'<div class="ak-rival">'+Insignia.patch(Insignia.friendXP(c))+
        '<div class="friends__identity"><strong>'+esc(Insignia.info(Insignia.friendXP(c)).name)+'</strong>'+
        '<small>'+L('שיא באתגרים ·')+' <bdi>'+(c.best||'—')+'</bdi></small></div>'+series(d)+'</div>'+
        '<div class="ak-duels">'+(status.incoming&&!duel?.incoming?turnCard+liveCard:liveCard+turnCard)+'</div>':'';
      paint(game?L('מול')+' '+c.name:T.friendGameLabel,(success?note(success):'')+(game?gameCard:
        '<div class="friends__dossier" data-craft="'+Insignia.info(Insignia.friendXP(c)).kind+'"><header>'+face(c)+'</header>'+numbers(c)+
        '</div>'+(duel?.html||'')+info+series(d)+
        (d?'':'<p>'+T.friendDuelHint+'</p>')+
        turnActions+'<p class="friends__privacy">'+pictogram('lock')+'<span>'+T.friendShared+'</span></p>'+back()),{
          ...duel?.actions,back:home,
          fly:function () {
            if(status.incoming&&d.expires<=Date.now()){detail(c);return;}
            flight(c,!!status.incoming);
          },
          cancelGame:function () {
            write(function (service) {return service.respond(c.id,c.token,d.seed,status.sent?-3:-2);},
              function () {load(null,status.sent?T.friendCancelled:T.friendDeclined);});
          }
        });
      visiblePeer=c.id;visibleCard=c;
      if(game)root.classList.add('ak-match-card');
      const due=Math.min(pending?d.expires:Infinity,duel?.expires||Infinity);
      if(Number.isFinite(due))expiryTimer=setTimeout(()=>{if(!busy()&&active()&&visiblePeer===c.id)detail(c);},Math.max(50,due-Date.now()+50));
      if(duel?.auto)join(c);
    }
    function pilotList(data,success,priority){
      const friends=data.friends.filter(c=>!c.unavailable).sort((a,b)=>priority(b)-priority(a));
      const handlers={add:()=>list(data,'',true),playLink:()=>invite(publicName(data),ui.totals(),true)};
      const rows=friends.map((c,i)=>{
        const status=roundStatus(c),duel=liveEntry(c);
        const active=status.incoming||duel?.incoming;
        const hint=duel?.label||(status.incoming?T.friendIncoming+' · '+(c.round.mode==='circuit'?T.friendCircuit:T.friendCombat):
          c.round?status.text:c.best?L('שיא באתגרים ·')+' '+c.best:L('הזמנה למשחק'));
        handlers['pilot'+i]=()=>{
          rosterPosition={peer:c.id,top:root.scrollTop};
          detail(c);
        };
        const direct=api.liveInvite&&api.liveTicket&&g.OnlineDuel&&!(c.live&&['offer','accept'].includes(c.live.action)&&c.live.expires>Date.now());
        if(direct){
          handlers['sendLive'+i]=()=>write(service=>service.liveInvite(c.id,c.token,'offer'),key=>{
            launchKey=key;load(null,'',c.id);
          });
          return '<div class="ak-invite-row"><button class="ak-pilot" type="button" data-friend="sendLive'+i+'">'+
            Insignia.patch(Insignia.friendXP(c))+'<span><strong dir="auto">'+esc(c.name)+'</strong><small>'+
            (active?esc(hint):esc(Insignia.info(Insignia.friendXP(c)).name))+'</small></span><em>'+L('הזמנה')+'</em></button>'+
            '<button class="ak-duel-details" type="button" data-friend="pilot'+i+'" aria-label="'+esc(L('כרטיס טייס ואתגר בתורות ·')+' '+c.name)+'">'+pictogram('chevLeft')+'</button></div>';
        }
        return '<button type="button" class="ak-pilot'+(active?' ak-incoming':'')+'" data-friend="pilot'+i+'">'+
          Insignia.patch(Insignia.friendXP(c))+'<span><strong dir="auto">'+esc(c.name)+'</strong><small>'+esc(hint)+'</small></span>'+pictogram('chevLeft')+'</button>';
      });
      const add=api.create?button('add',L('הוספת חבר'),'personPlus','glass'):'';
      const play=api.create&&api.liveInvite&&api.liveTicket&&g.OnlineDuel?
        '<section class="ak-invite-link">'+button('playLink',L('שיתוף קישור למשחק'),'share','lit')+
          '<p>'+L('קישור חד־פעמי לחניכי תחקיר. אישור הקישור מוסיף אתכם כחברים ופותח דו־קרב חי.')+'</p></section>':'';
      const room=ui.createRoom&&api.teamTicket;
      if(room)handlers.teamRoom=ui.createRoom;
      const modes=room?'<section class="ak-invite-link ak-private">'+button('teamRoom',L('פתיחת חדר פרטי'),'fighter','glass')+
        '<p><bdi>1v1 · 2v2 · 3v3 · 4v4</bdi> '+L('· משחק מהיר, דו־קרב, מרוץ שערים ולכידת הדגל. משתפים קישור בלי להוסיף חברים.')+'</p></section>':'';
      paint(L('משחק אונליין'),(success?note(success):'')+modes+play+
        (rows.length?'<div class="ak-pilots">'+rows.join('')+'</div>':
          '<div class="ak-no-pilots">'+pictogram('fighter')+'<h3>'+L('עוד אין חברים לטיסה')+'</h3><p>'+L('שתפו קישור לחברות כדי לטוס יחד או להתחרות בתורות.')+'</p></div>')+add,handlers);
      root.classList.add('ak-roster');visiblePeer='';
      // A long roster may reorder when an invitation comes in. Restore the
      // pilot by ID rather than focusing the old row at the same index.
      if(rosterPosition){
        const i=friends.findIndex(c=>c.id===rosterPosition.peer);
        root.scrollTop=rosterPosition.top;
        const row=i<0?null:root.querySelector('[data-friend="pilot'+i+'"]');
        row?.focus({preventScroll:true});
        row?.scrollIntoView({block:'nearest'});
        rosterPosition=null;
      }
    }
    function list(data, success, inviting=false) {
      const priority=c=>c.live?.action==='offer'&&!c.live.mine&&c.live.expires>Date.now()?2:Number(!!roundStatus(c).incoming);
      if(game&&!inviting){pilotList(data,success,priority);return;}
      const alias=publicName(data), stats=ui.totals(), native=canShare();
      const actions = {new:()=>invite(alias,stats),edit:()=>consent(data)};
      var body = success ? note(success) : '';
      body+='<section class="friends__quick">'+
        '<button type="button" class="friends__alias" data-friend="edit" aria-label="'+esc(T.friendAlias+' · '+alias)+'">'+
        Insignia.patch(Insignia.current())+'<span>'+T.friendName+'<strong dir="auto">'+esc(alias)+'</strong></span>'+pictogram('pencil')+'</button>'+
        (!data.name?numbers({...stats,best:data.best})+privacy:'')+
        button('new',native?T.friendSend:T.friendCreate,native?'share':'personPlus','lit')+
        '<p>'+T.friendQuickHint+'</p></section>';
      if(game)actions.back=home;
      (game?[]:data.friends.slice()).sort((a,b)=>priority(b)-priority(a)).forEach(function (c,i) {
        var name = c.unavailable ? T.friendUnavailable : c.name;
        actions['remove'+i] = function () {
          paint(T.friendRemove, '<strong dir="auto">' + esc(name) + '</strong><p>' + T.friendStop + '</p>' +
            button('remove',T.friendRemove,'personMinus','danger') + back(), {
              back:home, remove:function () { write(function (service) { return service.remove(c.id); }, function () { load(null,T.friendRemoved); }); }
            });
        };
        if(c.unavailable) {
          body+='<article class="friends__row"><header><strong>'+T.friendUnavailable+'</strong>'+
            '<button type="button" class="iconbtn" data-friend="remove'+i+'" aria-label="'+T.friendRemove+'">'+pictogram('personMinus')+'</button></header></article>';
          return;
        }
        const status=roundStatus(c);
        actions['pilot'+i]=function () {detail(c);};
        const duel=liveEntry(c);
        const hint=duel?.label||status.text;
        const label=name+' · '+hint;
        body+='<article class="friends__row friends__pilot'+(status.incoming||duel?.incoming?' has-challenge':'')+'"><header>'+
          face(c)+'<button type="button" class="iconbtn" data-friend="remove'+i+'" aria-label="'+esc(T.friendRemove+' '+name)+'">'+
          pictogram('personMinus')+'</button></header>'+numbers(c)+
          '<button type="button" class="friends__open" data-friend="pilot'+i+'" aria-label="'+esc(label)+'">'+
          pictogram('fighter')+'<span>'+esc(hint)+'</span>'+pictogram('chevLeft')+'</button></article>';
      });
      if (data.pending.length) {
        body += '<h3>' + T.friendPending + '</h3>';
        data.pending.forEach(function (i,index) {
          actions['pending'+index] = function () { link(i.token,false,!!i.play); };
          var until = new Date(i.expires).toLocaleString(english?'en-GB':'he-IL',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
          body += button('pending'+index, T.friendUntil + ' ' + until, 'clock', 'glass');
        });
      }
      paint(game?T.friendInvite:T.friends,body+(data.name?privacy:''),actions);
      visiblePeer=game?null:'';
    }
    // Only a successful server transaction can hand out a link. Try the
    // native sheet immediately. If the browser has expired the tap during
    // a slow commit, the dedicated share button starts a fresh gesture.
    function invite(name,stats,play=false) {
      if(navigator.onLine===false){unavailable(Error('SYNC_REQUIRED'),home);return;}
      write(service=>play?service.create(name,stats,true):service.create(name,stats),key=>{watch(api);link(key,true,play);});
    }
    function consent(data, invitation) {
      var stats = ui.totals();
      var head = invitation ? '<p>' + T.friendFrom + ' <strong dir="auto">' + esc(data.inviter) + '</strong></p>' : '';
      const play=!!(data.play&&invitation);
      if(play)head='<p><strong dir="auto">'+esc(data.inviter)+'</strong> '+L('הזמין אותך לדו־קרב חי בשחק. האישור יוסיף אתכם כחברים ויפתח את המשחק.')+'</p>';
      paint(play?L('הזמנה למשחק בשחק'):invitation ? T.friendJoin : T.friendAlias, head +
        '<label class="friends__field">' + T.friendName +
          '<input class="input" dir="auto" data-friend-name maxlength="40" autocomplete="off" placeholder="' +
          esc(T.friendNameHint) + '" value="' + esc(publicName(data)) + '"></label>' +
        '<div class="friends__row"><h3>' + T.friendYourCard + '</h3>' + numbers({...stats,best:data.best}) + '</div>' + privacy +
        (invitation ? '' : '<p>' + T.friendLinkHint + '</p>') +
        '<p role="alert" hidden></p>' + button('submit', play?L('אישור חברות והצטרפות'):invitation ? T.friendAccept : canShare()?T.friendSend:T.friendCreate, invitation ? 'check' : canShare()?'share':'personPlus','lit') +
        (invitation ? button('decline',T.cancel) : back()), {
          back:home, decline:function () { sheet.close(); },
          submit:function () {
            var field = root.querySelector('input'), name = field.value.trim();
            if (!name || name.includes('@') || name.length>40) {
              var error = root.querySelector('[role=alert]');
              error.textContent = T.friendBadName; error.hidden = false; field.focus(); return;
            }
            if (invitation) {
              if(play)write(service=>service.accept(invitation,name,stats,true),accepted=>{
                watch(api);launchKey=accepted.key;load(null,'',accepted.owner);
              },invitation);
              else write(function (service) { return service.accept(invitation,name,stats); }, function () { load(null,T.friendAdded); }, invitation);
            } else {
              invite(name,stats);
            }
          }
        });
      root.querySelector('input').onkeydown = function (event) {
        if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); root.querySelector('[data-friend=submit]').click(); }
      };
    }
    function link(key, newlyCreated=false, play=false) {
      playToken=play?key:'';
      if(play)issued.set(key,Date.now()+86400000);
      const url=inviteUrl(key),native=canShare(key);
      paint(play?L('קישור למשחק'):T.friendLink,'<p>' + (play?L('השאירו את המסך פתוח. כשהחבר יאשר תעברו להאנגר. הקישור חד־פעמי ותקף ל־24 שעות.'):T.friendLinkHint) + '</p><input class="input" readonly dir="ltr" aria-label="' + T.friendLink +
        '" value="' + esc(url) + '"><div class="friends__actions">' +
        (native ? button('share',T.friendShare,'share','lit') : '') +
        button('copy',T.friendCopy,'copy',native ? 'glass' : 'lit') + '</div>' +
        '<p role="status" hidden></p>' + button('revoke',T.friendRevoke,'trash','danger') + back(), {
          back:home, revoke:function () {
            write(function (service) { return service.revoke(key); },function () { load(null,T.friendRecalled); });
          },
          copy:async function () {
            if(!current())return;
            try { await navigator.clipboard.writeText(url); status.textContent = T.friendCopied; }
            catch (_) { if(!current())return;field.focus(); field.select(); status.textContent = T.friendCopyHint; }
            status.hidden = false;
          },
          share
        });
      const field=root.querySelector('input'),status=root.querySelector('[role=status]');
      const send=root.querySelector('[data-friend="share"]');
      field.onclick=()=>field.select();
      function current(){
        if(!active()||!root.contains(field))return false;
        try{apiForAccount();return true;}
        catch(err){
          if(err?.message==='SYNC_REQUIRED'&&Cloud.ownsActiveAccount?.(account))return true;
          sheet.close();return false;
        }
      }
      async function share() {
        if(!send||send.disabled||!current())return;
        send.disabled=true;status.hidden=true;
        try {
          await navigator.share(shareData(key));
          // Resolving the OS picker is not proof of delivery.
          if(current())send.innerHTML=pictogram('share')+esc(T.friendShareAgain);
        } catch (err) {
          if(!current()||err?.name==='AbortError')return;
          status.hidden=false;status.textContent=T.friendReady;
        } finally {send.disabled=false;}
      }
      if(newlyCreated&&native&&!document.hidden)share();
    }
    if(game){
      // This non-modal dialog lives inside the existing game dialog and
      // inherits its orientation. The game controls are hidden underneath.
      sheet=game;
      sheet.innerHTML='<section class="ak-social-card"><header class="ak-panel-heading">'+
        '<button type="button" class="ak-icon" data-arena-back aria-label="'+L('חזרה למשחק')+'">'+pictogram('chevRight')+'</button>'+
        '<h2 class="ak-social-title"></h2><button type="button" class="ak-icon friends__close" aria-label="'+L('סגירה')+'">'+pictogram('x')+'</button>'+
        '</header><div class="friends" tabindex="-1"></div></section>';
      root=sheet.querySelector('.friends');
      sheet.querySelector('.friends__close').onclick=()=>sheet.close();
      sheet.show();
    }else ui.openSheet({
      title:T.friends, cls:'sheet__panel--friends',
      body:'<button class="iconbtn friends__close" aria-label="' + T.friendClose + '">' + icon('x') +
        '</button><div class="friends" tabindex="-1"></div>',
      onOpen:function (sh) {
        sheet = sh; root = sh.querySelector('.friends');
        sh.querySelector('.friends__close').onclick = function () { sheet.close(); };
      }
    });
    refreshPanel=updateRounds;
    sheet.addEventListener('close',function cleanup(){
      // Dialog close events are queued. A link can open a new Friends sheet
      // in the same turn that a previous sheet was dismissed.
      if(active())return;
      sheet.removeEventListener('close',cleanup);
      clearTimeout(expiryTimer);
      if(refreshPanel===updateRounds)refreshPanel=null;
    });
    load(token);
  }
  g.Friends = {open:open, refresh:refresh, badge, pending, disconnect, liveChanged(){badge();refreshPanel?.();}};
})(window);
