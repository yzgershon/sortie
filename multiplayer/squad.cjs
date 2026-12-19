'use strict';
// Private staging room and flight clock shared by the Worker and loopback QA.
// Only the transport knows the sign-in identity. The server gives each pilot
// an opaque owner key and only publishes callsigns and game information.
const Match=require('./team-match.cjs');
const S=require('../arcade/sim.js');
const {neutral,validControl,REJOIN}=require('./room.cjs');
const CAPACITY=8,BRIEFING=240000,RESULT=42000;
const CALLS=['VIPER','KITE','ONYX','LYNX','MICA','ECHO','HAWK','NOVA'];
function outfit(value){
  if(!value||![0,1,2,4,5,6,7].includes(value.plane)||!Number.isInteger(value.paint)||
     value.paint<0||value.paint>=6||!Array.isArray(value.kit)||value.kit.length!==3)return null;
  const kit=S.kit(value.kit);
  if(!kit.every((n,i)=>n===value.kit[i]))return null;
  return {plane:value.plane,paint:value.paint,kit};
}
class Squad {
  constructor(send,now,deadline,seed,direct=false){
    this.send=send;
    this.id=globalThis.crypto.randomUUID();
    this.deadline=deadline;
    this.until=Math.min(now+BRIEFING,deadline-5000);
    this.direct=direct;this.size=direct?1:3;this.kind=direct?'dogfight':'quick';
    this.phase='lobby';this.seed=seed;
    this.area=0;this.forms=[0,0];this.captain=0;
    this.seats=Array(CAPACITY).fill(null);this.online=false;
    this.roster=[];this.match=null;
    this.stamp=-1;this.clock=0;
  }
  members(){return this.seats.filter(Boolean);}
  group(team){return this.members().filter(x=>x.team===team);}
  leader(team){return this.group(team).find(x=>x.here)?.seat;}
  remaining(now){return Math.max(0,Math.ceil((this.until-now)/1000));}
  launchable(){
    const all=this.members();
    return this.phase==='lobby'&&all.length===this.size*2&&this.group(0).length===this.size&&all.every(p=>p.here&&p.ready);
  }
  rematch(now){
    return this.phase==='result'&&this.deadline-now>20000&&this.members().every(p=>p.here&&!p.gone);
  }
  idle(){this.phase='idle';this.match=null;this.seats.fill(null);this.roster=[];}
  // Seat allocation happens before transport registration. Match indices
  // are compact and stay fixed even if someone left a gap in the lobby.
  admit(owner,create,now){
    this.advance(now);
    if(this.phase==='idle'||this.phase==='result')return -1;
    const existing=this.members().find(p=>p.owner===owner);
    if(existing)return existing.here?-9:existing.gone?-1:existing.seat;
    if(create===this.online||this.phase!=='lobby')return -1;
    const seat=this.seats.indexOf(null);
    if(seat<0||this.members().length>=this.size*2)return -6;
    const team=this.group(0).length>this.group(1).length?1:0;
    let name=CALLS[seat];
    if(this.members().some(p=>p.name===name))name='WING-'+(seat+1);
    this.seats[seat]={owner,seat,team,name,here:false,gone:false,ready:false,swap:false,again:false,slot:-1,last:now,
      plane:0,paint:0,kit:[2,2,2],lost:now};
    return seat;
  }
  bindPair(owners,now){
    this.admit(owners[0],true,now);this.online=true;
    this.admit(owners[1],false,now);
    for(const p of this.members()){p.here=true;p.lost=null;p.seq=-1;this.reset(p);}
    this.publish(now);
  }
  attach(seat,now){
    const p=this.seats[seat];
    p.here=true;p.lost=null;p.seq=-1;p.last=now;this.online=true;
    this.reset(p);
    if(this.match&&p.slot>=0)Match.setAway(this.match,p.slot,false);
    this.publish(now);
    if(this.match)this.send(seat,{type:'frame',id:this.id,game:Match.snapshot({...this.match,events:[]})});
  }
  reset(p){
    p.input=neutral();p.trigger=false;
    if(this.match&&p.slot>=0)Match.resetControls(this.match,p.slot);
  }
  detach(seat,now,leave=false){
    const p=this.seats[seat];if(!p?.here)return;
    p.here=false;p.lost=now;p.swap=false;this.reset(p);
    if(this.phase==='flight'&&p.slot>=0)Match.setAway(this.match,p.slot,true);
    if(this.phase==='count'){
      this.phase='lobby';this.roster=[];this.match=null;
      this.until=Math.min(now+60000,this.deadline-5000);
      for(const a of this.members()){a.slot=-1;a.ready=false;}
    }
    if(this.phase==='lobby')p.ready=false;
    if(leave||this.phase==='result')this.retire(p);
    if(this.phase==='lobby'&&this.captain===seat)this.captain=this.members().find(a=>a.here)?.seat??seat;
    this.advance(now);
    if(this.phase!=='idle')this.publish(now);
  }
  retire(p){
    if(this.phase==='lobby'){
      if(this.direct&&this.size===1){this.idle();return;}
      this.seats[p.seat]=null;
    }
    else if(this.phase==='result'){p.gone=true;p.again=false;}
    else if(this.phase==='flight'&&p.slot>=0){
      p.gone=true;Match.retire(this.match,p.slot);
    }
  }
  broadcast(packet){
    for(const p of this.seats)if(p?.here)this.send(p.seat,packet);
  }
  publish(now){
    this.stamp=this.remaining(now);
    const crew=this.members().map(({seat,team,name,here,ready,swap,plane,paint,kit,slot,gone,again})=>
      ({seat,team,name,here,ready,swap,plane,paint,kit:[...kit],slot,gone,again}));
    const common={type:'squad',protocol:2,id:this.id,phase:this.phase,left:this.stamp,crew,
      direct:this.direct,size:this.size,kind:this.kind,seed:this.seed,captain:this.captain,forms:[...this.forms],area:this.area,canStart:this.launchable(),canRematch:this.rematch(now)};
    for(const p of this.seats)if(p?.here)this.send(p.seat,{...common,seat:p.seat});
  }
  frame(){this.broadcast({type:'frame',id:this.id,game:{...Match.snapshot(this.match),acks:this.roster.map(p=>p.seq)}});}
  handle(seat,msg,now){
    const p=this.seats[seat];
    if(!p?.here||!msg||msg.id!==this.id||typeof msg.type!=='string')return;
    this.advance(now);if(this.phase==='idle')return;
    if(msg.type==='leave'){this.detach(seat,now,true);return;}
    if(msg.type==='neutral'){this.reset(p);return;}
    if(msg.type==='formation'){
      if(!['flight','lobby'].includes(this.phase)||this.leader(p.team)!==seat||
          ![0,1,2,3].includes(msg.form)||this.forms[p.team]===msg.form)return;
      this.forms[p.team]=msg.form;
      if(this.phase==='lobby')for(const a of this.group(p.team))a.ready=false;
      this.publish(now);return;
    }
    if(this.phase==='flight'&&msg.type==='controls'){
      if(!Number.isSafeInteger(msg.seq)||p.seq>=msg.seq||!validControl(msg.input))return;
      const i=msg.input;
      p.seq=msg.seq;p.trigger=p.trigger||i.fire;p.last=now;
      // Keep the first tap's sample together with the latched action. Only
      // an integer tick and missile ID may cross the transport boundary.
      const dial=p.input.flare?p.input.dial:i.flare&&Number.isSafeInteger(msg.dial?.tick)&&Number.isSafeInteger(msg.dial.key)
        ?{tick:msg.dial.tick,key:msg.dial.key}:null;
      p.input={...i,roll:i.roll||p.input.roll,flare:i.flare||p.input.flare,dial};
      return;
    }
    if(msg.type==='again'&&this.rematch(now)&&typeof msg.accept==='boolean'){
      p.again=msg.accept;
      // Everyone must opt in. Re-open the settings screen, never auto-start
      // or carry a pressed trigger, a ready vote, or an old frame into play.
      if(this.members().every(a=>a.again)){
        this.id=globalThis.crypto.randomUUID();
        this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>1;
        this.phase='lobby';this.match=null;this.roster=[];this.clock=0;
        this.until=Math.min(now+BRIEFING,this.deadline-5000);
        for(const a of this.members()){
          a.again=a.ready=a.swap=false;a.slot=-1;a.last=now;this.reset(a);
        }
      }
      this.publish(now);return;
    }
    if(this.phase!=='lobby')return;
    switch(msg.type){
      case 'start':
        if(this.captain!==seat||!this.launchable())return;
        this.roster=this.members();
        this.roster.forEach((a,i)=>{a.slot=i;a.swap=false;this.reset(a);});
        this.match=Match.create(this.seed,this.roster.map(({plane,paint,kit,team,name})=>({plane,paint,kit,team,name})),this.area,this.forms,this.kind);
        // A pre-v45 pilot cannot see the timing arc. Keep one rule for
        // everyone in an older room, and renegotiate after each rematch.
        // Flag rooms only accept crews with the updated controls.
        this.match.timedFlares=this.roster.every(a=>a.dialReady);
        this.phase='count';this.until=now+3000;
        break;
      case 'rules':{
        if(this.captain!==seat||!(msg.kind==='flag'?[2,3,4]:[1,2,3]).includes(msg.size)||typeof msg.kind!=='string'||!Object.hasOwn(Match.MODES,msg.kind)||
            this.group(0).length>msg.size||this.group(1).length>msg.size||this.size===msg.size&&this.kind===msg.kind)return;
        this.size=msg.size;this.kind=msg.kind;
        for(const a of this.members()){a.ready=false;a.swap=false;}
        break;
      }
      case 'settings':
        if(this.captain!==seat||![0,1,2].includes(msg.area)||this.area===msg.area)return;
        this.area=msg.area;
        for(const a of this.members())a.ready=false;
        break;
      case 'outfit':{
        const config=outfit(msg);
        if(!config)return;
        Object.assign(p,config,{ready:false});
        break;
      }
      case 'ready':{
        const config=outfit(msg);
        if(typeof msg.ready!=='boolean'||!config)return;
        if(msg.ready&&(this.kind==='flag'&&msg.protocol!==2||msg.size!==this.size||msg.kind!==this.kind||msg.area!==this.area||
            msg.team!==p.team||msg.formation!==this.forms[p.team]))return;
        Object.assign(p,config,{ready:msg.ready,swap:false,dialReady:msg.protocol===2});
        if(this.direct&&this.size===1&&this.launchable()){
          this.handle(this.captain,{type:'start',id:this.id},now);return;
        }
        break;
      }
      case 'switch':{
        const other=this.group(1-p.team);
        const asking=other.find(a=>a.here&&a.swap);
        p.ready=false;
        if(asking){asking.team=p.team;asking.swap=asking.ready=false;}
        else if(other.length>=this.size){p.swap=!p.swap;break;}
        p.team=1-p.team;p.swap=false;
        for(const a of this.members())a.swap=false;
        break;
      }
      default:return;
    }
    this.publish(now);
    if(this.phase==='count')this.frame();
  }
  advance(now){
    if(this.phase==='idle')return;
    if(now>=this.deadline){this.idle();return;}
    let dirty=false;
    for(const p of this.seats){
      if(p&&!p.gone&&!p.here&&p.lost!=null&&now-p.lost>=REJOIN){
        this.retire(p);dirty=true;
      }
    }
    if(this.online&&!this.seats.some(p=>p&&!p.gone&&(p.here||now-p.lost<REJOIN))){
      this.idle();return;
    }
    if(this.phase==='lobby'&&!this.seats[this.captain]?.here&&this.seats.some(p=>p?.here)){
      this.captain=this.members().find(p=>p.here).seat;dirty=true;
    }
    if(this.phase==='lobby'||this.phase==='result'){
      if(now>=this.until){this.idle();return;}
      if(dirty||this.remaining(now)!==this.stamp)this.publish(now);
      return;
    }
    if(this.phase==='count'){
      if(now<this.until){
        if(this.remaining(now)!==this.stamp)this.publish(now);
        return;
      }
      this.phase='flight';this.tickAt=now;this.clock=0;this.until=0;
      this.publish(now);
    }
    const m=this.match,was=m.tick;
    for(const p of this.roster)if(now-p.last>350&&(p.last!==-1||p.trigger)){this.reset(p);p.last=-1;}
    this.clock+=Math.min(250,Math.max(0,now-this.tickAt))*60;
    this.tickAt=now;
    while(this.clock>=1000&&!m.ended){
      this.clock-=1000;
      const inputs=this.roster.map(p=>p.trigger&&!p.input.fire?{...p.input,fire:true}:p.input);
      Match.step(m,inputs);
      for(const p of this.roster){p.input.roll=0;p.input.dial=null;p.input.flare=p.trigger=false;}
    }
    if(m.ended){
      this.phase='result';this.until=now+RESULT;
      this.frame();this.publish(now);return;
    }
    if(dirty)this.publish(now);
    if(Math.floor(was/3)!==Math.floor(m.tick/3))this.frame();
  }
}
module.exports={Squad,BRIEFING,CAPACITY,RESULT,outfit};
