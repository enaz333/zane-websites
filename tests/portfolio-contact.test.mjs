import assert from 'node:assert/strict';
import test from 'node:test';
import personal from '../workers/personal.mjs';

const origin = 'https://zanegiordano.com';
const visitor = {name: 'Example Visitor', email: 'visitor+portfolio@example.org', message: 'Hello Zane!\nA question about your work.'};
const headers = {Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.5'};
function submit(env, data = visitor, init = {}) {
  return personal.fetch(new Request(origin + '/api/contact', {
    method: 'POST', headers, body: JSON.stringify(data), ...init,
  }), env);
}
function fixture() {
  const mail = [];
  const env = {
    CONTACT_LIMIT: {limit: async ({key}) => {
      assert.equal(key, headers['CF-Connecting-IP']);
      return {success: true};
    }},
    PORTFOLIO_EMAIL: {send: async message => {mail.push(message);}},
  };
  return {mail, env};
}

test('contact sends a plain-text notification to the owner and replies to the visitor', async () => {
  const {env, mail} = fixture();
  const res = await submit(env, {...visitor, to: 'ignored@example.org', from: visitor.email});
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {status: 'sent'});
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(mail, [{
    from: {email: 'contact@zanegiordano.com', name: 'Zane Giordano’s portfolio'},
    to: 'zanegiordano@gmail.com', replyTo: visitor.email,
    subject: 'Portfolio message from Example Visitor',
    text: 'Name: Example Visitor\nEmail: visitor+portfolio@example.org\n\n' + visitor.message,
  }]);
});

test('invalid, oversized and cross-origin contact requests never reach the mail binding', async () => {
  const {env, mail} = fixture();
  for (const data of [null, {...visitor, name: '  '}, {...visitor, email: 'invalid'},
    {...visitor, name: 'First\nSecond'}, {...visitor, message: 'x'.repeat(2001)}]) {
    assert.equal((await submit(env, data)).status, 422);
  }
  assert.equal((await submit(env, visitor, {body: 'x'.repeat(18000)})).status, 413);
  assert.equal((await submit(env, visitor, {body: '{'})).status, 400);
  assert.equal((await submit(env, visitor, {headers: {...headers, Origin: 'https://example.org'}})).status, 403);
  assert.equal((await submit(env, visitor, {headers: {...headers, 'Content-Type': 'text/plain'}})).status, 415);
  const probe = await personal.fetch(new Request(origin + '/api/contact'), env);
  assert.equal(probe.status, 405);
  assert.equal(probe.headers.get('Allow'), 'POST');
  assert.deepEqual(mail, []);
});

test('staging, rate limits and provider failures cannot report a successful send', async () => {
  const {env, mail} = fixture();
  assert.equal((await submit({})).status, 503);
  assert.equal((await submit({...env, CONTACT_LIMIT: undefined})).status, 503);
  const limited = await submit({...env, CONTACT_LIMIT: {limit: async () => ({success: false})}});
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('Retry-After'), '60');
  assert.deepEqual(mail, []);
  env.PORTFOLIO_EMAIL.send = async () => {throw Error('Private provider details');};
  const failed = await submit(env);
  assert.equal(failed.status, 503);
  assert.deepEqual(await failed.json(), {status: 'unavailable'});
});
