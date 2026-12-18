/* Screen-space instrumentation, vapor trails and transient effects. */
(function (root) {
  'use strict';
  const {PI,TAU,add,dot,sub,mul,unit,length,local,basis,clamp,mix,wrap,hash}=root.WingSim;
  const {project,model}=root.WingWorld;
  const {cos,sin,min,max,round,abs,atan2,sqrt,hypot}=Math;
  const sky='#73eeff',white='#f8fdff',orange='#ffcd75',red='#ff6955',mint='#78ffcc',navy='#051627';
  const phrases={decoy:'היריב פיזר נורים',kill:'הפלה',supply:'סיוע זמין',repair:'תיקון בוצע',resupply:'החימוש חודש',shield:'מגן פעיל',ground:'פגיעה בקרקע',down:'המטוס נפגע',return:'חזרה לזירה',gate:'שער',dodge:'התחמקות'};
  const timeLabel=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  const rangeLabel=n=>n>999?(n/1000).toFixed(1)+' km':round(n)+' m';
  const rect=(x,y,w,h)=>[x-w/2,y-h/2,w,h];
  function create(canvas) {
    const ctx=canvas.getContext('2d');
    let c,s,o,w,h,u,compact,tiny,coarse,scale,top,bottom,gateLabel;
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
      ctx.direction=mono?'ltr':'rtl';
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
      const msg='הפלה  ·  '+name;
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
    function fastener(x,y,r){
      circle(x,y+1,r+.7,'#8399a68c',1,true);
      circle(x,y,r+.45,'#020912',1,true);
      circle(x,y,r*.76,'#607382',1,true);
      line(x-r*.44,y+r*.29,x+r*.44,y-r*.29,'#162231',.91);
    }
    function cockpit(){
      const bottomY=h*.82,center=w*.5;
      const glass=ctx.createLinearGradient(0,bottomY-46,0,h);
      glass.addColorStop(0,c.haze?'#6c5a51':'#455764');
      glass.addColorStop(.15,'#2a3640');glass.addColorStop(.25,'#111923');glass.addColorStop(1,'#060c14');
      const skyLight=clamp(dot(c.sun,c.axes[2]),0,1);
      const rimLight=c.haze?'#f8b679':'#bad9ec';
      for(const sign of [1,-1]) {
        ctx.save();if(sign<0){ctx.translate(w,0);ctx.scale(-1,1);}
        ctx.beginPath();ctx.moveTo(-5,h*.77);
        ctx.bezierCurveTo(w*.04,h*.37,-w*.1,h*.28,w*.25,-h*.07);
        const thick=max(10,min(35,w*.021));
        for(const [k,col] of [[1,'#080f17'],[.83,'#3e5161'],[.67,'#182635'],[.31,'#203441'],[.05,'#687e8a']]){
          ctx.lineWidth=thick*k;ctx.strokeStyle=col;ctx.stroke();
        }
        // Small recessed screws follow the same cubic arch as the canopy.
        if(!tiny)for(let i=1;i<=8;i++){
          const a=i*.105,b=1-a;
          const x=-5*b*b*b+w*(.12*b*b*a-.30*b*a*a+.25*a*a*a);
          const y=h*(.77*b*b*b+1.11*b*b*a+.84*b*a*a-.07*a*a*a);
          if(y>top+49)fastener(x,y,thick*.117);
        }
        ctx.restore();
      }
      const hudWidth=min(w*.56,h*.54),k=hudWidth/2,y=h*.29,x=center;
      // Transparent combiner. These marks show the actual pitch and bank.
      const combiner=[[x-k,bottomY-26],[x-k*.85,y],[x-k*.74,y-15],[x+k*.74,y-15],[x+k*.85,y],[x+k,bottomY-26]];
      const film=ctx.createLinearGradient(x-k,y-11,x+k,bottomY);
      film.addColorStop(0,'#87f8e840');film.addColorStop(.155,'#20876521');
      film.addColorStop(.52,'#13342c30');film.addColorStop(1,'#0b474c45');
      path(combiner,film,0,true);
      path(combiner.map(([p,q])=>[p,q+2]),'#071d286e',2);
      path(combiner,'#c8ffebae',1.6);
      ctx.save();ctx.clip();ctx.translate(x,c.cy);
      ctx.rotate(atan2(c.axes[0][1],c.axes[1][1]));
      const pitch=Math.asin(clamp(c.axes[2][1],-1,1));
      const plane=round(pitch*180/PI/5);
      for(let n=plane-3;n<=plane+3;n++){
        const dy=Math.tan(pitch-n*PI/36)*c.f;
        const span=k*(n===0?.75:n%2?.34:.46),inner=min(29,span*.60);
        if(abs(dy)>h*.20)continue;
        for(const sign of [-1,1]){
          const x0=sign*inner,x1=sign*span;
          ctx.setLineDash(n<0?[4,3]:[]);
          const ticks=[[x0,dy],[x1,dy],[x1,dy+Math.sign(n)*5]];
          path(ticks,'#1035278c',2.7);path(ticks,'#91ffcdcc',1.1);ctx.setLineDash([]);
          if(n%2===0&&k>(n===0?157:95))label(n*5,x1+sign*15,dy,mint,10,600,true,'center',true);
        }
      }
      ctx.restore();
      const rim=[[0,h*.7],[w*.23,bottomY],[x-k,bottomY-20],[x-k*.84,bottomY-38],[x+k*.84,bottomY-38],
        [x+k,bottomY-20],[w*.77,bottomY],[w,h*.7]];
      path([...rim,[w,h],[0,h]],glass,1,true);
      path(rim,'#060b13',8);path(rim,'#354859',4);
      path(rim,rimLight,1);
      ctx.save();
      path([...rim,[w,h],[0,h]],'#070c1518',1,true);ctx.clip();
      // The coaming catches the light as the aircraft turns.
      const lightPos=x+w*.8*dot(c.sun,c.axes[0]);
      const reflection=ctx.createRadialGradient(lightPos,bottomY-60,5,lightPos,bottomY-50,w*.47);
      reflection.addColorStop(0,rimLight);reflection.addColorStop(1,rimLight+'00');
      ctx.globalAlpha=.28*skyLight;ctx.fillStyle=reflection;ctx.fillRect(0,h*.57,w,h*.43);
      ctx.restore();
      for(const side of [-1,1]){
        const inset=x+side*k*.844;
        const mount=[[inset-side*11,bottomY-40],[inset+side*2,bottomY-40],
          [x+side*(k+11),bottomY-17],[x+side*(k+7),bottomY+23],[inset-side*6,bottomY+19]];
        path(mount,'#0a121b',1,true);path(mount,'#53616c',1);
        fastener(inset-side*3,bottomY-32,2.2);
        if(!compact&&!tiny){
          fastener(x+side*(k-7),bottomY-11,2.4);
          const flange=x+side*w*.368;
          for(let i=0;i<7;i++){
            const q=flange+side*(i-3)*6,t=bottomY-11-side*(q-flange)*.34;
            line(q,t,q+side*6,t+9,'#010913',3.2);
            line(q-1,t,q+side*5,t+9,'#7892a047',.86);
          }
        }
      }
      const wide=!compact&&!tiny;
      const phone=coarse&&compact&&h>w;
      const dialWidth=phone?min(w*.33,132):min(hudWidth*.83,w*.54);
      const y0=phone?h-bottom-133:bottomY-2,diam=min(33,dialWidth*(phone?.25:.18));
      panel(x,y0,dialWidth,diam+17,'#07131f',7,'#536272');
      for(let n=phone?1:0;n<(phone?4:5);n++){
        const x0=x+(n-2)*dialWidth*(phone?.30:.19),r=diam*.43;
        const v=[u.speed/295,1-u.heat,u.health/100,clamp(u.p[1]/2000,0,1),u.ammo/300][n];
        circle(x0,y0,r+3,'#526170',1.3);
        circle(x0,y0,r+1,'#111c26',2);
        if(wide)for(let i=0;i<=8;i++){
          const a=(.75+i*.1875)*PI;
          line(x0+cos(a)*(r-2.5),y0+sin(a)*(r-2.5),x0+cos(a)*(r-4.7),y0+sin(a)*(r-4.7),'#91a8b9',.8);
        }
        circle(x0,y0,r,'#40505c',1.6,false,PI*.75,PI*2.25);
        const arc=PI*(.75+1.5*clamp(v,0,1));
        circle(x0,y0,r,v<.23?orange:mint,2,false,PI*.75,arc);
        line(x0,y0,x0+cos(arc)*r*.74,y0+sin(arc)*r*.74,'#f2f8f3',1.3);
        circle(x0,y0,1.8,'#b8c7c8',1,true);
        if(wide)label(['SPD','AB','HP','ALT','GUN'][n],x0,y0+r-1,'#83a9bb',8);
      }
      if(wide&&w>796&&h>=565){
        for(const sign of [-1,1]){
          const mx=x+sign*min(w*.29,k*1.39),my=bottomY+45;
          const dw=min(w*.163,162);
          panel(mx,my+3,dw+18,77,'#04090f',6,'#34414d');
          panel(mx,my,dw+12,70,'#111e28',5,'#465867');
          panel(mx,my,dw,58,'#021c24',3,'#526475');
          for(const side of [-1,1])for(let j=-2;j<=2;j++) {
            panel(mx+j*dw/6,my+side*31,dw*.095,5,'#496173',1);
          }
          if(sign===1) {
            const seg=(dw-42)/14;
            for(const [k,name] of ['SPD','AB','HP'].entries())label(name,mx-dw/2+15,my+(k-1)*15,'#8ec1bd',9);
            for(let j=0;j<14;j++){
              const z=mx-dw/2+33+j*seg;
              const val=j/14;
              for(const off of [-15,0,15]){
                const live=off<0?u.speed/295:off?u.health/100:1-u.heat;
                panel(z,my+off,seg*.68,8,val<live?(off<0&&val>.82||off>=0&&live<.24?orange:mint):'#23414b',1);
              }
            }
          }else{
            for(let q=-2;q<=2;q++)line(mx+q*dw/6,my-19,mx+q*dw/6,my+19,'#26565c');
            // Sample the collision mesh and the actual velocity vector.
            const dots=[],route=[],scale=max(u.p[1]*1.14,440);
            let warn=false;
            for(let i=0;i<29;i++){
              const fraction=i/28,pt=add(u.p,u.v,6*fraction),floor=root.WingSim.floor(pt[0],pt[2]);
              const px=mx+dw*(fraction-.5)*.85;
              dots.push([px,my+20-36*clamp(floor/scale,0,1)]);
              route.push([px,my+20-36*clamp(pt[1]/scale,0,1)]);
              if(floor+22>=pt[1])warn=true;
            }
            path([...dots,[mx+dw*.425,my+22],[mx-dw*.425,my+22]],'#16514f',1,true);
            path(dots,mint,1.35);
            path(route,warn?red:orange,1.45);
            circle(route[0][0],route[0][1],2,white,1,true);
          }
        }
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
      if(attacking||first||locked||(!compact&&distance<1500)){
        const range=rangeLabel(distance),title=target.name+'  '+range,ty=y-r-17;
        const width=title.length*6.7+12,tx=clamp(x,width/2+2,w-width/2-2);
        panel(tx,ty,width,18,attacking?'#520f08ec':'rgba(35,24,32,.72)',4);
        label(s.mode==='duel'?target.name+'  \u2066'+range+'\u2069':title,tx,ty,color,s.mode==='duel'?12:11,700,s.mode!=='duel');
        line(x-18,y+r+8,x+18,y+r+8,'#253348b3',3);
        line(x-18,y+r+8,x-18+36*target.health/100,y+r+8,red,3);
      }
      ctx.restore();
    }
    function pointer(p,gate) {
      const d=sub(p,u.p),X=dot(d,c.axes[0]),Y=-dot(d,c.axes[1]),Z=dot(d,c.axes[2]);
      const [x,y]=project(c,p);
      if(Z>0&&x>20&&x<w-20&&y>top+66&&y<h-bottom-64)return;
      // A target at our six should tell us which way to turn. The
      // vertical screen projection alone would point through the ceiling.
      const azimuth=wrap(atan2(d[0],d[2])-u.yaw-(o.orbit||0));
      const climb=atan2(d[1],hypot(d[0],d[2]))-u.pitch-(o.lookY||0);
      const angle=Z<0?atan2(-climb,azimuth||PI):atan2(Y,X||.001);
      const rx=min(w*.5-(compact?82:105),310),ry=min(h*(tiny?.17:.225),180);
      const q=1/sqrt((cos(angle)/rx)**2+(sin(angle)/ry)**2);
      const px=c.cx+cos(angle)*q,py=c.cy+sin(angle)*q;
      ctx.save();ctx.translate(px,py);ctx.rotate(angle);
      const triangle=[[9,0],[-7,-8],[-4,0],[-7,8]];
      path(triangle,'#061732aa',5);path(triangle,gate?sky:orange,0,true);ctx.restore();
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
      if(u.lock)label(u.lock>=1?'שחרור לשיגור':'נעילה',x,y+43,u.lock>=1?mint:orange,14,700,false,'center',true);
      if(!coarse && o.cursor) {
        const [mx,my]=o.cursor;
        line(x,y,mx,my,'#f4ffff44',1);
        circle(mx,my,6,'#ffffff',1.7);circle(mx,my,1,'#ffffff',1,true);
      }
      ctx.restore();
    }
    function radar() {
      const r=clamp(min(w,h)*.079,32,63);
      const x=coarse?w-r-17-(o.safeRight||0):r+22,y=coarse?top+79+r:h-bottom-r-26;
      if(tiny&&coarse)return;
      ctx.save();ctx.translate(x,y);
      circle(0,0,r,'rgba(6,27,42,.53)',0,true);
      for(const k of [.52,1])circle(0,0,r*k,'#bff4ff70',1);
      line(-r,0,r,0,'#9be8ef52');line(0,-r,0,r,'#9be8ef52');
      path([[-r*.58,-r*.8],[0,0],[r*.58,-r*.8]],'#99ebff22',1,true);
      path([[-4,5],[0,-6],[4,5],[0,3]],sky,1,true);
      const ax=basis(u.yaw,0);
      const contacts=s.mode==='circuit'?s.gates.slice(s.gate,s.gate+4):s.enemies;
      contacts.forEach((j,i)=>{
        if(j.respawn)return;
        const d=sub(j.p,u.p),k=(r-4)/max(1800,length(d));
        const x=dot(d,ax[0])*k,y=-dot(d,ax[2])*k;
        if(s.mode==='circuit')circle(x,y,3,i===0?sky:white,1,i===0);
        else {
          if(j.firingAtYou>s.time)circle(x,y,5,orange,1.75);
          ctx.fillStyle=j===u.locked?mint:red;ctx.fillRect(x-2,y-2,4.4,4.4);
        }
      });
      ctx.restore();
    }
    function gauge(x,y,val,unitLabel,index,step) {
      const a=index?1:-1,wide=!compact&&!tiny;
      const width=wide?66:49;
      if(wide){
        for(let n=-6;n<=6;n++){
          const pos=(n+val%step/step)*10;
          if(abs(pos)<13)continue;
          const x0=x+a*(width/2-3);
          line(x0,y+pos,x0-a*(n%3===0?16:9),y+pos,'#fff9',1);
        }
      }
      panel(x,y,width,wide?24:21,'#061d2ebd',3,'#ccf3ff88');
      label(Math.round(val),x,y,white,wide?15:13);
      label(unitLabel,x,y+19,white,10,700,true,'center',true);
    }
    function threatCompass(){
      if(u.respawn||s.interval||s.mode==='circuit')return false;
      const shots=s.enemies.filter(e=>e.firingAtYou>s.time&&!e.respawn);
      const missile=s.warning;
      if(!missile&&!shots.length)return false;
      const bearing=j=>{const d=sub(j.p,u.p);return wrap(atan2(d[0],d[2])-u.yaw);};
      const clk=a=>((Math.round(a*6/PI)+12)%12)||12;
      const wedge=(a,missile)=>{
        const r=tiny?43:59,rot=a-PI*.5,col=missile?'#ff4939':'#ffb23e';
        ctx.save();ctx.translate(c.cx,c.cy);ctx.rotate(rot);
        circle(0,0,r,'#281519bf',7,false,-.33,.33);
        circle(0,0,r,col,3.4,false,-.33,.33);
        path([[r+11,0],[r-1,6],[r-1,-6]],'#290c10',3);
        path([[r+11,0],[r-1,6],[r-1,-6]],col,0,true);
        ctx.restore();
      };
      shots.sort((a,b)=>b.firingAtYou-a.firingAtYou);
      for(const j of shots)wedge(bearing(j),false);
      const x=w/2,y=top+(tiny?62:76);
      if(missile){
        wedge(missile.angle,true);
        const eta=missile.eta;
        const urgent=eta!=null&&eta<1.35;
        const action=!u.flareCount?'אין נורים':u.flareWait>0?'טעינה '+u.flareWait.toFixed(1)+' ש׳':
          (coarse||s.mode==='duel'?'נורים עכשיו':'נורים עכשיו  F');
        const name=String(missile.source||'').slice(0,10);
        const header='טיל · '+name+' · שעה '+clk(missile.angle);
        const width=min(w<510?w-28:300,276);
        panel(x,y,width,41,urgent?'#9c2318f5':'#401419ef',3,'#ff7556');
        label(header,x,y-9,'#ffcab3',12,700,false);
        label((eta==null?'—':'≈'+max(.1,eta).toFixed(1)+'s')+'   '+round(missile.dist)+'m',x-width*.235,y+8,white,13);
        label(action,x+width*.222,y+8,'#ffdc97',13,750,false);
        line(x-width/2,y+20,x-width/2+width*clamp((eta??4)/4,.01,1),y+20,'#ff674c',2.5);
      }else{
        const j=shots[0],a=bearing(j);
        const text='ירי · '+j.name+' · שעה '+clk(a)+(shots.length>1?'  +'+(shots.length-1):'');
        panel(x,y-5,min(240,text.length*8+22),23,'#341a11ec',3,'#f49e44');
        label(text,x,y-5,'#ffda9b',13,750,false);
      }
      return true;
    }
    function compass(){
      const heading=(u.yaw/TAU*360+360)%360, y=top+(tiny?49:61);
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
      if(o.cockpit)cockpit();
      const circuit=s.mode==='circuit',duel=s.mode==='duel'||s.format==='dogfight',ct=circuit?s.gate:u.kills;
      const left=s.limit?max(0,Math.ceil(s.limit-s.time)):Math.floor(s.time);
      const center=w/2,small=compact||tiny;
      const statusY=top+(tiny?23:30);
      const pad=compact?51:74;
      panel(center,statusY,pad*2+46,32,'rgba(6,23,44,.77)',9,'#e2faff40');
      label(duel?'יריב '+s.enemies[0].kills:ct+'/'+s.goal,center-pad,statusY,duel?orange:sky,small?13:15,700,!duel);
      label(timeLabel(left),center,statusY,s.limit&&left<=10?orange:white,small?15:17);
      label(duel?'אני '+ct:s.score,center+pad,statusY,duel?sky:orange,small?13:15,700,!duel);
      for(const a of [-1,1])line(center+a*pad*.5,statusY-6,center+a*pad*.5,statusY+6,'#fff4');
      if(!s.warning&&!s.enemies.some(e=>e.firingAtYou>s.time))compass();
      if(!u.respawn){
        if(circuit){
          if(s.gates[s.gate]) {gateTarget(s.gates[s.gate]);pointer(s.gates[s.gate].p,true);}
        }else{
          const contacts=s.enemies.filter(e=>!e.respawn&&!e.safe);
          const rank=e=>{
            const d=sub(e.p,u.p);
            return length(d)+1400*(1-dot(unit(d),c.axes[2]));
          };
          contacts.sort((a,b)=>rank(a)-rank(b));
          for(let i=contacts.length-1;i>=0;i--)marker(contacts[i],i===0);
          if(contacts.length)pointer(contacts[0].p,false);
        }
        aim();
        const margin=compact?35:53;
        const height=tiny&&coarse?min(c.cy,h-bottom-202):c.cy;
        const y=coarse&&tiny?max(top+95,height):c.cy;
        if(s.format!=='quick'||y>205)gauge(margin+(o.safeLeft||0),y,u.speed*3.6,'KM/H',0,25);
        else if(w>=590)label(round(u.speed*3.6)+' KM/H',146+(o.safeLeft||0),top+69,white,11);
        if(coarse&&w>h&&h-top-bottom<297&&!circuit){
          // A short browser viewport leaves no room for a two-line
          // altimeter above Roll. Align a single readout with the leader.
          const x=w-53-(o.safeRight||0);
          panel(x,top+65,78,22,'rgba(6,23,44,.7)',6);
          label(round(u.p[1])+' M',x,top+65,white,12);
        }else gauge(w-margin-(o.safeRight||0),y,u.p[1],'M',1,50);
      }
      radar();
      const y=h-bottom-(coarse?(tiny?26:40):35);
      // Leave space for both thumbs and the screen cutout on short phones.
      const width=w-(o.safeLeft||0)-(o.safeRight||0);
      const x=w*.5,bar=coarse?min(clamp(w*.262,74,160),tiny&&w>h?max(62,width-432):160):clamp(w*.28,100,197);
      const base=y+(coarse?0:7);
      const hp=u.health,ab=round((1-u.heat)*100);
      if(u.shield>0){
        const gy=y-(coarse?36:41);
        panel(x,gy,64,21,'#08476ae6',6,'#8af7ff9e');
        label('מגן '+Math.ceil(u.shield),x,gy,sky,13,700,false);
      }
      panel(x,y,bar+18,coarse?42:56,'#03182dcf',9,'#d0f2ff38');
      if(!coarse){
        const ammo=u.reload>0?'↻ '+u.reload.toFixed(1):u.ammo;
        const active=u.boost?'BOOST':o.input.brake?'BRAKE':u.cooling?'COOL':'MIL';
        const line=circuit?active:'GUN '+ammo+'   MSL '+u.missiles+'   FLR '+u.flareCount;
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
      if(!circuit&&!duel&&s.format!=='quick'){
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
        msg=(trading?'הפלה הדדית':u.health?'הפלה לזכותך':'הפלה ליריב')+' · סיבוב נוסף בעוד '+Math.ceil(s.interval);
        color=trading?white:u.health?mint:orange;
      }else if(u.respawn>0)msg=s.recovering?'השער הוחמץ · ניסיון נוסף':'חזרה לאוויר בעוד '+Math.ceil(u.respawn);
      else if(s.warning||first?.key==='kill'||s.enemies.some(j=>j.firingAtYou>s.time)||s.confirmed&&s.time-s.confirmed.at<1.44)return;
      else if(s.near<93&&u.pitch<-.03){msg='גובה נמוך · למשוך למעלה';color=orange;}
      else if(s.auto)msg=phrases.return;
      else if(u.jammed){msg='התותח מתקרר';color=orange;}
      else if(u.reload>0)msg='טעינה מחדש · '+u.reload.toFixed(1);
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
        else if(second)label('רצף '+s.chain,x,cy+17,white,12);
        return;
      }
      else if(first) {
        msg=first.key==='supply'?'רצף '+first.arg+' · '+phrases.supply:phrases[first.key]+(first.arg?'  \u2066+'+first.arg+'\u2069':'');
        color=first.good?mint:orange;
      }else if(o.target!=null){msg=s.score>o.target?'עברתם את היעד':'יעד  '+(o.target+1);color=s.score>o.target?mint:white;}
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
      effects();instruments();feedback();confirmation();threatCompass();
    }
    return {draw};
  }
  root.WingHUD={create,timeLabel};
})(window);
