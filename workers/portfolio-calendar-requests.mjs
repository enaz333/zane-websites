import {
  DAY,
  clean,
  interval,
  requireValue,
  uuid,
  CalendarError,
  wall,
} from './portfolio-calendar-model.mjs';
import { digest } from './portfolio-calendar-google.mjs';

const book = 'yearboard/v1/requests';
const empty = () => ({ rows: [], lease: null });
const read = async (b) => (await b.get(book))?.json() ?? empty();
// One small ledger for the single owner. Conditional R2 writes fence concurrent reviews and retries.
async function change(b, fn) {
  for (let n = 0; n < 5; n++) {
    const o = await b.get(book),
      state = o ? await o.json() : empty();
    const result = fn(state);
    if (
      await b.put(book, JSON.stringify(state), {
        onlyIf: o ? { etagMatches: o.etag } : { etagDoesNotMatch: '*' },
      })
    )
      return result;
  }
  throw new CalendarError(409, 'Another request is being processed. Try again.');
}
export async function reviewList(b) {
  const { rows } = await read(b);
  return rows
    .filter(
      (r) =>
        r.status === 'pending' || r.status === 'checking' || r.status === 'conflict' || r.status === 'review',
    )
    .map(({ id, title, description, name, email, start, end, zone, status }) => ({
      id,
      title,
      description,
      name,
      email,
      start,
      end,
      zone,
      status,
    }));
}
const idOf = (id) => 'b' + id.replaceAll('-', '');
const notification = () => ({ attempts: 0, next: 0 });
const stillFree = async (p, bounds) =>
  requireValue(!(await p.busy(bounds)).length, 'That time is unavailable. Choose another time.', 409);
const find = (state, id) => state.rows.find((r) => r.id === id);
export async function submit(env, p, data) {
  const { key, zone } = data;
  requireValue(uuid(key) && !data.website, 'Invalid submission.');
  const name = clean(data.name, 100, 'your name'),
    email = clean(data.email, 254, 'your email').toLowerCase();
  requireValue(
    /^[a-z0-9.!#$%&'*+/=?^_{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(
      email,
    ) && !email.includes('..'),
    'Check your email.',
  );
  const title = clean(data.title, 160, 'the title'),
    description = clean(data.description ?? '', 1800, 'the description', { optional: true, multiline: true });
  const { start, end } = interval(data, zone),
    now = Date.now();
  const days = Math.min(366, Number(env.YEARBOARD_DAYS || 365)),
    hours = Math.min(168, Number(env.YEARBOARD_HOURS || 48));
  requireValue(
    Date.parse(start) > now && Date.parse(end) <= now + days * DAY,
    'Choose a future time within ' + days + ' days.',
  );
  requireValue(
    Date.parse(end) - Date.parse(start) <= hours * 3600000,
    'Requests can span up to ' + hours + ' hours.',
  );
  const b = env.PORTFOLIO_DATA;
  const id = await digest(JSON.stringify({ key, email }));
  if (find(await read(b), id)) return;
  await stillFree(p, { start, end });
  await change(b, (state) => {
    if (find(state, id)) return;
    requireValue(
      state.rows.length < 500 &&
        state.rows.filter((r) => r.created > now - DAY).length < 60 &&
        state.rows.filter((r) => r.email === email && r.created > now - DAY).length < 5,
      'Request limit reached. Try again later.',
      429,
    );
    state.rows.push({
      id,
      name,
      email,
      title,
      description,
      start,
      end,
      zone,
      status: 'pending',
      created: now,
      updated: now,
      eventId: idOf(crypto.randomUUID()),
      ownerMail: notification(),
    });
  });
}
function eventFor(r) {
  return {
    summary: r.title,
    description: [r.description, 'Requested by ' + r.name + ' (' + r.email + ')']
      .filter(Boolean)
      .join('\n\n'),
    transparency: 'opaque',
    start: { dateTime: r.start, timeZone: r.zone },
    end: { dateTime: r.end, timeZone: r.zone },
    extendedProperties: { private: { yearboardCategory: 'other' } },
  };
}
// An interrupted insert holds its position in the queue. Only a retry of the same
// review may resolve it. Never decline an uncertain write or create a second ID.
export async function decide(env, p, id, action) {
  const b = env.PORTFOLIO_DATA,
    token = crypto.randomUUID(),
    now = Date.now();
  const req = await change(b, (s) => {
    const r = find(s, id);
    requireValue(r, 'Request not found.', 404);
    requireValue(!s.lease || s.lease.until <= now, 'A review is in progress. Try again shortly.', 409);
    if (r.status === 'accepted' || r.status === 'declined') {
      requireValue(r.status === (action === 'accept' ? 'accepted' : 'declined'), 'Already reviewed.', 409);
      return null;
    }
    if (r.status === 'review') {
      requireValue(action === 'acknowledge', 'Review the event in Google Calendar first.', 409);
      r.status = 'resolved';
      r.updated = now;
      return null;
    }
    if (action === 'decline') {
      requireValue(r.status !== 'checking', 'Check the previous save before declining.', 409);
      r.status = 'declined';
      r.updated = now;
      return null;
    }
    requireValue(action === 'accept');
    requireValue(
      !s.rows.some((x) => x.id !== id && x.status === 'checking'),
      'Finish checking the earlier save first.',
      409,
    );
    s.lease = { token, until: now + 120000 };
    r.status = 'checking';
    r.updated = now;
    return r;
  });
  if (!req) return;
  const bounds = { start: req.start, end: req.end };
  async function finish(status) {
    await change(b, (s) => {
      requireValue(s.lease?.token === token, 'Refresh to check the latest review.', 409);
      const r = find(s, id);
      r.status = status;
      r.updated = Date.now();
      s.lease = null;
      if (status === 'accepted') r.guestMail = notification();
    });
  }
  let status = 'checking';
  try {
    let event = await p.get(req.eventId);
    if (!event) {
      if (Date.parse(req.start) <= Date.now()) {
        status = 'conflict';
        throw new CalendarError(409, 'The requested time has passed.');
      }
      if ((await p.busy(bounds)).length) {
        status = 'conflict';
        throw new CalendarError(409, 'That time is now busy. The request is still pending.');
      }
      requireValue(Date.now() < now + 80000, 'Try the save again.', 409);
      event = await p.create(req.eventId, eventFor(req), req.id);
    }
    requireValue(
      event.id === req.eventId && event.extendedProperties?.private?.yearboardWrite === id,
      'Verify the Google event before retrying.',
      409,
    );
    const mismatch =
      Date.parse(event.start?.dateTime) !== Date.parse(req.start) ||
      Date.parse(event.end?.dateTime) !== Date.parse(req.end) ||
      event.transparency === 'transparent';
    if (mismatch || (await p.competing(bounds, event.id))) {
      status = 'review';
      throw new CalendarError(
        409,
        'Google saved an event but the time changed or overlaps another event. Review it in Google Calendar before confirming.',
      );
    }
    status = 'accepted';
  } finally {
    await finish(status);
  }
}

async function send(env, r, kind) {
  if (kind === 'ownerMail') {
    await env.PORTFOLIO_EMAIL.send({
      from: { email: 'contact@zanegiordano.com', name: 'Yearboard' },
      to: env.PORTFOLIO_OWNER_EMAIL,
      subject: 'New event request',
      text: 'You have a new request to review at https://zanegiordano.com/calendar. No time has been reserved.',
    });
  } else {
    const when = [r.start, r.end].map((t) => wall(t, r.zone).slice(0, 16).replace('T', ' ')).join(' – ');
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: 'Bearer ' + env.YEARBOARD_MAIL_KEY,
        'Idempotency-Key': 'yearboard-' + r.id,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Yearboard <contact@zanegiordano.com>',
        to: [r.email],
        subject: 'Your time with Zane is confirmed',
        text: 'Zane accepted your request.\n\n' + r.title + '\n' + when + ' · ' + r.zone,
      }),
    });
    if (!response.ok) throw Error();
  }
}
// Durable notification claims. Cloudflare's fixed-inbox binding has no provider
// idempotency key. Never automatically replay a delivery with an interrupted claim.
export async function maintain(env) {
  const b = env.PORTFOLIO_DATA;
  if (!b || !env.YEARBOARD_GOOGLE) return;
  const state = await read(b),
    now = Date.now();
  const keep = (r) => r.status === 'checking' || r.status === 'review' || r.updated > now - 90 * DAY;
  if (state.rows.some((r) => !keep(r)))
    await change(b, (s) => {
      s.rows = s.rows.filter(keep);
    });
  let remaining = 8;
  const ready = (m) => m && !m.sent && !m.claim && m.next <= now && m.attempts < 6;
  for (const row of state.rows.filter(keep))
    for (const kind of ['ownerMail', 'guestMail']) {
      if (!ready(row[kind]) || !(kind === 'ownerMail' ? env.PORTFOLIO_EMAIL : env.YEARBOARD_MAIL_KEY))
        continue;
      if (!remaining--) return;
      const claim = crypto.randomUUID();
      const claimed = await change(b, (s) => {
        const mail = find(s, row.id)?.[kind];
        if (!ready(mail)) return false;
        mail.claim = claim;
        mail.attempts++;
        return true;
      });
      if (!claimed) continue;
      let sent = false;
      try {
        await send(env, row, kind);
        sent = true;
      } catch {
        console.warn('Yearboard notification pending retry.');
      }
      await change(b, (s) => {
        const mail = find(s, row.id)?.[kind];
        if (mail?.claim !== claim) return;
        delete mail.claim;
        if (sent) mail.sent = Date.now();
        else mail.next = Date.now() + Math.min(4, 2 ** (mail.attempts - 1)) * 3600000;
      });
    }
}
