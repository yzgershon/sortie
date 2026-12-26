/* Authoritative game results. The network view smooths motion between
   packets. Local split-screen keeps its synchronous presentation. */
(function(root){
  'use strict';
  // Local flight uses the same fixed-step handling as offline. Re-simulate
  // outstanding stick commands from a server pose, then bleed off the
  // residual over a few frames. Only presentation poses cross this boundary.
  // No health, firing, checkpoint or score from this sandbox is ever used.
  function flightMotion(S,s,seat){
    const {clamp,mix,wrap,STEP,add,sub,mul,length}=S;
    const ms=STEP*1000,history=[],outbox=new Map(),queue=[];
    const idle={x:0,y:0,roll:0,boost:false,brake:false,lock:false,digital:true};
    let last=idle,latency=65,measured=false,ghost=null,anchor=null;
    let cursor=-1,stamp=0,latest=null,active=false,head=0;
    function command(i=idle){
      const {x,y,roll,boost,brake,lock,digital}=i;
      if(!roll&&!last.roll&&x===last.x&&y===last.y&&boost===last.boost&&brake===last.brake&&lock===last.lock&&digital===last.digital)return;
      last={x,y,roll,boost,brake,lock,digital};history.push({at:performance.now(),pad:last});
      if(history.length>96)history.shift();
    }
    function sent(sequence){
      outbox.set(sequence,performance.now());
      if(outbox.size>48)outbox.delete(outbox.keys().next().value);
    }
    function base(v,tick,at){
      const u={...v,turn:v.turn||0,climb:v.climb||0,shield:0,rollRate:v.rollRate||0,trail:[],
        recoverRoll:v.recoverRoll||0,respawn:0,fit:s.u.fit,p:v.p.slice(),v:S.mul(S.axesOf(v)[2],v.speed)};
      return {u,time:tick*STEP,tick,at,auto:v.auto,mode:s.mode,level:s.level,land:s.land,
        events:[],bursts:[],alerts:[],shotsInAir:[],dead:0,lastRoll:at-ms};
    }
    function step(view,to){
      let loops=0;
      while(view.at+ms<=to+.001&&loops++<20){
        const t=view.at+=ms;
        let cmd=idle,roll=0;
        for(let k=history.length-1;k>=0;k--){
          const {at,pad}=history[k];
          if(at>t)continue;
          if(cmd===idle)cmd=pad;
          if(at<=view.lastRoll)break;
          if(pad.roll)roll=pad.roll;
        }
        view.lastRoll=t;
        view.sight=s.sight;
        view.tick++;view.time+=STEP;
        S.player(view,roll===cmd.roll?cmd:{...cmd,roll});
        view.events.length=view.alerts.length=view.u.trail.length=0;
        if(view.u.respawn){view.valid=false;return false;}
      }
      return true;
    }
    function push(frame,cut,now){
      const ack=frame.acks?.[seat],sentAt=outbox.get(ack);
      if(sentAt!=null){
        // One acknowledgement spans two network trips and part of the
        // server's outgoing frame interval. Do not amplify queue spikes.
        const rtt=clamp(now-sentAt-(s.points?24:16),0,215);
        latency=measured?mix(latency,rtt,rtt<latency?.28:.10):rtt;
        measured=true;
        for(const n of outbox.keys())if(n<=ack)outbox.delete(n);
      }
      const v=frame.pilots[seat],jump=!latest||cut||frame.tick<latest.tick||v.respawn&&!latest.pilots[seat].respawn||
        !v.respawn&&latest.pilots[seat].respawn||length(sub(v.p,latest.pilots[seat].p))>180;
      stamp=now;latest=frame;
      if(jump){queue.length=0;cursor=-1;ghost=null;head=0;}
      if(queue.at(-1)?.tick!==frame.tick)queue.push(frame);
      if(queue.length>10)queue.shift();
      active=frame.tick>0&&!frame.ended&&!frame.pause&&v.health>0&&!v.respawn;
      if(!active){ghost=anchor=null;history.length=0;last=idle;return;}
      // A pose has travelled one way. Predicting a full round trip puts a
      // sustained bank ahead of the server even after the stick is released.
      // Include one step for sampling and replay, which only advance on
      // complete ticks even when the display updates between ticks.
      const poseTime=now-latency*.5-ms;
      anchor=base(v,frame.tick,poseTime);
      if(!ghost){
        ghost=base(v,frame.tick,poseTime);
        step(ghost,now);head=now;
      }
      while(history.length>1&&history[1].at<now-480)history.shift();
    }
    function project(now){
      if(!active||!ghost||!anchor||now-stamp>230)return false;
      if(anchor.valid===false||ghost.valid===false||!step(anchor,now)||!step(ghost,now))return false;
      const j=ghost.u,a=anchor.u,delta=clamp((now-head)*.001,0,.08);
      head=now;
      const yerr=wrap(a.yaw-j.yaw),perr=wrap(a.pitch-j.pitch);
      const gap=length(sub(j.p,a.p)),amount=1-Math.exp(-delta*(gap>40?10:5));
      if(gap>140||Math.abs(yerr)>1.8||Math.abs(perr)>1.8){
        // Pole crossing or a large server relocation. Reset the equivalent
        // orientation together instead of interpolating across the sky.
        Object.assign(j,a,{trail:[]});
      }else{
        j.p=add(j.p,sub(a.p,j.p),amount);
        j.yaw=wrap(j.yaw+yerr*amount);j.pitch=wrap(j.pitch+perr*amount);
        for(const name of ['bank','speed','turn','climb','heat','fuel','keyLift','keyTurn'])
          if(Number.isFinite(a[name]))j[name]=mix(j[name]||0,a[name],amount);
        if(j.spin&&a.spin)j.spin=mix(j.spin,a.spin,amount);
      }
      const u=s.u;
      u.p=j.p;u.v=j.v;u.yaw=j.yaw;u.pitch=j.pitch;u.bank=j.bank;u.speed=j.speed;
      u.spin=j.spin;u.rollRate=j.rollRate;u.recoverRoll=j.recoverRoll;u.boost=j.boost;
      return true;
    }
    // Other aircraft run on a steady timeline with a small interpolation
    // buffer. A missing packet is bridged for at most 100 ms.
    function windowAt(dt){
      const back=s.points?3:2;
      const target=latest.tick-back;
      if(cursor<0||Math.abs(target-cursor)>14)cursor=Math.max(queue[0].tick,target);
      else{
        const shift=clamp((target-cursor)*.047,-.12,.16);
        cursor=clamp(cursor+Math.min(dt,.09)*60*(1+shift),queue[0].tick,latest.tick+6);
      }
      let n=queue.findIndex(f=>f.tick>=cursor);
      if(n<0)n=queue.length-1;
      const a=queue[Math.max(0,n-1)],b=queue[n],ticks=b.tick-a.tick;
      return {a,b,k:ticks?clamp((cursor-a.tick)/ticks,0,1+6/ticks):1};
    }
    return {push,project,windowAt,command,sent};
  }
  function create(seat,opponent,team=null,network=false){
    const S=root.WingSim,{mix,add,sub,mul,wrap,basis}=S;
    const other=1-seat;
    let s=S.start(1,'combat',team?1:0,'timed',{area:team?.area}),prev=null,next=null,stamp=0;
    let pilots,side;
    if(team){
      const roster=team.crew.slice().sort((a,b)=>a.slot-b.slot);
      side=roster[seat].team;
      if(team.kind==='circuit'){
        s.mode='circuit';s.gates=S.start(team.seed,'circuit',1,'timed',{area:team.area}).gates;
      }
      s.format=team.kind==='flag'?'flag':'team';s.seed=team.seed;s.size=team.size;s.teamIndex=side;s.points=[0,0];s.formation=team.forms[side];
      while(s.enemies.length<roster.length-1)s.enemies.push({...s.enemies[0],trail:[]});
      s.enemies.length=roster.length-1;
      s.actors=[s.u,...s.enemies];
      pilots=roster.map((p,id)=>{
        const j=id===seat?s.u:s.enemies[id-(id>seat?1:0)];
        return Object.assign(j,{id,team:p.team===side?0:1,name:team.size===1&&id!==seat&&opponent?opponent.slice(0,12):p.name,paint:p.paint,plane:p.plane,
          fit:S.fit(p.plane,p.kit),v:[0,0,176]});
      });
      s.friends=s.enemies.filter(j=>j.team===0);
      s.section=pilots.filter(j=>j.team===0);
    }else{
      s.mode='duel';s.enemies.length=1;s.actors=[s.u,s.enemies[0]];
      pilots=seat===0?s.actors:[s.enemies[0],s.u];
      s.enemies[0].name=opponent.slice(0,12);
    }
    const motion=network?flightMotion(S,s,seat):null;
    const sounds=[];
    const vec=(a,b,t)=>b.map((v,i)=>mix(a[i],v,t));
    function event(e) {
      const mine=e.id===seat,j=pilots[e.id];
      const cue=k=>sounds.push(k);
      const puff=(p,size,kind='fire',motion=null)=>s.bursts.push({p,size,kind,life:1,motion});
      switch(e.kind){
        case 'gate':
          if(mine){cue('gate');s.alerts=[{key:'gate',arg:e.bonus,life:1.1,good:true}];}
          break;
        case 'miss':case 'perfect':if(mine)cue(e.kind);break;
        case 'gun':
          s.traces.push({from:e.from,to:e.to,friendly:mine,life:mine?.075:.13});
          if(mine){cue('gun');s.shots++;}else if(!team||e.aim===seat)j.firingAtYou=s.time+1.12;
          if(e.hit)puff(e.to,5,'spark');
          break;
        case 'damage':
          j.hit=.075;
          if(mine){s.rumble=.18;cue('damage');}
          else if(!team||e.by?.includes(seat)){s.hitMark=.16;cue('hit');}
          break;
        case 'boom':
          puff(e.p,55,'fire',j.v.slice());cue('boom');if(mine)s.rumble=.58;
          else if(s.u.health&&(!team||e.attacker===seat)){s.confirmed={at:s.time,name:j.name};cue('kill');}
          break;
        case 'impact':puff(e.p,23);break;
        case 'launch':
          if(mine){s.missilesFired++;cue('launch');}else if(!team||e.target===seat)cue('warning');
          break;
        case 'roll':case 'locked':if(mine)cue(e.kind);break;
        case 'dodge':case 'mistimed':
          if(mine){cue(e.kind);s.alerts=[{key:e.kind,life:1.2,good:e.kind==='dodge'}];}break;
        case 'captured':case 'returned':case 'stolen':{
          const ours=e.team!==side;
          cue(ours?e.kind:e.kind==='stolen'?'lostFlag':e.kind==='returned'?'returned':'against');
          s.alerts=[{key:e.kind,arg:ours,life:1.8,good:e.kind==='returned'?!ours:ours}];break;
        }
        case 'flare':
          if(mine)cue('flare');
          for(let i=0;i<12;i++){
            const v=S.local([0,0,0],S.axesOf(j),(i%2?1:-1)*(57+i*7),Math.cos(i*3.4)*51-28,-22-i*3);
            s.flares.push({p:j.p,v,life:1.45,path:[]});
          }
          break;
      }
    }
    function push(frame){
      if(team&&frame.layout)frame=root.WingFrames.unpack(frame);
      const now=performance.now();
      const cut=!next||next.pass!==frame.pass||frame.tick-next.tick>12||now-stamp>250;
      prev=cut?frame:next;next=frame;stamp=now;
      if(!team&&frame.seed!=null)s.seed=frame.seed;
      s.goal=frame.goal;s.limit=frame.limit;s.tick=frame.tick;s.time=s.tick*S.STEP;
      if(cut){
        for(const list of [s.traces,s.flares,s.rockets,s.alerts,s.bursts,sounds])list.length=0;
        for(const j of pilots){j.trail=[];j.firingAtYou=0;}
      }
      for(let n=0;n<pilots.length;n++){
        const j=pilots[n],v=frame.pilots[n];
        Object.assign(j,v);
        j.respawn=team?v.respawn:j.health?0:frame.pause*S.STEP;
        j.locked=j.lock>0?pilots[team?v.locked:1-n]:null;
        if(team)j.gas=S.clamp(v.fuel/j.fit.fuel,0,1);
        if(j.respawn){j.trail=[];j.firingAtYou=0;}
        if(!frame.pause&&!j.respawn){
          const axes=S.axesOf(j);
          j.trail.push({p:v.p,r:axes[0],f:axes[2]});
          if(j.trail.length>42)j.trail.shift();
        }
      }
      s.near=s.u.near;s.auto=s.u.auto;s.winner=frame.winner;s.ended=frame.ended;s.reason=frame.reason;
      s.interval=team?0:frame.pause*S.STEP;
      if(team){
        s.points=[frame.points[side],frame.points[1-side]];
        if(frame.flags){
          s.flags=[frame.flags[side],frame.flags[1-side]];
          pilots.forEach((j,i)=>{j.captures=frame.captures?.[i]||0;});
        }
        if(s.mode==='circuit'){
          s.passed=s.gate=s.u.gate;s.chain=s.u.chain;s.perfect=s.u.perfect;
          s.missed=s.u.missed;s.recovering=s.u.recovering;s.score=s.gate*100;
        }else s.score=s.u.kills*500+(s.u.captures||0)*1200;
        if(s.u.loss)s.lastLoss=s.u.loss;
      }
      s.rockets=frame.rockets.map(v=>{
        const old=s.rockets.find(m=>m.key===v.key),path=old?.path||[];
        path.push(v.p);if(path.length>24)path.shift();
        const elapsed=(frame.tick-prev.tick)*S.STEP;
        const v0=old&&elapsed>0?mul(sub(v.p,old.to),1/elapsed):null;
        const velocity=v0&&S.length(v0)>100&&S.length(v0)<750?v0:old?.velocity||
          mul(S.unit(sub(pilots[v.target??(1-v.owner)].p,v.p)),412);
        return {...v,target:v.target??(1-v.owner),path,velocity,from:old?.to||v.p,to:v.p};
      });
      if(!team&&frame.events.some(e=>e.kind==='boom'&&e.id===seat)&&
         frame.events.some(e=>e.kind==='damage'&&e.id===seat)){
        const missile=frame.events.some(e=>e.kind==='impact'&&e.id===seat);
        s.lastLoss={attacker:pilots[other].id,tick:frame.tick,method:missile?'missile':'gun'};
      }
      motion?.push(frame,cut,now);
      for(const e of frame.events)event(e);
      if(sounds.length>12)sounds.splice(0,sounds.length-12);
      for(const list of [s.bursts,s.flares,s.traces])if(list.length>48)list.splice(0,list.length-48);
    }
    function sample(dt,play){
      if(!next)return null;
      const k=Math.min(1,(performance.now()-stamp)/Math.max(16,(next.tick-prev.tick)*1000/60));
      const smooth=motion?.windowAt(dt);
      for(let i=0;i<pilots.length;i++){
        const j=pilots[i],win=motion&&i!==seat?smooth:null;
        let a=(win?.a||prev).pilots[i],b=(win?.b||next).pilots[i];
        if(Math.abs(wrap(b.pitch-a.pitch))>1.8||Math.abs(wrap(b.yaw-a.yaw))>1.8||!!a.respawn!==!!b.respawn||!!b.respawn!==!!next.pilots[i].respawn||S.length(sub(a.p,b.p))>180)a=b=next.pilots[i];
        const blend=win?.k??k;
        j.hit=Math.max(0,j.hit-dt);
        j.p=vec(a.p,b.p,blend);
        j.yaw=a.yaw+wrap(b.yaw-a.yaw)*blend;
        j.pitch=a.pitch+wrap(b.pitch-a.pitch)*blend;
        j.bank=mix(a.bank,b.bank,blend);j.speed=mix(a.speed,b.speed,blend);
        j.recoverRoll=mix(a.recoverRoll||0,b.recoverRoll||0,Math.min(1,blend));
        if(a.spin>=b.spin)j.spin=Math.max(0,mix(a.spin,b.spin,blend));
        j.v=mul(basis(j.yaw,j.pitch)[2],j.speed);
      }
      motion?.project(performance.now());
      s.sight=s.interval||s.mode==='circuit'?null:S.contact(s);
      s.warning=null;
      for(const r of s.rockets){
        r.p=vec(r.from,r.to,k);
        if((team?r.target!==seat:r.owner!==other)||!r.homing)continue;
        const alert=S.threat(s.u,r.p,r.velocity,pilots[r.owner],true);
        if(r.born!=null){
          const shown=Math.max(r.born,Math.round(mix(prev.tick,next.tick,k)));
          alert.dial=S.timing(s.seed,r.key,r.born,shown,true);
        }
        s.warning=S.soonest(s.warning,alert);
      }
      for(const f of s.flares){
        f.path.push(f.p);if(f.path.length>24)f.path.shift();
        f.p=add(f.p,f.v,dt);f.v[1]-=70*dt;
      }
      for(const list of [s.traces,s.bursts,s.alerts,s.flares]){
        for(let i=list.length-1;i>=0;i--)if((list[i].life-=dt*(list[i].kind==='spark'?6:1))<=0)list.splice(i,1);
      }
      s.hitMark=Math.max(0,s.hitMark-dt);s.rumble=Math.max(0,s.rumble-dt);
      sounds.splice(0).forEach(play);
      s.win=s.winner===(team?side:seat);
      return s;
    }
    return {push,sample,command:motion?.command,sent:motion?.sent};
  }
  root.DuelScreen={create};
})(window);
