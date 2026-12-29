import { configure, settings } from './portfolio-calendar-tags.mjs';
import { createAccessVerifier } from './studio-auth.mjs';
import { readJSON } from './portfolio-request.mjs';
import { DAY, range, requireValue, CalendarError } from './portfolio-calendar-model.mjs';
import {
  ORIGIN,
  providerFor,
  random,
  beginConsent,
  recordConsent,
  completeConsent,
  disconnect,
} from './portfolio-calendar-google.mjs';
import { submit, decide, reviewList, maintain } from './portfolio-calendar-requests.mjs';

export { maintain };
const sortLog = 'yearboard/v1/last-sort';
export async function sortCalendar(env) {
  if (!env.YEARBOARD_GOOGLE || !env.PORTFOLIO_DATA) return;
  const config = await settings(env.PORTFOLIO_DATA);
  if (!config.since || !(await env.PORTFOLIO_DATA.head('yearboard/v1/google'))) return;
  let success = false;
  try {
    await (await providerFor(env, config)).processIncoming();
    success = true;
  } finally {
    await env.PORTFOLIO_DATA.put(sortLog, JSON.stringify({ at: Date.now(), success }));
  }
}
const verify = createAccessVerifier(fetch, () => {}, ORIGIN);
const studioPath = '/studio/yearboard';
const calendarPath = '/calendar/owner';
const flowCookie = '__Host-yearboard-consent',
  hintCookie = '__Host-yearboard';
const cookie = (name, value, seconds) =>
  name + '=' + value + '; Max-Age=' + seconds + '; Path=/; Secure; HttpOnly; SameSite=Lax';
function value(request, name) {
  return request.headers
    .get('Cookie')
    ?.split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith(name + '='))
    ?.slice(name.length + 1);
}
const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
const json = (body, status = 200, extra = {}) =>
  Response.json(body, { status, headers: { ...headers, ...extra } });
const redirect = (Location, extra = {}) =>
  new Response(null, { status: 303, headers: { ...headers, Location, ...extra } });
async function page(env, owner) {
  const url = ORIGIN + '/__studio/calendar-' + (owner ? 'owner' : 'guest') + '.html';
  const asset = await env.ASSETS.fetch(new Request(url));
  requireValue(asset.ok, 'Yearboard is unavailable.', 503);
  const nonce = random();
  return new Response((await asset.text()).replace('YEARBOARD_NONCE', nonce), {
    headers: {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy':
        "default-src 'none'; script-src 'nonce-" +
        nonce +
        "'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      ...(owner ? { 'Set-Cookie': cookie(hintCookie, '1', 365 * 86400) } : {}),
    },
  });
}
async function input(request) {
  requireValue(request.method === 'POST', 'Method not allowed.', 405);
  requireValue(
    request.headers.get('Origin') === ORIGIN && request.headers.get('X-Yearboard') === '1',
    'Invalid origin.',
    403,
  );
  requireValue(request.headers.get('Content-Type')?.split(';')[0] === 'application/json', 'Send JSON.', 415);
  try {
    const body = await readJSON(request, 65536);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {}
  throw new CalendarError(400, 'Invalid request.');
}
async function limit(env, request, submit) {
  const service = submit ? env.CONTACT_LIMIT : env.CALENDAR_LIMIT;
  requireValue(service, 'Unavailable.', 503);
  const key = 'yearboard:' + (request.headers.get('CF-Connecting-IP') || 'unknown');
  requireValue((await service.limit({ key })).success, 'Please wait a minute and try again.', 429);
}
function mail(env, ctx) {
  if (ctx?.waitUntil) ctx.waitUntil(maintain(env).catch(() => console.warn('Yearboard outbox unavailable.')));
}
export function calendarHandler(authenticate = verify, provider = providerFor) {
  return async (request, env, ctx) => {
    const url = new URL(request.url),
      path = url.pathname,
      get = request.method === 'GET';
    // Only switch entry points after the dedicated Access app has been provisioned.
    // Never validate a calendar session as a Studio publishing session or vice versa.
    const separate = env.YEARBOARD_ACCESS_AUD !== undefined;
    const ownerPath = separate ? calendarPath : studioPath;
    const privatePath = path === ownerPath || path.startsWith(ownerPath + '/');
    const authEnv = {
      ACCESS_TEAM_ORIGIN: env.PORTFOLIO_ACCESS_TEAM_ORIGIN,
      ACCESS_AUD: separate ? env.YEARBOARD_ACCESS_AUD : env.PORTFOLIO_ACCESS_AUD,
      STUDIO_OWNER_EMAIL: env.PORTFOLIO_OWNER_EMAIL,
      STUDIO_ORIGIN: ORIGIN,
    };
    const binding = value(request, flowCookie);
    try {
      requireValue(url.origin === ORIGIN, 'Not found.', 404);
      if (separate && get && (path === studioPath || path === studioPath + '/')) return redirect(ownerPath);
      if (privatePath) {
        // Access enforces active session policy at the edge. Re-check signature and owner on every request.
        const owner = env.PORTFOLIO_STUDIO_ENABLED === 'true' && (await authenticate(request, authEnv));
        requireValue(owner, 'Sign in to the calendar again.', 403);
        const action = path.slice(ownerPath.length + 1);
        if (!action && get) return await page(env, true);
        if (action === 'finish' && get) {
          let result = 'connected';
          try {
            await completeConsent(env, binding, owner);
          } catch (e) {
            result = e instanceof CalendarError && e.status === 403 ? 'wrong-account' : 'retry';
          }
          return redirect(ownerPath + '?google=' + result, { 'Set-Cookie': cookie(flowCookie, '', 0) });
        }
        if (action === 'events' && get) {
          const bounds = range(Number(url.searchParams.get('year')));
          const requests = await reviewList(env.PORTFOLIO_DATA);
          try {
            const config = await settings(env.PORTFOLIO_DATA);
            const p = await provider(env, config);
            const [events, recent, lastSort] = await Promise.all([
              p.list(bounds),
              p.recent().catch(() => null),
              env.PORTFOLIO_DATA.get(sortLog)
                .then((o) => o?.json())
                .catch(() => null),
            ]);
            return json({
              config,
              recent,
              lastSort,
              events,
              requests,
              notifications: !!env.YEARBOARD_MAIL_KEY,
            });
          } catch (e) {
            if (e.status === 424) return json({ disconnected: true, requests });
            throw e;
          }
        }
        const data = await input(request);
        if (action === 'rules') {
          await configure(env.PORTFOLIO_DATA, data);
          return json({ ok: true });
        }
        if (action === 'connect') {
          const flow = await beginConsent(env, owner);
          return json({ url: flow.url }, 200, { 'Set-Cookie': cookie(flowCookie, flow.binding, 600) });
        }
        if (action === 'disconnect') {
          await disconnect(env);
          return json({ ok: true });
        }
        if (action === 'logout') return json({ ok: true }, 200, { 'Set-Cookie': cookie(hintCookie, '', 0) });
        if (['accept', 'decline', 'acknowledge'].includes(action)) {
          await decide(env, action === 'accept' ? await provider(env) : null, data.id, action);
          mail(env, ctx);
          return json({ ok: true });
        }
        if (['create', 'edit', 'delete', 'quick'].includes(action)) {
          await (await provider(env)).mutate(action, data);
          return json({ ok: true });
        }
        return json({ error: 'Unknown operation.' }, 404);
      }
      if (get && ['/calendar', '/calendar/'].includes(path)) {
        // A hint is only a navigation preference. It never authorizes a page, a read or a write.
        if (!url.searchParams.has('guest') && env.PORTFOLIO_STUDIO_ENABLED === 'true') {
          if (value(request, hintCookie) === '1') return redirect(ownerPath);
          const token = value(request, 'CF_Authorization');
          if (
            token &&
            token.length <= 8192 &&
            (await authenticate(
              new Request(ORIGIN, { headers: { 'Cf-Access-Jwt-Assertion': token } }),
              authEnv,
            ))
          )
            return redirect(ownerPath);
        }
        return await page(env, false);
      }
      if (get && path === '/calendar/login') return redirect(ownerPath);
      if (get && path === '/calendar/oauth/callback') {
        try {
          await recordConsent(env, binding, url.searchParams);
        } catch {
          return redirect(ownerPath + '?google=retry', { 'Set-Cookie': cookie(flowCookie, '', 0) });
        }
        return redirect(ownerPath + '/finish');
      }
      if (path === '/calendar/availability' && get) {
        await limit(env, request, false);
        const bounds = range(Number(url.searchParams.get('year')));
        const now = Date.now(),
          days = Math.min(366, Number(env.YEARBOARD_DAYS || 365));
        const start = new Date(Math.max(Date.parse(bounds.start), now)).toISOString();
        const end = new Date(Math.min(Date.parse(bounds.end), now + days * DAY)).toISOString();
        if (start >= end) return json({ busy: [], outside: true });
        const p = await provider(env);
        const busy = await p.busy({ start, end });
        // Explicit allowlist even though the provider already returns free/busy only.
        return json({ busy: busy.map(({ start, end }) => ({ start, end })) });
      }
      if (path === '/calendar/request') {
        const data = await input(request);
        await limit(env, request, true);
        await submit(env, await provider(env), data);
        mail(env, ctx);
        return json({ pending: true }, 202);
      }
      return json({ error: 'Not found.' }, 404);
    } catch (e) {
      const status = e instanceof CalendarError ? e.status : 503;
      const detail = privatePath || [400, 409, 422, 429].includes(status);
      if (status === 503 || status === 429) console.warn('Yearboard unavailable', status);
      return json(
        {
          error:
            detail && e instanceof CalendarError
              ? e.message
              : 'Availability is temporarily unavailable. Please try again later.',
        },
        !privatePath && status === 424 ? 503 : status,
        status === 429 ? { 'Retry-After': '60' } : {},
      );
    }
  };
}
export default calendarHandler();
