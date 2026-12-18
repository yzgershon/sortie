'use strict';
// Test harness only. Drive the real fixed-step simulation, compressing the
// wait between animation frames in a disposable local Chrome origin.
async function finishRound(page,fire) {
  await page.until("!!document.querySelector('.ak[data-phase=hangar]')",10000);
  await page.ev(`(()=>{
    const sim=window.WingSim,step=sim.tick;
    sim.tick=(state,input)=>{
      for(let i=0;!state.ended&&i<(state.format==='quick'?600:120);i++)step(state,{...input,fire:${!!fire}});
      if(state.ended){
        sim.tick=step;
        window.finishedRound={seed:state.seed,mode:state.mode,score:state.score,ticks:state.tick,kills:state.u.kills};
      }
    };
  })()`);
  await page.click('[data-ak=start]');
  await page.until("!!document.querySelector('.ak[data-phase=result]')",18000);
  return page.ev('finishedRound');
}
module.exports={finishRound};
