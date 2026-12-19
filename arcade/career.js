/* Shared by the journal, pilot cards, the portable game and the live arena.
   Ranks unlock aircraft and paint. A higher rank never changes flight physics. */
(function(root){
  'use strict';
  const metals=['Bronze','Silver','Gold','Platinum','Diamond','Legend','Grandmaster'];
  const steps=[0,125,310,560,900,1320,1830,2430,3130,3930,4830,5850,7000,8300,9750,11350,13100,15000,17050,19250,21600];
  const colors=['#efa66c','#dfe7f3','#ffcc59','#84f3de','#79deff','#c79bff','#ff785d'];
  const shadows=['#763d25','#536a84','#985222','#156866','#22579a','#53339c','#a72736'];
  const names=steps.map((_,i)=>metals[Math.floor(i/3)]+' '+['I','II','III'][i%3]);
  const clean=v=>Number.isSafeInteger(v)&&v>=0?Math.min(v,100000000):0;
  const journal=({tenths,briefs})=>Math.min(100000000,clean(tenths)*6+clean(briefs)*25);
  function info(total){
    const xp=clean(total),index=steps.reduce((n,x,i)=>xp>=x?i:n,0),tier=Math.floor(index/3),to=steps[index+1];
    return {xp,index,tier,division:index%3+1,name:names[index],color:colors[tier],start:steps[index],to,next:names[index+1],
      percent:to?Math.min(100,Math.floor(100*(xp-steps[index])/(to-steps[index]))):100,kind:['f16','f15','f16','f15','f35','f15','f35'][tier]};
  }
  // Faceted metal, raised wings and one to three chevrons. No gradient
  // ids, external artwork or shared SVG definitions between game iframes.
  function patch(xp){
    const {tier,division,color:c}=info(xp),shadow=shadows[tier];
    const wing='<path fill="'+c+'" d="M49 5 27 15 7 12l8 11 13 5-13-1 7 8 13 5-11-1 6 7 19 7Z"/>'+
      '<path fill="'+shadow+'" d="M10 14 38 22l-4 5-16-6ZM18 29l17 4v5l-12-5ZM28 41l15 4v5l-11-5Z"/>';
    return '<svg class="wing-patch" viewBox="0 0 100 86" aria-hidden="true" focusable="false">'+
      '<path fill="#08131e" stroke="#fff" stroke-opacity=".3" d="M50 2 27 12 2 9l9 15-1 1 8 12 9 12 5 11 18 23 18-23 5-11 9-12 8-12-1-1 9-15-25 3Z"/>'+
      wing+'<g transform="translate(100 0) scale(-1 1)">'+wing+'</g>'+
      '<path fill="'+shadow+'" stroke="'+c+'" stroke-width="2.6" d="M50 6 27 17l6 37 17 23 17-23 6-37Z"/>'+
      '<path fill="#101d2b" d="M50 10 31 19l5 32 14 20 14-20 5-32Z"/>'+
      (tier>3?'<path fill="'+c+'" d="M50 11l13 11-13 19-13-19Z"/>':'')+
      '<path fill="#fffbe6" d="M50 13 54 26l10 7v4l-11-3-1 5 4 4-6-1-6 1 4-4-1-5-11 3v-4l10-7Z"/>'+
      Array.from({length:division},(_,n)=>'<path fill="'+c+'" transform="translate(0 '+(7*n)+')" d="M37 43l13 5 13-5-2 5-11 5-11-5Z"/>').join('')+
      '<path fill="#fff" opacity=".14" d="M50 6 27 17l6 37 17 23Z"/>'+
      (tier>=5?'<path fill="#fff2b2" d="m38 7 8 2 4-9 4 9 8-2-5 9H43Z"/>':'')+'</svg>';
  }
  function reward(s,live=false){
    if(!s||!s.ended||s.reason==='left'||s.reason==='offline'||s.reason==='abandon'&&!s.u.kills||s.time<1)return 0;
    // A wingman can win a team round while the pilot stays parked, and
    // the first gate may line up on entry. Neither alone earns activity XP.
    if(s.u.commanded===false&&!s.u.kills)return 0;
    const circuit=s.mode==='circuit';
    const activity=circuit?clean(s.passed)*6+clean(s.perfect)*4:
      clean(s.u.kills)*(live?45:24)+clean(s.u.captures)*(live?105:75)+Math.min(50,clean(s.hits)*2)+Math.min(30,clean(s.dodges)*5);
    if(!activity&&!s.win)return 0;
    const factor=live?1.2:[.85,1,1.2][s.level]||1;
    return Math.min(750,Math.round((activity+20+(s.win?80:0))*factor));
  }
  const api={steps,names,clean,info,patch,journal,reward};
  root.WingCareer=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
