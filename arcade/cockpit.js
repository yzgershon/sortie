/* Pilot's view. The coaming is a static texture for each airframe. The
   canopy, indicators, flight path, radar and instruments are drawn from
   the current view and flight state, including in an offline build. */
(function(root){
  'use strict';
  const S=root.WingSim,{PI,TAU,clamp,mix}=S;
  const {sin,cos,min,max,abs,hypot,round}=Math;
  const cache=new Map();
  const base=document.currentScript?.src||document.baseURI;
  function warm(id){
    if(id===3||!S.specs[id])id=1;
    if(!cache.has(id)){
      const image=new Image();
      image.decoding='async';
      image.src=root.WingTextures?.[id]||new URL('seat-'+id+'.webp',base).href;
      cache.set(id,image);
    }
    return cache.get(id);
  }
  // Coordinates are in the native 2172 x 724 panel art. A view always
  // retains the texture aspect ratio. Only the current aircraft is drawn.
  function draw(g,c,s,o){
    const {w,h}=c,j=s.u,id=o.id===3?1:o.id;
    const sheet=warm(id);
    const old=id===4||id===5||id===6;
    const bar=id===6,light=id===1||id===2||id===7;
    const r=S.rollAngle(j),heading=j.yaw+(cos(j.pitch)<0?PI:0);
    const up=Math.asin(sin(j.pitch));
    const scale=clamp((c.seat-.63)/.37,0,1);
    if(!scale)return;
    const wide=clamp(max(w*[.585,.55,.62,.54,.567,.568,.592,.57][id],h*1.03),w*.465,min(h*1.28,w*1.43));
    const unit=wide/2172;
    const height=wide/3;
    const swaying=o.calm?0:clamp((j.turn||0)*.007+(o.orbit||0)*.155,-.11,.11);
    const x=w*(.5-swaying),y=h-height*(id===2 ? .90 : .927)+(1-scale)**1.4*h*.44+
      (o.calm?0:h*((o.lookY||0)*.115+clamp((j.climb||0)*.011,-.011,.011)));
    const left=x-wide/2,right=x+wide/2;
    const shape=(pts,fill,edge,width=1)=>{
      g.beginPath();g.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)g.lineTo(...pts[i]);
      if(fill){g.closePath();g.fillStyle=fill;g.fill();}
      if(edge){g.lineWidth=width;g.strokeStyle=edge;g.stroke();}
    };
    const line=(x,y,z,t,ink,width)=>shape([[x,y],[z,t]],null,ink,width);
    const disk=(x,y,r,ink,stroke,width=1,a=0,b=TAU)=>{
      g.beginPath();g.arc(x,y,r,a,b);
      if(ink){g.fillStyle=ink;g.fill();}
      if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
    };
    const grad=(x,y,l,b,colors)=>{
      const fade=g.createLinearGradient(x,y,l,b);colors.forEach((v,i)=>fade.addColorStop(i/(colors.length-1),v));return fade;
    };
    function screw(x,y,d){
      disk(x,y,d,'#070a0e','#515353',.6);disk(x-.15*d,y-.18*d,d*.67,'#686a69');
      line(x-d*.52,y+d*.32,x+d*.48,y-d*.58,'#171c21',.8);
    }
    // Look over the canopy sill without carrying the forward panel or
    // gunsight around with the pilot's head. The wing is real scene geometry.
    if(o.glance){
      g.save();g.globalAlpha*=scale;
      if(o.glance<0){g.translate(w,0);g.scale(-1,1);}
      const rim=h*.865,depth=clamp(h*.064,18,44);
      g.fillStyle=grad(0,0,0,h,['#558bac38','#d8ffff03','#53879915']);
      g.fillRect(0,0,w,h);
      const rail=grad(0,rim,0,rim+depth,['#101318','#62686a','#33383c','#14171c','#080c12']);
      shape([[-1,rim],[w+1,rim],[w+1,h+1],[-1,h+1]],rail,'#0d121b',3);
      line(0,rim+depth*.19,w,rim+depth*.19,'#b9c9d05e',1.5);
      for(let k=0;k<9;k++)screw((k+.5)*w/9,rim+depth*.49,depth*.12);
      g.restore();return;
    }
    function framing(side){
      const edge=side===1?right:left;
      const railY=y+height*(bar ? .45 : .55),lip=h*.702;
      g.save();if(side>0){g.translate(w,0);g.scale(-1,1);}
      const frame=side>0?w-edge:edge;
      const end=max(w*.145,frame+wide*.18),z=min(h,w)*.043;
      const border=(x0,y0,c1,c2,c3,c4,ex,ey,thick)=>{
        g.beginPath();g.moveTo(x0,y0);g.bezierCurveTo(c1,c2,c3,c4,ex,ey);
        for(const [d,col] of [[1.15,'#080b0fe8'],[1,'#515965'],[.91,'#171a20'],[.71,'#363c41'],[.6,'#1c2027'],[.39,'#10141b']]){
          g.lineWidth=thick*d;g.strokeStyle=col;g.stroke();
        }
      };
      const hand=o.calm?0:(1-scale)*w*.13;
      if(!light){
        const a=bar?.235:id===4?.285:id===5 ? .23 : .135;
        const base=w*(bar?.175:id===4?.132:id===5 ? .128 : .024)-hand;
        border(w*(a+.08)-hand,-z*2,w*(a-.055)-hand,h*.027,base+w*.02,h*.42,base,h*.852,z*(bar?1.17:.79));
        if(bar)border(w*.105-hand,-20,16,h*.087,8,h*.31,-3,h*.7,z*.46);
      }else{
        border(w*.135-hand,-z*2,w*.04-hand,h*.006,-9-hand,h*.154,-5-hand,h*.72,z*(id===2 ? .79 : .51));
      }
      const ch=lip+(old?-.036:0)*h;
      border(-18,ch,w*.085,ch+z*.58,end-z*1.84,railY-6,end,railY,z);
      const rail=grad(0,ch-z,0,h,['#323437','#181c20','#090a0e','#0a0d12']);
      shape([[0,ch],[w*.12,ch+z*.68],[end,railY-z*.27],[end+12,h+15],[-8,h+10]],rail);
      const join=grad(0,ch,0,h,['#5f686b','#181e25','#34383c','#111419']);
      shape([[0,ch+z*.22],[w*.063,ch+z*.66],[end,railY+z*.35],[end,h+1],[0,h]],join,'#11161e',1);
      shape([[0,ch+z*.89],[max(0,frame*.72),ch+z*1.24],[end+9,h-5],[0,h+2]],'#11161e');
      for(let i=0;i<6;i++){
        const t=i/6;
        screw(t*end,mix(ch+z*.35,railY+z*.25,t)+sin(t*PI)*3,clamp(z*.098,1,3.3));
      }
      if(frame>30){
        const foot=grad(0,h*.874,0,h,['#242a2f','#111416','#050709']);
        shape([[0,h*.863],[frame*.76,h*.878],[frame*1.36,h*1.04],[0,h]],foot,'#080b10',2);
        for(let i=0;i<7;i++){
          const u=frame*(.038+i*.091),v=h*(.892+.0055*i),sz=z*.15;
          disk(u,v,sz*1.7,'#0f1217','#444',.7);
          line(u,v,u+sz*.55,v-sz*1.62,i===1?'#d8b066':'#848480',sz*.8);
        }
      }
      g.restore();
    }
    // Junction between the instrument deck and the canopy rails.
    function bolster(side){
      const rim=side>0?w-right:left;
      if(rim<=0)return;
      g.save();
      if(side>0){g.translate(w,0);g.scale(-1,1);}
      g.translate(rim,y);g.scale(height,height);
      const mount=bar?.66:id===0?.64:id===4?.75:id===7?.74:.68;
      const strap=grad(-.16,0,.085,0,['#080b1100','#0c1117','#353939','#14181d','#10151b00']);
      shape([[-.18,mount+.12],[-.068,mount+.037],[.039,mount],[.091,1],[-.21,1]],strap);
      const face=grad(-.045,0,.073,0,['#14171a','#484b4b','#25282a','#0c1015']);
      shape([[-.058,mount+.087],[-.007,mount+.019],[.019,mount+.02],[.069,1],[-.081,1]],face,'#090c11',.009);
      line(-.051,mount+.09,-.007,mount+.031,'#858781',.009);
      line(.018,mount+.03,.057,.97,'#454747',.006);
      g.restore();
      const tx=side>0?right:left;
      for(const t of [mount+.085,mount+.2]){
        if(t<.95)screw(tx+side*height*.003,y+t*height,clamp(height*.014,1,3.1));
      }
    }
    // The HUD tapes are drawn separately over the physical sight glass.
    // The Adir uses a helmet cue instead of a glass combiner.
    function glass(){
      if(id===2)return;
      const ww=min(max(wide*(old ? .145 : .175),h*.182),w*.215);
      const sightTop=c.cy-clamp(h*(old?.083:.109),22,92);
      const sy=max(y-height*1.03,min(y-height*(old?.46:.64),sightTop+(1-scale)**1.4*h*.44));
      const ey=y+height*.18;
      g.save();g.translate(x,0);
      const lens=grad(0,sy,0,ey,[old?'#c8ac6315':'#9eefd915','#c6fafa08','#86d2a717']);
      shape([[-ww*.55,ey],[-ww*.49,sy+9],[-ww*.37,sy],[ww*.37,sy],[ww*.49,sy+9],[ww*.55,ey]],lens,'#14292b8e',1.3);
      line(-ww*.36,sy+1,ww*.36,sy+1,'#ebfffebe',.85);
      const frost=grad(0,sy,0,sy+ww*.64,['#c7fffb25','#c7fffb00']);
      shape([[-ww*.47,sy+10],[-ww*.36,sy+2],[-ww*.035,sy+2],[-ww*.48,sy+ww*.61]],frost);
      line(ww*.34,sy+2,ww*.46,sy+10,'#eefffcea',.8);
      for(const side of [-1,1]){
        const sx=ww*.51*side;
        line(sx,ey,sx*.956,sy+9,'#95c4bc7f',.9);
        shape([[sx*.6,ey],[sx*.91,y-height*.112],[sx*1.015,y-height*.12],[sx*1.36,ey]],'#16191c','#43484d',1.25);
        screw(sx*.97,y-height*.066,clamp(height*.012,1,3));
      }
      g.restore();
    }
    function horizon(x,y,radius,digital=false){
      g.save();g.translate(x,y);g.beginPath();g.arc(0,0,radius,0,TAU);g.clip();
      g.save();g.rotate(-r);g.translate(0,clamp(up*radius*1.1,-radius,radius));
      const sky=digital?'#336ba0':'#53788f',ground=digital?'#724838':'#5a3c22';
      g.fillStyle=grad(0,-radius,0,radius,[sky,'#7096a4',ground,'#30241c']);
      g.fillRect(-radius,-radius*2,2*radius,4*radius);
      g.fillStyle=ground;g.fillRect(-radius,0,radius*2,radius*2);
      line(-radius,0,radius,0,'#e7e8d2',3);
      for(let i=-2;i<=2;i++)if(i){
        const w=abs(i)===1 ? .2 : .38;
        line(-radius*w,i*radius*.28,radius*w,i*radius*.28,'#fffff3cc',2);
      }
      g.restore();
      for(const side of [-1,1])shape([[side*radius*.76,0],[side*radius*.24,0],[side*radius*.15,radius*.13]],null,'#ffbe55',5);
      disk(0,0,radius*.058,'#ffcf6c');g.restore();
      disk(x,y,radius,null,'#c5e2dd65',2);
    }
    function dial(cx,cy,size,fraction){
      const a0=PI*.73,a1=PI*2.27;
      g.save();g.translate(cx,cy);
      disk(0,0,size*.89,'#12161ada');
      disk(0,0,size*.82,null,'#d7d6c166',1.7,a0,a1);
      for(let i=0;i<=30;i++){
        const a=mix(a0,a1,i/30),r=size*(i%5 ? .74 : .65);
        line(cos(a)*r,sin(a)*r,cos(a)*size*.82,sin(a)*size*.82,i>27?'#e9a15d':'#fff9e4bb',i%5?1.4:2.9);
      }
      g.rotate(mix(a0,a1,clamp(fraction,0,1)));
      shape([[-size*.16,3],[size*.79,0],[-size*.16,-4]],'#f1dcb6');
      disk(0,0,6,'#242526','#aaa589',1);g.restore();
    }
    function radar(cx,cy,radius,amber=false){
      const color=amber?'#eebf6e':'#66eea4';
      g.save();g.translate(cx,cy);
      g.beginPath();g.arc(0,0,radius,0,TAU);g.clip();
      for(const f of [1,.67,.33])disk(0,0,f*radius,null,color+'70',2.45);
      line(-radius,0,radius,0,color+'5a',2);line(0,-radius,0,radius,color+'5a',2);
      const sweep=o.calm?-.72:s.time*1.88;
      g.save();g.rotate(sweep);
      for(let i=0;i<5;i++){
        g.beginPath();g.moveTo(0,0);g.arc(0,0,radius,-.105*(5-i),0);g.fillStyle=color+'13';g.fill();
      }
      line(0,0,radius,0,color+'de',2.6);g.restore();
      const contact=(p,col,dim)=>{
        const x=p[0]-j.p[0],y=p[2]-j.p[2],scale=radius/3400;
        const a=(x*cos(heading)-y*sin(heading))*scale,b=-(y*cos(heading)+x*sin(heading))*scale;
        if(hypot(a,b)>radius)return;
        g.fillStyle=col;g.fillRect(a-dim,b-dim,dim*2,dim*2);
      };
      if(s.mode==='circuit')s.gates.slice(s.gate,s.gate+4).forEach(g=>contact(g.p,'#9cfff5',6));
      else for(const e of s.enemies)if(!e.respawn)contact(e.p,S.hostile(j,e)?'#ffbd79':'#85deff',6);
      if(s.flags)s.flags.forEach((flag,i)=>contact(flag.p,i?'#ff7375':'#78d9ff',10));
      shape([[-8,9],[0,-11],[8,9],[0,5]],'#c2ffe3');g.restore();
    }
    function stores(cx,cy,radius){
      g.save();g.translate(cx,cy);g.scale(radius/110,radius/110);
      const c='#83e8ad';
      const outline=[[0,-79],[7,-60],[11,-26],[76,24],[76,35],[13,25],[13,50],[33,69],[33,76],[0,70]];
      for(const d of [-1,1]){
        shape(outline.map(([x,y])=>[d*x,y]),null,c+'dc',2.9);
        for(let i=0;i<3;i++){
          const x=d*(28+i*19),y=i*12-14;
          const available=j.missiles>i*2+(d===1?1:0);
          line(x,y-9,x,y+18,available?'#99fcb7':'#344c48',5);
        }
      }
      for(const [dy,v,color] of [[-103,j.health/100,j.health<35?'#fc8854':c],[96,1-j.heat,'#80e3ff']]){
        line(-85,dy,85,dy,'#394640',7);line(-85,dy,-85+170*v,dy,color,7);
      }
      g.restore();
    }
    function engine(cx,cy,radius){
      for(const side of [-1,1]){
        const x=cx+side*radius*.49,y=cy-radius*.27,v=(j.speed/358)+(side>0 ? .006 : 0);
        disk(x,y,.4*radius,null,'#29453e',8,.75*PI,2.25*PI);
        disk(x,y,.4*radius,null,j.boost?'#f3c075':'#8fdeb0',7,.75*PI,(.75+1.5*v)*PI);
        line(x,y,x+.4*radius*cos((.75+1.5*v)*PI),y+.4*radius*sin((.75+1.5*v)*PI),'#d4ffcc',3);
      }
      for(let i=0;i<3;i++){
        const y=cy+radius*(.36+.22*i),color=['#a4ffc2','#70c5f0','#deb577'][i],v=[j.health/100,1-j.heat,j.gas][i];
        line(cx-radius*.83,y,cx+radius*.83,y,'#2b403a',10);line(cx-radius*.83,y,cx+radius*(v*1.66-.83),y,color,8);
      }
    }
    function instruments(){
      const v=j.speed/342,a=j.p[1]/2120,energy=1-j.heat;
      switch(id){
        case 0:
          radar(703,322,102);stores(1465,322,100);engine(1086,551,95);
          horizon(634,596,62);dial(1719,434,56,j.gas);dial(1719,303,56,v);break;
        case 1:
          radar(595,461,130);stores(1574,459,130);horizon(1086,415,77);
          dial(894,433,62,v);dial(1287,437,64,a);dial(1869,468,53,j.gas);dial(1869,333,53,energy);break;
        case 2:
          radar(480,425,151);stores(832,425,129);horizon(1207,427,137,true);engine(1621,419,167);
          for(const x of [684,1007,1396])line(x,273,x,583,'#7fbabd5f',2);
          line(326,584,1846,584,'#78ebd097',3);
          for(let k=0;k<12;k++)line(331+126*k,599,431+126*k,599,k%3?'#819e9b':'#81eaf4',4);
          break;
        case 4:
          horizon(1087,412,110);dial(546,375,99,v);dial(790,362,98,a);
          dial(1386,375,99,j.gas);dial(1844,407,71,energy);dial(1437,589,63,j.health/100);break;
        case 5:
          radar(1547,474,136);horizon(715,386,79);dial(479,385,91,v);dial(902,443,55,a);
          dial(1266,437,54,j.gas);dial(890,602,55,energy);break;
        case 6:
          radar(1084,328,126);horizon(456,453,63);dial(277,454,63,v);dial(639,451,61,a);
          dial(1418,545,57,j.gas);dial(1567,545,59,j.gas);dial(1826,385,48,energy);break;
        case 7:
          radar(631,451,115);horizon(1088,450,117,true);stores(1541,449,116);
          dial(339,399,63,v);break;
      }
    }
    g.save();g.globalAlpha*=scale;
    // Reflected daylight on the windscreen and an inset seat edge that
    // moves across the canopy sides as the pilot looks around.
    const sun=S.dot(c.axes[0],c.sun);
    g.fillStyle=grad(0,0,w,0,['#73aab12c','#bafffd05','#f2f4fc00','#8ca5ac0d','#77b4c023']);
    g.fillRect(0,0,w,h);
    framing(-1);framing(1);glass();
    if(sheet.complete&&sheet.naturalWidth){
      g.save();g.translate(left,y);g.scale(unit,unit);
      g.drawImage(sheet,0,0,2172,724);instruments();
      if(o.sunset){
        g.fillStyle=grad(0,0,2172,0,sun<0?['#f2aa5d14','#0d14221c','#0a121840']:['#0a121840','#0d14221c','#f2aa5d14']);
        g.fillRect(0,460,2172,264);
      }
      g.restore();
      bolster(-1);bolster(1);
    }else{
      // Keep a usable view before an offline cache is ready.
      shape([[left,y+height],[left+wide*.17,y+height*.24],[right-wide*.17,y+height*.24],[right,y+height]],
        '#161d23','#405063',2);
      horizon(x,y+height*.63,height*.26);
    }
    g.restore();
  }
  root.WingCockpit={warm,draw};
})(window);
