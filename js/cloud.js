/* Opt-in deployment switch. Local saving never waits for network or authentication. */
(function (g) {
  'use strict';
  var adapter, engine, access, user, started = false, timer, generation = 0;
  var ownerIssue = false, ownerKey = 'sortie:cloud-local-owner';
  var verifiedKey = 'sortie:verified-access', lastCheck = 0;
  var state = { phase: 'disabled', pending: 0, conflicts: 0 };
  function enabled() { var c = g.CLOUD_CONFIG; return !!(c && c.enabled && c.firebase && c.firebase.projectId && c.firebase.apiKey); }
  // Remember the account attached to pre-cloud local history before sign-out or
  // a Google return replaces it. This private hint never leaves this device.
  function rememberLocalOwner(email) {
    if (!enabled() || !email || !g.Store) return;
    try {
      if (localStorage.getItem('sortie:cloud-binding') || localStorage.getItem(ownerKey)) return;
      var hasWork;
      try {
        hasWork = g.Store.count() || Object.keys(g.Store.drafts()).length || g.Store.nextGoals().length ||
          (g.Store.trash && g.Store.trash().length) ||
          (g.Store.privateItems && g.Store.privateItems(g.Store.accountData()).some(function (row) {
            return row.kind !== 'pref' || row.id !== 'course';
          })) || (g.Workspace && g.Workspace.all().notes.length);
      } catch (_) {
        // Damaged work still belongs to the previous account. Keep the
        // verified recovery/export screen reachable for that account.
        hasWork = true;
      }
      if (hasWork) localStorage.setItem(ownerKey, JSON.stringify(String(email).trim().toLowerCase()));
    } catch (_) { ownerIssue = true; }
  }
  function localOwnerMatches(email) {
    if (ownerIssue) throw Error('LOCAL_OWNER_UNAVAILABLE');
    var raw = localStorage.getItem(ownerKey);
    if (!raw) return true;
    var owner = JSON.parse(raw);
    if (typeof owner !== 'string' || !owner) throw Error('LOCAL_OWNER_DAMAGED');
    return owner === email;
  }
  function requireLocalAccount(identity) {
    if (!localOwnerMatches(identity.email)) throw Error('LOCAL_ACCOUNT_MISMATCH');
    var raw = localStorage.getItem('sortie:cloud-binding');
    if (!raw) return;
    var binding = JSON.parse(raw);
    if (!binding || binding.uid !== identity.uid || binding.email !== identity.email) throw Error('LOCAL_ACCOUNT_MISMATCH');
  }
  function changed(next) {
    state = Object.assign({}, next, { role: access && access.role });
    g.dispatchEvent(new CustomEvent('sortie:cloud-status'));
  }
  function api() {
    if (!enabled()) throw Error('CLOUD_DISABLED');
    if (!adapter) adapter = g.FirebaseAdapter(g.CLOUD_CONFIG.firebase);
    return adapter;
  }
  // This is an offline convenience receipt, not a server credential. Device
  // storage is not a protection boundary against someone controlling the device.
  function rememberVerified(identity) {
    try { localStorage.setItem(verifiedKey, JSON.stringify({ uid: identity.uid, email: identity.email, at: Date.now() })); }
    catch (_) { throw Error('SIGNIN_STORAGE'); }
  }
  function forgetVerified() { try { localStorage.removeItem(verifiedKey); } catch (_) {} }
  function wasVerified(identity) {
    try {
      var receipt = JSON.parse(localStorage.getItem(verifiedKey));
      return !!(identity && identity.verified && receipt && receipt.uid === identity.uid && receipt.email === identity.email && receipt.at > 0);
    } catch (_) { return false; }
  }
  function transient(err) {
    return ['unavailable', 'deadline-exceeded', 'auth/network-request-failed', 'VERIFY_TIMEOUT'].includes(String(err.code || err.message));
  }
  function denied(err) {
    return ['permission-denied', 'unauthenticated', 'auth/user-disabled', 'auth/user-token-expired', 'auth/invalid-user-token', 'NOT_ENROLLED', 'INSTRUCTOR_REQUIRED'].includes(String(err.code || err.message));
  }
  function bounded(promise) {
    var timeout;
    return Promise.race([promise, new Promise(function (_, reject) {
      timeout = setTimeout(function () { reject(Error('VERIFY_TIMEOUT')); }, 12000);
    })]).finally(function () { clearTimeout(timeout); });
  }
  async function membershipFor(identity) {
    var membership = await api().access(identity.uid);
    if (!membership || membership.active !== true || !['cadet', 'instructor'].includes(membership.role)) throw Error('NOT_ENROLLED');
    return membership;
  }
  function invalidate(err) {
    forgetVerified(); access = null; if (engine) engine.identity(null);
    changed({ phase: 'not-enrolled', error: String(err.code || err.message) });
    g.dispatchEvent(new CustomEvent('sortie:access-denied'));
  }
  async function verifySession(email) {
    var identity;
    try { identity = await bounded(api().restore()); }
    catch (err) { if (denied(err)) { forgetVerified(); throw Error('NOT_ENROLLED'); } throw err; }
    if (!identity || !identity.verified || identity.email !== email) throw Error('ACCOUNT_MISMATCH');
    requireLocalAccount(identity);
    if (navigator.onLine === false) {
      if (wasVerified(identity)) return Object.assign({}, identity, { offline: true });
      throw Error('OFFLINE_NOT_VERIFIED');
    }
    try {
      await bounded(membershipFor(identity));
      rememberVerified(identity); lastCheck = Date.now(); return identity;
    } catch (err) {
      if (denied(err)) { forgetVerified(); throw Error('NOT_ENROLLED'); }
      if (transient(err) && wasVerified(identity)) return Object.assign({}, identity, { offline: true });
      throw err;
    }
  }
  function hash(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) {
      return Array.from(new Uint8Array(b)).map(function (n) { return n.toString(16).padStart(2, '0'); }).join('');
    });
  }
  function sessionEnded() {
    forgetVerified();
    g.dispatchEvent(new CustomEvent('sortie:session-ended'));
  }
  var connecting = null;
  function identify(next) {
    var task = identifyUser(next);
    connecting = task;
    function done() { if (connecting === task) connecting = null; }
    task.then(done, done);
    return task;
  }
  function canSync() {
    // The legacy upload-only adapter can only write to cadet collections.
    return !!(access && (access.role === 'cadet' || (access.role === 'instructor' && adapter.watchAccount)));
  }
  async function identifyUser(next) {
    var hadUser = !!user, run = ++generation; user = next; access = null; engine.identity(null);
    if (!next) { if (hadUser || g.Auth.rawSession()) sessionEnded(); return; }
    var session = g.Auth.rawSession();
    if (!next.verified || !session || session.email !== next.email) {
      changed({ phase: 'account-mismatch' }); sessionEnded(); return;
    }
    changed({ phase: 'connecting', email: next.email });
    try {
      var membership = await bounded(membershipFor(next));
      if (run !== generation) return;
      rememberVerified(next); lastCheck = Date.now();
      access = membership;
      if (!canSync()) { changed({ phase: 'instructor', email: next.email }); return; }
      if (!localOwnerMatches(next.email)) { changed({ phase: 'account-mismatch', email: next.email }); return; }
      engine.identity(Object.assign({},next,{role:membership.role})); await engine.link();
    } catch (err) {
      if (run === generation && denied(err)) { invalidate(err); return; }
      if (run === generation) changed({ phase: err.message === 'ACCOUNT_MISMATCH' ? 'account-mismatch' : navigator.onLine === false ? 'offline' : 'error', error: String(err.code || err.message) });
    }
  }
  // Renew membership without replacing two live queries on every brief
  // background/foreground transition. Role and account changes still rebind.
  async function revalidate() {
    var prior = user, run = generation;
    if (connecting || !prior) return;
    if (!canSync() || !adapter.watchAccount || ['error','offline'].includes(state.phase)) return identify(user);
    try {
      var verified = await bounded(membershipFor(prior));
      if (run !== generation) return;
      if (verified.role !== access.role || !g.Auth.rawSession() || g.Auth.rawSession().email !== prior.email) return identify(user);
      requireLocalAccount(prior);
      lastCheck = Date.now(); rememberVerified(prior); schedule();
    } catch (err) {
      if (run !== generation) return;
      if (denied(err)) invalidate(err);
      else identify(user);
    }
  }
  function schedule() {
    if (!engine || !canSync()) return;
    clearTimeout(timer); timer = setTimeout(function () { engine.sync(); }, 400);
  }
  function schedulePrivate() {
    if (!engine || !canSync()) return;
    clearTimeout(timer); timer = setTimeout(function () { engine.sync(); }, 1400);
  }
  function start() {
    if (started || !enabled()) return; started = true;
    var syncEngine = api().watchAccount ? g.AccountSync : g.CloudCore;
    engine = syncEngine.create({ storage: localStorage, snapshot: g.Store.trainingSnapshot, hash: hash,
      authorized: function (identity) {
        var session = g.Auth.rawSession();
        return canSync() && access.role === identity.role && user && user.uid === identity.uid &&
          session && identity.email === session.email && localOwnerMatches(identity.email);
      },
      editing: function () { return !!(g.accountEditing && g.accountEditing()); },
      adapter: api(), changed: changed, online: function () { return navigator.onLine !== false; },
      lock: navigator.locks ? function (fn) { return navigator.locks.request('sortie-training-sync', fn); } : null });
    changed({ phase: 'connecting' });
    api().onUser(identify);
    g.addEventListener('sortie:training-saved', schedule);
    g.addEventListener('sortie:private-saved', schedulePrivate);
    g.addEventListener('hashchange', schedule);
    g.addEventListener('sortie:editor-closed', schedule);
    g.addEventListener('online', function () { identify(user); });
    g.addEventListener('offline', function () { if (canSync()) engine.sync(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        if (canSync()) engine.sync();
      } else if (navigator.onLine !== false && Date.now() - lastCheck > 60000) revalidate();
      else schedule();
    });
    g.addEventListener('storage', function (e) {
      if (e.key === 'sortie:auth' || !e.key) identify(user);
      else if (/^sortie:(mirror|trash|settings$|workspace|draft|feedback-draft)/.test(e.key)) {
        if (canSync() && g.Store.refreshAccount && !localStorage.getItem('sortie:transaction')) {
          g.Store.refreshAccount();
          g.dispatchEvent(new CustomEvent('sortie:account-restored', {detail:{training:e.key === 'sortie:mirror'}}));
        }
        schedule();
      }
    });
    // Retry failed/interrupted uploads while the app is in use, with bounded traffic.
    setInterval(function () {
      if (document.visibilityState !== 'hidden' && navigator.onLine !== false) {
        if (Date.now() - lastCheck > 5 * 60000) revalidate();
        else if (canSync()) schedule();
      }
    }, 60000);
  }
  g.Cloud = {
    enabled: enabled, start: start, verifySession: verifySession, rememberLocalOwner: rememberLocalOwner, status: function () { return Object.assign({}, state); },
    acceptGoogle: async function (token, expectedEmail) {
      if (!enabled()) throw Error('CLOUD_DISABLED');
      // An account chosen by mistake must not replace Firebase's existing
      // session on a device containing another user's journal.
      var existing = JSON.parse(localStorage.getItem('sortie:cloud-binding'));
      if (!localOwnerMatches(expectedEmail) || (existing && existing.email !== expectedEmail)) throw Error('LOCAL_ACCOUNT_MISMATCH');
      var cancelled = false;
      forgetVerified();
      try {
        return await bounded((async function () {
          var identity = await api().signIn(token);
          if (!identity || !identity.verified || identity.email !== expectedEmail) throw Error('ACCOUNT_MISMATCH');
          await membershipFor(identity);
          requireLocalAccount(identity);
          if (cancelled) throw Error('SIGNIN_CANCELLED');
          rememberVerified(identity); lastCheck = Date.now();
          return identity;
        })());
      }
      catch (err) { cancelled = true; forgetVerified(); changed({ phase: 'error', error: String(err.code || err.message) }); throw err; }
    },
    signOut: async function () {
      if (g.Reminders) await g.Reminders.disable(true);
      generation++; access = null; user = null; if (engine) engine.identity(null);
      forgetVerified();
      if (adapter) await adapter.signOut();
    },
    link: function () {
      if (!canSync()) return Promise.reject(Error('NOT_ENROLLED'));
      return engine.link();
    },
    retry: function () { return identify(user); },
    conflicts: function () { return engine && engine.conflicts ? engine.conflicts() : []; },
    resolve: function (issue,choice) { if (engine && engine.resolve) return engine.resolve(issue,choice); },
    notebookToken: async function () {
      // Returning from the camera can trigger membership revalidation. Wait
      // for that lookup instead of mistaking its temporary state for sign-out.
      if (connecting && !access) await connecting;
      if (!access && user && enabled() && navigator.onLine !== false && !connecting) await identify(user);
      if (!enabled() || !user || !access || !['cadet', 'instructor'].includes(access.role)) throw Error('SIGN_IN');
      requireLocalAccount(user);
      return api().notebookToken();
    },
    // A confirmed invitation can still be copied if connectivity changes
    // while the system share picker is open. This grants no database access.
    // Use the same verified binding offline. Never transfer game earnings
    // from a stale browser session to a different Google identity.
    careerOwner: function () {
      if (!enabled()) return 'local';
      try {
        var session = g.Auth.rawSession();
        var identity = user || JSON.parse(localStorage.getItem(verifiedKey) || 'null');
        if (!session || !identity || !identity.uid || session.email !== identity.email) return '';
        requireLocalAccount(identity);
        return identity.uid;
      } catch (_) { return ''; }
    },
    ownsActiveAccount: function (uid) {
      try {
        var session = g.Auth.rawSession();
        if (!canSync() || !uid || !user || user.uid !== uid || !session || user.email !== session.email) return false;
        requireLocalAccount(user);
        return true;
      } catch (_) { return false; }
    },
    friends: function () {
      if (!canSync() || !user || !api().friends || state.phase !== 'synced' || navigator.onLine === false) throw Error('SYNC_REQUIRED');
      requireLocalAccount(user);
      return api().friends(user.uid);
    },
    roster: function () {
      if (!access || access.role !== 'instructor') return Promise.reject(Error('INSTRUCTOR_REQUIRED'));
      return api().roster(user.uid);
    },
    flights: function (uid) {
      if (!access || access.role !== 'instructor') return Promise.reject(Error('INSTRUCTOR_REQUIRED'));
      return api().flights(uid);
    },
    revisions: function (uid, id) {
      if (!access || access.role !== 'instructor') return Promise.reject(Error('INSTRUCTOR_REQUIRED'));
      return api().revisions(uid, id);
    }
  };
})(window);
