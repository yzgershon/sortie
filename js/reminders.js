/* Device opt-in only. The scheduler receives a subscription URL and times.
   The service worker reads the matching text from a device-only cache. */
(function (g) {
  'use strict';
  var endpoint = 'https://sortie-notebook-reader.yzgershon.workers.dev/reminders';
  var pref = 'sortie:reminder-preference', cacheName = 'sortie-device-reminders';
  var readyUntil = 0, checking = null;
  var revision = 0, queued = Promise.resolve(), busy = false, message = '', started = false;
  var address = new URL('./__local_reminders', location.href).href;
  function preference() {
    try { return JSON.parse(localStorage.getItem(pref)) || {}; } catch (_) { return {}; }
  }
  function available() {
    return !!(g.isSecureContext && g.Notification && g.PushManager && g.caches && navigator.serviceWorker);
  }
  function configured() { return g.Cloud && Cloud.enabled() && g.NotebookImport && NotebookImport.configured(); }
  function paint() {
    var root = document.querySelector('[data-alerts]');
    if (!root) return;
    var on = !!preference().enabled;
    var state = root.parentNode.querySelector('[data-reminder-state]');
    var bell = document.querySelector('[aria-controls="departureAlerts"]');
    if (state || bell) {
      var problem = message === T.alertDenied || message === T.alertError ||
        (on && (!available() || !configured() || Notification.permission !== 'granted' || message === T.alertNotReady));
      var label = problem ? T.reminderIssue : on ? T.reminderOn : T.reminderOff;
      (state || bell).dataset.reminderState = problem ? 'error' : on ? 'on' : 'off';
      if (state) state.textContent = label;
      if (bell) {
        bell.title = T.alertTitle + ' · ' + label;
        bell.setAttribute('aria-label', bell.title);
      }
    }
    var summary = root.parentNode.querySelector('[data-alert-summary]');
    if (summary) summary.textContent = T.alertTitle + (on && message ? ' · ' + message : '');
    root.querySelector('[data-alert-status]').textContent = message || (!configured() ? T.alertNotReady : !available() ? T.alertUnavailable : '');
    var button = root.querySelector('button');
    button.textContent = on ? T.disableAlerts : T.enableAlerts;
    button.disabled = !on && (busy || !available() || !configured() || root.dataset.ready !== 'true');
    root.querySelector('[data-retry-alerts]').hidden = busy || (!on && root.dataset.ready !== 'failed') ||
      (on && message !== T.alertError && message !== T.alertNotReady);
  }
  async function checkReady(root) {
    if (preference().enabled || !configured() || !available()) return;
    if (Date.now() < readyUntil) { root.dataset.ready = 'true'; paint(); return; }
    root.dataset.ready = 'checking';
    message = T.alertChecking; paint();
    try {
      if (!checking) checking = fetch(endpoint, { method:'HEAD', credentials:'omit', redirect:'error',
        cache:'no-store', signal:AbortSignal.timeout(8000) }).then(function (res) {
          if (res.status !== 204) throw Error('UNAVAILABLE');
          readyUntil = Date.now() + 300000;
        }).finally(function () { checking = null; });
      await checking;
      root.dataset.ready = 'true';
      if (!preference().enabled) message = '';
    } catch (_) {
      root.dataset.ready = 'failed';
      if (!preference().enabled) message = T.alertNotReady;
    }
    paint();
  }
  async function call(value) {
    var timer, token;
    try {
      token = await Promise.race([Cloud.notebookToken(), new Promise(function (_, reject) {
        timer = setTimeout(function () { reject(Error('TIMEOUT')); }, 12000);
      })]);
    } finally { clearTimeout(timer); }
    var res = await fetch(endpoint, { method: 'POST', redirect: 'error', credentials: 'omit', cache: 'no-store',
      signal: AbortSignal.timeout(15000), headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(value) });
    if (!res.ok) throw Error(res.status === 503 ? 'UNAVAILABLE' : 'SCHEDULE_FAILED');
    return res.json();
  }
  async function subscription(create, run) {
    var reg = await navigator.serviceWorker.getRegistration();
    if (create && (!reg || !reg.active)) {
      var timeout;
      try {
        reg = await Promise.race([navigator.serviceWorker.ready, new Promise(function (_, reject) {
          timeout = setTimeout(function () { reject(Error('UNAVAILABLE')); }, 15000);
        })]);
      } finally { clearTimeout(timeout); }
    }
    if (!reg || !reg.active) throw Error('UNAVAILABLE');
    var sub = await reg.pushManager.getSubscription();
    if (sub || !create) return sub;
    var response = await call({key:true});
    if (!/^[A-Za-z0-9_-]{87}$/.test(response.key)) throw Error('UNAVAILABLE');
    var bytes = Uint8Array.from(atob(response.key.replace(/-/g, '+').replace(/_/g, '/') + '='), function (c) { return c.charCodeAt(0); });
    if (run !== revision) return null;
    var fresh = await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:bytes});
    if (run !== revision && !preference().enabled) await fresh.unsubscribe();
    return fresh;
  }
  async function local(events) {
    var cache = await caches.open(cacheName);
    if (!events.length) return cache.delete(address);
    return cache.put(address, new Response(JSON.stringify(events), { headers:{'Content-Type':'application/json'} }));
  }
  function sync() {
    if (!preference().enabled || !configured() || !available()) return;
    var run = ++revision;
    busy = true; message = T.alertWaiting; paint();
    var root = document.querySelector('[data-alerts]');
    if (root && root.offsetWidth) preview(root, root.querySelector('[data-details]').checked);
    queued = queued.catch(function () {}).then(async function () {
      if (run !== revision) return;
      try {
        var now = Date.now(), details = preference().details !== false;
        var briefs = Store.trainingSnapshot().filter(function (item) { return !item.deletedAt; }).map(function (item) { return item.record; });
        var events = Departure.events(Departure.plan(briefs, Store, now), now, details, T);
        // Replace even offline, so an old alarm never shows obsolete details.
        await local(events);
        if (run !== revision) {
          if (!preference().enabled) await caches.delete(cacheName);
          return;
        }
        if (Notification.permission !== 'granted') throw Error('DENIED');
        var sub = await subscription(true, run);
        if (run !== revision) return;
        var times = Array.from(new Set(events.map(function (e) { return e.at; })));
        var result = await call({endpoint:sub.endpoint, times:times});
        if (run !== revision) return;
        if (result.count !== times.length) throw Error('SCHEDULE_FAILED');
        message = result.count ? T.alertScheduled(result.count) : T.alertNone;
      } catch (err) {
        if (run === revision) message = err.message === 'DENIED' ? T.alertDenied :
          err.message === 'UNAVAILABLE' ? T.alertNotReady : T.alertError;
      } finally { if (run === revision) { busy = false; paint(); } }
    });
    return queued;
  }
  async function disable(signedOut) {
    if (!preference().enabled && !busy) return;
    revision++; busy = true;
    try { localStorage.removeItem(pref); } catch (_) {}
    message = ''; paint();
    if (g.caches) await caches.delete(cacheName).catch(function () {});
    try {
      if (!available()) return;
      var sub = await subscription(false);
      if (sub) {
        if (!signedOut && configured()) call({endpoint:sub.endpoint,times:[]}).catch(function () {});
        await sub.unsubscribe();
      }
    } catch (_) { message = T.alertError; }
    finally {
      busy = false; paint();
      var root = document.querySelector('[data-alerts]');
      if (root && !signedOut) checkReady(root);
    }
  }
  function preview(root, details) {
    var card = root.querySelector('[data-alert-preview]');
    var now = Date.now();
    var next = Departure.events(Departure.plan(Store.openBriefs(), Store, now), now, details, T)[0];
    card.hidden = !next;
    card.querySelector('small').textContent = T.alertPreview;
    card.querySelector('strong').textContent = next ? next.title : '';
    card.querySelector('p').textContent = next ? next.body : '';
  }
  function mount(root) {
    root.innerHTML = '<p class="field__hint"></p><label><input type="checkbox" data-details><span></span></label>' +
      '<div class="alert-preview" data-alert-preview hidden><img src="icons/icon-192.png" width="38" height="38" alt="">' +
        '<div><small></small><strong></strong><p></p></div></div>' +
      '<button type="button" class="btn"></button><p role="status" data-alert-status></p>' +
      '<button type="button" class="btn" hidden data-retry-alerts></button>';
    root.querySelector('p').textContent = root.parentNode.querySelector('[data-reminder-state]') ? T.reminderPrivacy : T.alertCopy;
    root.querySelector('span').textContent = T.alertDetails;
    var details = root.querySelector('input');
    details.checked = preference().details !== false;
    details.onchange = function () {
      preview(root, details.checked);
      if (!preference().enabled) return;
      try { localStorage.setItem(pref, JSON.stringify({enabled:true, details:details.checked})); sync(); }
      catch (_) { disable(true); }
    };
    root.querySelector('button').onclick = async function () {
      if (preference().enabled) return disable(false);
      if (busy || !available() || !configured()) return;
      var run = ++revision;
      busy = true; paint();
      try {
        var permission = await Notification.requestPermission();
        if (run !== revision) return;
        if (permission !== 'granted') { message = T.alertDenied; return; }
        localStorage.setItem(pref, JSON.stringify({enabled:true,details:details.checked}));
        sync();
      } catch (_) { message = T.alertError; }
      finally { if (run === revision) { busy = false; paint(); } }
    };
    var retry = root.querySelector('[data-retry-alerts]');
    retry.textContent = T.alertRetry;
    retry.onclick = function () { if (preference().enabled) sync(); else checkReady(root); };
    paint();
    // Only check availability when the reminder controls are visible.
    var panel = root.closest('details');
    function refresh() {
      preview(root, details.checked);
      checkReady(root);
    }
    if (panel) panel.addEventListener('toggle', function () { if (panel.open) refresh(); });
    if ((!panel || panel.open) && !root.parentNode.hidden) refresh();
    return refresh;
  }
  function start() {
    if (started) return;
    started = true;
    g.addEventListener('sortie:training-saved',sync);
    g.addEventListener('sortie:account-restored', function (e) { if (e.detail.training) sync(); });
    g.addEventListener('online',function () {
      var root = document.querySelector('[data-alerts]');
      if (root && root.dataset.ready === 'failed' && !preference().enabled) checkReady(root);
      else sync();
    });
    var awaitingUser = false;
    function onIdentity() {
      if (awaitingUser && Cloud.status().role) { awaitingUser = false; sync(); }
    }
    g.addEventListener('sortie:cloud-status', onIdentity);
    g.addEventListener('sortie:session-ended',function () { disable(true); });
    g.addEventListener('sortie:access-denied',function () { disable(true); });
    g.addEventListener('storage', function (e) {
      if (e.key !== pref) return;
      revision++; busy = false; message = '';
      var root = document.querySelector('[data-alerts]');
      if (root) {
        var details = root.querySelector('[data-details]');
        details.checked = preference().details !== false;
        preview(root, details.checked);
      }
      paint();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      var root = document.querySelector('[data-alerts]');
      if (root && root.offsetWidth) preview(root, root.querySelector('[data-details]').checked);
      if (message === T.alertError) sync();
    });
    if (preference().enabled && configured() && !Cloud.status().role) awaitingUser = true;
    else sync();
  }
  g.Reminders = {start:start, mount:mount, disable:disable};
})(window);
