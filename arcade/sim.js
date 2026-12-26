/* SHAHAK · arcade physics. Distances and throttle are tuned for a short game.
   No navigation, geographic or real-world aircraft data is used here.
   Coordinates: x right, y up, z ahead. One fixed step per tick on every device. */
(function (root) {
  'use strict';
  const PI = Math.PI, TAU = 2*PI, STEP = 1/60, ROUND = 90, GOAL = 5;
  const {sin,cos,sqrt,hypot,abs,min,max,atan2,round} = Math;
  const clamp = (v,lo,hi)=>min(hi,max(lo,v));
  const mix = (a,b,t)=>a+(b-a)*t;
  const wrap = a=>atan2(sin(a),cos(a));
  const add = (p,q,k=1)=>[p[0]+q[0]*k,p[1]+q[1]*k,p[2]+q[2]*k];
  const sub = (p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]];
  const mul = (p,k)=>[p[0]*k,p[1]*k,p[2]*k];
  const dot = (a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const length = v=>sqrt(dot(v,v));
  const unit = v=>mul(v,1/(length(v)||1));
  const cross = (a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  function basis(yaw, pitch, bank=0) {
    const s=sin(yaw), c=cos(yaw), a=sin(pitch), b=cos(pitch), k=cos(bank), j=sin(bank);
    return [[c*k+s*a*j,-b*j,-s*k+c*a*j], [c*j-s*a*k,b*k,-s*j-c*a*k], [s*b,a,c*b]];
  }
  function local(p,axes,x,y,z) {
    return add(add(add(p,axes[0],x),axes[1],y),axes[2],z);
  }
  function rng(seed) {
    let state = seed>>>0;
    return function () {
      state = (Math.imul(state,1664525)+1013904223)>>>0;
      return state/4294967296;
    };
  }
  function hash(x,z) {
    let n = Math.imul(x,1588635695)^Math.imul(z,1177668019);
    n = Math.imul(n^n>>>15,0x7feb352d);
    return ((n^n>>>16)>>>0)/4294967296;
  }
  function noise(x,z) {
    const i=Math.floor(x),j=Math.floor(z);
    let a=x-i,b=z-j;
    a=a*a*(3-2*a); b=b*b*(3-2*b);
    return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b);
  }
  const arenas=['מפרץ החולות','קניון הנחושת','איי התכלת'];
  const terrains=[];
  function region(value=0){
    const id=value===1||value===2?value:0;
    if(terrains[id])return terrains[id];
    // A fictional sandstone gulf. Shared by collision, AI and terrain meshes.
    function coast(z) {
      if (id===1) return 6550+sin(z*.002)*450;
      if (id===2) return 625+sin(z*.00138+.3)*144+sin(z*.0041)*110;
      return 450+sin(z*.00144)*520+sin(z*.0036+.4)*175+sin(z*.0085)*62; }
    // A decorative, fictional field in the gulf. Coordinates are in local
    // game units. Keep the same flat surface for drawing and collisions.
    const field={x:102,z:865,y:73};
    const sheds=[-358,-270,-182,178,266,354];
    function ground(x,z) {
      // Inlet, high ravine, island chain. Each region owns its height cache,
      // so switching between a paused mission and a duel cannot move a ridge.
      const apron=max(abs(x-field.x)-236,abs(z-field.z)-675);
      const blend=value=>apron<145?mix(field.y,value,clamp(apron/145,0,1)):value;
      if (id===1) {
        const course=sin(z*.0016)*350+sin(z*.0048)*95;
        const wall=clamp((abs(x-course)-310)/470,0,1);
        const bench=clamp((noise(x*.00095+83,z*.00088)-.34)*3.6,0,1);
        return blend(38+wall*(104+bench*333)+noise(x*.003,z*.003)*62+noise(x*.012,z*.012)*16);
      }
      if (id===2) {
        const main=coast(z)-x;
        const ridge=clamp((x-735)/540,0,1);
        const reef=(noise(x*.00068+83,z*.00069+11)-.515)*1840;
        const beach=max(min(main,1420+x+sin(z*.002)*260),min(reef,max(x-1010,-x-1820)));
        return blend(clamp(beach*.67,-96,145+noise(x*.0017,z*.0018)*130)+ridge*noise(x*.005,z*.005)*12);
      }
      const beach = coast(z)-x;
      if (beach<0) return max(-110,beach*.15);
      const warp=270*noise(x*.0018,z*.0018);
      const ridge=1-abs(noise((x+warp)*.0012,z*.0011)*2-1);
      const wide=noise((x-1304)*.00080,(z+2280)*.00072);
      const g=max(0,wide-.08)*380*(.55+ridge*ridge*.72);
      const shale=noise(x*.003,z*.003)*49+noise(x*.007,z*.007)*26;
      const mesa=clamp((g-103)*.048,0,1)*89;
      const layer=clamp((g-186)*.07,0,1)*64;
      const height=min(beach*.63,(g+mesa+layer+shale)*min(1,beach/510));
      return blend(height);
    }
    // Collision samples the same diagonal and vertex heights as the mesh.
    // Cache vertex samples so nearby planes share the same three lookups.
    const grid=Object.freeze({step:68,side:253,mid:126});
    const heights=new Float32Array(grid.side*grid.side).fill(NaN);
    function terrainVertex(col,row) {
      const {mid,side,step}=grid;
      if(abs(col)>mid||abs(row)>mid)return ground(col*step,row*step);
      const k=(row+mid)*side+col+mid;
      if(Number.isNaN(heights[k]))heights[k]=ground(col*step,row*step);
      return heights[k];
    }
    function surface(x,z){
      const X=x/grid.step,Z=z/grid.step,c=Math.floor(X),r=Math.floor(Z);
      const u=X-c,v=Z-r;
      const b=max(0,terrainVertex(c+1,r)),d=max(0,terrainVertex(c,r+1));
      if(u+v<=1)return (1-u-v)*max(0,terrainVertex(c,r))+u*b+v*d;
      return (u+v-1)*max(0,terrainVertex(c+1,r+1))+(1-u)*d+(1-v)*b;
    }
    function floor(x,z) {
      const dx=x-field.x,dz=z-field.z;
      if(abs(dx-136)<27&&sheds.some(v=>abs(dz-v)<32))return field.y+13;
      if(abs(dx-131)<12&&abs(dz)<12)return field.y+41;
      return surface(x,z);
    }
    return terrains[id]=Object.freeze({id,coast,field,sheds,grid,ground,terrainVertex,surface,floor});
  }
  const {coast,field,sheds,grid,ground,terrainVertex,surface,floor}=region();
  const names = ['KITE','ONYX','LYNX','MICA','ECHO','HAWK','NOVA'];
  const axesOf = jet=>basis(jet.yaw,jet.pitch,jet.bank);
  function jet(id,p,yaw) {
    return {id,name:id<0?'YOU':names[id],p,yaw,pitch:0,bank:0,speed:170,v:[0,0,170],
      health:100,kills:0,respawn:0,boost:false,trail:[],cool:0,safe:0,hit:0};
  }
  // Practice keeps the original rules for existing 24-hour invitations and
  // local records. The hangar selects level 1 for a new single-player game.
  const levels=[
    {name:'אימון',radius:100,limit:110},
    {name:'קרבי',radius:82,limit:78},
    {name:'עילית',radius:66,limit:53}
  ];
  // Absolute headings keep the three loops inside the detailed coast.
  // Mirror, vary the pitch and change each leg for a repeatable seed.
  const courses=[
    [0,0.25,0.67,1.12,1.81,2.5,3.12,3.52,4.22,4.89,5.49,5.07,4.58,4.07,4.59,5.31,6,6.42],
    [0,-0.26,-0.65,-0.31,0.29,0.86,1.54,2.2,2.91,3.63,4.12,4.7,4.13,3.63,4.34,5,5.75,6.34],
    [0,0.24,0.69,1.4,2.13,2.84,3.56,4.29,5.03,5.72,5.38,4.74,5.36,6.02,6.71,7.45,8.14,8.59]
  ];
  function slalom(s) {
    // Alternate a sweeping bend with a tighter slalom. Track the maximum
    // terrain along each leg so no gate or reset can be hidden in a ridge.
    const {rand,level}=s,hard=level===2;
    const mirror=rand()<.5?-1:1,phase=rand()*5;
    const bends=courses[Math.floor(rand()*courses.length)];
    let heading=0,p=add(s.u.p,[0,0,420]);
    for(let i=0;i<bends.length;i++) {
      const precision=i%5===4||i===bends.length-1;
      const r=levels[level].radius-(precision?9:0)-Math.floor(i*.38);
      if(!i){s.gates.push({p,yaw:heading,r,precision});continue;}
      const a=s.gates[i-1];
      heading=wrap(mirror*(bends[i]+(rand()-.5)*(hard?.26:.15)));
      const step=490+rand()*112;
      p=add(a.p,basis(heading,0)[2],step);
      let bottom=0;
      for(let k=0;k<=6;k++){
        const v=add(a.p,sub(p,a.p),k/6);
        bottom=max(bottom,s.land.floor(v[0],v[2]));
      }
      const desired=455+180*sin(i*1.14+phase)+80*sin(i*.58);
      const safe=bottom+(hard?102:138);
      a.p[1]=max(a.p[1],safe);
      p[1]=max(safe,clamp(desired,a.p[1]-157,a.p[1]+157));
      s.gates.push({p,yaw:heading,r,precision});
    }
    // Smooth the rare high ridge on the next leg in both directions.
    for(let i=s.gates.length-1;i>0;i--)s.gates[i-1].p[1]=max(s.gates[i-1].p[1],s.gates[i].p[1]-172);
    s.goal=s.gates.length;s.limit=levels[level].limit;
  }
  // Game balance only. The selectable loadout trades boost endurance,
  // magazine capacity and missiles against the same six equipment points.
  const specs=[
    {pace:1.035,turn:.946,accel:.98,tank:1.10,title:'טווח וסיבולת'},
    {pace:.98,turn:1.085,accel:1.04,tank:.90,title:'פניות הדוקות'},
    {pace:1,turn:1.01,accel:1.15,tank:.91,title:'האצה חזקה'},
    {pace:1,turn:1,accel:1,tank:1,title:'תקני'},
    {pace:.91,turn:1.13,accel:1.08,tank:1,title:'זריזות במהירות נמוכה'},
    {pace:1.10,turn:.935,accel:1.06,tank:.92,title:'מהירות מרבית'},
    {pace:1.06,turn:.89,accel:.945,tank:1.23,title:'שהייה ממושכת'},
    {pace:.96,turn:1.065,accel:1.12,tank:.94,title:'שינויי כיוון'}
  ];
  const formations=['חץ','שורה','טור','חופשי'];
  const missions=[
    {name:'אור ראשון',chapter:'01',area:0,kind:'circuit',level:0,goal:6,limit:38,seed:12528,
      text:'חצו שישה שערים מעל המפרץ לפני שהזמן נגמר.'},
    {name:'מעבר צר',chapter:'02',area:1,kind:'dogfight',level:0,goal:2,limit:125,seed:41326,
      text:'מצאו את היריב בין המצוקים ונצחו בדו־קרב של שתי הפלות.'},
    {name:'כנפיים כחולות',chapter:'03',area:2,kind:'team',level:1,goal:5,limit:165,seed:7271,
      text:'הובילו את השלישייה לחמש הפלות לפני המבנה היריב. אפשר לשנות מבנה במפה.'},
    {name:'קו הרכס',chapter:'04',area:1,kind:'circuit',level:1,goal:12,limit:56,seed:93217,precision:3,
      text:'עברו ב־12 שערים לאורך הקניון. דרושות שלוש פגיעות במרכז.'},
    {name:'בלי רשת',chapter:'05',area:0,kind:'quick',level:1,goal:3,limit:125,seed:62211,lives:2,
      text:'הפילו שלושה יריבים במפרץ. לרשותכם שני מטוסים בלבד.'},
    {name:'השמיים האחרונים',chapter:'06',area:2,kind:'team',level:2,goal:8,limit:210,seed:50375,personal:2,
      text:'נצחו עם המבנה בשמונה הפלות. לפחות שתיים מהן צריכות להיות שלכם.'},
    {name:'מים רדודים',chapter:'07',area:0,kind:'circuit',level:1,goal:13,limit:58,seed:75219,chain:3,
      text:'טוסו לאורך החוף ועברו במרכז שלושה שערים ברצף.'},
    {name:'קרוב למים',chapter:'08',area:0,kind:'dogfight',level:1,goal:3,limit:164,seed:62195,guns:true,
      text:'נצחו בדו־קרב מעל המים. שלוש הפלות, תותחים בלבד.'},
    {name:'קו המים',chapter:'09',area:0,kind:'flag',level:0,goal:3,limit:325,seed:90172,size:2,deliver:1,
      text:'שניים מול שניים. החזירו שלושה דגלים לבסיס, לפחות אחד בעצמכם.'},
    {name:'גל שני',chapter:'10',area:0,kind:'quick',level:1,goal:5,limit:205,seed:7231,
      text:'היו הראשונים להשיג חמש הפלות. כל רצף הצלחות מקשה על הקרב.'},
    {name:'נתיב נקי',chapter:'11',area:0,kind:'circuit',level:1,goal:12,limit:51,seed:25515,clean:true,
      text:'עברו בכל 12 השערים בלי להחמיץ אף שער ובלי להתרסק.'},
    {name:'מגן המפרץ',chapter:'12',area:0,kind:'team',level:1,goal:9,limit:233,seed:94103,personal:3,
      text:'הובילו את השלישייה לתשע הפלות מעל המפרץ. הפילו שלושה יריבים בעצמכם.'},
    {name:'קירות נחושת',chapter:'13',area:1,kind:'dogfight',level:2,goal:3,limit:162,seed:36781,lives:3,
      text:'נצחו בדו־קרב של שלוש הפלות לפני שתאבדו שלושה מטוסים.'},
    {name:'מחט בסלע',chapter:'14',area:1,kind:'circuit',level:2,goal:14,limit:53,seed:85837,precision:6,
      text:'חצו 14 שערים צרים בקניון. עברו במרכז שישה מהם לפחות.'},
    {name:'מאחורי הרכס',chapter:'15',area:1,kind:'flag',level:1,goal:3,limit:325,seed:76324,size:3,deliver:1,
      text:'שלושה מול שלושה במצוקים. נצחו בשלוש לכידות והביאו לפחות דגל אחד בעצמכם.'},
    {name:'הד חוזר',chapter:'16',area:1,kind:'quick',level:1,goal:5,limit:212,seed:33071,guns:true,
      text:'הגיעו לחמש הפלות ראשונים. אין טילים בקניון הפעם.'},
    {name:'פנייה חדה',chapter:'17',area:1,kind:'circuit',level:2,goal:16,limit:61,seed:38723,chain:4,
      text:'צלחו את הפניות הצפופות ועברו במרכז ארבעה שערים ברצף.'},
    {name:'שלישייה צפופה',chapter:'18',area:1,kind:'team',level:2,goal:10,limit:259,seed:76429,personal:3,lives:4,
      text:'ארבעה מטוסים לרשותכם. נדרשות עשר הפלות לקבוצה, מתוכן שלוש שלכם.'},
    {name:'דילוג איים',chapter:'19',area:2,kind:'circuit',level:1,goal:18,limit:71,seed:57260,clean:true,
      text:'חצו את שרשרת האיים דרך 18 שערים בלי החמצה או התרסקות.'},
    {name:'מרוץ הדגל',chapter:'20',area:2,kind:'flag',level:1,goal:3,limit:365,seed:60218,size:4,deliver:1,
      text:'ארבעה מול ארבעה. הביאו שלושה דגלים הביתה, לפחות אחד בעצמכם.'},
    {name:'דו־קרב בתכלת',chapter:'21',area:2,kind:'dogfight',level:2,goal:4,limit:215,seed:62861,guns:true,
      text:'הפילו את היריב ארבע פעמים לפני שיפיל אתכם ארבע פעמים. תותחים בלבד.'},
    {name:'רוח צד',chapter:'22',area:2,kind:'quick',level:1,goal:7,limit:272,seed:64300,lives:4,
      text:'היו הראשונים להגיע לשבע הפלות לפני שייגמרו ארבעת המטוסים שלכם.'},
    {name:'מרכז המטרה',chapter:'23',area:2,kind:'circuit',level:2,goal:18,limit:67,seed:78051,precision:9,
      text:'עברו בכל השערים מעל האיים. נדרשות תשע פגיעות במרכז.'},
    {name:'מעבר פתוח',chapter:'24',area:2,kind:'team',level:2,goal:11,limit:287,seed:50231,personal:4,guns:true,
      text:'תותחים בלבד. הגיעו ל־11 הפלות לפני היריבים, לפחות ארבע מהן שלכם.'},
    {name:'צללים ארוכים',chapter:'25',area:0,kind:'quick',level:2,goal:6,limit:235,seed:19671,dusk:true,
      text:'טוסו מעל המפרץ בשקיעה והיו הראשונים לשש הפלות.'},
    {name:'זהב באופק',chapter:'26',area:1,kind:'circuit',level:2,goal:16,limit:59,seed:36530,dusk:true,clean:true,
      text:'חצו 16 שערים בקניון בשקיעה בלי להחמיץ ובלי להתרסק.'},
    {name:'שומרי האיים',chapter:'27',area:2,kind:'flag',level:1,goal:3,limit:334,seed:92522,size:2,deliver:2,dusk:true,
      text:'הצמד הראשון שמביא שלושה דגלים מנצח. הביאו לפחות שניים בעצמכם.'},
    {name:'אחרי השקיעה',chapter:'28',area:1,kind:'team',level:2,goal:12,limit:301,seed:60172,personal:5,dusk:true,
      text:'הובילו את השלישייה ל־12 הפלות. השיגו חמש הפלות בעצמכם.'},
    {name:'אחד על אחד',chapter:'29',area:0,kind:'dogfight',level:2,goal:5,limit:246,seed:57213,lives:3,dusk:true,
      text:'נצחו בדו־קרב של חמש הפלות. לרשותכם שלושה מטוסים בלבד.'},
    {name:'הבזק אחרון',chapter:'30',area:2,kind:'circuit',level:2,goal:18,limit:66,seed:80512,chain:5,dusk:true,
      text:'סיימו את המסלול המלא עם חמש פגיעות רצופות במרכז.'},
    {name:'חוד החנית',chapter:'31',area:1,kind:'flag',level:2,goal:3,limit:400,seed:71853,size:3,deliver:1,
      text:'שלושה מול שלושה בקניון. הביאו לפחות דגל אחד מתוך השלושה לניצחון.'},
    {name:'מעגל האש',chapter:'32',area:2,kind:'quick',level:2,goal:8,limit:301,seed:84261,guns:true,
      text:'תותחים בלבד. השיגו שמונה הפלות לפני כל שאר הטייסים.'},
    {name:'כחוט השערה',chapter:'33',area:0,kind:'circuit',level:2,goal:18,limit:64,seed:20807,clean:true,precision:10,
      text:'עברו ב־18 שערים ללא החמצה או התרסקות. פגעו במרכז עשרה מהם.'},
    {name:'זוג אחרון',chapter:'34',area:1,kind:'dogfight',level:2,goal:5,limit:269,seed:88121,guns:true,lives:3,
      text:'השיגו חמש הפלות בתותחים בלבד לפני שתאבדו שלושה מטוסים.'},
    {name:'שמיים אדומים',chapter:'35',area:0,kind:'team',level:2,goal:15,limit:362,seed:49125,personal:6,dusk:true,
      text:'הובילו את המבנה ל־15 הפלות בשקיעה. לפחות שש מהן צריכות להיות שלכם.'},
    {name:'כנפי שחק',chapter:'36',area:2,kind:'flag',level:2,goal:3,limit:450,seed:36431,size:4,deliver:2,dusk:true,
      text:'ארבעה מול ארבעה מעל האיים. נצחו בשלוש לכידות והביאו שני דגלים בעצמכם.'}
  ];
  // Capture zones are finite cylinders in the fictional flight space. A
  // pickup is never a point. Only crossing back into home territory scores.
  const FLAG_RADIUS=245,FLAG_HEIGHT=245;
  function flagHomes(area){
    const a=[.33,-.11,.81][area]||.33;
    return [0,1].map(t=>{
      const x=sin(a+t*PI)*1860,z=cos(a+t*PI)*1860;
      return {p:[x,Math.max(735,region(area).floor(x,z)+245),z],carrier:null,unlock:0};
    });
  }
  const insideBase=(p,h)=>hypot(p[0]-h.p[0],p[2]-h.p[2])<=FLAG_RADIUS&&abs(p[1]-h.p[1])<=FLAG_HEIGHT;
  function flagsStep(homes,planes,points,tick,report){
    for(let team=0;team<2;team++){
      const flag=homes[team];
      if(flag.carrier!=null){
        const j=planes.find(v=>v.id===flag.carrier);
        const dropped=!j||j.respawn||j.health<=0||j.away;
        if(dropped||insideBase(j.p,homes[1-team])){
          const id=flag.carrier;
          flag.carrier=null;flag.unlock=tick+(dropped?90:155);
          if(!dropped){points[1-team]++;j.captures=(j.captures||0)+1;}
          report(dropped?'returned':'captured',id,team);
        }
        continue;
      }
      if(flag.unlock>tick)continue;
      let pick=null,best=Infinity;
      for(const j of planes){
        if(j.team===team||j.respawn||j.safe||j.health<=0||j.away||!insideBase(j.p,flag))continue;
        const dist=length(sub(j.p,flag.p));
        if(dist<best){pick=j;best=dist;}
      }
      if(pick){flag.carrier=pick.id;report('stolen',pick.id,team);}
    }
  }
  function flagTarget(s){
    const [home,enemy]=s.flags;
    if(enemy.carrier===s.u.id)return {p:home.p,order:'home',team:0};
    const thief=s.actors.find(j=>j.id===home.carrier);
    if(thief)return {p:thief.p,order:'recover',team:1};
    const ally=s.actors.find(j=>j.id===enemy.carrier);
    if(ally)return {p:ally.p,order:'escort',team:0};
    return {p:enemy.p,order:'steal',team:1};
  }
  function flagSpawn(s,j){
    const home=s.flags[j.team],slot=j.slot,axis=atan2(-home.p[0],-home.p[2]);
    const p=local(home.p,basis(axis,0),0,0,95),yaw=axis+.094;
    const formation=j.team?0:s.formation;
    return {p:slot?formationPoint({u:{p,yaw},formation,land:s.land},slot-1):p,yaw};
  }
  function flagOrder(s,j){
    const own=s.flags[j.team],goal=s.flags[1-j.team];
    const thief=s.actors.find(a=>a.id===own.carrier);
    const carry=s.actors.find(a=>a.id===goal.carrier);
    // Two attackers take different paths. A carrier breaks wide on its
    // return leg instead of flying straight back into a wall of defenders.
    const side=j.slot%2?-1:1,axis=atan2(goal.p[0],goal.p[2]);
    function run(to,returning){
      const left=length(sub(j.p,to.p)),span=returning?920:620;
      const bend=clamp((left-580)/2300,0,1)*side;
      const lane=local(to.p,basis(axis,0),span*bend,abs(bend)*(returning?335:195),0);
      lane[1]+=clamp(left/900,0,1)*sin(s.time*1.12+j.phase)*110;
      return lane;
    }
    if(carry===j)return run(own,true);
    if(thief&&(j.slot===s.size-1||carry&&j.slot===2))return add(thief.p,thief.v,.45);
    if(carry&&j.slot<2)return local(carry.p,basis(carry.yaw,0),side*220,35,170);
    if(j.slot>=2){
      const a=s.time*.32+j.slot*PI;
      return add(own.p,[cos(a)*630,67*sin(a*2),sin(a)*630]);
    }
    return run(goal,false);
  }
  function flagScore(s){
    flagsStep(s.flags,s.actors,s.points,s.tick,(type,id,team)=>{
      const ours=team===1;
      notify(s,type,ours,type==='returned'?!ours:ours);
      event(s,type,{id,ours});
      if(id===s.u.id)s.score+=type==='captured'?1200:type==='stolen'?180:0;
    });
    if(max(...s.points)>=s.goal&&s.points[0]!==s.points[1]){
      finish(s,s.points[0]<s.points[1]?'defeat':(s.u.captures||0)<(s.mission?.deliver||0)?'personal':'victory');
    }
  }
  // Every missile has its own repeating needle and stationary safe arc.
  // Tick-based phase is also used by the authoritative multiplayer room.
  function timing(seed,key,born,tick,network=false){
    const duration=network?39:18;
    const t=max(0,tick-born)/duration;
    const center=.195+.61*((hash(seed,193)+key*.61803398875)%1);
    const needle=1-abs(t%2-1),half=network ? .133 : .102;
    return {key,center,needle,half,ok:abs(needle-center)<=half,tick};
  }
  function timeScale(s){
    if(!s.warning?.dial||s.u.respawn||s.ended||!s.u.flareCount||s.u.flareWait>.05)return 1;
    return s.warning.eta==null||s.warning.eta>2.35 ? .65 : .42;
  }
  // Both readouts show time left to act, even when the solo simulation
  // slows down again inside the last 2.35 seconds of flight.
  function impactTime(s,solo){
    const eta=s.warning?.eta;
    if(!solo||eta==null||timeScale(s)===1)return eta;
    return min(2.35,eta)/.42+max(0,eta-2.35)/.65;
  }
  function kit(value){
    return Array.isArray(value)&&value.length===3&&value.every(n=>Number.isInteger(n)&&n>=0&&n<=4)&&
      value[0]+value[1]+value[2]<=6?[...value]:[2,2,2];
  }
  function fit(plane,points) {
    const spec=specs[Number.isInteger(plane)&&specs[plane]?plane:3];
    const [m,f,g]=kit(points);
    const fuel=Math.round((12+f*6)*spec.tank);
    return {...spec,missiles:2+m,ammo:180+g*60,fuel,
      pace:spec.pace*(1-(f-2)*.009),turn:spec.turn*(1-(m-2)*.011)};
  }
  function replenish(j) {
    if(!j.fit)return;
    j.ammo=j.fit.ammo;j.missiles=j.fit.missiles;j.fuel=j.fit.fuel;j.gas=1;
  }
  function hostile(a,b){return a!==b&&(a.team==null||a.team!==b.team);}
  function formationPoint(s,id){
    const u=s.u,sign=id%2?-1:1,row=1+Math.floor(id/2);
    const [x,z]=[[118*sign*row,-113*row],[182*sign*row,-20],[0,-155*(id+1)],[265*sign*row,-80*row]][s.formation];
    const p=local(u.p,basis(u.yaw,0),x,(id?18:-16),z);
    p[1]=max(p[1],s.land.floor(p[0],p[2])+170);return p;
  }
  function prepare(s,opts){
    const {rand,u}=s;
    u.plane=Number.isInteger(opts.plane)&&specs[opts.plane]?opts.plane:0;
    u.paint=opts.paint||0;u.fit=fit(u.plane,opts.kit);replenish(u);
    s.formation=Number.isInteger(opts.formation)&&formations[opts.formation]?opts.formation:0;
    if(s.mode==='circuit')return;
    // Different merge angles, altitude separation and lateral offsets on
    // every seed. No scripted target, spawn hit or straight lock on entry.
    const angle=rand()*TAU;
    const spawn=(j,a,r,h,offset)=>{
      j.p=[sin(a)*r,h,cos(a)*r];
      j.yaw=wrap(a+PI+offset);j.v=mul(axesOf(j)[2],j.speed);
    };
    spawn(u,angle,1560+rand()*400,830+rand()*195,(rand()<.5?-1:1)*(.39+rand()*.17));
    const squad=s.format==='team'||s.format==='flag';
    if(squad){u.team=0;s.points=[0,0];s.friends=s.enemies.slice(0,s.size-1);}
    if(s.format==='flag'){
      s.flags=flagHomes(s.area);u.slot=0;Object.assign(u,flagSpawn(s,u));u.v=mul(axesOf(u)[2],u.speed);
    }
    const shift=rand()<.5?1:-1;
    for(const [id,j] of s.enemies.entries()){
      j.plane=[1,0,4,5,6,7,2][(id+(s.seed>>>0)%7)%7];
      j.paint=(id+(s.seed>>>2))%5;
      j.persona=id%2?1:-1;j.wary=0;j.counter=3+rand()*4;
      j.cool=2+rand()*1.25;j.launch=4.2+rand()*4;
      if(squad)j.team=id<s.size-1?0:1;
      if(s.flags){
        j.slot=(id+1)%s.size;Object.assign(j,flagSpawn(s,j));j.v=mul(axesOf(j)[2],j.speed);
      }else if(squad&&id<s.size-1){
        j.p=formationPoint(s,id);j.yaw=u.yaw;j.v=u.v.slice();j.speed=u.speed;
        j.plane=id?1:0;j.paint=u.paint;
      }else if(squad){
        const anchor=angle+PI+shift*.25,port=id-3;
        spawn(j,anchor+port*.116,1780+abs(port)*150,832+port*50,-shift*.25);
      }else if(s.format==='dogfight'){
        spawn(j,angle+PI+shift*(.60+rand()*.42),1150+rand()*470,780+rand()*440,-shift*.11);
      }else{
        const a=angle+shift*((id+1)*TAU/6+(rand()-.5)*.26);
        spawn(j,a,1480+rand()*820,780+rand()*500,(rand()-.5)*1.14);
        const rel=sub(j.p,u.p);
        if(dot(unit(rel),axesOf(u)[2])>.925){
          const side=axesOf(u)[0],sideways=dot(rel,side);
          j.p=add(j.p,side,(sideways<0?-1:1)*(.47*length(rel)-abs(sideways)));
        }
      }
    }
    s.near=u.p[1]-s.land.floor(u.p[0],u.p[2]);
  }
  function pressure(s){
    if(s.format!=='quick'||s.u.respawn)return;
    s.lifeTicks++;
    const stage=s.streak>=7||s.lifeTicks>=4320?3:s.streak>=4||s.lifeTicks>=2640?2:s.streak>=2||s.lifeTicks>=1320?1:0;
    if(stage>s.pressure){
      s.pressure=stage;notify(s,'harder',stage+1,false);event(s,'intense',stage);
    }
  }
  function starTime(m){return Math.floor(m.limit*(m.kind==='circuit'&&Number(m.chapter)>6 ? .82 : .68));}
  function stars(s){
    if(!s.mission||!s.ended||!s.win)return 0;
    const precise=s.mode==='circuit'?!s.missed:s.dead===0;
    return 1+Number(precise)+Number(s.time<=starTime(s.mission));
  }
  function start(seed=1,mode='combat',difficulty=0,format='timed',opts={}) {
    const mission=Number.isInteger(opts.mission)?missions[opts.mission]:null;
    if(mission){
      seed=mission.seed;mode=mission.kind==='circuit'?'circuit':'combat';
      format=mission.kind;difficulty=mission.level;
    }
    const land=region(mission?mission.area:opts.area);
    const rand=rng(seed);
    const u=jet(-1,[-310,640,-1320],0);
    Object.assign(u,{commanded:false,heat:0,cooling:false,gas:1,ammo:300,missiles:4,flareCount:5,flareWait:0,
      lock:0,locked:null,missileWait:0,reload:0,support:0,shield:0,turn:0,climb:0,spin:0,rollWait:0,rollRate:0});
    const level=difficulty===2?2:difficulty===1?1:0;
    const race=mode==='combat'&&(format==='quick'||format==='dogfight'||format==='team'||format==='flag');
    const s = {seed,mode,level,land,area:land.id,pressure:0,lifeTicks:0,mission,formation:0,format:race?format:mode==='circuit'?'circuit':'timed',rand,u,time:0,tick:0,
      limit:race?0:ROUND,goal:race?(format==='dogfight'?3:10):GOAL,incoming:[],score:0,streak:0,dead:0,
      shots:0,hits:0,missilesFired:0,dodges:0,combo:0,ended:false,win:false,reason:'',
      enemies:[],rockets:[],traces:[],bursts:[],flares:[],alerts:[],events:[],
      rumble:0,hitMark:0,warning:null,threatIn:11,near:0,elapsed:0,auto:false,
      gates:[],gate:0,passed:0,boostTime:0,missed:0,recovering:false,
      chain:0,bestChain:0,perfect:0,repeatGate:false,splits:[],shotsInAir:[],blocks:0};
    s.size=format==='flag'?clamp(mission?.size||([2,3,4].includes(opts.size)?opts.size:3),2,4):3;
    s.serial=0;
    if(format==='flag')s.goal=3;
    u.gunHeat=0;u.jammed=false;
    if(mode==='circuit'&&level)slalom(s);
    else if(mode==='circuit') {
      // An unbroken route with gradual changes in elevation and direction.
      let p=[-310,640,-880], heading=0;
      const bend=.50+rand()*.09,altitude=rand()*2.6;
      for(let i=0;i<18;i++) {
        s.gates.push({p:p.slice(),yaw:heading,r:100});
        heading=sin(.58*i)*bend+i*.41;
        p=add(p,basis(heading,0)[2],565);
        p[1]=max(s.land.surface(p[0],p[2])+180,605+sin(i*.8+altitude)*119);
      }
      s.goal=s.gates.length;s.limit=110;
    } else {
      const entry=[[12,3,625,.05],[1150,260,1740,1.12],[-1340,-120,1590,-.97],
        [2040,580,-520,-.9],[-1170,275,-1850,1.1]];
      if(s.format==='dogfight')entry.length=1;
      if(s.format==='flag'){
        while(entry.length<s.size*2-1)entry.push([50,0,-720,PI]);
        entry.length=s.size*2-1;
      }
      entry.forEach((d,id)=>{
        const offset=id?[720*(rand()-.5),215*(rand()-.5),600*(rand()-.5)]:[0,0,0];
        const bot=jet(id,add(add(u.p,d),offset),d[3]+(rand()-.5)*(id?.67:.09));
        bot.phase=TAU*rand();
        bot.speed=id===0?160:168+rand()*40; bot.cool=4+rand()*3;
        bot.pursuit=0;bot.launch=6+rand()*6;bot.evasion=0;bot.cooldown=0;
        if(level){
          if(!id){
            const sign=rand()>.5?1:-1;
            bot.p=add(u.p,[sign*(52+rand()*35),(rand()-.5)*75,750+rand()*140]);
            bot.yaw=sign*(.07+rand()*.13);bot.speed=198;
          }
          bot.v=mul(axesOf(bot)[2],bot.speed);
          bot.counter=(!id?7:level===2||id%2===0?0:8);
          bot.launch=3+rand()*5;bot.cool=2.5+rand()*2;
          bot.persona=(id%2?1:-1);bot.wary=0;
          s.threatIn=level===2?4:6;
        }
        if(s.format==='dogfight'){
          bot.p=add(u.p,[rand()<.5?340:-340,100,1910]);
          bot.yaw=PI+(rand()-.5)*.6;bot.v=mul(axesOf(bot)[2],bot.speed);
        }
        s.enemies.push(bot);
      });
    }
    s.actors=[u,...s.enemies];
    if(race||mission||opts.solo)prepare(s,opts);
    if(mission){
      s.limit=mission.limit;s.goal=mission.goal;
      if(mission.guns){u.fit.missiles=0;u.missiles=0;}
      if(s.mode==='circuit')s.gates.length=s.goal;
    }
    return s;
  }
  function event(s,type,data) { s.events.push({type,data}); }
  function notify(s,key,arg,good=true) {
    s.alerts.unshift({key,arg,good,life:1.95});
    if (s.alerts.length>3) s.alerts.pop();
  }
  function burst(s,p,size,kind='fire',motion=null) {
    s.bursts.push({p:p.slice(),size,kind,life:1,motion});
    if (s.bursts.length>38) s.bursts.shift();
  }
  function finish(s,reason) {
    if(s.ended)return;
    s.ended=true; s.reason=reason;
    s.win=reason==='victory'||reason==='finish';
    if(s.win) s.score+=round(max(0,s.limit-s.time)*6)+s.u.health*2;
    s.score=max(0,round(s.score));event(s,'end',s.win);
  }
  function down(s,target,attacker,method) {
    if(target.respawn || s.ended) return;
    if(target===s.u)s.lastLoss={tick:s.tick,attacker:attacker?.id,method};
    burst(s,target.p,50,'fire',target.v.slice());
    target.health=0;target.respawn=target===s.u?2.1:4.6;
    target.trail=[]; event(s,'boom',target===s.u);
    if(attacker && attacker!==target) {
      attacker.kills++;
      if(attacker===s.u) {
        s.streak++; s.combo=min(4,s.combo+1);
        const bonus=500+60*(s.combo-1)+(method==='gun'?80:0);
        s.score+=bonus; s.boostTime=10;
        notify(s,'kill',bonus);s.confirmed={at:s.time,name:target.name,method,bonus};event(s,'kill');
        if(s.streak===2||s.streak===4) {
          s.u.support=min(2,s.u.support+1);notify(s,'supply',s.streak);event(s,'earned');
        }
      }
      if(s.points&&!s.flags) {
        s.points[attacker.team]++;
        if(s.points[1]>=s.goal)finish(s,'defeat');
        else if(s.points[0]>=s.goal)finish(s,s.u.kills<(s.mission?.personal||0)?'personal':'victory');
      }else if(!s.flags&&attacker.kills>=s.goal) finish(s,attacker===s.u?'victory':'defeat');
    }
    if(target===s.u) {
      s.dead++; s.streak=0;s.combo=0;s.chain=0;s.lifeTicks=s.pressure=0;
      if(s.mission?.lives&&s.dead>=s.mission.lives)finish(s,'lives');
      s.shotsInAir.length=0;
      s.u.locked=null;s.u.lock=0;s.sight=null;s.auto=false;
      s.rumble=.65;notify(s,method==='ground'?'ground':'down',null,false);
      if(s.mode==='circuit') {if(s.mission?.clean)finish(s,'missed');s.score=max(0,s.score-100);s.recovering=false;}
    }
  }
  function damage(s,target,amount,owner,method) {
    if(target.respawn||target.safe>0)return;
    const actual=min(amount,target.health);
    target.health-=actual;target.hit=.18;
    if(owner===s.u) {
      s.hitMark=.16;s.score+=actual;
      event(s,'hit');s.hits++;
      if(s.level&&method==='gun'&&target.cooldown<=0&&target.health<(s.level===2?94:81)){
        evade(s,target);
      }else if(!s.level&&target.id>0&&target.cooldown<=0&&target.health<76){
        target.evasion=1.4;target.cooldown=5;target.breakSide=s.rand()>.5?1:-1;
      }
    }
    if(target===s.u&&owner&&method==='gun')owner.firingAtYou=s.time+1.18;
    if(target===s.u) { s.rumble=.18; event(s,'damage'); }
    if(target.health<=0)down(s,target,owner,method);
  }
  function revive(s,j) {
    const player=j===s.u;
    let yaw=j.yaw,p;
    if (player) {
      if(s.mode==='circuit') {
        if(s.level)s.repeatGate=true;
        const gate=s.gates[s.gate];
        yaw=gate.yaw;p=add(gate.p,basis(yaw,0)[2],-440);
        if(s.race||s.mission)p=add(p,basis(yaw,0)[0],(s.gate%2?1:-1)*(gate.r+26));
      } else {
        const enemy=s.enemies.find(e=>!e.respawn&&hostile(j,e));
        yaw=enemy?atan2(enemy.p[0],enemy.p[2]):atan2(-j.p[0],-j.p[2]);
        p=enemy?add(enemy.p,basis(yaw,0)[2],-1200):[-310,640,-1320];
        p[1]=clamp(p[1]+90,650,1220);
        yaw+=j.kills%2?.26:-.26;
        if(j.fit){
          let best=-Infinity;
          for(let i=0;i<7;i++){
            const a=s.rand()*TAU,r=2010+s.rand()*440,v=[sin(a)*r,840+s.rand()*260,cos(a)*r];
            const gap=min(...s.enemies.filter(e=>!e.respawn&&hostile(j,e)).map(e=>length(sub(e.p,v))),2920);
            if(gap>best){best=gap;p=v;yaw=wrap(a+PI+(s.rand()<.5?-.34:.34));}
          }
        }
      }
      Object.assign(j,{missiles:3,flareCount:4,ammo:300,reload:0,turn:0,climb:0,spin:0,
        gunHeat:0,jammed:false,
        rollWait:0,rollRate:0,flareWait:0,shield:0,cooling:false,heat:0,missileWait:0,recoverRoll:0});
      replenish(j);
    } else {
      // A returning pilot rejoins the fight from the perimeter, never
      // materializing directly in the player's sights.
      const a=s.u.yaw+.85+s.rand()*(TAU-1.7);
      const anchor=[s.u.p[0]*.6,630+s.rand()*450,s.u.p[2]*.6];
      p=add(anchor,basis(a,0)[2],1590+s.rand()*460);
      yaw=atan2(-p[0],-p[2])+.72*(s.rand()-.5);
      if(s.level||s.points){j.counter=3;j.wary=0;}
      j.orbit=j.extend=0;j.tracking=null;j.seen=null;j.phase=TAU*s.rand();j.pursuit=0;j.launch=4+s.rand()*4;j.evasion=0;j.cooldown=0;
    }
    if(s.flags)({p,yaw}=flagSpawn(s,j));
    Object.assign(j,{p,yaw,pitch:0,bank:0,speed:170,v:mul(basis(yaw,0)[2],170),
      safe:player?2.5:1.1,health:100,hit:0,cool:2,respawn:0,trail:[]});
  }
  function outward(j) {
    const [x,,z]=j.p;
    return max(0,(hypot(x,z)-3800)/800)*clamp((sin(j.yaw)*x+cos(j.yaw)*z)/1250,0,1);
  }
  function move(s,j) {
    const axis=axesOf(j);
    // A rolling break carries the aircraft sideways along a smooth
    // arc. Velocity returns to the nose axis at both ends of the roll.
    let forward=axis[2];
    if(j.spin>0){
      const p=1-j.spin/.9;
      const lateral=.54*j.rollRate*sin(p*PI)**2;
      const vertical=.28*sin(p*TAU)*sin(p*PI);
      forward=unit(local([0,0,0],axis,lateral,vertical,1));
    }
    j.v=mul(forward,j.speed);j.p=add(j.p,j.v,STEP);
    if(s.tick%3===0){
      j.trail.push({p:j.p,r:axis[0],f:axis[2]});
      if(j.trail.length>32)j.trail.shift();
    }
    if(j.p[1]<s.land.floor(j.p[0],j.p[2])+9)down(s,j,null,'ground');
  }
  function canUse(s,reward) {
    const j=s.u;
    if(s.ended||s.mode!=='combat'||!j.support||j.respawn)return false;
    if(reward===1)return j.health<100;
    if(reward===2)return j.ammo<(j.fit?.ammo||300)||j.missiles<(j.fit?.missiles??4)||j.flareCount<5||j.gas<.98;
    return reward===3&&!j.shield;
  }
  function support(s,reward){
    if(!canUse(s,reward))return;
    const j=s.u;
    j.support--;
    if(reward===1)j.health=min(100,j.health+45);
    if(reward===2)Object.assign(j,{ammo:300,missiles:4,flareCount:5,reload:0,missileWait:0,flareWait:0,gunHeat:0,jammed:false});
    if(reward===2)replenish(j);
    if(reward===3) {
      j.shield=7;j.safe=7;
      s.warning=null;
    }
    notify(s,['','repair','resupply','shield'][reward]);event(s,'support');
  }
  function player(s,i) {
    const j=s.u,t=STEP;
    s.steering=!!(i.x||i.y);
    if(s.steering||i.brake||i.boost||i.roll||i.fire||i.flare||i.lock)j.commanded=true;
    j.shield=max(0,j.shield-t);
    if(i.reward)support(s,i.reward);
    const radius=hypot(j.p[0],j.p[2]),home=wrap(atan2(-j.p[0],-j.p[2])-j.yaw);
    // Finish rolling out of an automatic boundary turn before handing back
    // the stick, or a hands-off plane would circle back out of the arena.
    const holdAttitude=!!(j.fit||s.level||s.mode==='duel');
    const settling=holdAttitude&&!s.steering&&(abs(j.bank)>.015||abs(j.pitch)>.025);
    const returning=s.mode!=='circuit'&&(s.auto ? radius>4360||abs(home)>.45||settling : outward(j)>.15||radius>4650);
    if(returning&&!s.auto)notify(s,'return',null,false);
    s.auto=returning;
    const performance=j.fit||specs[3];
    j.boost=!!(i.boost&&!i.brake&&!j.cooling&&(!j.fit||j.fuel>0));
    if(j.fit&&j.boost){
      j.fuel=max(0,j.fuel-t);j.gas=j.fuel/j.fit.fuel;
    }
    const cruise=(j.boost?295:183)*performance.pace;
    if(i.brake){
      j.speed=mix(j.speed,94,t*2.7);
    }else if(s.level||j.fit){
      // Gravity along the flight path changes speed independently of engine
      // response. Let that energy carry into the turn after leveling out.
      const drag=j.turn**2*(j.boost?18:32)+j.climb**2*14+(j.spin?14:0);
      const thrust=(cruise-drag-j.speed)*performance.accel*(j.boost?1.5:.85);
      const gravity=78*sin(j.pitch); // scaled for short arcade flights
      j.speed=clamp(j.speed+(thrust-gravity)*t,94,345);
    }else{
      // Older fixed-rule challenges have no aircraft loadout.
      j.speed=mix(j.speed,cruise,t*1.5);
    }
    j.heat=clamp(j.heat+t*(j.boost?.21:-.15),0,1);
    if(j.heat>=1) j.cooling=true;
    if(j.heat<.18)j.cooling=false;
    // At a given input, turn radius = speed / angular speed. Faster
    // aircraft also rotate more slowly, within the control limits.
    const k=clamp(181/j.speed,.69,1.32)*performance.turn;
    const turn=returning?clamp(wrap(atan2(-j.p[0],-j.p[2])-j.yaw)*2,-1,1):clamp(i.x||0,-1,1);
    const lift=returning?clamp((690-j.p[1])/480-j.pitch*2.3,-1,1):clamp(i.y||0,-1,1);
    // A tap on an arrow key should give a small aiming correction.
    // Sustained pressure and full analog travel retain the full turn rate.
    const soften=(n,value)=>{
      if(!i.digital||returning||!value) { j[n]=0;return value; }
      const held=Math.sign(j[n])===Math.sign(value)?abs(j[n]):0;
      j[n]=Math.sign(value)*min(1,held+t*2.8);
      const slow=s.sight&&s.sight.facing>.987||i.lock;
      return value*(.26+.74*abs(j[n]))*(slow?.62:1);
    };
    // Freezing each axis independently lets the pilot correct pitch without
    // rolling out of a turn. Old fixed-rule invitations keep their assists.
    const manual=holdAttitude&&!returning;
    const steering=soften('keyTurn',turn),pitchInput=soften('keyLift',lift);
    const maxBank=1.08;
    if(manual){
      if(turn)j.bank=mix(j.bank,steering*maxBank,t*8.7);
      // Bank drives heading even with the stick released.
      j.turn=j.bank/maxBank;
      j.climb=lift?mix(j.climb,pitchInput,t*8):0;
    }else{
      j.turn=mix(j.turn,steering,t*(turn?8.7:14));
      j.climb=mix(j.climb,pitchInput,t*(lift?8:14));
      j.bank=mix(j.bank,j.turn*maxBank,t*5.4);
    }
    // Keep the same orientation through both poles, including when the
    // pilot lets go inverted. Only assisted flight rolls itself upright.
    j.recoverRoll=(j.recoverRoll||0)*Math.exp(-t*5.2);
    if(!manual&&cos(j.pitch)<0&&(abs(lift)<.22||returning)){
      j.pitch=wrap(PI-j.pitch);
      j.yaw=wrap(j.yaw+PI);
      j.recoverRoll=wrap(j.recoverRoll+PI*(turn<0?-1:1));
    }
    j.yaw=wrap(j.yaw+j.turn*t*1.27*k);
    const prior=j.pitch;
    if(j.climb)j.pitch=wrap(j.pitch+j.climb*t*(abs(lift)>.86?1.14:.96)*k);
    if(Math.abs(prior-j.pitch)>PI)j.loops=(j.loops||0)+1;
    if(!manual&&abs(lift)<.025)j.pitch*=1-t*.53;
    if(j.p[1]>2000&&abs(lift)<.64)j.pitch=mix(j.pitch,-.34,t*clamp((j.p[1]-2000)*.025,0,6));
    j.rollWait=max(0,j.rollWait-t);
    if(i.roll&&!j.rollWait) {
      j.rollWait=2.4;j.spin=.9;j.rollRate=i.roll>0?1:-1;event(s,'roll');
    }
    if(j.spin>0)j.spin=max(0,j.spin-t);
    j.flareWait=max(0,j.flareWait-t);
    j.missileWait=max(0,j.missileWait-t);
    if(j.reload>0 && (j.reload-=t)<=0)j.ammo=j.fit?.ammo||300;
    if(j.missiles<(j.fit?.missiles??4)&&s.tick%(s.level?960:720)===0)j.missiles++;
    if(j.flareCount<5&&(s.tick%1020===0)) j.flareCount++;
    move(s,j);
    s.near=j.p[1]-s.land.floor(j.p[0],j.p[2]);
  }
  function rollAngle(j) {
    const bank=j.bank+(j.recoverRoll||0);
    if(!j.spin)return bank;
    const t=1-j.spin/.9;
    return bank+j.rollRate*TAU*(t*t*(3-2*t));
  }
  function lineOfSight(s,a,b) {
    // Disallow locks through ridges at low level.
    if(min(a[1],b[1])>670)return true;
    for(let k=1;k<10;k++){
      const t=k*.1;
      if(s.land.floor(mix(a[0],b[0],t),mix(a[2],b[2],t))>mix(a[1],b[1],t))return false;
    }
    return true;
  }
  function contact(s) {
    const u=s.u,f=axesOf(u)[2];
    let best=null,quality=0;
    for(const j of s.enemies) {
      if(j.respawn||j.safe||!hostile(u,j))continue;
      const d=sub(j.p,u.p),range=length(d),facing=dot(d,f)/max(1,range);
      if(facing<.928||range>(s.level?2020:2450)||!lineOfSight(s,j.p,u.p))continue;
      const v=facing-range*.000005+(j===u.locked?.006:0);
      if(v>quality){best={j,d,range,facing};quality=v;}
    }
    return best;
  }
  // A short, visible stream of tracers replaces instant hits. The aiming
  // cue and projectile share a speed, and both use the same world axes.
  const TRACER=1670;
  function lead(c) {
    const {j,d}=c;
    // Solve the moving cue at the same speed used by the tracers.
    const k=TRACER*TRACER-dot(j.v,j.v),along=dot(d,j.v);
    const t=(along+sqrt(along*along+k*dot(d,d)))/k;
    return add(j.p,j.v,t);
  }
  function rounds(s) {
    const q=s.shotsInAir;
    for(let n=q.length-1;n>=0&&!s.ended;n--){
      const a=q[n],from=a.p;
      a.p=add(from,a.dir,STEP*TRACER);a.life-=STEP;
      if(a.life<=0||a.p[1]<s.land.floor(a.p[0],a.p[2])){q.splice(n,1);continue;}
      // Test the entire segment so a low refresh rate does not affect hits.
      for(const j of s.enemies) {
        if(j.safe||j.respawn||!hostile(s.u,j))continue;
        const d=sub(j.p,from),t=clamp(dot(d,a.dir),0,STEP*TRACER);
        const radius=(s.level===2?18:23)+min(8,(.84-a.life)*14);
        if(dot(d,d)-t*(2*dot(d,a.dir)-t)>radius*radius)continue;
        damage(s,j,11,s.u,'gun');burst(s,a.p,4,'spark');q.splice(n,1);break;
      }
    }
  }
  function evade(s,j) {
    j.evasion=.74+s.rand()*.56;
    j.cooldown=((s.level===2?2.5:3.7)+s.rand()*1.8)*(1-s.pressure*.09);
    j.breakSide=s.rand()>.5?1:-1;
    j.wary=0;
  }
  function decoy(s,j) {
    const axis=axesOf(j);
    for(let k=0;k<6;k++){
      const v=local([0,0,0],axis,(k%2?1:-1)*(66+k*12),sin(k*2.3)*40-29,-30-k*6);
      s.flares.push({p:j.p,v,life:.92,path:[]});
    }
    j.counter=(s.level===2?11:17)+s.rand()*5;
    s.blocks++;notify(s,'decoy',null,false);event(s,'decoy');
    if(j.cooldown<=0)evade(s,j);
  }
  function rocket(s,owner,target) {
    const d=sub(target.p,owner.p),axis=axesOf(owner);
    s.rockets.push({owner,target,key:s.serial++,born:s.tick,p:local(owner.p,axis,s.missilesFired%2?3:-3,-1,2),
      dir:unit(add(unit(d),axis[2],.5)),speed:owner===s.u?500:310,path:[],age:0,life:7});
    if(owner===s.u||target===s.u)event(s,owner===s.u?'launch':'warning');
    if(owner===s.u){ s.missilesFired++;s.shots++; }
  }
  // HUD only. Extrapolate closing speed along the current line of sight
  // to the collision radius. Re-evaluate after every turn or fresh packet.
  function threat(u,p,velocity,source,live=false){
    const delta=sub(p,u.p),dist=length(delta),normal=unit(delta);
    const closing=dot(sub(u.v,velocity),normal);
    const speed=length(velocity),accel=live?83:103,cap=live?620:435;
    const left=max(0,dist-24),ramp=max(0,(cap-speed)/accel);
    const accelerated=closing*ramp+.5*accel*ramp*ramp;
    const eta=closing<=1?null:left<=accelerated?(sqrt(closing*closing+2*accel*left)-closing)/accel:
      ramp+(left-accelerated)/(closing+accel*ramp);
    return {dist,eta,source:source.name,angle:wrap(atan2(delta[0],delta[2])-u.yaw)};
  }
  function soonest(a,b){
    if(!a)return b;
    return (a.eta??Infinity)===(b.eta??Infinity)?(a.dist<b.dist?a:b):(a.eta??Infinity)<(b.eta??Infinity)?a:b;
  }
  function flyMissiles(s) {
    s.warning=null;
    for(let n=s.rockets.length-1;n>=0;n--) {
      if(s.ended)break;
      const m=s.rockets[n],e=m.target;
      m.life-=STEP;m.age+=STEP;
      const friendly=m.owner===s.u;
      if(e && (e.respawn||e.safe)) m.target=null;
      if(m.target) {
        const d=sub(e.p,m.p),dist=length(d);
        if(s.level&&friendly&&dist<373&&e.counter<=0&&m.age>.69) {
          decoy(s,e);m.target=null;m.life=.59;
          m.dir=unit(add(m.dir,[.51,-.48,0]));
        } else if(dist<24) {
          damage(s,e,e===s.u?36:105,m.owner,'missile');
          burst(s,m.p,19);s.rockets.splice(n,1);continue;
        }
        const est=unit(add(d,e.v,min(.85,dist/m.speed*.6)));
        if(m.target){
          const turn=e!==s.u?(s.level?clamp(4.9-dot(est,m.dir)*.6,3,6):8.6):3.3;
          m.dir=unit(add(m.dir,sub(est,m.dir),min(.45,STEP*turn)));
        }
        if(e===s.u&&((dist<130&&e.spin>.2&&e.spin<.77)||(dist<200&&!s.auto&&s.steering&&dot(unit(d),m.dir)<.64&&(abs(e.turn)>.45||abs(e.climb)>.45)))) {
          m.target=null;m.life=.8; s.dodges++;s.score+=55;notify(s,'dodge',55);
        }
      }
      if(s.tick%2===0){m.path.push(m.p);if(m.path.length>27)m.path.shift();}
      m.p=add(m.p,m.dir,m.speed*STEP);
      m.speed=min(friendly?720:435,m.speed+STEP*103);
      if(m.life<=0||m.p[1]<s.land.floor(m.p[0],m.p[2])) {
        burst(s,m.p,7);s.rockets.splice(n,1);
      }else if(m.target===s.u&&!s.u.respawn){
        if(m.born==null){m.born=s.tick;m.key=s.serial++;}
        const warning=threat(s.u,m.p,mul(m.dir,m.speed),m.owner);
        warning.dial=timing(s.seed,m.key,m.born,s.tick);
        s.warning=soonest(s.warning,warning);
      }
    }
  }
  function flare(s) {
    const dial=s.warning?.dial;
    const missile=dial&&s.rockets.find(r=>r.target===s.u&&r.key===dial.key);
    if(missile){
      if(dial.ok){
        missile.target=null;missile.life=1.25;missile.dir=unit(add(missile.dir,[.6,-.6,0]));
        s.dodges++;s.score+=45;notify(s,'dodge',45);event(s,'dodge');
      }else{
        s.rockets.splice(s.rockets.indexOf(missile),1);
        damage(s,s.u,36,missile.owner,'missile');burst(s,s.u.p,18);
        notify(s,'mistimed',null,false);event(s,'mistimed');
      }
      s.warning=null;
    }
    s.u.flareCount--;s.u.flareWait=missile ? .42 : 1.4;
    const axes=axesOf(s.u);
    for(let k=0;k<12;k++) {
      const v=local([0,0,0],axes,(k%2?1:-1)*(57+k*7),cos(k*3.4)*51-28,-22-k*3);
      s.flares.push({p:s.u.p,v,life:1.45,path:[]});
    }
    event(s,'flare');
  }
  function weapons(s,i) {
    const j=s.u, c=contact(s);
    s.sight=c;
    if(i.flare&&!j.flareWait&&j.flareCount>0&&!s.flareHeld)flare(s);
    s.flareHeld=!!i.flare;
    if(j.respawn||s.ended)return;
    const acquire=c&&(!s.level||(c.facing>(s.level===2?.984:.973)&&c.range>135));
    if(s.level){
      j.gunHeat=max(0,j.gunHeat-STEP*(j.jammed?.54:i.fire?.09:.58));
      if(j.gunHeat<=.13)j.jammed=false;
    }
    if(i.lock&&!j.missileWait&&j.missiles) {
      if(!acquire||c.j!==j.locked){j.lock=0;j.locked=acquire?c.j:null;}
      if(acquire) {
        const old=j.lock;
        const rate=s.level?(c.facing>.995?1.29:1.03)*(s.level===2?.82:1):(c.facing>.982?1.65:1.07);
        j.lock=min(1,j.lock+STEP*rate);
        if(j.lock===1&&old<1)event(s,'locked');
      }
    } else {
      if(j.lock===1&&acquire&&c.j===j.locked&&!j.missileWait&&j.missiles) {
        rocket(s,j,c.j);
        j.missiles--;j.missileWait=s.level?2.35:1.1;
      }
      j.lock=0;j.locked=null;
    }
    if(!i.fire||j.cool>0||j.ammo<=0||j.jammed)return;
    j.cool=.061;j.ammo--;s.shots++;
    if(!j.ammo)j.reload=2.6;
    const axes=axesOf(j);
    const from=local(j.p,axes,j.ammo%2?1.8:-1.8,-.24,5);
    if(s.level) {
      const angle=s.tick*2.39996,spread=.0018+.008*j.gunHeat*j.gunHeat;
      const dir=unit(local([0,0,0],axes,cos(angle)*spread,sin(angle)*spread,1));
      s.shotsInAir.push({p:from,dir,life:.84});
      event(s,'gun');
      j.gunHeat=min(1,j.gunHeat+(s.level===2?.032:.028));
      if(j.gunHeat===1){j.jammed=true;event(s,'jam');}
      return;
    }
    const hit=c&&c.range<1380&&c.facing>cos(.046+min(.055,23/c.range));
    const to=hit?c.j.p:local(from,axes,sin(s.tick*8)*12,cos(s.tick*4)*12,1270);
    s.traces.push({from,to,life:.075,friendly:true});
    event(s,'gun');
    if(hit) {
      damage(s,c.j,8,j,'gun');burst(s,c.j.p,5,'spark');
    }
  }
  // Free-for-all. Pilots keep their choice for a few seconds. Picking a
  // mark on each tick would make them oscillate between nearby opponents.
  function quarry(s,j) {
    let choice=s.actors[j.mark];
    if(j.pursuit>0&&choice&&hostile(j,choice)&&!choice.respawn&&!choice.safe)return choice;
    const f=axesOf(j)[2];
    let best=Infinity;
    choice=null;
    for(let i=0;i<s.actors.length;i++){
      const other=s.actors[i];
      if(!hostile(j,other)||other.respawn||other.safe)continue;
      const d=sub(other.p,j.p),range=length(d),heading=dot(unit(d),f);
      // Evaluate the same distance, heading and crowding cost for every
      // pilot. Neither the leader nor the human gets a hidden bounty.
      const chased=s.enemies.filter(e=>e!==j&&!e.respawn&&e.mark===i&&e.pursuit>0).length;
      const priority=range+(680+s.pressure*68)*(1-heading)+s.rand()*(690-75*s.pressure)+chased*1250;
      if(priority<best){choice=other;j.mark=i;best=priority;}
    }
    j.pursuit=(4+s.rand()*5)*(1-.09*s.pressure);
    return choice;
  }
  // Pilots take discrete looks at an opponent. A new sighting reaches
  // the controls after a reaction delay. Even on elite, a bank or break
  // during that delay cannot be known to the shooter.
  function observe(s,j,target) {
    if(!target||target.id!==j.tracking){
      j.tracking=target?.id;j.snapshots=[];j.seen=null;j.squeeze=0;j.salvo=0;
      j.nextLook=0;j.missileLock=0;
    }
    if(!target)return null;
    if(s.tick>=j.nextLook){
      const visible=lineOfSight(s,j.p,target.p);
      j.snapshots.push({at:s.tick,visible,p:target.p,v:target.v});
      j.nextLook=s.tick+5+Math.floor(s.rand()*5);
    }
    const delay=[24,17,12][s.level]+(j.id%3)*2;
    while(j.snapshots.length&&j.snapshots[0].at<=s.tick-delay)j.seen=j.snapshots.shift();
    if(!j.seen?.visible)return null;
    const age=(s.tick-j.seen.at)*STEP;
    return {p:add(j.seen.p,j.seen.v,age),v:j.seen.v};
  }
  const MUZZLE=1250;
  function shoot(s,j,target,seen){
    const level=s.level;
    if(!seen||!target||target.respawn||target.safe||j.evasion>0||j.respawn||j.safe){
      j.squeeze=0;j.salvo=0;j.missileLock=0;return;
    }
    const axes=axesOf(j),d=sub(seen.p,j.p),range=length(d);
    const forward=dot(unit(d),axes[2]);
    const human=target===s.u;
    const canLock=!s.mission?.guns&&range>565&&range<1700&&forward>.961&&j.launch<=0&&(!human||s.threatIn<=0);
    j.missileLock=canLock?j.missileLock+STEP:0;
    if(!j.cool&&j.missileLock>[1.3,1.06,.89][level]&&!j.salvo){
      rocket(s,j,target);
      if(human)s.threatIn=[13,10,8][level]+s.rand()*2;
      j.launch=(10+s.rand()*7)*(1-.06*s.pressure);j.cool=1.15;j.missileLock=0;j.squeeze=0;return;
    }
    if(range>1080||range<100||forward<[.936,.962,.97][level]){
      j.squeeze=0;j.salvo=0;return;
    }
    j.squeeze+=STEP;
    if(j.cool||j.squeeze<[.46,.34,.25][level])return;
    if(!j.salvo){
      // Pick a lead once per burst, then commit to it. Bounded convergence
      // prevents shots going sideways when the target crosses the nose.
      const leadScale=1+(s.rand()-.56)*[.71,.47,.33][level];
      const sight=unit(add(d,seen.v,range/MUZZLE*leadScale));
      if(dot(sight,axes[2])<.974)return;
      const scatter=[.036,.034,.031][level]*(1+.22*abs(j.bank));
      j.boresight=unit(add(add(sight,axes[0],(s.rand()-.5)*scatter*2),axes[1],(s.rand()-.5)*scatter*2));
      j.salvo=2+(s.rand()<.35?1:0)+(level===2?1:0);
    }
    if(dot(j.boresight,axes[2])<.956){j.salvo=0;j.squeeze=0;return;}
    const dir=unit(add(add(j.boresight,axes[0],(s.rand()-.5)*.018),axes[1],(s.rand()-.5)*.018));
    if(human)j.firingAtYou=s.time+1.12;
    s.incoming.push({p:local(j.p,axes,0,-.35,7),dir,life:.99,owner:j,damage:level?10:8});
    j.salvo--;
    // Escalation changes how often opponents commit, not accuracy or reaction time.
    j.cool=j.salvo?.095:([1.34,.88,.71][level]+s.rand()*.55)*(1-.064*s.pressure);
    if(!j.salvo)j.squeeze=0;
  }
  function incoming(s){
    for(let n=s.incoming.length-1;n>=0&&!s.ended;n--){
      const a=s.incoming[n],from=a.p;
      a.p=add(a.p,a.dir,MUZZLE*STEP);
      if((a.life-=STEP)<=0||a.p[1]<s.land.floor(a.p[0],a.p[2])){s.incoming.splice(n,1);continue;}
      for(const j of s.actors){
        if(!hostile(a.owner,j)||j.respawn||j.safe)continue;
        // Closest approach over this tick, including both moving bodies.
        const delta=add(sub(from,j.p),j.v,STEP);
        const step=mul(sub(mul(a.dir,MUZZLE),j.v),STEP);
        const miss=add(delta,step,clamp(-dot(delta,step)/dot(step,step),0,1));
        if(dot(miss,miss)>17*17)continue;
        damage(s,j,a.damage,a.owner,'gun');burst(s,a.p,4,'spark');
        s.incoming.splice(n,1);break;
      }
    }
  }
  // Rivals take different arcs across the arena. They can only see locks
  // after a reaction delay and have a finite cooldown on each response.
  function rival(s,j) {
    const hard=s.level===2,t=s.time,phase=j.phase,side=j.persona;
    j.pursuit-=STEP;j.launch-=STEP;j.cooldown-=STEP;j.evasion-=STEP;j.counter-=STEP;
    const target=quarry(s,j),seen=observe(s,j,target),v=seen?.p||[0,710,0];
    const d=sub(v,j.p),dist=length(d),facing=dot(unit(d),axesOf(j)[2]);
    const toPlayer=sub(j.p,s.u.p);
    const nearAim=dot(unit(toPlayer),axesOf(s.u)[2])>.986;
    const watched=hostile(s.u,j)&&nearAim&&!s.u.respawn&&(s.u.locked===j||s.u.cool>0);
    j.wary=clamp(j.wary+STEP*(watched?1:-2.8),0,2);
    if(j.cooldown<=0&&j.wary>(hard?.52:.82)&&t>1.95)evade(s,j);
    const leadTarget=add(d,seen?.v||[0,0,0],min(.92,dist*.00069));
    const heading=atan2(leadTarget[0],leadTarget[2]);
    const reach=max(1,hypot(d[0],d[2]));
    const wave=sin(t*.83+phase);
    const drift=sin(t*1.3+phase)*(hard?.032:.066);
    let yaw=heading+drift;
    let up=clamp(atan2(leadTarget[1],reach)+wave*.093,-.69,.73);
    let speed=dist>1500?249:dist<540?142:184+wave*30;
    const radius=hypot(j.p[0],j.p[2]);
    // Two equally tight turns can settle into an endless orbit. In a
    // campaign dogfight, trade altitude for distance and make another pass.
    if(s.mission&&!s.flags&&seen&&dist<510&&!j.respawn){
      j.orbit=(j.orbit||0)+STEP;
      if(j.orbit>5.4+j.id*.37){j.orbit=0;j.extend=t+2.75;j.exitHeading=j.yaw;}
    }else j.orbit=0;
    if(s.format==='timed'&&t<1.65&&j.id===0) {
      yaw=.08*side;up=-.04;speed=193;
    }else if(radius>3870) {
      yaw=atan2(-j.p[0],-j.p[2]);up=clamp((680-j.p[1])/470,-.5,.6);
    }else if(j.evasion>0) {
      yaw=j.yaw+j.breakSide*1.37;up=j.p[1]<625?.52:-.46;speed=274;
    }else if(j.extend>t){
      yaw=j.exitHeading+side*.18;speed=282;up=j.p[1]<630?.28:-.16;
    }else if(dist<267) {
      yaw=j.yaw+side*.83;up=side*.43;speed=214;
    }else if(dist>1120) {
      yaw+=side*(.12+.26*wave);
      up+=.21*cos(.75*t+phase);
    }else if(facing<-.54){
      yaw+=side*.31;up+=.26*wave;
    }
    if(s.flags){
      const goal=flagOrder(s,j),delta=sub(goal,j.p),gap=length(delta);
      if(j.evasion<=0||s.flags[1-j.team].carrier===j.id){
        yaw=atan2(delta[0],delta[2]);up=clamp(atan2(delta[1],hypot(delta[0],delta[2])),-.55,.56);
        speed=gap<425?134:gap<880?199:s.flags[1-j.team].carrier===j.id?282:220+14*s.level;
      }
    }else if(j.team===0&&s.formation!==3&&!s.u.respawn&&j.evasion<=0&&radius<3950){
      const slot=formationPoint(s,j.id), delta=sub(slot,j.p),gap=length(delta);
      const lead=add(delta,s.u.v,1.32);
      // On the lead's wing, close up gradually. Break off to engage a
      // nearby opponent, then rejoin. A command change never teleports.
      const regroup=gap>580||dist>1040||!seen||t<3.4;
      if(regroup){
        yaw=atan2(lead[0],lead[2]);
        up=clamp(atan2(lead[1],hypot(lead[0],lead[2])),-.71,.74);
        speed=clamp(s.u.speed+dot(delta,axesOf(s.u)[2])*.52+max(0,gap-110)*.11,105,298);
      }
    }
    const turnCap=(hard?1.10:.92)+.044*s.pressure;
    const steer=clamp(wrap(yaw-j.yaw)*1.58,-turnCap,turnCap);
    const ahead=basis(j.yaw+steer*.48,0)[2];
    const ridge=max(s.land.floor(j.p[0]+ahead[0]*162,j.p[2]+ahead[2]*162),
                    s.land.floor(j.p[0]+ahead[0]*338,j.p[2]+ahead[2]*338));
    if(j.p[1]<ridge+112)up=.75;
    if(j.p[1]>1700)up=-.51;
    j.yaw=wrap(j.yaw+steer*STEP);j.pitch=mix(j.pitch,clamp(up,-.78,.8),STEP*2.9);
    j.bank=mix(j.bank,steer*1.05,STEP*4.4);
    j.speed=mix(j.speed,speed*(1+s.pressure*.028),STEP*1.6);j.boost=j.speed>228;
    move(s,j);
    shoot(s,j,target,seen);
  }
  function bot(s,j) {
    const age=s.time,phase=j.phase;
    j.pursuit-=STEP;j.launch-=STEP;j.cooldown-=STEP;j.evasion-=STEP;
    const target=quarry(s,j),seen=observe(s,j,target);
    const d=sub(seen?.p||[0,680,0],j.p),dist=length(d);
    const edge=hypot(j.p[0],j.p[2]);
    const facing=dot(unit(d),axesOf(j)[2]);
    const pattern=sin(age*.46+phase);
    const entering=s.format==='timed'&&age<(j.id===0?3.8:2.4)&&j.id<3;
    let wish=j.yaw,up=0;
    if(entering) {
      wish=(j.id===0?0:j.id===1?.62:-.63)+.12*sin(age*1.2+phase);
      up=.06*cos(age+phase);
    } else {
      if(edge>4020)wish=atan2(-j.p[0],-j.p[2]);
      else if(dist<330)wish=j.yaw+.78*(j.id%2?1:-1);
      else if(dist<790&&facing<-.60&&j.id!==4)wish=j.yaw+.53*sin(age*1.2+phase);
      else wish=atan2(d[0],d[2])+pattern*(dist>1300?.14:.34);
      const h=clamp((seen?.p[1]||670)+sin(age*.55+phase)*155,425,1550);
      up=clamp((h-j.p[1])/500,-.49,.53);
    }
    if(j.evasion>0){
      wish=j.yaw+j.breakSide*.97;
      up=j.p[1]<600?.43:-.35;
    }
    const terrain=s.land.floor(j.p[0]+sin(j.yaw)*260,j.p[2]+cos(j.yaw)*260);
    if(j.p[1]<terrain+135)up=.7;
    const cap=.74+s.pressure*.055;
    const steer=clamp(wrap(wish-j.yaw),-cap,cap);
    j.yaw=wrap(j.yaw+steer*STEP);j.pitch=mix(j.pitch,up,2*STEP);
    j.bank=mix(j.bank,steer*1.18,3*STEP);
    j.speed=mix(j.speed,(j.evasion>0?277:entering?156:dist>1580?239:174+pattern*34)*(1+s.pressure*.03),STEP);
    j.boost=j.speed>205;
    move(s,j);
    shoot(s,j,target,seen);
  }
  function circuit(s,prior) {
    const g=s.gates[s.gate],f=basis(g.yaw,0)[2],d=sub(s.u.p,g.p),distance=length(d);
    const along=dot(d,f);
    // A miss returns the player to the last approach. No need to turn
    // around twice to cross a hoop from its original direction.
    const previous=dot(sub(prior,g.p),f);
    const point=s.level&&along>=0&&previous<0?add(prior,sub(s.u.p,prior),-previous/(along-previous)):s.u.p;
    const miss=s.level?length(sub(point,g.p)):distance;
    if(along>=0&&previous<0&&miss<g.r) {
      let bonus=100+round((1-miss/g.r)*100);
      if(s.level){
        const perfect=!s.repeatGate&&miss<g.r*.34;
        s.chain=perfect?s.chain+1:0;
        if(perfect){s.perfect++;event(s,'perfect');}
        s.bestChain=max(s.bestChain,s.chain);
        // A reset points down the centreline. Award the checkpoint but
        // never award a precision bonus for this automatic approach.
        bonus=s.repeatGate?100:bonus+min(s.chain,5)*20+(g.precision?40:0);
        s.repeatGate=false;s.splits.push(s.time);
      }
      s.score+=bonus;s.passed++;s.gate++;event(s,'gate');notify(s,'gate',bonus);
      if(s.gate===s.goal)finish(s,s.perfect<(s.mission?.precision||0)?'precision':
        s.bestChain<(s.mission?.chain||0)?'chain':'finish');
    } else if(along>35||distance>1060) {
      s.missed++;s.chain=0;s.recovering=true;s.u.respawn=1.3;s.u.trail=[];
      s.score=max(0,s.score-60);s.auto=false;
      event(s,'miss');
      if(s.mission?.clean)finish(s,'missed');
    }
  }
  function tick(s,i={}) {
    s.events.length=0;
    if(s.ended)return;
    s.tick++;s.time=s.tick*STEP;
    pressure(s);
    if(s.points&&Number.isInteger(i.formation)&&formations[i.formation])s.formation=i.formation;
    s.rumble=max(0,s.rumble-STEP);s.hitMark=max(0,s.hitMark-STEP);
    s.threatIn-=STEP;s.boostTime-=STEP;
    if(s.boostTime<0)s.combo=0;
    for (const a of s.flares) {
      if(s.tick%2===0){a.path.push(a.p);if(a.path.length>15)a.path.shift();}
      a.p=add(a.p,a.v,STEP);a.v[1]-=70*STEP;
    }
    for(const list of [s.alerts,s.bursts,s.flares,s.traces]) {
      for(let n=list.length-1;n>=0;n--) if((list[n].life-=STEP*(list[n].kind==='spark'?6:1))<=0)list.splice(n,1);
    }
    for(const j of s.actors) {
      if(s.ended)break;
      j.cool=max(0,j.cool-STEP);j.safe=max(0,j.safe-STEP);j.hit=max(0,j.hit-STEP);
      if(j.respawn>0){
        if((j.respawn-=STEP)<=0){revive(s,j);if(j===s.u)s.recovering=false;}
        continue;
      }
      if(j===s.u){
        const prior=j.p;
        player(s,i);
        if(!j.respawn){
          if(s.mode==='circuit')circuit(s,prior);else weapons(s,i);
        }
      } else if(s.level||s.points)rival(s,j);else bot(s,j);
    }
    if(s.shotsInAir.length)rounds(s);
    if(s.incoming.length)incoming(s);
    if(!s.ended)flyMissiles(s);
    if(!s.ended&&s.flags)flagScore(s);
    if(s.limit&&s.time>=s.limit) {
      const rival=s.enemies.reduce((v,e)=>max(v,e.kills),0);
      if(s.mode==='circuit'||s.mission)finish(s,'time');
      else finish(s,s.u.kills>rival?'victory':s.u.kills===rival?'draw':'defeat');
    }
  }
  const api={flagsStep,flagHomes,insideBase,FLAG_RADIUS,FLAG_HEIGHT,flagTarget,timing,timeScale,impactTime,region,arenas,specs,formations,missions,kit,fit,hostile,formationPoint,starTime,stars,PI,TAU,STEP,ROUND,GOAL,levels,lead,threat,soonest,clamp,mix,wrap,add,mul,dot,sub,length,unit,cross,basis,
    axesOf,local,rng,noise,hash,ground,coast,field,sheds,rollAngle,start,tick,contact,canUse,player,floor,grid,terrainVertex,surface};
  root.WingSim=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
