'use strict';
// Measure control collisions at narrow, notched, tablet and desktop sizes.
const assert=require('node:assert/strict'), {browser}=require('./support.cjs');
const sizes=[[320,440],[320,480],[320,528],[320,568],[330,650],[360,610],[360,680],[375,740,1],[390,844,1],[412,740,1],[428,926,1],[600,600],[768,1024],[770,675],[800,683],[844,390,1],[680,272,1],[740,280,1],[760,310,1],[667,294],[640,300],[690,320],[640,360],[568,320],[480,320],[667,375],[740,360],[812,375,1],[840,350,1],[720,552],[800,550],[860,541],[1024,768],[1280,730],[1536,888]];
(async()=>{
 const b=await browser(),report=[];
 try{
   await b.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
   await b.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
   await b.click('[data-topact=shahak]'); await b.until("!!document.querySelector('.ak[data-phase=hangar]')");
   await b.ev("document.querySelector('.ak-phone-hint')?.click()");
   const info=`(()=>{
    const details=[...document.querySelectorAll('.ak-wordmark strong,.ak-wordmark h1,.ak button,.ak-lede,.ak-baseline>span,.ak-crest,.ak input')].filter(n=>n.offsetWidth);
    const p=details.map(n=>[n.dataset.ak||n.dataset.hold||n.classList[0]||'best',n.getBoundingClientRect()]);
    const issues=[];
    const brake=details.find(n=>n.dataset.hold==='brake'), boost=details.find(n=>n.dataset.hold==='boost');
    if(brake||boost){
     if(!brake||!boost||brake.offsetTop!==boost.offsetTop||brake.offsetLeft>=boost.offsetLeft)issues.push('throttle pair');
     for(const n of details.filter(n=>n.dataset.hold)){
      if(n.offsetParent.offsetLeft+n.offsetLeft<document.querySelector('.ak-screen').clientWidth/2)issues.push(n.dataset.hold+' in steering area');
     }
    }
    for(let i=0;i<p.length;i++){
     const [a,r]=p[i];
     if(r.left<-1||r.right>innerWidth+1||r.top<-1||r.bottom>innerHeight+1)issues.push(a+'-bounds');
     for(let j=i+1;j<p.length;j++){
      const [b,z]=p[j];
      const x=Math.min(r.right,z.right)-Math.max(r.left,z.left),y=Math.min(r.bottom,z.bottom)-Math.max(r.top,z.top);
      if(x>2&&y>2)issues.push(a+'-'+b+' overlap '+Math.round(x)+'x'+Math.round(y));
     }
    }
    return issues;
   })()`;
   for(const mode of ['menu','grandmaster','combat','circuit']){
     if(mode==='grandmaster'){
       await b.ev("(()=>{const owner=Insignia.pilot();for(let i=0;i<32;i++)owner.award(700);})()");
       assert.equal(await b.ev("document.querySelector('.ak-career strong').textContent"),'Grandmaster III');
     }
     if(mode==='combat'||mode==='circuit'){
       if(mode==='circuit'){await b.click('[data-ak=pause]');await b.click('[data-ak=menu]');await b.click('[data-ak=circuit]');}
       else await b.click('[data-ak=start]');
     }
     for(const [w,h,notch] of sizes){
       await b.send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:true});
       const pads=notch?w>h?[0,20,44]:[47,34,0]:[0,0,0];
       await b.ev(`(()=>{const f=document.querySelector('.ak');['t','b','l','r'].forEach((n,i)=>f.style.setProperty('--ak-safe-'+n,${JSON.stringify([...pads,pads[2]])}[i]+'px'));})()`);
       await b.ev('new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))');
       const issues=await b.ev(info);
       if(issues.length)report.push(mode+' '+w+'x'+h+': '+issues.join('/'));
     }
   }
   assert.deepEqual(report,[]);assert.deepEqual(b.errors,[]);
   console.log(sizes.length*4+' hangar and flight layout checks passed');
 }finally{b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
