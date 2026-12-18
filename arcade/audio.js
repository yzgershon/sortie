/* Original synthesized sounds. No permission or media file is needed.
   Initialize inside a gesture only. Audio is optional and defaults to muted. */
(function (root) {
  'use strict';
  function sound() {
    let audio,volume,motor,wind,loop,buffer,enabled=false,active=false,alarm=0;
    function init() {
      const Audio=root.AudioContext||root.webkitAudioContext;
      if(!Audio)return false;
      audio=new Audio();
      volume=audio.createGain();
      volume.gain.value=0;volume.connect(audio.destination);
      const n=audio.sampleRate*2;
      buffer=audio.createBuffer(1,n,audio.sampleRate);
      const samples=buffer.getChannelData(0),rand=root.WingSim.rng(5511);
      for(let i=0;i<n;i++)samples[i]=rand()*2-1;
      loop=audio.createBufferSource();loop.buffer=buffer;loop.loop=true;
      wind=audio.createBiquadFilter();wind.type='lowpass';wind.frequency.value=470;
      wind.Q.value=.37;
      const gain=audio.createGain();gain.gain.value=.31;
      loop.connect(wind);wind.connect(gain);gain.connect(volume);
      motor=audio.createOscillator();motor.type='triangle';
      const mix=audio.createGain();mix.gain.value=.027;
      motor.connect(mix);mix.connect(volume);motor.frequency.value=116;
      motor.start();loop.start();return true;
    }
    function set(on) {
      try{
        if(on&&!audio&&!init())return false;
        if(on)audio.resume().catch(()=>{});
        enabled=!!on;level(active);
      } catch(_){enabled=false;}
      return enabled;
    }
    function level(play) {
      active=play;
      if(audio){
        volume.gain.cancelScheduledValues(audio.currentTime);
        volume.gain.setTargetAtTime(enabled&&active?.51:0,audio.currentTime,.038);
      }
    }
    function blip(hz,end,duration,amp,wave='sine',offset=0) {
      if(!enabled||!active||!audio)return;
      const t=audio.currentTime+offset;
      const node=audio.createOscillator();node.type=wave;
      node.frequency.setValueAtTime(hz,t);node.frequency.exponentialRampToValueAtTime(end,t+duration);
      const g=audio.createGain();
      g.gain.setValueAtTime(.0001,t);
      g.gain.exponentialRampToValueAtTime(amp,t+.012);
      g.gain.exponentialRampToValueAtTime(.0001,t+duration);
      node.connect(g);g.connect(volume);node.start(t);node.stop(t+duration+.02);
    }
    function rush(start,end,duration,amp) {
      if(!enabled||!active||!audio)return;
      const t=audio.currentTime,node=audio.createBufferSource();
      node.buffer=buffer;const f=audio.createBiquadFilter(); f.type='lowpass';
      f.frequency.setValueAtTime(start,t);f.frequency.exponentialRampToValueAtTime(end,t+duration);
      const g=audio.createGain();g.gain.setValueAtTime(amp,t);
      g.gain.exponentialRampToValueAtTime(.0001,t+duration);
      node.connect(f);f.connect(g);g.connect(volume);node.start(t);node.stop(t+duration+.02);
    }
    function play(k) {
      if(!enabled||!active)return;
      switch(k){
        case 'encounter':rush(2300,190,.94,.52);blip(180,31,.96,.44,'triangle');blip(88,46,.64,.24,'sine',.26);break;
        case 'kill':rush(2700,390,.5,.24);blip(870,580,.16,.12);blip(1060,1450,.26,.1,'sine',.105);break;
        case 'end':blip(184,42,.58,.35,'triangle');break;
        case 'gun': rush(2850,130,.155,.38);blip(148,42,.14,.28,'triangle');break;
        case 'boom': rush(1520,160,1.48,1);blip(125,24,1.27,.6);break;
        case 'warning': blip(860,600,.27,.15);break;
        case 'hit': blip(1600,860,.092,.11);break;
        case 'jam': blip(265,104,.28,.17,'triangle');break;
        case 'decoy': rush(2400,620,.36,.19);break;
        case 'perfect': blip(1230,1480,.25,.09,'sine',.18);break;
        case 'gate': blip(588,730,.19,.17);blip(880,1100,.25,.14,'sine',.1);break;
        case 'launch': rush(6100,130,.92,.55);blip(810,79,.77,.14,'triangle');break;
        case 'damage': rush(1180,148,.58,.6);break;
        case 'flare': case 'roll': rush(3520,373,.56,.39);break;
        case 'locked': blip(1320,1320,.2,.14);blip(1320,1320,.23,.15,'sine',.15);break;
        case 'earned': blip(680,740,.25,.12);blip(950,1180,.35,.17,'sine',.10);break;
        case 'support': blip(506,1110,.40,.14,'triangle');break;
        case 'go': blip(496,992,.35,.17);break;
        case 'count': blip(511,504,.18,.12);break;
      }
    }
    return {
      set,level,play,
      finish(win,tied,promoted){
        if(!enabled||!audio)return;
        level(true);
        const now=audio.currentTime;
        wind.frequency.setTargetAtTime(130,now,.19);
        motor.frequency.setTargetAtTime(36,now,.22);
        const phrase=tied?[294,392]:win?[294,440,587,740]:[330,294,220];
        phrase.forEach((n,i)=>blip(n,n,.39,.12,'triangle',.18+.105*i));
        if(promoted)[587,740,880,1175].forEach((n,i)=>blip(n,n,.42,.092,'sine',.96+i*.081));
        volume.gain.setTargetAtTime(0,now+(promoted?1.61:1.05),.08);
        active=false;
      },
      engine(s) {
        if(!audio||!enabled||!active)return;
        const t=audio.currentTime;
        motor.frequency.setTargetAtTime(47+s.u.speed*.38,t,.14);
        wind.frequency.setTargetAtTime((s.u.boost?600:185)+s.u.speed*2.6,t,.18);
        if(s.warning&&t>alarm){
          alarm=t+(s.warning.eta!=null&&s.warning.eta<1.4?.165:.42);play('warning');
        }
      },
      close(){if(audio){audio.close().catch(()=>{});audio=null;}}
    };
  }
  root.WingSound=sound;
})(window);
