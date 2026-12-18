/* Authenticated Shahak transport. The HTTP request holds Firebase authorization.
   The WebSocket carries only a one-use pass, and never a profile or a flight. */
(function(g){
  'use strict';
  const endpoint='wss://sortie-shahak.yzgershon.workers.dev/play';
  let session=null;
  function start(api,peer,done){
    if(session||!Arena.canStartMatch()||peer.live?.action!=='accept')return;
    const seat=peer.live.mine?0:1,other=1-seat;
    const state0={phase:'joining',id:''};
    let state=state0,socket,renderer,recent,seq=0,retries=0,joined=false;
    let connected=false,disposed=false,failed='',lastAt=performance.now(),firstLoss=0;
    let retry,attempt,handshake,idle,held,release=null,sendTime=-Infinity,sampleTime=-Infinity,lastPad='';
    const request=()=>api.liveTicket(peer.id,peer.live.key,attempt.signal);
    const send=(type,body={})=>{
      if(!connected||socket?.readyState!==1||socket.bufferedAmount>32768)return false;
      socket.send(JSON.stringify({type,id:state.id,...body}));
      return true;
    };
    function stopTransport(){
      connected=false;held=null;
      clearTimeout(retry);clearTimeout(handshake);clearInterval(idle);attempt?.abort();
      const old=socket;socket=null;
      if(old?.readyState<2)old.close();
    }
    function fail(code){
      if(disposed||failed)return;
      failed=code;stopTransport();
    }
    function again(){
      if(disposed||failed)return;
      clearTimeout(handshake);connected=false;held=null;lastPad='';
      if(!firstLoss)firstLoss=performance.now();
      if(++retries>4||performance.now()-firstLoss>=14500){fail('network');return;}
      retry=setTimeout(connect,Math.min(2600,250*2**retries));
    }
    function receive(m){
      lastAt=performance.now();
      if(m.type==='state'){
        if(m.phase==='idle'){fail('closed');return;}
        if(m.phase!=='arrival')joined=true;
        if(m.id!==state.id){renderer=recent=held=null;lastPad='';sendTime=-Infinity;}
        if(m.waiting||!['flight','count'].includes(m.phase))held=null;
        state=m;connected=true;clearTimeout(handshake);retries=0;firstLoss=0;
      }else if(m.type==='frame'&&m.id===state.id){
        recent=m;renderer?.push(m);
      }
    }
    async function connect(){
      if(disposed||failed)return;
      attempt=new AbortController();
      const attemptID=attempt;
      handshake=setTimeout(()=>{attemptID.abort();if(socket?.readyState<2)socket.close();},joined?7000:12000);
      try{
        const grant=await request();
        if(disposed||failed||attemptID!==attempt)return;
        if(grant.seat!==seat||!/^[a-f0-9]{48}\.[a-f0-9]{64}$/.test(grant.ticket))return fail('closed');
        const ws=socket=new WebSocket(endpoint,['shahak-v1',grant.ticket]);
        ws.onmessage=event=>{
          if(socket!==ws)return;
          try{receive(JSON.parse(event.data));}catch{fail('network');}
        };
        ws.onclose=event=>{
          if(socket!==ws)return;
          socket=null;
          if(event.code===4009)fail('occupied');
          else if(event.code===4004)fail('limit');
          else if([1000,4001,4002].includes(event.code))fail('closed');
          else again();
        };
      }catch(error){
        if(disposed||failed)return;
        if(error.message==='GAME_BUSY')fail('limit');
        else if(['STALE_MATCH','ACCOUNT_MISMATCH'].includes(error.message))fail('closed');
        else again();
      }
    }
    function leave(){
      if(disposed)return;
      const end=connected||failed==='closed'||(failed==='limit'&&joined);
      send('leave');
      disposed=true;stopTransport();
      if(session===live)session=null;
      // A duplicate tab, a temporary disconnect or a failed request cannot
      // end a match in another window. A refresh gets a short rejoin period.
      if(end)release=api.liveInvite(peer.id,peer.token,'end',peer.live.key).catch(()=>{});
    }
    const live={
      seat,paired:false,
      get status(){
        return {...state,connected,failed,readyMe:state.ready?.[seat]!=null,readyOther:state.ready?.[other]!=null,
          plane:state.ready?.[seat],otherGone:state.closed?.[other],asked:state.again?.[seat],
          invited:state.again?.[other],over:recent?.ended};
      },
      ready:(plane,outfit)=>send('ready',{plane:plane>2?(plane===6?0:1):plane,outfit}),again:()=>send('again'),leave,
      neutral(){held=null;lastPad='';send('neutral');},
      input(i,immediate=false){
        if(!connected||state.waiting||document.hidden||!['count','flight'].includes(state.phase))return;
        const now=sampleTime=performance.now();
        const pad={x:i.x,y:i.y,fire:i.fire,lock:i.lock,flare:i.flare,boost:i.boost,brake:i.brake,roll:i.roll,digital:i.digital};
        const raw=JSON.stringify(pad),repeat=raw===lastPad;
        if(!i.roll&&!i.flare&&now-sendTime<(repeat?110:immediate?0:36))return;
        if(send('controls',{seq:++seq,input:pad})){
          sendTime=now;lastPad=raw;
          held=pad.x||pad.y||pad.fire||pad.lock||pad.boost||pad.brake?{...pad,roll:0,flare:false}:null;
          i.roll=0;i.flare=false;
        }
      },
      sample(dt,play){
        if(!recent||recent.id!==state.id)return null;
        if(!renderer){renderer=DuelScreen.create(seat,peer.name);renderer.push(recent);}
        return renderer.sample(dt,play);
      },
      reconcile(uid,links){
        if(uid!==api.uid||!links||links.get(peer.id)?.token!==peer.token)return fail('removed');
        const next=links.get(peer.id).live;
        if(next?.key!==peer.live.key||next?.action!=='accept'){
          // The match server sends the final frame on forfeit. Allow that
          // result to arrive even if Firestore's close update gets here first.
          setTimeout(()=>{if(state.phase!=='result')fail('closed');},1200);
        }
      },
      revoke:()=>fail('removed')
    };
    session=live;
    let ping=performance.now();
    idle=setInterval(()=>{
      if(!connected)return;
      const now=performance.now();
      if(now-lastAt>8500){socket?.close();return;}
      if(now-ping>3000){ping=now;send('ping');}
      if(!held||document.hidden||state.waiting||now-sampleTime>850)return;
      if(now-sendTime>85&&send('controls',{seq:++seq,input:held}))sendTime=now;
    },90);
    Arena.open({opponent:peer.name,live,onExit:async()=>{
      await Promise.race([release,new Promise(r=>setTimeout(r,2400))]);
      done();
    }});
    connect();
  }
  g.OnlineDuel={start,links:(uid,links)=>session?.reconcile(uid,links),revoke:()=>session?.revoke()};
})(window);
