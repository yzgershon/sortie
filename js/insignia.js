/* Decorative, non-official Sortie patches. A patch is computed from the
   same rounded hours the viewer can already see. No new journal fields. */
(function (g) {
  'use strict';
  const steps = [0, 100, 250, 500, 750, 1000, 1500];
  const color = ['#81c6ed','#64dbce','#99b8ff','#f3b87a','#9adaff','#f7d16c','#f8dec5'];
  const back = ['#21466a','#125450','#344e79','#784036','#184477','#5f4624','#583956'];
  const craft = ['f16','f15','f16','f16','f15','f35','f35'];
  function info(tenths) {
    const index=steps.reduce((n,v,i)=>tenths>=v?i:n,0);
    return {index,name:T.patchNames[index],next:T.patchNames[index+1],start:steps[index],
      color:color[index],to:steps[index+1],kind:craft[index]};
  }
  function patch(tenths) {
    const {index,color:tone,kind}=info(tenths);
    const jet=Visuals.jetPath(kind);
    let ticks='';
    for(let i=0;i<=index;i++){
      ticks+='<path transform="rotate('+((i-index/2)*12)+' 50 50)" d="M50 10l2 3-2 3-2-3Z" fill="'+tone+'"/>';
    }
    return '<svg class="wing-patch" viewBox="0 0 100 100" aria-hidden="true" focusable="false">'+
      '<circle cx="50" cy="50" r="49" fill="#08182b" stroke="#ffffff3b"/>'+
      '<circle cx="50" cy="50" r="45.4" fill="none" stroke="'+tone+'" stroke-dasharray="2 1.8" stroke-width="2"/>'+
      '<circle cx="50" cy="50" r="40.9" fill="'+back[index]+'" stroke="'+tone+'" stroke-width="1.4"/>'+
      '<path fill="#0a1d32" d="M10 55 26 40l8 7 15-16 13 12 8-8 20 24Q81 91 50 91 17 88 10 55"/>'+
      '<path d="m15 58 12-14 7 7 15-16 13 13 8-9 16 19-17-12-6 8-14-9-14 12-9-6Z" fill="'+tone+'" opacity=".45"/>'+
      '<path d="m16 68 26-13 1 4-24 13zm7 9 20-15 1 4-17 14zm61-9L58 55l-1 4 24 13zm-7 9L57 62l-1 4 17 14z" fill="'+tone+'"/>'+
      '<path d="'+jet+'" transform="translate(20 19) scale(.60)" fill="#faf8e9" stroke="#0d2338" stroke-width="3" stroke-linejoin="round"/>'+
      '<path d="m46 81 4 6 4-6z" fill="'+tone+'"/>'+ticks+'</svg>';
  }
  function formation() {
    const d=Visuals.jetPath('f15');
    return '<svg viewBox="0 0 70 32" class="wing-formation" aria-hidden="true">'+
      '<path fill="currentColor" d="'+d+'" transform="translate(25 0) scale(.20)"/>'+
      [0,1].map(i=>'<path fill="currentColor" d="'+d+'" transform="translate('+(i?49:6)+' 14) scale(.15)"/>').join('')+
      '<path d="M34 21v10m2-10v10M13.5 30v2m43-2v2" stroke="currentColor" opacity=".55"/></svg>';
  }
  function nextText(tenths) {
    const p=info(tenths);
    return p.to?T.patchNext(p.next,((p.to-tenths)/10).toFixed(1)):T.patchComplete;
  }
  function explain(tenths,show) {
    const current=info(tenths);
    const body='<div class="wing-explain">'+patch(tenths)+'<strong>'+current.name+'</strong>'+
      '<span>'+nextText(tenths)+'</span></div><ol class="wing-steps">'+steps.map((v,i)=>
      '<li'+(i===current.index?' aria-current="step"':'')+'>'+patch(v)+'<span>'+T.patchNames[i]+
      '</span><span dir="ltr">'+(v/10)+'h</span>'+(i<=current.index?icon('check'):icon('lock'))+'</li>').join('')+'</ol>';
    show({title:T.patchTitle,text:T.patchHint,body,actions:[{label:T.friendClose,cls:'btn--glass'}]});
  }
  g.Insignia={info,patch,nextText,formation,explain};
})(window);
