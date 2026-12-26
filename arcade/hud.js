/* Screen-space instrumentation, vapor trails and transient effects. */
(function (root) {
  'use strict';
  const {PI,TAU,add,dot,sub,mul,unit,length,local,basis,clamp,mix,wrap,hash}=root.WingSim;
  const {project,model}=root.WingWorld;
  const {cos,sin,min,max,round,abs,atan2,sqrt,hypot}=Math;
  const sky='#73eeff',white='#f8fdff',orange='#ffcd75',red='#ff6955',mint='#78ffcc',navy='#051627';
  const L=root.WingLanguage.t;
  const phrases=()=>({decoy:L('היריב פיזר נורים'),kill:L('הפלה'),supply:L('סיוע זמין'),repair:L('תיקון בוצע'),resupply:L('החימוש חודש'),shield:L('מגן פעיל'),ground:L('פגיעה בקרקע'),down:L('המטוס נפגע'),return:L('חזרה לזירה'),gate:L('שער'),dodge:L('התחמקות')});
  const timeLabel=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  const rangeLabel=n=>n>999?(n/1000).toFixed(1)+' km':round(n)+' m';
  const rect=(x,y,w,h)=>[x-w/2,y-h/2,w,h];
  function create(canvas) {
    const ctx=canvas.getContext('2d');
    let c,s,o,w,h,u,compact,tiny,coarse,scale,top,bottom,gateLabel,tapes;
    function path(pts,color,width=1,fill=false) {
      ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
      for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);
      if(fill){ctx.closePath();ctx.fillStyle=color;ctx.fill();}
      else {ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
    }
    function line(x,y,x1,y1,color,width=1) {path([[x,y],[x1,y1]],color,width);}
    function circle(x,y,r,color,width=1,fill=false,from=0,to=TAU) {
      ctx.beginPath();ctx.arc(x,y,r,from,to);
      if(fill){ctx.fillStyle=color;ctx.fill();}
      else{ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();}
    }
    function panel(x,y,width,height,fill='rgba(5,20,37,.72)',r=6,border=null) {
      ctx.beginPath();ctx.roundRect(...rect(x,y,width,height),r);
      ctx.fillStyle=fill;ctx.fill();
      if(border){ctx.strokeStyle=border;ctx.lineWidth=1;ctx.stroke();}
    }
    function label(value,x,y,color=white,size=12,weight=700,mono=true,align='center',outline=false) {
      ctx.direction=mono||root.WingLanguage.english?'ltr':'rtl';
      ctx.font=weight+' '+size+'px '+(mono?'"SFMono-Regular",Consolas,monospace':'ShahakRubik,"Rubik",Arial,sans-serif');
      ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
      if(outline){ctx.strokeStyle='#041729ab';ctx.lineWidth=3;ctx.strokeText(value,x,y);}
      ctx.fillText(value,x,y);
    }
    function gradient(x,y,r,color,edge='rgba(0,0,0,0)') {
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);g.addColorStop(1,edge);
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    function within(v,padding=0){return v[2]>1&&v[0]>-padding&&v[1]>-padding&&v[0]<w+padding&&v[1]<h+padding;}
    function stream(pts,width,opacity,color) {
      if(pts.length<2)return;
      for(let i=1;i<pts.length;i++) {
        const a=pts[i-1],b=pts[i];if(a[2]<=1||b[2]<=1||!within(a,60)&&!within(b,60))continue;
        const t=i/pts.length;
        ctx.globalAlpha=t*opacity;line(a[0],a[1],b[0],b[1],color,width*(2.-t));
      }
      ctx.globalAlpha=1;
    }
    function vapour() {
      for(const item of c.items){
        const {jet:j,scale:k}=item;
        const m=model(item.id,item.small),player=j===u,origin=project(c,item.p);
        if(!within(origin,100))continue;
        const fromBack=dot(item.axes[2],unit(sub(item.p,c.eye)));
        const visible=fromBack>.13;
        for(const p of m.engines){
          if(!visible)continue;
          const point=local(item.p,item.axes,p[0]*k,p[1]*k,p[2]*k);
          const [x,y,z]=project(c,point);
          if(z<1)continue;
          const r=clamp(c.f*m.spec.jet*k/z,1,45)*(1+.045*sin(c.t*39));
          const after=j.boost?1:.27;
          ctx.save();
          ctx.globalCompositeOperation='lighter';
          const tail=project(c,add(point,item.axes[2],-k*(j.boost?7:2.1)));
          if(tail[2]>2) {
            const a=atan2(tail[1]-y,tail[0]-x),l=hypot(tail[0]-x,tail[1]-y);
            ctx.translate(x,y);ctx.rotate(a);
            const glow=ctx.createLinearGradient(0,0,l+.5,0);
            glow.addColorStop(0,'rgba(255,163,65,'+(.65*after)+')');glow.addColorStop(.29,'rgba(145,174,255,'+(.60*after)+')');
            glow.addColorStop(1,'rgba(85,120,255,0)');
            ctx.fillStyle=glow;ctx.beginPath();ctx.moveTo(0,-r*.78);ctx.lineTo(l+r,0);ctx.lineTo(0,r*.78);ctx.fill();
            ctx.rotate(-a);ctx.translate(-x,-y);
          }
          gradient(x,y,r*(1.7+1.25*after),'rgba(255,81,20,'+(.31+.39*after)+')');
          gradient(x,y,r*(.59+.37*after),'rgba(255,212,107,.92)');
          ctx.restore();
        }
        // Navigation lights stay anchored to the wing tips through turns.
        if((player||item.hero)&&!o.cockpit){
          const pulse=o.calm?0:Math.pow(max(0,cos(c.t*3.8)),72);
          for(const side of [-1,1]){
            const [x,y,z]=project(c,local(item.p,item.axes,side*m.spec.span,.14,m.spec.wing-.19));
            if(z<2)continue;
            const r=clamp(c.f*.057/z,1,3);
            gradient(x,y,r*(4.5+pulse*3),side<0?'#ff4233':'#34ffb8');
            circle(x,y,r*(.65+.38*pulse),pulse>.36?white:side<0?'#ff9080':'#98ffe0',1,true);
          }
        }
        if(!c.menu&&j.trail.length>1&&visible) {
          const intensity=player?min(.86,.15+abs(j.bank)*.56+(j.boost?.4:0)):.27;
          for(const sign of [-1,1]){
            const pts=[];
            for(let i=0;i<j.trail.length;i+=2) {
              const v=j.trail[i];
              pts.push(project(c,add(add(v.p,v.r,sign*m.spec.span*k),v.f,m.spec.wing*k)));
            }
            pts.push(project(c,local(item.p,item.axes,sign*m.spec.span*k,0,m.spec.wing*k)));
            stream(pts,player?1.5:1.2,intensity,'#f4ffff');
          }
        }
        if(!c.menu&&j.health<37&&visible) {
          stream(j.trail.map((v,i)=>project(c,add(v.p,[sin(i*.7)*3,5,0]))),3.4,.62,'#39404d');
        }
      }
    }
    // All fragments start at the actual impact position with part of the
    // aircraft's velocity. Projecting both ends keeps the trail attached
    // through a banking camera. This has no effect on the simulation RNG.
    function breakup(b,x,y,r) {
      const t=1-b.life,damping=(1-Math.exp(-t*2.8))/2.8;
      const center=add(b.p,b.motion,damping*.48);
      const [cx,cy,z]=project(c,center);
      if(z<=1||cx<-r*3||cx>w+r*3||cy<-r*3||cy>h+r*3)return;
      const ppu=clamp(c.f/z,.045,2.9);
      ctx.save();
      for(let i=0;i<9;i++){
        const a=i*2.4,bloom=.52+hash(i,28)*.83;
        const m=add(b.p,b.motion,damping*(.32+.082*i));
        m[0]+=Math.cos(a)*34*t;m[2]+=Math.sin(a)*34*t;
        m[1]+=t*(35+27*hash(i,8))+Math.sin(a)*16*t;
        const [mx,my,mz]=project(c,m);
        if(mz>2){
          ctx.globalAlpha=clamp(t*9,0,1)*Math.min(1,b.life*3)*.68;
          gradient(mx,my,clamp(c.f/mz*bloom*(18+35*t),4,w*.17),i%2?'#17222a':'#382c26','#2b272500');
        }
      }
      ctx.globalCompositeOperation='lighter';
      const flash=clamp(1-t*3,0,1);
      if(flash>0){
        ctx.globalAlpha=flash*.66;
        circle(x,y,r*(.4+5.6*t),'#fee8ba',clamp(r*.037,1,3));
        gradient(x,y,r*1.9,'#ffc272','#e84a0000');
        ctx.save();ctx.translate(x,y);ctx.scale(1,.046);
        gradient(0,0,r*3.3,'#fff8e8','#ff840000');
        ctx.restore();
      }
      ctx.globalAlpha=clamp(1.2-t*1.55,0,1);
      for(let i=0;i<6;i++){
        const a=i*2.4,k=(.32+.64*hash(i,8))*r*(.77+.33*Math.sin(t*12+i));
        gradient(cx+cos(a)*r*t,cy+sin(a)*r*t-.59*r*t,max(1,k),i%2?'#ff5d13':'#ffc76c','#fc300000');
      }
      ctx.globalAlpha=min(1,b.life*3.1);
      for(let i=0;i<(tiny?19:27);i++){
        const angle=i*2.39996,speed=88+hash(i,6)*205,up=hash(i,27)*1.8-.82;
        const side=Math.sqrt(1-up*up)*speed;
        const velocity=add([side*cos(angle),up*speed,side*sin(angle)],b.motion,.44+hash(i,72)*.48);
        const at=t=>{
          const q=add(b.p,velocity,(1-Math.exp(-t*1.7))/1.7);
          q[1]-=86*t*t;
          return project(c,q);
        };
        const v=at(t),tail=at(max(0,t-.113)),tip=at(max(0,t-.036));
        if(!within(v,10)||tail[2]<=1||tip[2]<=1)continue;
        const d=clamp(ppu*(1.1+hash(21,i)*2.7)*(1-.68*t),.8,5);
        line(tail[0],tail[1],v[0],v[1],'#ff461042',d*1.63);
        line(tip[0],tip[1],v[0],v[1],i%3?'#ff9a2b':'#ffcc62',d*.61);
        if(i%4===0){
          gradient(v[0],v[1],d*3,'#ff8f14','#ff4a0000');
          ctx.save();ctx.globalCompositeOperation='source-over';
          ctx.translate(v[0],v[1]);ctx.rotate(angle+t*(12+i));
          path([[-d,d],[0,-2*d],[d*.7,-d],[d*.35,d]],'#3a2c2b',0,true);
          ctx.restore();
        }else circle(v[0],v[1],d*.57,'#ffe9b8',0,true);
      }
      ctx.restore();
    }
    function confirmation(){
      const k=s.confirmed;
      if(!k||s.time-k.at>1.44||u.respawn||s.warning||s.enemies.some(j=>j.firingAtYou>s.time))return;
      const age=max(0,s.time-k.at),alpha=clamp((1.44-age)*4,0,1);
      const x=w/2,y=s.interval?c.cy-45:top+(tiny?92:112);
      ctx.save();
      ctx.globalAlpha=alpha;
      const name=String(k.name||'').slice(0,13);
      const msg=L('הפלה  ·')+'  '+name;
      const width=min(w*.69,clamp(112+name.length*7,116,215)),half=width/2;
      const slide=o.calm?0:Math.pow(max(0,1-age*6),2)*14;
      ctx.translate(x,y+slide);
      path([[-half+8,-13],[half,-13],[half-8,13],[-half,13]],'#071522e0',0,true);
      line(-half,13,half-8,13,'#ffca69',1.5);
      label(msg,k.bonus?16:0,1,'#fff5d7',13,700,false);
      if(k.bonus)label('+'+k.bonus,-half+24,1,'#ffd680',12);
      if(!o.calm&&age<.4){
        ctx.globalAlpha=1-age*2.5;
        for(const side of [-1,1]){
          const s=side*(half+3+age*29);
          path([[s,-8],[s+side*6,0],[s,8]],'#fdb94f',2.7);
        }
      }
      ctx.restore();
    }
    function effects() {
      for (const f of s.flares) {
        stream(f.path.map(p=>project(c,p)),3,.53,'#fff1cd');
        const a=project(c,f.p);if(!within(a,24))continue;
        ctx.globalCompositeOperation='lighter';
        gradient(a[0],a[1],15,'#ff9149');gradient(a[0],a[1],6,'#ffc849');
        ctx.globalCompositeOperation='source-over';
      }
      for(const m of s.rockets) {
        const a=project(c,m.p);
        stream(m.path.map(p=>project(c,p)),2.5,.75,'#f7f6f1');
        if(within(a)){
          circle(a[0],a[1],3,white,0,true);
          gradient(a[0],a[1],12,'#ffd36f');
        }
      }
      for(const round of s.shotsInAir||[]){
        const a=project(c,add(round.p,round.dir,-39)),b=project(c,round.p);
        if(a[2]<1||!within(b,80))continue;
        line(a[0],a[1],b[0],b[1],'#fff7b0',clamp(c.f/b[2],1.4,2.8));
      }
      for(const round of s.incoming||[]){
        const a=project(c,add(round.p,round.dir,-55)),b=project(c,round.p);
        if(a[2]<1||!within(b,80))continue;
        line(a[0],a[1],b[0],b[1],'#ff6429',clamp(c.f/b[2],2,4));
        circle(b[0],b[1],1.6,'#ffebbc',0,true);
      }
      for(const shot of s.traces){
        let a=project(c,shot.from),b=project(c,shot.to);
        if(b[2]<0||a[2]<0)continue;
        const f=shot.life/(shot.friendly?.075:.13);
        line(mix(b[0],a[0],f),mix(b[1],a[1],f),b[0],b[1],shot.friendly?'#fff7b3':'#ff8150',1.7);
      }
      for(const b of s.bursts) {
        const [x,y,z]=project(c,b.p);if(z<=1)continue;
        const r=clamp(c.f*b.size/z,3,b.kind==='spark'?min(32,w*.07):w*.25),a=b.life,age=1-a;
        if(b.motion&&!o.calm){breakup(b,x,y,r);continue;}
        if(b.kind==='fire') {
          ctx.globalAlpha=.58*a;
          for(let k=0;k<7;k++)gradient(x+r*cos(k*2.64)*age,y+r*sin(k*2.64)*age-1.8*r*age,
            r*(.55+age),'#2b313d','rgba(50,54,59,0)');
        }
        ctx.globalAlpha=clamp(a*1.6,0,1);
        gradient(x,y,r*1.5*a,'#fff2bc','rgba(255,83,17,0)');
        gradient(x,y,r*.98*a,'#fffbee','rgba(255,146,26,0)');
        for(let i=0;i<10;i++){
          const d=(.7+hash(i,3))*r*age*2.5,dx=d*cos(i*2.4),dy=d*sin(i*2.4)+r*age*age;
          line(x+.82*dx,y+.82*dy,x+dx,y+dy,i%2?'#ffc565':'#fe7c25',1.7);
        }
        ctx.globalAlpha=1;
      }
    }
    function gateTarget(g){
      const p=project(c,g.p);
      if(!within(p))return;
      const [x,y,z]=p,distance=length(sub(g.p,u.p));
      if(distance<45)return;
      const color=g.precision?orange:sky;
      circle(x,y,7,'#10314aa6',4);circle(x,y,7,color,2);circle(x,y,2,white,1,true);
      if(s.level&&z>60){
        const r=clamp(c.f*g.r*.34/z,13,95);
        ctx.save();ctx.setLineDash([4,6]);
        circle(x,y,r,'#05233e77',3);circle(x,y,r,g.precision?'#ffdfa4':'#dafaff',1.2);ctx.restore();
      }
      const offset=clamp(.64*c.f*g.r/z,30,70);
      if(z>180&&y-offset>top+65){
        const cx=clamp(x,36,w-36),cy=y-offset;
        gateLabel={x:cx,y:cy};
        panel(cx,cy,62,18,'#052237b3',5);
        label(rangeLabel(distance),cx,cy,white,11);
      }
    }
    function marker(target,first){
      const [x,y,z]=project(c,target.p);
      const distance=length(sub(target.p,u.p));
      const locked=u.locked===target && u.lock>0;
      const near=s.sight&&s.sight.j===target;
      const attacking=target.firingAtYou>s.time;
      const color=attacking?'#ff6741':locked&&u.lock>=1?mint:locked?orange:near?'#fff8d6':'#ffad88';
      if(z<5||x<20||y<top+54||x>w-20||y>h-bottom-48)return;
      if(s.flags&&!locked&&!attacking&&distance>1450){
        // At long range a small contact is enough. Let pilots read the
        // flag marker before the formation spreads out.
        path([[x-4,y],[x,y-4],[x+4,y],[x,y+4],[x-4,y]],'#3e1a19',3);
        path([[x-4,y],[x,y-4],[x+4,y],[x,y+4],[x-4,y]],'#ff816d',1.5);
        return;
      }
      const r=clamp(11+c.f*7/max(z,48),12,42);
      ctx.save();
      ctx.shadowColor='rgba(10,27,39,.65)';ctx.shadowBlur=2;
      for(const a of [-1,1])for(const b of [-1,1]){
        const p=x+a*r,q=y+b*r;
        const v=[[p-a*r*.46,q],[p,q],[p,q-b*r*.46]];
        path(v,'#16273b99',3.5);path(v,color,1.7);
      }
      if(locked) {
        circle(x,y,r+6,'#12253482',4);
        circle(x,y,r+6,color,3,false,-PI/2,-PI/2+TAU*u.lock);
      }
      const baseInSight=s.flags&&s.flags.some(b=>{
        const [bx,by,bz]=project(c,b.p);
        return bz>0&&hypot(x-bx,y-by)<40;
      });
      if(attacking||locked||!baseInSight&&(first||!compact&&distance<1500)){
        const range=rangeLabel(distance),title=target.name+'  '+range,ty=y-r-17;
        const width=title.length*6.7+12;
        let tx=clamp(x,width/2+2,w-width/2-2);
        const dx=abs(tx-w/2)-tapes.span;
        if(abs(ty-tapes.y)<tapes.extent+24&&dx>-width/2-5&&dx<tapes.width+width/2+9){
          tx=w/2+Math.sign(tx-w/2)*max(0,tapes.span-width/2-6);
        }
        panel(tx,ty,width,18,attacking?'#520f08ec':'rgba(35,24,32,.72)',4);
        label(s.mode==='duel'?target.name+'  \u2066'+range+'\u2069':title,tx,ty,color,s.mode==='duel'?12:11,700,s.mode!=='duel');
        line(x-18,y+r+8,x+18,y+r+8,'#253348b3',3);
        line(x-18,y+r+8,x-18+36*target.health/100,y+r+8,red,3);
      }
      ctx.restore();
    }
    function pointer(p,gate,color=null) {
      const d=sub(p,u.p),X=dot(d,c.axes[0]),Y=-dot(d,c.axes[1]),Z=dot(d,c.axes[2]);
      const [x,y]=project(c,p);
      if(Z>0&&x>20&&x<w-20&&y>top+66&&y<h-bottom-64)return;
      // A target at our six should tell us which way to turn. The
      // vertical screen projection alone would point through the ceiling.
      const azimuth=o.glance?atan2(X,Z):wrap(atan2(d[0],d[2])-u.yaw-(o.orbit||0));
      const climb=o.glance?atan2(-Y,hypot(X,Z)):atan2(d[1],hypot(d[0],d[2]))-u.pitch-(o.lookY||0);
      const angle=Z<0?atan2(-climb,azimuth||PI):atan2(Y,X||.001);
      const rx=max(36,tapes.span-26),ry=min(h*(tiny?.17:.225),180);
      const q=1/sqrt((cos(angle)/rx)**2+(sin(angle)/ry)**2);
      const px=c.cx+cos(angle)*q,py=c.cy+sin(angle)*q;
      ctx.save();ctx.translate(px,py);ctx.rotate(angle);
      const triangle=[[9,0],[-7,-8],[-4,0],[-7,8]];
      path(triangle,'#061732aa',5);path(triangle,color||(gate?sky:orange),0,true);ctx.restore();
      label(rangeLabel(length(d)),px-cos(angle)*12,py+17,white,11,700,true,'center',true);
    }
    function aim() {
      const x=c.cx,y=c.cy;
      const color=s.hitMark?orange:o.cockpit?mint:white;
      ctx.save();
      ctx.shadowColor='#102231';ctx.shadowBlur=3;ctx.shadowOffsetY=1;
      if(s.mode!=='circuit') {
        const r=compact?12:17;
        circle(x,y,r,color,1.3);circle(x,y,2,color,1,true);
        for(const a of [0,PI*.5,PI]){
          line(x+cos(a)*(r-3),y+sin(a)*(r-3),x+cos(a)*(r+5),y+sin(a)*(r+5),color,1.5);
        }
        if(s.hitMark)for(const a of [PI/4,.75*PI,PI*1.25,PI*1.75]) {
          line(x+cos(a)*7,y+sin(a)*7,x+cos(a)*13,y+sin(a)*13,white,2.7);
        }
      } else {
        path([[x-19,y],[x-6,y],[x,y+4],[x+6,y],[x+19,y]],color,2);
      }
      if(s.level&&s.mode==='combat'){
        // The moving cue shows the position of an opponent at the end
        // of a short tracer flight. A solid center indicates alignment.
        const contact=s.sight;
        if(!u.lock&&contact&&!contact.j.respawn&&contact.range<1340&&!o.orbit&&!o.lookY){
          const a=project(c,contact.j.p);
          // Sight along the aircraft's axis. A chase camera sits above the
          // actual shot, so using its origin directly biases close passes.
          const cue=add(root.WingSim.lead(contact),sub(c.eye,u.p));
          const b=project(c,cue);
          if(within(b)){
            const aligned=hypot(x-b[0],y-b[1])<c.f*(s.level===2?18:23)/max(1,b[2]);
            const col=aligned?mint:sky;
            ctx.setLineDash([3,4]);line(a[0],a[1],b[0],b[1],'#ddfaffbb',1.2);ctx.setLineDash([]);
            circle(b[0],b[1],7,'#072236cc',4);circle(b[0],b[1],7,col,2);
            if(aligned)circle(b[0],b[1],3,col,1,true);
          }
        }
        if(u.gunHeat>.025){
          const from=.18*PI,to=.82*PI;
          circle(x,y,25,'#06182b99',5,false,from,to);
          circle(x,y,25,u.jammed?red:u.gunHeat>.7?orange:sky,3,false,from,mix(from,to,u.gunHeat));
        }
      }
      if(u.lock)label(u.lock>=1?L('שחרור לשיגור'):L('נעילה'),x,y+43,u.lock>=1?mint:orange,14,700,false,'center',true);
      if(!coarse && o.cursor) {
        const [mx,my]=o.cursor;
        line(x,y,mx,my,'#f4ffff44',1);
        circle(mx,my,6,'#ffffff',1.7);circle(mx,my,1,'#ffffff',1,true);
      }
      ctx.restore();
    }
    function friendly(e) {
      const [x,y,z]=project(c,e.p);
      if(z<6||x<18||x>w-18||y<top+32||y>h-bottom-18)return;
      const pts=[[x-7,y-14],[x,y-18],[x+7,y-14]];
      path(pts,navy,4);path(pts,mint,2.2);
      if(!tiny||z<850)label(e.name,x,y-27,mint,10,700,true,'center',true);
    }
    function replayHUD(){
      const victim=s.victim;
      const [x,y,z]=project(c,victim.p),d=length(sub(victim.p,u.p));
      const r=clamp(12*c.f/max(d,1),13,54);
      const tint=victim.respawn?orange:sky;
      if(z>0&&x>12&&x<w-12&&y>8&&y<h-8){
        for(const l of [-1,1])for(const b of [-1,1]){
          const pts=[[x+l*r*.56,y+b*r],[x+l*r,y+b*r],[x+l*r,y+b*r*.56]];
          path(pts,navy,3.8);path(pts,tint,1.6);
        }
        label('YOU  '+rangeLabel(d),x,max(top+14,y-r-12),tint,12,700,true,'center',true);
      }else pointer(victim.p,true);
      circle(c.cx,c.cy,10,'#0c1a25a1',3.5);circle(c.cx,c.cy,10,white,1);
      circle(c.cx,c.cy,1.5,white,1,true);
    }
    function tapeLayout(){
      const width=compact||tiny?52:66,sidePad=max(o.safeLeft||0,o.safeRight||0);
      // In landscape leave the corners free for the standings, map and
      // throttle. In portrait use the margins to preserve the sight line.
      const wide=w>1.16*h,room=w/2-sidePad-width;
      const span=wide?min(284,h*.51,w*.25,max(64,room-(tiny?107:132))):min(w*.30,room-12);
      let y=round(h*(wide&&tiny?.402:.42));
      let extent=round(clamp(min(h*.166,(h-top-bottom)*.19),40,118));
      if(!wide){
        // In portrait the tally starts below Pause, with 16px per pilot.
        const ranked=s.points||s.format==='quick';
        const clear=top+20+max(128,ranked?60+16*s.actors.length+(s.flags?44:24):0);
        y=max(y,clear+36);
        extent=min(extent,y-clear);
      }
      return {span,width,y,extent};
    }
    function flightTapes(){
      const {span,width,y,extent}=tapes;
      const ink='#92ffaf',dark='#021f18',small=compact||tiny,box=small?12:15;
      const spacing=extent/8;
      ctx.save();
      ctx.lineCap='butt';
      // The fixed pointer reads the actual value. The numbered scale
      // scrolls continuously beneath it, with five divisions per interval.
      function tape(side,value,step,title,units){
        const x=round(w/2+side*span)+.5,mid=x+side*(width/2+4);
        const boxEdge=x+side*(width+4),neck=x+side*9;
        ctx.beginPath();
        ctx.moveTo(x,y-extent);ctx.lineTo(x,y+extent);
        const first=Math.ceil(value/step-8),last=Math.floor(value/step+8);
        for(let tick=max(0,first);tick<=last;tick++){
          const dy=(value/step-tick)*spacing,major=tick%5===0;
          if(abs(dy)<box+3)continue;
          const end=x+side*(major?13:6);
          ctx.moveTo(x,y+dy);ctx.lineTo(end,y+dy);
          if(major&&abs(dy)>box+9&&abs(dy)<extent-4)
            label(tick*step,end+side*4,y+dy,ink,small?10:12,600,true,side<0?'right':'left',true);
        }
        ctx.lineWidth=3;ctx.strokeStyle='#02271dad';ctx.stroke();
        ctx.lineWidth=1.4;ctx.strokeStyle=ink;ctx.stroke();
        const frame=[[x,y],[neck,y-box],[boxEdge,y-box],[boxEdge,y+box],[neck,y+box],[x,y]];
        path(frame,'#021e19c7',0,true);
        path(frame,dark,3.5);path(frame,ink,1.5);
        label(round(value),mid+side*3,y+1,ink,small?16:20);
        // Keep captions toward the center on short landscape phones so
        // the map and throttle buttons don't cover the altitude units.
        const caption=tiny&&w>h?x+side*9:mid;
        label(title,caption,y-extent-10,ink,small?11:13,700,true,'center',true);
        label(units,caption,y+extent+11,ink,small?10:12,600,true,'center',true);
      }
      tape(-1,u.speed*3.6,10,'SPD','KM/H');
      tape(1,u.p[1],20,'ALT','M');
      ctx.restore();
    }
    function flagColor(team){return ((s.teamIndex||0)^team)?'#ff615b':'#5cb7ff';}
    // The capture boundary follows the same finite cylinder as scoring.
    // All guides and the cloth use world coordinates and the live camera.
    function flagScene(){
      if(!s.flags||u.respawn)return;
      const {FLAG_RADIUS:r,FLAG_HEIGHT:t}=root.WingSim;
      for(const [team,home] of s.flags.entries()){
        const color=flagColor(team),center=project(c,home.p);
        const dist=length(sub(home.p,u.p));
        const count=dist<1200?48:24;
        let pair=null;
        for(let i=0;i<=count;i++){
          const a=TAU*i/count;
          const xyz=y=>project(c,add(home.p,[cos(a)*r,y,sin(a)*r]));
          const hi=xyz(t),lo=xyz(-t);
          if(pair&&min(hi[2],lo[2],pair[0][2],pair[1][2])>4){
            path([pair[0],hi,lo,pair[1]],color+'1d',0,true);
            path([pair[0],hi],color+'b5',1.45);path([pair[1],lo],color,2.1);
            if(i%4===0)path([hi,lo],color+'76',1.2);
          }
          pair=[hi,lo];
        }
        if(within(center,45)&&dist>215){
          const [x,y]=center;
          const r=clamp(c.f*40/center[2],7,19);
          const on=home.carrier==null&&s.tick>=home.unlock;
          circle(x,y,r+4,'#041b30aa',0,true);
          circle(x,y,r+4,color,1.6);
          if(on){
            line(x-r*.4,y-r*.73,x-r*.4,y+r*.75,white,1.7);
            path([[x-r*.38,y-r*.72],[x+r*.8,y-r*.72],[x+r*.5,y-r*.22],[x+r*.8,y+r*.18],[x-r*.38,y+r*.18]],color,0,true);
          }else path([[x-r*.6,y],[x,y-r*.58],[x+r*.6,y],[x,y+r*.58],[x-r*.6,y]],color,1.7);
          if(!team&&s.flags[1].carrier===u.id||team&&home.carrier==null)
            label(rangeLabel(dist),x,y+r+16,white,12,700,true,'center',true);
        }
        if(home.carrier==null)continue;
        const pilot=s.actors.find(j=>j.id===home.carrier);
        if(!pilot||pilot.respawn||pilot===u&&o.enter>.45)continue;
        const axes=basis(pilot.yaw,pilot.pitch,root.WingSim.rollAngle(pilot));
        const hand=local(pilot.p,axes,pilot===u?1:0,1.8,-3.5);
        const d=length(sub(hand,c.eye)),scale=pilot===u?.85:clamp(d/c.f*7,1,5);
        const rootP=project(c,hand);
        if(!within(rootP,80))continue;
        let prev;
        for(let i=0;i<=12;i++){
          const a=i/12,k=sin(a*8-s.time*9)*a;
          const seam=y=>project(c,local(hand,axes,scale*a*4.3,scale*(y+1.6+k*.47),scale*(-a*6.3+cos(a*4-s.time*4)*a*.7)));
          const band=[seam(2.45),seam(.2)];
          if(!i)path([rootP,band[0]],'#e2edf6',1.6);
          else if(band[0][2]>1&&band[1][2]>1){
            const flap=[prev[0],band[0],band[1],prev[1]];
            path(flap,color,1);path(flap,color,0,true);
            path(flap,'rgba(15,18,39,'+(.1+.1*cos(a*9-s.time*8))+')',0,true);
            path([prev[0],band[0]],'#f8f4dcaf',1);
          }
          prev=band;
        }
        if(pilot!==u){
          const [x,y]=rootP;
          const h=clamp(15+c.f*5/max(1,d),15,35);
          path([[x-h-8,y-12],[x-h-8,y+6]],white,2);
          path([[x-h-8,y-12],[x-h+7,y-12],[x-h+4,y-8],[x-h+7,y-3],[x-h-8,y-3]],color,0,true);
        }
      }
    }
    function threatCompass(){
      if(u.respawn||s.interval||s.mode==='circuit')return false;
      const shots=s.enemies.filter(e=>e.firingAtYou>s.time&&!e.respawn);
      const missile=s.warning;
      if(!missile&&!shots.length)return false;
      // Project the bearing against the actual camera, including a roll,
      // so a silent edge cue never points into the wrong half of the glass.
      const wedge=(p,alert)=>{
        const d=sub(p,u.p),a=atan2(dot(d,c.axes[0]),dot(d,c.axes[2]));
        const r=tiny?39:54,col=alert?'#ff6048':'#ffb23e';
        ctx.save();ctx.translate(c.cx,c.cy);ctx.rotate(a-PI*.5);
        circle(0,0,r,'#301617a8',6,false,-.26,.26);
        circle(0,0,r,col,3,false,-.26,.26);
        path([[r+9,0],[r,4],[r,-4]],'#2c1212',2);
        path([[r+9,0],[r,4],[r,-4]],col,0,true);ctx.restore();
      };
      for(const j of shots)wedge(j.p,false);
      if(!missile)return true;
      const {dial}=missile,eta=root.WingSim.impactTime(s,o.solo);
      const rocket=dial&&s.rockets.find(v=>v.key===dial.key);
      if(rocket)wedge(rocket.p,true);
      const urgency=eta!=null&&eta<1.25,ready=u.flareCount>0&&u.flareWait<=0;
      const action=!u.flareCount?L('אין נורים'):u.flareWait>0?L('טעינה')+' '+u.flareWait.toFixed(1):
        !dial?L('נורים'):dial.ok?L('עכשיו'):coarse?L('לחצו בירוק'):L('F בירוק').replace('F',o.flareKey||'F');
      const ratio=tiny?.83:1,base=top+(tiny?44:53);
      ctx.save();ctx.translate(w/2,base);ctx.scale(ratio,ratio);
      const a=ready&&dial?.ok;
      panel(0,40,221,78,'#071724f0',9,a?'#67ffb8':urgency?'#ff866b':'#ffab688c');
      const angle=f=>PI*(1.12+f*.76),cx=0,cy=78,r=63;
      if(dial){
        const green=ready?'#4af597':'#64766c';
        ctx.lineCap='butt';
        circle(cx,cy,r,'#486170',9,false,angle(0),angle(1));
        for(let n=0;n<=20;n++){
          const t=angle(n/20);
          line(cos(t)*(r+6),cy+sin(t)*(r+6),cos(t)*(r+(n%5?8:10)),cy+sin(t)*(r+(n%5?8:10)),'#afcaddaa',1);
        }
        circle(cx,cy,r,green,10,false,angle(dial.center-dial.half),angle(dial.center+dial.half));
        for(const s of [-1,1]){
          const t=angle(dial.center+dial.half*s);
          line(cos(t)*(r-7),cy+sin(t)*(r-7),cos(t)*(r+7),cy+sin(t)*(r+7),'#e5fff4',1.6);
        }
        const t=angle(dial.needle);
        ctx.save();ctx.translate(cx,cy);ctx.rotate(t);
        const needle=[[25,-1],[r+8,-2.5],[r+11,0],[r+8,2.5],[25,1],[25,-1]];
        path(needle,'#071827',2.5);path(needle,'#fff',0,true);ctx.restore();
      }
      const ink=urgency?'#ff856c':'#ffe0b4';
      label(eta==null?'—':max(.1,eta).toFixed(1)+' s',-79,22,ink,14);
      label(rangeLabel(missile.dist),80,22,white,12);
      panel(0,60,99,24,a?'#74ffc2':'#1a3243',5);
      label(action,0,60,a?'#032918':ready?'#c5ffda':orange,13,750,false);
      for(const k of [-1,1]){
        const x=k*81;
        path([[x-k*10,54],[x,60],[x-k*10,66]],a?'#77ffc3':'#8da5b6',2);
        path([[x-k*2,54],[x+k*8,60],[x-k*2,66]],a?'#77ffc3':'#8da5b6',2);
      }
      ctx.restore();return true;
    }
    function compass(){
      const heading=(atan2(c.axes[2][0],c.axes[2][2])/TAU*360+360)%360, y=top+(tiny?49:61);
      const width=min(w*(compact?.48:.4),423);
      const k=width/77;
      ctx.save();
      for(let i=Math.floor(heading/5)-7;i<=Math.ceil(heading/5)+7;i++){
        const deg=((i*5)%360+360)%360,x=w/2+(i*5-heading)*k;
        if(abs(x-w/2)<23) continue;
        ctx.globalAlpha=clamp((width/2-abs(x-w/2))/25,0,1);
        line(x,y,x,y-(deg%15===0?7:4),white,1.3);
        if(deg%30===0&&abs(x-w/2)>29)label(['N','E','S','W'][deg/90]||deg,x,y+10,white,10,700,true,'center',true);
      }
      ctx.restore();
      panel(w/2,y+1,42,20,'#071f34c9',4);
      label(String(round(heading)%360).padStart(3,'0'),w/2,y+2,sky,12);
      path([[w/2-3,y+13],[w/2+3,y+13],[w/2,y+17]],sky,0,true);
    }
    function instruments(){
      const edge=ctx.createLinearGradient(0,0,0,h);
      edge.addColorStop(0,'#041732bc');edge.addColorStop(.23,'#04173200');
      edge.addColorStop(.68,'#04173200');edge.addColorStop(1,'#021223d9');
      ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
      if(c.seat>.63)root.WingCockpit.draw(ctx,c,s,o);
      const circuit=s.mode==='circuit',duel=s.mode==='duel'||s.format==='dogfight',ct=circuit?s.gate:u.kills;
      const left=s.limit?max(0,Math.ceil(s.limit-s.time)):Math.floor(s.time);
      const center=w/2,small=compact||tiny;
      const statusY=top+(tiny?23:30);
      const versus=duel&&!s.points;
      const pad=versus?(compact?clamp((w-198)/2,48,59):75):(compact?51:74);
      const statusSize=versus&&w<370?11:small?13:15;
      panel(center,statusY,pad*2+(versus?84:46),32,'rgba(6,23,44,.77)',9,'#e2faff40');
      label(s.points?s.points[1]:duel?L('יריב')+' '+s.enemies[0].kills:ct+'/'+s.goal,center-pad,statusY,s.flags?flagColor(1):s.points?red:duel?orange:sky,statusSize,700,!duel);
      label((s.points||duel)&&!s.limit?'×'+s.goal:timeLabel(left),center,statusY,s.limit&&left<=10?orange:white,small?15:17);
      label(s.points?s.points[0]:duel?L('אני')+' '+ct:s.score,center+pad,statusY,s.flags?flagColor(0):s.points?mint:duel?sky:orange,statusSize,700,!duel);
      const divide=pad*(versus&&!s.limit?.42:.5);
      for(const a of [-1,1])line(center+a*divide,statusY-6,center+a*divide,statusY+6,'#fff4');
      if(o.glance){
        const y=top+(tiny?54:65);
        label(o.glance<0?'◀  L 90°':'90° R  ▶',center,y,'#92ffaf',14,700,true,'center',true);
      }else if(c.seat<.65&&!s.warning&&!s.enemies.some(e=>e.firingAtYou>s.time))compass();
      if(!u.respawn){
        if(circuit){
          if(s.gates[s.gate]) {gateTarget(s.gates[s.gate]);pointer(s.gates[s.gate].p,true);}
        }else{
          const contacts=s.enemies.filter(e=>!e.respawn&&!e.safe&&root.WingSim.hostile(u,e));
          if(s.points)for(const e of s.enemies)if(!e.respawn&&!root.WingSim.hostile(u,e))friendly(e);
          const rank=e=>{
            const d=sub(e.p,u.p);
            return length(d)+1400*(1-dot(unit(d),c.axes[2]));
          };
          contacts.sort((a,b)=>rank(a)-rank(b));
          // Distant formations can project into one reticle. Keep the
          // nearest bracket unless the other pilot is firing or locked.
          const marked=[];
          for(const j of contacts){
            const [x,y,z]=project(c,j.p);
            if(z<5)continue;
            if(u.locked!==j&&j.firingAtYou<=s.time&&marked.some(p=>hypot(x-p[0],y-p[1])<21))continue;
            marked.push([x,y,j]);
          }
          for(let i=marked.length-1;i>=0;i--)marker(marked[i][2],i===0);
          if(s.flags){
            const dest=root.WingSim.flagTarget(s);
            pointer(dest.p,false,flagColor(dest.team));
          }else if(contacts.length)pointer(contacts[0].p,false);
        }
        if(!o.glance)aim();
        flightTapes();
      }
      if(c.seat>.65)return;
      const y=h-bottom-(coarse?(tiny?26:40):35);
      // On narrow touch screens the centered gauges would sit underneath
      // the right-hand controls. Use the open space on the steering side.
      const width=w-(o.safeLeft||0)-(o.safeRight||0);
      const x=coarse&&width<680?(o.safeLeft||0)+width*.31:w*.5;
      const bar=coarse?clamp(width*.262,74,160):clamp(w*.28,100,197);
      const base=y+(coarse?0:7);
      const hp=u.health,ab=round((1-u.heat)*100);
      if(u.shield>0){
        const gy=y-(coarse?36:41);
        panel(x,gy,64,21,'#08476ae6',6,'#8af7ff9e');
        label(L('מגן')+' '+Math.ceil(u.shield),x,gy,sky,13,700,false);
      }
      panel(x,y,bar+18,coarse?42:56,'#03182dcf',9,'#d0f2ff38');
      if(!coarse){
        const ammo=u.reload>0?'↻ '+u.reload.toFixed(1):u.ammo;
        const active=u.boost?'BOOST':o.input.brake?'BRAKE':u.cooling?'COOL':'MIL';
        const line=(circuit?active:'GUN '+ammo+'  MSL '+u.missiles+'  FLR '+u.flareCount)+(u.fit?'  AB '+Math.ceil(u.fuel)+'s':'');
        label(line,x,y-15,white,clamp(bar/14,9,12));
      }
      function barGraph(v,cy,color,icon){
        const x0=x-bar/2, left=x0+16, width=bar-18;
        ctx.fillStyle='#92b1c75c';ctx.fillRect(left,cy-2,width,4);
        ctx.fillStyle=color;ctx.fillRect(left,cy-2,width*clamp(v,0,1),4);
        if(icon==='hp') {
          path([[x0+1,cy-4],[x0+6,cy-6],[x0+11,cy-4],[x0+10,cy+2],[x0+6,cy+6],[x0+2,cy+2]],color,1.6);
        } else {
          for(const d of [-2,2])path([[x0+2,cy+d+2],[x0+6,cy+d-2],[x0+10,cy+d+2]],color,1.6);
        }
      }
      barGraph(hp/100,base-7,hp>35?mint:red,'hp');
      barGraph(ab/100,base+7,u.cooling?orange:sky,'ab');
      if(!coarse&&!tiny&&w>650) {
        label(round(hp)+'%',x+bar/2+17,base-7,white,11,700,true,'left',true);
        label(ab+'%',x+bar/2+17,base+7,white,11,700,true,'left',true);
      }
      if(!circuit&&!duel&&!s.points&&s.format!=='quick'){
        const rival=s.enemies.reduce((a,b)=>a.kills>=b.kills?a:b);
        const lead=u.kills>=rival.kills?u:rival;
        const xx=coarse?53+(o.safeLeft||0):w-65,yy=top+(coarse?tiny?65:78:84);
        panel(xx,yy,78,22,'rgba(6,23,44,.70)',6);
        const col=lead===u?sky:orange;
        path([[xx-32,yy-4],[xx-28,yy],[xx-25,yy-5],[xx-22,yy],[xx-18,yy-4],[xx-20,yy+4],[xx-30,yy+4]],col,1,true);
        label(lead.name+' '+lead.kills,xx+9,yy,col,11);
      }
    }
    function feedback(){
      if(!o.calm&&s.rumble>0) {
        const r=ctx.createRadialGradient(w/2,h/2,10,w/2,h/2,max(w,h)*.6);
        r.addColorStop(0,'#ee300000');r.addColorStop(1,'rgba(255,55,27,'+min(.6,s.rumble*2)+')');
        ctx.fillStyle=r;ctx.fillRect(0,0,w,h);
      }
      const y=top+min(h*.30,tiny?84:105);
      const first=s.alerts[0];
      let msg='',color=white;
      if(s.interval>0){
        const trading=!u.health&&!s.enemies[0].health;
        msg=(trading?L('הפלה הדדית'):u.health?L('הפלה לזכותך'):L('הפלה ליריב'))+' '+L('· סיבוב נוסף בעוד')+' '+Math.ceil(s.interval);
        color=trading?white:u.health?mint:orange;
      }else if(u.respawn>0)msg=s.recovering?L('השער הוחמץ · ניסיון נוסף'):L('חזרה לאוויר בעוד')+' '+Math.ceil(u.respawn);
      else if(s.warning||first?.key==='kill'||s.enemies.some(j=>j.firingAtYou>s.time)||s.confirmed&&s.time-s.confirmed.at<1.44)return;
      else if(s.near<93&&u.pitch<-.03){msg=L('גובה נמוך · למשוך למעלה');color=orange;}
      else if(s.auto)msg=phrases().return;
      else if(u.jammed){msg=L('התותח מתקרר');color=orange;}
      else if(u.reload>0)msg=L('טעינה מחדש ·')+' '+u.reload.toFixed(1);
      // Keep gate points out of the line of flight. The next distance
      // can project directly beneath the upper-center message banner.
      else if(first?.key==='gate'){
        const x=46+(o.safeLeft||0),y=top+76;
        const reference=s.benchmark?.[s.gate-1];
        const delta=reference==null?null:Math.round((s.splits[s.gate-1]-reference)*10)/10;
        const second=delta!==null||s.chain>1;
        const overlap=gateLabel&&abs(x-gateLabel.x)<77&&abs(y-gateLabel.y)<(second?40:27);
        const cy=overlap?y+40:y;
        panel(x,cy+(second?8:0),second?76:60,second?40:23,'#062237ed',7,'#96ffdc6b');
        label('+'+first.arg,x,cy,s.chain?orange:mint,14);
        if(delta!==null)label((delta>0?'+':'')+delta.toFixed(1)+' s',x,cy+17,delta>0?orange:mint,12);
        else if(second)label(L('רצף')+' '+s.chain,x,cy+17,white,12);
        return;
      }
      else if(first?.key==='mistimed'){msg=L('תזמון שגוי · פגיעת טיל');color=red;}
      else if(first&&['stolen','returned','captured'].includes(first.key)){
        const text={
          stolen:[L('הדגל שלנו נלקח'),L('הדגל בידינו')],
          returned:[L('הדגל שלנו חזר'),L('דגל היריב חזר לבסיס')],
          captured:[L('נקודה ליריבים'),L('נקודה לקבוצה שלנו')]
        };
        msg=text[first.key][first.arg?1:0];color=first.good?mint:orange;
      }
      else if(first?.key==='harder'){msg=L('דרגת קרב')+' '+(s.pressure+1)+' '+L('· היריבים מתחזקים');color=orange;}
      else if(first) {
        msg=first.key==='supply'?L('רצף')+' '+first.arg+' · '+phrases().supply:phrases()[first.key]+(first.arg?'  \u2066+'+first.arg+'\u2069':'');
        color=first.good?mint:orange;
      }else if(o.target!=null){msg=s.score>o.target?L('עברתם את היעד'):L('יעד')+'  '+(o.target+1);color=s.score>o.target?mint:white;}
      if(msg){
        const x=w/2,width=min(w-20,28+msg.replace(/[\u2066\u2069]/g,'').length*9);
        let cy=u.respawn||s.interval?c.cy:compact&&coarse?(w<360?y+48:y+30):y;
        if(gateLabel&&abs(x-gateLabel.x)<width/2+34&&abs(cy-gateLabel.y)<28){
          cy=gateLabel.y>top+128?gateLabel.y-30:gateLabel.y+30;
        }
        panel(x,cy,width,30,s.warning?'#852b21e6':'#05182fc9',8);
        label(msg,x,cy,color,14,700,false);
      }
    }
    function draw(cam,sim,options) {
      c=cam;s=sim;o=options;w=c.w;h=c.h;u=s.u;gateLabel=null;
      coarse=o.touch;compact=w<650;tiny=h<475;top=o.safeTop||0;bottom=o.safeBottom||0;
      scale=canvas.width/w;
      ctx.setTransform(scale,0,0,canvas.height/h,0,0);ctx.clearRect(0,0,w,h);
      ctx.lineCap='round';ctx.lineJoin='round';ctx.direction='ltr';
      vapour();
      if(c.menu)return;
      tapes=tapeLayout();
      effects();
      if(s.format==='replay'){root.WingCockpit.draw(ctx,c,s,o);replayHUD();return;}
      flagScene();instruments();feedback();confirmation();threatCompass();
    }
    return {draw};
  }
  root.WingHUD={create,timeLabel};
})(window);
