'use strict';
// This test joins two existing local emulator profiles. The only responses
// replaced are Google verification and the masked Firestore GET, both based
// on synthetic test identities. No login or token from a user is required.
const assert=require('node:assert/strict');
const {fixture,token}=require('./shahak-runtime.cjs');
const ids=['sdk-browser','sdk-friend'];
const mockIdentities=ids.map(token);
const select=(p,selector,ms=16000)=>p.until('!!document.querySelector('+JSON.stringify(selector)+')',ms);
const click=async(p,selector)=>{await select(p,selector);await p.click(selector);};
async function test(a,b,edgeA,edgeB,pass) {
  if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8188')throw Error('Only use local emulator');
  const pages=[a,b],both=fn=>Promise.all(pages.map(fn));
  const origins=pages.map(p=>new URL(p.base).origin);
  if(origins.some(o=>!/^http:\/\/127\.0\.0\.1:\d+$/.test(o)))throw Error('Nonlocal test');
  const wait=phase=>both(p=>select(p,'.ak[data-phase='+phase+']',18000));
  const journal=p=>p.ev('JSON.stringify([Store.all(),Store.drafts(),Workspace.all()])');
  const before=await both(journal);
  const score=(await edgeA.get()).data().duel;
  let reads=0;
  const {mf,url}=await fixture({extraOrigins:origins,outbound:async req=>{
    const u=new URL(req.url);
    const provider=u.hostname==='identitytoolkit.googleapis.com';
    const i=mockIdentities.indexOf(provider?(await req.json()).idToken:req.headers.get('Authorization')?.slice(7));
    if(i===-1)return Response.json({},{status:401});
    if(provider)return Response.json({users:[{localId:ids[i],emailVerified:true,validSince:'0',providerUserInfo:[{providerId:'google.com'}]}]});
    assert.equal(u.hostname,'firestore.googleapis.com');
    const edge=i?edgeB:edgeA;
    const name='projects/sortie-7900c/databases/(default)/documents/'+edge.path;
    assert.equal(u.pathname,'/v1/'+name);assert.equal(req.method,'GET');
    assert.deepEqual(u.searchParams.getAll('mask.fieldPaths'),['live','token']);reads++;
    const row=(await edge.get()).data();
    if(!row?.live)return Response.json({},{status:404});
    const l=row.live;
    return Response.json({name,fields:{token:{stringValue:row.token},live:{mapValue:{fields:{
      key:{stringValue:l.key},action:{stringValue:l.action},from:{stringValue:l.from},at:{timestampValue:l.at.toDate().toISOString()}
    }}}}});
  }});
  try {
    await both(async (p,i)=>{
      await p.ev("window.testMatch="+JSON.stringify({http:url+'/join',socket:url.replace('http:','ws:')+'/play',mock:mockIdentities[i]}));
      await select(p,'[data-friend=inviteLive]');
    });
    pass('friend card offers live duel without opening a server room',reads===0);
    await a.shot('v38-live-card');
    await click(b,'.friends__close');
    await click(a,'[data-friend=inviteLive]');
    await select(a,'[data-friend=leaveLive]');
    await select(b,'[data-topact=friends].has-incoming');
    pass('invitation reaches Home without opening anything',await b.ev("!document.querySelector('#sheet').open&&!Arena.active()"));
    await select(b,'[data-duel-reply=accept]');
    pass('named invitation appears on Home',await b.ev("!!document.querySelector('.sortie-game-invite bdi').textContent"));
    pass('receiving a challenge requires no game service access',reads===0&&(await edgeA.get()).data().live.action==='offer');
    await b.shot('v38-live-offer');
    await click(b,'[data-duel-reply=decline]');
    await select(a,'[data-friend=inviteLive]');
    await click(b,'[data-topact=friends]');await click(b,'[data-friend=pilot0]');
    await both(p=>select(p,'[data-friend=inviteLive]'));
    pass('declining clears the offer on both screens',(await edgeA.get()).data().live.action==='decline');
    await click(a,'[data-friend=inviteLive]');
    await click(b,'[data-friend=acceptLive]');
    await wait('room');
    pass('both browser accounts join a single workerd match after explicit acceptance',reads===2);
    await click(a,'[data-ak=teamMode1]');await select(b,'[data-ak=teamMode1][aria-pressed=true]');
    await click(a,'[data-ak=teamCraft]');await click(a,'[data-ak=teamReady]');
    await select(b,'.ak-crew li.ready');
    pass('server waits for both ready signals',await b.ev("document.querySelector('.ak').dataset.phase==='room'"));
    await click(b,'[data-ak=teamReady]');await wait('flight');
    pass('synchronized takeoff in the authenticated interface');
    await a.shot('v38-live-match');
    await click(a,'[data-ak=pause]');await click(a,'[data-ak=confirmLeave]');await click(a,'[data-ak=exit]');
    await select(b,'.ak[data-phase=result]');await select(a,'[data-friend=inviteLive]');
    pass('forfeit ends signaling without erasing the winner screen',(await edgeA.get()).data().live.action==='end'&&
      await b.ev("document.querySelector('.ak').innerText.includes('ניצחת בקרב')"));
    await click(b,'[data-ak=teamQuit]');await both(p=>select(p,'[data-friend=inviteLive]'));
    assert.deepEqual((await edgeB.get()).data().duel,score);
    assert.deepEqual(await both(journal),before);
    pass('live gameplay never changes either journal or the async match');
    await click(b,'[data-friend=inviteLive]');await click(a,'[data-friend=acceptLive]');await wait('room');
    pass('reversed roles can open a fresh private room',reads===4);
    await click(a,'[data-ak=teamQuit]');
    await select(b,'.ak[data-phase=lost], .friends [data-friend=inviteLive]');
    if(await b.ev("Arena.active()"))await click(b,'[data-ak=teamQuit]');
    await both(p=>select(p,'[data-friend=inviteLive]'));
    pass('leaving the hangar returns both pilots to the same friend card',pages.every(p=>!p.errors.length));

    // Both authenticated pilots stay inside Shahak from invitation through
    // rematch. Keep each site's distinct body and the same canvas mounted.
    const cardAction=(p,id)=>click(p,'.ak-social:not([hidden]) [data-friend="'+id+'"]');
    const game=(p,id)=>click(p,'.ak[data-phase]:not([data-phase=friends]) [data-ak="'+id+'"]');
    await both(async p=>{
      await click(p,'#sheet .friends__close');
      await p.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
      await click(p,'[data-topact=shahak]');
      await select(p,'.ak[data-phase=hangar]');
      await select(p,'.ak-screen[data-turn="1"]');
      await p.ev("window.gameCanvas=document.querySelector('.ak-world');true");
    });
    await game(a,'start');await select(a,'.ak[data-phase=flight]');await game(a,'pause');
    await game(a,'challenge');await cardAction(a,'sendLive0');
    await select(b,'[data-ak=challenge].ak-incoming');
    pass('the other pilot sees the offer in the hangar before opening the card',
      reads===4&&await b.ev("!document.querySelector('#sheet').open&&!document.querySelector('.ak-social')"));
    await click(b,'.ak-screen [data-duel-reply=accept]');
    await both(p=>select(p,'.ak[data-phase=room][data-duel]'));
    pass('in-game offer and acceptance each request one seat without closing Shahak',
      reads===6&&(await both(p=>p.ev("Arena.active()&&!Arena.canStartMatch()&&document.querySelector('.ak-screen').dataset.turn==='1'"))).every(Boolean));
    await game(a,'teamReady');await select(b,'.ak-crew li.ready');
    await game(b,'teamReady');await wait('flight');
    await game(b,'pause');await game(b,'settings');await game(b,'pref-display');await game(b,'landscape');await game(b,'return');await game(b,'keep');await wait('flight');
    pass('live pilots can change their orientation independently',
      await a.ev("document.querySelector('.ak-screen').dataset.turn==='1'")&&
      await b.ev("document.querySelector('.ak-screen').dataset.turn==='0'"));
    await game(a,'pause');await game(a,'confirmLeave');await game(a,'exit');
    await select(b,'.ak[data-phase=result]');await game(b,'teamQuit');
    await both(p=>select(p,'.ak-social:not([hidden]) [data-friend=inviteLive]'));
    assert.deepEqual((await edgeB.get()).data().duel,score);
    pass('both pilots return to the original in-game picker and retain scores',
      (await both(p=>p.ev("document.querySelector('.ak-world')===gameCanvas&&document.querySelectorAll('.ak-world').length===1"))).every(Boolean));

    const {finishRound}=require('./arcade-fixture.cjs');
    await cardAction(a,'fly');await game(a,'combat');
    const attempt=await finishRound(a,true);
    assert.deepEqual((await edgeB.get()).data().duel,score);
    await game(a,'submit');
    await select(b,'.ak-social .ak-turns.on [data-friend=fly]');
    await cardAction(b,'fly');await select(b,'.ak-versus');
    const response=await finishRound(b,false);
    await game(b,'submit');await both(p=>select(p,'.ak-social:not([hidden]) .friends__versus'));
    const committed=(await edgeA.get()).data().duel;
    assert.deepEqual(committed,(await edgeB.get()).data().duel);
    pass('in-game 24-hour challenge uses the same mode, seed and confirmed results',
      attempt.mode==='combat'&&response.seed===attempt.seed&&committed.score===attempt.score&&committed.answer===response.score);
    await both(p=>click(p,'.ak-social .friends__close'));
    await select(a,'.ak[data-phase=paused]');await select(b,'.ak[data-phase=hangar]');
    assert.deepEqual(await both(journal),before);
    pass('both game types preserve the original screens and both personal journals',pages.every(p=>!p.errors.length));
    await game(b,'exit');
    await game(a,'exit');
    // Recreate the link from scratch. The invitee has no existing peer
    // record and must consent before a room or a reciprocal edge exists.
    await a.ev("Cloud.friends().list().then(d=>Cloud.friends().remove(d.friends[0].id))");
    await click(a,'[data-topact=shahak]');await game(a,'challenge');await cardAction(a,'playLink');
    await select(a,'.ak-social .friends input[readonly]');
    const invitation=await a.ev("document.querySelector('.ak-social .friends input[readonly]').value");
    const {hash}=new URL(invitation);
    pass('native game link matches the copyable invitation',/^#\/play\/[a-f0-9]{32}$/.test(hash)&&await a.ev('window.sentViaPicker')===invitation);
    await b.ev("location.hash="+JSON.stringify(hash));
    await select(b,'#sheet [data-friend=submit]');
    pass('the game link requires explicit consent before creating a friendship or room',
      reads===6&&!(await edgeA.get()).exists&&!(await edgeB.get()).exists&&
      await b.ev("document.querySelector('.friends').innerText.includes('דו־קרב')"));
    await click(b,'#sheet [data-friend=submit]');
    await both(p=>select(p,'.ak[data-phase=room][data-duel]'));
    const fresh=(await edgeA.get()).data();
    assert.deepEqual(fresh,(await edgeB.get()).data());
    pass('link consent opens one workerd room for the two named pilots',reads===8&&fresh.token===hash.slice(7)&&fresh.live.action==='accept');
    const refused=await b.ev("Cloud.friends().view("+JSON.stringify(fresh.token)+").then(()=>false,()=>true)");
    pass('accepted game link cannot be replayed',refused);
    await game(a,'teamQuit');
    await select(b,'.ak[data-phase=lost], #sheet [data-friend=inviteLive]');
    if(await b.ev("Arena.active()"))await game(b,'teamQuit');
    await select(a,'.ak-social:not([hidden]) [data-friend=inviteLive]');
    await click(a,'.ak-social .friends__close');await game(a,'exit');
    await click(a,'[data-topact=friends]');await click(a,'#sheet [data-friend=pilot0]');
    await both(p=>select(p,'#sheet [data-friend=inviteLive]'));
    assert.deepEqual(await both(journal),before);
  } catch(error) {
    for(const p of pages)console.error('Local game view',await p.ev("[document.querySelector('.ak')?.innerText,document.querySelector('.friends')?.innerText,Cloud.status().phase]").catch(()=>null),p.errors.slice(0,1));
    throw error;
  } finally {await mf.dispose();}
}
module.exports=test;
