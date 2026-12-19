/* Local Web Audio mixer. A gesture unlocks the context. No microphone,
   speech service, network call or data from the journal is involved. */
(function(root){
  'use strict';
  const {min,max,PI}=Math;
  const clamp=(v,def)=>Number.isFinite(v)?max(0,min(100,v))/100:def;
  function sound(){
    let audio,master,bus,fx,radio,cabin,air,rumble,roar,whine,noise,enabled=false,active=false;
    let voice=null,line=null,alarm=0,lastRadio=-10,priority=0,endedAt=0,decode;
    let flight=null,low=false,lastTick=-1,lastBoost=false,lastDead=false,lock=false;
    let mix={fx:.78,radio:true,voice:.93};
    const rng=root.WingSim.rng(8131),history={},last={},osc=[];
    function gain(destination,level){
      const node=audio.createGain();node.gain.value=level;node.connect(destination);return node;
    }
    function smooth(param,value,seconds=.06,when=audio.currentTime){
      param.setTargetAtTime(value,when,seconds);
    }
    function filter(type,hz,q,out){
      const f=audio.createBiquadFilter();
      f.type=type;f.frequency.value=hz;f.Q.value=q;f.connect(out);return f;
    }
    function soundbed(type,freq,q,volume,rate){
      const amp=gain(cabin,volume),f=filter(type,freq,q,amp);
      const source=audio.createBufferSource();
      source.buffer=noise;source.playbackRate.value=rate;source.loop=true;source.connect(f);source.start(0,rng()*2);
      return {f,amp:amp.gain};
    }
    function init(){
      const Audio=root.AudioContext||root.webkitAudioContext;
      if(!Audio)return false;
      audio=new Audio({latencyHint:'interactive'});
      const limiter=audio.createDynamicsCompressor();
      limiter.threshold.value=-14;limiter.ratio.value=4;limiter.knee.value=10;
      limiter.attack.value=.004;limiter.release.value=.19;limiter.connect(audio.destination);
      master=gain(limiter,0);
      radio=gain(master,mix.radio?mix.voice:0);
      fx=gain(master,mix.fx);
      bus=gain(fx,1);
      cabin=filter('lowpass',5800,.33,bus);
      noise=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate);
      const samples=noise.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=rng()*2-1;
      air=soundbed('bandpass',960,.58,.084,.97);
      roar=soundbed('lowpass',264,.6,.37,.71);
      rumble=soundbed('bandpass',96,1.14,.48,1.12);
      whine=soundbed('bandpass',1400,13,.07,.84);
      // Slightly detuned compressor harmonics under the broad air noise.
      for(const [ratio,volume] of [[1,.026],[1.033,.016],[2.006,.007],[8.12,.0035],[11.04,.0029]]){
        const node=audio.createOscillator();node.frequency.value=ratio*91;
        node.connect(gain(cabin,volume));node.start();osc.push({node,ratio});
      }
      return true;
    }
    function preload(){
      const bank=root.WingRadio;
      if(!audio||!bank||decode||!mix.radio)return;
      const current=audio;
      // Decode the single mono recording only after opting into sound.
      decode=Promise.resolve().then(()=>{
        const raw=atob(bank.mp3),bytes=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
        return current.decodeAudioData(bytes.buffer);
      }).then(buffer=>{if(audio===current)voice=buffer;}).catch(()=>{decode=null;});
    }
    function silence(){
      if(line){try{line.stop();}catch(_){}line=null;}
      if(audio){bus.gain.cancelScheduledValues(audio.currentTime);smooth(bus.gain,1,.045);}
      lastRadio=-10;endedAt=priority=0;
    }
    function prefs(value={}){
      mix={fx:clamp(value.fx,.78),radio:value.radio!==false,voice:clamp(value.voice,.93)};
      if(!audio)return;
      if(!mix.radio)silence();
      smooth(fx.gain,mix.fx);
      smooth(radio.gain,mix.radio?mix.voice:0);
      if(enabled)preload();
    }
    function level(play){
      active=!!play;
      if(!audio)return;
      const now=audio.currentTime;
      master.gain.cancelScheduledValues(now);
      if(!active)silence();
      smooth(master.gain,enabled&&active ? .79 : 0,.023);
      smooth(bus.gain,1,.1);
    }
    function set(on){
      try{
        if(on&&!audio&&!init())return false;
        if(on){audio.resume().catch(()=>{});preload();}
        else silence();
        enabled=!!on;level(active);
      }catch(_){enabled=false;}
      return enabled;
    }
    function envelope(dest,time,attack,duration,amplitude){
      const g=gain(dest,0);
      g.gain.setValueAtTime(.00001,time);
      g.gain.exponentialRampToValueAtTime(amplitude,time+attack);
      g.gain.exponentialRampToValueAtTime(.00001,time+duration);
      return g;
    }
    function tone(hz,end,len,amp,delay=0,type='sine',out=fx){
      const t=audio.currentTime+delay,osc=audio.createOscillator();
      osc.type=type;osc.frequency.setValueAtTime(hz,t);
      osc.frequency.exponentialRampToValueAtTime(end,t+len);
      osc.connect(envelope(out,t,.006,len,amp));osc.start(t);osc.stop(t+len+.01);
    }
    function wash(hz,end,len,amp,delay=0,type='lowpass',q=.69,attack=.006){
      const t=audio.currentTime+delay,source=audio.createBufferSource();source.buffer=noise;
      const f=filter(type,hz,q,envelope(cabin,t,attack,len,amp));
      f.frequency.setValueAtTime(hz,t);f.frequency.exponentialRampToValueAtTime(end,t+len);
      source.connect(f);source.start(t,rng()*.9);source.stop(t+len+.005);
    }
    function call(key,importance=1,delay=0){
      const clips=root.WingRadio?.clips?.[key];
      if(!voice||!enabled||!active||!mix.radio||mix.voice===0||!clips)return;
      const t=audio.currentTime+delay;
      if((priority>=importance&&t<endedAt+.22)||(importance<3&&t<lastRadio+2.15))return;
      if(line&&t<endedAt){try{line.stop(t);}catch(_){}}
      const i=history[key]==null?Math.floor(rng()*clips.length):(history[key]+1)%clips.length;
      history[key]=i;
      const [start,length]=clips[i];
      line=audio.createBufferSource();line.buffer=voice;
      line.connect(radio);line.start(t,start,length);
      priority=importance;lastRadio=t;endedAt=t+length;
      bus.gain.cancelScheduledValues(audio.currentTime);
      smooth(bus.gain,.49,.025,t);smooth(bus.gain,1,.16,endedAt);
    }
    function comm(key,data){
      if(key==='stolen')return call(data?.ours===false?'lostFlag':'stolen',3);
      if(key==='captured')return call(data?.ours===false?'against':'captured',3);
      if(['lostFlag','kill','launch','returned','dodge'].includes(key))return call(key,2);
      if(key==='warning'||key==='down')return call(key,4);
      if(key==='locked'||key==='damage')return call(key);
    }
    function play(key,data){
      if(!enabled||!active||!audio)return;
      const now=audio.currentTime;
      const interval={damage:.28,hit:.12,boom:.18,gun:.046,locked:.4,warning:.48}[key];
      if(interval&&now-(last[key]??-10)<interval)return;
      last[key]=now;
      if(key==='encounter'){
        silence();flight=null;lastTick=-1;lastBoost=lastDead=lock=false;alarm=low=0;
        wash(2800,85,1.13,.65);tone(160,36,.91,.34);
        return;
      }
      comm(key,data);
      switch(key){
        case 'gun':
          wash(6000,720,.063,.37);wash(1220,190,.19,.87,0,'bandpass',.82);
          wash(890,270,.34,.29,.045);tone(134+rng()*40,44,.135,.22,0,'sine',cabin);break;
        case 'boom':
          wash(3900,680,.32,.66);wash(1210,90,1.84,1.21,0,'lowpass',.81,.018);
          tone(118,26,1.39,.49,.01,'sine',cabin);wash(780,83,1.3,.58,.16);
          if(data===true)call('down',4);break;
        case 'warning':tone(937,937,.19,.097);tone(702,702,.22,.086,.085);break;
        case 'hit':wash(4600,880,.09,.24);tone(1245,884,.092,.04);break;
        case 'kill':tone(796,790,.12,.063);tone(1260,1420,.22,.061,.085);break;
        case 'jam':tone(290,128,.24,.1,.03,'triangle');break;
        case 'perfect':tone(1240,1470,.25,.072,.14);break;
        case 'gate':wash(2200,110,.62,.28);tone(572,720,.21,.11);tone(840,1010,.25,.095,.093);break;
        case 'launch':
          wash(6870,1350,.53,.52);wash(3610,135,1.63,.95,.027,'lowpass',.65,.06);
          tone(540,81,.72,.089,0,'triangle',cabin);break;
        case 'mistimed':wash(3400,120,.55,.81);tone(198,49,.58,.2);break;
        case 'damage':wash(2960,260,.33,.65);tone(435,56,.25,.23);wash(5500,690,.19,.2,.098);break;
        case 'flare':case 'decoy':
          for(let i=0;i<4;i++){wash(5600,590,.29,.33,.057*i);tone(284,81,.107,.13,.057*i,'triangle',cabin);}
          wash(3800,950,.89,.15,.045);break;
        case 'roll':wash(2040,244,1.1,.55,.08,'bandpass',.8,.13);break;
        case 'locked':tone(1220,1220,.23,.105);tone(1220,1220,.24,.09,.147);break;
        case 'earned':case 'captured':tone(684,760,.27,.08);tone(980,1120,.32,.1,.11);break;
        case 'support':case 'stolen':tone(530,1010,.42,.098,0,'triangle');break;
        case 'go':tone(625,1190,.285,.083);break;
        case 'count':tone(557,540,.17,.09);break;
        case 'click':wash(1100,262,.11,.25);break;
      }
    }
    function engine(s,o={}){
      if(!audio||!enabled||!active)return;
      const t=audio.currentTime,j=s.u,seat=o.enter??Number(!!o.cockpit);
      if(flight!==s||s.tick<lastTick){
        flight=s;lastTick=-1;low=false;lock=false;lastDead=false;
        call(s.mode==='circuit'?'circuit':'go',2);
      }
      const speed=min(1,j.speed/305),thrust=j.respawn ? .2 : j.boost?1:speed*.71+.14;
      const bank=Math.abs(j.turn||0)+Math.abs(j.climb||0);
      const base=(j.plane===4?67:j.plane===5?58:51)+thrust*64;
      smooth(cabin.frequency,6500-seat*4840,.18);
      smooth(air.f.frequency,470+speed*1490+bank*165,.16);
      smooth(air.amp,(.034+.148*speed*speed+bank*.038)*(1-seat*.68),.14);
      smooth(rumble.f.frequency,47+thrust*73,.12);smooth(rumble.amp,.27+thrust*.49,.23);
      smooth(roar.f.frequency,158+thrust*420,.22);smooth(roar.amp,(.15+thrust*.43)*(1-seat*.39),.14);
      smooth(whine.f.frequency,530+thrust*1220,.27);smooth(whine.amp,.04+thrust*.11,.12);
      for(const {node,ratio} of osc)smooth(node.frequency,base*ratio,.32);
      if(j.boost&&!lastBoost){wash(1140,260,.88,.63);tone(97,42,.66,.123,0,'sine',cabin);}
      if(o.input?.brake&&!last.brake)wash(1870,890,.72,.28,0,'bandpass',1.2,.085);
      last.brake=o.input?.brake;lastBoost=j.boost;
      if(s.warning){
        if(!lock)play('warning');
        if(t>alarm){
          alarm=t+(s.warning.eta!=null&&s.warning.eta<1.4 ? .216 : .47);
          tone(935,927,.106,.058);
        }
      }
      lock=!!s.warning;
      if(j.respawn&&!lastDead&&s.mode!=='circuit')call('down',4);
      if(!j.respawn&&lastDead&&s.points)call('reset',1);
      lastDead=!!j.respawn;
      if(lastTick<248&&s.tick>=248&&s.points)call(s.flags?'goFlag':'wing');
      if(s.mode==='circuit'&&s.gate!==last.gate){
        if(s.gate===s.goal-1)call('last',2);
        else if(s.gate===Math.floor(s.goal*.5))call('half');
        else if(s.gate===2)call('focus');
        last.gate=s.gate;
      }
      if(j.fit&&j.gas<.16&&!low){low=true;call('low');}
      if(j.gas>.34)low=false;
      const score=s.points?s.points[0]:j.kills;
      if(s.mode!=='circuit'&&score>0&&score!==last.score){
        if(score===s.goal-1)call('final',1);
        else if(s.points&&score===s.points[1]+1)call('lead');
      }
      last.score=score;lastTick=s.tick;
    }
    function finish(win,tied,promoted){
      if(!audio||!enabled)return;
      level(true);
      const phrase=tied?[392,294,392]:win?[294,440,587,740]:[330,294,220];
      phrase.forEach((n,i)=>tone(n,n,.39,.098,.12+.105*i,'triangle'));
      if(promoted)[587,740,880,1175].forEach((n,i)=>tone(n,n,.42,.071,1.12+i*.081));
      if(!tied)call(win?(flight?.mode==='circuit'?'finish':'victory'):'defeat',5,.26);
      smooth(master.gain,0,.06,audio.currentTime+2.16);active=false;
    }
    function preview(channel){
      if(!audio||!enabled||active)return;
      if(channel==='radio'){
        const current=audio;
        const start=()=>{
          if(!voice||!enabled||active||audio!==current||!mix.radio||mix.voice===0)return;
          level(true);call('wing',5);smooth(master.gain,0,.04,audio.currentTime+1.85);active=false;
        };
        if(voice)start();else if(decode)decode.then(start);
        return;
      }
      level(true);
      tone(539,756,.17,.099);tone(767,1090,.27,.089,.108);
      smooth(master.gain,0,.04,audio.currentTime+.55);active=false;
    }
    return {set,prefs,level,play,engine,finish,preview,
      close(){
        if(audio){silence();enabled=active=false;audio.close().catch(()=>{});audio=voice=decode=null;}
      }
    };
  }
  root.WingSound=sound;
})(window);
