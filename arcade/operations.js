/* Map and short replay buffer for the flight view. All coordinates are
   fictional. Replays remain in memory and expire with their own match. */
(function (root) {
  'use strict';
  const S=root.WingSim,{clamp,mix,wrap,PI,TAU,dot,sub,add,unit,basis}=S;
  const {min,max,round,hypot,cos,sin,abs}=Math;
  const sheets=new Map(),extent=8400;
  function relief(area){
    if(sheets.has(area))return sheets.get(area);
    const site=S.region(area),n=S.grid.side;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=n;
    const c=canvas.getContext('2d'),pixels=c.createImageData(n,n),mid=S.grid.mid;
    const rgb=(a,b,t)=>a.map((v,i)=>mix(v,b[i],clamp(t,0,1)));
    const base=[[101,118,102],[172,112,73],[62,139,124]][area]||[101,118,102];
    for(let row=0;row<n;row++)for(let col=0;col<n;col++){
      const x=col-mid,z=mid-row,h=site.terrainVertex(x,z);
      const above=site.terrainVertex(x-1,z+1),below=site.terrainVertex(x+1,z-1);
      const light=clamp(.75+(above-below)/330,.44,1.22);
      const fill=h<0?rgb([28,88,116],[7,39,66],-h/90):
        rgb(base,[229,204,165],h/615).map(v=>v*light*(h%85<8?.86:1));
      pixels.data.set([...fill,255],(row*n+col)*4);
    }
    c.putImageData(pixels,0,0);sheets.set(area,canvas);
    return canvas;
  }
  function chart(canvas,s,mini=false,region=0,preview=false){
    if(!canvas)return;
    const area=s?.area??region,site=S.region(area),c=canvas.getContext('2d');
    const n=canvas.width,h=canvas.height,sz=min(n,h),p=s?.u;
    const span=mini?2900:preview?4100:Math.max(5010,...(s?.gates||[]).map(t=>max(abs(t.p[0]),abs(t.p[2]))+330));
    const zoom=sz/(span*2),cx=n/2,cy=h/2;
    const angle=mini&&p?p.yaw+(cos(p.pitch)<0?PI:0):0;
    const center=mini&&p?p.p:[0,0,0];
    const k=sz/(mini?84:405);
    const mark=v=>[(v[0]-center[0])*zoom,(center[2]-v[2])*zoom];
    const rotated=v=>{const [x,y]=mark(v);return [x*cos(angle)+y*sin(angle),y*cos(angle)-x*sin(angle)];};
    c.save();c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,n,h);
    c.fillStyle='#122b3c';c.fillRect(0,0,n,h);
    c.translate(cx,cy);
    c.save();c.rotate(-angle);
    const size=site.grid.side*site.grid.step*zoom;
    c.globalAlpha=mini?.64:.94;
    c.drawImage(relief(area),-size/2-center[0]*zoom,-size/2+center[2]*zoom,size,size);
    c.globalAlpha=1;
    const base=mark([site.field.x,0,site.field.z]);
    c.fillStyle='#263b41';c.strokeStyle='#ffefa2';c.lineWidth=max(1,k*.6);
    c.fillRect(base[0]-55*zoom,base[1]-490*zoom,110*zoom,980*zoom);
    c.strokeRect(base[0]-55*zoom,base[1]-490*zoom,110*zoom,980*zoom);
    if(!preview){
      c.setLineDash([3*k,5*k]);c.strokeStyle='#ffe4929a';c.lineWidth=k;
      c.beginPath();c.arc(-center[0]*zoom,center[2]*zoom,4380*zoom,0,TAU);c.stroke();c.setLineDash([]);
    }
    c.restore();
    const mesh=sz/(mini?4:8);
    c.strokeStyle='#cefcff25';c.lineWidth=1;
    for(let x=-mesh*8;x<sz*2;x+=mesh){
      c.beginPath();c.moveTo(x,-cy);c.lineTo(x,cy);c.moveTo(-cx,x);c.lineTo(cx,x);c.stroke();
    }
    if(!mini&&!preview){
      c.fillStyle='#cff0ffad';c.font='bold '+10*k+'px monospace';c.textAlign='center';
      for(let i=0;i<8;i++){
        c.fillText('ABCDEFGH'[i],(i-3.5)*mesh,-cy+15*k);
        c.fillText(i+1,-cx+10*k,(i-3.5)*mesh+4*k);
      }
    }
    if(!s){c.restore();return;}
    const stroke=(a,b,ink,w)=>{c.beginPath();c.moveTo(...a);c.lineTo(...b);c.lineWidth=w;c.strokeStyle=ink;c.stroke();};
    const ring=(x,y,r,ink,w)=>{c.beginPath();c.arc(x,y,r,0,TAU);c.strokeStyle=ink;c.lineWidth=w;c.stroke();};
    if(mini){
      ring(0,0,sz*.265,'#c6f2ff56',1);
      c.fillStyle='#95e4fa24';c.beginPath();c.moveTo(0,0);c.lineTo(sz*.27,-cy);c.lineTo(-sz*.27,-cy);c.fill();
      c.fillStyle='#c6f6ff';c.font='bold '+9*k+'px monospace';c.textAlign='center';
      c.fillText('N',-sin(angle)*sz*.38,-cos(angle)*sz*.38+3*k);
    }
    if(s.mode==='circuit'){
      s.gates.forEach((gate,i)=>{
        const pos=rotated(gate.p);
        if(i)stroke(rotated(s.gates[i-1].p),pos,i<=s.gate?'#9fe0df78':'#edf7fbc9',k);
        if(i<s.gate)return;
        const current=i===s.gate;
        ring(...pos,(mini?current?4:1.6:current?7:4)*k,current?'#65fff8':gate.precision?'#ffc359':'white',k*(current?2:1));
      });
    }
    if(s.points&&!mini&&s.formation!==3){
      const section=s.section||[p,...(s.friends||[])];
      const leader=section[0];
      if(leader&&!leader.respawn)section.slice(1).forEach((buddy,index)=>{
        const slot=rotated(S.formationPoint({u:leader,formation:s.formation,land:s.land},index));
        const hue=buddy===p?'#ffdd89':'#9affcd';
        stroke(rotated(leader.p),slot,hue+'94',k);ring(...slot,buddy===p?8*k:4*k,hue,k);
        if(buddy===p)stroke(rotated(p.p),slot,hue+'d9',k);
      });
    }
    const tags=[];
    for(const j of [...s.enemies,p]){
      if(j.respawn&&j!==p)continue;
      const own=j===p,ally=!own&&!S.hostile(p,j);
      const color=own?'#eeffff':ally?'#58f6dc':j.firingAtYou>s.time?'#ffca55':'#ff7565';
      let [x,y]=rotated(j.p);
      const stretch=mini?min(1,.416*sz/(hypot(x,y)||1)):1;
      x*=stretch;y*=stretch;
      if(!mini){
        const trail=j.trail||[];
        for(let i=2;i<trail.length;i+=2)stroke(rotated(trail[i-2].p),rotated(trail[i].p),color+'aa',k);
      }
      if(!own&&j.firingAtYou>s.time)ring(x,y,k*(mini?6:12)+k*sin(s.time*7),'#ffcc76',1.6*k);
      if(j===p.locked)ring(x,y,k*(mini?5:10),'#fff',1.1*k);
      c.save();c.translate(x,y);c.rotate(j.yaw+(cos(j.pitch)<0?PI:0)-angle);
      const r=(mini?own?5:3.5:own?10:7)*k;
      c.fillStyle=color;c.strokeStyle='#05151d';c.lineWidth=1.05*k;c.lineJoin='round';
      c.beginPath();c.moveTo(0,-1.32*r);c.lineTo(.9*r,r);c.lineTo(0,r*.54);c.lineTo(-.9*r,r);c.closePath();c.stroke();c.fill();c.restore();
      if(!mini)tags.push({x,y,color,label:own?'YOU':String(j.name).slice(0,10)});
    }
    // A tight formation often projects onto a few pixels. Place the
    // labels in free space and link displaced ones back to their pilot.
    if(tags.length){
      c.textAlign='center';c.font='bold '+13*k+'px monospace';
      c.lineJoin='round';
      const placed=[];
      for(const {x,y,color,label} of tags.reverse()){
        const ext=c.measureText(label).width*.5+3*k;
        let box;
        for(let n=0;n<52;n++){
          const dir=n%4,r=18+16*Math.floor(n/4);
          const xx=clamp(x+[0,0,r*k+ext,-r*k-ext][dir],-cx+ext+6*k,cx-ext-6*k);
          const yy=clamp(y+[ -r,r,0,0 ][dir]*k,-cy+23*k,cy-10*k);
          box={x:xx,y:yy,ext};
          if(!tags.some(t=>abs(xx-t.x)<ext+8*k&&abs(yy-t.y)<16*k)&&
             !placed.some(q=>abs(xx-q.x)<ext+q.ext&&abs(yy-q.y)<16*k))break;
        }
        placed.push(box);
        const {x:tx,y:ty}=box;
        if(hypot(tx-x,ty-y)>22*k)stroke([x,y],[tx,ty],color+'be',k);
        c.strokeStyle='#04141a';c.lineWidth=3.5*k;c.fillStyle=color;
        c.strokeText(label,tx,ty+4*k);c.fillText(label,tx,ty+4*k);
      }
    }
    for(const m of s.rockets){
      const [x,y]=rotated(m.p);
      c.fillStyle='#fff6a1';c.beginPath();c.arc(x,y,(mini?1.6:3.6)*k,0,TAU);c.fill();
    }
    c.restore();
  }
  // Capture at most 30 poses/second. Never retain a match object, a DOM
  // reference, or an evolving particle array. The ring is bounded to 3.2s.
  function recorder(){
    let frames=[],lastTick=-1,lastLoss=null,clip=null;
    const pilot=j=>({
      id:j.id,name:j.name,plane:j.plane,paint:j.paint,team:j.team,
      p:j.p.slice(),v:j.v.slice(),yaw:j.yaw,pitch:j.pitch,bank:j.bank,spin:j.spin||0,
      recoverRoll:j.recoverRoll||0,rollRate:j.rollRate||0,health:j.health,
      respawn:j.respawn,hit:j.hit,speed:j.speed,boost:j.boost,trail:[],kills:j.kills
    });
    const round=m=>({p:m.p.slice(),dir:m.dir.slice()});
    const path=m=>({p:m.p.slice(),path:m.path.slice(-12)});
    function record(s,id,paint){
      if(s.mode==='circuit')return false;
      if(s.tick<lastTick){frames=[];lastTick=-1;lastLoss=null;clip=null;}
      const fresh=s.lastLoss&&s.lastLoss.tick!==lastLoss;
      if(!fresh&&(s.tick-lastTick<2||s.interval||s.u.respawn))return false;
      if(s.tick-lastTick>50)frames=[];
      lastTick=s.tick;
      const pilots=s.actors.map(pilot);pilots[0].plane=id;pilots[0].paint=paint;
      frames.push({tick:s.tick,time:s.time,pilots,
        shotsInAir:(s.shotsInAir||[]).slice(-24).map(round),
        incoming:(s.incoming||[]).slice(-24).map(round),
        traces:s.traces.slice(-18).map(v=>({...v,friendly:!v.friendly})),
        bursts:s.bursts.slice(-12).map(v=>({...v})),
        rockets:s.rockets.slice(-10).map(path),flares:s.flares.slice(-12).map(path)});
      while(frames.length>97||frames[0]?.tick<s.tick-192)frames.shift();
      if(!fresh)return false;
      lastLoss=s.lastLoss.tick;
      const killer=pilots.findIndex(v=>v.id===s.lastLoss.attacker);
      if(killer<1||frames.length<3){frames=[];return false;}
      const name=pilots[killer].name,method=s.lastLoss.method;
      const end=s.tick,begin=max(frames[0].tick,end-155);
      const saved=frames.filter(f=>f.tick>=begin);
      frames=[];if(saved.length<3)return false;
      const range=end-saved[0].tick;
      clip={name,method,end,killer,range,area:s.area,frames:saved};
      return true;
    }
    function view(t){
      if(!clip)return null;
      const {killer,end,range,frames:q,area}=clip;
      // Slow down the final half second so the decisive hit is legible.
      const progress=t<.62?t*1.31:min(1,.8122+(t-.62)*.62);
      const tick=end-range*(1-progress);
      let n=q.findIndex(frame=>frame.tick>=tick);
      if(n<0)n=q.length-1;
      const a=q[max(0,n-1)],b=q[n],k=clamp((tick-a.tick)/max(1,b.tick-a.tick),0,1);
      const pose=b.pilots.map((v,i)=>{
        const j=a.pilots[i];
        const f=j.respawn&&!v.respawn?1:k;
        return {...(f<1?j:v),p:j.p.map((x,n)=>mix(x,v.p[n],f)),
          yaw:j.yaw+wrap(v.yaw-j.yaw)*f,pitch:j.pitch+wrap(v.pitch-j.pitch)*f,
          bank:mix(j.bank,v.bank,f),spin:mix(j.spin,v.spin,f)};
      });
      const sample=k<.5?a:b,attacker=pose[killer],victim=pose[0];
      const shots=sample.incoming,smoke=sample.bursts.map(v=>({...v,life:max(.01,v.life-max(0,t-.92)*3)}));
      if(t>.92&&victim.respawn&&!smoke.some(v=>v.size>=45))smoke.push({p:victim.p,life:1-(t-.92)*4,size:52,kind:'fire',motion:victim.v});
      return {...sample,area,mode:'combat',format:'replay',tick,time:tick*S.STEP,level:1,
        u:attacker,actors:pose,enemies:pose.filter(x=>x!==attacker),victim,
        incoming:sample.shotsInAir,shotsInAir:shots,gates:[],gate:0,rumble:0,
        traces:sample.traces,bursts:smoke,hitMark:0,alerts:[],replay:t};
    }
    return {record,view,get clip(){return clip;}};
  }
  const api={chart,recorder};
  root.WingOps=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
