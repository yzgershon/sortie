// Chrome supplies synthetic frames only. No credentials, device or paid reader.
'use strict';
const assert = require('node:assert/strict');
const {browser} = require('./support.cjs');
(async () => {
  const b = await browser({camera:true});
  let count = 0;
  const check = async (label, expression) => {
    assert.ok(await b.ev(expression), label);
    console.log(++count, label);
  };
  const scan = '#tabbar [href="#/scan"]';
  const live = () => b.until("!!document.querySelector('.capture[data-mode=live]')");
  const shutter = async () => {
    await b.click('[data-shutter]');
    await b.until("document.querySelector('.scan__photo').naturalWidth>0 && !document.querySelector('[data-scan-read]').disabled");
  };
  try {
    await b.ev(`
      Store.setCourse('mitkadem'); Store.set('installDismissed',true); Store.set('startDismissed',true);
      NOTEBOOK_IMPORT_CONFIG.endpoint='https://sortie-notebook-reader.yzgershon.workers.dev/readNotebook';
      Cloud.notebookToken=async()=>'fake';
      window.calls=0;
      window.fetch=async (url,opts)=>{
        calls++;
        const payload=JSON.parse(opts.body);
        window.onlyImage=Object.keys(payload).join()==='image'&&payload.image.startsWith('data:image/jpeg;base64,');
        return Response.json({sections:[{kind:'goals',heading:'יעדים',items:['ראשון','שני','שלישי'].map(text=>({mark:'none',text,uncertain:false}))}]});
      };
      window.cam=()=>document.querySelector('#cameraTab video');
      window.obtain=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    `);
    await check('Three readouts share one short row, no course path on Home',
      `document.querySelectorAll('.readouts--tiles .readout').length===3 &&
       document.querySelector('.readouts--tiles').offsetHeight<112 && !document.querySelector('#view [href="#/progress"]')`);
    await check('Camera replaces schedule in navigation',`!!document.querySelector('${scan}')&&!document.querySelector('#tabbar [href="#/next"]')`);
    await b.click(scan); await live();
    await check('Live, inline video with no audio', 'cam().playsInline && !cam().paused && !cam().srcObject.getAudioTracks().length');
    await b.ev("window.last=cam().srcObject.getVideoTracks()[0];window.ratio=cam().videoWidth/cam().videoHeight");
    await shutter();
    await check('Shutter captures uncropped JPEG and stops stream',`
      last.readyState==='ended' && !cam().srcObject && [...document.querySelectorAll('.scan__photo')].some(i=>
      i.src.startsWith('data:image/jpeg;base64,') && Math.abs(i.naturalWidth/i.naturalHeight-ratio)<.01 && Math.max(i.naturalWidth,i.naturalHeight)<=2400)`);
    await check('Capture creates no draft and sends nothing', '!Store.readDraft() && !calls && !Store.count()');
    await b.click('[data-camera-back]'); await live();
    await check('Retake clears image and gets a new stream', "!document.querySelector('.scan__photo').hasAttribute('src') && cam().srcObject.getVideoTracks()[0]!==last");
    await b.ev("window.last=cam().srcObject.getVideoTracks()[0];dispatchEvent(new Event('pagehide'))");
    await check('Backgrounding pauses camera', "last.readyState==='ended' && !!document.querySelector('[data-mode=paused]')");
    await b.click('[data-camera-start]'); await live();
    await b.ev('window.last=cam().srcObject.getVideoTracks()[0];void 0');
    await b.route('log','#q');
    await check('Navigation releases video', "last.readyState==='ended' && !cam()");
    await b.ev("navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>window.grant=resolve)");
    await b.click(scan); await b.until("typeof grant==='function'");
    await b.route('home','.journal-overview');
    await b.ev('window.late=document.createElement("canvas").captureStream();grant(late)');
    await check('Late permission cannot reopen a stream', "late.getVideoTracks()[0].readyState==='ended'");
    await b.ev("navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('blocked','NotAllowedError')}");
    await b.click(scan); await b.until("!!document.querySelector('[data-mode=fallback]')");
    await check('Permission denial offers retry, device camera, gallery and paste',`
      document.querySelector('[data-camera-message]').textContent===T.cameraDenied &&
      document.querySelector('[data-native-camera]').getAttribute('capture')==='environment' &&
      ['[data-camera-retry]','[data-gallery]','[data-paste]'].every(s=>document.querySelector(s).checkVisibility())`);
    await b.ev('navigator.mediaDevices.getUserMedia=obtain');
    await b.click('[data-camera-retry]'); await live();
    await b.click('[data-paste]'); await b.type('#scanText','יעדים\nדוגמה');
    await b.click('[data-scan-parse]');
    await check('Local paste cannot show a discarded image', "!cam().srcObject && !calls && document.querySelector('[data-scan-compare]').hidden && !!document.querySelector('#scanRow0')");
    await b.route('home','.journal-overview');
    await b.ev(`const draft=Store.newBrief();draft.draftNew=true;draft.answers.q_instructor='דניאל';draft.answers.q_subject='ניווט 2';Store.saveDraft(draft,'brief')`);
    await b.click(scan); await live();
    await check('Current draft remains accessible', "document.querySelector('.capture__draft').checkVisibility()");
    await shutter();
    await b.ev("for(let i=0;i<4;i++) document.querySelector('[data-scan-read]').click()");
    await b.until("document.querySelectorAll('[data-scan-row]').length===3");
    await check('Only explicit Read sends a single JPEG, no journal data', 'calls===1 && onlyImage && !Store.count()');
    await check('Review is mandatory', "document.querySelector('[data-scan-apply]').disabled");
    await b.click('[data-scan-compare]');
    await check('Compare original page from review', "document.querySelector('.scan__photo').checkVisibility()");
    await b.click('[data-scan-compare]');
    await b.type('#scanRow0','ראשון מתוקן');
    await check('Review is persisted without photo', "!localStorage.getItem(Store.draftKey()).includes('data:image') && Store.readDraft().notebookImport.sections[0].items[0].text==='ראשון מתוקן'");
    await b.route('log','#q');await b.click(scan);
    await b.until("!!document.querySelector('#scanRow0')");
    await check('Resume text without restarting camera or re-uploading', "document.querySelector('#scanRow0').value==='ראשון מתוקן' && !cam().srcObject && document.querySelector('[data-scan-compare]').hidden && calls===1");
    await b.click('[data-scan-checked]');await b.click('[data-scan-apply]');
    await b.until("!!document.querySelector('#formRoot')");
    await check('All three goals reach ordinary brief editor, existing fields intact',`
      !Store.count() && !Store.readDraft().notebookImport &&
      Store.readDraft().answers.q_goals.map(g=>g.text).join()==='ראשון מתוקן,שני,שלישי' &&
      document.querySelector('#f_q_instructor').value==='דניאל' && Store.readDraft().answers.q_subject==='ניווט 2'`);
    await b.click('[data-save]'); await b.until("Store.count()===1 && document.body.dataset.route==='home'");
    await check('Explicit save creates a single flight', 'Store.count()===1 && !Store.readDraft()');
    await b.click(scan); await live();
    await b.click('[data-paste]');
    await b.ev("const newer=Store.newBrief();newer.draftNew=true;newer.answers.q_subject='חדש';Store.saveDraft(newer,'brief')");
    await b.type('#scanText','יעדים\nשינוי במקביל');
    await check('Stale tab cannot overwrite a changed draft', "Store.readDraft().answers.q_subject==='חדש' && document.querySelector('.scan__status').textContent===T.scanChanged");
    await b.route('home','.journal-overview');
    assert.deepEqual(b.errors, []);
    console.log(count+' camera checks passed');
  } finally { b.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
