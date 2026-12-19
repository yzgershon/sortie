/* Map and short replay buffer for the flight view. All coordinates are
   fictional. Replays remain in memory and expire with their own match. */
(function (root) {
  'use strict';
  const S=root.WingSim,{clamp,mix,wrap,PI,TAU,dot,sub,add,unit,basis}=S;
  const {min,max,round,hypot,cos,sin,abs}=Math;
  // One cached shaded chart per arena. Subdivide each of the flight
  // mesh's triangles directly; do not invent ridges between vertices.
  const sheets=new Map(),DETAIL=3;
  function relief(area){
    if(sheets.has(area))return sheets.get(area);
    const site=S.region(area),mid=site.grid.mid,n=mid*2*DETAIL+1;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=n;
    const c=canvas.getContext('2d'),pixels=c.createImageData(n,n),v=site.terrainVertex;
    const heights=new Float32Array(n*n);
    for(let row=0;row<n;row++){
      const Z=mid-row/DETAIL,r=Math.floor(Z),dz=Z-r;
      for(let col=0;col<n;col++){
        const X=col/DETAIL-mid,x=Math.floor(X),dx=X-x;
        const b=v(x+1,r),d=v(x,r+1);
        heights[row*n+col]=dx+dz<=1?(1-dx-dz)*v(x,r)+dx*b+dz*d:
          (dx+dz-1)*v(x+1,r+1)+(1-dx)*d+(1-dz)*b;
      }
    }
    const base=[[78,110,99],[156,96,61],[51,124,106]][area]||[78,110,99];
    const crest=[223,202,156],water=[13,48,74],shoal=[58,137,148];
    for(let i=0;i<heights.length;i++){
      const h=heights[i],sea=h<0,low=sea?water:base,high=sea?shoal:crest;
      const shade=clamp(.87+((heights[i-n-1]??h)-(heights[i+n+1]??h))/126,.49,1.27);
      const light=sea?1:h<5?1.52:shade*(h%90<5?.74:1);
      const t=clamp(sea?1+h/98:h/565,0,1);
      for(let j=0;j<3;j++)pixels.data[i*4+j]=mix(low[j],high[j],t)*light;
      pixels.data[i*4+3]=255;
    }
    c.putImageData(pixels,0,0);sheets.set(area,canvas);
    return canvas;
  }
  function chart(canvas,s,mini=false,region=0,preview=false){
    if(!canvas)return;
    const area=s?.area??region,site=S.region(area),c=canvas.getContext('2d');
    const n=canvas.width,h=canvas.height,sz=min(n,h),p=s?.u;
    const span=mini?2000:preview?s?.flags?2670:4100:Math.max(5010,...(s?.gates||[]).map(t=>max(abs(t.p[0]),abs(t.p[2]))+330));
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
    const size=(site.grid.side-1+1/DETAIL)*site.grid.step*zoom;
    c.globalAlpha=mini?.82:.94;
    c.drawImage(relief(area),-size/2-center[0]*zoom,-size/2+center[2]*zoom,size,size);
    c.globalAlpha=1;
    const base=mark([site.field.x,0,site.field.z]);
    c.save();c.translate(...base);
    c.fillStyle='#97a9aa';c.fillRect(42*zoom,-424*zoom,135*zoom,849*zoom);
    c.fillStyle='#324254';c.fillRect(44*zoom,-537*zoom,24*zoom,1075*zoom);
    c.fillRect(-26.5*zoom,-592*zoom,53*zoom,1184*zoom);
    c.strokeStyle='#fff1c5';c.lineWidth=max(1,k*.55);
    c.strokeRect(-26.5*zoom,-592*zoom,53*zoom,1184*zoom);
    c.fillStyle='#ffdd96';
    for(let z=-9;z<=9;z++)c.fillRect(-.6,z*53*zoom,1.2,29*zoom);
    c.fillStyle='#263b41';
    for(const z of site.sheds)c.fillRect(109*zoom,(z-32)*zoom,54*zoom,64*zoom);
    c.restore();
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
    const squadColor=team=>((s.teamIndex||0)^team)?'#ff695f':'#71beff';
    function edge(x,y,color){
      if(!mini||max(abs(x),abs(y))<=sz*.45)return false;
      // A hollow chevron is a bearing beyond chart range. Never pin an
      // aircraft symbol to a fictitious position just inside the border.
      const kEdge=sz*.449/max(abs(x),abs(y));
      c.save();c.translate(x*kEdge,y*kEdge);c.rotate(Math.atan2(y,x));
      c.beginPath();c.moveTo(-2.5*k,-2.5*k);c.lineTo(k,0);c.lineTo(-2.5*k,2.5*k);
      c.strokeStyle='#021522';c.lineWidth=3*k;c.stroke();c.strokeStyle=color;c.lineWidth=1.7*k;c.stroke();
      c.restore();return true;
    }
    if(mini){
      const range=1000*zoom;
      ring(0,0,range,'#d0f3ff75',1.3);
      for(let i=0;i<12;i++){
        const dx=sin(i*TAU/12),dy=cos(i*TAU/12);
        stroke([dx*range,dy*range],[dx*(range+1.8*k),dy*(range+1.8*k)],'#dbfaffad',1.3);
      }
      c.fillStyle='#a7eaff2c';c.beginPath();c.moveTo(0,0);c.lineTo(sz*.29,-cy);c.lineTo(-sz*.29,-cy);c.fill();
      c.font='bold '+9*k+'px monospace';c.textAlign='center';c.strokeStyle='#031824';c.lineWidth=2*k;
      const nx=-sin(angle)*sz*.382,ny=-cos(angle)*sz*.382+3*k;
      c.strokeText('N',nx,ny);c.fillStyle='#e7f8ff';c.fillText('N',nx,ny);
    }else if(!preview){
      const x=-cx+22*k,y=cy-16*k;
      stroke([x,y],[x+1000*zoom,y],'#c4dbe9',k*1.4);
      for(const dx of [0,500,1000])stroke([x+dx*zoom,y-3*k],[x+dx*zoom,y+3*k],'#c4dbe9',k*1.3);
      c.textAlign='left';c.font='bold '+10*k+'px monospace';c.fillStyle='#e3f7ff';c.fillText('1 km',x+1000*zoom+5*k,y+3*k);
    }
    function flag(x,y,team,size){
      c.save();c.translate(x,y);c.scale(size,size);
      stroke([0,3],[0,-8],'#fff',1.1);
      c.beginPath();c.moveTo(0,-8);c.lineTo(8,-8);c.lineTo(6,-5);c.lineTo(8,-2);c.lineTo(0,-2);
      c.strokeStyle='#021322';c.lineWidth=2;c.stroke();c.fillStyle=squadColor(team);c.fill();
      c.restore();
    }
    if(s.flags){
      const objective=S.flagTarget(s);
      const dest=rotated(objective.p);
      c.setLineDash([3*k,3*k]);stroke(rotated(p.p),dest,'#ffe09fb0',k);c.setLineDash([]);
      for(const [team,home] of s.flags.entries()){
        const [x,y]=rotated(home.p),r=S.FLAG_RADIUS*zoom,color=squadColor(team);
        if(edge(x,y,color))continue;
        c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=color+'52';c.fill();
        ring(x,y,r,'#042238',k*2.8);ring(x,y,r,color,k*1.4);
        if(home.carrier==null){
          const size=preview?3.6:mini?.9:1.25;
          flag(x-2*k*size,y+1*k*size,team,k*size);
        }
        else ring(x,y,2.6*k,'#fff',k);
      }
    }
    if(preview){c.restore();return;}
    if(s.mode==='circuit'){
      s.gates.forEach((gate,i)=>{
        const pos=rotated(gate.p);
        if(i)stroke(rotated(s.gates[i-1].p),pos,i<=s.gate?'#9fe0df78':'#edf7fbc9',k);
        if(i<s.gate)return;
        const current=i===s.gate;
        ring(...pos,(mini?current?4:1.6:current?7:4)*k,current?'#65fff8':gate.precision?'#ffc359':'white',k*(current?2:1));
      });
    }
    if(s.points&&!s.flags&&!mini&&s.formation!==3){
      const section=s.section||[p,...(s.friends||[])];
      const leader=section[0];
      if(leader&&!leader.respawn)section.slice(1).forEach((buddy,index)=>{
        const slot=rotated(S.formationPoint({u:leader,formation:s.formation,land:s.land},index));
        const hue=buddy===p?'#ffdd89':'#9affcd';
        stroke(rotated(leader.p),slot,hue+'94',k);ring(...slot,buddy===p?8*k:4*k,hue,k);
        if(buddy===p)stroke(rotated(p.p),slot,hue+'d9',k);
      });
    }
    const tags=[],obstacles=[];
    // Reserve space for flags and runway markers before laying out labels.
    if(s.flags&&!mini)for(const home of s.flags){
      const [x,y]=rotated(home.p);
      obstacles.push({x:x+3*k,y:y-3*k,ext:12*k});
    }
    for(const j of [...s.enemies,p]){
      if(j.respawn&&j!==p)continue;
      const own=j===p,ally=!own&&!S.hostile(p,j);
      const hot=!own&&!ally&&j.firingAtYou>s.time;
      const color=own?'#f9ffff':hot?'#ffcb4a':s.flags?squadColor(j.team):ally?'#69ffd8':'#ff796c';
      const [x,y]=rotated(j.p);
      if(!own&&edge(x,y,color))continue;
      const trail=j.trail||[],stride=mini?5:2;
      for(let i=stride;i<trail.length;i+=stride)
        stroke(rotated(trail[i-stride].p),rotated(trail[i].p),color+(i>trail.length*.48?'9b':'52'),k*(mini?.74:1));
      if(hot){
        c.setLineDash([2*k,2.5*k]);stroke([x,y],rotated(p.p),'#ffad51e0',k);c.setLineDash([]);
      }
      if(!own&&j.firingAtYou>s.time)ring(x,y,k*(mini?6:12)+k*sin(s.time*7),'#ffcc76',1.6*k);
      if(j===p.locked)ring(x,y,k*(mini?5:10),'#fff',1.1*k);
      c.save();c.translate(x,y);c.rotate(j.yaw+(cos(j.pitch)<0?PI:0)-angle);
      const r=(mini?own?5:3.5:own?10:7)*k;
      c.fillStyle=color;c.strokeStyle='#05151d';c.lineWidth=1.05*k;c.lineJoin='round';
      c.beginPath();c.moveTo(0,-1.32*r);c.lineTo(.9*r,r);c.lineTo(0,r*.54);c.lineTo(-.9*r,r);c.closePath();c.stroke();c.fill();c.restore();
      if(s.flags){
        const stolen=s.flags.findIndex(h=>h.carrier===j.id);
        if(stolen!==-1){
          if(!mini)obstacles.push({x:x+9*k,y:y-10*k,ext:8*k});
          flag(x+4*k,y-4*k,stolen,k*(mini?1:1.4));
        }
        if(ally)ring(x,y,k*(mini?5.3:10),color,k*.7);
      }
      if(!mini&&!preview)tags.push({x,y,color,label:own?'YOU':String(j.name).slice(0,10)});
    }
    // A tight formation often projects onto a few pixels. Place the
    // labels in free space and link displaced ones back to their pilot.
    if(tags.length){
      c.textAlign='center';c.font='bold '+13*k+'px monospace';
      c.lineJoin='round';
      const placed=obstacles;
      for(const {x,y,color,label} of tags.reverse()){
        const ext=c.measureText(label).width*.5+5*k;
        let box;
        for(let n=0;n<52;n++){
          const dir=n%4,r=21+18*Math.floor(n/4);
          const xx=clamp(x+[0,0,r*k+ext,-r*k-ext][dir],-cx+ext+6*k,cx-ext-6*k);
          const yy=clamp(y+[ -r,r,0,0 ][dir]*k,-cy+23*k,cy-10*k);
          box={x:xx,y:yy,ext};
          if(!tags.some(t=>abs(xx-t.x)<ext+8*k&&abs(yy-t.y)<16*k)&&
             !placed.some(q=>abs(xx-q.x)<ext+q.ext&&abs(yy-q.y)<16*k))break;
        }
        placed.push(box);
        const {x:tx,y:ty}=box;
        const d=hypot(tx-x,ty-y);
        if(d>23*k){
          const a=mix(x,tx,10*k/d),b=mix(y,ty,10*k/d);
          stroke([a,b],[tx,ty],'#081827ad',2.1*k);stroke([a,b],[tx,ty],color+'d3',k);
        }
        c.strokeStyle='#04141a';c.lineWidth=3.5*k;c.fillStyle=color;
        c.strokeText(label,tx,ty+4*k);c.fillText(label,tx,ty+4*k);
      }
    }
    for(const m of s.rockets){
      const [x,y]=rotated(m.p);
      const incoming=(m.target===p||m.target===p.id)&&m.homing!==false;
      if(incoming&&edge(x,y,'#ffce76'))continue;
      const v=m.dir||m.velocity;
      if(v)stroke([x,y],rotated(add(m.p,unit(v),-135)),incoming?'#ff7136':'#ffe7b6',k);
      if(incoming)ring(x,y,(mini?4:6)*k,'#ff5b2f',1.5*k);
      c.fillStyle='#fff9ba';c.beginPath();c.arc(x,y,(mini?1.65:3.6)*k,0,TAU);c.fill();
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
