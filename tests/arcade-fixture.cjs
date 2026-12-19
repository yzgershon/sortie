'use strict';
// Test harness only. Drive the real fixed-step simulation, compressing the
// wait between animation frames in a disposable local Chrome origin.
async function finishRound(page,fire) {
  await page.until("!!document.querySelector('.ak[data-phase=hangar]')",10000);
  await page.ev(`(()=>{
    const sim=window.WingSim,step=sim.tick;
    // A stationary trigger in an untimed random free-for-all can finish
    // with zero hits. Steer the test pilot toward a live target instead.
    function pursue(s){
      const u=s.u,f=sim.axesOf(u)[2];
      if(u.respawn)return {};
      const cost=j=>{const d=sim.sub(j.p,u.p);return sim.length(d)+2400*(1-sim.dot(sim.unit(d),f));};
      const j=s.enemies.filter(j=>!j.respawn&&!j.safe).sort((a,b)=>cost(a)-cost(b))[0];
      if(!j)return {x:.8,brake:true};
      const d=sim.sub(j.p,u.p),range=sim.length(d);
      const [x,y,z]=sim.sub(sim.lead({j,d,range}),u.p);
      const yaw=sim.wrap(Math.atan2(x,z)-u.yaw),pitch=Math.atan2(y,Math.hypot(x,z))-u.pitch;
      return {x:sim.clamp(yaw*2.8,-1,1),y:sim.clamp(pitch*4,-1,1),brake:Math.abs(yaw)>.58,
        boost:range>1400,fire:range<1180&&Math.abs(yaw)<.08&&Math.abs(pitch)<.08,
        lock:u.lock<1&&range>550,flare:!!s.warning?.dial?.ok};
    }
    sim.tick=(state,input)=>{
      const quick=state.format==='quick'&&${!!fire};
      for(let i=0;!state.ended&&i<(quick?450:120);i++)step(state,quick?pursue(state):{...input,fire:${!!fire}});
      if(state.ended){
        sim.tick=step;
        window.finishedRound={seed:state.seed,mode:state.mode,score:state.score,ticks:state.tick,kills:state.u.kills};
      }
    };
  })()`);
  await page.click('[data-ak=start]');
  await page.until("!!document.querySelector('.ak[data-phase=result]')",18000).catch(async e=>{
    console.log(await page.ev("({phase:document.querySelector('.ak')?.dataset.phase,ticks:window.currentFlight?.tick,finished:window.finishedRound,playback:!!document.querySelector('.ak-replay-strip')})"));
    throw e;
  });
  return page.ev('finishedRound');
}
module.exports={finishRound};
