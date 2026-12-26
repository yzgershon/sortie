/* A small WebGL 1 renderer for the flight arena. No external models,
   textures, CDNs or network requests. The mesh and camera are shared
   with the Canvas fallback and HUD. */
(function (root) {
  'use strict';
  const S=root.WingSim;
  const {unit,basis,add,sub,mul,dot,cross,local,noise,hash,mix,clamp,PI}=S;
  const {cos,sin,sqrt,abs,min,max}=Math;
  const models=[];
  function model(i,small=false){
    const key=i+(small?root.WingModels.frames.length:0);
    return models[key]||(models[key]=root.WingModels.build(i,small));
  }
  function project(c,p){
    const d=sub(p,c.eye),z=dot(d,c.axes[2]),k=c.f/max(.2,z);
    return [c.cx+dot(d,c.axes[0])*k,c.cy-dot(d,c.axes[1])*k,z];
  }
  function camera(s,o,w,h) {
    const u=s.u,t=o.t,isMenu=o.menu, tall=w<h, roll=S.rollAngle(u);
    let axes,eye,cy,cx=w*.5,items=[],f;
    const seat=isMenu?0:o.replay?1:clamp(o.enter??(o.cockpit?1:0),0,1);
    let haze=o.sunset?1:0;
    const scale=clamp(w/(h||1),.64,1.42);
    const shake=(o.calm?0:s.rumble)*min(w,h)*.009;
    if(isMenu) {
      const drift=o.calm?0:sin(t*.23), z=o.calm?0:1300*sin(t*.022-.98);
      const p=[1140,578,2270+z*.24];
      // Fly alongside, just ahead of the port wing. Slide the aircraft when
      // the screen is wide, leaving a separate column for the menu.
      const wide=w>1.16*h;
      cy=wide?h*.493:h*(h<546?.255:h<655?.291:.307);
      cx=wide?w*.304:w*.5;
      f=max(w,h)*.94;
      const a=3.80+drift*.083+(o.orbit||0);
      const jetAxes=basis(1.38,.16,-.45+drift*.104);
      axes=basis(a,-.107-.014*drift,-.06);
      const distance=f*(o.id===4?16.5:o.id===1||o.id===5||o.id===7?17.5:19.5)/(wide?min(w*.55,h*1.23):min(w*.91,h*(h<546?.355:.419)));
      // Fit the silhouette through a full drag, including the long nose
      // and tip rails. Perspective makes the forward half much larger.
      const spec=root.WingModels.frames[o.id];
      let fitted=distance;
      for(const side of [-1,1])for(const [x,y,z] of [[0,0,o.id===4?7.35:o.id===1?9.5:10.75],[spec.span,.15,spec.wing-.8],[1.75,4.55,spec.tail],[3.9,0,spec.tail]]){
        const d=local([0,0,0],jetAxes,side*x,y,z);
        const dx=dot(d,axes[0]),dy=-dot(d,axes[1]),dz=dot(d,axes[2]);
        const limitX=wide?(dx<0?cx-w*.034:w*.548-cx):w*.435;
        const limitY=wide?h*.307:h*.198;
        fitted=max(fitted,abs(dx)*f/limitX-dz,abs(dy)*f/limitY-dz);
      }
      eye=add(p,axes[2],-fitted);
      items.push({id:o.id,paint:o.paint||0,p,axes:jetAxes,scale:1,jet:u,hero:true});
    } else {
      f=h*(.53+.31*scale)*o.zoom;
      cy=h*mix(tall?.40:.435,.422,seat);
      cx+=shake*sin(s.tick*1.74);cy+=shake*cos(s.tick*2.41);
      const actual=basis(u.yaw,u.pitch,roll);
      const yaw=u.yaw+(o.orbit||0), pitch=u.pitch+(o.lookY||0);
      const chase=u.bank*.185+(u.recoverRoll||0);
      const bank=o.calm?0:chase+S.wrap(roll-chase)*seat;
      axes=basis(yaw,pitch,bank);
      // Turn the sight line about the camera's own up axis. Adding 90° to
      // world yaw would look partly ahead in a climb or through a loop.
      if(o.glance){
        axes=[mul(axes[2],-o.glance),axes[1],mul(axes[0],o.glance)];
        // Open up the pilot's peripheral view enough to see the wing.
        f=mix(f,min(f,max(w*.26,h*.52)*o.zoom),seat);
      }
      const fit=clamp(14*f/(w*(tall?.47:.28)),31,67);
      // Travel along a curved path over the dorsal fin. The nose leaves
      // the forward view as the eye crosses the canopy.
      const fore=[4.6,3.38,3.25,3.2,3.22,3.8,4.5,3.6][o.id]||3.6;
      const behind=local(u.p,axes,0,fit*(tall&&h<610?.206:.228),-fit);
      const ahead=o.glance?local(u.p,actual,o.glance*.36,2.12,fore-.4):local(u.p,actual,0,1.54,fore);
      eye=add(add(behind,sub(ahead,behind),seat),axes[1],2.34*sin(PI*seat));
      if((seat<.904||o.glance)&&!u.respawn)items.push({id:o.id,paint:o.paint||0,p:u.p,axes:actual,scale:1,jet:u});
      for(const jet of s.enemies) if(!jet.respawn){
        const d=S.length(sub(jet.p,eye));
        items.push({id:jet.plane??3,paint:jet.paint||0,small:d>265,p:jet.p,axes:(jet.spin||jet.recoverRoll)?basis(jet.yaw,jet.pitch,S.rollAngle(jet)):S.axesOf(jet),jet,scale:clamp(d/278,1,3.8)});
      }
    }
    const sun=unit(isMenu?(o.sunset?[-.466,.051,-.885]:[-.72,.165,-.69]):o.sunset?[.62,.20,.96]:[-.89,.46,.82]);
    const gates=!isMenu&&!u.respawn?s.gates.slice(s.gate,s.gate+3):[];
    return {w,h,eye,axes,cx,cy,f,seat,items,gates,sun,haze,menu:isMenu,t,player:isMenu||u.respawn?null:u};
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
      float toward=pow(clamp(dot(sun,d),0.,1.),6.);
      float alt=(eye.y-300.)*.000072+d.y;
      vec3 fog=mix(vec3(.794,.836,.872),vec3(.994,.727,.514),dusk);
      vec3 horizon=mix(vec3(.46,.629,.744),vec3(.447,.413,.532),dusk);
      fog=mix(fog,horizon,.84*(1.-smoothstep(-.10,.017,alt)));
      fog+=vec3(.199,.142,.071)*toward;
      if(alt<.24&&alt>-.15) {
        // Layer distant blue ridges beyond the collision arena. Use a
        // circular domain so looking around never crosses a sky seam.
        vec2 dir=normalize(d.xz);
        vec2 p=dir*7.4+eye.xz*.00034;
        float range=smoothstep(-.99,.27,-dir.x+.21*dir.y);
        float shape=fbm(p)+.17*noise2(p*8.)+.069*noise2(p*22.);
        float high=range*(.103*shape-.005)-.018;
        float low=range*(.094*fbm(p*1.43+13.)+.013*noise2(p*10.))-.033;
        float veil=smoothstep(-.117,.027,alt);
        vec3 blue=mix(vec3(.36,.503,.619),vec3(.49,.35,.45),dusk);
        fog=mix(fog,blue,veil*range*(1.-smoothstep(high-.009,high+.006,alt))*(.21+.11*shape));
        fog=mix(fog,blue,veil*range*(1.-smoothstep(low-.005,low+.005,alt))*.37);
      }
      return fog;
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
      vec3 zenith=mix(vec3(.034,.207,.414),vec3(.066,.112,.252),dusk);
      vec3 edge=haze(d);
      vec3 sky=mix(edge,zenith,1.-exp(-elevation*4.25));
      sky+=vec3(.029,.088,.124)*sin(elevation*3.1);
      sky+=vec3(.93,.651,.364)*(.118+.285*dusk)*pow(glow,7.);
      if(d.y>.009) {
        // Thin cirrus above a broken bank of cumulus. Advect in world
        // space and light the soft edge on the side facing the sun.
        vec2 high=d.xz/(d.y+.087)*1.19+eye.xz*.00024;
        float wisps=fbm(high*vec2(1.37,2.87)+vec2(time*.009,2.));
        sky=mix(sky,mix(vec3(.939,.955,.98),vec3(.984,.733,.622),dusk),
           smoothstep(.484,.824,wisps)*.48*smoothstep(.041,.164,d.y));
        vec2 p=(d.xz*3.68)/(.39+d.y)+eye.xz*.00083+vec2(2.67+time*.009,3.4);
        vec2 wind=vec2(.041,.007)*time;
        float detail=fbm(p*4.64+wind);
        vec2 q=p+vec2(.34,.21)*detail;
        float cloud=.84*fbm(q)+.16*detail;
        float lit=fbm(q+sun.xz*.147-d.xz*.14);
        float edgeLight=clamp((cloud-lit)*4.6+.38+glow*.32+d.y*.34,0.,1.);
        float a=smoothstep(.49,.663,cloud)*smoothstep(.013,.089,d.y);
        vec3 dark=mix(vec3(.476,.602,.755),vec3(.415,.332,.472),dusk);
        vec3 bright=mix(vec3(1.,.994,.975),vec3(1.,.788,.577),dusk);
        vec3 tint=mix(dark,bright,edgeLight)+pow(glow,6.)*.19;
        float fringe=pow(1.-min(1.,abs(cloud-.539)*8.),3.);
        vec3 rim=vec3(1.,.77,.52)*fringe*pow(glow,23.)*.37;
        sky=mix(sky,tint+rim,a*.965);
        sky+=vec3(1.,.652,.34)*.068*pow(glow,9.)*max(0.,wisps-.38)*2.;
      }
      // Broken low coastal cloud band. Use the same circular domain on
      // either side of north and a warm silver lining at the terminator.
      if(d.y>-.044&&d.y<.135) {
        vec2 band=normalize(d.xz)*19.6+eye.xz*.00048+vec2(0.,time*.009);
        float base=fbm(band);
        float edgeHeight=.067*base-.017+.015*noise2(band*4.)+.003*noise2(band*19.);
        float upper=d.y-edgeHeight;
        float bank=(1.-smoothstep(-.003,.002,upper))*smoothstep(-.032,.008,d.y)*smoothstep(.31,.57,base);
        vec3 shade=mix(vec3(.608,.699,.824),vec3(.54,.413,.48),dusk);
        float lining=(1.-smoothstep(.001,.016,abs(upper)))*(.39+.48*glow);
        shade=mix(shade,mix(vec3(.994,.97,.894),vec3(1.,.772,.574),dusk),lining);
        sky=mix(sky,shade,.61*bank);
      }
      sky+=vec3(1.,.76,.485)*(.34*pow(glow,82.)+.65*pow(glow,495.)+1.69*smoothstep(.99978,.99991,glow));
      gl_FragColor=vec4(mix(edge,sky,smoothstep(-.003,.071,d.y)),1.);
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
  // Seamless height derivatives and sediment in one reusable texture.
  // Bake the expensive ridged noise once. Mipmaps keep the ground stable
  // when the pilot dives or passes a ridge at high speed.
  let relief;
  function strata(){
    if(relief)return relief;
    const N=512,count=N*N,out=new Uint8Array(count*4);
    const hill=new Float32Array(count),sediment=new Float32Array(count);
    const at=(i,j)=>(i&511)+((j&511)<<9);
    const field=new Float32Array(count);
    for(let i=0;i<count;i++)field[i]=hash(i%N,i>>9);
    function sample(x,z,mask){
      const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j;
      const u=a*a*(3-2*a),v=b*b*(3-2*b);
      const l=(j&mask)*N,r=((j+1)&mask)*N,f=i&mask,g=(i+1)&mask;
      return mix(mix(field[l+f],field[l+g],u),mix(field[r+f],field[r+g],u),v);
    }
    for(let j=0,k=0;j<N;j++)for(let i=0;i<N;i++,k++){
      const u=i/N,v=j/N;
      const a=u+.091*(sample(4*u+1,4*v,3)-.5),b=v+.076*(sample(4*u,4*v+2,3)-.5);
      let n=0,layer=0,power=.43;
      for(let f=8;f<=256;f*=2){
        const q=sample(a*f+f*.283,b*f+f*.584,f-1);
        let crest=1-abs(2*q-1);
        n+=power*crest*crest;
        layer+=power*q;
        power*=.59;
      }
      hill[k]=n*.69+layer*.43+field[k]*.028;
      sediment[k]=layer;
    }
    for(let j=0,k=0;j<N;j++)for(let i=0;i<N;i++,k++){
      const l=hill[at(i-1,j)],r=hill[at(i+1,j)],t=hill[at(i,j-1)],b=hill[at(i,j+1)];
      const cavity=4*hill[k]-l-r-b-t;
      out[4*k]=clamp(128+(l-r)*550,0,255);
      out[4*k+1]=clamp(128+(t-b)*550,0,255);
      out[4*k+2]=clamp(130+(hill[k]-.485)*309+cavity*205,0,255);
      out[4*k+3]=clamp(128+(sediment[k]-.51)*354,0,255);
    }
    relief=out;return relief;
  }
  const landFrag=common+`
    uniform sampler2D relief,atlas;
    varying vec3 world,n,tint;
    varying float material;
    uniform vec3 playerPos;
    uniform mat3 playerAxes;
    vec3 water(vec3 d,float shore,float dist){
      // Separate long swells, wind ripples and shallow reef color. All are
      // world-anchored, so turning the camera does not slide the texture.
      vec2 xz=world.xz,p=xz*.0027;
      vec2 drift=time*vec2(-.013,.006);
      vec4 a=texture2D(relief,p*vec2(.19,.55)+drift*.24);
      vec4 b=texture2D(relief,mat2(.95,-.31,.31,.95)*p*vec2(.54,1.67)-drift);
      vec2 ripple=(a.xy-.5)*.18+(b.xy-.5)*.13;
      ripple.y*=1.42;
      vec3 N=normalize(vec3(ripple.x,1.,ripple.y));
      vec3 r=reflect(d,N);
      float graz=pow(1.-clamp(-dot(d,N),0.,1.),4.);
      float sandbank=fbm(p*1.05);
      float depth=exp(min(0.,shore)*(.007+.002*sandbank));
      float shoal=smoothstep(-.06,.78,depth+.38*(a.a-.5)+.32*(sandbank-.46));
      vec3 deep=mix(vec3(.013,.154,.257),vec3(.011,.337,.466),sandbank);
      vec3 c=mix(deep,vec3(.076,.646,.658),shoal);
      c=mix(c,vec3(.365,.817,.757),smoothstep(.58,1.,depth)*(.62+a.a*.33));
      c=mix(c,mix(vec3(.514,.694,.81),vec3(.818,.618,.52),dusk),graz*.72);
      c+=(a.b+b.b-1.)*vec3(.048,.068,.081)+ripple.y*.16;
      float glare=clamp(dot(sun,r),0.,1.);
      c+=vec3(1.,.814,.496)*(.24*pow(glare,41.)+1.22*pow(glare,284.)+2.25*pow(glare,1700.));
      float surge=a.a*13.+b.b*6.+sin(shore*.177-time*1.36)*3.2;
      float foam=smoothstep(-18.,-5.,shore+surge+12.*(a.b-.5));
      float crest=sin(shore*.243+surge*.41-time*1.46);
      float line=smoothstep(.57,.94,crest)*smoothstep(-83.,-17.,shore);
      c=mix(c,vec3(.913,.984,.956),clamp(foam*(.22+.69*a.b)+line*b.b*.49,0.,1.));
      return mix(c,c*vec3(.78,.72,.83),dusk);
    }
    vec3 stone(vec3 d,float shore,float dist) {
      vec2 xz=world.xz;
      vec2 uv=(xz+vec2(.41,.81)*world.y)*.0019;
      vec4 bed=texture2D(relief,uv*.72,-.92);
      vec4 grit=texture2D(relief,mat2(.74,.673,-.673,.74)*uv*3.43,-1.18);
      vec4 sand=texture2D(relief,uv*13.3,-1.16);
      float sediment=.65*bed.a+.35*grit.a;
      float rock=.47*bed.b+.34*grit.b+.19*sand.b;
      float steep=1.-normalize(n).y;
      float slope=smoothstep(.027,.345,steep+rock*.109);
      float height=world.y+bed.a*13.+grit.a*2.7+rock*3.;
      float band=sin(height*.21+bed.b*.6)*.5+.5;
      float shelf=smoothstep(.78,.978,band)*slope;
      float valley=fbm(xz*.00235);
      float coarse=clamp(.38+.74*(sediment-.43)+.38*(valley-.46),0.,1.);
      vec3 plain=mix(vec3(.618,.465,.32),vec3(.966,.808,.612),coarse);
      vec3 cliff=mix(vec3(.422,.283,.226),vec3(.813,.553,.358),valley*.76+bed.b*.30);
      vec3 c=mix(plain,cliff,clamp(slope+.09-.12*bed.a,0.,1.));
      c=mix(c,vec3(.935,.837,.676),1.-smoothstep(7.,63.,shore+10.*grit.b));
      // Pale alluvial fans, branching dry washes and contrasting outcrops.
      float gully=abs(valley-.505+sediment*.074);
      c=mix(c,vec3(.891,.76,.577),.53*(1.-smoothstep(.009,.046,gully))*(1.-slope));
      c*=1.+(rock-.5)*.96+(grit.b-.47)*.23+.1*shelf-.052*band;
      vec2 grooved=(bed.rg-.5)*.65+(grit.rg-.5)*.58+(sand.rg-.5)*.25;
      grooved*=.44+slope*1.21+.22*sediment;
      vec3 N=normalize(n+vec3(grooved.x,0.,grooved.y));
      vec2 town=(xz+vec2(1590.,2560.))/vec2(2560.,5120.);
      vec4 street=texture2D(atlas,clamp(town,0.,1.));
      vec2 edge=min(town,1.-town);
      float cover=street.a*smoothstep(.001,.036,min(edge.x,edge.y))*smoothstep(18.,56.,shore);
      c=mix(c,street.rgb,cover);
      N=mix(N,normalize(n),cover*.83);
      float light=max(0.,dot(N,sun));
      float sunlit=mix(tint.y,tint.z,dusk);
      float skyLight=mix(.66,1.,smoothstep(.19,.97,normalize(n).y));
      vec3 shadow=mix(vec3(.46,.513,.64),vec3(.41,.377,.57),dusk)*skyLight;
      vec3 direct=mix(vec3(.877,.793,.674),vec3(1.136,.665,.365),dusk);
      c*=shadow+direct*sqrt(light)*sunlit;
      c*=.789+.211*sunlit;
      // Two moving shadow bands with finer broken edges. Sunlit
      // ridgelines keep a warm rim, with a cooler, dusty valley floor.
      float cloudMask=fbm(xz*.00072+vec2(time*.009,time*.003)-sun.xz*.24);
      float shade=smoothstep(.44,.69,cloudMask);
      c*=mix(vec3(1.023,1.012,1.),vec3(.64,.724,.81),shade);
      c+=vec3(.067,.038,.018)*pow(max(0.,dot(N,sun)),3.)*slope*sunlit;
      c+=vec3(.024,.038,.058)*clamp((331.-world.y)*.0036,0.,1.);
      c+=vec3(.117,.13,.171)*(1.-sunlit);
      return c;
    }
    void main(){
      vec3 d=normalize(world-eye);
      float dist=length(world-eye),shore=tint.x;
      vec3 color=shore<0.?water(d,shore,dist):stone(d,shore,dist);
      // Project the jet along the same sun vector on a low pass.
      vec3 delta=world-playerPos;
      if(delta.y> -370.&&delta.y<0.){
        vec3 q=(delta-sun*(delta.y/sun.y))*playerAxes;
        float penumbra=clamp(-delta.y*.023,.72,8.);
        float wing=max(abs(q.x)-6.2,abs(q.z+abs(q.x)*.66-.38)-1.9);
        float fuselage=max(abs(q.x)-1.49,abs(q.z)-8.65);
        float tail=max(abs(q.x)-3.36,abs(q.z+6.29)-1.22);
        color*=1.-.42*(1.-smoothstep(-penumbra,penumbra,min(wing,min(fuselage,tail))))*smoothstep(-370.,-36.,delta.y);
      }
      float mist=smoothstep(510.,4950.,dist);
      mist=mix(mist*mist,mist,.42);
      color=mix(color,haze(d),mist);
      gl_FragColor=vec4(color,1.);
    }
  `;
  // The aircraft casts its own shadow. A small orthographic map in local
  // coordinates keeps the precision independent of distance from the origin.
  const shadeVertex=`
    precision highp float;
    attribute vec3 pos;
    uniform mat3 lightSpace;
    void main(){
      vec3 q=lightSpace*pos;
      gl_Position=vec4(q.xy/11.,-q.z/11.,1.);
    }
  `;
  const shadeFrag=`
    precision highp float;
    void main(){
      float z=gl_FragCoord.z*255.;
      gl_FragColor=vec4(floor(z)/255.,fract(z),0.,1.);
    }
  `;
  const jetFrag=common+`
    varying vec3 world,n,tint,modelPos;
    varying float material;
    uniform float flash,boost,airframe,shadowed,pattern;
    uniform vec3 primaryColor,secondColor,trimColor;
    uniform mat3 lightSpace;
    uniform sampler2D shadowMap;
    float visibility(vec2 uv,float testZ){
      float z=dot(texture2D(shadowMap,uv).rg,vec2(1.,1./255.));
      return smoothstep(testZ-.003,testZ+.001,z);
    }
    float directSun(float angle){
      if(shadowed<.5)return 1.;
      vec3 q=(lightSpace*modelPos)/22.;
      vec2 uv=q.xy+.5;
      float z=.5-q.z-.0014-.00235/max(.08,angle);
      vec2 a=vec2(.00115,.00052);
      return .25*(visibility(uv+a,z)+visibility(uv-a,z)+
                  visibility(uv+vec2(-a.y,a.x),z)+visibility(uv+vec2(a.y,-a.x),z));
    }
    // A locally mapped finish keeps the paint continuous between the
    // rounded fuselage, intakes, wings and tail, including during rolls.
    vec3 lacquer(vec3 p,vec3 base,float detail){
      vec2 uv=vec2(p.x+p.y*.66,p.z+p.y*.49);
      float cam=fbm(uv*vec2(.50,.34)+vec2(.8,3.37+airframe*17.));
      float folds=noise2(uv*vec2(4.,2.)-8.);
      cam+=.032*folds+.042*sin(p.z*2.41+p.x*.88);
      vec3 paint;
      if(pattern>.5) {
        float region=smoothstep(.458,.54,cam);
        paint=mix(primaryColor,secondColor,region);
        float stripe=abs(p.x)+.39*p.z;
        float edge=smoothstep(.25,.27,stripe)*(1.-smoothstep(.56,.59,stripe));
        float fin=smoothstep(2.07,2.15,p.y)*step(p.z,-3.);
        float tips=smoothstep(3.35,3.43,abs(p.x))*(1.-smoothstep(3.64,3.7,abs(p.x)));
        if(pattern>2.5)paint=mix(paint,trimColor,max(fin,max(tips,edge*step(1.38,abs(p.x)))));
        else paint=mix(paint,trimColor,smoothstep(.60,.63,cam));
      }else if(airframe<1.5||airframe>3.5) {
        vec3 sand=vec3(.807,.738,.614);
        vec3 sage=vec3(.526,.573,.497);
        vec3 ochre=vec3(.635,.459,.347);
        paint=mix(ochre,sand,smoothstep(.445,.471,cam));
        paint=mix(paint,sage,smoothstep(.598,.625,cam));
        paint=mix(paint,base,.105);
      }else if(airframe<2.5) {
        paint=mix(vec3(.289,.329,.371),vec3(.421,.475,.508),cam);
        paint=mix(paint,base,.24);
      }else return base;
      vec2 panel=vec2(abs(p.x)*.923+p.y*.36,p.z*.704+p.y*.034);
      if(abs(p.x)>2.14&&p.y<.58)panel.y+=abs(p.x)*.327;
      vec2 edge=abs(fract(panel+.5)-.5);
      vec2 width=vec2(.008,.005);
      vec2 seam=1.-smoothstep(width*.30,width*2.15,edge);
      float joins=max(seam.x,seam.y);
      float rivets=smoothstep(.77,.96,cos(panel.y*74.))*(1.-smoothstep(.01,.028,abs(edge.x-.033)));
      float strips=1.-smoothstep(0.,.07,min(edge.x,edge.y));
      float wear=noise2(uv*vec2(33.,3.));
      float variation=noise2(floor(panel+.5)*7.);
      float grain=noise2(uv*125.);
      paint*=.978+.054*variation;
      paint*=1.+detail*((grain-.5)*.078+(wear-.5)*.056-.047*strips-.11*joins-.085*rivets);
      return paint;
    }
    void main(){
      if(material>3.5) {
        float flicker=.92+.08*sin(time*18.+modelPos.z*2.4);
        gl_FragColor=vec4(tint,clamp(material-4.,0.,1.)*flicker);return;
      }
      vec3 v=normalize(eye-world),N=normalize(n),p=modelPos;
      float dist=length(eye-world),light=max(0.,dot(N,sun));
      float rim=pow(1.-clamp(abs(dot(N,v)),0.,1.),3.);
      vec3 r=reflect(-v,N);
      float glint=max(0.,dot(r,sun));
      float spec=pow(glint,48.);
      float lit=light>0.?directSun(light):0.;
      float detail=1.-smoothstep(40.,105.,dist);
      vec3 skin=tint;
      if(material<-.5&&material>-1.5&&dist<190.)skin=lacquer(p,tint,detail);
      if(material<-1.5)skin*=.94+.064*noise2(vec2(p.x+p.y,p.z)*12.);
      if(airframe<0.&&material<.5&&dist<2100.){
        vec2 q=world.xz+world.y*vec2(.49,1.21);
        float strength=1.-smoothstep(280.,2040.,dist);
        vec2 cell=abs(fract(q*vec2(.121,.093))-.5);
        float join=smoothstep(.464,.50,max(cell.x,cell.y));
        float rough=noise2(q*2.64);
        float seams=noise2(floor(q*vec2(.121,.093))*5.1);
        skin*=1.+strength*((rough-.5)*.115+(seams-.5)*.062-join*.071);
        vec2 strip=abs(world.xz-vec2(102.,865.));
        if(strip.x<14.&&strip.y<481.&&world.y<74.1){
          float rubber=noise2(q*vec2(1.41,.043));
          skin*=1.-.49*rubber*smoothstep(185.,418.,strip.y)*(1.-smoothstep(1.,6.,abs(strip.x-5.)));
        }
      }
      vec3 fill=mix(vec3(.40,.462,.56),vec3(.585,.617,.706),N.y*.5+.5);
      vec3 sunlight=mix(vec3(.746,.682,.559),vec3(.99,.594,.33),dusk);
      vec3 color=skin*(fill+sunlight*sqrt(light)*lit);
      if(airframe>=0.){
        // Soft occlusion beneath the canopy and at the wing roots.
        float rootShade=exp(-abs(abs(p.x)-(airframe<.5?2.04:1.55))*3.2);
        float wing=(1.-smoothstep(.27,.96,abs(p.y-.15)))*(1.-smoothstep(2.,4.6,abs(p.z+1.65)));
        color*=1.-.27*rootShade*wing;
        color+=vec3(.87,.928,1.)*(.085*rim+.23*spec*lit+.06*pow(glint,9.)*lit);
        color+=vec3(.089,.052,.024)*max(0.,-N.y);
        // At close range, bounced skylight picks out the paint and
        // canopy sill even when the nose is backlit.
        float skyFill=(1.-smoothstep(45.,95.,dist))*(.62+.38*max(0.,N.y));
        color+=skin*skyFill*vec3(.17,.178,.193);
        color+=vec3(.255,.199,.131)*skyFill*rim*(.52+.48*lit);
      }
      if(material>.5&&material<1.5) {
        float frameLength=airframe<.5?1.:airframe<1.5?.82:.86;
        vec2 uv=vec2(p.z/frameLength,(p.y-.96)/frameLength);
        float front=length((uv-vec2(3.96,.332))*vec2(3.35,3.89));
        float back=airframe>1.5?5.:length((uv-vec2(1.64,.291))*vec2(3.3,3.89));
        float helmet=1.-smoothstep(.87,1.,min(front,back));
        float visor=1.-smoothstep(.018,.055,abs(uv.y-.356));
        vec3 interior=mix(vec3(.028,.062,.087),vec3(.25,.26,.229),helmet*(1.-.9*visor));
        interior*=.46+.54*smoothstep(.23,.48,uv.y);
        vec3 sky=mix(vec3(.45,.295,.207),vec3(.062,.238,.394),smoothstep(-.05,.12,r.y));
        sky+=vec3(.30,.32,.32)*smoothstep(.492,.78,fbm(r.xz*4.+r.y*3.));
        sky+=vec3(.33,.36,.37)*(1.-smoothstep(.01,.145,abs(r.y)));
        float ref=clamp(.39+.35*rim+.40*N.y,.23,.94);
        color=mix(interior,sky,ref)*(.64+.36*lit)+vec3(1.,.876,.63)*pow(glint,240.)*1.85*lit;
        color+=vec3(.22,.32,.38)*(.12+.47*rim)*pow(abs(sin(r.z*3.3+.3)),59.);
        color+=vec3(.20,.16,.074)*rim;
        // Thin interference tint across the curved canopy and a crisp
        // reflected skyline. Limit it to glass so flat paint stays matte.
        color+=vec3(.085,.043,.008)*pow(1.-max(0.,dot(v,N)),2.);
        color+=vec3(.17,.19,.225)*pow(max(0.,1.-abs(r.y-.013)*23.),4.)*lit;
      } else if(material>1.5&&material<2.5) {
        color=tint*(1.+boost*.465);
        if(airframe>=0.&&p.z< -6.1) {
          vec2 axis=vec2(abs(p.x)-(airframe<.5?1.06:airframe>2.5?.79:0.),p.y+.08);
          float spokes=sin(atan(axis.y,axis.x)*24.);
          float ring=sin(length(axis)*47.-time*3.);
          color*=.87+.066*spokes+.076*ring+boost*.28;
        }
      } else if(material>2.5) {
        color+=vec3(.79,.872,1.)*(.39*spec*lit+.13*max(0.,r.y));
        color+=.023*sin(p.z*56.)+.041*(noise2(p.xz*19.)-.5);
      }
      color+=vec3(1.,.31,.11)*flash;
      if(dist>180.)color=mix(color,haze(-v),smoothstep(180.,4100.,dist)*(airframe<0.?1.:.73));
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
  function hoop(active,precision) {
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
        const bright=active?((n+2)%36<5?[1,1,.94]:n%12===0?[.27,.71,.77]:precision?[1.,.69,.235]:[.25,.89,1]):[.64,.81,.86];
        const color=k===1||k===5?bright:k===7?[.106,.50,.63]:[.045,.18,.25];
        const a=point(n,k),b=point(n+1,k),c=point(n+1,k+1),d=point(n,k+1);
        for(const x of [a,b,c,c,d,a])v.push(...x,...color,2);
      }
    }
    return new Float32Array(v);
  }
  // Small art assets drawn procedurally in both renderers. One static GPU
  // buffer for the entire strip. No tile server or fetched map imagery.
  // A fictional coastal valley. Draw the roads directly on the ground
  // material so the surface underneath the wheels, houses and roads is
  // always the same mesh as the rest of the valley.
  let atlas;
  function coastalMap(site){
    if(atlas?.id===site.id)return atlas;
    const page=document.createElement('canvas'),buildings=[],rand=S.rng(48732);
    page.width=1024;page.height=2048;
    const g=page.getContext('2d');
    g.setTransform(.4,0,0,.4,636,1024);
    function line(points,color,width,broken){
      g.beginPath();g.moveTo(...points[0]);
      for(let n=1;n+1<points.length;n++){
        const a=points[n],b=points[n+1];
        g.quadraticCurveTo(...a,(a[0]+b[0])/2,(a[1]+b[1])/2);
      }
      g.lineTo(...points[points.length-1]);
      g.strokeStyle=color;g.lineWidth=width;g.setLineDash(broken||[]);g.stroke();
    }
    function road(points,w=10){
      line(points,'#baa37dc2',w+7);
      line(points,'#5b5f5fe0',w);
      if(w>=10)line(points,'#f4dab0c7',1.7,[11,12]);
    }
    // Small patches of dark brush follow the low ground.
    for(let i=0;i<195;i++){
      const x=rand()*2270-1370,z=rand()*4650-2360;
      if(site.coast(z)-x<65||site.surface(x,z)>260||abs(x-102)<230&&abs(z-865)<700)continue;
      for(let n=0;n<105;n++) {
        const X=x+rand()*153-75,Z=z+rand()*86-40;
        g.fillStyle=n%3?'#65552f47':'#50593080';
        g.beginPath();g.arc(X,Z,1+rand()*4,0,2*PI);g.fill();
      }
    }
    // Ochre, sage and olive groves. The rows screen out at distance with
    // the mipmapped road texture rather than flickering at each bank.
    function plots(x,z,nx,nz,angle){
      g.save();g.translate(x,z);g.rotate(angle);
      for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
        const a=i*85,b=j*114;
        g.fillStyle=['#988955b8','#c6a160b9','#888549cd','#93904bc4','#626e3cb8'][Math.floor(rand()*5)];
        g.fillRect(a,b,80,108);
        for(let k=0;k<10;k++){
          g.fillStyle=k%3?'#53573064':'#5c5f3059';g.fillRect(a+2+k*8,b+3,3,102);
        }
      }
      g.restore();
    }
    plots(-1120,1260,6,4,-.12);plots(-592,1422,4,5,-.15);plots(-1302,-2194,6,3,.16);
    plots(-179,1667,3,2,-.05);plots(92,1921,3,2,.17);
    const coastRoad=[[-272,-2574],[-334,-2250],[-141,-2045],[-42,-1800],[-11,-1606],
      [-66,-1320],[-328,-912],[-360,-817],[-340,-567],[-226,-252],[-152,-76],[58,64],
      [362,190],[392,450],[390,980],[371,1340],[365,1714],[356,2091],[154,2355],[12,2594]];
    road(coastRoad,14);
    road([[-1220,-1801],[-698,-1904],[-470,-1860],[-121,-2012]]);
    road([[113,99],[-173,294],[-264,532],[-239,1220],[-227,1544],[-258,1978],[352,2088]],11);
    road([[-1520,1660],[-1083,1715],[-816,1701],[-622,1670],[-238,1700]],10);
    road([[-1097,1700],[-1167,1220],[-804,1110],[-403,864],[-255,897]],7);
    road([[396,873],[230,869]],13);
    // Narrow gravel paths through the foothills.
    for(let j=0;j<4;j++){
      const trail=[];
      for(let i=0;i<31;i++){
        const z=-2500+i*162,x=-438-j*324+143*sin(i+2*j)+rand()*164;
        trail.push([x,z]);
      }
      line(trail,'#edd4af8a',6);
    }
    function town(x,z,cols,rows,pitch,dir) {
      const localPoint=(i,j)=>[x+i*pitch+dir*j,z+j*pitch];
      for(let j=0;j<=rows;j++)road([localPoint(0,j),localPoint(cols,j)],j%3===0?9:5);
      for(let i=0;i<=cols;i++)road([localPoint(i,0),localPoint(i,rows)],i%4===0?9:5);
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const [x0,z0]=localPoint(i,j);
        if(rand()<.09)continue;
        for(let n=0;n<4;n++) {
          const x=x0+(n%2?.72:.27)*pitch+rand()*5-2.5;
          const z=z0+(n>1?.73:.27)*pitch+rand()*5-2.5;
          if(site.coast(z)-x<52||site.surface(x,z)<10||rand()<.125)continue;
          const w=4+rand()*4,d=4+rand()*4;
          const base=site.surface(x,z),f=4+rand()*3.2;
          const heights=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([a,b])=>site.surface(x+a,z+b));
          if(max(...heights)-min(...heights)>4.35)continue;
          const top=min(base+f,min(...heights)+8.05);
          if(top<max(...heights)+1.25)continue;
          g.fillStyle='#897e659c';g.fillRect(x-w-3,z-d-3,2*w+6,2*d+6);
          g.fillStyle='#2d2931a7';g.fillRect(x-w+4,z-d-5,w*2,d*2);
          const tone=[0xf6ede1,0xe8d7c1,0xc3c7c7,0xb87053,0xd8b89b,0xeadecf][Math.floor(rand()*6)];
          g.fillStyle='#'+tone.toString(16);g.fillRect(x-w,z-d,w*2,d*2);
          buildings.push({x,z,w,d,base:min(...heights)-1,top,tone});
        }
      }
    }
    town(398,386,6,13,43,-1.65);
    town(372,1082,5,9,48,-1);
    town(-710,-2090,8,5,50,4);
    town(-562,265,5,9,46,3.8);
    town(-878,1824,7,4,51,-2);
    // Graded shoulders, tire marks and service road. Leave the sandy
    // outskirts translucent so the rock surface carries through to the strip.
    g.save();g.translate(S.field.x,S.field.z);
    for(const s of [-1,1]){
      const fall=g.createLinearGradient(0,0,105*s,0);
      fall.addColorStop(0,'#a59177c9');fall.addColorStop(.5,'#af9578a1');fall.addColorStop(1,'#c8aa7c00');
      g.fillStyle=fall;g.fillRect(0,-592,105*s,1184);
      for(let n=0;n<155;n++){
        g.fillStyle=n%2?'#6957411c':'#f0d3a22d';
        g.fillRect((rand()*54+31)*s,rand()*1150-601,1+rand()*3,rand()*67);
      }
    }
    line([[175,-444],[180,413],[187,463],[241,508]],'#615a52a3',9);
    line([[166,-448],[181,-514],[290,-594]],'#a08b72cd',9);
    g.restore();
    g.resetTransform();
    atlas={id:site.id,page,buildings};return atlas;
  }
  let fieldArt;
  function fieldMesh(site) {
    if(fieldArt?.id===site.id)return fieldArt;
    const verts=[],quads=[],p=S.field;
    let drawSoftware=true;
    const v=(x,y,z)=>[p.x+x,p.y+y,p.z+z];
    const rgb=n=>[(n>>16)/255,((n>>8)&255)/255,(n&255)/255];
    function face(a,b,c,d,tint,normal=[0,1,0],lit=false) {
      const color=rgb(tint);
      if(drawSoftware)quads.push({points:[a,b,c,d],color,normal,lit});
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
    pad(110,0,135,849,0x959085,.52);
    pad(56,0,24,1075,0x747477,.66);
    pad(56,0,1.8,1055,0xfac86d,1.03);
    for(const z of [-523,-180,178,523]){
      pad(28,z,66,25,0x757578,.71);
      pad(39,z,35,1.53,0xf6be68,1.05);
      pad(35,z,1.65,21,0xe5b961,1.07);
    }
    pad(0,0,53,1184,0x434950,.94);
    for(const side of [-1,1]){
      pad(side*23,0,1.15,1155,0xd4d4c9,1.27);
      for(let n=-12;n<=12;n++)pad(side*27,n*47,2.6,3.5,0xffdc91,1.54,true);
      for(let n=-3;n<=3;n++)pad(5*n,side*548,3.4,34,0xfaf6e1,1.29);
      for(const k of [-1,1])pad(k*15,side*426,6,42,0xe7e6e0,1.34);
    }
    for(let n=-9;n<=9;n++)pad(0,n*53,2.6,abs(n)===9?12:29,0xf5ecdb,1.4);
    // Painted runway numbers 18 / 36, seen in opposite directions.
    const digits={1:['010','110','010','010','111'],8:['111','101','111','101','111'],
      3:['111','001','111','001','111'],6:['111','100','111','101','111']};
    for(const side of [-1,1]){
      const n=side<0?[3,6]:[1,8];
      for(let j=0;j<2;j++)digits[n[j]].forEach((row,y)=>{
        for(let x=0;x<3;x++)if(row[x]==='1')pad(side*(x-1+(j-.5)*4)*-2.5,side*(498+(y-2)*5),2.54,5.1,0xe8e5d9,1.36);
      });
    }
    for(const z of S.sheds){
      pad(106,z,84,66,0x77756d,.86);
      pad(75,z,50,1.9,0xe9ba62,1.13);
      pad(141,z-6,61,64,0x645f57,.92);
      block(136,0,z,54,10.5,62,0xb4ad96,0xa19680);
      block(108,0,z,2,9.6,49,0x354653,0xffdb84);
      // Raised central ridge, skylights and ribbed sliding hangar doors.
      for(const d of [-1,1]){
        const roof=(x,y)=>v(x,12.95-abs(y)*.071,z+y);
        face(roof(108,0),roof(164,0),roof(164,d*32),roof(108,d*32),d>0?0xcac7b6:0xbabdb7,[0,.998,.071*d]);
        face(roof(108,0),roof(108,d*32),v(108,10.36,z+32*d),v(108,10.36,z),0x9d9d93,[-1,0,0]);
        for(const k of [9,22]){
          const pane=(x,y)=>v(x,13.1-y*.071,z+y*d);
          face(pane(114,k),pane(157,k),pane(157,k+2.7),pane(114,k+2.7),0x7b959a);
        }
      }
      for(let i=-3;i<=3;i++) {
        const q=z+i*6.5;
        face(v(106.81,0,q),v(106.81,8.9,q),v(106.81,8.9,q+.75),v(106.81,0,q+.75),0x668185,[-1,0,0]);
      }
    }
    // Tower, dark glass balcony, beacon and shadow.
    pad(143,-13,23,45,0x706f69,1);
    block(131,0,0,14,28,14,0xe1d5c3);
    block(131,27,0,24,4,24,0xd0c9b2);
    block(131,31,0,21,7,21,0x284654);
    block(131,38,0,24,3,24,0xded6be);
    block(131,41,0,3,3,3,0xff9259);
    // The lightweight renderer samples the roof footprints from the
    // atlas. In WebGL the same footprints carry low three-dimensional
    // structures beneath the nine-unit terrain clearance.
    drawSoftware=false;
    for(const b of coastalMap(site).buildings){
      block(b.x-p.x,b.base-p.y,b.z-p.z,b.w*2,b.top-b.base,b.d*2,0xd0b79f,b.tone);
    }
    fieldArt={id:site.id,vertices:new Float32Array(verts),quads};
    return fieldArt;
  }
  function terrain(site){
    const {side,step,mid}=S.grid,tile=21,tiles=[];
    const verts=new Float32Array(side*side*10),idx=new Uint16Array((side-1)*(side-1)*6);
    const h=new Float32Array(side*side);
    for(let i=0;i<side;i++)for(let j=0;j<side;j++) {
      h[i*side+j]=site.terrainVertex(j-mid,i-mid);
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
      verts.set([x,max(0,h[k]),z,...n,site.id===2?h[k]*1.6:site.coast(z)-x,day,dusk,h[k]],10*k);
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
  function hardware(canvas,gl,site) {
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
      for(const k of ['eye','sun','view','lens','time','dusk','anchor','frame','scale','boost','flash','airframe','pattern','primaryColor','secondColor','trimColor','lightSpace','shadowMap','shadowed','relief','atlas','playerPos','playerAxes']) {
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
    let sky,land,jet,shadow;
    try{
      sky=program(skyVertex,skyFrag);land=program(vertex,landFrag);jet=program(vertex,jetFrag);shadow=program(shadeVertex,shadeFrag);
    }catch(e){free();throw e;}
    const tex=gl.createTexture(),data=new Uint8Array(256*256);
    for(let i=0;i<data.length;i++)data[i]=hash(i%256,i>>8)*255;
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,256,256,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    resources.push(()=>gl.deleteTexture(tex));
    const terrainTex=gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,terrainTex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,512,512,0,gl.RGBA,gl.UNSIGNED_BYTE,strata());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    resources.push(()=>gl.deleteTexture(terrainTex));
    const town=gl.createTexture();
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,town);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,coastalMap(site).page);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    resources.push(()=>gl.deleteTexture(town));
    // A single color texture stores packed depth. This works on WebGL 1
    // without requiring depth textures or floating point framebuffers.
    const fb=gl.createFramebuffer(),map=gl.createTexture(),zbuf=gl.createRenderbuffer();
    const side=512;
    resources.push(()=>{gl.deleteTexture(map);gl.deleteRenderbuffer(zbuf);gl.deleteFramebuffer(fb);});
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,map);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,side,side,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER,zbuf);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,side,side);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,zbuf);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,map,0);
    const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindRenderbuffer(gl.RENDERBUFFER,null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.activeTexture(gl.TEXTURE0);
    let lastSun,lastId,lightSpace=identity;
    function selfShadow(c) {
      const craft=c.items[0];
      if(!complete||!craft||craft.jet.id!==-1&&!craft.hero||canvas.width<315)return null;
      const dir=craft.axes.map(axis=>dot(axis,c.sun));
      if(lastId===craft.id&&dot(dir,lastSun)>.999997)return craft;
      lastId=craft.id;lastSun=dir;
      const r=unit(cross(abs(dir[1])>.95?[1,0,0]:[0,1,0],dir)),t=cross(dir,r);
      lightSpace=[r[0],t[0],dir[0],r[1],t[1],dir[1],r[2],t[2],dir[2]];
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,side,side);
      gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
      const u=shadow(c),id=craft.id;
      gl.uniformMatrix3fv(u.lightSpace,false,lightSpace);
      const d=model(id);
      if(!meshes[id])meshes[id]=buffer(d.vertices);
      bind(meshes[id]);gl.drawArrays(gl.TRIANGLES,0,d.vertices.length/10);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      return craft;
    }
    const quad=buffer(new Float32Array([-1,-1,3,-1,-1,3]));
    const {verts,idx,tiles,radius}=terrain(site),groundBuffer=buffer(verts),indices=buffer(idx,gl.ELEMENT_ARRAY_BUFFER);
    const meshes=[],rings=[],wakes=[],strip=buffer(fieldMesh(site).vertices);
    return {
      kind:'webgl',free,
      draw(c){
        const shaded=selfShadow(c);
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);
        sky(c);gl.bindBuffer(gl.ARRAY_BUFFER,quad);
        gl.enableVertexAttribArray(0);
        for(let i=1;i<4;i++)gl.disableVertexAttribArray(i);
        gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,3);
        gl.enable(gl.DEPTH_TEST);
        const u=land(c);
        gl.uniform1i(u.relief,2);gl.uniform1i(u.atlas,3);
        gl.uniform3fv(u.playerPos,c.player?.p||[0,5000,0]);
        gl.uniformMatrix3fv(u.playerAxes,false,c.player?S.axesOf(c.player).flat():identity);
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
        gl.uniformMatrix3fv(a.lightSpace,false,lightSpace);
        gl.uniform1i(a.shadowMap,1);gl.uniform1f(a.shadowed,0);gl.uniform1f(a.airframe,-1);
        const stripAhead=project(c,[S.field.x,S.field.y,S.field.z]);
        if(stripAhead[2]>-3550&&stripAhead[2]<7400){
          gl.uniform3f(a.anchor,0,0,0);gl.uniform1f(a.scale,1);
          gl.uniform1f(a.flash,0);gl.uniform1f(a.boost,0);
          gl.uniformMatrix3fv(a.frame,false,identity);
          bind(strip);gl.drawArrays(gl.TRIANGLES,0,fieldMesh(site).vertices.length/10);
        }
        if(c.gates.length){
          gl.uniform1f(a.flash,0);gl.uniform1f(a.boost,0);
          for(let n=c.gates.length-1;n>=0;n--){
            const gate=c.gates[n],id=n?1:gate.precision?2:0;
            if(!rings[id]){
              const geom=hoop(!n,gate.precision);
              rings[id]={gpu:buffer(geom),count:geom.length/10};
            }
            bind(rings[id].gpu);
            gl.uniform3fv(a.anchor,gate.p);gl.uniform1f(a.scale,gate.r);
            gl.uniformMatrix3fv(a.frame,false,basis(gate.yaw,0).flat());
            gl.drawArrays(gl.TRIANGLES,0,rings[id].count);
          }
        }
        for(const item of c.items) {
          const id=item.id,d=model(id,item.small),key=id+(item.small?root.WingModels.frames.length:0);
          if(!meshes[key])meshes[key]=buffer(d.vertices);
          bind(meshes[key]);
          gl.uniform3fv(a.anchor,item.p);gl.uniform1f(a.scale,item.scale);
          const paint=root.WingModels.paints[item.paint]||root.WingModels.paints[0];
          gl.uniform1f(a.pattern,item.paint||0);
          if(item.paint){
            if(!paint.rgb)paint.rgb=paint.swatch.map(code=>[1,3,5].map(i=>parseInt(code.slice(i,i+2),16)/255));
            gl.uniform3fv(a.primaryColor,paint.rgb[0]);gl.uniform3fv(a.secondColor,paint.rgb[1]);gl.uniform3fv(a.trimColor,paint.rgb[2]);
          }
          gl.uniform1f(a.airframe,id);gl.uniform1f(a.shadowed,item===shaded?1:0);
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
  function create(canvas,low=false,realtime=false,area=0) {
    const site=S.region(area);
    // Two competing software GL processes can starve even the input queue.
    // For live play respect the browser's own graphics performance check.
    const opts={alpha:false,antialias:true,powerPreference:'high-performance',depth:true,
      failIfMajorPerformanceCaveat:realtime};
    const gl=!low&&canvas.getContext('webgl',opts);
    if(gl)return hardware(canvas,gl,site);
    return software(canvas,site);
  }
  // Canvas mode still uses the actual aircraft geometry. A depth buffer
  // confined to each jet's screen bounds keeps the canopy, wings and tiny
  // insignia in order at every angle, with no per-frame face sorting.
  // Bake the same layered, airframe-local paint effect for the CPU
  // renderer. Only build a texture when the player sees that airframe.
  const finishes=[];
  function livery(id,style=0){
    const key=id+root.WingModels.frames.length*style;
    if(finishes[key])return finishes[key];
    const colors=root.WingModels.paints[style]?.swatch.map(code=>[1,3,5].map(i=>parseInt(code.slice(i,i+2),16)));
    const paint=new Uint8ClampedArray(384*512*3);
    for(let v=0,k=0;v<512;v++)for(let u=0;u<384;u++){
      const x=(u-192)/24,z=(v-256)/24;
      const a=x*.47+.8,b=z*.34+3.37+id*17;
      const cam=noise(a,b)*.64+noise(a*2.1-8,b*2.1)*.25+noise(a*4,b*4-5)*.11+.041*sin(z*2.41+x*.88);
      const tx=abs(x)*.923,tz=z*.704+(abs(x)>2.14?abs(x)*.327:0);
      const seam=min(abs(tx-Math.round(tx)),abs(tz-Math.round(tz)));
      const shade=.96+hash(u,v)*.076-(seam<.018?.102:0);
      const sand=clamp((cam-.417)*27,0,1),sage=clamp((cam-.589)*28,0,1);
      if(style&&colors){
        const accent=style>2?(abs(x)>3.36&&abs(x)<3.68||abs(x)>1.4&&abs(x)+z*.39>.24&&abs(x)+z*.39<.6):cam>.61;
        const color=colors[accent?2:cam>.5?1:0];
        for(let j=0;j<3;j++)paint[k++]=color[j]*shade;
        continue;
      }
      paint[k++]=(id===2?74+cam*34:mix(mix(162,206,sand),134,sage))*shade;
      paint[k++]=(id===2?84+cam*37:mix(mix(117,188,sand),146,sage))*shade;
      paint[k++]=(id===2?95+cam*35:mix(mix(88,157,sand),127,sage))*shade;
    }
    return finishes[key]=paint;
  }
  function aircraftPainter(ctx) {
    const tones=new Float32Array(12);
    const layer=document.createElement('canvas'),art=layer.getContext('2d');
    let pixels,depth,screen=new Float32Array(0);
    function draw(c,item,density) {
      const offset=sub(item.p,c.eye),view=unit(mul(offset,-1));
      const [right,up,front]=c.axes,origin=dot(offset,front);
      // From the seat the wing can be visible even when the center of
      // the airframe is behind the near plane. Clip its vertices below.
      if(origin<=1&&item.jet!==c.player)return;
      const dx=dot(offset,right),dy=dot(offset,up);
      const radius=12*item.scale,k=c.f/max(1,origin);
      const extent=k*radius*1.9;
      if(origin>radius*2&&(abs(dx*k+c.cx-c.w*.5)>c.w*.5+extent||abs(dy*k+c.h*.5-c.cy)>c.h*.5+extent))return;
      const data=model(item.id,item.small).vertices,count=data.length/10;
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
      const paint=item.id!==3&&origin<190?livery(item.id,item.paint):null;
      function tone(k,n,mat,textured){
        const nx=data[k+3],ny=data[k+4],nz=data[k+5];
        const elevation=vertical[0]*nx+vertical[1]*ny+vertical[2]*nz;
        const facing=camera[0]*nx+camera[1]*ny+camera[2]*nz,rim=(1-abs(facing))**4;
        const angle=sun[0]*nx+sun[1]*ny+sun[2]*nz,light=sqrt(max(0,angle));
        const spec=max(0,2*facing*angle-facingSun)**32;
        let gleam=.075*rim+(mat===3?.59:.18)*spec;
        let r=.521+(c.haze?.924:.71)*light+.073*elevation;
        let g=.585+(c.haze?.503:.62)*light+.073*elevation;
        let b=.65+(c.haze?.335:.472)*light+.073*elevation;
        if(mat===1){
          const sky=clamp(.38+1.5*(2*facing*elevation-view[1]),0,1);
          const ref=clamp(.23+.5*rim+.46*elevation,.12,.9);
          r=mix(.026,mix(.82,.15,sky),ref)+spec;
          g=mix(.055,.44,ref)+spec;
          b=mix(.108,mix(.19,.72,sky),ref)+spec*.77;
          gleam=0;
        }else if(mat===2){r=data[k+6]*lit;g=data[k+7]*lit;b=data[k+8]*lit;gleam=0;}
        else if(!textured){r*=data[k+6];g*=data[k+7];b*=data[k+8];}
        if(!textured){r=(r+gleam)*255;g=(g+gleam)*255;b=(b+gleam)*255;}
        tones[n]=r;tones[n+1]=g;tones[n+2]=b;tones[n+3]=gleam*255;
      }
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
        const mat=data[i+9],texture=mat===-1&&paint;
        tone(i,0,mat,texture);
        const smooth=data[i+3]!==data[i+13]||data[i+4]!==data[i+14]||data[i+5]!==data[i+15]||
          data[i+3]!==data[i+23]||data[i+4]!==data[i+24]||data[i+5]!==data[i+25];
        if(smooth){tone(i+10,4,mat,texture);tone(i+20,8,mat,texture);}
        let tx=0,ty=0,ud=0,vd=0,ue=0,ve=0;
        if(texture){
          tx=(data[i]+data[i+1]*.66)*24+192;
          ty=(data[i+2]+data[i+1]*.49)*24+256;
          ud=(data[i+10]+data[i+11]*.66)*24+192-tx;
          vd=(data[i+12]+data[i+11]*.49)*24+256-ty;
          ue=(data[i+20]+data[i+21]*.66)*24+192-tx;
          ve=(data[i+22]+data[i+21]*.49)*24+256-ty;
        }
        for(let y=t;y<=b;y++){
          let u=(l-ax)*du+(y-ay)*su,v=(l-ax)*dv+(y-ay)*sv;
          for(let pos=y*stride+l,end=pos+r-l;pos<=end;pos++,u+=du,v+=dv){
            if(u<0||v<0||u+v>1)continue;
            const d=z+u*(zb-z)+v*(zc-z);
            if(d<=depth[pos])continue;
            depth[pos]=d;
            let R=tones[0],G=tones[1],B=tones[2],shine=tones[3];
            if(smooth||texture){
              const U=u*zb/d,V=v*zc/d;
              if(smooth){
                R+=U*(tones[4]-R)+V*(tones[8]-R);
                G+=U*(tones[5]-G)+V*(tones[9]-G);
                B+=U*(tones[6]-B)+V*(tones[10]-B);
                shine+=U*(tones[7]-shine)+V*(tones[11]-shine);
              }
              if(texture){
                const x=clamp((tx+ud*U+ue*V)|0,0,383),y=clamp((ty+vd*U+ve*V)|0,0,511),q=3*(x+384*y);
                R=R*texture[q]+shine;G=G*texture[q+1]+shine;B=B*texture[q+2]+shine;
              }
            }
            const j=pos*4;
            out[j]=R+flash*255;out[j+1]=G+flash*79;out[j+2]=B+flash*28;out[j+3]=255;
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
  // CPU fallback. Draw into a bounded depth buffer behind the full
  // resolution aircraft and instruments. Every pixel samples a fixed
  // position on the same triangles, even as the camera banks and rolls.
  function groundPainter(ctx,site) {
    const sheet=document.createElement('canvas'),art=sheet.getContext('2d');
    const {page}=coastalMap(site),town=page.getContext('2d').getImageData(0,0,page.width,page.height).data;
    const stone=strata(),{verts,idx,tiles,radius}=terrain(site);
    // Two scratch vertices are sufficient for clipping a triangle against
    // the near plane. Keep per-frame allocations out of the tile pass.
    const count=verts.length/10,screen=new Float32Array((count+2)*3);
    const light=new Float32Array(count+2),shore=new Float32Array(count+2),mark=new Uint32Array(count);
    for(let k=0;k<count;k++)shore[k]=verts[k*10+6];
    let W=0,H=0,frame=0,depth,pixels,shade,beach,lastDusk;
    function land(c) {
      const density=min(1,sqrt((c.menu?294000:164000)/(c.w*c.h)),880/c.w,814/c.h);
      const w=max(2,Math.round(c.w*density)),h=max(2,Math.round(c.h*density));
      if(w!==W||h!==H){
        W=sheet.width=w;H=sheet.height=h;
        depth=new Float32Array(w*h);shade=new Float32Array(w*h);
        beach=new Float32Array(w*h);pixels=art.createImageData(w,h);
      }
      const dusk=c.haze;
      if(lastDusk!==dusk){
        for(let k=0;k<count;k++){
          const i=k*10;
          const sun=max(0,c.sun[0]*verts[i+3]+c.sun[1]*verts[i+4]+c.sun[2]*verts[i+5]);
          const exposed=verts[i+(dusk?8:7)];
          light[k]=(.45+.66*sqrt(sun)*exposed)*(.56+verts[i+4]*.44)*(.89+.11*exposed);
        }
        lastDusk=dusk;
      }
      frame++;depth.fill(0);
      const [r,u,f]=c.axes,[ex,ey,ez]=c.eye,cx=c.cx*density,cy=c.cy*density,focus=c.f*density;
      function vertex(k){
        if(mark[k]===frame)return;
        mark[k]=frame;
        const i=k*10,j=k*3,x=verts[i]-ex,y=verts[i+1]-ey,z=verts[i+2]-ez;
        const d=x*f[0]+y*f[1]+z*f[2],inv=1/max(d,.5);
        screen[j]=cx+focus*(x*r[0]+y*r[1]+z*r[2])*inv;
        screen[j+1]=cy-focus*(x*u[0]+y*u[1]+z*u[2])*inv;
        screen[j+2]=d<.5?d-.5:inv;
      }
      function clip(back,front,k){
        const a=back*3,b=front*3,j=k*3;
        const behind=-screen[a+2],near=1/screen[b+2],t=behind/(near-.5+behind);
        screen[j]=mix(screen[a],cx+(screen[b]-cx)*near*2,t);
        screen[j+1]=mix(screen[a+1],cy+(screen[b+1]-cy)*near*2,t);
        screen[j+2]=2;
        light[k]=mix(light[back],light[front],t);
        shore[k]=mix(shore[back],shore[front],t);
      }
      function cut(a,b,c) {
        if(screen[b*3+2]<=0){
          if(screen[c*3+2]<=0)return;
          clip(a,c,count);clip(b,c,count+1);triangle(count,count+1,c);
        }else if(screen[c*3+2]<=0){
          clip(a,b,count);clip(c,b,count+1);triangle(count,b,count+1);
        }else{
          clip(a,b,count);clip(a,c,count+1);triangle(count,b,c);triangle(count,c,count+1);
        }
      }
      function triangle(i,j,k){
        const a=i*3,b=j*3,l=k*3;
        const ax=screen[a],bx=screen[b],cx=screen[l],ay=screen[a+1],by=screen[b+1],cy=screen[l+1];
        const x0=max(0,Math.ceil(min(ax,bx,cx))),x1=min(w-1,Math.floor(max(ax,bx,cx)));
        if(x0>x1)return;
        const y0=max(0,Math.ceil(min(ay,by,cy))),y1=min(h-1,Math.floor(max(ay,by,cy)));
        if(y0>y1)return;
        const za=screen[a+2],zb=screen[b+2],zc=screen[l+2];
        if(za<=0)return cut(i,j,k);
        if(zb<=0)return cut(j,k,i);
        if(zc<=0)return cut(k,i,j);
        const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
        if(abs(det)<.0001)return;
        const du=(cy-ay)/det,dv=(ay-by)/det,su=(ax-cx)/det,sv=(bx-ax)/det;
        const la=light[i]*za,lb=light[j]*zb-la,lc=light[k]*zc-la;
        const sa=shore[i]*za,sb=shore[j]*zb-sa,sc=shore[k]*zc-sa;
        for(let y=y0;y<=y1;y++){
          let a=(x0-ax)*du+(y-ay)*su,b=(x0-ax)*dv+(y-ay)*sv;
          for(let p=y*w+x0,end=p+x1-x0;p<=end;p++,a+=du,b+=dv) {
            if(a<-.00001||b<-.00001||a+b>1.00001)continue;
            const q=za+a*(zb-za)+b*(zc-za);
            if(q<=depth[p])continue;
            depth[p]=q;shade[p]=la+a*lb+b*lc;beach[p]=sa+a*sb+b*sc;
          }
        }
      }
      const wide=radius*Math.hypot(focus,w*.5),tall=radius*Math.hypot(focus,max(cy,h-cy));
      for(const tile of tiles){
        const d=sub(tile.p,c.eye),z=dot(d,f);
        if(z< -radius||z>4900+radius)continue;
        const x=dot(d,r)*focus,y=-dot(d,u)*focus;
        if(x< -z*cx-wide||x>z*(w-cx)+wide||y< -z*cy-tall||y>z*(h-cy)+tall)continue;
        for(let n=tile.begin;n<tile.end;n+=3){
          const i=idx[n],j=idx[n+1],k=idx[n+2];
          vertex(i);vertex(j);vertex(k);triangle(i,j,k);
        }
      }
      const out=pixels.data,sx=r[0]/focus,sz=r[2]/focus;
      const moving=(c.t*13)|0;
      for(let y=0,k=0;y<h;y++) {
        const dy=(cy-y)/focus;
        let rx=f[0]+dy*u[0]-cx*sx,rz=f[2]+dy*u[2]-cx*sz;
        for(let x=0;x<w;x++,k++,rx+=sx,rz+=sz) {
          const j=4*k,q=depth[k];
          if(q<=1/4900){out[j+3]=0;continue;}
          const z=1/q,wx=ex+z*rx,wz=ez+z*rz;
          const dist=z*sqrt(max(1,rx*rx+rz*rz)),edge=beach[k]*z;
          const a=(((wx*.73)&511)+(((wz*.73)&511)<<9))*4;
          const b=(((wx*2.4)&511)+(((wz*2.4)&511)<<9))*4;
          let red,green,blue;
          if(edge<0){
            const i=(((wx*.52-moving)&511)+(((wz*1.83+moving)&511)<<9))*4;
            const wave=stone[i+2]-128,foam=clamp((edge+19+wave*.098)*.074,0,.85);
            const shoal=clamp(1+edge*.0028+(stone[a+3]-128)*.001,0,1);
            const ray=-f[1]-r[1]*(x-cx)/focus-dy*u[1];
            const glare=1/(1+174*((rx-c.sun[0])**2+(rz-c.sun[2])**2+(ray-c.sun[1]+wave*.0017)**2));
            const glint=wave*.18+glare*170;
            red=15+glint+foam*182+15*shoal;
            green=64+glint+foam*72+105*shoal;
            blue=93+glint+foam*64+91*shoal;
          }else{
            const L=shade[k]*z;
            const grain=(stone[a+2]-124)*.25+(stone[b+2]-127)*.21+(stone[a+3]-127)*.28;
            const rough=(((stone[a]-128)*c.sun[0]+(stone[a+1]-128)*c.sun[2])*.25+grain)*(.83-.43*clamp(dist*.00029,0,1));
            red=211*L+rough;green=165*L+rough*.86;blue=107*L+rough*.65+19;
            const px=(wx*.4+636)|0,py=(wz*.4+1024)|0;
            if(px>=0&&py>=0&&px<1024&&py<2048){
              const p=(px+py*1024)*4;
              const mixin=town[p+3]/255;
              if(mixin){red+=(town[p]*L-red)*mixin;green+=(town[p+1]*L-green)*mixin;blue+=(town[p+2]*L-blue)*mixin;}
            }
          }
          if(dusk){red=red*1.1+7;green=green*.797;blue=blue*.81+9;}
          const mg=clamp((dist-640)/4250,0,1),mist=mg*mg*(3-2*mg);
          const low=clamp(ey/dist*4,0,1);
          out[j]=mix(red,dusk?229:194-53*low,mist);
          out[j+1]=mix(green,dusk?164:209-36*low,mist);
          out[j+2]=mix(blue,dusk?146:224-24*low,mist);
          out[j+3]=min(255,(4900-dist)*.35);
        }
      }
      art.putImageData(pixels,0,0);
      ctx.drawImage(sheet,0,0,c.w,c.h);
    }
    function visible(c,p){
      const x=(p[0]*W/c.w)|0,y=(p[1]*H/c.h)|0;
      return x<0||y<0||x>=W||y>=H||!depth[y*W+x]||p[2]<1/depth[y*W+x]+27;
    }
    return {land,visible};
  }
  function software(canvas,site) {
    const ctx=canvas.getContext('2d',{alpha:false});
    const rgb=c=>'rgb('+c.map(v=>Math.round(clamp(v,0,1)*255)).join(',')+')';
    function airfield(c,q){
      const [a,b,d,e]=q.points.map(v=>project(c,v));
      if(max(a[2],b[2],d[2],e[2])<1)return;
      // A long slab can straddle the near plane through most of a low
      // pass. Clip instead of dropping the whole runway beneath the jet.
      let points=[a,b,d,e];
      if(min(a[2],b[2],d[2],e[2])<1){
        const clipped=[];
        for(let j=0;j<4;j++){
          const i=(j+3)%4,near=points[i][2],far=points[j][2];
          if((near<1)!==(far<1)){
            const v=q.points[i],f=(1-near)/(far-near);
            clipped.push(project(c,add(v,sub(q.points[j],v),f)));
          }
          if(far>=1)clipped.push(points[j]);
        }
        points=clipped;
      }
      if(points.length<3||!points.some(p=>visible(c,p)))return;
      if(!q.paint||q.dusk!==c.haze){
        const strength=q.lit?1:.59+.54*sqrt(max(0,dot(c.sun,q.normal)));
        const light=c.haze?[1.06,.83,.8]:[1,.991,.99];
        q.paint=rgb(q.color.map((v,i)=>v*strength*light[i]));q.dusk=c.haze;
      }
      ctx.fillStyle=q.paint;ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
      for(let j=1;j<points.length;j++)ctx.lineTo(points[j][0],points[j][1]);
      ctx.closePath();ctx.fill();
    }
    const jet=aircraftPainter(ctx);
    const {land,visible}=groundPainter(ctx,site);
    return {
      kind:'canvas',free(){},
      draw(c) {
        ctx.setTransform(canvas.width/c.w,0,0,canvas.height/c.h,0,0);
        skyLayer(ctx,c);
        land(c);
        const z=project(c,[S.field.x,S.field.y,S.field.z])[2];
        if(z>-700&&z<3300)for(const q of fieldMesh(site).quads)airfield(c,q);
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
              ctx.lineWidth*=.62;ctx.strokeStyle=g?'#c8f4f8':n%22<4?'#fcf9e6':gate.precision?'#ffb342':'#50e9ff';ctx.stroke();
            }
            a=b;
          }
        }
        for(const i of c.items.slice().reverse())if(i.hero||i.jet.id===-1||visible(c,project(c,i.p)))jet(c,i,canvas.width/c.w);
      }
    };
  }
  root.WingWorld={create,camera,project,model};
})(window);
