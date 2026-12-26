/* Verified offline shell. A partial release never replaces a working cache. */
var VERSION = 'sortie-v2.1.46';
var SHELL = VERSION + '-shell';
var FONTS = 'sortie-fonts';
var manifestPromise;

// A complete background update may queue behind other assets on mobile.
// Keep ordinary app reads on the short timeout so offline use stays fast.
function timedFetch(request, timeout, read, mode) {
  var controller = new AbortController();
  var timer = setTimeout(function () { controller.abort(); }, timeout || 5000);
  return fetch(request, { cache: mode || 'no-store', signal: controller.signal }).then(read).finally(function () { clearTimeout(timer); });
}
async function digest(response) {
  var buffer = await response.clone().arrayBuffer();
  var hash = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hash)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
}
async function manifest() {
  if (!manifestPromise) manifestPromise = caches.open(SHELL).then(function (cache) {
    return cache.match('./release-manifest.json');
  }).then(function (response) { if (!response) throw Error('No verified release'); return response.json(); });
  return manifestPromise;
}
self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    // Keep fast failures separate from stalls. If several downloads time
    // out together, give slower responses more time and reduce contention.
    var retries = 4, stalls = 8, slow = false;
    async function part(file, read, mode) {
      var attempt = 0;
      for (;;) {
        try { return await timedFetch(file, slow ? 60000 : 25000, read, mode); }
        catch (err) {
          // A browser cache entry may predate the manifest. Refresh it once
          // without charging this against the connection failure budget.
          if (mode === 'force-cache' && err.refresh) { mode = 'reload'; continue; }
          if (err.name === 'AbortError' || err.name === 'TimeoutError') {
            if (!stalls || attempt >= 2) throw err;
            slow = true;
            stalls--;
          } else {
            if (!retries || attempt >= 1) throw err;
            retries--;
          }
          attempt++;
          if (mode === 'force-cache') mode = 'reload';
          await new Promise(function (resolve) { setTimeout(resolve, 750); });
        }
      }
    }
    var release = await part('./release-manifest.json', async function (response) {
      if (!response.ok) throw Error('Release manifest unavailable');
      var value = await response.json();
      if (value.version !== VERSION || !value.files) throw Error('Release version mismatch');
      return value;
    });
    // Reuse only bytes that match the new manifest. A damaged entry or a
    // missing cache falls back to the network. Access is always refreshed.
    var source, sourceName;
    try {
      var shells = (await caches.keys()).filter(function (name) { return /^sortie-v[0-9].*-shell$/.test(name); });
      sourceName = shells.indexOf(SHELL) >= 0 ? SHELL : shells[shells.length - 1];
      if (sourceName) source = await caches.open(sourceName);
    } catch (_) {}
    var files = Object.keys(release.files), entries = [], next = 0;
    async function collect(file) {
      var access = file === './js/auth-config.js';
      if (source && !access) {
        try {
          var hit = await source.match(file);
          if (hit && hit.status === 200 && await digest(hit) === release.files[file]) {
            if (sourceName !== SHELL) entries.push([file, hit]);
            return;
          }
        } catch (_) {}
      }
      // On first install we can reuse browser downloads after verifying
      // each hash. For upgrades refresh anything the old shell could not supply.
      var response = await part(file, async function (asset) {
        if (!asset.ok) throw Error('Unavailable release file: ' + file);
        if (!access && await digest(asset) !== release.files[file]) {
          var mismatch = Error('Incomplete release: ' + file);
          mismatch.refresh = true;
          throw mismatch;
        }
        return asset;
      }, access || source ? 'no-store' : 'force-cache');
      entries.push([file, response]);
    }
    // Start each timeout only when a connection slot is available. On a
    // weak link, a full shell would otherwise exhaust its retries in queue.
    async function drain(slot) {
      try { while (next < files.length && (!slow || slot < 2)) await collect(files[next++]); }
      catch (err) { next = files.length; throw err; }
    }
    await Promise.all([drain(0), drain(1), drain(2), drain(3)]);
    var cache = await caches.open(SHELL);
    await Promise.all(entries.map(function (entry) { return cache.put(entry[0], entry[1]); }));
    await cache.put('./release-manifest.json', new Response(JSON.stringify(release), { headers: { 'Content-Type': 'application/json' } }));
    if (!(await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).some(function (client) { return client.url.indexOf(self.registration.scope) === 0; })) await self.skipWaiting();
  })());
});
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'ACTIVATE') event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    await manifest();
    var keys = await caches.keys();
    var owned = keys.filter(function (key) { return /^sortie-v[0-9].*-shell$/.test(key) && key !== SHELL; });
    var previous = owned[owned.length - 1];
    await Promise.all(keys.filter(function (key) {
      return /^sortie-v[0-9].*-(shell|assets)$/.test(key) && key !== SHELL && key !== previous;
    }).map(function (key) { return caches.delete(key); }));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    event.respondWith((async function () {
      var cache = await caches.open(FONTS), hit = await cache.match(request);
      if (hit) return hit;
      var response = await fetch(request); if (response.ok || response.type === 'opaque') await cache.put(request, response.clone()); return response;
    })()); return;
  }
  if (url.origin !== self.location.origin || url.href.indexOf(self.registration.scope) !== 0) return;
  if (/\/(sw\.js|release-manifest\.json)$/.test(url.pathname)) return;
  event.respondWith((async function () {
    var relative = './' + url.pathname.slice(new URL(self.registration.scope).pathname.length);
    var key = request.mode === 'navigate' ? './index.html' : relative;
    var release = await manifest(), cache = await caches.open(SHELL);
    if (!release.files[key]) return fetch(request);
    // Access configuration deliberately updates without a release version bump.
    if (key === './js/auth-config.js') {
      try { var config = await timedFetch(request); if (config.ok) { await cache.put(key, config.clone()); return config; } } catch (e) {}
      return (await cache.match(key)) || Response.error();
    }
    // No network wait for assets pinned to this installed version. Continue
    // the ordinary service-worker update checks and live access checks.
    var installed = await cache.match(key);
    if (installed && await digest(installed) === release.files[key]) return installed;
    try {
      var response = await timedFetch(request);
      if (response.ok && await digest(response) === release.files[key]) {
        await cache.put(key, response.clone()); return response;
      }
    } catch (e) {}
    return Response.error();
  })());
});

// An empty push wakes an installed app. Only show local details for a due
// reminder. Safari requires a visible notification even for a stale wake-up.
var pushes = Promise.resolve();
async function notifyDue() {
  var name = 'sortie-device-reminders', key = new URL('./__local_reminders', self.registration.scope).href;
  var due = [], now = Date.now();
  try {
    var cache = await caches.open(name), response = await cache.match(key);
    var events = response ? await response.json() : [];
    due = events.filter(function (item) { return item.at <= now + 15000 && item.at > now - 300000; }).map(function (item) {
      if (item.format === 2) return item;
      // While offline or upgrading, v29 caches can still contain goals. Use
      // only the previously generated time until the app rebuilds the cache.
      var time = /^המראה ([0-2]\d:[0-5]\d)(?:\n|$)/.exec(item.body || '');
      return { at:item.at, title:item.title === 'זמן ללבוש בגדי טיסה' ? 'זמן ללבוש בגדי טיסה' : 'זמן להתארגן',
        body:time ? 'המראה ב־' + time[1] : '' };
    });
  } catch (_) {}
  var title = due.length === 1 ? due[0].title : 'תזכורות לטיסה';
  var body = due.length ? due.map(function (item) { return (due.length > 1 ? item.title + ' · ' : '') + item.body; }).join('\n') :
    'לוח הזמנים המעודכן זמין ב־Sortie.';
  await self.registration.showNotification(title, {
    body: body, dir:'rtl', lang:'he', tag: 'sortie-' + (due.length ? due[0].at : 'schedule'),
    badge: new URL('./icons/notification-badge.png', self.registration.scope).href,
    icon: new URL('./icons/icon-192.png', self.registration.scope).href
  });
}
self.addEventListener('push', function (event) {
  pushes = pushes.catch(function () {}).then(notifyDue);
  event.waitUntil(pushes);
});
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil((async function () {
    var windows = await self.clients.matchAll({type:'window'});
    var active = windows.find(function (w) { return w.url.startsWith(self.registration.scope); });
    // Never navigate away from a live edit on a notification click.
    if (active) {
      if (active.postMessage) active.postMessage('sortie:open-next');
      return active.focus();
    }
    return self.clients.openWindow(new URL('./index.html#/next', self.registration.scope).href);
  })());
});
