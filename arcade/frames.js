/* Private rooms send twenty snapshots per second. Omit repeated keys,
   keep the server's full numeric precision and leave legacy rooms alone. */
(function(root){
  'use strict';
  const common='p turn climb keyTurn keyLift yaw pitch bank recoverRoll speed plane health kills boost heat cooling lock spin rollRate rollWait ammo reload flareCount flareWait missiles missileWait auto near commanded respawn safe fuel gunHeat jammed locked loss'.split(' ');
  const race=common.concat('gate','perfect','chain','recovering','missed');
  function pack(frame){
    const keys=frame.kind==='circuit'?race:common;
    return {...frame,layout:1,pilots:frame.pilots.map(p=>keys.map(k=>p[k]??null))};
  }
  function unpack(frame){
    if(frame.layout==null)return frame;
    if(frame.layout!==1)throw Error('Unknown flight data layout');
    const keys=frame.kind==='circuit'?race:common;
    const {layout,pilots,...data}=frame;
    return {...data,pilots:pilots.map(row=>{
      if(!Array.isArray(row)||row.length!==keys.length)throw Error('Incomplete pilot data');
      const p={};
      for(let i=0;i<keys.length;i++)if(row[i]!==null)p[keys[i]]=row[i];
      return p;
    })};
  }
  const api={pack,unpack};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.WingFrames=api;
})(typeof window==='undefined'?globalThis:window);
