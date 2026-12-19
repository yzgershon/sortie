import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, GoogleAuthProvider, signInWithCredential, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, collection, query, where, getDocFromServer, getDocsFromServer,
  onSnapshot, runTransaction, serverTimestamp, orderBy, limit } from 'firebase/firestore';

// The SDK is vendored. Disabled builds never initialize it or contact Firebase.
window.FirebaseAdapter = function(config) {
  const app = initializeApp(config, 'sortie-training');
  // Same persistence order/keys as getAuth, without its unused mobile popup
  // resolver or third-party script injection. Google uses our top-level flow.
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });
  const db = getFirestore(app);
  const identity = user => user ? { uid: user.uid, email: String(user.email || '').trim().toLowerCase(), verified: user.emailVerified } : null;
  const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
  function ownCollection(uid, isPrivate, instructor) {
    if (auth.currentUser?.uid !== uid) throw Error('ACCOUNT_MISMATCH');
    if (instructor) return collection(db, 'instructorAccounts', uid, isPrivate ? 'items' : 'flights');
    return isPrivate ? collection(db, 'privateCadets', uid, 'items') : collection(db, 'cadets', uid, 'flights');
  }
  const access = async uid => {
    const snap = await getDocFromServer(doc(db, 'access', uid));
    const membership = snap.exists() ? snap.data() : null;
    if (membership?.role === 'instructor' && membership.active === true) {
      const policy = await getDocFromServer(doc(db, 'security', 'instructor'));
      if (!policy.exists() || policy.data().uid !== uid) throw Error('INSTRUCTOR_REQUIRED');
    }
    return membership;
  };
  return {
    restore: async () => { await auth.authStateReady(); return identity(auth.currentUser); },
    onUser: fn => onAuthStateChanged(auth, user => fn(identity(user))),
    signIn: async token => identity((await signInWithCredential(auth, GoogleAuthProvider.credential(token))).user),
    signOut: () => signOut(auth),
    access,
    friends: uid => friendService(db, auth, uid),
    async notebookToken() {
      await auth.authStateReady();
      if (!auth.currentUser || !auth.currentUser.emailVerified) throw Error('SIGN_IN');
      return auth.currentUser.getIdToken();
    },
    watchAccount(uid, receive, fail, instructor = false) {
      if (auth.currentUser?.uid !== uid) throw Error('ACCOUNT_MISMATCH');
      const unsubs = [false, true].map(isPrivate => {
        const ref = ownCollection(uid, isPrivate, instructor);
        return onSnapshot(ref, {includeMetadataChanges:true}, snap => {
          // Only a server-confirmed query can establish an empty account.
          if (auth.currentUser?.uid !== uid || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
          receive(isPrivate, snap.docs.map(d => ({payload:d.get('payload'), digest:d.get('digest'), id:d.id})));
        }, fail);
      });
      return () => unsubs.forEach(stop => stop());
    },
    async put(uid, item, base, isPrivate = false, retainOnly = false, instructor = false) {
      if (auth.currentUser?.uid !== uid) throw Error('ACCOUNT_MISMATCH');
      // Hash IDs support old imported record IDs, including slashes and Unicode.
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(item.id));
      const id = [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
      const current = doc(ownCollection(uid, isPrivate, instructor), id);
      const revision = doc(current, 'revisions', item.digest);
      return runTransaction(db, async tx => {
        const [old, saved] = await Promise.all([tx.get(current), tx.get(revision)]);
        if (auth.currentUser?.uid !== uid) throw Error('ACCOUNT_MISMATCH');
        const value = { payload: item.payload, digest: item.digest, receivedAt: serverTimestamp() };
        if (!saved.exists()) tx.set(revision, value);
        if (retainOnly) return { conflict: true };
        if (old.exists() && old.data().digest === item.digest) return { conflict: false, written:false };
        if (old.exists() && old.data().digest !== base) return { conflict: true };
        if (!old.exists() && base) return { conflict: true };
        tx.set(current, value);
        return { conflict: false, written:true };
      });
    },
    async complete(uid) {
      // Retrying a lost response must not make an old upload look recent.
      // Compare Firestore's timestamps in a transaction, never the phone clock.
      const flights = ownCollection(uid, false, false);
      const newest = await getDocsFromServer(query(flights, orderBy('receivedAt','desc'), limit(1)));
      if (newest.empty) return false;
      const profile = doc(db,'cadets',uid);
      return runTransaction(db, async tx => {
        const [cadet, latest] = await Promise.all([tx.get(profile),tx.get(newest.docs[0].ref)]);
        if (auth.currentUser?.uid !== uid) throw Error('ACCOUNT_MISMATCH');
        const prior = cadet.get('lastSyncAt'), received = latest.get('receivedAt');
        if (!received || (prior && received <= prior)) return false;
        tx.update(profile, {lastSyncAt:serverTimestamp()});
        return true;
      });
    },
    roster: async uid => rows(await getDocsFromServer(query(collection(db, 'cadets'), where('instructorId', '==', uid)))),
    flights: async uid => rows(await getDocsFromServer(collection(db, 'cadets', uid, 'flights'))),
    revisions: async (uid, id) => rows(await getDocsFromServer(collection(db, 'cadets', uid, 'flights', id, 'revisions')))
  };
};

// A capability link exposes only the chosen name until accepted. Transactions
// require a live connection so an offline tap can't create a delayed friendship.
function friendService(db, auth, uid) {
  const check = () => { if (auth.currentUser?.uid !== uid) throw Error('ACCOUNT_MISMATCH'); };
  const card = who => doc(db, 'friendCards', who);
  const peers = collection(db, 'friendLinks', uid, 'peers');
  const edge = (who, other) => doc(db, 'friendLinks', who, 'peers', other);
  const invite = token => {
    if (!/^[a-f0-9]{32}$/.test(token)) throw Error('INVALID_INVITE');
    return doc(db, 'friendInvites', token);
  };
  const transact = fn => {
    check();
    return runTransaction(db, async tx => {
      check();
      const result = await fn(tx);
      check();
      return result;
    });
  };
  const values = ({tenths, briefs, rank}) => ({tenths, briefs, ...(Number.isInteger(rank)&&rank>=0&&rank<21?{rank}:{})});
  // Project only the current display fields. A pre-game preview card may
  // still have the retired count. Rewrite just that aggregate document.
  const badge = data => ({name:data.name,...values(data),best:data.best || 0});
  const oldCard = data => !('best' in data) || 'debriefs' in data;
  // answer = -1 open, -2 declined, -3 withdrawn. Scores only, never a
  // flight ID or a replay. A stale tab cannot answer a different challenge.
  function duel(other,token,seed,score,responding,mode='combat') {
    if (!['combat','circuit'].includes(mode) || !Number.isInteger(seed) || seed<0 || seed>=2147483648 || !Number.isInteger(score) ||
        score>99999 || (score<0 && (!responding||![-3,-2].includes(score)))) throw Error('INVALID_GAME');
    return transact(async tx=>{
      const ref=edge(uid,other), link=await tx.get(ref);
      if (!link.exists() || link.data().token!==token) throw Error('NO_FRIEND');
      const current=link.data().duel;
      if (responding) {
        if (!current || current.seed!==seed || (current.from===uid)!==(score===-3)) throw Error('STALE_MATCH');
        if (current.answer===score) return;
        if (current.answer!==-1) throw Error('STALE_MATCH');
      } else if (current?.seed===seed) {
        if (current.from===uid && current.score===score && current.mode===mode) return;
        throw Error('STALE_MATCH');
      } else if (current?.answer===-1 && current.createdAt.toMillis()+86400000>Date.now()) {
        throw Error('STALE_MATCH');
      }
      const [won,lost,draws]=current?.series||[0,0,0];
      const series=!responding&&current?.from!==uid?[lost,won,draws]:[won,lost,draws];
      if(responding&&score>=0)series[current.score>score?0:current.score<score?1:2]++;
      const next=responding?{...current,answer:score,series}:
        {from:uid,seed,mode,score,series,answer:-1,createdAt:serverTimestamp()};
      if (score>=0) {
        const self=await tx.get(card(uid));
        if (!self.exists()) throw Error('NO_FRIEND');
        const prior=self.data();
        if(oldCard(prior)) tx.set(card(uid),{...badge(prior),best:Math.max(prior.best||0,score)});
        else if (score>prior.best) tx.update(card(uid),{best:score});
      }
      tx.update(ref,{duel:next});
      tx.update(edge(other,uid),{duel:next});
    });
  }

  const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
  function liveInfo(l) {
    if (!l?.at) return null;
    const at=l.at.toMillis();
    return {key:l.key,action:l.action,mine:l.from===uid,at,expires:at+(l.action==='accept'?480000:60000)};
  }
  function liveInvite(other,token,action,key) {
    if (action==='offer') key=randomKey();
    if (!/^[a-f0-9]{32}$/.test(key)||!['offer','accept','cancel','decline','end'].includes(action)) throw Error('INVALID_GAME');
    return transact(async tx=>{
      const ref=edge(uid,other),link=await tx.get(ref);
      if (!link.exists()||link.data().token!==token) throw Error('NO_FRIEND');
      const prior=link.data().live;
      if (prior?.key===key&&prior.action===action) return key;
      if (action!=='offer' && (prior?.key!==key || prior.action!==(action==='end'?'accept':'offer') ||
          (action!=='end' && (prior.from===uid)!==(action==='cancel')))) throw Error('STALE_MATCH');
      const live={key,action,from:action==='offer'?uid:prior.from,at:serverTimestamp()};
      tx.update(ref,{live});
      tx.update(edge(other,uid),{live});
      return key;
    });
  }
  function liveTicket(other,key,signal) {return gamePass('join',{other,key},signal);}
  function teamTicket(key,signal){return gamePass('team',key?{key}:{create:true},signal);}
  async function gamePass(path,payload,signal) {
    check();
    const token=await auth.currentUser.getIdToken();
    check();
    const response=await fetch('https://sortie-shahak.yzgershon.workers.dev/'+path,{
      method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal,
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)
    });
    check();
    if (!response.ok) throw Error(response.status===429?'GAME_BUSY':[401,403,409].includes(response.status)?'STALE_MATCH':'GAME_OFFLINE');
    return response.json();
  }
  function peerView(link,profile) {
    const {token,duel,live}=link.data(),series=duel?.series;
    const round=duel?{seed:duel.seed,mode:duel.mode,score:duel.score,answer:duel.answer,
      series:duel.from===uid?series:[series[1],series[0],series[2]],
      mine:duel.from===uid,expires:duel.createdAt.toMillis()+86400000}:null;
    return {id:link.id,...(profile?badge(profile.data()):{}),token,round,...(live?{live:liveInfo(live)}:{})};
  }
  const read = async (tx, token) => {
    const ref = invite(token);
    const snap = tx ? await tx.get(ref) : await getDocFromServer(ref);
    if (!snap.exists() || snap.data().closed) throw Error('INVALID_INVITE');
    if (snap.data().owner === uid) throw Error('SELF_INVITE');
    return snap.data();
  };
  check();
  return {
    uid,
    liveInvite, liveTicket, teamTicket,
    watchProgress(fn,failed) {
      check();
      return onSnapshot(collection(db,'shahakCareers',uid,'devices'),snapshot=>{
        if(auth.currentUser?.uid!==uid||snapshot.metadata.hasPendingWrites)return;
        fn(Object.fromEntries(snapshot.docs.map(row=>[row.id,row.data().xp])));
      },failed);
    },
    postProgress(id,xp) {
      return transact(async tx=>{
        if(!/^[a-f0-9]{32}$/.test(id)||!Number.isSafeInteger(xp)||xp<1||xp>100000000)throw Error('INVALID_XP');
        const ref=doc(db,'shahakCareers',uid,'devices',id);
        const old=(await tx.get(ref)).data()?.xp||0;
        if(xp>old)tx.set(ref,{xp});
      });
    },
    challenge: (other,token,seed,score,mode)=>duel(other,token,seed,score,false,mode),
    respond: (other,token,seed,score)=>duel(other,token,seed,score,true),
    watchIncoming(fn) {
      check();
      return onSnapshot(peers,{includeMetadataChanges:true},snapshot=>{
        if (auth.currentUser?.uid!==uid || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const expiry=[],revision=[],links=new Map();
        for (const peer of snapshot.docs) {
          const {duel,live}=peer.data(),info=liveInfo(live);
          if (duel?.answer===-1 && duel.from!==uid) expiry.push(duel.createdAt.toMillis()+86400000);
          if (info?.action==='offer' && !info.mine) expiry.push(info.expires);
          links.set(peer.id,peerView(peer));
          revision.push([peer.id,duel?.seed,duel?.answer,info?.key,info?.action]);
        }
        fn(expiry,JSON.stringify(revision),links);
      },()=>fn([],null,null));
    },
    // Read the just-committed link in a server transaction. A query shared
    // with an active listener can briefly return its pre-commit snapshot.
    async detail(other) {
      try {
        return await transact(async tx=>{
          const link=await tx.get(edge(uid,other));
          if (!link.exists()) return null;
          return peerView(link,await tx.get(card(other)));
        });
      } catch(error) {
        if (error.code==='permission-denied') return null;
        throw error;
      }
    },
    async list() {
      check();
      const [self, links, invites] = await Promise.all([
        getDocFromServer(card(uid)), getDocsFromServer(peers),
        getDocsFromServer(query(collection(db, 'friendInvites'), where('owner', '==', uid)))
      ]);
      check();
      const friends = await Promise.all(links.docs.map(async link => {
        try {
          const snapshot = await getDocFromServer(card(link.id));
          return peerView(link,snapshot);
        } catch (error) {
          if (error.code !== 'permission-denied') throw error;
          return {id:link.id, unavailable:true};
        }
      }));
      check();
      const pending = invites.docs.map(d => ({token:d.id, ...(d.data().play?{play:true}:{}),name:d.data().name, expires:d.data().createdAt.toMillis()+86400000}))
        .filter(i => i.expires > Date.now()).sort((a,b) => b.expires-a.expires);
      return {name:self.data()?.name || '', best:self.data()?.best || 0, friends, pending};
    },
    async view(token) {
      check();
      const target = await read(null,token);
      const [mine, linked] = await Promise.all([getDocFromServer(card(uid)), getDocFromServer(edge(uid,target.owner))]);
      check();
      if (linked.exists()&&target.play)return {linked:target.owner,play:true};
      if (linked.exists()) throw Error('ALREADY_FRIENDS');
      return {inviter:target.name,...(target.play?{play:true}:{}), name:mine.data()?.name || '', best:mine.data()?.best || 0};
    },
    create(name, stats, play=false) {
      const token = randomKey();
      return transact(async tx => {
        const best=(await tx.get(card(uid))).data()?.best || 0;
        tx.set(card(uid), {name, ...values(stats),best});
        tx.set(invite(token), {owner:uid, name, createdAt:serverTimestamp(), closed:false,...(play===true?{play:true}:{})});
        return token;
      });
    },
    accept(token, name, stats, play=false) {
      const key=play?randomKey():'';
      return transact(async tx => {
        const {owner,play:proposed} = await read(tx,token);
        if(!!proposed!==play) throw Error('INVALID_INVITE');
        if ((await tx.get(edge(uid, owner))).exists()) throw Error('ALREADY_FRIENDS');
        const best=(await tx.get(card(uid))).data()?.best || 0;
        tx.set(card(uid), {name, ...values(stats),best});
        const entry=play?{token,live:{key,action:'accept',from:owner,at:serverTimestamp()}}:{token};
        tx.set(edge(uid, owner), entry);
        tx.set(edge(owner, uid), entry);
        tx.set(invite(token), {closed:true});
        if(play)return {owner,key};
      });
    },
    revoke: token => transact(tx => { tx.set(invite(token), {closed:true}); }),
    remove: other => transact(tx => {
      tx.delete(edge(uid, other));
      tx.delete(edge(other, uid));
    }),
    refresh(stats) {
      return transact(async tx => {
        const self = await tx.get(card(uid));
        if (!self.exists()) return false;
        const totals=values(stats),prior=self.data();
        if(oldCard(prior))tx.set(card(uid),{...badge(prior),...totals});
        else if(Object.keys(totals).some(k=>prior[k]!==totals[k]))tx.update(card(uid),totals);
        return true;
      });
    }
  };
}
