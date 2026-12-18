/* Present the last two authoritative frames with one packet of interpolation.
   Trails, particles and audio cues are cosmetic. No client predicts a hit. */
(function(root){
  'use strict';
  function create(seat,opponent){
    const S=root.WingSim,{mix,add,sub,mul,wrap,basis}=S;
    const other=1-seat;
    let s=S.start(1,'combat'),prev=null,next=null,stamp=0;
    s.mode='duel';s.enemies.length=1;s.actors=[s.u,s.enemies[0]];
    const pilots=seat===0?s.actors:[s.enemies[0],s.u];
    s.enemies[0].name=opponent.slice(0,12);
    const sounds=[];
    const vec=(a,b,t)=>b.map((v,i)=>mix(a[i],v,t));
    function event(e) {
      const mine=e.id===seat,j=pilots[e.id];
      const cue=k=>sounds.push(k);
      const puff=(p,size,kind='fire',motion=null)=>s.bursts.push({p,size,kind,life:1,motion});
      switch(e.kind){
        case 'gun':
          s.traces.push({from:e.from,to:e.to,friendly:mine,life:mine?.075:.13});
          if(mine){cue('gun');s.shots++;}else j.firingAtYou=s.time+1.12;
          if(e.hit)puff(e.to,5,'spark');
          break;
        case 'damage':
          j.hit=.075;
          if(mine){s.rumble=.18;cue('damage');}
          else{s.hitMark=.16;cue('hit');}
          break;
        case 'boom':
          puff(e.p,55,'fire',j.v.slice());cue('boom');if(mine)s.rumble=.58;
          else if(s.u.health){s.confirmed={at:s.time,name:j.name};cue('kill');}
          break;
        case 'impact':puff(e.p,23);break;
        case 'launch':
          if(mine){s.missilesFired++;cue('launch');}else cue('warning');
          break;
        case 'roll':case 'locked':if(mine)cue(e.kind);break;
        case 'dodge':if(mine)s.alerts=[{key:'dodge',life:1.2,good:true}];break;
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
      const now=performance.now();
      const cut=!next||next.pass!==frame.pass||frame.tick-next.tick>12||now-stamp>250;
      prev=cut?frame:next;next=frame;stamp=now;
      s.goal=frame.goal;s.limit=frame.limit;s.tick=frame.tick;s.time=s.tick*S.STEP;
      if(cut){
        for(const list of [s.traces,s.flares,s.rockets,s.alerts,s.bursts,sounds])list.length=0;
        for(const j of pilots){j.trail=[];j.firingAtYou=0;}
      }
      for(let n=0;n<2;n++){
        const j=pilots[n],v=frame.pilots[n];
        Object.assign(j,v);
        j.respawn=j.health?0:frame.pause*S.STEP;
        j.locked=j.lock>0?pilots[1-n]:null;
        if(!frame.pause){
          const axes=S.axesOf(j);
          j.trail.push({p:v.p,r:axes[0],f:axes[2]});
          if(j.trail.length>42)j.trail.shift();
        }
      }
      s.near=s.u.near;s.auto=s.u.auto;s.winner=frame.winner;s.ended=frame.ended;s.reason=frame.reason;
      s.interval=frame.pause*S.STEP;
      s.rockets=frame.rockets.map(v=>{
        const old=s.rockets.find(m=>m.key===v.key),path=old?.path||[];
        path.push(v.p);if(path.length>24)path.shift();
        const elapsed=(frame.tick-prev.tick)*S.STEP;
        const v0=old&&elapsed>0?mul(sub(v.p,old.to),1/elapsed):null;
        const velocity=v0&&S.length(v0)>100&&S.length(v0)<750?v0:old?.velocity||
          mul(S.unit(sub(pilots[1-v.owner].p,v.p)),412);
        return {...v,path,velocity,from:old?.to||v.p,to:v.p};
      });
      for(const e of frame.events)event(e);
      if(sounds.length>12)sounds.splice(0,sounds.length-12);
      for(const list of [s.bursts,s.flares,s.traces])if(list.length>48)list.splice(0,list.length-48);
    }
    function sample(dt,play){
      if(!next)return null;
      const k=Math.min(1,(performance.now()-stamp)/Math.max(16,(next.tick-prev.tick)*1000/60));
      for(let i=0;i<2;i++){
        const j=pilots[i],a=prev.pilots[i],b=next.pilots[i];
        j.hit=Math.max(0,j.hit-dt);
        j.p=vec(a.p,b.p,k);
        j.yaw=a.yaw+wrap(b.yaw-a.yaw)*k;
        for(const key of ['pitch','bank','speed'])j[key]=mix(a[key],b[key],k);
        if(a.spin>=b.spin)j.spin=mix(a.spin,b.spin,k);
        j.v=mul(basis(j.yaw,j.pitch)[2],j.speed);
      }
      s.sight=s.interval?null:S.contact(s);
      s.warning=null;
      for(const r of s.rockets){
        r.p=vec(r.from,r.to,k);
        if(r.owner!==other||!r.homing)continue;
        s.warning=S.soonest(s.warning,S.threat(s.u,r.p,r.velocity,pilots[other],true));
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
      s.win=s.winner===seat;
      return s;
    }
    return {push,sample};
  }
  root.DuelScreen={create};
})(window);
