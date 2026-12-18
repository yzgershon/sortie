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
    await click(b,'[data-topact=friends]');await click(b,'[data-friend=pilot0]');
    await select(b,'[data-friend=acceptLive]');
    pass('receiving a challenge requires no game service access',reads===0&&(await edgeA.get()).data().live.action==='offer');
    await b.shot('v38-live-offer');
    await click(b,'[data-friend=leaveLive]');
    await both(p=>select(p,'[data-friend=inviteLive]'));
    pass('declining clears the offer on both screens',(await edgeA.get()).data().live.action==='decline');
    await click(a,'[data-friend=inviteLive]');
    await click(b,'[data-friend=acceptLive]');
    await wait('hangar');
    pass('both browser accounts join a single workerd match after explicit acceptance',reads===2);
    await click(a,'[data-ak=next]');await click(a,'[data-ak=start]');
    await select(b,'.ak-baseline .ready');
    pass('server waits for both ready signals',await b.ev("document.querySelector('.ak').dataset.phase==='hangar'"));
    await click(b,'[data-ak=start]');await wait('flight');
    pass('synchronized takeoff in the authenticated interface');
    await a.shot('v38-live-match');
    await click(a,'[data-ak=pause]');await click(a,'[data-ak=exit]');
    await select(b,'.ak[data-phase=result]');await select(a,'[data-friend=inviteLive]');
    pass('forfeit ends signaling without erasing the winner screen',(await edgeA.get()).data().live.action==='end'&&
      await b.ev("document.querySelector('.ak').innerText.includes('ניצחת בקרב')"));
    await click(b,'[data-ak=exit]');await both(p=>select(p,'[data-friend=inviteLive]'));
    assert.deepEqual((await edgeB.get()).data().duel,score);
    assert.deepEqual(await both(journal),before);
    pass('live gameplay never changes either journal or the async match');
    await click(b,'[data-friend=inviteLive]');await click(a,'[data-friend=acceptLive]');await wait('hangar');
    pass('reversed roles can open a fresh private room',reads===4);
    await click(a,'[data-ak=exit]');
    await select(b,'.ak[data-phase=lost], .friends [data-friend=inviteLive]');
    if(await b.ev("Arena.active()"))await click(b,'[data-ak=exit]');
    await both(p=>select(p,'[data-friend=inviteLive]'));
    pass('leaving the hangar returns both pilots to the same friend card',pages.every(p=>!p.errors.length));
  } catch(error) {
    for(const p of pages)console.error('Local game view',await p.ev("[document.querySelector('.ak')?.innerText,document.querySelector('.friends')?.innerText,Cloud.status().phase]").catch(()=>null),p.errors.slice(0,1));
    throw error;
  } finally {await mf.dispose();}
}
module.exports=test;
