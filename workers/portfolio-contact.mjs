import {readJSON} from './portfolio-request.mjs';

const sender = 'contact@zanegiordano.com';
const inbox = 'zanegiordano@gmail.com';
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

function result(status, code, headers) {
  return Response.json({status: code}, {
    status, headers: {'Cache-Control': 'no-store', ...headers},
  });
}

export async function contact(request, env) {
  if (request.method !== 'POST') return result(405, 'method', {Allow: 'POST'});
  if (request.headers.get('Origin') !== new URL(request.url).origin) return result(403, 'origin');
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return result(415, 'content-type');
  }
  if (!env.PORTFOLIO_EMAIL || !env.CONTACT_LIMIT) return result(503, 'unavailable');

  let data;
  try {
    data = await readJSON(request, 16 * 1024);
  } catch (error) {
    return result(error.status === 413 ? 413 : 400, 'invalid');
  }
  const {name, email, message} = data ?? {};
  if (typeof name !== 'string' || !name.trim() || name.length > 100 || /[\p{Cc}\u2028\u2029]/u.test(name)
    || typeof email !== 'string' || email.length > 254 || !emailPattern.test(email) || /\s/.test(email)
    || typeof message !== 'string' || !message.trim() || message.length > 2000 || message.includes('\u0000')) {
    return result(422, 'invalid');
  }

  try {
    const key = request.headers.get('CF-Connecting-IP') || 'unknown';
    const {success} = await env.CONTACT_LIMIT.limit({key});
    if (!success) return result(429, 'rate-limited', {'Retry-After': '60'});
    await env.PORTFOLIO_EMAIL.send({
      from: {email: sender, name: 'Zane Giordano’s portfolio'},
      to: inbox,
      replyTo: email,
      subject: `Portfolio message from ${name.trim()}`,
      text: `Name: ${name.trim()}\nEmail: ${email}\n\n${message.trim()}`,
    });
    return result(200, 'sent');
  } catch {
    // Provider errors can contain email addresses or message content.
    return result(503, 'unavailable');
  }
}
