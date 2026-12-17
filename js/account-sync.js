/* One pair of server-confirmed Firestore listeners per signed-in account.
 * Compare each record to this device's last acknowledgement, never to wall
 * clocks. A missing cloud row is not a delete. Private removals use tombstones.
 * v31's training journal and immutable revisions keep their original meanings. */
(function (g) {
  'use strict';
  const {canonical,project} = g.CloudCore, Store = g.Store;
  const bindingKey = 'sortie:cloud-binding';
  function parse(text) {
    return JSON.parse(text,(k,v) => {
      if (['__proto__','prototype','constructor'].includes(k)) throw Error('INVALID_ACCOUNT_DATA');
      return v;
    });
  }
  function check(ok) { if (!ok) throw Error('INVALID_ACCOUNT_DATA'); }
  function keyOf(p) { return p.record ? p.record.id : JSON.stringify([p.kind,p.id]); }
  function equalRecord(a,b) {
    return a && b && a.record && b.record && a.deletedAt === b.deletedAt && canonical(a.record) === canonical(b.record);
  }
  function journal(raw) {
    const s = raw ? parse(raw) : {schema:1,ack:{},conflicts:{}};
    check(s.schema === 1 && s.ack && s.conflicts);
    // Only the upload-only journal predates explicit completion markers.
    // In two-way journals an acknowledgment can be a download.
    if (!s.privateAck && !s.lastSync && Object.keys(s.ack).length) s.completionPending = true;
    for (const name of ['ack','conflicts','privateAck','privateConflicts','localBase']) {
      s[name] = Object.assign(Object.create(null),s[name]);
    }
    return s;
  }
  function flightPayload(record, questions, deletedAt, instructor) {
    const flight = project(record,questions,deletedAt);
    // Personal logs have no instructor-facing projection. Preserve local
    // record metadata such as dismissed suggestions without widening cadet sharing.
    if (instructor) flight.record = record;
    return flight;
  }
  function validate(p, scope, instructor) {
    check(p && p.schema === 1);
    if (scope) {
      check(!p.record && Object.keys(p).length === 4 && Store.validPrivate(p));
    } else {
      check(p.record && typeof p.record.id === 'string' && p.record.id && Array.isArray(p.questions));
      check(!p.deletedAt || (Number.isFinite(p.deletedAt) && p.deletedAt > 0));
      Store.inspectImport(JSON.stringify({flights:[p.record],questions:p.questions}));
      check(canonical(flightPayload(p.record,p.questions,p.deletedAt,instructor)) === canonical(p));
    }
  }
  function create(o) {
    const checked = new WeakMap();
    let user, generation = 0, stop, timer, running, again, info = {phase:'signin'};
    let server, version, pending, decisions, conflicts;
    const storage = o.storage, hash = o.hash, adapter = o.adapter;
    function emit(phase, data) {
      info = Object.assign({},info,data,{phase,email:user && user.email,uid:user && user.uid});
      o.changed(info);
    }
    function active(run) {
      if (!user || run !== generation) return false;
      const b = parse(storage.getItem(bindingKey));
      return b && b.uid === user.uid && b.email === user.email && (!o.authorized || o.authorized(user));
    }
    function disconnect() {
      if (stop) stop();
      stop = null; clearTimeout(timer);
    }
    function identity(next) {
      disconnect(); generation++; user = next;
      server = [null,null]; version = 0; pending = new Map(); decisions = new Map(); conflicts = [];
      info = {pending:0,conflicts:0,lastSync:null};
      emit(user ? 'unlinked' : 'signin');
    }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(sync,120);
    }
    function watch(run) {
      stop = adapter.watchAccount(user.uid,(priv, rows) => {
        if (!active(run)) return;
        const scope = +priv;
        server[scope] = rows;
        version++;
        if (server.every(Boolean)) schedule();
      }, err => {
        if (run !== generation) return;
        disconnect(); generation++; server = [null,null]; pending.clear();
        emit('error',{error:err.code || 'LISTEN_FAILED'});
      }, user.role === 'instructor');
    }
    async function encode(p) {
      const payload = canonical(p);
      return {id:keyOf(p), payload, digest:await hash(payload), p};
    }
    async function remoteRows(rows,scope,instructor) {
      if (checked.has(rows)) return checked.get(rows);
      const map = new Map();
      for (const r of rows) {
        check(typeof r.payload === 'string' && await hash(r.payload) === r.digest);
        const p = parse(r.payload);
        validate(p,scope,instructor);
        const id = keyOf(p);
        check(!map.has(id) && await hash(id) === r.id);
        map.set(id,{id,p,digest:r.digest});
      }
      checked.set(rows,map);
      return map;
    }
    async function localRows(data, state, scope, instructor) {
      const map = new Map();
      const items = scope ? Store.privateItems(data) : Store.trainingSnapshot().map(row => flightPayload(row.record,row.questions,row.deletedAt,instructor));
      for (const p of items) {
        // The public tombstone already restores a saved flight. Only its
        // private drafts (or a never-shared trash entry) require an archive.
        if (scope && p.kind === 'archive' && state.ack[p.id] && !(p.value.drafts || []).some(Boolean)) continue;
        const entry = await encode(p);
        check(!map.has(entry.id));
        map.set(entry.id,entry);
      }
      if (scope) for (const id of Object.keys(state.privateAck)) {
        if (!map.has(id)) {
          const [kind,key] = parse(id);
          const p = {schema:1,kind,id:key,value:null};
          validate(p,1); map.set(id,await encode(p));
        }
      }
      return map;
    }
    async function cycle(run) {
      if (!active(run)) return;
      if (!o.online()) { emit('offline'); return; }
      if (!stop) watch(run);
      if (!server.every(Boolean)) { emit('syncing'); return; }
      const uid = user.uid, instructor = user.role === 'instructor';
      const key = (instructor ? 'sortie:instructor-journal:' : 'sortie:cloud-journal:') + uid;
      const previous = storage.getItem(key), state = journal(previous);
      const data = Store.accountData(), before = JSON.stringify(data), revision = version;
      const downloads = [], writes = [], issues = [];
      let waiting = 0, trainingBlocked = false;
      const current = () => active(run) && storage.getItem(key) === previous &&
        revision === version && JSON.stringify(Store.accountData()) === before;
      for (const scope of [0,1]) {
        const ack = scope ? state.privateAck : state.ack;
        const held = scope ? state.privateConflicts : state.conflicts;
        const local = await localRows(data,state,scope,instructor), remote = await remoteRows(server[scope],scope,instructor);
        if (!active(run)) return;
        for (const id of new Set([...local.keys(),...remote.keys()])) {
          const a = local.get(id), b = remote.get(id), base = ack[id], k = scope + ':' + id;
          const sent = pending.get(k);
          // A successful transaction can resolve before its listener fires.
          // Never interpret the old snapshot as a subsequent remote edit.
          if (sent && (b && b.digest) === sent.base) {
            if (Date.now() - sent.at > 15000) {
              disconnect(); server = [null,null]; pending.clear(); schedule(); return;
            }
            if (!scope) trainingBlocked = true;
            waiting++; continue;
          }
          pending.delete(k);
          const decision = decisions.get(k);
          const choice = decision && a && b && decision.local === a.digest && decision.remote === b.digest ? decision.choice : null;
          function accept() {
            // A device can close after Firestore commits but before local
            // acknowledgment. Recover only this device's exact upload intent.
            if (!scope && state.uploadIntent && state.uploadIntent.id === id) {
              if (state.uploadIntent.digest === b.digest) state.completionPending = true;
              delete state.uploadIntent;
            }
            ack[id] = b.digest;
            if (!scope) delete state.localBase[id];
            delete held[id];
          }
          if (a && b && (a.digest === b.digest || equalRecord(a.p,b.p))) {
            accept();
            if (!scope && a.digest !== b.digest) state.localBase[id] = a.digest;
            continue;
          }
          if (!a && b && scope && b.p.value === null) { accept(); continue; }
          // A prior device's unsent trash is private recovery material. Never
          // publish it to an instructor or silently resurrect it on login.
          if (!scope && a && a.p.deletedAt && !base && !b) continue;
          // A new installation chooses a course before sync starts. It must
          // not publish that default over a populated phone's first upload.
          if (scope && !base && !b && a && a.p.kind === 'pref' && a.p.id === 'course' &&
              local.size === 1 && !data.flights.length && !data.trash.length) continue;
          const unchanged = a && (a.digest === base || (!scope && state.localBase[id] === a.digest));
          const suggested = scope && !base && a && b && a.p.kind === 'pref' && a.p.id === 'course' &&
            (!data.flights.length && !data.trash.length && !Object.keys(data.drafts).length);
          if (b && (!a || unchanged || suggested || choice === 'remote')) {
            downloads.push(b.p); accept(); continue;
          }
          if (a && ((!b && !base) || (b && b.digest === base) || choice === 'local')) {
            writes.push({scope,id,k,item:a,base:b && b.digest}); continue;
          }
          if (!a || !b) throw Error('ACCOUNT_HISTORY_MISSING');
          // Both changed. Retain the candidate as an immutable revision, never
          // promote it to current until the cadet resolves this exact pair.
          if (held[id] !== a.digest) writes.push({scope,id,k,item:a,retain:true});
          if (!scope) trainingBlocked = true;
          issues.push({key:k,local:a,remote:b});
        }
      }
      if (!current()) { schedule(); return; }
      conflicts = issues;
      const count = issues.length;
      if (downloads.length) {
        if (o.editing && o.editing()) {
          waiting += downloads.length;
          // Until the editor closes these acknowledgments must not advance.
          for (const p of downloads) {
            if (p.record) trainingBlocked = true;
            const id = keyOf(p), field = p.record ? 'ack' : 'privateAck';
            const original = journal(previous);
            for (const name of [field,p.record ? 'conflicts':'privateConflicts','localBase']) {
              if (original[name][id]) state[name][id] = original[name][id]; else delete state[name][id];
            }
          }
        } else {
          state.receivedPending = true;
          Store.applyAccount(data, downloads, key, state);
          for (const p of downloads) decisions.delete((p.record ? '0:' : '1:') + keyOf(p));
          emit('syncing',{pending:writes.length,conflicts:count});
          again = true; return; // Reproject after applying any question definitions.
        }
      }
      let saved = previous;
      function persist() {
        if (storage.getItem(key) !== saved) throw Error('ACCOUNT_CHANGED_IN_ANOTHER_TAB');
        const text = JSON.stringify(state);
        storage.setItem(key,text); saved = text;
      }
      if (JSON.stringify(state) !== previous) persist();
      if (writes.length) emit('syncing',{pending:writes.length+waiting, conflicts:count});
      // Send course and templates before the instructor's first flights so a
      // fresh browser does not invent its own definitions from partial records.
      if (instructor && !previous) {
        const priority = w => !w.scope ? 2 : w.item.p.kind === 'pref' && w.item.p.id === 'course' ? 0 : 1;
        writes.sort((a,b) => priority(a) - priority(b));
      }
      async function finishTraining() {
        if (instructor || trainingBlocked || !state.completionPending) return;
        await adapter.complete(uid);
        if (!active(run)) return;
        delete state.completionPending;
        state.changedPending = true;
        persist();
      }
      // Cadet uploads precede private writes. A private conflict or a failed
      // notebook transfer must not hide a completed flight upload.
      let privatePhase = false;
      for (const w of writes) {
        if (!active(run)) return;
        if (before !== JSON.stringify(Store.accountData())) { schedule(); return; }
        const {scope,id,item,k} = w;
        if (scope && !privatePhase) {
          privatePhase = true;
          await finishTraining();
          if (!active(run)) return;
          if (before !== JSON.stringify(Store.accountData())) { schedule(); return; }
        }
        const training = !instructor && !scope && !w.retain;
        if (training) {
          state.uploadIntent = {id,digest:item.digest};
          persist();
        }
        const result = await adapter.put(uid,{id,payload:item.payload,digest:item.digest},w.base || null,!!scope,!!w.retain,instructor);
        if (!active(run)) return;
        if (training) delete state.uploadIntent;
        const held = scope ? state.privateConflicts : state.conflicts;
        if (w.retain) held[id] = item.digest;
        else if (result.conflict) { persist(); schedule(); emit('syncing'); return; }
        else {
          (scope ? state.privateAck : state.ack)[id] = item.digest;
          if (!scope) delete state.localBase[id];
          if (training && result.written !== false) state.completionPending = true;
          state.changedPending = true;
          delete held[id];
          pending.set(k,{base:w.base,at:Date.now()});
          decisions.delete(k);
        }
        persist();
      }
      if (!active(run)) return;
      if (before !== JSON.stringify(Store.accountData())) { schedule(); emit('syncing'); return; }
      await finishTraining();
      if (!active(run)) return;
      if (before !== JSON.stringify(Store.accountData())) { schedule(); emit('syncing'); return; }
      if (!count && !waiting && (state.receivedPending || state.changedPending)) {
        delete state.receivedPending;
        delete state.changedPending;
        state.lastSync = new Date().toISOString(); persist();
      }
      emit(count ? 'conflict' : waiting ? 'syncing' : 'synced',{pending:waiting,conflicts:count,lastSync:state.lastSync,error:null});
    }
    function sync() {
      if (running) { again = true; return running; }
      const run = generation;
      running = Promise.resolve().then(() => o.lock ? o.lock(() => cycle(run)) : cycle(run)).catch(err => {
        if (run === generation) emit('error',{error:String(err.code || err.message || 'CLOUD_ERROR')});
      }).finally(() => { running = null; if (again) { again = false; sync(); } });
      return running;
    }
    function link() {
      if (!user) throw Error('SIGN_IN_REQUIRED');
      const b = parse(storage.getItem(bindingKey));
      if (b && (b.uid !== user.uid || b.email !== user.email)) throw Error('ACCOUNT_MISMATCH');
      storage.setItem(bindingKey,JSON.stringify({uid:user.uid,email:user.email}));
      return sync();
    }
    function resolve(issue,choice) {
      if (!active(generation) || !conflicts.includes(issue) || !['local','remote'].includes(choice)) return;
      decisions.set(issue.key,{choice,local:issue.local.digest,remote:issue.remote.digest});
      return sync();
    }
    return {identity,link,sync,resolve,conflicts:() => active(generation) ? conflicts.slice() : [],status:() => info};
  }
  g.AccountSync = {create};
})(window);
