/* Original aircraft built from cross sections. The two renderers share
   silhouettes, smooth skin normals, hard panel breaks and attachment points. */
(function (root) {
  'use strict';
  const {PI,TAU,add,sub,unit,cross,dot,mix}=root.WingSim;
  const frames=[
    {key:'raam',name:'רעם',model:'F-15I',span:6.60,off:1.06,jet:.82,tail:-8.84,wing:-3.50,serial:71,unlock:0},
    {key:'sufa',name:'סופה',model:'F-16I',span:4.94,off:0,jet:.75,tail:-7.37,wing:-2.65,serial:36,unlock:0},
    {key:'adir',name:'אדיר',model:'F-35I',span:5.36,off:0,jet:.89,tail:-7.43,wing:-2.96,serial:18,unlock:10},
    {key:'kite',name:'KITE',model:'K-7',span:5.58,off:.79,jet:.67,tail:-7.23,wing:-2.81,serial:7},
    {key:'ayit',name:'עיט',model:'A-4N',span:4.29,off:0,jet:.66,tail:-6.94,wing:-2.92,serial:52,unlock:2},
    {key:'kfir',name:'כפיר',model:'Kfir C.2',span:4.72,off:0,jet:.92,tail:-7.62,wing:-4.30,serial:83,unlock:4},
    {key:'kurnass',name:'קורנס',model:'F-4E',span:6.08,off:.94,jet:.755,tail:-8.28,wing:-2.51,serial:27,unlock:7},
    {key:'lavi',name:'לביא',model:'IAI Lavi',span:4.53,off:0,jet:.8,tail:-7.44,wing:-3.33,serial:12,unlock:13}
  ];
  const roster=frames.map((_,i)=>i).filter(i=>frames[i].unlock!=null).sort((a,b)=>frames[a].unlock-frames[b].unlock);
  const paints=[
    {name:'מקורי',unlock:0,swatch:['#e6c396','#80604a','#949577']},
    {name:'מדבר',unlock:0,swatch:['#e9cc9d','#bc7148','#653e2e']},
    {name:'ים',unlock:1,swatch:['#8bafc0','#375977','#243545']},
    {name:'חצות',unlock:3,swatch:['#292d37','#131b29','#c4ad78']},
    {name:'ברק',unlock:15,swatch:['#d3dae4','#1e4a96','#f8faf4']},
    {name:'להבה',unlock:18,swatch:['#191a24','#6c2425','#ff7138']}
  ];
  const unlocked=(id,rank)=>roster.includes(id)&&frames[id].unlock<=rank;
  const rgb=n=>[(n>>16)/255,((n>>8)&255)/255,(n&255)/255];
  function build(id,distant=false) {
    const spec=frames[id], positions=[];
    const raam=id===0,sufa=id===1,adir=id===2,enemy=id===3;
    const ayit=id===4,kfir=id===5,kurnass=id===6,lavi=id===7,delta=kfir||lavi;
    const grey=adir||enemy;
    const sand=enemy?0x563544:adir?0x657382:0xd7bf91, sand2=enemy?0x993c35:adir?0x6c7985:0xe5cfa4;
    const brown=enemy?0xec5935:adir?0x535f6d:0xad805e, moss=enemy?0x302d38:adir?0x404e60:0x889079;
    const belly=enemy?0x484350:adir?0x617285:0xb9c4c8;
    const edge=grey?0x8d9ba5:0xdad4be, seam=grey?0x293443:0x80796b;
    const steel=0x454954, graphite=0x202938, black=0x0f1c2a, white=0xf2f2e8, blue=0x124499;
    const up=[0,1,0];
    const radome=adir?0x535d6c:enemy?black:0x777e83;
    // Negative material IDs mark the painted skin and radome. Keep decals,
    // control surfaces, lights and bare metal independent of camouflage.
    const finish=(col,kind)=>kind||([sand,sand2,brown,moss].includes(col)?-1:col===radome?-2:0);
    function tri(a,b,c,col,hint,kind=0) {
      let n=unit(cross(sub(b,a),sub(c,a)));
      if(!dot(n,n))return;
      if(hint&&dot(n,hint)<0)n=n.map(v=>-v);
      const color=rgb(col);
      for(const v of [a,b,c])positions.push(...v,...n,...color,finish(col,kind));
    }
    function poly(pts,c,hint=up,type=0) {
      for(let i=2;i<pts.length;i++)tri(pts[0],pts[i-1],pts[i],c,hint,type);
    }
    function slab(pts,depth,c,underside=belly) {
      const p=pts.map(q=>add(q,[0,-depth,0]));
      poly(pts,c);poly(p,underside,[0,-1,0]);
      pts.forEach((q,i)=>{
        const j=(i+1)%pts.length;
        poly([q,pts[j],p[j],p[i]],edge,sub(q,[0,0,-2]));
      });
    }
    // Normal at a profile sample is perpendicular to both the ring
    // tangent and the slope through the neighboring stations. Preserve
    // hard breaks for small fittings, inlet lips and exhaust petals.
    function loft(x,rows,steps=12,paint=sand,kind=0,skin=false) {
      if(distant)steps=Math.min(steps,8);
      const smooth=steps>=12&&rows.length>=3&&kind!==3;
      let prev;
      rows.forEach(([z,w,h,y,c],r)=>{
        const ring=[],a=rows[Math.max(0,r-1)],b=rows[Math.min(rows.length-1,r+1)];
        for(let n=0;n<=steps;n++) {
          const angle=TAU*n/steps,sa=Math.sin(angle),ca=Math.cos(angle);
          const p=[x+sa*w,y+ca*h,z];
          const normal=smooth?unit(cross([(b[1]-a[1])*sa,b[3]-a[3]+(b[2]-a[2])*ca,b[0]-a[0]],
            [w*ca,-h*sa,0])):null;
          ring.push({p,normal});
        }
        if(prev)for(let n=0;n<steps;n++) {
          const t=TAU*(n+.5)/steps;
          const normal=[Math.sin(t),Math.cos(t),0];
          const tint=typeof paint==='function'?paint(n,r,t):c!=null?c:paint;
          const col=skin&&normal[1]<-.37&&tint!==radome?belly:tint;
          const q=[prev[n],ring[n],ring[n+1],prev[n+1]];
          if(!smooth)poly(q.map(k=>k.p),col,normal,kind);
          else {
            const color=rgb(col),surface=finish(col,kind);
            for(const i of [0,1,2,0,2,3])positions.push(...q[i].p,...q[i].normal,...color,surface);
          }
        }
        prev=ring;
      });
    }
    function disc(origin,axis,num,r,col,kind=0) {
      const h=unit(cross(axis,Math.abs(axis[0])>.8?up:[1,0,0]));
      const v=cross(axis,h);
      const pt=a=>add(add(origin,h,Math.cos(a)*r),v,Math.sin(a)*r);
      for(let n=0;n<num;n++)tri(origin,pt(TAU*n/num),pt(TAU*(n+1)/num),col,axis,kind);
    }
    function emblem(p,normal,r) {
      // Double blue triangle outline in a white roundel.
      disc(p,normal,24,r,white);
      const across=unit(cross(normal,[0,0,1])),along=unit(cross(across,normal));
      for(let side=0;side<2;side++){
        const pt=(a,k)=>add(add(add(p,normal,.012+side*.006),across,Math.sin(a)*k*r),along,Math.cos(a)*k*r);
        for(let n=0;n<3;n++) {
          const a=TAU*n/3+side*PI,b=a+TAU/3;
          poly([pt(a,.95),pt(b,.95),pt(b,.67),pt(a,.67)],blue,normal);
        }
      }
    }
    function interpolate(a,b,f) {return a.map((s,i)=>mix(s,b[i],f));}
    const f=raam?1:sufa?.82:adir?.86:ayit?.685:kfir?.86:kurnass?1.035:lavi?.815:.8;
    const body=adir?1.45:raam?1.28:kurnass?1.17:ayit?.81:1.01;
    loft(0,[[-8.04*f,.31,.33,0],[-6.66*f,body*.86,.67,-.05,moss],[-4.5*f,body*1.33,.77,0,brown],
      [-2*f,body*1.4,.94,.03,sand],[.22*f,body*1.19,.94,.07,moss],[2.8*f,body*.81,1.03,.07,sand],
      [4.86*f,body*.715,.961,.06,brown],[6.09*f,.835*f,.859*f,.025,sand],[6.96*f,.78*f,.79*f,0,sand],
      [7.8*f,.695*f,.69*f,-.026,radome],[8.63*f,.565*f,.56*f,-.062,radome],
      [9.32*f,.404*f,.393*f,-.09,radome],[10.14*f,.163*f,.157*f,-.16,radome],
      [10.5*f,.051,.05,-.195,radome],[10.56*f,.002,.002,-.20,radome]],adir?16:32,sand,0,true);
    if(!enemy&&!distant){
      // Narrow radome seam and service panels on the forebody.
      const hoop=(z,w,h,y,d,col)=>{
        const r=(adir?1.04:1.013);
        loft(0,[[z*f-d,w*r,h*r,y],[z*f+d,w*r,h*r,y]],adir?16:32,col,3);
      };
      hoop(6.96,.78*f,.79*f,0,.035,steel);
      hoop(4.86,body*.715,.961,.06,.017,seam);
      hoop(2.8,body*.81,1.03,.07,.017,seam);
    }
    if(ayit){
      // Raised avionics spine, stubby nose and offset probe.
      loft(0,[[-5.1,.17,.24,.71],[-2.8,.55,.52,.9],[.4,.55,.59,.95],[1.8,.24,.16,1]],16,sand,0,true);
      loft(.67,[[2.8,.085,.085,.52],[5.2,.088,.088,.70],[6.15,.062,.062,.74]],8,graphite);
    }
    if(kfir)loft(0,[[8.78,.062,.061,-.18],[10.01,.013,.012,-.18]],8,steel);
    if(sufa)loft(0,[[8.54,.06,.06,-.19],[9.46,.008,.008,-.19]],6,steel);
    // Cockpit sill, smoked canopy, two arched frame bands.
    const glass=adir?[[.45,.10,.11,.98],[1.22,.5,.34,1.02],[2,.72,.68,1.04],[3.24,.76,.79,1],
      [4.17,.68,.7,.94],[5.10,.48,.5,.88],[5.95,.27,.21,.84],[6.3,.065,.065,.82]]:[[-.64,.12,.12,.95],[.2,.52,.33,1],[1.45,.672,.59,.98],[2.52,.705,.665,.975],
      [3.8,.688,.74,.939],[4.93,.591,.62,.91],[5.45,.477,.47,.87],[5.94,.30,.269,.81],[6.26,.09,.075,.785]];
    function canopy(scale,offset,kind) {
      loft(0,glass.map(([z,w,h,y])=>[z*f,w*f*scale,h*f*scale,y+offset]),28,
        (n,r,a)=>kind===0?moss:Math.cos(a)>.72?(r>=5?0x6d8188:0x405d72):0x17283a,kind);
    }
    if(!distant)canopy(1.063,-.161,0);
    canopy(1,0,1);
    for(const dir of [-1,1])if(!distant) {
      // Segmented canopy rail sits on the junction of glass and skin.
      const point=(i,dy)=>{
        const [z,w,,y]=glass[i];return [dir*(w*f+.019),y+dy,z*f];
      };
      for(let i=1;i<glass.length;i++){
        const n=[dir,0,0];
        poly([point(i-1,-.043),point(i,-.043),point(i,.021),point(i-1,.021)],graphite,n);
        poly([point(i-1,.022),point(i,.022),point(i,.037),point(i-1,.037)],0xaaa490,n,3);
      }
    }
    if(!distant)for(const i of (adir?[5]:[3,5])) {
      const [z,w,h,y]=glass[i];
      loft(0,[[z*f-.041,w*f+.017,h*f+.018,y],[z*f+.041,w*f+.017,h*f+.018,y]],28,graphite);
    }
    if(!raam) {
      loft(0,[[-6.79,.88,.84,-.06],[-4.93,1.03,1.05,-.04],[-1.9,1.12,1.08,.02],[-.58,.91,.91,0]],14,sand,0,true);
    }
    if(sufa||lavi) {
      loft(0,[[-3.9,.85,.61,-.53],[-1.9,.99,.64,-.69],[1.87,.95,.63,-.78],[2.2,.88,.54,-.75,edge]],12,sand,0,true);
      loft(0,[[2.2,.84,.47,-.76],[2.23,.001,.001,-.74]],12,black);
      loft(0,[[-6.08,.43,.38,.75],[-2.1,.44,.34,.91],[.8,.37,.30,.89]],16,moss);
    }
    for(const side of [-1,1]) {
      const x=side;
      if(!sufa&&!lavi) {
        const w=raam?1.05:adir?1:ayit?.555:kfir?.62:kurnass?.96:.82,off=raam?1.17:adir?1.08:ayit?.87:kurnass?1.07:.94;
        loft(x*off,[[-7.8*f,.7*w,.72,-.06],[-5.6*f,w,.86,-.04,moss],
          [-2.31*f,1.21*w,.92,0,sand],[1.6*f,1.15*w,.87,.02,brown],[3.89*f,.82*w,.78,.07,sand]],adir?8:22,sand,0,true);
        const a=[x*(off-.55*w),.66,4.1*f],b=[x*(off+(adir?.65:.84)*w),.66,4.1*f],
          c=[x*(off+(adir?1.04:.86)*w),-.69,(adir?3.18:3.98)*f],d=[x*(off-.56*w),-.69,3.98*f];
        poly([a,b,c,d],black,[0,0,1]);
        if(!enemy&&!distant){
          const above=interpolate(a,b,.50),below=interpolate(d,c,.50);
          for(let i=1;i<=4;i++){
            const start=interpolate(a,d,i*.18),end=interpolate(b,c,i*.18);
            const y=[0,.021,.013];
            poly([add(start,y),add(end,y),add(end,[0,0,.012]),add(start,[0,0,.012])],0x303b42,[0,0,1]);
          }
          poly([above,add(above,[.032*x,0,.024]),add(below,[.032*x,0,.024]),below],0x26364a,[0,0,1]);
        }
        poly([a,b,[x*(off+1.1*w),.77,1.62*f],[x*(off-.44*w),.77,1.62*f]],sand);
        poly([a,b,add(b,[0,-.10,0]),add(a,[0,-.10,0])],edge,[0,0,1]);
        const back=[x*(off+1.10*w),-.58,1.6*f],top=[x*(off+1.10*w),.77,1.62*f];
        poly([b,c,back,top],moss,[x,0,0]);
        poly([c,d,[x*(off-.53*w),-.63,1.6*f],back],belly,[0,-1,0]);
        // Snake the intake fairing into the shoulder of the wing.
        const spine=[x*(off+.9*w),.31,-.52*f],chin=[x*(off+.95*w),-.41,-1.23*f];
        poly([back,top,spine,chin],brown,[x,0,0]);
        poly([c,add(c,[0,.11,.01]),add(back,[0,.11,0]),back],belly,[x,0,0]);
        poly([b,top,add(top,[x*.012,-.075,0]),add(b,[x*.012,-.075,0])],edge,[x,0,0]);
        const pt=(u,v)=>add(interpolate(interpolate(b,top,u),interpolate(c,back,u),v),[.031*x,0,0]);
        if(!enemy&&!distant){
          for(let n=0;n<5;n++){
            const l=.63+.058*n;
            poly([pt(l,.23),pt(l+.021,.23),pt(l+.048,.42),pt(l+.027,.42)],graphite,[x,0,0]);
          }
          poly([pt(.09,.32),pt(.43,.32),pt(.25,.68)],0x973d37,[x,0,0]);
          poly([add(pt(.16,.367),[x*.01,0,0]),add(pt(.37,.367),[x*.01,0,0]),add(pt(.255,.59),[x*.01,0,0])],edge,[x,0,0]);
        }
      }
      if(!distant&&!enemy){
        // Smooth dorsal shoulders on the two-seat airframes. They intersect
        // the inlets and wing roots, closing the step between the sections.
        if(raam) {
          loft(x*1.74,[[-6.24,.12,.12,.07],[-5.35,.43,.35,.05],
            [-3.95,.60,.49,.07],[-1.33,.61,.57,.11],[.74,.54,.59,.12],
            [1.41,.47,.56,.12],[2.37,.36,.49,.13],[3.68,.24,.32,.16]],16,sand,0,true);
        }else if(sufa){
          loft(x*.84,[[-4.68,.08,.04,.66],[-3.2,.36,.39,.66],[-1.14,.46,.43,.72],
            [.36,.35,.37,.75],[1.89,.24,.24,.68],[2.80,.04,.05,.55]],16,sand);
        }
        const ax=x*(raam?1.14:sufa?.71:1.09),base=raam?.94:sufa?1.1:.957;
        // Dark top vents, a narrow frame highlight and panel fasteners.
        for(let n=0;n<7;n++){
          const z=(.96-n*.124)*f,y=base-n*.005;
          poly([[ax-.22,y,z],[ax+.22,y,z],[ax+.22,y,z-.058],[ax-.22,y,z-.058]],n%2?graphite:steel);
        }
        if(raam){
          const z=-3.56;
          for(let i=0;i<3;i++){
            const top=.847-.032*i,a=z-i*.263;
            poly([[x*.89,top,a],[x*1.42,top,a],[x*1.42,top-.022,a-.19],[x*.89,top-.022,a-.19]],seam);
          }
        }
      }
      if(!enemy&&!distant)for(const z of [5.18,5.48]) {
        // Fit the rescue stencils to the actual taper between stations.
        const paint=(u,y)=>{
          const t=(u-4.86)/1.23;
          const w=mix(body*.715,.835*f,t),h=mix(.961,.859*f,t);
          const height=(y-mix(.06,.025,t))/h;
          return [x*(w*Math.sqrt(1-height*height)+.006),y,u*f];
        };
        poly([paint(z,.49),paint(z+.21,.36),paint(z,.22)],0xe39227,[x,0,0]);
      }
      // Main wing, leading edge, flap seams, the tan/green disruptive pattern.
      const span=spec.span;
      const p=[x*(raam?1.56:1.06),.32,raam?2.28:sufa?2.0:2.31];
      const q=[x*span,.11,spec.wing+(adir?1.9:.72)], r=[x*span,.1,spec.wing-(adir?.38:.68)];
      const k=[x*(raam?4.49:3.25),.19,raam?-4.76:adir?-4.1:-3.27], t=[x*1.1,.24,raam?-4.68:adir?-4.91:-3.94];
      if(delta){
        p[2]=lavi?2.42:2.78;t[2]=spec.tail+1.23;k[2]=t[2]+.33;
        q[2]=spec.wing+.69;r[2]=spec.wing-1.02;
        // Forward foreplanes have their own distinct sweep and incidence.
        const tip=lavi?3.28:2.45,root=lavi?3.33:3.18;
        slab([[x*.75,.54,root+1.05],[x*tip,.65,root-.41],[x*tip,.62,root-.94],
          [x*.85,.53,root-.72]],.095,moss);
        poly([[x*.78,.57,root+1.05],[x*tip,.68,root-.41],[x*tip,.68,root-.52],[x*.78,.57,root+.94]],edge);
      }else if(kurnass){
        p[2]=1.57;k[0]=x*4.33;k[2]=-4.42;t[2]=-4.63;
        q[1]=.52;r[1]=.52;q[2]=-.81;r[2]=-2.85;
      }else if(ayit){
        p[2]=1.24;t[2]=-4.36;k[2]=-4.06;r[2]=-3.83;
      }
      slab([p,q,r,k,t],.186,sand2);
      const wing=(a,b,y=.036)=>{
        const v=interpolate(interpolate(p,q,a),interpolate(t,r,a),b);
        v[1]+=y;return v;
      };
      poly([wing(.03,.1),wing(.31,.04),wing(.46,.48),wing(.35,.88),wing(.08,.96)],moss);
      poly([wing(.46,.03),wing(.78,.03),wing(.69,.34),wing(.51,.55)],brown);
      poly([wing(.66,.99),wing(.87,.38),wing(1,.4),wing(1,.95)],moss);
      poly([wing(0,0,.06),wing(1,0,.06),wing(1,.09,.06),wing(0,.024,.06)],edge);
      poly([wing(.08,.84,.06),wing(.99,.76,.06),wing(.99,.78,.06),wing(.08,.85,.06)],seam);
      poly([wing(.72,.78,.06),wing(.73,.78,.06),wing(.73,1,.06),wing(.72,1,.06)],seam);
      if(!enemy&&!distant){
        // Separate ailerons and wing-tip light mounts.
        for(const at of [.26,.44,.83]){
          poly([wing(at,.78,.083),wing(at+.008,.78,.083),wing(at+.008,.99,.083),wing(at,.99,.083)],seam);
        }
        poly([wing(.11,.095,.091),wing(.88,.128,.091),wing(.88,.14,.091),wing(.11,.104,.091)],seam);
        poly([wing(.934,.06,.086),wing(.948,.06,.086),wing(.948,.9,.086),wing(.934,.9,.086)],seam);
      }
      if(!enemy&&!distant) {
        emblem(wing(.59,.49,.093),unit([x*.04,.999,0]),raam?.647:.527);
        // Access hatches and a slender anti-slip walkway beside the inlets.
        const rail=(u,v,d,h,color)=>poly([wing(u,v,.077),wing(u+d,v,.077),
          wing(u+d,v+h,.077),wing(u,v+h,.077)],color);
        rail(.19,.17,.007,.56,seam);rail(.197,.714,.095,.011,seam);
        for(const at of [.225,.31,.81]){
          const pos=wing(at,.59,.086);
          disc(pos,up,12,.125,seam);disc(add(pos,up,.005),up,12,.101,edge);
        }
      }
      if(enemy)poly([wing(.48,.7,.095),wing(.86,.23,.095),wing(.83,.57,.095)],white);
      const light=[span*x,.14,spec.wing-.19];
      disc(light,up,6,.105,x>0?0x4ef4ab:0xff3737,2);
      // Tailplane.
      if(!delta){
      const tail=spec.tail,rootX=spec.off+spec.jet+.025,drop=kurnass?.77:0;
      slab([[x*rootX*.86,.05,tail+4.45],[x*3.99*f,-.04-drop,tail+1.53],[x*3.86*f,-.07-drop,tail-.11],
        [x*rootX,.04,tail+.19]],.115,moss);
      poly([[x*rootX,.1,tail+2.04],[x*3.75*f,.05-drop,tail+1.31],[x*3.77*f,.05-drop,tail+.13],[x*(rootX+.08),.1,tail+.39]],sand);
      }
      if(!adir&&!enemy&&!distant&&!delta) {
        // Underwing tanks and tip rails give the aircraft depth from behind.
        const tank=wing(.32,.5),tx=tank[0],ty=tank[1]-.9,tz=tank[2]+.29;
        loft(tx,[[-2.89,.055],[-2.37,.26],[-1.57,.381],[.85,.4],[1.67,.36],[2.32,.21],[2.86,.02]]
          .map(([z,r])=>[tz+z*f,r*f,r*f,ty]),14,0x9a9d96);
        for(const side of [-1,1]){
          const px=tx+side*.075;
          poly([[px,ty,tz-1.51],[px,ty,tz+1.65],[px,ty+.858,tz+.85],[px,ty+.858,tz-1.03]],steel,[side,0,0]);
        }
        for (const [pos,z,size] of [[.71,1,.84],[.93,-.08,.61]]) {
          const c=wing(pos,.5),rad=.145*size;
          const h=c[1]-.39,Z=c[2]+z,X=c[0];
          loft(X,[[Z-1.93*size,rad,rad,h],[Z+1.48*size,rad,rad,h],[Z+2.13*size,.015,.015,h]],6,white);
          loft(X,[[Z+.85*size,rad+.01,rad+.01,h],[Z+.99*size,rad+.01,rad+.01,h]],6,0xee9527);
          poly([[X-rad-.17,h,Z-1.74*size],[X+rad+.17,h,Z-1.74*size],[X,h,Z-.94*size]],edge);
          poly([[X,h,Z-1.73*size],[X,h-.35,Z-1.66*size],[X,h,Z-.99*size]],edge,[x,0,0]);
          poly([[X,h,Z-.8],[X,h+.4,Z-.7],[X,h+.4,Z+.46],[X,h,Z+.46]],seam,[x,0,0]);
        }
      }
    }
    const engines=[];
    for(const side of spec.off?[-1,1]:[0]){
      const z=spec.tail,y=-.08,x=side*spec.off,r=spec.jet;
      // Overlapping petals, outer ring and the recessed hot liner. The
      // exhaust is a tube with depth, viewed through the outer collar.
      if(distant){
        loft(x,[[z,r,r,y],[z+1.91,r*1.08,r*1.08,y]],8,steel,3);
        const center=[x,y,z];disc(center,[0,0,-1],8,r*.71,0xfe8c36,2);engines.push(center);continue;
      }
      const segments=24;
      loft(x,[[z+.51,r,r,y],[z+.83,r*1.06,r*1.06,y],[z+1.32,r*1.07,r*1.07,y],
        [z+1.42,r*1.08,r*1.08,y],[z+2.34,r*1.08,r*1.08,y]],segments,
        (n,i)=>i===3?black:(n%2?0x606876:0x50535d),3);
      const tube=(i,l,d)=>[x+r*Math.cos(i*TAU/segments)*d,y+r*Math.sin(i*TAU/segments)*d,z+l];
      for(let i=0;i<segments;i++) {
        const n=(i+.5)*TAU/segments,hint=[Math.cos(n),Math.sin(n),-.28];
        const lip=adir?(i%2?.08:0):.018;
        const a=tube(i,lip,.91),b=tube(i+1,lip,.91);
        poly([a,b,tube(i+1,.72,1.04),tube(i,.72,1.04)],i%2?0x4a4a50:0x605f62,hint,3);
        poly([a,tube(i+.13,lip,.918),tube(i+.21,.64,1.05),tube(i,.64,1.05)],graphite,hint,3);
        poly([a,b,tube(i+1,lip+.02,.803),tube(i,lip+.02,.803)],i%2?0x8a8b85:0xb4b0a4,[0,0,-1],3);
        poly([tube(i,lip+.02,.803),tube(i+1,lip+.02,.803),tube(i+1,.60,.72),tube(i,.60,.72)],
          i%3===0?0x69362a:0x492821,[0,0,-1]);
      }
      const nozzle=[x,y,z-.01];
      [.79,.68,.55,.385,.19].forEach((f,i)=>disc(add(nozzle,[0,0,.509-i*.006]),[0,0,-1],32,r*f,[0x1c1923,0x74241c,0xdd5919,0xff9736,0xffc067][i],i>=1?2:0));
      engines.push(nozzle);
    }
    // Vertical stabilizers, fin flash and a two digit side number.
    const digits=[119,36,93,109,46,107,123,37,127,111];
    for(const side of (sufa||id>=4)?[0]:[-1,1]) {
      const h=raam?3.77:sufa?3.96:kurnass?4.47:kfir?4.01:ayit?3.71:3.28,xc=side*(raam?1.61:1.37);
      const rake=adir?.56:enemy?.31:raam?.054:0;
      const base=spec.tail+(sufa?1.66:adir?1.08:1.21);
      const aft=adir?-1.35:sufa?-1.28:kurnass?-2.06:kfir?-1.29:ayit?-.4:-.84;
      const tip=adir?1.78:sufa?1.61:1.88;
      const rootLength=raam?4.9:sufa?4.39:kurnass?5.63:delta?5.24:4.07;
      const left=y=>aft*y/h,right=y=>mix(rootLength,aft+tip,y/h);
      const chords=[[0,0],[aft,h],[aft+tip,h],[rootLength,0]];
      for(const dir of [-1,1]){
        const normal=unit([dir,-rake*side*dir,0]);
        const fin=(z,y,o=0)=>[xc+y*side*rake+dir*(.085+o),y+.35,z+base];
        poly(chords.map(q=>fin(...q)),brown,normal);
        const finBand=(a,b,c,o)=>{
          poly([fin(left(a),a,o),fin(right(a),a,o),fin(right(b),b,o),fin(left(b),b,o)],c,normal);
        };
        finBand(0,h*.36,moss,.004);finBand(h*.62,h*.96,sand,.004);
        finBand(h*.944,h,enemy?0xff5f42:graphite,.012);
        finBand(h*.908,h*.937,enemy?white:adir?0x95a7b4:0x1b4265,.012);
        const hinge=y=>left(y)+(right(y)-left(y))*.235;
        const top=h*.855;
        poly([fin(hinge(.13),.13,.012),fin(hinge(.13)+.029,.13,.012),
          fin(hinge(top)+.029,top,.012),fin(hinge(top),top,.012)],seam,normal);
        for(const y of [.33,h*.57,top]){
          poly([fin(left(y),y,.015),fin(hinge(y),y,.015),fin(hinge(y),y+.024,.015),fin(left(y+.024),y+.024,.015)],seam,normal);
        }
        if(!enemy&&!distant) {
          const y=h*.755,z=left(y)+1.42;
          const rect=(a,b,c,d,t,o)=>poly([fin(a,b,o),fin(c,b,o),fin(c,d,o),fin(a,d,o)],t,normal);
          rect(z-.58,y-.38,z+.58,y+.38,white,.018);
          for(const f of [-1,1])rect(z-.58,y+.27*f-.05,z+.58,y+.27*f+.05,blue,.026);
          emblem(fin(z,y,.034),normal,.217);
          const bars=[[0,2,1,2],[0,1,0,2],[1,1,1,2],[0,1,1,1],[0,0,0,1],[1,0,1,1],[0,0,1,0]];
          for(let i=0;i<2;i++) {
            const mask=digits[String(spec.serial)[i]];
            bars.forEach(([a,b,c,d],bit)=>{
              if(mask&(1<<bit)) {
                const a0=left(h*.49)+1.83+dir*(i-.5)*.46;
                rect(a0+dir*(a-.5)*.30-.04,h*.385+b*.28-.04,a0+dir*(c-.5)*.30+.04,h*.385+d*.28+.04,black,.02);
              }
            });
          }
        }
      }
      if(!distant&&!enemy) {
        loft(xc+h*side*rake,[[base+aft-.21,.04,.04,h+.363],[base+aft,.131,.115,h+.337],
          [base+aft+tip*.67,.11,.10,h+.337],[base+aft+tip,.025,.025,h+.35]],12,graphite);
      }
      chords.forEach(([z,y],k)=>{
        const [b,a]=chords[(k+1)%4];
        const make=(z,y,x)=>[xc+y*side*rake+x*.085,y+.35,z+base];
        poly([make(z,y,-1),make(z,y,1),make(b,a,1),make(b,a,-1)],k===1?graphite:edge,[0,1,k===2?1:-1]);
      });
    }
    return {spec,vertices:new Float32Array(positions),engines};
  }
  root.WingModels={frames,build,roster,paints,unlocked};
})(typeof window==='undefined'?globalThis:window);
