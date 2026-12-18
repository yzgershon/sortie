'use strict';
// No camera hardware or notebook reader is used in this suite.
const assert=require('node:assert/strict'),{browser}=require('./support.cjs');
(async()=>{
 const b=await browser({camera:true});let n=0;
 async function check(name,test){assert.ok(await b.ev(test),name);console.log(++n,name);}
 const live=()=>b.until("!!document.querySelector('[data-mode=live]')");
 try{
  await b.ev(`window.stillShots=0;window.constraints=[];window.nativeClicks=0;
    const devices=navigator.mediaDevices;
    const openCamera=devices.getUserMedia.bind(devices);
    devices.getUserMedia=async config=>{
      window.requested=config;
      const source=await openCamera(config);
      const track=source.getVideoTracks()[0];
      track.getCapabilities=()=>({focusMode:['continuous','single-shot'],pointsOfInterest:true,torch:true});
      track.applyConstraints=async change=>{constraints.push(change.advanced[0])};
      return source;
    };
    window.ImageCapture=class {
      async getPhotoCapabilities(){return {imageWidth:{max:3600},imageHeight:{max:2700}}}
      async takePhoto(sizes){
        stillShots++;window.outputSize=sizes;
        const c=document.createElement('canvas');c.width=3600;c.height=2700;
        let ctx=c.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,c.width,c.height);
        return await new Promise(resolve=>c.toBlob(resolve,'image/jpeg'));
      }
    };
    window.pickPortrait=async()=>{
      let c=document.createElement('canvas'),ctx=c.getContext('2d');c.width=720;c.height=440;
      const g=ctx.createLinearGradient(0,0,720,440);g.addColorStop(0,'#274caf');g.addColorStop(1,'#45b69c');ctx.fillStyle=g;ctx.fillRect(0,0,720,440);
      let dt=new DataTransfer();dt.items.add(new File([await new Promise(r=>c.toBlob(r))],'portrait.png',{type:'image/png'}));
      let file=document.querySelector('#profileFile');file.files=dt.files;file.dispatchEvent(new Event('change'));
    };
    Store.set('pilotProfile',{name:'Y',callsign:'TEST',focus:'private'});
    Store.set('startDismissed',true); Store.set('installDismissed',true);
  `);
  await b.click('#tabbar [href="#/scan"]');await live();
  await check('high resolution, native resize and autofocus requested',"requested.video.width.ideal>=3840 && !requested.audio && constraints[0].focusMode==='continuous'");
  await b.ev(`window.tap=(x,y)=>{const el=document.querySelector('.capture__finder'),r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.x+r.width*x,clientY:r.y+r.height*y}))};tap(.4,.5)`);
  await check('focus maps tap into the uncropped frame',`constraints.some(x=>x.focusMode==='single-shot'&&Math.abs(x.pointsOfInterest[0].x-.4)<.01&&Math.abs(x.pointsOfInterest[0].y-.5)<.01)`);
  await b.ev("tap(.5,.01)");
  await check('letterbox taps ignored', 'constraints.length===2');
  await b.shot('v36-focus');
  await b.ev("let shutter=document.querySelector('[data-shutter]');shutter.click();shutter.click()");
  await b.until("document.querySelector('.scan__photo').naturalWidth===2400");
  await check('one full still instead of a video frame',`(()=>{const c=document.createElement('canvas'),ctx=c.getContext('2d');ctx.drawImage(document.querySelector('.scan__photo'),0,0);return ctx.getImageData(0,0,1,1).data[0]>245 && outputSize.imageWidth===3600 && stillShots===1 && !Store.readDraft()})()`);
  await b.click('[data-camera-back]');await live();
  await b.ev("document.querySelector('[data-native-camera]').click=()=>{nativeClicks++}");
  await b.click('[data-device-camera]');
  await check('native camera shortcut releases stream', "nativeClicks===1&&!document.querySelector('.capture video').srcObject");
  await b.click('[data-camera-start]');await live();
  await b.ev("ImageCapture.prototype.takePhoto=()=>new Promise(r=>window.finish=r)");
  await b.click('[data-shutter]');await b.until("typeof finish==='function'");await b.route('settings','.theme-grid');
  await b.ev("finish(new Blob())");
  await check('late photo cannot escape capture screen', "!Store.readDraft()&&!document.querySelector('.scan__photo')");
  await b.click('[data-theme-set=black]');
  await check('pure black page and status bar', "getComputedStyle(document.body).backgroundColor==='rgb(0, 0, 0)'&&document.querySelector('meta[name=theme-color]').content==='#000000'");
  await b.ev("document.querySelector('.theme-grid').scrollIntoView({block:'center'})");await b.shot('v36-black-settings');
  await b.click('[data-act=profile]');await b.until("!!document.querySelector('#profileFile')");
  await b.ev('pickPortrait()');await b.until("!!document.querySelector('.profile-crop')");
  await b.type('.profile-zoom input','1.4');await b.shot('v36-crop');await b.click('#sheet [data-act="0"]');
  await check('thumbnail is private and valid', `Store.validPhoto(Store.settings().pilotProfile.photo)&&Store.privateItems(Store.accountData()).some(p=>p.id==='pilotProfile'&&p.value.photo)&&!Store.validPhoto('https://example.org/t.jpg')`);
  await b.type('#pilotName','Yishai');await b.route('home');
  await b.until("document.querySelector('.pilot-avatar img').naturalWidth===320");
  await b.shot('v36-black-home');await b.ev('window.oldPortrait=true');await b.send('Page.reload');
  await b.until("!window.oldPortrait&&document.querySelector('.pilot-avatar img').naturalWidth===320");
  await check('edited profile, theme and backup retain photo', `document.documentElement.dataset.theme==='black'&&Store.settings().pilotProfile.name==='Yishai'&&JSON.parse(Store.toJSON()).preferences.pilotProfile.photo===Store.settings().pilotProfile.photo`);
  await b.click('.pilot-avatar');await b.until("!!document.querySelector('[data-remove-photo]')");await b.shot('v36-profile');
  await b.click('[data-remove-photo]');await b.route('home');
  await check('remove restores initial and preserves other fields',"document.querySelector('.pilot-avatar__i').textContent==='Y'&&!Store.settings().pilotProfile.photo&&Store.settings().pilotProfile.focus==='private'");
  assert.deepEqual(b.errors,[]);console.log(n+' camera and portrait checks passed');
 }finally{b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
