/* A small WebGL 1 renderer for the flight arena. No external models,
   textures, CDNs or network requests. The mesh and camera are shared
   with the Canvas fallback and HUD. */
(function (root) {
  'use strict';
  const S=root.WingSim;
  const {unit,basis,add,sub,mul,dot,cross,local,noise,hash,mix,clamp,PI}=S;
  const {cos,sin,sqrt,abs,min,max}=Math;
  const models=[];
  function model(i){return models[i]||(models[i]=root.WingModels.build(i));}
  function project(c,p){
    const d=sub(p,c.eye),z=dot(d,c.axes[2]),k=c.f/max(.2,z);
    return [c.cx+dot(d,c.axes[0])*k,c.cy-dot(d,c.axes[1])*k,z];
  }
  function camera(s,o,w,h) {
    const u=s.u,t=o.t,isMenu=o.menu, tall=w<h, roll=S.rollAngle(u);
    let axes,eye,cy,cx=w*.5,items=[],f;
    let haze=o.sunset?1:0;
    const scale=clamp(w/(h||1),.64,1.42);
    const shake=(o.calm?0:s.rumble)*min(w,h)*.009;
    if(isMenu) {
      const drift=o.calm?0:sin(t*.23), z=o.calm?0:1300*sin(t*.022-.98);
      const p=[-1470,692,z];
      // Fly alongside, just ahead of the port wing. Slide the aircraft when
      // the screen is wide, leaving a separate column for the menu.
      const wide=w>1.16*h;
      cy=wide?h*.49:h*(h<546?.293:h<655?.352:.391);
      cx=wide?w*(h<541?.258:.305):w*.5;
      f=max(w,h)*.94;
      const a=2.36+drift*.13+(o.orbit||0);
      const jetAxes=basis(.01,.14,-.52+drift*.125);
      axes=basis(a,-.092-.028*drift,-.10);
      const distance=f*20/(wide?min(w*(h<541?.424:.537),h*1.05):min(w*.91,h*(h<546?.469:.661)));
      eye=add(p,axes[2],-distance);
      items.push({id:o.id,p,axes:jetAxes,scale:1,jet:u,hero:true});
    } else {
      f=h*(.53+.31*scale)*o.zoom;
      cy=h*(o.cockpit?.46:tall?.40:.435);
      cx+=shake*sin(s.tick*1.74);cy+=shake*cos(s.tick*2.41);
      const actual=basis(u.yaw,u.pitch,roll);
      const yaw=u.yaw+(o.orbit||0), pitch=u.pitch+(o.lookY||0);
      const bank=o.calm?0:u.bank*(o.cockpit?.7:.185);
      axes=basis(yaw,pitch,bank);
      const fit=clamp(14*f/(w*(tall?.47:.28)),31,67);
      eye=o.cockpit?local(u.p,actual,0,1.5,3.7):local(u.p,axes,0,fit*(tall&&h<610?.206:.228),-fit);
      if(!o.cockpit&&!u.respawn)items.push({id:o.id,p:u.p,axes:actual,scale:1,jet:u});
      for(const jet of s.enemies) if(!jet.respawn){
        const d=S.length(sub(jet.p,eye));
        items.push({id:jet.plane??3,p:jet.p,axes:jet.spin?basis(jet.yaw,jet.pitch,S.rollAngle(jet)):S.axesOf(jet),jet,scale:clamp(d/278,1,3.8)});
      }
    }
    const sun=unit(o.sunset?[.62,.20,.96]:[-.89,.46,.82]);
    const gates=!isMenu&&!u.respawn?s.gates.slice(s.gate,s.gate+3):[];
    return {w,h,eye,axes,cx,cy,f,items,gates,sun,haze,menu:isMenu,t};
  }
  const common=`
    precision highp float;
    uniform vec3 eye,sun;
    uniform mat3 view;
    uniform vec4 lens;
    uniform float time, dusk;
    uniform sampler2D noiseMap;
    float noise2(vec2 p) { return texture2D(noiseMap,(p+.5)/256.).r; }
    float fbm(vec2 p) {
      mat2 rot=mat2(.80,.60,-.60,.80);
      float v=noise2(p)*.55;
      p=rot*p*2.08+17.; v+=noise2(p)*.265;
      p=rot*p*2.12-3.; v+=noise2(p)*.13;
      p=rot*p*2.08; v+=noise2(p)*.055;
      return v;
    }
    vec3 haze(vec3 d) {
      vec3 fog=mix(vec3(.844,.869,.91),vec3(.988,.769,.597),dusk);
      // Distant blue air below the horizon keeps open water distinct.
      fog=mix(fog,mix(vec3(.483,.669,.773),vec3(.697,.563,.599),dusk),smoothstep(.02,.36,-d.y)*.78);
      return fog+vec3(.125,.08,.04)*pow(max(0.,dot(sun,d)),9.);
    }
  `;
  const skyVertex=`
    attribute vec2 pos;
    varying highp vec2 screen;
    void main(){ screen=pos;gl_Position=vec4(pos,1.,1.); }
  `;
  const skyFrag=common+`
    varying vec2 screen;
    void main() {
      vec2 ndc=(screen-lens.zw)/lens.xy;
      vec3 d=normalize(vec3(ndc,1.)*view);
      float elevation=max(0.,d.y);
      float glow=clamp(dot(d,sun),0.,1.);
      vec3 zenith=mix(vec3(.065,.32,.585),vec3(.075,.14,.33),dusk);
      vec3 edge=haze(d);
      vec3 sky=mix(edge,zenith,1.-exp(-elevation*3.7));
      sky+=vec3(.045,.095,.13)*sin(elevation*3.1);
      sky+=vec3(1.,.73,.44)*(.23+.35*dusk)*pow(glow,7.);
      if (d.y>.006) {
        // A high veil and a broken bank of lower, sunlit clouds.
        vec2 p=d.xz/max(d.y,.016);
        float high=fbm(p*vec2(1.5,6.5)+time*.015);
        sky=mix(sky,vec3(.97,.96,.94),smoothstep(.46,.84,high)*.46*smoothstep(.025,.21,d.y));
        vec2 uv=p*1.32+vec2(time*.013,3.);
        float n=fbm(uv+vec2(.0,fbm(uv*2.)*.9));
        float a=smoothstep(.518,.719,n);
        float rim=smoothstep(.49,.65,fbm(uv+sun.xz*.22));
        vec3 shade=mix(vec3(.67,.75,.85),vec3(.75,.60,.64),dusk);
        vec3 cloud=mix(shade,vec3(1.,.993,.95),clamp(.25+n*.8+.80*(a-rim)+.30*glow,0.,1.));
        sky=mix(sky,cloud,a*.92*smoothstep(.019,.10,d.y));
      }
      sky+=vec3(1.,.82,.6)*(.6*pow(glow,160.)+1.3*pow(glow,2800.));
      // Meet the fogged terrain with the same radiance on the horizon.
      sky=mix(edge,sky,smoothstep(-.006,.12,d.y));
      gl_FragColor=vec4(sky,1.);
    }
  `;
  const vertex=`
    precision highp float;
    attribute vec3 pos,normal,paint;
    attribute float surface;
    uniform mat3 view,frame;
    uniform vec3 anchor,eye;
    uniform vec4 lens;
    uniform float scale;
    varying vec3 world,n,tint,modelPos;
    varying float material;
    void main() {
      modelPos=pos;
      world=frame*pos*scale+anchor;
      n=frame*normal;
      material=surface;
      tint=paint;
      vec3 v=view*(world-eye);
      gl_Position=vec4(v.xy*lens.xy+lens.zw*v.z,v.z*1.0000625-.50002,v.z);
    }
  `;
  const landFrag=common+`
    varying vec3 world,n,tint;
    varying float material;
    void main(){
      vec3 d=normalize(world-eye);
      float distanceToEye=length(world-eye);
      vec2 p=world.xz*.003;
      vec3 color;
      float coast=tint.x;
      if(coast<0.){
        float shoal=exp(coast*.0075);
        vec2 waves=world.xz*vec2(.021,.125);
        float w1=noise2(waves+vec2(.29,-.75)*time),w2=noise2(waves*1.97+time*.31);
        float facets=(w1-.5)*.085+(w2-.5)*.045;
        vec3 waveN=normalize(vec3(facets,1.,facets*1.8));
        vec3 reflected=reflect(d,waveN);
        float spec=pow(max(0.,dot(sun,reflected)),115.);
        float fres=pow(1.-abs(d.y),4.);
        color=mix(vec3(.034,.286,.406),vec3(.084,.734,.714),shoal);
        color=mix(color,vec3(.56,.74,.79),fres*.64);
        color+=vec3(.38,.5,.5)*(facets+.14*noise2(p*5.));
        color+=vec3(.98,.88,.66)*spec*(.5+1.7*w2);
        // Narrow, moving whitewater follows the shoreline independently
        // of the sand elevation, including along the steep sandstone shelf.
        float shoalNoise=noise2(waves*.38+vec2(time*.1,0.));
        float surf=smoothstep(-19.,-3.,coast+9.*shoalNoise+sin(time*1.2+coast*.39)*4.);
        float crest=sin(coast*.27-time*1.43+1.9*shoalNoise);
        float foam=smoothstep(.62,.98,crest)*smoothstep(-90.,-16.,coast);
        color=mix(color,vec3(.86,.97,.95),surf*.77+foam*.32);
      } else {
        float grit=fbm(p*5.4);
        float ridge=noise2(p*vec2(1.6,2.3));
        float steep=clamp(1.-n.y,0.,1.);
        float h=world.y+grit*37.+ridge*32.+noise2(p*12.)*4.;
        float layer=smoothstep(.76,.91,fract(h*.044));
        float tinting=sin(h*.072)*.036+grit*.168;
        vec3 sand=mix(vec3(.74,.45,.34),vec3(.985,.80,.564),.40+ridge*.46);
        vec3 clay=mix(vec3(.54,.31,.217),vec3(.884,.565,.386),tinting+.24);
        color=mix(sand,clay,smoothstep(.03,.45,steep)*.92+.053*layer);
        color=mix(vec3(.986,.861,.665),color,smoothstep(0.,48.,coast+grit*5.));
        float strata=abs(sin(h*.135+grit));
        color+=vec3(.084,.065,.042)*smoothstep(.88,1.,strata)*steep;
        color*=vec3(.83,.80,.76)+tinting+grit*.19-.04*layer;
        vec3 nn=normalize(n+vec3(grit-.48,.0,ridge-.51)*.27);
        float light=max(0.,dot(sun,nn));
        float sunlit=mix(tint.y,tint.z,dusk);
        color=color*(vec3(.50,.519,.63)+vec3(.735,.646,.544)*light*sunlit);
        color*=.81+.19*sunlit;
        color*=.896+.16*smoothstep(.35,.71,fbm(p*.315+time*.005));
      }
      float mist=smoothstep(620.,4950.,distanceToEye);
      color=mix(color,vec3(.56,.45,.59),.20*dusk);
      color=mix(color,haze(d),mist);
      gl_FragColor=vec4(color,1.);
    }
  `;
  const jetFrag=common+`
    varying vec3 world,n,tint,modelPos;
    varying float material;
    uniform float flash,boost,airframe;
    void main(){
      if(material>3.5) {
        float flicker=.92+.08*sin(time*18.+modelPos.z*2.4);
        gl_FragColor=vec4(tint,clamp(material-4.,0.,1.)*flicker);
        return;
      }
      vec3 v=normalize(eye-world);
      vec3 N=normalize(n);
      float light=max(0.,dot(N,sun));
      float rim=pow(1.-abs(dot(N,v)),4.);
      vec3 r=reflect(-v,N);
      float spec=pow(max(0.,dot(r,sun)),28.);
      vec3 color=tint*(vec3(.61,.658,.73)+vec3(.601,.54,.44)*light+N.y*.092);
      color+=vec3(.82,.85,.88)*(.09*rim+.19*spec);
      if(material>.5&&material<1.5) {
        float frameLength=airframe<.5?1.:airframe<1.5?.82:.86;
        vec2 uv=vec2(modelPos.z/frameLength,(modelPos.y-.96)/frameLength);
        float front=length((uv-vec2(3.82,.36))*vec2(2.6,3.0));
        float back=airframe>1.5?5.:length((uv-vec2(1.56,.34))*vec2(2.7,3.2));
        float head=1.-smoothstep(.86,1.06,min(front,back));
        vec3 interior=mix(vec3(.025,.064,.105),vec3(.32,.36,.36),head);
        interior*=.36+.64*smoothstep(.36,.46,uv.y);
        vec3 sky=mix(vec3(.87,.46,.22),vec3(.14,.43,.66),smoothstep(-.24,.39,r.y));
        float reflection=clamp(.21+.54*rim+.43*smoothstep(.2,1.,N.y),.10,.88);
        color=mix(interior,sky,reflection)+vec3(1.,.93,.76)*spec*.98;
        color+=vec3(.30,.27,.22)*smoothstep(.50,.75,fbm(r.xz*4.))*reflection;
        color+=vec3(.36,.52,.62)*(.08+.34*rim)*pow(abs(sin(r.z*3.3+.3)),39.);
      } else if(material>1.5&&material<2.5) {
        color=tint*(1.+boost*.51);
      } else if(material>2.5) {
        color+=vec3(.56,.68,.92)*spec*.60;
      }
      color+=vec3(1.,.31,.11)*flash;
      color=mix(color,haze(-v),smoothstep(180.,3600.,length(eye-world))*.73);
      gl_FragColor=vec4(color,1.);
    }
  `;
  const identity=[1,0,0,0,1,0,0,0,1];
  function wake(d){
    const vertices=[];
    const quad=(p,q,r,s)=>{for(const v of [p,q,r,p,r,s])vertices.push(...v);};
    for(const origin of d.engines){
      const [x,y,z]=origin,r=d.spec.jet;
      const profile=[[0,.72,1,.63,.25,.48],[.6,.77,.94,.53,.29,.33],[1.4,.56,.56,.67,1,.225],
        [2.2,.48,.53,.69,1,.142],[3.7,.26,.52,.75,.99,.067],[5.8,0,.46,.60,.91,0]];
      const point=(j,k)=>{
        const [length,radius,a,b,c,opacity]=profile[k],angle=j*PI/5;
        return [x+r*radius*cos(angle),y+r*radius*sin(angle),z-length*r,0,0,1,a,b,c,4+opacity];
      };
      for(let j=0;j<10;j++)for(let k=1;k<profile.length;k++)
        quad(point(j,k-1),point(j+1,k-1),point(j+1,k),point(j,k));
    }
    for(const sign of [-1,1]){
      const p=(s,i)=>{
        const t=i/14;
        return [sign*(d.spec.span-.085+t*t*2.5),.09+t*.6+s*(.025+.28*t),d.spec.wing-.66-t*38,
          0,1,0,.91,.96,1,4+.38*(1-t)**1.7];
      };
      for(let k=0;k<14;k++)quad(p(-1,k),p(1,k),p(1,k+1),p(-1,k+1));
    }
    return new Float32Array(vertices);
  }
  // The illuminated rim lies outside the pass radius. The front fascia,
  // two bevels and inside rim have separate colors so they read edge-on.
  function hoop(active) {
    const v=[],N=144;
    const section=[[1,-.022],[1.014,-.037],[1.079,-.037],[1.091,-.021],
      [1.091,.021],[1.079,.037],[1.014,.037],[1,.022]];
    for(let n=0;n<N;n++){
      if(!active&&n%6<2)continue;
      const point=(j,k)=>{
        const [r,z]=section[k%8],a=2*PI*j/N;
        return [cos(a)*r,sin(a)*r,z,0,0,1];
      };
      for(let k=0;k<8;k++){
        const bright=active?((n+2)%36<5?[1,1,.94]:n%12===0?[.27,.71,.77]:[.25,.89,1]):[.64,.81,.86];
        const color=k===1||k===5?bright:k===7?[.106,.50,.63]:[.045,.18,.25];
        const a=point(n,k),b=point(n+1,k),c=point(n+1,k+1),d=point(n,k+1);
        for(const x of [a,b,c,c,d,a])v.push(...x,...color,2);
      }
    }
    return new Float32Array(v);
  }
  // Small art assets drawn procedurally in both renderers. One static GPU
  // buffer for the entire strip. No tile server or fetched map imagery.
  let fieldArt;
  function fieldMesh() {
    if(fieldArt)return fieldArt;
    const verts=[],quads=[],p=S.field;
    const v=(x,y,z)=>[p.x+x,p.y+y,p.z+z];
    const rgb=n=>[(n>>16)/255,((n>>8)&255)/255,(n&255)/255];
    function face(a,b,c,d,tint,normal=[0,1,0],lit=false) {
      const color=rgb(tint);
      quads.push({points:[a,b,c,d],color});
      for(const q of [a,b,c,a,c,d])verts.push(...q,...normal,...color,lit?2:0);
    }
    const pad=(x,z,w,h,tint,y=.56,light=false)=>
      face(v(x-w/2,y,z-h/2),v(x+w/2,y,z-h/2),v(x+w/2,y,z+h/2),v(x-w/2,y,z+h/2),tint,[0,1,0],light);
    function block(x,y,z,w,h,d,col,roof){
      const tier=k=>[v(x-w*.5,k,z-d*.5),v(x+w*.5,k,z-d*.5),v(x+w*.5,k,z+d*.5),v(x-w*.5,k,z+d*.5)];
      const lo=tier(y),hi=tier(y+h);
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        face(lo[i],lo[j],hi[j],hi[i],col,[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0]][i]);
      }
      face(...hi,roof||col);
    }
    // Perimeter, concrete apron, service lanes, taxiway and runway.
    pad(40,0,290,1210,0xbc9b76,.28);
    pad(110,0,135,849,0x959085,.52);
    pad(56,0,24,1075,0x747477,.66);
    pad(56,0,1.8,1055,0xfac86d,1.03);
    for(const z of [-523,-180,178,523])pad(28,z,66,25,0x757578,.71);
    pad(0,0,53,1184,0x434950,.94);
    for(const side of [-1,1]){
      pad(side*23,0,1.15,1155,0xd4d4c9,1.27);
      for(let n=-12;n<=12;n++)pad(side*27,n*47,2.6,3.5,0xffdc91,1.54,true);
      for(let n=-3;n<=3;n++)pad(5*n,side*548,3.4,34,0xfaf6e1,1.29);
      for(const k of [-1,1])pad(k*15,side*426,6,42,0xe7e6e0,1.34);
    }
    for(let n=-9;n<=9;n++)pad(0,n*53,2.6,29,0xf5ecdb,1.4);
    for(const z of S.sheds){
      pad(106,z,84,66,0x77756d,.86);
      pad(75,z,50,1.9,0xe9ba62,1.13);
      block(136,0,z,54,12.5,62,0xb2ab95,0xd8d8c5);
      block(108,0,z,2,10,49,0x40505a,0xf7dd93);
      for(let i=-1;i<=1;i++)pad(136,z+15*i,47,3.4,0xaab0af,12.76);
    }
    // Tower, dark glass balcony, beacon and shadow.
    pad(143,-13,23,45,0x706f69,1);
    block(131,0,0,14,28,14,0xe1d5c3);
    block(131,27,0,24,4,24,0xd0c9b2);
    block(131,31,0,21,7,21,0x284654);
    block(131,38,0,24,3,24,0xded6be);
    block(131,41,0,3,3,3,0xff9259);
    fieldArt={vertices:new Float32Array(verts),quads};
    return fieldArt;
  }
  function terrain(){
    const {side,step,mid}=S.grid,tile=21,tiles=[];
    const verts=new Float32Array(side*side*10),idx=new Uint16Array((side-1)*(side-1)*6);
    const h=new Float32Array(side*side);
    for(let i=0;i<side;i++)for(let j=0;j<side;j++) {
      h[i*side+j]=S.terrainVertex(j-mid,i-mid);
    }
    // Bake soft ridge shadows for the two light settings into the static
    // buffer. Changing the sun never adds a per-frame terrain pass.
    function exposure(i,j,k,sx,sz,slope){
      let shade=0;
      for(const b of [1,2,3,5,8,12,17,23]){
        const x=j+Math.round(b*sx),z=i+Math.round(b*sz);
        if(x<0||z<0||x>=side||z>=side)break;
        const ray=h[k]+b*slope*step;
        shade=max(shade,clamp((h[z*side+x]-ray+6)/(25+b*4),0,1));
        if(shade===1)break;
      }
      return 1-.79*shade;
    }
    let t=0;
    for(let i=0;i<side;i++)for(let j=0;j<side;j++) {
      const k=i*side+j;
      const n=unit([(h[j?k-1:k]-h[j<side-1?k+1:k]),step*2,(h[i?k-side:k]-h[i<side-1?k+side:k])]);
      const x=(j-mid)*step,z=(i-mid)*step;
      const day=h[k]<0?1:exposure(i,j,k,-.735,.678,.38);
      const dusk=h[k]<0?1:exposure(i,j,k,.543,.84,.175);
      verts.set([x,max(0,h[k]),z,...n,S.coast(z)-x,day,dusk,h[k]],10*k);
    }
    // Group consecutive cells in tiles. Rejecting a tile uses a bounding
    // sphere, so even a fast bank cannot expose the edge of a missing hill.
    const radius=Math.hypot(step*tile*.7072,360);
    for(let i=0;i<side-1;i+=tile)for(let j=0;j<side-1;j+=tile) {
      const begin=t;
      for(let z=i;z<i+tile;z++)for(let x=j;x<j+tile;x++){
        const k=z*side+x;
        idx[t++]=k;idx[t++]=k+side;idx[t++]=k+1;
        idx[t++]=k+1;idx[t++]=k+side;idx[t++]=k+side+1;
      }
      tiles.push({begin,end:t,p:[(j-mid+tile/2)*step,360,(i-mid+tile/2)*step]});
    }
    return {verts,idx,tiles,radius};
  }
  function hardware(canvas,gl) {
    const resources=[];
    const free=()=>{for(const f of resources.splice(0))f();};
    function program(vert,frag) {
      const p=gl.createProgram();resources.push(()=>gl.deleteProgram(p));
      function compile(type,src) {
        const shader=gl.createShader(type);
        gl.shaderSource(shader,src);
        gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
          const error=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw Error(error);
        }
        gl.attachShader(p,shader);gl.deleteShader(shader);
      }
      compile(gl.VERTEX_SHADER,vert);compile(gl.FRAGMENT_SHADER,frag);
      ['pos','normal','paint','surface'].forEach((a,i)=>gl.bindAttribLocation(p,i,a));
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      const uniforms={};
      for(const k of ['eye','sun','view','lens','time','dusk','anchor','frame','scale','boost','flash','airframe']) {
        uniforms[k]=gl.getUniformLocation(p,k);
      }
      return function (c) {
        const u=uniforms;gl.useProgram(p);
        const [r,t,f]=c.axes;
        gl.uniform3fv(u.eye,c.eye);
        gl.uniform3fv(u.sun,c.sun);
        gl.uniformMatrix3fv(u.view,false,[r[0],t[0],f[0],r[1],t[1],f[1],r[2],t[2],f[2]]);
        gl.uniform4f(u.lens,2*c.f/c.w,2*c.f/c.h,2*c.cx/c.w-1,1-2*c.cy/c.h);
        gl.uniform1f(u.time,c.t);gl.uniform1f(u.dusk,c.haze);
        return u;
      };
    }
    function buffer(data,target=gl.ARRAY_BUFFER) {
      const b=gl.createBuffer();
      gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);
      resources.push(()=>gl.deleteBuffer(b));return b;
    }
    function bind(b) {
      gl.bindBuffer(gl.ARRAY_BUFFER,b);
      for(let i=0;i<4;i++){
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,i===3?1:3,gl.FLOAT,false,40,12*i);
      }
    }
    let sky,land,jet;
    try{
      sky=program(skyVertex,skyFrag);land=program(vertex,landFrag);jet=program(vertex,jetFrag);
    }catch(e){free();throw e;}
    const tex=gl.createTexture(),data=new Uint8Array(256*256);
    for(let i=0;i<data.length;i++)data[i]=hash(i%256,i>>8)*255;
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,256,256,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    resources.push(()=>gl.deleteTexture(tex));
    const quad=buffer(new Float32Array([-1,-1,3,-1,-1,3]));
    const {verts,idx,tiles,radius}=terrain(),groundBuffer=buffer(verts),indices=buffer(idx,gl.ELEMENT_ARRAY_BUFFER);
    const meshes=[],rings=[],wakes=[],strip=buffer(fieldMesh().vertices);
    return {
      kind:'webgl',free,
      draw(c){
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);
        sky(c);gl.bindBuffer(gl.ARRAY_BUFFER,quad);
        gl.enableVertexAttribArray(0);
        for(let i=1;i<4;i++)gl.disableVertexAttribArray(i);
        gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,3);
        gl.enable(gl.DEPTH_TEST);
        const u=land(c);
        gl.uniform3f(u.anchor,0,0,0);gl.uniform1f(u.scale,1);
        gl.uniformMatrix3fv(u.frame,false,identity);
        bind(groundBuffer);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
        const l=radius*Math.hypot(c.f,c.cx),r=radius*Math.hypot(c.f,c.w-c.cx);
        const top=radius*Math.hypot(c.f,c.cy),bottom=radius*Math.hypot(c.f,c.h-c.cy);
        let first=-1,last=0;
        for(const tile of tiles){
          const d=sub(tile.p,c.eye),depth=dot(d,c.axes[2]);
          if(depth < -radius||depth>5050+radius)continue;
          const dx=c.f*dot(d,c.axes[0]),dy=-c.f*dot(d,c.axes[1]);
          if(dx< -depth*c.cx-l||dx>depth*(c.w-c.cx)+r||dy< -depth*c.cy-top||dy>depth*(c.h-c.cy)+bottom)continue;
          if(first>=0&&last!==tile.begin){
            gl.drawElements(gl.TRIANGLES,last-first,gl.UNSIGNED_SHORT,first*2);first=-1;
          }
          if(first<0)first=tile.begin;
          last=tile.end;
        }
        if(first>=0)gl.drawElements(gl.TRIANGLES,last-first,gl.UNSIGNED_SHORT,first*2);
        const a=jet(c);
        const stripAhead=project(c,[S.field.x,S.field.y,S.field.z]);
        if(stripAhead[2]>-700&&stripAhead[2]<3900){
          gl.uniform3f(a.anchor,0,0,0);gl.uniform1f(a.scale,1);
          gl.uniform1f(a.flash,0);gl.uniform1f(a.boost,0);
          gl.uniformMatrix3fv(a.frame,false,identity);
          bind(strip);gl.drawArrays(gl.TRIANGLES,0,fieldMesh().vertices.length/10);
        }
        if(c.gates.length){
          gl.uniform1f(a.flash,0);gl.uniform1f(a.boost,0);
          for(let n=c.gates.length-1;n>=0;n--){
            const gate=c.gates[n],id=n?1:0;
            if(!rings[id]){
              const geom=hoop(!n);
              rings[id]={gpu:buffer(geom),count:geom.length/10};
            }
            bind(rings[id].gpu);
            gl.uniform3fv(a.anchor,gate.p);gl.uniform1f(a.scale,gate.r);
            gl.uniformMatrix3fv(a.frame,false,basis(gate.yaw,0).flat());
            gl.drawArrays(gl.TRIANGLES,0,rings[id].count);
          }
        }
        for(const item of c.items) {
          const id=item.id,d=model(id);
          if(!meshes[id]) meshes[id]=buffer(d.vertices);
          bind(meshes[id]);
          gl.uniform3fv(a.anchor,item.p);gl.uniform1f(a.scale,item.scale);
          gl.uniform1f(a.airframe,id);
          gl.uniform1f(a.flash,item.jet.hit*3.9);
          gl.uniform1f(a.boost,item.jet.boost?1:0);
          gl.uniformMatrix3fv(a.frame,false,item.axes.flat());
          gl.drawArrays(gl.TRIANGLES,0,d.vertices.length/10);
          if(item.hero){
            if(!wakes[id]){
              const trail=wake(d);
              wakes[id]={gpu:buffer(trail),count:trail.length/10};
            }
            gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
            bind(wakes[id].gpu);gl.drawArrays(gl.TRIANGLES,0,wakes[id].count);
            gl.depthMask(true);gl.disable(gl.BLEND);
          }
        }
      }
    };
  }
  function create(canvas,low=false,realtime=false) {
    // Two competing software GL processes can starve even the input queue.
    // For live play respect the browser's own graphics performance check.
    const opts={alpha:false,antialias:true,powerPreference:'high-performance',depth:true,
      failIfMajorPerformanceCaveat:realtime};
    const gl=!low&&canvas.getContext('webgl',opts);
    if(gl)return hardware(canvas,gl);
    return software(canvas);
  }
  // Canvas mode still uses the actual aircraft geometry. A depth buffer
  // confined to each jet's screen bounds keeps the canopy, wings and tiny
  // insignia in order at every angle, with no per-frame face sorting.
  function aircraftPainter(ctx) {
    const layer=document.createElement('canvas'),art=layer.getContext('2d');
    let pixels,depth,screen=new Float32Array(0);
    function draw(c,item,density) {
      const offset=sub(item.p,c.eye),view=unit(mul(offset,-1));
      const [right,up,front]=c.axes,origin=dot(offset,front);
      if(origin<=1)return;
      const dx=dot(offset,right),dy=dot(offset,up);
      const radius=12*item.scale,k=c.f/origin;
      const extent=k*radius*1.9;
      if(origin>radius*2&&(abs(dx*k+c.cx-c.w*.5)>c.w*.5+extent||abs(dy*k+c.h*.5-c.cy)>c.h*.5+extent))return;
      const data=model(item.id).vertices,count=data.length/10;
      if(screen.length<count*3)screen=new Float32Array(count*3);
      const basis=axis=>item.axes.map(v=>dot(axis,v)*item.scale);
      const [xx,xy,xz]=basis(right),[yx,yy,yz]=basis(up),[zx,zy,zz]=basis(front);
      let x0=c.w,x1=0,y0=c.h,y1=0;
      for(let i=0,p=0;i<data.length;i+=10,p+=3) {
        const x=data[i],y=data[i+1],z=data[i+2],d=origin+x*zx+y*zy+z*zz;
        if(d<1){screen[p+2]=0;continue;}
        const a=c.cx+(dx+x*xx+y*xy+z*xz)*c.f/d;
        const b=c.cy-(dy+x*yx+y*yy+z*yz)*c.f/d;
        screen[p]=a;screen[p+1]=b;screen[p+2]=1/d;
        x0=min(x0,a);x1=max(x1,a);y0=min(y0,b);y1=max(y1,b);
      }
      x0=max(0,Math.floor(x0)-1);y0=max(0,Math.floor(y0)-1);
      x1=min(c.w,Math.ceil(x1)+1);y1=min(c.h,Math.ceil(y1)+1);
      if(x0>=x1||y0>=y1)return;
      const w=x1-x0,h=y1-y0;
      // Supersample small stencils, but keep the cost bounded on a large
      // desktop display or when another aircraft is very close to the lens.
      const scale=min(max(1.6,density),944/w,648/h,sqrt(285000/(w*h)));
      const width=Math.ceil(w*scale),height=Math.ceil(h*scale);
      if(!pixels||width>layer.width||height>layer.height) {
        layer.width=max(pixels?layer.width:0,Math.ceil(width/64)*64);
        layer.height=max(pixels?layer.height:0,Math.ceil(height/64)*64);
        pixels=art.createImageData(layer.width,layer.height);
        depth=new Float32Array(layer.width*layer.height);
      }
      const out=pixels.data,stride=layer.width;
      for(let y=0;y<height;y++){
        out.fill(0,y*stride*4,(y*stride+width)*4);
        depth.fill(0,y*stride,y*stride+width);
      }
      const facingSun=dot(view,c.sun);
      const lighting=axis=>item.axes.map(v=>dot(axis,v));
      const sun=lighting(c.sun),camera=lighting(view),vertical=lighting([0,1,0]);
      const flash=item.jet.hit*3.9,lit=item.jet.boost?1.5:1;
      for(let i=0,p=0;i<data.length;i+=30,p+=9) {
        const z=screen[p+2],zb=screen[p+5],zc=screen[p+8];
        if(!z||!zb||!zc)continue;
        const ax=(screen[p]-x0)*scale-.5,ay=(screen[p+1]-y0)*scale-.5;
        const bx=(screen[p+3]-x0)*scale-.5,by=(screen[p+4]-y0)*scale-.5;
        const cx=(screen[p+6]-x0)*scale-.5,cy=(screen[p+7]-y0)*scale-.5;
        const l=max(0,Math.ceil(min(ax,bx,cx))),r=min(width-1,Math.floor(max(ax,bx,cx)));
        const t=max(0,Math.ceil(min(ay,by,cy))),b=min(height-1,Math.floor(max(ay,by,cy)));
        if(l>r||t>b)continue;
        const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
        if(abs(det)<1e-6)continue;
        const du=(cy-ay)/det,dv=(ay-by)/det,su=(ax-cx)/det,sv=(bx-ax)/det;
        const nx=data[i+3],ny=data[i+4],nz=data[i+5];
        const mat=data[i+9];
        const up=vertical[0]*nx+vertical[1]*ny+vertical[2]*nz;
        const facing=camera[0]*nx+camera[1]*ny+camera[2]*nz,rim=(1-abs(facing))**4;
        const angle=sun[0]*nx+sun[1]*ny+sun[2]*nz,light=max(0,angle);
        const spec=max(0,2*facing*angle-facingSun)**28;
        const gleam=.078*rim+(mat===3?.59:.18)*spec;
        let red=data[i+6]*(.61+.601*light+.092*up)+gleam;
        let green=data[i+7]*(.658+.54*light+.092*up)+gleam;
        let blue=data[i+8]*(.73+.44*light+.092*up)+gleam;
        if(mat===1){
          const sky=clamp(.38+1.5*(2*facing*up-view[1]),0,1);
          const ref=clamp(.23+.5*rim+.46*up,.12,.9);
          red=mix(.026,mix(.82,.15,sky),ref)+spec;
          green=mix(.055,.44,ref)+spec;
          blue=mix(.108,mix(.19,.72,sky),ref)+spec*.77;
        }else if(mat===2){red=data[i+6]*lit;green=data[i+7]*lit;blue=data[i+8]*lit;}
        red=(red+flash)*255;green=(green+flash*.31)*255;blue=(blue+flash*.11)*255;
        for(let y=t;y<=b;y++){
          let u=(l-ax)*du+(y-ay)*su,v=(l-ax)*dv+(y-ay)*sv;
          for(let pos=y*stride+l,end=pos+r-l;pos<=end;pos++,u+=du,v+=dv){
            if(u<0||v<0||u+v>1)continue;
            const d=z+u*(zb-z)+v*(zc-z);
            if(d<=depth[pos])continue;
            depth[pos]=d;
            const j=pos*4;out[j]=red;out[j+1]=green;out[j+2]=blue;out[j+3]=255;
          }
        }
      }
      art.putImageData(pixels,0,0,0,0,width,height);
      ctx.drawImage(layer,0,0,width,height,x0,y0,width/scale,height/scale);
    }
    return draw;
  }
  // A compact, seamless cloud band for the non-GL renderer. Build once
  // when needed. During play it follows the heading, bank and elevation.
  let clouds;
  function cloudBand(){
    const sheet=document.createElement('canvas'),g=sheet.getContext('2d');
    const w=sheet.width=1536,h=sheet.height=172;
    const image=g.createImageData(w,h),data=image.data;
    for(let j=0,k=0;j<h;j++){
      const height=1-j/h,dist=1/(height+.13);
      const fade=clamp(height*11-.2,0,1)*clamp(3.6-height*3.6,0,1);
      for(let i=0;i<w;i++,k+=4){
        const x=i/w*15,z=dist*3.1,t=clamp(x-14,0,1);
        function skyNoise(u){
          const a=u*(1+.1*sin(z)),b=z+noise(u*4,z)*.36;
          return .48*noise(a,b)+.29*noise(u*2.3+15,b*2.07)+.15*noise(u*6.1,3.9*z)+.08*noise(u*13,8*z);
        }
        const n=t>0?mix(skyNoise(x),skyNoise(x-15),t):skyNoise(x);
        const shade=clamp((n-.44)*3.86,0,1);
        data[k]=204+50*shade;data[k+1]=216+37*shade;data[k+2]=241+9*shade;
        data[k+3]=fade*clamp((n-.435)*3.1,0,1)*220;
      }
    }
    g.putImageData(image,0,0);return sheet;
  }
  function skyLayer(ctx,c) {
    const [right,up,front]=c.axes,roll=Math.atan2(right[1],up[1]);
    const beyond=Math.hypot(c.w,c.h);
    const horizon=c.f*front[1]/max(.01,Math.hypot(right[1],up[1]));
    ctx.save();ctx.translate(c.cx,c.cy);ctx.rotate(roll);
    // Front and back views share the same horizon color as distant hills.
    const grad=ctx.createLinearGradient(0,horizon-c.f*.72,0,horizon);
    const ramp=c.haze?['#182646','#604c77','#b18c97','#fbc299']:
      ['#11467e','#3472ae','#8fb2d6','#d7dfea'];
    [0,.4,.70,.98].forEach((t,i)=>grad.addColorStop(t,ramp[i]));
    ctx.fillStyle=grad;ctx.fillRect(-beyond,-beyond,2*beyond,2*beyond);
    // Flat water extends to the horizon. Gradient stops correspond to
    // perspective depth so there are no tile seams during a bank.
    if(horizon<beyond){
      const span=c.f*max(5,c.eye[1])/(800*max(.01,Math.hypot(right[1],up[1])));
      const water=ctx.createLinearGradient(0,horizon,0,horizon+span);
      const colors=c.haze?['#fbc299','#eeba9c','#b7979d','#646785','#304563','#213956']:
        ['#d7dfea','#ceddea','#a2c3d5','#528fa9','#246684','#114460'];
      [0,.178,.245,.352,.57,1].forEach((t,i)=>water.addColorStop(t,colors[i]));
      ctx.fillStyle=water;ctx.fillRect(-beyond,horizon,2*beyond,beyond-horizon);
    }
    if(horizon> -beyond&&horizon-c.f*.76<beyond){
      if(!clouds)clouds=cloudBand();
      const period=PI*2*c.f;
      const bearing=Math.atan2(front[0],front[2]);
      const shift=(bearing*c.f+c.t*c.f*.0018)%period;
      ctx.globalAlpha=c.haze?.68:1;
      for(let x=-shift-period;x<beyond;x+=period)if(x+period> -beyond)
        ctx.drawImage(clouds,x,horizon-c.f*.76,period+.5,c.f*.76);
    }
    ctx.restore();
    const distance=dot(front,c.sun);
    if(distance>.08){
      const x=c.cx+c.f*dot(c.sun,right)/distance,y=c.cy-c.f*dot(c.sun,up)/distance;
      const r=c.f*.64;
      if(x< -r||x>c.w+r||y< -r||y>c.h+r)return;
      const glow=ctx.createRadialGradient(x,y,0,x,y,r);
      glow.addColorStop(0,'#fffbe9');glow.addColorStop(.025,'#fffadd');
      glow.addColorStop(.10,'#fff3ce95');glow.addColorStop(.44,'#ffcc8635');glow.addColorStop(1,'#ffb75c00');
      ctx.fillStyle=glow;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
  }
  function software(canvas) {
    const ctx=canvas.getContext('2d',{alpha:false});
    const rgb=c=>'rgb('+c.map(v=>Math.round(clamp(v,0,1)*255)).join(',')+')';
    function triangle(a,b,c,color,stroke) {
      ctx.fillStyle=color;ctx.beginPath();
      ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.closePath();ctx.fill();
      if(stroke){ctx.strokeStyle=color;ctx.lineWidth=.7;ctx.stroke();}
    }
    const jet=aircraftPainter(ctx);
    const m=new Map();
    // Retain the exact collision mesh near the pilot. Coarser patches in
    // the distance share their border vertices to avoid cracks in the hills.
    function vertex(i,j) {
      const key=i*1000+j;
      if(m.has(key))return m.get(key);
      const y=S.terrainVertex(i,j),x=i*S.grid.step,z=j*S.grid.step;
      const p=[x,max(0,y),z,y,S.coast(z)-x];
      m.set(key,p);return p;
    }
    function land(c) {
      const span=3,d=S.grid.step*span;
      const a=Math.floor(c.eye[0]/d),b=Math.floor(c.eye[2]/d);
      const near=(x,z)=>abs(x-a)<=3&&abs(z-b)<=3;
      const faces=[],shore=[],screen=new Map();
      function projected(v){
        if(!screen.has(v))screen.set(v,project(c,v));
        return screen.get(v);
      }
      function face(v) {
        if(v.every(p=>p[4]<0))return;
        if(v.every(p=>p[4]>=0)){patch(v);return;}
        // Split the coarse tiles exactly at their shore crossings so the
        // beach follows the gulf instead of jumping between grid cells.
        const sand=[],line=[];
        for(let i=0;i<v.length;i++) {
          const a=v[i],b=v[(i+1)%v.length];
          if(a[4]>=0)sand.push(a);
          if((a[4]<0)===(b[4]<0))continue;
          const t=a[4]/(a[4]-b[4]);
          const p=[mix(a[0],b[0],t),0,mix(a[2],b[2],t),0,0];
          sand.push(p);line.push(projected(p));
        }
        patch(sand);
        if(line.length===2&&line.every(p=>p[2]>1)){
          const depth=(line[0][2]+line[1][2])*.5;
          if(depth<4180)shore.push({line,depth});
          faces.push({p:line,depth:depth-118,color:'#d8edeebf',surf:true});
        }
      }
      function patch(v) {
        let p=v.map(projected);
        if(p.every(r=>r[2]<=1))return;
        if(p.some(r=>r[2]<=1)){
          const clipped=[];
          for(let n=0;n<p.length;n++){
            const j=(n+1)%p.length;
            if(p[n][2]>1)clipped.push(p[n]);
            if((p[n][2]>1)!==(p[j][2]>1)){
              const t=(1-p[n][2])/(p[j][2]-p[n][2]);
              clipped.push(project(c,add(v[n],sub(v[j],v[n]),t)));
            }
          }
          p=clipped;
        }
        if(p.every(q=>q[1]>c.h)||p.every(q=>q[1]<0)||p.every(q=>q[0]>c.w)||p.every(q=>q[0]<0))return;
        const depth=p.reduce((s,q)=>s+q[2],0)/p.length;
        const far=clamp((depth-610)/3850,0,1),mist=far*far*(3-2*far);
        const x=v[0][0],z=v[0][2],rough=noise(x*.004,z*.004);
        const n=unit(cross(sub(v[1],v[0]),sub(v[v.length-1],v[0])));
        const light=max(0,dot(n,c.sun)*Math.sign(n[1]));
        const steep=clamp((1-abs(n[1]))*2.2,0,1);
        const g=(.85+.27*rough-.14*steep)*(.88+.16*noise(x*.00153,z*.0012));
        const tint=[(.49+.60*light)*g,(.371+.414*light)*g,(.346+.215*light)*g];
        const fog=c.haze?[.969,.726,.588]:[.808,.867,.919];
        const color=rgb(tint.map((val,i)=>mix(val,fog[i],mist)));
        faces.push({p,depth,color});
      }
      for(let x=a-20;x<=a+20;x++)for(let z=b-20;z<=b+20;z++){
        const X=x*span,Z=z*span;
        if(near(x,z)){
          for(let i=X;i<X+span;i++)for(let j=Z;j<Z+span;j++){
            const q=vertex(i,j),r=vertex(i+1,j),s=vertex(i,j+1),t=vertex(i+1,j+1);
            face([q,s,r]);face([r,s,t]);
          }
          continue;
        }
        const offset=sub([d*(x+.5),165,d*(z+.5)],c.eye);
        const depth=dot(offset,c.axes[2]);
        if(depth< -360||depth>4330)continue;
        const dx=dot(offset,c.axes[0])*c.f;
        if(dx< -depth*c.cx-365*Math.hypot(c.cx,c.f)||dx>depth*(c.w-c.cx)+365*Math.hypot(c.w-c.cx,c.f))continue;
        const q=[vertex(X,Z)];
        if(near(x,z-1))for(let i=1;i<span;i++)q.push(vertex(X+i,Z));
        q.push(vertex(X+span,Z));
        if(near(x+1,z))for(let i=1;i<span;i++)q.push(vertex(X+span,Z+i));
        q.push(vertex(X+span,Z+span));
        if(near(x,z+1))for(let i=span-1;i>0;i--)q.push(vertex(X+i,Z+span));
        q.push(vertex(X,Z+span));
        if(near(x-1,z))for(let i=span-1;i>0;i--)q.push(vertex(X,Z+i));
        face(q);
      }
      ctx.lineCap='round';
      for(const {line:[a,b],depth} of shore){
        const r=clamp(c.f*46/depth,1,84);
        ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);
        ctx.strokeStyle=c.haze?'#c2b19c14':'#46d6c41a';
        ctx.lineWidth=r;ctx.stroke();
        ctx.lineWidth=r*.47;ctx.stroke();
      }
      ctx.lineCap='butt';
      faces.sort((a,b)=>b.depth-a.depth);
      ctx.lineWidth=.8;
      for(const {p,color,depth,surf} of faces) {
        if(surf){
          ctx.lineWidth=clamp(c.f*4/depth,1,9);ctx.strokeStyle=color;
          ctx.beginPath();ctx.moveTo(p[0][0],p[0][1]);ctx.lineTo(p[1][0],p[1][1]);ctx.stroke();
          ctx.lineWidth=.8;continue;
        }
        ctx.fillStyle=ctx.strokeStyle=color;
        ctx.beginPath();ctx.moveTo(p[0][0],p[0][1]);
        for(let n=1;n<p.length;n++)ctx.lineTo(p[n][0],p[n][1]);
        ctx.closePath();ctx.fill();ctx.stroke();
      }
      if(m.size>8000)m.clear();
    }
    return {
      kind:'canvas',free(){m.clear();},
      draw(c) {
        ctx.setTransform(canvas.width/c.w,0,0,canvas.height/c.h,0,0);
        skyLayer(ctx,c);
        land(c);
        const z=project(c,[S.field.x,S.field.y,S.field.z])[2];
        if(z>-700&&z<3300)for(const q of fieldMesh().quads) {
          const [a,b,d,e]=q.points.map(v=>project(c,v));
          if(min(a[2],b[2],d[2],e[2])<=1)continue;
          const color=rgb(q.color);triangle(a,b,d,color,false);triangle(d,e,a,color,false);
        }
        for(let g=c.gates.length-1;g>=0;g--){
          const gate=c.gates[g],ax=basis(gate.yaw,0),r=gate.r*1.045;
          let a;
          for(let n=0;n<=88;n++){
            const theta=n*2*PI/88;
            const b=project(c,local(gate.p,ax,r*cos(theta),r*sin(theta),0));
            if(a&&min(a[2],b[2])>1&&(!g||n%4>0)){
              ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);
              ctx.lineWidth=clamp(r*.105*c.f/b[2],2,110);
              ctx.strokeStyle='#113646';ctx.stroke();
              ctx.lineWidth*=.62;ctx.strokeStyle=g?'#c8f4f8':n%22<4?'#fcf9e6':'#50e9ff';ctx.stroke();
            }
            a=b;
          }
        }
        for(const i of c.items.slice().reverse())jet(c,i,canvas.width/c.w);
      }
    };
  }
  root.WingWorld={create,camera,project,model};
})(window);
