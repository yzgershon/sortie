'use strict';
const randomUUID=()=>globalThis.crypto.randomUUID();
const Match=require('./match.cjs');
const SEATS=[0,1];
const REJOIN=15000,OFFER=60000,HANGAR=120000,COUNT=3000,END=120000;
const neutral=()=>({x:0,y:0,fire:false,lock:false,flare:false,boost:false,brake:false,roll:0,digital:true});
const keys=Object.keys(neutral());
const flying=phase=>phase==='count'||phase==='flight';
function validControl(data) {
  return data&&Object.keys(data).length===keys.length&&keys.every(key=>{
    const v=data[key];
    if(key==='x'||key==='y')return Number.isFinite(v)&&Math.abs(v)<=1;
    if(key==='roll')return [-1,0,1].includes(v);
    return typeof v==='boolean';
  });
}

// One room represents an already verified friend pair. The HTTP preview
// assigns the two synthetic seats. There are no identity fields in messages.
class Room {
  constructor(send,{timedFlares=false}={}) {
    this.timedFlares=timedFlares;
    this.send=send;
    this.online=[false,false];this.lastActivity=0;
    this.idle();
  }
  idle(notice='') {
    this.id='';this.phase='idle';this.from=-1;this.ready=[null,null];this.outfits=[null,null];this.again=[false,false];
    this.closed=[false,false];this.until=0;this.lostAt=null;this.notice=notice;
    this.seq=[-1,-1];this.match=null;this.pad=[neutral(),neutral()];this.last=[0,0];this.trigger=[false,false];
    this.clock=0;this.tickAt=0;this.mark=null;
  }
  broadcast(packet) {
    for(const id of SEATS)if(this.online[id])this.send(id,packet);
  }
  remaining(now) {
    if(this.lostAt!=null)return Math.max(0,Math.ceil((this.lostAt+REJOIN-now)/1000));
    return this.until?Math.max(0,Math.ceil((this.until-now)/1000)):0;
  }
  publish(now) {
    this.lastActivity=now;
    this.mark=this.remaining(now);
    this.broadcast({type:'state',id:this.id,phase:this.phase,online:this.online.slice(),
      from:this.from,ready:this.ready.slice(),outfits:this.outfits.slice(),again:this.again.slice(),closed:this.closed.slice(),
      left:this.mark,waiting:this.lostAt!=null,seed:this.match?.seed,notice:this.notice});
    if(this.match)this.frame();
  }
  frame() {
    this.broadcast({type:'frame',id:this.id,acks:this.seq.slice(),...Match.snapshot(this.match)});
  }
  attach(id,now) {
    if(this.online[id])return false;
    this.online[id]=true;
    if(this.online.every(Boolean)&&this.lostAt!=null){
      if(this.until)this.until+=now-this.lostAt;
      this.tickAt=now;this.lostAt=null;
      // Late inputs sent before a disconnect must not start a new action.
      this.seq=[-1,-1];
    }
    this.publish(now);
    return true;
  }
  neutralize(id) {
    this.pad[id]=neutral();this.trigger[id]=false;Match.resetControls(this.match,id);
  }
  capture(id,input,now,dial) {
    const prior=this.pad[id];
    if(this.phase==='flight'&&input.fire&&!prior.fire)this.trigger[id]=true;
    this.last[id]=now;
    this.pad[id]={...input,roll:input.roll||prior.roll,flare:input.flare||prior.flare};
    if(this.timedFlares)this.pad[id].dial=prior.flare?prior.dial:input.flare?dial:null;
  }
  detach(id,now) {
    if(!this.online[id])return;
    this.online[id]=false;
    if(this.phase==='offer')this.idle('offline');
    if(this.phase==='hangar'||flying(this.phase)){
      if(this.lostAt==null)this.lostAt=now;
      for(const seat of SEATS)this.neutralize(seat);
    }
    if(this.phase==='result')this.closed[id]=true;
    if(this.closed.every(Boolean))this.idle();
    this.publish(now);
  }
  begin(now,rematch=false) {
    this.idle();
    this.id=randomUUID();
    this.phase='hangar';this.until=now+HANGAR;
    if(rematch)this.notice='again';
  }
  finish(now,reason,winner) {
    Match.end(this.match,reason,winner);
    this.phase='result';this.until=now+END;this.lostAt=null;
    this.notice='';
    this.again=[false,false];
    this.closed=this.online.map(on=>!on);
  }
  handle(id,msg,now) {
    if(!this.online[id]||!msg||typeof msg!=='object'||Array.isArray(msg))return;
    this.advance(now);
    if(msg.type==='offer'){
      if(this.phase!=='idle'||!this.online[1-id])return;
      this.idle();
      this.phase='offer';this.id=randomUUID();this.from=id;this.until=now+OFFER;
      this.publish(now);return;
    }
    if(!this.id||msg.id!==this.id)return;
    const other=1-id;
    switch(msg.type){
      case 'accept':
        if(this.phase!=='offer'||id===this.from||!this.online[other])return;
        this.begin(now);break;
      case 'ready':
        if(this.phase!=='hangar'||this.lostAt!=null||![0,1,2,null].includes(msg.plane))return;
        // The base slot remains readable by v42, while newer renderers
        // can show the selected silhouette and paint. Never affect physics.
        this.outfits[id]=msg.plane!=null&&[0,1,2,4,5,6,7].includes(msg.outfit?.id)&&
          Number.isInteger(msg.outfit.paint)&&msg.outfit.paint>=0&&msg.outfit.paint<6?
          {id:msg.outfit.id,paint:msg.outfit.paint}:null;
        this.ready[id]=msg.plane;
        if(this.ready.every(v=>v!=null)){
          this.match=Match.create(globalThis.crypto.getRandomValues(new Uint32Array(1))[0]>>>1,this.ready);
          this.match.timedFlares=this.timedFlares;
          this.phase='count';this.until=now+COUNT;
        }
        break;
      case 'controls': {
        if(!flying(this.phase)||this.lostAt!=null||!validControl(msg.input)||
          !Number.isSafeInteger(msg.seq)||msg.seq<=this.seq[id])return;
        this.seq[id]=msg.seq;
        this.capture(id,msg.input,now);
        return;
      }
      case 'neutral':
        if(flying(this.phase))this.neutralize(id);
        return;
      case 'again':
        if(this.phase!=='result'||this.closed.some(Boolean)||!this.online[other])return;
        this.again[id]=!this.again[id];
        if(this.again.every(Boolean))this.begin(now,true);
        break;
      case 'leave':
        if(this.phase==='offer')this.idle(this.from===id?'cancelled':'declined');
        else if(this.phase==='hangar')this.idle('cancelled');
        else if(flying(this.phase)){
          this.finish(now,'left',other);
          this.closed[id]=true;
        }else if(this.phase==='result'){
          this.closed[id]=true;
          this.again=[false,false];
        }else return;
        if(this.closed.every(Boolean))this.idle();
        break;
      default:return;
    }
    this.publish(now);
  }
  advance(now) {
    if(this.phase==='idle')return;
    if(this.lostAt!=null){
      if(now-this.lostAt>=REJOIN){
        if(flying(this.phase)&&this.online.some(Boolean))this.finish(now,'offline',this.online.indexOf(true));
        else this.idle('offline');
        this.publish(now);
      }else if(this.mark!==this.remaining(now))this.publish(now);
      return;
    }
    if(this.until&&now>=this.until){
      if(this.phase==='count'){
        this.phase='flight';this.tickAt=now;this.until=0;
      }else this.idle(this.phase==='result'?'':'timeout');
      this.publish(now);return;
    }
    if(this.phase!=='flight'){
      if(this.phase!=='result'&&this.mark!==this.remaining(now))this.publish(now);
      return;
    }
    for(const id of SEATS)if(now-this.last[id]>350)this.neutralize(id);
    // Catch up short scheduling delays. Do not run a match in the background
    // for minutes all at once if the laptop slept.
    this.clock+=Math.min(250,Math.max(0,now-this.tickAt))*60;
    this.tickAt=now;
    const previous=this.match.tick;
    while(this.clock>=1000&&!this.match.ended){
      this.clock-=1000;
      const input=this.trigger[0]||this.trigger[1]?
        this.pad.map((p,id)=>this.trigger[id]&&!p.fire?{...p,fire:true}:p):this.pad;
      Match.step(this.match,input);
      this.trigger.fill(false);
      for(const p of this.pad){p.roll=0;p.flare=false;}
    }
    if(this.match.ended){
      this.finish(now);this.publish(now);return;
    }
    if((previous>>1)!==(this.match.tick>>1))this.frame();
  }
}
module.exports={Room,validControl,neutral,REJOIN,OFFER,HANGAR,COUNT,END};
