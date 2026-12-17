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
