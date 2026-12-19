// One physical keyboard shared by two players. Keep the on-screen guide
// and allowed movement and action keys identical in both local demos.
(function(g){
  'use strict';
  const bindings=[
    {KeyW:'ArrowUp',KeyA:'ArrowLeft',KeyS:'ArrowDown',KeyD:'ArrowRight',KeyF:'Enter',KeyG:'Space',
      KeyE:'KeyW',KeyQ:'KeyS',KeyR:'KeyF',KeyT:'KeyD',KeyV:'KeyV'},
    {ArrowUp:'ArrowUp',ArrowLeft:'ArrowLeft',ArrowDown:'ArrowDown',ArrowRight:'ArrowRight',Enter:'Enter',Space:'Space',
      Comma:'KeyF',Period:'KeyD',BracketLeft:'KeyS',BracketRight:'KeyW',Slash:'KeyV'}
  ];
  function help(seat){
    return [[seat?'↑ ↓ ← →':'W A S D','כיוון המטוס'],[seat?'Enter':'F','תותח. החזיקו לירי רצוף'],
      [seat?'Space':'G','החזיקו לנעילה ושחררו כשהטבעת ירוקה'],[seat?',':'R','פיזור נורים'],[seat?'.':'T','גלגול'],
      [seat?'] / [':'E / Q','מבער ובלם'],[seat?'/':'V','החלפת מבט']].map(([key,text])=>[key,g.WingLanguage?.t(text)||text]);
  }
  function view(state,seat){
    const other=1-seat;
    return {readyMe:state.ready?.[seat]!=null,readyOther:state.ready?.[other]!=null,plane:state.ready?.[seat],
      otherGone:state.closed?.[other],asked:state.again?.[seat],invited:state.again?.[other]};
  }
  const pad=i=>({x:i.x,y:i.y,roll:i.roll,fire:i.fire,lock:i.lock,flare:i.flare,boost:i.boost,brake:i.brake,digital:i.digital});
  const seatFor=code=>bindings.findIndex(b=>Object.hasOwn(b,code));
  g.DuelControls={bindings,help,view,pad,seatFor};
})(window);
