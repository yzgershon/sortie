/* SHAHAK · arcade physics. Distances and throttle are tuned for a short game.
   No navigation, geographic or real-world aircraft data is used here.
   Coordinates: x right, y up, z ahead. One fixed step per tick on every device. */
(function (root) {
  'use strict';
  const PI = Math.PI, TAU = 2*PI, STEP = 1/60, ROUND = 90, GOAL = 5;
  const {sin,cos,sqrt,hypot,abs,min,max,atan2,round} = Math;
  const clamp = (v,lo,hi)=>min(hi,max(lo,v));
  const mix = (a,b,t)=>a+(b-a)*t;
  const wrap = a=>atan2(sin(a),cos(a));
  const add = (p,q,k=1)=>[p[0]+q[0]*k,p[1]+q[1]*k,p[2]+q[2]*k];
  const sub = (p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]];
  const mul = (p,k)=>[p[0]*k,p[1]*k,p[2]*k];
  const dot = (a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const length = v=>sqrt(dot(v,v));
  const unit = v=>mul(v,1/(length(v)||1));
  const cross = (a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  function basis(yaw, pitch, bank=0) {
    const s=sin(yaw), c=cos(yaw), a=sin(pitch), b=cos(pitch), k=cos(bank), j=sin(bank);
    return [[c*k+s*a*j,-b*j,-s*k+c*a*j], [c*j-s*a*k,b*k,-s*j-c*a*k], [s*b,a,c*b]];
  }
  function local(p,axes,x,y,z) {
    return add(add(add(p,axes[0],x),axes[1],y),axes[2],z);
  }
  function rng(seed) {
    let state = seed>>>0;
    return function () {
      state = (Math.imul(state,1664525)+1013904223)>>>0;
      return state/4294967296;
    };
  }
  function hash(x,z) {
    let n = Math.imul(x,1588635695)^Math.imul(z,1177668019);
    n = Math.imul(n^n>>>15,0x7feb352d);
    return ((n^n>>>16)>>>0)/4294967296;
  }
  function noise(x,z) {
    const i=Math.floor(x),j=Math.floor(z);
    let a=x-i,b=z-j;
    a=a*a*(3-2*a); b=b*b*(3-2*b);
    return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b);
  }
  // A fictional sandstone gulf. Shared by collision, AI and terrain meshes.
  function coast(z) { return 450+sin(z*.00144)*520+sin(z*.0036+.4)*175+sin(z*.0085)*62; }
  // A decorative, fictional field in the gulf. Coordinates are in local
  // game units. Keep the same flat surface for drawing and collisions.
  const field={x:102,z:865,y:73};
  const sheds=[-358,-270,-182,178,266,354];
  function ground(x,z) {
    const beach = coast(z)-x;
    if (beach<0) return max(-110,beach*.15);
    const warp=270*noise(x*.0018,z*.0018);
    const ridge=1-abs(noise((x+warp)*.0012,z*.0011)*2-1);
    const wide=noise((x-1304)*.00080,(z+2280)*.00072);
    const g=max(0,wide-.08)*380*(.55+ridge*ridge*.72);
    const shale=noise(x*.003,z*.003)*49+noise(x*.007,z*.007)*26;
    const mesa=clamp((g-103)*.048,0,1)*89;
    const layer=clamp((g-186)*.07,0,1)*64;
    const height=min(beach*.63,(g+mesa+layer+shale)*min(1,beach/510));
    const apron=max(abs(x-field.x)-236,abs(z-field.z)-675);
    return apron<145?mix(field.y,height,clamp(apron/145,0,1)):height;
  }
  // Collision samples the same diagonal and vertex heights as the mesh.
  // Cache vertex samples so nearby planes share the same three lookups.
  const grid=Object.freeze({step:68,side:253,mid:126});
  const heights=new Float32Array(grid.side*grid.side).fill(NaN);
  function terrainVertex(col,row) {
    const {mid,side,step}=grid;
    if(abs(col)>mid||abs(row)>mid)return ground(col*step,row*step);
    const k=(row+mid)*side+col+mid;
    if(Number.isNaN(heights[k]))heights[k]=ground(col*step,row*step);
    return heights[k];
  }
  function surface(x,z){
    const X=x/grid.step,Z=z/grid.step,c=Math.floor(X),r=Math.floor(Z);
    const u=X-c,v=Z-r;
    const b=max(0,terrainVertex(c+1,r)),d=max(0,terrainVertex(c,r+1));
    if(u+v<=1)return (1-u-v)*max(0,terrainVertex(c,r))+u*b+v*d;
    return (u+v-1)*max(0,terrainVertex(c+1,r+1))+(1-u)*d+(1-v)*b;
  }
  function floor(x,z) {
    const dx=x-field.x,dz=z-field.z;
    if(abs(dx-136)<27&&sheds.some(v=>abs(dz-v)<32))return field.y+13;
    if(abs(dx-131)<12&&abs(dz)<12)return field.y+41;
    return surface(x,z);
  }
  const names = ['KITE','ONYX','LYNX','MICA','ECHO'];
  const axesOf = jet=>basis(jet.yaw,jet.pitch,jet.bank);
  function jet(id,p,yaw) {
    return {id,name:id<0?'YOU':names[id],p,yaw,pitch:0,bank:0,speed:170,v:[0,0,170],
      health:100,kills:0,respawn:0,boost:false,trail:[],cool:0,safe:0,hit:0};
  }
  function start(seed=1,mode='combat') {
    const rand=rng(seed);
    const u=jet(-1,[-310,640,-1320],0);
    Object.assign(u,{heat:0,cooling:false,gas:1,ammo:300,missiles:4,flareCount:5,flareWait:0,
      lock:0,locked:null,missileWait:0,reload:0,support:0,shield:0,turn:0,climb:0,spin:0,rollWait:0,rollRate:0});
    const s = {seed,mode,rand,u,time:0,tick:0,limit:ROUND,goal:GOAL,score:0,streak:0,dead:0,
      shots:0,hits:0,missilesFired:0,dodges:0,combo:0,ended:false,win:false,reason:'',
      enemies:[],rockets:[],traces:[],bursts:[],flares:[],alerts:[],events:[],
      rumble:0,hitMark:0,warning:null,threatIn:11,near:0,elapsed:0,auto:false,
      gates:[],gate:0,passed:0,boostTime:0,missed:0,recovering:false};
    if(mode==='circuit') {
      // An unbroken route with gradual changes in elevation and direction.
      let p=[-310,640,-880], heading=0;
      const bend=.50+rand()*.09,altitude=rand()*2.6;
      for(let i=0;i<18;i++) {
        s.gates.push({p:p.slice(),yaw:heading,r:100});
        heading=sin(.58*i)*bend+i*.41;
        p=add(p,basis(heading,0)[2],565);
        p[1]=max(surface(p[0],p[2])+180,605+sin(i*.8+altitude)*119);
      }
      s.goal=s.gates.length;s.limit=110;
    } else {
      const entry=[[12,3,625,.05],[1150,260,1740,1.12],[-1340,-120,1590,-.97],
        [2040,580,-520,-.9],[-1170,275,-1850,1.1]];
      entry.forEach((d,id)=>{
        const offset=id?[720*(rand()-.5),215*(rand()-.5),600*(rand()-.5)]:[0,0,0];
        const bot=jet(id,add(add(u.p,d),offset),d[3]+(rand()-.5)*(id?.67:.09));
        bot.phase=TAU*rand();
        bot.speed=id===0?160:168+rand()*40; bot.cool=4+rand()*3;
        bot.pursuit=0;bot.launch=6+rand()*6;bot.evasion=0;bot.cooldown=0;
        s.enemies.push(bot);
      });
    }
    s.actors=[u,...s.enemies];
    return s;
  }
  function event(s,type,data) { s.events.push({type,data}); }
  function notify(s,key,arg,good=true) {
    s.alerts.unshift({key,arg,good,life:1.95});
    if (s.alerts.length>3) s.alerts.pop();
  }
  function burst(s,p,size,kind='fire') {
    s.bursts.push({p:p.slice(),size,kind,life:1});
    if (s.bursts.length>38) s.bursts.shift();
  }
  function finish(s,reason) {
    if(s.ended)return;
    s.ended=true; s.reason=reason;
    s.win=reason==='victory'||reason==='finish';
    if(s.win) s.score+=round(max(0,s.limit-s.time)*6)+s.u.health*2;
    s.score=max(0,round(s.score));event(s,'end',s.win);
  }
  function down(s,target,attacker,method) {
    if(target.respawn || s.ended) return;
    burst(s,target.p,50);
    target.health=0;target.respawn=target===s.u?2.1:4.6;
    target.trail=[]; event(s,'boom',target===s.u);
    if(attacker && attacker!==target) {
      attacker.kills++;
      if(attacker===s.u) {
        s.streak++; s.combo=min(4,s.combo+1);
        const bonus=500+60*(s.combo-1)+(method==='gun'?80:0);
        s.score+=bonus; s.boostTime=10;
        notify(s,'kill',bonus);
        if(s.streak===2||s.streak===4) {
          s.u.support=min(2,s.u.support+1);notify(s,'supply',s.streak);event(s,'earned');
        }
        if(attacker.kills>=s.goal) finish(s,'victory');
      } else if(attacker.kills>=s.goal) finish(s,'defeat');
    }
    if(target===s.u) {
      s.dead++; s.streak=0;s.combo=0;
      s.u.locked=null;s.u.lock=0;s.sight=null;s.auto=false;
      s.rumble=.65;notify(s,method==='ground'?'ground':'down',null,false);
      if(s.mode==='circuit') {s.score=max(0,s.score-100);s.recovering=false;}
    }
  }
  function damage(s,target,amount,owner,method) {
    if(target.respawn||target.safe>0)return;
    const actual=min(amount,target.health);
    target.health-=actual;target.hit=.18;
    if(owner===s.u) {
      s.hitMark=.16;s.score+=actual;
      event(s,'hit');s.hits++;
      if(target.id>0&&target.cooldown<=0&&target.health<76){
        target.evasion=1.4;target.cooldown=5;target.breakSide=s.rand()>.5?1:-1;
      }
    }
    if(target===s.u) { s.rumble=.18; event(s,'damage'); }
    if(target.health<=0)down(s,target,owner,method);
  }
  function revive(s,j) {
    const player=j===s.u;
    let yaw=j.yaw,p;
    if (player) {
      if(s.mode==='circuit') {
        const gate=s.gates[s.gate];
        yaw=gate.yaw;p=add(gate.p,basis(yaw,0)[2],-440);
      } else {
        const enemy=s.enemies.find(e=>!e.respawn);
        yaw=enemy?atan2(enemy.p[0],enemy.p[2]):atan2(-j.p[0],-j.p[2]);
        p=enemy?add(enemy.p,basis(yaw,0)[2],-1200):[-310,640,-1320];
        p[1]=clamp(p[1]+90,650,1220);
        yaw+=j.kills%2?.26:-.26;
      }
      Object.assign(j,{missiles:3,flareCount:4,ammo:300,reload:0,turn:0,climb:0,spin:0,
        rollWait:0,rollRate:0,flareWait:0,shield:0,cooling:false,heat:0,missileWait:0});
    } else {
      // A returning pilot rejoins the fight from the perimeter, never
      // materializing directly in the player's sights.
      const a=s.u.yaw+.85+s.rand()*(TAU-1.7);
      const anchor=[s.u.p[0]*.6,630+s.rand()*450,s.u.p[2]*.6];
      p=add(anchor,basis(a,0)[2],1590+s.rand()*460);
      yaw=atan2(-p[0],-p[2])+.72*(s.rand()-.5);
      j.phase=TAU*s.rand();j.pursuit=0;j.launch=4+s.rand()*4;j.evasion=0;j.cooldown=0;
    }
    Object.assign(j,{p,yaw,pitch:0,bank:0,speed:170,v:mul(basis(yaw,0)[2],170),
      safe:player?2.5:1.1,health:100,hit:0,cool:2,respawn:0,trail:[]});
  }
  function outward(j) {
    const [x,,z]=j.p;
    return max(0,(hypot(x,z)-3800)/800)*clamp((sin(j.yaw)*x+cos(j.yaw)*z)/1250,0,1);
  }
  function move(s,j) {
    const axis=axesOf(j);
    j.v=mul(axis[2],j.speed);j.p=add(j.p,j.v,STEP);
    if(s.tick%3===0){
      j.trail.push({p:j.p,r:axis[0],f:axis[2]});
      if(j.trail.length>32)j.trail.shift();
    }
    if(j.p[1]<floor(j.p[0],j.p[2])+9)down(s,j,null,'ground');
  }
  function canUse(s,reward) {
    const j=s.u;
    if(s.ended||s.mode!=='combat'||!j.support||j.respawn)return false;
    if(reward===1)return j.health<100;
    if(reward===2)return j.ammo<300||j.missiles<4||j.flareCount<5;
    return reward===3&&!j.shield;
  }
  function support(s,reward){
    if(!canUse(s,reward))return;
    const j=s.u;
    j.support--;
    if(reward===1)j.health=min(100,j.health+45);
    if(reward===2)Object.assign(j,{ammo:300,missiles:4,flareCount:5,reload:0,missileWait:0,flareWait:0});
    if(reward===3) {
      j.shield=7;j.safe=7;
      s.warning=null;
    }
    notify(s,['','repair','resupply','shield'][reward]);event(s,'support');
  }
  function player(s,i) {
    const j=s.u,t=STEP;
    j.shield=max(0,j.shield-t);
    if(i.reward)support(s,i.reward);
    const radius=hypot(j.p[0],j.p[2]),home=wrap(atan2(-j.p[0],-j.p[2])-j.yaw);
    const returning=s.mode!=='circuit'&&(s.auto ? radius>4360||abs(home)>.45 : outward(j)>.15||radius>4650);
    if(returning&&!s.auto)notify(s,'return',null,false);
    s.auto=returning;
    const gas=i.brake?94:i.boost&&!j.cooling?295:183;
    j.boost=gas>200;
    j.speed=mix(j.speed,gas,t*(i.brake?2.7:1.5));
    j.heat=clamp(j.heat+t*(j.boost?.21:-.15),0,1);
    if(j.heat>=1) j.cooling=true;
    if(j.heat<.18)j.cooling=false;
    const k=clamp(181/j.speed,.69,1.32);
    const turn=returning?clamp(wrap(atan2(-j.p[0],-j.p[2])-j.yaw)*2,-1,1):clamp(i.x||0,-1,1);
    const lift=returning?clamp((690-j.p[1])/480-j.pitch*2.3,-1,1):clamp(i.y||0,-1,1);
    // A tap on an arrow key should give a small aiming correction.
    // Sustained pressure and full analog travel retain the full turn rate.
    const soften=(n,value)=>{
      if(!i.digital||returning||!value) { j[n]=0;return value; }
      const held=Math.sign(j[n])===Math.sign(value)?abs(j[n]):0;
      j[n]=Math.sign(value)*min(1,held+t*2.8);
      const slow=s.sight&&s.sight.facing>.987||i.lock;
      return value*(.26+.74*abs(j[n]))*(slow?.62:1);
    };
    j.turn=mix(j.turn,soften('keyTurn',turn),t*(turn?8.7:14));
    j.climb=mix(j.climb,soften('keyLift',lift),t*(lift?8:14));
    j.yaw=wrap(j.yaw+j.turn*t*1.27*k);
    j.pitch=clamp(j.pitch+j.climb*t*.96*k,-1.27,1.32);
    if(abs(lift)<.025) j.pitch*=1-t*.53;
    if(j.p[1]>2000) j.pitch=mix(j.pitch,-.34,t*clamp((j.p[1]-2000)*.025,0,6));
    j.bank=mix(j.bank,j.turn*1.08,t*5.4);
    j.rollWait=max(0,j.rollWait-t);
    if(i.roll&&!j.rollWait) {
      j.rollWait=2.4;j.spin=.9;j.rollRate=i.roll>0?1:-1;event(s,'roll');
    }
    if(j.spin>0)j.spin=max(0,j.spin-t);
    j.flareWait=max(0,j.flareWait-t);
    j.missileWait=max(0,j.missileWait-t);
    if(j.reload>0 && (j.reload-=t)<=0)j.ammo=300;
    if(j.missiles<4&&(s.tick%720===0)) j.missiles++;
    if(j.flareCount<5&&(s.tick%1020===0)) j.flareCount++;
    move(s,j);
    s.near=j.p[1]-floor(j.p[0],j.p[2]);
  }
  function rollAngle(j) {
    if(!j.spin)return j.bank;
    const t=1-j.spin/.9;
    return j.bank+j.rollRate*TAU*(t*t*(3-2*t));
  }
  function lineOfSight(a,b) {
    // Disallow locks through ridges at low level.
    if(min(a[1],b[1])>670)return true;
    for(let k=1;k<10;k++){
      const t=k*.1;
      if(floor(mix(a[0],b[0],t),mix(a[2],b[2],t))>mix(a[1],b[1],t))return false;
    }
    return true;
  }
  function contact(s) {
    const u=s.u,f=axesOf(u)[2];
    let best=null,quality=0;
    for(const j of s.enemies) {
      if(j.respawn||j.safe)continue;
      const d=sub(j.p,u.p),range=length(d),facing=dot(d,f)/max(1,range);
      if(facing<.928||range>2450||!lineOfSight(j.p,u.p))continue;
      const v=facing-range*.000005+(j===u.locked?.006:0);
      if(v>quality){best={j,d,range,facing};quality=v;}
    }
    return best;
  }
  function rocket(s,owner,target) {
    const d=sub(target.p,owner.p),axis=axesOf(owner);
    s.rockets.push({owner,target,p:local(owner.p,axis,s.missilesFired%2?3:-3,-1,2),
      dir:unit(add(unit(d),axis[2],.5)),speed:owner===s.u?500:310,path:[],age:0,life:7});
    if(owner===s.u||target===s.u)event(s,owner===s.u?'launch':'warning');
    if(owner===s.u){ s.missilesFired++;s.shots++; }
  }
  function flyMissiles(s) {
    s.warning=null;
    for(let n=s.rockets.length-1;n>=0;n--) {
      if(s.ended)break;
      const m=s.rockets[n],e=m.target;
      m.life-=STEP;m.age+=STEP;
      const friendly=m.owner===s.u;
      if(e && (e.respawn||e.safe)) m.target=null;
      if(m.target) {
        const d=sub(e.p,m.p),dist=length(d);
        if(dist<24) {
          damage(s,e,friendly?105:36,m.owner,'missile');
          burst(s,m.p,19);s.rockets.splice(n,1);continue;
        }
        const est=unit(add(d,e.v,min(.85,dist/m.speed*.6)));
        m.dir=unit(add(m.dir,sub(est,m.dir),min(.45,STEP*8.6)));
        if(e===s.u&&(!s.warning||s.warning.dist>dist))s.warning={dist,angle:wrap(atan2(-d[0],-d[2])-e.yaw)};
        if(e===s.u&&dist<130&&e.spin>.2&&e.spin<.77) {
          s.warning=null;
          m.target=null;m.life=.8; s.dodges++;s.score+=55;notify(s,'dodge',55);
        }
      }
      if(s.tick%2===0){m.path.push(m.p);if(m.path.length>27)m.path.shift();}
      m.p=add(m.p,m.dir,m.speed*STEP);
      m.speed=min(friendly?720:435,m.speed+STEP*103);
      if(m.life<=0||m.p[1]<floor(m.p[0],m.p[2])) {
        burst(s,m.p,7);s.rockets.splice(n,1);
      }
    }
  }
  function flare(s) {
    let count=0;
    for(const missile of s.rockets)if(missile.target===s.u){
      missile.target=null;missile.life=1.25;
      missile.dir=unit(add(missile.dir,[.6,-.6,0]));
      count++;
    }
    if(count){s.dodges+=count;s.score+=45;notify(s,'dodge',45);}
    s.u.flareCount--;s.u.flareWait=2;
    const axes=axesOf(s.u);
    for(let k=0;k<12;k++) {
      const v=local([0,0,0],axes,(k%2?1:-1)*(57+k*7),cos(k*3.4)*51-28,-22-k*3);
      s.flares.push({p:s.u.p,v,life:1.45,path:[]});
    }
    event(s,'flare');
  }
  function weapons(s,i) {
    const j=s.u, c=contact(s);
    s.sight=c;
    if(i.flare && !j.flareWait && j.flareCount>0)flare(s);
    if(i.lock&&!j.missileWait&&j.missiles) {
      if(!c||c.j!==j.locked){j.lock=0;j.locked=c&&c.j;}
      if(c) {
        const old=j.lock;
        j.lock=min(1,j.lock+STEP*(c.facing>.982?1.65:1.07));
        if(j.lock===1&&old<1)event(s,'locked');
      }
    } else {
      if(j.lock===1&&c&&c.j===j.locked&&!j.missileWait&&j.missiles) {
        rocket(s,j,c.j);
        j.missiles--;j.missileWait=1.1;
      }
      j.lock=0;j.locked=null;
    }
    if(!i.fire||j.cool>0||j.ammo<=0)return;
    j.cool=.061;j.ammo--;s.shots++;
    if(!j.ammo)j.reload=2.6;
    const axes=axesOf(j);
    const from=local(j.p,axes,j.ammo%2?1.8:-1.8,-.24,5);
    const hit=c&&c.range<1380&&c.facing>cos(.046+min(.055,23/c.range));
    const to=hit?c.j.p:local(from,axes,sin(s.tick*8)*12,cos(s.tick*4)*12,1270);
    s.traces.push({from,to,life:.075,friendly:true});
    event(s,'gun');
    if(hit) {
      damage(s,c.j,8,j,'gun');burst(s,c.j.p,5,'spark');
    }
  }
  // Free-for-all. Pilots keep their choice for a few seconds. Picking a
  // mark on each tick would make them oscillate between nearby opponents.
  function quarry(s,j) {
    let choice=s.actors[j.mark];
    if(j.pursuit>0&&choice&&!choice.respawn&&!choice.safe)return choice;
    const f=axesOf(j)[2];
    let best=Infinity;
    choice=null;
    for(let i=0;i<s.actors.length;i++){
      const other=s.actors[i];
      if(other===j||other.respawn||other.safe)continue;
      const d=sub(other.p,j.p),range=length(d),heading=dot(unit(d),f);
      const bias=other===s.u?(j.id===4?-950:250):0;
      const priority=range+680*(1-heading)+bias+s.rand()*770-other.kills*90;
      if(priority<best){choice=other;j.mark=i;best=priority;}
    }
    j.pursuit=4+s.rand()*5;
    return choice;
  }
  function bot(s,j) {
    const age=s.time,phase=j.phase;
    j.pursuit-=STEP;j.launch-=STEP;j.cooldown-=STEP;j.evasion-=STEP;
    const target=quarry(s,j);
    const d=sub(target?target.p:[0,680,0],j.p),dist=length(d);
    const edge=hypot(j.p[0],j.p[2]);
    const facing=dot(unit(d),axesOf(j)[2]);
    const pattern=sin(age*.46+phase);
    const entering=age<(j.id===0?3.8:2.4)&&j.id<3;
    let wish=j.yaw,up=0;
    if(entering) {
      wish=(j.id===0?0:j.id===1?.62:-.63)+.12*sin(age*1.2+phase);
      up=.06*cos(age+phase);
    } else {
      if(edge>4020)wish=atan2(-j.p[0],-j.p[2]);
      else if(dist<330)wish=j.yaw+.78*(j.id%2?1:-1);
      else if(dist<790&&facing<-.60&&j.id!==4)wish=j.yaw+.53*sin(age*1.2+phase);
      else wish=atan2(d[0],d[2])+pattern*(dist>1300?.14:.34);
      const h=clamp((target?.p[1]||670)+sin(age*.55+phase)*155,425,1550);
      up=clamp((h-j.p[1])/500,-.49,.53);
    }
    if(j.evasion>0){
      wish=j.yaw+j.breakSide*.97;
      up=j.p[1]<600?.43:-.35;
    }
    const terrain=floor(j.p[0]+sin(j.yaw)*260,j.p[2]+cos(j.yaw)*260);
    if(j.p[1]<terrain+135)up=.7;
    const steer=clamp(wrap(wish-j.yaw),-.74,.74);
    j.yaw=wrap(j.yaw+steer*STEP);j.pitch=mix(j.pitch,up,2*STEP);
    j.bank=mix(j.bank,steer*1.18,3*STEP);
    j.speed=mix(j.speed,j.evasion>0?277:entering?156:dist>1580?239:174+pattern*34,STEP);
    j.boost=j.speed>205;
    move(s,j);
    if(!target||j.evasion>0||j.respawn||j.safe||j.cool||!lineOfSight(j.p,target.p))return;
    const player=target===s.u;
    if(dist>550&&dist<1820&&facing>.74&&j.launch<=0&&(!player||s.threatIn<=0)) {
      rocket(s,j,target);
      if(player)s.threatIn=10+s.rand()*4;
      j.launch=8+s.rand()*7;j.cool=1.1;return;
    }
    if(facing>.93&&dist<1050){
      const hit=player?!target.spin&&abs(target.turn)<.76&&s.rand()>.28:s.rand()>.19;
      const to=hit?target.p:add(target.p,[55,40,-20]);
      s.traces.push({from:j.p,to,life:.13,friendly:false});
      j.cool=.50+s.rand()*.47;
      if(hit)damage(s,target,player?10:17,j,'gun');
    }
  }
  function circuit(s,prior) {
    const g=s.gates[s.gate],f=basis(g.yaw,0)[2],d=sub(s.u.p,g.p),distance=length(d);
    const along=dot(d,f);
    // A miss returns the player to the last approach. No need to turn
    // around twice to cross a hoop from its original direction.
    if(along>=0&&dot(sub(prior,g.p),f)<0&&distance<g.r) {
      const bonus=100+round((1-distance/g.r)*100);
      s.score+=bonus;s.passed++;s.gate++;event(s,'gate');notify(s,'gate',bonus);
      if(s.gate===s.goal)finish(s,'finish');
    } else if(along>35||distance>1060) {
      s.missed++;s.recovering=true;s.u.respawn=1.3;s.u.trail=[];
      s.score=max(0,s.score-60);s.auto=false;
      event(s,'miss');
    }
  }
  function tick(s,i={}) {
    s.events.length=0;
    if(s.ended)return;
    s.tick++;s.time=s.tick*STEP;
    s.rumble=max(0,s.rumble-STEP);s.hitMark=max(0,s.hitMark-STEP);
    s.threatIn-=STEP;s.boostTime-=STEP;
    if(s.boostTime<0)s.combo=0;
    for (const a of s.flares) {
      if(s.tick%2===0){a.path.push(a.p);if(a.path.length>15)a.path.shift();}
      a.p=add(a.p,a.v,STEP);a.v[1]-=70*STEP;
    }
    for(const list of [s.alerts,s.bursts,s.flares,s.traces]) {
      for(let n=list.length-1;n>=0;n--) if((list[n].life-=STEP*(list[n].kind==='spark'?6:1))<=0)list.splice(n,1);
    }
    for(const j of s.actors) {
      if(s.ended)break;
      j.cool=max(0,j.cool-STEP);j.safe=max(0,j.safe-STEP);j.hit=max(0,j.hit-STEP);
      if(j.respawn>0){
        if((j.respawn-=STEP)<=0){revive(s,j);if(j===s.u)s.recovering=false;}
        continue;
      }
      if(j===s.u){
        const prior=j.p;
        player(s,i);
        if(!j.respawn){
          if(s.mode==='circuit')circuit(s,prior);else weapons(s,i);
        }
      } else bot(s,j);
    }
    if(!s.ended)flyMissiles(s);
    if(s.time>=s.limit) {
      const rival=s.enemies.reduce((v,e)=>max(v,e.kills),0);
      if(s.mode==='circuit')finish(s,'time');
      else finish(s,s.u.kills>rival?'victory':s.u.kills===rival?'draw':'defeat');
    }
  }
  const api={PI,TAU,STEP,ROUND,GOAL,clamp,mix,wrap,add,mul,dot,sub,length,unit,cross,basis,
    axesOf,local,rng,noise,hash,ground,coast,field,sheds,rollAngle,start,tick,contact,canUse,player,floor,grid,terrainVertex,surface};
  root.WingSim=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
