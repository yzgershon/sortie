// Web Push carries an empty wake-up. Names, goals and titles stay on the device.
// One object per verified member, with a replacement schedule per subscription.
import { Buffer } from 'node:buffer';

const minute = 60000, expiry = 5 * minute;
const encode = data => Buffer.from(data).toString('base64url');
const invalid = () => Object.assign(Error('INVALID_SCHEDULE'), {status:400});
export function validateSchedule(value, now = Date.now()) {
  if (!value || Object.keys(value).sort().join() !== 'endpoint,times' ||
      typeof value.endpoint !== 'string' || value.endpoint.length > 2048 ||
      !Array.isArray(value.times) || value.times.length > 64) throw invalid();
  let url;
  try { url = new URL(value.endpoint); } catch { throw invalid(); }
  const apple = /^([a-z0-9-]+\.)*push\.apple\.com$/.test(url.hostname);
  const chrome = url.hostname === 'fcm.googleapis.com' && /^\/(fcm\/send|wp)\/[A-Za-z0-9_:-]+$/.test(url.pathname);
  const firefox = url.hostname === 'updates.push.services.mozilla.com' && url.pathname.startsWith('/wpush/');
  if (!(apple || chrome || firefox) || url.protocol !== 'https:' || url.port || url.username ||
      url.password || url.hash || url.search || url.pathname.length < 12 || url.href !== value.endpoint) throw invalid();
  if (value.times.some(t => !Number.isSafeInteger(t) || t % minute !== 0 || t > now + 366 * 86400000 || t < now - minute)) throw invalid();
  return { endpoint: url.href, times: [...new Set(value.times.filter(t => t > now))].sort((a,b) => a-b) };
}
function vapid(env) {
  const key = JSON.parse(env.REMINDER_VAPID_JWK);
  const publicKey = encode(Buffer.concat([Buffer.from([4]), Buffer.from(key.x,'base64url'), Buffer.from(key.y,'base64url')]));
  if (key.kty !== 'EC' || key.crv !== 'P-256' || !key.d || publicKey.length !== 87) throw Error('UNAVAILABLE');
  return { key, publicKey };
}
export const publicKey = env => vapid(env).publicKey;
async function authorization(env, aud, now, storage) {
  const keys = vapid(env), name = 'jwt:' + aud;
  const cached = await storage.get(name);
  if (cached && cached.until > now && cached.publicKey === keys.publicKey) return cached.value;
  const token = encode(JSON.stringify({typ:'JWT',alg:'ES256'})) + '.' +
    encode(JSON.stringify({aud,exp:Math.floor(now / 1000) + 43200,sub:'https://yzgershon.github.io/sortie/'}));
  const key = await crypto.subtle.importKey('jwk', keys.key, {name:'ECDSA',namedCurve:'P-256'}, false, ['sign']);
  const sig = await crypto.subtle.sign({name:'ECDSA', hash:'SHA-256'}, key, new TextEncoder().encode(token));
  const value = 'vapid t=' + token + '.' + encode(sig) + ', k=' + keys.publicKey;
  await storage.put(name,{value,publicKey:keys.publicKey,until:now + 6 * 3600000});
  return value;
}
async function save(tx, rows) {
  if (!rows.length) { await tx.delete('schedules'); await tx.deleteAlarm(); return; }
  await tx.put('schedules', rows);
  await tx.setAlarm(Math.min(...rows.map(row => Math.max(row.retry || 0, row.times[0]))));
}
export class FlightReminders {
  constructor(ctx, env) { this.storage = ctx.storage; this.env = env; }
  async fetch(request) {
    const entry = validateSchedule(await request.json());
    return this.storage.transaction(async tx => {
      const now = Date.now(), rate = await tx.get('rate') || {};
      const count = rate.since > now - minute ? rate.count + 1 : 1;
      if (count > 20) return new Response(null,{status:429});
      const rows = (await tx.get('schedules') || []).filter(r => r.endpoint !== entry.endpoint);
      if (entry.times.length && rows.length >= 5) return new Response(null,{status:429});
      if (entry.times.length) rows.push({...entry,version:crypto.randomUUID()});
      await tx.put('rate',{count,since:count === 1 ? now : rate.since});
      await save(tx, rows);
      return Response.json({count:entry.times.length});
    });
  }
  async alarm() {
    const now = Date.now(), rows = await this.storage.get('schedules') || [];
    const changes = new Map();
    for (const row of rows) {
      if (row.times[0] > now || row.retry > now) continue;
      const due = row.times.filter(t => t <= now && t + expiry > now);
      let retry = false, gone = false;
      if (due.length && this.env.REMINDERS_ENABLED === 'true') {
        let deadline;
        try {
          const auth = await authorization(this.env, new URL(row.endpoint).origin, now, this.storage);
          // The pinned Workers runtime rejects redirect:'error' before sending.
          // Never follow a redirect with the VAPID authorization header.
          const controller = new AbortController();
          deadline = setTimeout(() => controller.abort(), 12000);
          const res = await fetch(row.endpoint,{method:'POST',redirect:'manual',signal:controller.signal,
            headers:{Authorization:auth,TTL:String(Math.max(1,Math.ceil((due.at(-1)+expiry-Date.now())/1000))),Urgency:'high'}});
          gone = res.status === 404 || res.status === 410;
          retry = res.status === 408 || res.status === 429 || res.status >= 500;
          // A failure while dropping the response must not repeat an accepted push.
          if (res.body) await res.body.cancel().catch(() => {});
        } catch { retry = true; }
        finally { clearTimeout(deadline); }
      }
      const times = gone ? [] : row.times.filter(t => t > now || (retry && t + expiry > now + minute));
      changes.set(row.version, {...row,times,retry:retry ? now + minute : 0});
    }
    // A user can reschedule or cancel while a push request is pending.
    await this.storage.transaction(async tx => {
      const latest = await tx.get('schedules') || [];
      await save(tx,latest.map(r => changes.get(r.version) || r).filter(r => r.times.length));
    });
  }
}
