// Feedback goes only to a loopback mock. No real email/service submission.
const assert=require('assert/strict'),{browser}=require('./support.cjs');let b,checks=0,fail=true,requests=[];
async function ok(label,expression,expected){assert.deepEqual(await b.ev(expression),expected);checks++;console.log('PASS '+label);}
(async()=>{
 b=await browser({respond:(req,res,p)=>{if(p!='/feedback')return false;let body='';req.on('data',x=>body+=x);req.on('end',()=>{requests.push(JSON.parse(body));res.writeHead(fail?422:200,{'Content-Type':'application/json'});res.end(JSON.stringify(fail?{errors:[{message:'mock rejection'}]}:{ok:true}));});return true;}});
 await ok('browser test profile cannot inherit the live feedback endpoint','FEEDBACK_CONFIG.endpoint','');
 await b.ev("FEEDBACK_CONFIG.endpoint=location.origin+'/feedback'");await b.route('feedback','#feedbackMessage');await b.type('#feedbackMessage','feedback saved locally');
 await b.ev("Object.defineProperty(navigator,'onLine',{configurable:true,value:false})");await b.click('#feedbackSend');await ok('offline feedback stays as a draft',"[document.querySelector('#feedbackState').textContent,Workspace.feedbackDraft().message]",[await b.ev('T.feedbackOffline'),'feedback saved locally']);assert.equal(requests.length,0);
 await b.ev("Object.defineProperty(navigator,'onLine',{configurable:true,value:true})");await b.click('#feedbackSend');await b.until("document.querySelector('#feedbackState').textContent===T.feedbackFailed");await ok('rejected feedback retains text',"Workspace.feedbackDraft().message",'feedback saved locally');
 assert.deepEqual(Object.keys(requests[0]).sort(),['category','message','submission_id']);checks++;console.log('PASS no flight, notebook, account or diagnostics attached by default');
 fail=false;await b.ev("document.querySelector('#feedbackSend').click();document.querySelector('#feedbackSend').click()");await b.until("document.querySelector('#feedbackState').textContent===T.feedbackSent");await ok('accepted feedback clears its draft',"Workspace.feedbackDraft()",null);assert.equal(requests.length,2);checks++;console.log('PASS repeated click sends only one request');
 await b.route('whatsnew','[data-understood]');await b.click('[data-understood]');await b.until("document.body.dataset.route==='home'");await ok('manual release notes keep the current acknowledgment',"Store.settings().releaseSeen",'v44');
 b.close();b=await browser({firstLaunch:true});
 await ok('first launch after choosing a course shows the notice until dismissed',"[document.querySelector('#sheet').open,Store.settings().releaseSeen]",[true,null]);
 await b.click('#sheet [data-release-close]');
 await ok('first launch dismissal returns to Home without a tour',"[document.querySelector('#sheet').open,Store.settings().releaseSeen,document.body.dataset.route,Tour.active()]",[false,'v44','home',false]);
 await b.ev("(async()=>{await Store.save({id:'had',stage:'done',answers:{q_subject:'AW 1'}});Store.set('releaseSeen','v22');return 1;})()");
 await b.ev('window.beforeReload=true');await b.send('Page.reload');await b.until("typeof beforeReload==='undefined'&&document.querySelector('#sheet').open");
 await ok('released version announces after gate to someone with saved work',"document.querySelector('.sheet__title').textContent",await b.ev('T.releaseTitle'));
 await b.click('#sheet [data-act="0"]');await b.ev('window.beforeReload=true');await b.send('Page.reload');await b.until("typeof beforeReload==='undefined'&&document.body.dataset.route==='home'");await ok('acknowledged release does not announce again',"document.querySelector('#sheet').open",false);
 await b.route('whatsnew','[data-understood]');await ok('full release notes including notebook import remain accessible',"document.querySelectorAll('.release__list article').length",await b.ev('T.releaseItems.length'));
 await ok('game levels and native invitation sharing can be found manually',"['שלוש רמות קושי','תפריט השיתוף','צילום ישירות','לרוחב','משחק אונליין','רגישות ההיגוי','10 הפלות','האנגר','נורים'].every(t=>document.querySelector('.release__list').innerText.includes(t))",true);
 await ok('no runtime errors','true',b.errors.length===0);console.log(checks+' feedback/release checks passed');b.close();
})().catch(e=>{console.error(e);if(b)b.close();process.exitCode=1;});
