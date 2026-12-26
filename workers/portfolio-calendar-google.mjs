import { tagged, paint, incoming, settings } from './portfolio-calendar-tags.mjs';
import {
  CalendarError,
  CATEGORIES,
  requireValue,
  draft,
  normalize,
  mergeBusy,
  DAY,
  ZONE,
  uuid,
} from './portfolio-calendar-model.mjs';
export const ORIGIN = 'https://zanegiordano.com';
const redirect_uri = ORIGIN + '/calendar/oauth/callback';
const scopes = ['calendar.events.owned', 'calendar.freebusy', 'userinfo.email'].map(
  (s) => 'https://www.googleapis.com/auth/' + s,
);
const base = 'https://www.googleapis.com/calendar/v3';
const events = '/calendars/primary/events';
const credentialsKey = 'yearboard/v1/google';
const oauthKey = 'yearboard/v1/consent';
const reconnect = 'Connect Google Calendar again.';
const unavailable = 'Calendar temporarily unavailable. Please try again.';
const stale = 'This event changed in Google Calendar. Reload and review it before trying again.';
const enc = new TextEncoder();
const encode = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
const decode = (s) =>
  Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
export const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async (s) => encode(await crypto.subtle.digest('SHA-256', enc.encode(s)));

function client(env) {
  requireValue(env.YEARBOARD_GOOGLE && env.PORTFOLIO_OWNER_EMAIL, 'Google Calendar is not configured.', 503);
  const { client_id, client_secret } = JSON.parse(env.YEARBOARD_GOOGLE);
  requireValue(client_id && client_secret, unavailable, 503);
  return { client_id, client_secret };
}
// OAuth material is also encrypted at the application layer. A new client secret requires reconnection.
async function box(env, label, value, open = false) {
  const material = await crypto.subtle.importKey(
    'raw',
    enc.encode(client(env).client_secret),
    'HKDF',
    false,
    ['deriveKey'],
  );
  const key = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('Yearboard v1'), info: enc.encode(label) },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  if (open) {
    const [iv, data] = value.split('.');
    return JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(iv) }, key, decode(data)),
      ),
    );
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return (
    encode(iv) +
    '.' +
    encode(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value))))
  );
}
const conditional = (obj) => ({ onlyIf: obj ? { etagMatches: obj.etag } : { etagDoesNotMatch: '*' } });
async function http(url, options = {}) {
  let res;
  try {
    // Cloudflare Workers support manual and follow. Never forward OAuth credentials to a redirect target.
    res = await fetch(url, { ...options, redirect: 'manual', signal: AbortSignal.timeout(12000) });
  } catch {
    throw new CalendarError(503, unavailable);
  }
  requireValue(res.status < 300 || res.status >= 400, unavailable, 503);
  return res;
}
async function tokens(env, params) {
  const res = await http('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ ...client(env), ...params }),
  });
  if (!res.ok)
    throw new CalendarError(
      res.status === 400 || res.status === 401 ? 424 : 503,
      res.status >= 500 ? unavailable : reconnect,
    );
  const t = await res.json();
  requireValue(t.access_token && t.expires_in, unavailable, 503);
  return {
    access: t.access_token,
    refresh: t.refresh_token,
    until: Date.now() + t.expires_in * 1000,
    scopes: t.scope?.split(' '),
  };
}
export async function beginConsent(env, subject) {
  const state = random(),
    binding = random(),
    verifier = random();
  const payload = { state, binding: await digest(binding), subject, verifier, until: Date.now() + 600000 };
  await env.PORTFOLIO_DATA.put(oauthKey, await box(env, oauthKey, payload));
  const params = new URLSearchParams({
    client_id: client(env).client_id,
    redirect_uri,
    response_type: 'code',
    scope: scopes.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state,
    code_challenge: await digest(verifier),
    code_challenge_method: 'S256',
    login_hint: env.PORTFOLIO_OWNER_EMAIL,
  });
  return { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + params, binding };
}
// Return through the Access-protected route without putting the authorization code into any redirect URL.
async function flow(env, binding) {
  const object = await env.PORTFOLIO_DATA.get(oauthKey);
  const fail = 'Login expired. Start the connection again.';
  requireValue(binding && object, fail, 403);
  const data = await box(env, oauthKey, await object.text(), true);
  requireValue(data.until > Date.now() && data.binding === (await digest(binding)), fail, 403);
  return { data, object };
}
export async function recordConsent(env, binding, params) {
  const { data, object } = await flow(env, binding);
  const code = params.get('code');
  requireValue(
    data.state === params.get('state') && code && code.length < 2048 && !data.code,
    'Google authorization was not completed.',
    403,
  );
  requireValue(
    await env.PORTFOLIO_DATA.put(oauthKey, await box(env, oauthKey, { ...data, code }), conditional(object)),
    'Restart the connection.',
    409,
  );
}
export async function completeConsent(env, binding, subject) {
  const { data, object } = await flow(env, binding);
  requireValue(data.subject === subject && data.code, 'Restart the connection.', 403);
  requireValue(
    await env.PORTFOLIO_DATA.put(oauthKey, await box(env, oauthKey, { until: 0 }), conditional(object)),
    'Restart the connection.',
    409,
  );
  const value = await tokens(env, {
    code: data.code,
    code_verifier: data.verifier,
    grant_type: 'authorization_code',
    redirect_uri,
  });
  requireValue(
    value.refresh && scopes.slice(0, 2).every((scope) => value.scopes?.includes(scope)),
    'Allow both Calendar permissions and reconnect.',
    424,
  );
  const res = await http('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: 'Bearer ' + value.access },
  });
  const me = res.ok ? await res.json() : null;
  requireValue(
    me?.verified_email === true && me.email?.toLowerCase() === env.PORTFOLIO_OWNER_EMAIL.toLowerCase(),
    'Use the owner’s Google account.',
    403,
  );
  const provider = googleAPI(value.access);
  await provider.busy({ start: new Date().toISOString(), end: new Date(Date.now() + 3600000).toISOString() });
  await env.PORTFOLIO_DATA.put(
    credentialsKey,
    await box(env, credentialsKey, { ...value, owner: await digest(me.email.toLowerCase()) }),
  );
}
export async function providerFor(env, config) {
  const o = await env.PORTFOLIO_DATA.get(credentialsKey);
  requireValue(o, reconnect, 424);
  let c;
  try {
    c = await box(env, credentialsKey, await o.text(), true);
  } catch {
    throw new CalendarError(424, reconnect);
  }
  requireValue(c.owner === (await digest(env.PORTFOLIO_OWNER_EMAIL.toLowerCase())), reconnect, 424);
  if (c.until < Date.now() + 90000) {
    const next = await tokens(env, { refresh_token: c.refresh, grant_type: 'refresh_token' });
    c = { ...c, ...next, refresh: next.refresh || c.refresh };
    await env.PORTFOLIO_DATA.put(credentialsKey, await box(env, credentialsKey, c), conditional(o));
  }
  return googleAPI(
    c.access,
    env.YEARBOARD_BUSY_CALENDARS ? JSON.parse(env.YEARBOARD_BUSY_CALENDARS) : [],
    http,
    config || (await settings(env.PORTFOLIO_DATA)),
  );
}
export async function disconnect(env) {
  const b = env.PORTFOLIO_DATA,
    o = await b.get(credentialsKey);
  await b.delete(oauthKey);
  if (!o) return;
  await b.delete(credentialsKey);
  const value = await box(env, credentialsKey, await o.text(), true);
  const res = await http('https://oauth2.googleapis.com/revoke', {
    method: 'POST',
    body: new URLSearchParams({ token: value.refresh }),
  });
  requireValue(
    res.ok || res.status === 400,
    'Disconnected locally. Check your Google account permissions.',
    503,
  );
}

export function googleAPI(token, additional = [], transport = http, config = {}) {
  const project = (raw) => tagged(raw, normalize(raw), config);
  const version = (body) => (body.eventLabelId ? '&eventLabelVersion=1' : '');
  requireValue(
    Array.isArray(additional) &&
      additional.length <= 5 &&
      additional.every((id) => typeof id === 'string' && id.length && id.length <= 254),
    unavailable,
    503,
  );
  const calendars = ['primary', ...additional];
  async function call(path, { method = 'GET', body, etag, missing = false } = {}) {
    const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    if (etag) headers['If-Match'] = etag;
    let res;
    for (let attempt = 0; attempt < 3; attempt++) {
      res = await transport(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
      if (
        (method !== 'GET' && path !== '/freeBusy') ||
        ![429, 500, 502, 503, 504].includes(res.status) ||
        attempt === 2
      )
        break;
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt + Math.random() * 150));
    }
    if (missing && (res.status === 404 || res.status === 410)) return null;
    if (res.status === 401) throw new CalendarError(424, reconnect);
    if (res.status === 403) {
      const reason = (await res.json().catch(() => null))?.error?.errors?.[0]?.reason;
      if (['insufficientPermissions', 'authError'].includes(reason)) throw new CalendarError(424, reconnect);
    }
    if ([404, 409, 410, 412].includes(res.status)) throw new CalendarError(409, stale);
    if (res.status === 400)
      throw new CalendarError(422, 'Google Calendar could not apply this change. Check the event details.');
    requireValue(res.ok, unavailable, 503);
    return res.status === 204 ? null : res.json();
  }
  function path(id) {
    requireValue(typeof id === 'string' && /^[a-zA-Z0-9_-]{1,1024}$/.test(id), 'Invalid event.');
    return events + '/' + id;
  }
  const get = async (id) => {
    const e = await call(path(id), { missing: true });
    return e?.status === 'cancelled' ? null : e;
  };
  async function list(bounds, raw = false) {
    const query = new URLSearchParams({
      singleEvents: 'true',
      showDeleted: 'false',
      timeMin: bounds.start,
      timeMax: bounds.end,
      timeZone: ZONE,
      maxResults: '1000',
      fields:
        'nextPageToken,items(id,etag,status,created,creator/self,eventLabelId,colorId,summary,description,transparency,extendedProperties/private,updated,recurringEventId,start,end,locked,organizer/self,attendees(self),attendeesOmitted,eventType)',
    });
    if (raw) query.set('fields', query.get('fields').replace('description,', ''));
    const result = [];
    do {
      const page = await call(events + '?' + query);
      for (const e of page.items || []) if (e.status !== 'cancelled') result.push(raw ? e : project(e));
      if (!page.nextPageToken) return result;
      requireValue(result.length < 12000, 'Too many events to load at once.', 503);
      query.set('pageToken', page.nextPageToken);
    } while (true);
  }
  // Google filters by modification time. Filter by creation time after paging,
  // independent of the year on screen. Keep recurring series as one entry.
  async function recent(now = Date.now()) {
    const since = now - 30 * DAY;
    const query = new URLSearchParams({
      updatedMin: new Date(since).toISOString(),
      singleEvents: 'false',
      maxResults: '250',
      timeZone: ZONE,
      fields:
        'nextPageToken,items(id,etag,status,created,eventLabelId,colorId,summary,transparency,extendedProperties/private,recurrence,recurringEventId,start,end,locked,organizer/self,attendees(self),attendeesOmitted,eventType)',
    });
    const rows = [];
    for (let page = 0; page < 40; page++) {
      const result = await call(events + '?' + query);
      for (const raw of result.items || []) {
        if (
          raw.status === 'cancelled' ||
          !(Date.parse(raw.created) >= since) ||
          raw.recurringEventId ||
          !raw.start ||
          !raw.end
        )
          continue;
        const e = project(raw);
        const priv = raw.extendedProperties?.private || {};
        const origin = priv.yearboardWrite
          ? raw.id.startsWith('b')
            ? 'Booking request'
            : 'Yearboard'
          : raw.eventType === 'fromGmail'
            ? 'Gmail'
            : raw.organizer?.self === false
              ? 'Invitation'
              : {
                  __proto__: null,
                  muse: 'Muse',
                  chatgpt: 'ChatGPT',
                  siri: 'Siri',
                  google: 'Google Calendar',
                }[String(priv.yearboardOrigin || '').toLowerCase()] || 'Unknown source';
        rows.push({
          id: e.id,
          etag: e.etag,
          created: raw.created,
          origin,
          title: e.title,
          start: e.start,
          startTime: e.startTime,
          category: e.category,
          status: e.status,
          readOnly: e.readOnly,
          series: !!raw.recurrence,
        });
      }
      if (!result.nextPageToken) return rows.sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
      query.set('pageToken', result.nextPageToken);
    }
    throw new CalendarError(503, unavailable);
  }
  async function busy(bounds, only = calendars) {
    // Google's freeBusy endpoint rejects a whole year. Request contiguous
    // half-open windows and never present partial success as open time.
    const step = 80 * DAY;
    const end = Date.parse(bounds.end);
    const windows = [];
    for (let time = Date.parse(bounds.start); time < end; time += step) {
      windows.push({
        start: new Date(time).toISOString(),
        end: new Date(Math.min(time + step, end)).toISOString(),
      });
    }
    requireValue(windows.length && windows.length <= 7, unavailable, 503);
    const sets = await Promise.all(windows.map((window) => busyWindow(window, only)));
    return mergeBusy(sets.flat(), bounds);
  }
  async function busyWindow(bounds, only) {
    const data = await call('/freeBusy', {
      method: 'POST',
      body: { timeMin: bounds.start, timeMax: bounds.end, timeZone: ZONE, items: only.map((id) => ({ id })) },
    });
    const raw = only.flatMap((id) => {
      const c = data.calendars?.[id];
      requireValue(Array.isArray(c?.busy) && !c.errors?.length, unavailable, 503);
      return c.busy;
    });
    return mergeBusy(raw, bounds);
  }
  async function create(id, body, link) {
    body = paint(body, body.extendedProperties.private.yearboardCategory, config);
    const privateProps = { ...body.extendedProperties.private, yearboardWrite: link };
    try {
      const event = await call(events + '?sendUpdates=none' + version(body), {
        method: 'POST',
        body: { ...body, id, extendedProperties: { private: privateProps } },
      });
      requireValue(event?.id === id, unavailable, 503);
      return event;
    } catch (err) {
      if (err.status !== 409) throw err;
      const found = await get(id);
      if (found?.extendedProperties?.private?.yearboardWrite === link) return found;
      throw err;
    }
  }
  async function mutate(action, data) {
    if (action === 'create') {
      requireValue(uuid(data.key));
      const id = 'e' + data.key.replaceAll('-', '');
      const body = draft(data.event);
      return project(await create(id, body, await digest(JSON.stringify(body))));
    }
    const old = await get(data.id);
    requireValue(old && data.etag && data.etag === old.etag, stale, 409);
    requireValue(!normalize(old).readOnly, 'Manage this event in Google Calendar.');
    requireValue(!old.recurringEventId || data.occurrence === true, 'Select a single occurrence.');
    const endpoint = path(data.id) + '?sendUpdates=none';
    if (action === 'quick') {
      requireValue(!old.recurrence && !old.recurringEventId, 'Manage the series in Google Calendar.');
      const changes = {};
      if (data.field === 'category') {
        requireValue(CATEGORIES.includes(data.value), 'Choose a category.');
        paint(changes, data.value, config, old);
      } else {
        requireValue(
          data.field === 'status' && ['open', 'blocked'].includes(data.value),
          'Choose Open or Blocked.',
        );
        changes.transparency = data.value === 'open' ? 'transparent' : 'opaque';
        if (old.eventLabelId) changes.eventLabelId = old.eventLabelId;
        changes.extendedProperties = {
          private: { ...old.extendedProperties?.private, yearboardAvailability: data.value },
        };
      }
      const saved = await call(endpoint + version(changes), {
        method: 'PATCH',
        etag: old.etag,
        body: changes,
      });
      requireValue(
        saved?.id === old.id && project(saved)[data.field] === data.value,
        'Google did not confirm the change. Refresh to check.',
        409,
      );
      return;
    }
    if (action === 'delete') return call(endpoint, { method: 'DELETE', etag: old.etag });
    requireValue(action === 'edit');
    const previous = project(old);
    const changes = draft(data.event, old);
    // A Google-side label change wins over the cached private category.
    if (
      data.event.category !== previous.category ||
      data.pinCategory === true ||
      ['review', 'title', 'rule'].includes(previous.source)
    ) {
      paint(changes, data.event.category, config, old);
    } else {
      delete changes.extendedProperties;
    }
    if (data.event.status !== previous.status) {
      changes.extendedProperties = {
        private: {
          ...old.extendedProperties?.private,
          ...changes.extendedProperties?.private,
          yearboardAvailability: data.event.status,
        },
      };
    }
    if (!Object.keys(changes).length) return project(old);
    return project(
      await call(endpoint + version(changes), { method: 'PATCH', body: changes, etag: old.etag }),
    );
  }
  async function competing(bounds, id) {
    const other = additional.length ? await busy(bounds, additional) : [];
    return other.length > 0 || (await list(bounds)).some((e) => e.id !== id && e.status === 'blocked');
  }
  async function processIncoming(now = Date.now()) {
    if (!config.since) return;
    const rows = await list(
      { start: new Date(now).toISOString(), end: new Date(now + 366 * DAY).toISOString() },
      true,
    );
    let count = 0,
      failures = 0;
    for (const raw of rows) {
      const body = incoming(raw, project(raw), config);
      if (!body) continue;
      try {
        await call(path(raw.id) + '?sendUpdates=none' + version(body), {
          method: 'PATCH',
          etag: raw.etag,
          body,
        });
      } catch (e) {
        if (e.status !== 409) failures++;
      }
      if (++count >= 15) break;
    }
    requireValue(!failures, unavailable, 503);
  }
  return { list, recent, busy, mutate, get, create, competing, processIncoming };
}
