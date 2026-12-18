'use strict';
// UI-only loopback fixture. The adapter + rules are exercised with emulators.
const assert=require('node:assert/strict'),{browser}=require('./support.cjs');
(async()=>{
 const b=await browser();let n=0;
 const btn=id=>'[data-friend="'+id+'"]',click=id=>b.click(btn(id));
 const wait=id=>b.until("!!document.querySelector('"+btn(id)+"')");
 const open=()=>b.click('[data-topact=friends]');
 const check=async (name,test)=>{assert.ok(await b.ev(test),name);console.log(++n,name);};
 const close=()=>b.click('.friends__close');
 try {
  await b.ev(`(async()=>{
    window.testService={uid:'local',list:async()=>data,view:async()=>({inviter:'<b>Inviter</b>',name:''}),
     refresh:async stats=>{window.refreshed=stats;return !!data.name;},
     watchIncoming:cb=>{window.onGame=cb;cb([],'');return ()=>{window.onGame=null;};},
     respond:async(id,token,seed,score)=>{window.reply={id,token,seed,score};data.friends.find(c=>c.id===id).round.answer=score;},
     challenge:async(id,token,seed,score,mode)=>{window.challenge={id,token,seed,score,mode};},
     create:async (name,stats)=>{window.sent={name,stats};data.name=name;data.pending.push({token:key,expires:Date.now()+86400000});return key;},
     revoke:async()=>{data.pending=[];},accept:async(t,name,stats)=>{window.accepted={name,stats,t};data.friends.push({id:'fake',name:'<b>Friend</b>',tenths:174,briefs:13,best:1984,token:key});},
     remove:async()=>{data.friends=[];}
    };
    window.data={name:'',friends:[],pending:[]};window.key='a'.repeat(32);
    Cloud.friends=()=>testService;
    Object.defineProperty(navigator,'share',{value:async x=>{window.shared=x.url;}});
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async x=>{window.copied=x;}}});
    Store.set('hoursAdjust',60);
    Store.set('pilotProfile',{name:'Private pilot',callsign:'Private',focus:'Hidden'});
    await Store.save({id:'fx1',stage:'done',flownAt:Store.todayISO(),answers:{q_minutes:57,q_subject:'Never shared'}});
    await Store.save({id:'fx2',stage:'brief',flownAt:Store.todayISO(),answers:{q_subject:'Secret brief'}});
  })()`);
  await b.ev('Friends.refresh(()=>({tenths:20,briefs:2}))');await b.until('!!window.refreshed');
  await check('no incoming listener for someone who has not joined', '!window.onGame');
  await open();await wait('new');
  await check('no auto consent', "!!document.querySelector('.friends__empty')&&!window.sent");
  await click('new');
  await check('intentionally independent name and totals from saved records', "document.querySelector('[data-friend-name]').value===''&&!document.querySelector('.friends').textContent.includes('Private')&&[...document.querySelectorAll('.friends dd')].map(d=>d.textContent).join()==='2.0,2,—'");
  await b.type('[data-friend-name]','hidden@example.test');await click('submit');
  await check('email not accepted as display name',"!window.sent&&!document.querySelector('.friends [role=alert]').hidden");
  await b.type('[data-friend-name]','Pilot');await click('submit');await wait('copy');
  await check('only chosen name and two journal totals, no automatic send',"JSON.stringify(sent)===JSON.stringify({name:'Pilot',stats:{tenths:20,briefs:2}})&&!window.shared&&!window.copied");
  await click('copy');await click('share');
  await check('explicit share uses a fragment without identity',"copied===shared&&shared==='https://tachkir.com/#/friend/'+key");
  await click('back');await wait('pending0');await click('pending0');await click('revoke');await wait('new');
  await check('revoke clears pending link',"!data.pending.length&&!document.querySelector('[data-friend=pending0]')");
  await close();
  await b.ev("location.hash='#/friend/'+key");await wait('decline');
  await check('opening shows escaped name and does not accept', "location.hash==='#/'&&!window.accepted&&!document.querySelector('.friends b')&&document.querySelector('.friends').textContent.includes('<b>Inviter</b>')");
  await click('decline');await check('decline has no side effects',"!window.accepted&&!document.querySelector('#sheet').open");
  await b.ev("location.hash='#/friend/'+key");await wait('decline');await b.type('[data-friend-name]','Pilot');await click('submit');await wait('remove0');
  await check('explicit acceptance shows aggregate card with escaped name',"accepted.t===key&&!document.querySelector('.friends b')&&document.querySelector('.friends').textContent.includes('17.4')");
  await b.shot('v38-friends');
  await check('card replaces the debrief count with an explicitly shared game score',
    "[...document.querySelectorAll('.friends__pilot dd')].map(e=>e.textContent).join()==='17.4,13,1984'&&!!document.querySelector('.friends .wing-patch')");
  // Hit the stats themselves to verify the stretched target and removal button
  // are separate controls rather than relying on a scripted button click.
  const point=await b.ev("(()=>{const r=document.querySelector('.friends dd').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()");
  for(const type of ['mousePressed','mouseReleased'])await b.send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...point});
  await wait('fly');
  await check('tapping a friend anywhere opens the pilot view', "!!document.querySelector('.friends__dossier')&&!window.challenge");
  const stage=async(mine,answer,remaining=86400000)=>b.ev(`data.friends[0].round={seed:191,mode:'circuit',score:2345,answer:${answer},mine:${mine},series:[2,1,3],expires:Date.now()+${remaining}};onGame(${mine||answer!==-1?'[]':'[data.friends[0].round.expires]'},String(Math.random()))`);
  await stage(false,-1);await wait('cancelGame');
  await check('accepting is optional and the private head-to-head record is visible',
    "document.querySelector('.friends__series').textContent.includes(T.friendSeries)&&document.querySelector('[data-friend=fly]').textContent.includes(T.friendStart)&&!window.reply");
  await click('fly');await b.until("!!document.querySelector('.ak-versus')");
  await check('fixed game type, escaped opponent and target are correct',
    "document.querySelector('.ak-versus').textContent.includes(T.friendCircuit)&&document.querySelector('.ak-versus').textContent.includes('2346')&&!document.querySelector('.ak-versus b')");
  await b.click('[data-ak=exit]');await wait('cancelGame');
  await check('exiting a match sends nothing',"!window.reply");
  await click('cancelGame');await wait('pilot0');
  await check('decline acts only on this friend and round',"reply.token===key&&reply.seed===191&&reply.score===-2");
  await stage(true,-1);await click('pilot0');await wait('cancelGame');
  await check('an unanswered sent match cannot be replaced',"!document.querySelector('[data-friend=fly]')");
  await click('cancelGame');await wait('pilot0');
  await check('only a sender can withdraw the pending offer',"reply.score===-3");
  await stage(false,-1,-100);await click('pilot0');
  await check('expired invitation can be replaced but not answered',
    "document.querySelector('.friends').innerText.includes(T.friendExpiredRound)&&!document.querySelector('[data-friend=cancelGame]')");
  await click('back');await wait('new');await click('new');await b.type('[data-friend-name]','Editing');
  await stage(false,-1);await check('incoming event never steals the name form',"document.querySelector('[data-friend-name]').value==='Editing'");
  await click('back');await wait('pilot0');await click('pilot0');await click('fly');
  await b.ev("window.attempts=0;testService.respond=async()=>{attempts++;throw Error(attempts===1?'SYNC_REQUIRED':'STALE_MATCH')}");
  await require('./arcade-fixture.cjs').finishRound(b,false);
  await b.click('[data-ak=submit]');await b.until("!!document.querySelector('.ak-feedback:not([hidden])')");
  await check('offline error keeps the result and allows retry',"attempts===1&&!document.querySelector('[data-ak=submit]').disabled");
  await b.click('[data-ak=submit]');
  await check('a stale match disables only submission',"attempts===2&&document.querySelector('[data-ak=submit]').disabled&&!document.querySelector('[data-ak=exit]').disabled");
  await b.click('[data-ak=exit]');await wait('back');await click('back');await wait('new');
  await b.send('Emulation.setDeviceMetricsOverride',{width:320,height:740,deviceScaleFactor:1,mobile:true});
  await b.ev("document.documentElement.style.fontSize='24px'");
  const fits="document.querySelector('.sheet__panel').scrollWidth<=document.querySelector('.sheet__panel').clientWidth";
  await check('card fits narrow large text',fits);await click('remove0');await click('back');await wait('remove0');
  await click('remove0');await click('remove');await wait('new');
  await check('confirmed removal only', "data.friends.length===0");
  await click('new');await check('name field fits large text',fits);await close();
  await b.ev("testService.view=async()=>{throw Error('INVALID_INVITE')};location.hash='#/friend/'+key");
  await wait('back');await check('expired link gives no access',"document.querySelector('.friends').innerText.includes(T.friendExpired)");
  await close();await b.ev("Cloud.friends=()=>{throw Error('SYNC_REQUIRED')}");await open();await wait('retry');
  await b.ev("Cloud.friends=()=>testService");await click('retry');await wait('new');
  await check('sync recovery without reload',"Store.count()===2");
  await b.ev("Friends.refresh(()=>({tenths:60,briefs:8}))");await b.until("window.refreshed?.tenths===60");
  assert.deepEqual(b.errors,[]);console.log(n+' Friends browser checks passed');
 }finally{b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
