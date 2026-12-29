import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY,
  ZONE,
  draft,
  normalize,
  resolve,
  overlaps,
  interval,
  mergeBusy,
  range,
} from '../workers/portfolio-calendar-model.mjs';
import {
  ORIGIN,
  googleAPI,
  beginConsent,
  recordConsent,
  completeConsent,
  providerFor,
} from '../workers/portfolio-calendar-google.mjs';
import { decide, submit, reviewList, maintain } from '../workers/portfolio-calendar-requests.mjs';
import calendar, { calendarHandler } from '../workers/portfolio-calendar.mjs';
import { calendarPage } from '../sites/personal/src/yearboard/build.mjs';
import personal from '../workers/personal.mjs';

const base = {
  start: '2027-12-31',
  end: '2027-12-31',
  allDay: true,
  title: 'Example',
  notes: 'Details',
  category: 'work',
  status: 'blocked',
  startTime: null,
  endTime: null,
};
const timed = { ...base, allDay: false, startTime: '18:00', endTime: '19:00' };
const request = (path, body, headers = {}) =>
  new Request(ORIGIN + path, {
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    headers: { Origin: ORIGIN, 'X-Yearboard': '1', 'Content-Type': 'application/json', ...headers },
  });
const limiter = { limit: async () => ({ success: true }) };
function fixture() {
  const data = new Map();
  const bucket = {
    async get(key) {
      const o = data.get(key);
      return o ? { etag: o.etag, json: async () => JSON.parse(o.value), text: async () => o.value } : null;
    },
    async put(key, value, opts) {
      const expected = opts?.onlyIf,
        prev = data.get(key);
      if (
        (expected?.etagDoesNotMatch && prev) ||
        (expected?.etagMatches && expected.etagMatches !== prev?.etag)
      )
        return null;
      const o = { etag: crypto.randomUUID(), value };
      data.set(key, o);
      return o;
    },
    async delete(key) {
      data.delete(key);
    },
  };
  const env = {
    PORTFOLIO_DATA: bucket,
    PORTFOLIO_OWNER_EMAIL: 'owner@example.org',
    PORTFOLIO_STUDIO_ENABLED: 'true',
    YEARBOARD_GOOGLE: JSON.stringify({ client_id: 'test', client_secret: 'synthetic' }),
    CALENDAR_LIMIT: limiter,
    CONTACT_LIMIT: limiter,
    ASSETS: {
      fetch: async (req) => new Response(await calendarPage(req.url.includes('owner') ? 'owner' : 'guest')),
    },
  };
  const date = new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10);
  const input = {
    key: crypto.randomUUID(),
    start: date,
    end: date,
    startTime: '15:00',
    endTime: '16:00',
    zone: 'UTC',
    title: 'Request',
    email: 'guest@example.org',
    name: 'Guest',
  };
  const records = new Map();
  const provider = {
    list: async () => [base],
    busy: async () => [],
    competing: async () => false,
    get: async (id) => records.get(id),
    create: async (id, event, link) => {
      const e = { ...event, id };
      e.extendedProperties.private.yearboardWrite = link;
      records.set(id, e);
      return e;
    },
  };
  return {
    env,
    bucket,
    data,
    provider,
    records,
    input,
    handle: calendarHandler(
      async () => 'owner',
      async () => provider,
    ),
  };
}
test('inclusive date ranges, leap years and invalid dates', () => {
  const body = draft(base);
  assert.deepEqual(body.end, { date: '2028-01-01' });
  assert.equal(body.transparency, 'opaque');
  assert.equal(normalize(body).end, base.end);
  assert.equal(draft({ ...base, end: '2028-02-29' }).end.date, '2028-03-01');
  assert.throws(() => draft({ ...base, end: '2029-02-29' }));
  assert.throws(() => draft({ ...base, allDay: null }));
  assert.throws(() => draft({ ...base, category: 'hidden' }));
  assert.throws(() => range(1800));
  assert.throws(() => interval({ ...timed, endTime: '16:00' }, ZONE));
});
test('absolute instants, midnight, open events, DST skipped and repeated local times', () => {
  const body = draft({ ...timed, status: 'open', end: '2028-01-01', endTime: '00:00' });
  assert.equal(body.transparency, 'transparent');
  assert.equal(body.end.dateTime, '2028-01-01T06:00:00.000Z');
  assert.equal(normalize(body).endTime, '00:00');
  assert.throws(() => resolve('2027-03-14', '02:45'), /does not exist/);
  assert.throws(() => resolve('2027-11-07', '01:45'), /twice/);
  assert.equal(resolve('2027-11-07', '01:45', ZONE, 'second'), '2027-11-07T07:45:00.000Z');
  assert.equal(resolve('2027-11-07', '01:45', ZONE, 'first'), '2027-11-07T06:45:00.000Z');
  assert.equal(resolve('2027-05-01', '09:00', 'Asia/Kathmandu'), '2027-05-01T03:15:00.000Z');
  assert.throws(() => resolve('2027-01-01', '09:00', 'Bad/Zone'));
});
test('half-open availability is clipped, merged and stripped of all private properties', () => {
  const span = (a, b) => ({ start: new Date(a).toISOString(), end: new Date(b).toISOString() });
  assert.ok(overlaps(span(0, 10), span(9, 11)));
  assert.ok(!overlaps(span(0, 10), span(10, 11)));
  assert.deepEqual(mergeBusy([{ ...span(7, 14), secret: 'never' }, span(0, 8), span(18, 30)], span(2, 20)), [
    span(2, 14),
    span(18, 20),
  ]);
  assert.throws(() => mergeBusy([{}], span(1, 5)));
});
test('paged, expanded event reads, deleted occurrences, stale ETags and metadata-preserving patch', async () => {
  const old = {
    id: 'instance_123',
    etag: '"a"',
    recurringEventId: 'rule',
    summary: 'Entry',
    start: { date: '2027-01-02' },
    end: { date: '2027-01-03' },
    extendedProperties: { private: { untouched: 'yes' } },
  };
  const calls = [];
  const p = googleAPI('synthetic', [], async (url, opts) => {
    calls.push([url, opts]);
    if (url.includes('singleEvents=true'))
      return Response.json(
        url.includes('pageToken=two')
          ? { items: [old] }
          : { items: [{ status: 'cancelled' }], nextPageToken: 'two' },
      );
    if (opts.method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json(old);
  });
  const rows = await p.list(range(2027));
  assert.equal(rows.length, 1);
  const e = rows[0];
  assert.equal(e.category, 'other');
  assert.equal(e.status, 'blocked');
  assert.ok(e.occurrence);
  await assert.rejects(p.mutate('edit', { ...e, etag: '"b"', event: e }), /changed/);
  await assert.rejects(p.mutate('delete', { ...e, occurrence: false }), /occurrence/);
  await p.mutate('edit', { ...e, event: { ...e, category: 'travel' } });
  assert.equal(calls.at(-1)[1].headers['If-Match'], '"a"');
  assert.deepEqual(JSON.parse(calls.at(-1)[1].body), {
    extendedProperties: { private: { untouched: 'yes', yearboardCategory: 'travel' } },
  });
  await p.mutate('delete', e);
  assert.equal(calls.at(-1)[1].method, 'DELETE');
  assert.ok(calls.at(-1)[0].endsWith('instance_123?sendUpdates=none'));
});
test('create retry uses the original Google id and verifies the content receipt', async () => {
  let saved;
  const p = googleAPI('synthetic', [], async (url, opts) => {
    if (opts.method === 'GET') return Response.json(saved);
    if (saved) return new Response(null, { status: 409 });
    saved = JSON.parse(opts.body);
    return Response.json(saved);
  });
  const data = { event: base, key: crypto.randomUUID() };
  assert.deepEqual(await p.mutate('create', data), await p.mutate('create', data));
  await assert.rejects(p.mutate('create', { ...data, event: timed }), /changed/);
});
test('a missing calendar, provider error or incomplete response fails closed', async () => {
  for (const data of [
    {},
    { calendars: { primary: { busy: [], errors: [{ reason: 'denied' }] } } },
    { calendars: { primary: { busy: [] } } },
  ]) {
    const p = googleAPI('fake', ['other'], async () => Response.json(data));
    await assert.rejects(p.busy(range(2027)));
  }
  await assert.rejects(
    googleAPI('fake', [], async () => new Response(null, { status: 401 })).list(range(2027)),
    /Connect/,
  );
});
test('access and CSRF checks run before all owner operations, including login continuation', async () => {
  for (const action of [
    '',
    'events',
    'connect',
    'finish',
    'disconnect',
    'accept',
    'decline',
    'create',
    'edit',
    'quick',
    'delete',
    'logout',
  ]) {
    const req = request('/studio/yearboard/' + action, ['', 'events', 'finish'].includes(action) ? null : {});
    assert.equal((await calendar(req, {})).status, 403);
  }
  const { env, handle } = fixture();
  for (const headers of [{ Origin: 'https://other.invalid' }, { 'X-Yearboard': '' }]) {
    assert.equal((await handle(request('/studio/yearboard/create', {}, headers), env)).status, 403);
    assert.equal((await handle(request('/calendar/request', {}, headers), env)).status, 403);
  }
  assert.equal((await personal.fetch(request('/__studio/calendar-owner.html'), env)).status, 404);
  assert.equal((await personal.fetch(request('/%5F%5Fstudio/calendar-owner.html'), env)).status, 404);
  assert.equal(
    (await calendar(request('/calendar/login'), env)).headers.get('Location'),
    '/studio/yearboard',
  );
  const hinted = await calendar(request('/calendar', null, { Cookie: '__Host-yearboard=1' }), env);
  assert.equal(hinted.headers.get('Location'), '/studio/yearboard');
  assert.equal(
    (await calendar(request('/studio/yearboard', null, { Cookie: '__Host-yearboard=1' }), env)).status,
    403,
  );
});
test('dedicated login keeps calendar and publishing separate and requires login after logout', async () => {
  const { env } = fixture();
  env.PORTFOLIO_ACCESS_AUD = 'studio';
  const handle = calendarHandler(async (req, auth) =>
    req.headers.get('Cf-Access-Jwt-Assertion') === auth.ACCESS_AUD ? 'owner' : null,
  );
  const owner = { 'Cf-Access-Jwt-Assertion': 'calendar' };
  const hint = { Cookie: '__Host-yearboard=1' };
  assert.equal((await handle(request('/calendar/owner', null, owner), env)).status, 404);
  env.YEARBOARD_ACCESS_AUD = 'calendar';
  for (const path of ['/calendar/login', '/calendar', '/studio/yearboard'])
    assert.equal((await handle(request(path, null, hint), env)).headers.get('Location'), '/calendar/owner');
  assert.equal((await handle(request('/calendar?guest=1', null, hint), env)).status, 200);
  for (const path of ['/calendar/owner', '/calendar/owner/events', '/calendar/owner/create']) {
    for (const headers of [hint, { 'Cf-Access-Jwt-Assertion': 'studio' }])
      assert.equal((await handle(request(path, path.endsWith('create') ? {} : null, headers), env)).status, 403);
  }
  assert.equal((await handle(request('/studio/yearboard/events', null, owner), env)).status, 404);
  assert.equal((await personal.fetch(request('/calendar/owner', null, hint), env)).status, 403);
  const page = await handle(request('/calendar/owner', null, owner), env);
  assert.match(await page.text(), /eventForm/);
  assert.match(page.headers.get('Set-Cookie'), /Max-Age=31536000; Path=\/; Secure; HttpOnly; SameSite=Lax/);
  const logout = await handle(request('/calendar/owner/logout', {}, owner), env);
  assert.match(logout.headers.get('Set-Cookie'), /Max-Age=0;/);
});
test('guest assets and network have no private details, no persistent browser event cache', async () => {
  const { handle, env, provider } = fixture();
  const guest = await handle(request('/calendar'), env);
  assert.equal(guest.headers.get('Cache-Control'), 'private, no-store');
  assert.match(guest.headers.get('Content-Security-Policy'), /nonce-/);
  assert.doesNotMatch(
    await guest.text(),
    /localStorage|sample-social|\/studio\/|eventForm|blockedFilter|guest@example|YEARBOARD_NONCE/,
  );
  const start = new Date(Date.now() + 60000).toISOString(),
    end = new Date(Date.now() + 90000).toISOString();
  provider.busy = async () => [{ start, end, title: 'Private', id: 'secret', email: 'private' }];
  const r = await handle(request('/calendar/availability?year=' + start.slice(0, 4)), env);
  assert.deepEqual(await r.json(), { busy: [{ start, end }] });
  assert.equal(r.headers.get('Cache-Control'), 'private, no-store');
  const page = await handle(request('/studio/yearboard'), env);
  assert.match(await page.text(), /eventForm/);
  assert.match(page.headers.get('Set-Cookie'), /Secure; HttpOnly; SameSite=Lax/);
  env.CALENDAR_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await handle(request('/calendar/availability'), env)).status, 429);
});
test('PKCE callback is one-time, bound to Studio account, browser and state. Stored credentials are encrypted', async (t) => {
  const { env, data } = fixture();
  const { url, binding } = await beginConsent(env, 'one');
  const params = new URL(url).searchParams;
  assert.equal(params.get('code_challenge_method'), 'S256');
  assert.ok(!url.includes('synthetic'));
  params.set('code', 'synthetic-grant');
  await assert.rejects(recordConsent(env, 'wrong', params));
  await assert.rejects(recordConsent(env, binding, new URLSearchParams({ code: 'no', state: 'no' })));
  await recordConsent(env, binding, params);
  await assert.rejects(recordConsent(env, binding, params));
  await assert.rejects(completeConsent(env, binding, 'different'));
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.redirect, 'manual');
    if (url.endsWith('/token'))
      return Response.json({
        access_token: 'synthetic-access',
        refresh_token: 'synthetic-refresh',
        scope: params.get('scope'),
        expires_in: 3600,
      });
    if (url.endsWith('userinfo'))
      return Response.json({ email: env.PORTFOLIO_OWNER_EMAIL, verified_email: true });
    if (url.endsWith('/freeBusy')) return Response.json({ calendars: { primary: { busy: [] } } });
    throw Error();
  });
  await completeConsent(env, binding, 'one');
  await assert.rejects(completeConsent(env, binding, 'one'));
  assert.doesNotMatch(JSON.stringify([...data.values()]), /synthetic|owner@example/);
  assert.deepEqual(await (await providerFor(env)).busy(range(2027)), []);
});
test('calendar requests reject redirects without sending credentials to a second endpoint', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push([new URL(url).hostname, init.redirect]);
    return Response.redirect('https://other.example.org/', 307);
  });
  await assert.rejects(googleAPI('synthetic').list(range(2027)), { status: 503 });
  assert.deepEqual(calls, [['www.googleapis.com', 'manual']]);
});
test('submission validates inputs and availability, creates nothing, and deduplicates retries', async () => {
  const { handle, env, bucket, input, provider, records } = fixture();
  const send = (body) => handle(request('/calendar/request', body), env);
  for (const bad of [
    { name: '' },
    { website: 'robot' },
    { email: 'invalid' },
    { endTime: '15:00' },
    { description: 'X'.repeat(1900) },
  ]) {
    assert.equal((await send({ ...input, ...bad })).status, 422);
  }
  provider.busy = async () => [{ secret: 'do not reveal' }];
  const conflict = await send(input);
  assert.equal(conflict.status, 409);
  assert.doesNotMatch(await conflict.text(), /secret/);
  provider.busy = async () => {
    throw Error('provider details');
  };
  assert.equal((await send(input)).status, 503);
  provider.busy = async () => [];
  assert.deepEqual(await (await send(input)).json(), { pending: true });
  await send(input);
  assert.equal((await reviewList(bucket)).length, 1);
  assert.equal(records.size, 0);
});
test('competing accepts serialize, stale availability remains pending and decline never writes', async () => {
  const { env, input, bucket, provider, records } = fixture();
  await submit(env, provider, input);
  await submit(env, provider, { ...input, key: crypto.randomUUID() });
  const [a, b] = await reviewList(bucket);
  provider.busy = async () => [a];
  await assert.rejects(decide(env, provider, a.id, 'accept'), /busy/);
  assert.equal((await reviewList(bucket))[0].status, 'conflict');
  provider.busy = async () => (records.size ? [a] : []);
  const outcomes = await Promise.allSettled([a, b].map((r) => decide(env, provider, r.id, 'accept')));
  assert.equal(outcomes.filter((x) => x.status === 'fulfilled').length, 1);
  const [remaining] = await reviewList(bucket);
  await decide(env, null, remaining.id, 'decline');
  assert.equal(records.size, 1);
  assert.deepEqual(await reviewList(bucket), []);
});
test('uncertain Google success and external races are reconciled without duplicate writes', async () => {
  for (const race of [false, true]) {
    const { env, input, bucket, provider, records } = fixture();
    await submit(env, provider, input);
    const [r] = await reviewList(bucket);
    const create = provider.create;
    provider.create = async (...args) => {
      await create(...args);
      throw Error('timeout');
    };
    await assert.rejects(decide(env, provider, r.id, 'accept'));
    await assert.rejects(decide(env, provider, r.id, 'decline'));
    provider.competing = async () => race;
    if (race) {
      await assert.rejects(decide(env, provider, r.id, 'accept'), /overlap/);
      assert.equal((await reviewList(bucket))[0].status, 'review');
      await decide(env, null, r.id, 'acknowledge');
    } else {
      await decide(env, provider, r.id, 'accept');
      await decide(env, provider, r.id, 'accept');
    }
    assert.equal(records.size, 1);
    assert.deepEqual(await reviewList(bucket), []);
  }
});
test('notification claims are durable and send only to the configured owner inbox', async () => {
  const { env, input, provider, bucket } = fixture(),
    mail = [];
  env.PORTFOLIO_EMAIL = { send: async (body) => mail.push(body) };
  await submit(env, provider, input);
  await Promise.all([maintain(env), maintain(env)]);
  await maintain(env);
  assert.equal(mail.length, 1);
  assert.equal(mail[0].to, env.PORTFOLIO_OWNER_EMAIL);
  assert.ok(!mail[0].text.includes(input.email));
  assert.equal((await reviewList(bucket)).length, 1);
});

test('annual free/busy uses short contiguous windows and merges across boundaries', async () => {
  const windows = [];
  let fail = false;
  const p = googleAPI('synthetic', [], async (_, { body }) => {
    const { timeMin: start, timeMax: end } = JSON.parse(body);
    assert.ok(Date.parse(end) - Date.parse(start) <= 80 * DAY);
    windows.push({ start, end });
    if (fail && windows.length === 2) return Response.json({ calendars: {} });
    return Response.json({ calendars: { primary: { busy: [{ start, end }] } } });
  });
  const bounds = { start: '2027-01-01T00:00:00.000Z', end: '2028-01-01T00:00:00.000Z' };
  assert.deepEqual(await p.busy(bounds), [bounds]);
  assert.equal(windows.length, 5);
  for (const [i, w] of windows.entries()) {
    if (i) assert.equal(w.start, windows[i - 1].end);
  }
  windows.length = 0;
  fail = true;
  await assert.rejects(p.busy(bounds), /unavailable/);
});

import { classify } from '../sites/personal/src/yearboard/classify.mjs';
import { tagged, settings, configure, incoming } from '../workers/portfolio-calendar-tags.mjs';
const labels = Object.fromEntries(
  ['work', 'travel', 'social', 'tasks', 'other'].map((k) => [k, crypto.randomUUID()]),
);
const setup = { since: '2026-01-01T00:00:00Z', labels, rules: [] };
const rawEvent = {
  id: 'abc',
  etag: '"abc"',
  summary: 'Pay rent',
  creator: { self: true },
  organizer: { self: true },
  created: '2026-01-02T10:00:00Z',
  start: { date: '2027-01-01' },
  end: { date: '2027-01-02' },
};
const projectEvent = (e) => tagged(e, normalize(e), setup);
test('title rules distinguish tasks, travel, work, social and uncertainty', () => {
  for (const [title, category] of Object.entries({
    'Pay rent': 'tasks',
    'Lunch with Mom': 'social',
    'Flight to Austin': 'travel',
    'Client presentation': 'work',
    Weekend: 'other',
  })) {
    assert.equal(classify(title).category, category);
  }
  assert.equal(classify('Client lunch').source, 'review');
  assert.equal(classify('Meet for coffee').suggestion, 'social');
  assert.equal(classify('Lunch with Mom', [{ phrase: 'with mom', category: 'tasks' }]).category, 'tasks');
  assert.equal(
    projectEvent({
      ...rawEvent,
      eventLabelId: labels.travel,
      extendedProperties: { private: { yearboardCategory: 'social' } },
    }).category,
    'travel',
  );
  assert.equal(
    projectEvent({ ...rawEvent, extendedProperties: { private: { yearboardCategory: 'other' } } }).category,
    'other',
  );
});
test('rule changes are private, validated and versioned', async () => {
  const { env, handle, bucket } = fixture();
  const data = {
    labels,
    version: null,
    rules: [{ phrase: 'Travel plans', category: 'tasks' }],
    enabled: true,
  };
  const req = request('/studio/yearboard/rules', data);
  assert.equal((await handle(req, env)).status, 200);
  const cfg = await settings(bucket);
  assert.ok(cfg.since);
  assert.deepEqual(cfg.labels, labels);
  await assert.rejects(configure(bucket, data), /changed/);
  await assert.rejects(configure(bucket, { ...data, version: cfg.version, labels: { tasks: 'x' } }), /label/);
  await configure(bucket, { ...data, enabled: false, version: cfg.version });
  assert.equal((await settings(bucket)).since, null);
  const page = await handle(request('/calendar'), env);
  assert.doesNotMatch(await page.text(), /Travel plans|Calendar rules|eventLabelId|yearboardCategory/);
});
test('incoming defaults apply only to new unclassified personal events and ignore generic confirmations', () => {
  const process = (e) => incoming(e, projectEvent(e), setup);
  assert.equal(process(rawEvent).transparency, 'transparent');
  for (const summary of ["Sam's Wedding", 'Bach weekend', 'Bachelor party', 'Bachelorette trip']) {
    const event = { ...rawEvent, summary };
    assert.equal(process(event).transparency, 'opaque');
    assert.equal(process(event).eventLabelId, labels.social);
    assert.equal(process({ ...event, transparency: 'transparent' }).transparency, undefined);
  }
  for (const summary of [
    'Buy wedding gift',
    'Wedding planning',
    'Bachelor degree',
    'Maybe wedding',
    'Birthday party',
  ])
    assert.equal(process({ ...rawEvent, summary }).transparency, 'transparent');
  assert.equal(
    process({ ...rawEvent, summary: 'Confirmed ticket', status: 'confirmed' }).transparency,
    'transparent',
  );
  assert.equal(process({ ...rawEvent, transparency: 'opaque' }).transparency, undefined);
  for (const change of [
    { eventLabelId: labels.work },
    { created: '2025-12-31T00:00:00Z' },
    { locked: true },
    { attendees: [{}] },
    { recurringEventId: 'series' },
    { creator: {} },
    { eventType: 'fromGmail' },
    ...['yearboardProcessed', 'yearboardWrite', 'yearboardCategory'].map((k) => ({
      extendedProperties: { private: { [k]: 'yes' } },
    })),
  ]) {
    assert.equal(process({ ...rawEvent, ...change }), null);
  }
});
test('Google category patch uses label v1 and conditional edits. A subsequent agent confirmation stays busy', async () => {
  let current = structuredClone(rawEvent);
  const writes = [];
  const p = googleAPI(
    'mock',
    [],
    async (url, opts) => {
      if (opts.method === 'GET')
        return Response.json(url.includes('singleEvents') ? { items: [current] } : current);
      writes.push({ url, opts });
      current = { ...current, ...JSON.parse(opts.body) };
      return Response.json(current);
    },
    setup,
  );
  await p.processIncoming();
  assert.equal(current.eventLabelId, labels.tasks);
  assert.equal(current.transparency, 'transparent');
  assert.match(writes[0].url, /sendUpdates=none&eventLabelVersion=1/);
  assert.equal(writes[0].opts.headers['If-Match'], rawEvent.etag);
  current.transparency = 'opaque';
  await p.processIncoming();
  assert.equal(writes.length, 1);
  const [row] = await p.list(range(2027));
  assert.equal(row.status, 'blocked');
  await p.mutate('edit', { ...row, event: { ...row, category: 'work' } });
  assert.equal(current.eventLabelId, labels.work);
  assert.equal(current.transparency, 'opaque');
  assert.equal(current.extendedProperties.private.yearboardProcessed, '1');
});
test('Incoming filters by creation, includes distant events once and separates origin from tagging', async () => {
  const now = Date.parse('2027-01-02T00:00:00Z');
  const row = (id, age, extra = {}) => ({
    ...rawEvent,
    id,
    created: new Date(now - age * DAY).toISOString(),
    ...extra,
  });
  const p = googleAPI('fake', [], async (url) => {
    const args = new URL(url).searchParams;
    assert.equal(args.get('singleEvents'), 'false');
    assert.ok(!args.has('updatedMin'));
    return Response.json(
      args.has('pageToken')
        ? {
            items: [
              row('s', 1, { extendedProperties: { private: { yearboardOrigin: 'Muse' } } }),
              row('z', 0, { status: 'cancelled' }),
              row('i', 3, { recurringEventId: 'abc' }),
              row('b123', 4, { extendedProperties: { private: { yearboardWrite: 'abc' } } }),
            ],
          }
        : {
            items: [
              row('x', 31, { updated: new Date(now).toISOString() }),
              row('a', 2, { eventType: 'fromGmail' }),
              row('c', 7, {
                start: { date: '2029-10-02' },
                end: { date: '2029-10-03' },
                extendedProperties: { private: { yearboardSource: 'title' } },
              }),
            ],
            nextPageToken: 'two',
          },
    );
  });
  const rows = await p.recent(now);
  assert.deepEqual(
    rows.map((e) => e.origin),
    ['Muse', 'Gmail', 'Booking request', 'Unknown source'],
  );
  assert.ok(rows[1].readOnly);
  assert.equal(rows[3].start, '2029-10-02');
  assert.ok(rows.every((e) => !('notes' in e)));
});
test('Incoming controls patch one field, preserve labels and respect concurrent edits', async () => {
  let raw = { ...rawEvent, transparency: 'opaque', eventLabelId: labels.work };
  const writes = [];
  const p = googleAPI(
    'mock',
    [],
    async (url, opts) => {
      if (opts.method === 'GET') return Response.json(raw);
      assert.equal(opts.headers['If-Match'], raw.etag);
      const change = JSON.parse(opts.body);
      writes.push(change);
      raw = { ...raw, ...change };
      return Response.json(raw);
    },
    setup,
  );
  const change = (field, value) => p.mutate('quick', { id: raw.id, etag: raw.etag, field, value });
  await change('status', 'open');
  assert.equal(raw.transparency, 'transparent');
  assert.equal(raw.eventLabelId, labels.work);
  await change('category', 'tasks');
  assert.equal(raw.eventLabelId, labels.tasks);
  assert.equal(writes[1].transparency, undefined);
  assert.equal(raw.extendedProperties.private.yearboardAvailability, 'open');
  await assert.rejects(change('category', 'unknown'));
  await assert.rejects(change('title', 'oops'));
  await assert.rejects(p.mutate('quick', { id: raw.id, etag: 'stale', field: 'category', value: 'other' }));
  raw.attendees = [{}];
  await assert.rejects(change('status', 'blocked'));
  assert.equal(writes.length, 2);
});
