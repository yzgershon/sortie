/* Private squad transport. Only server frames can move an aircraft.
   A ticket is consumed once, including after a network interruption. */
(function(root){
  'use strict';
  const endpoint='wss://sortie-shahak.yzgershon.workers.dev/play';
  const valid=k=>typeof k==='string'&&/^[0-9a-f]{104}$/.test(k);
  function keyOf(value){
    const text=String(value||'').trim();
    if(valid(text))return text;
    try{
      const u=new URL(text);
      if(u.origin!=='https://tachkir.com'&&u.origin!==location.origin)return '';
      const match=/^#\/team\/([0-9a-f]{104})$/.exec(u.hash);
      return match?match[1]:'';
    }catch{return '';}
  }
  function shareURL(key){
    if(!valid(key))return '';
    const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
    return (local?location.origin+location.pathname:'https://tachkir.com/')+'#/team/'+key;
  }
  function roster(msg){
    const mine=msg.crew.find(a=>a.seat===msg.seat);
    if(!mine||msg.phase==='idle'||mine.gone)return null;
    const lead=msg.crew.find(a=>a.here&&a.team===mine.team);
    return {...msg,mine,leader:lead?.seat===mine.seat,host:msg.captain===msg.seat};
  }
  function section(s,net){
    if(s&&net.mine){
      s.formation=net.forms[net.mine.team];
      s.formationLead=net.leader;
      s.section=net.crew.filter(p=>p.team===net.mine.team&&p.here).map(p=>s.actors.find(j=>j.id===p.slot)).filter(Boolean);
    }
    return s;
  }
  function connect(ticket,invitation){
    let key=invitation||'',net={phase:'joining'},failed='',closed=false,connected=false;
    let request,ws,retry,timer,heartbeat,screen,at=0,wasHere=false,tries=0,since=0;
    let seq=0,last='',sent=-Infinity;
    const now=()=>performance.now();
    function send(type,body={}){
      if(!connected||ws?.readyState!==1||ws.bufferedAmount>32768)return false;
      ws.send(JSON.stringify({type,...body,id:net.id}));return true;
    }
    function stop(){
      connected=false;last='';sent=-Infinity;
      clearTimeout(timer);clearInterval(heartbeat);clearTimeout(retry);
      request?.abort();
      const socket=ws;ws=null;
      if(socket?.readyState<2)socket.close();
    }
    function fail(code){
      if(closed||failed)return;
      failed=code;stop();
    }
    function backoff(){
      if(failed||closed)return;
      stop();
      if(net.phase==='result')return;
      if(!since)since=now();
      if(++tries>5||now()-since>=14300){fail('network');return;}
      retry=setTimeout(open,Math.min(2500,300*2**tries));
    }
    function receive(msg){
      at=now();
      if(msg?.type==='squad'){
        const next=roster(msg);
        if(!next)return fail('closed');
        if(msg.id!==net.id||msg.phase==='lobby')screen=null;
        if(!screen&&['flight','count'].includes(msg.phase))screen=root.DuelScreen.create(next.mine.slot,'',msg,true);
        net=next;
        tries=since=0;connected=wasHere=true;clearTimeout(timer);
        if(net.phase!=='flight'){last='';sent=-Infinity;}
      }else if(msg?.type==='frame'&&net.id===msg.id)screen?.push(msg.game);
    }
    async function open(){
      if(closed||failed)return;
      const call=request=new AbortController();
      timer=setTimeout(()=>{call.abort();if(ws?.readyState<2)ws.close();},wasHere?6200:13000);
      try{
        const g=await ticket(key,call.signal);
        if(closed||failed||call!==request||call.signal.aborted)return;
        if(!valid(g.key)||key&&key!==g.key||!/^[a-f0-9]{48}\.[a-f0-9]{64}$/.test(g.ticket))return fail('closed');
        key=g.key;
        const socket=ws=new WebSocket(endpoint,['shahak-v1',g.ticket]);
        socket.onmessage=e=>{
          if(ws!==socket)return;
          try{receive(JSON.parse(e.data));}catch{fail('network');}
        };
        socket.onclose=e=>{
          if(ws!==socket||closed)return;
          ws=null;
          if(net.phase==='result'){stop();return;}
          if(e.code===4009)fail('occupied');
          else if(e.code===4006)fail('full');
          else if(e.code===4004)fail('limit');
          else if([4001,4002,1000].includes(e.code))fail('closed');
          else backoff();
        };
        at=now();
        heartbeat=setInterval(()=>{
          if(!connected)return;
          if(now()-at>9000){backoff();return;}
          send('ping');
        },2800);
      }catch(error){
        if(closed||failed||call!==request)return;
        const reason={GAME_BUSY:'limit',STALE_MATCH:'closed',ACCOUNT_MISMATCH:'account',SYNC_REQUIRED:'account'}[error.message];
        if(reason)fail(reason);else if(wasHere)backoff();else fail('network');
      }
    }
    open();
    return {
      team:true,send,
      get link(){return shareURL(key);},
      get status(){return {...net,connected,failed};},
      leave(){if(closed)return;send('leave');closed=true;stop();screen=null;},
      neutral(){last='';screen?.command?.();if(net.phase==='flight')send('neutral');},
      input(i,immediate=false){
        if(!connected||net.phase!=='flight'||document.hidden)return;
        const t=now(),{x,y,boost,fire,brake,lock,roll,flare,digital}=i;
        const input={x,y,boost,fire,brake,lock,roll,flare,digital};
        screen?.command?.(input);
        const raw=JSON.stringify(input);
        if(!roll&&!flare&&t-sent<(last===raw?125:immediate?0:48))return;
        if(send('controls',{seq:++seq,input,dial:i.flare&&i.dial?{key:i.dial.key,tick:i.dial.tick}:undefined})){
          screen?.sent?.(seq);last=raw;sent=t;i.roll=0;i.flare=false;
        }
      },
      sample(dt,play){
        return section(screen?.sample(dt,play),net);
      }
    };
  }
  root.WingTeam={connect,keyOf,shareURL,section,roster};
})(window);
