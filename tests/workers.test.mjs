import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import club from '../workers/club.mjs';
import personal from '../workers/personal.mjs';
import { validSlug } from '../sites/personal/src/portfolio/lib/model.mjs';
import prefixedSite from '../workers/prefixed-site.mjs';

const config = site => JSON.parse(readFileSync(new URL(`../sites/${site}/wrangler.json`, import.meta.url)));
const request = (path, method = 'GET') => new Request('https://local.test' + path, { method });

const mockAssets = paths => ({
  fetch(req) {
    const url = new URL(req.url);
    const exists = paths.includes(url.pathname);
    return new Response(req.method === 'HEAD' ? null : url.pathname + url.search, {
      status: exists ? 200 : 404,
    });
  },
});

test('Public HTTP routes upgrade before assets or service bindings and keep encoded queries', async () => {
  const cases = [
    [personal, 'zanegiordano.com', '/PhotoNotes', {}],
    [club, 'coolstrangersclub.com', '/photo-notes/', {}],
    [prefixedSite, 'acl.zanegiordano.com', '/acl/', { SITE_PREFIX: '/acl' }],
    [prefixedSite, 'coachella.zanegiordano.com', '/coachella/', { SITE_PREFIX: '/coachella' }],
  ];
  const query = '?card=a%2Bb&tag=one&tag=two';
  for (const [worker, host, path, env] of cases) {
    for (const method of ['GET', 'HEAD']) {
      const response = await worker.fetch(new Request(`http://${host}${path}${query}`, { method }), env);
      assert.equal(response.status, 301);
      assert.equal(response.headers.get('Location'), `https://${host}${path}${query}`);
    }
  }
  const www = await club.fetch(new Request('http://www.coolstrangersclub.com/photo-notes/' + query), {});
  assert.equal(www.status, 301);
  assert.equal(www.headers.get('Location'), 'https://coolstrangersclub.com/photo-notes/' + query);
  for (const [worker, env] of [[personal, {}], [club, {}], [prefixedSite, { SITE_PREFIX: '/acl' }]]) {
    const response = await worker.fetch(new Request('http://127.0.0.1:8787/preview.txt'), {
      ...env, ASSETS: mockAssets(['/preview.txt']),
    });
    assert.equal(response.status, 200);
  }
});

test('Club aliases take precedence, preserve queries and leave BuildFest local', async () => {
  const env = { ...config('club').vars, ASSETS: mockAssets([
    '/index.html', '/redesign.html', '/buildfest/index.html', '/buildfest/gallery.html',
  ]) };
  for (const base of ['/PhotoNotes', '/photonotes', '/photo-notes']) {
    for (const suffix of ['', '/', '/index.html']) {
      const res = await club.fetch(request(base + suffix + '?card=1'), env);
      assert.equal(res.status, 302);
      assert.equal(res.headers.get('location'), env.PERSONAL_ORIGIN + '/PhotoNotes?card=1');
    }
  }
  for (const [prefix, origin] of [['/acl', env.ACL_ORIGIN], ['/coachella', env.COACHELLA_ORIGIN]]) {
    for (const suffix of ['', '/', '/donate/gaza/', '/sample-exportify/Exportify_Test.zip']) {
      const res = await club.fetch(request(prefix + suffix + '?source=archive'), env);
      assert.equal(res.status, 302);
      assert.equal(res.headers.get('location'), origin + prefix + (suffix || '/') + '?source=archive');
    }
  }
  const buildFest = await club.fetch(request('/BuildFest?x=1'), env);
  assert.equal(buildFest.status, 301);
  assert.equal(buildFest.headers.get('location'), 'https://local.test/buildfest/?x=1');
  for (const path of ['/', '/redesign.html', '/buildfest/', '/buildfest/gallery.html']) {
    assert.equal((await club.fetch(request(path), env)).status, 200);
  }
  assert.equal((await club.fetch(request('/acl-other'), env)).status, 404);
});

test('Personal serves QR routes through the binding on the original URL', async () => {
  const env = {
    ASSETS: mockAssets(['/index.html', '/thanks/index.html']),
    PHOTO_NOTES: { fetch: req => prefixedSite.fetch(req, {
      ...config('photo-notes').vars,
      ASSETS: mockAssets(['/PhotoNotes/index.html', '/PhotoNotes/test.txt']),
    }) },
  };
  for (const suffix of ['', '/', '/index.html']) {
    const res = await personal.fetch(request('/PhotoNotes' + suffix + '?card=1'), env);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), '/PhotoNotes/index.html?card=1');
  }
  const alias = await personal.fetch(request('/photo-notes/index.html?card=1'), env);
  assert.equal(alias.status, 302);
  assert.equal(alias.headers.get('location'), 'https://local.test/PhotoNotes?card=1');
  assert.equal((await personal.fetch(request('/PhotoNotes/test.txt', 'HEAD'), env)).status, 200);
  assert.equal((await personal.fetch(request('/PhotoNotes/missing'), env)).status, 404);
  assert.equal((await personal.fetch(request('/PhotoNotes', 'POST'), env)).status, 405);
  assert.equal((await personal.fetch(request('/thanks/'), env)).status, 200);
  assert.equal((await personal.fetch(request('/thanks/', 'POST'), env)).status, 503);
  assert.equal((await personal.fetch(request('/missing'), env)).status, 404);
});

test('Standalone roots redirect and prefixed HTML retains explicit file URLs', async () => {
  for (const site of ['acl', 'coachella', 'photo-notes']) {
    const vars = config(site).vars;
    const entry = vars.SITE_PREFIX + '/index.html';
    const env = { ...vars, ASSETS: mockAssets([entry]) };
    const root = await prefixedSite.fetch(request('/?x=1'), env);
    assert.equal(root.status, 302);
    assert.equal(root.headers.get('location'), 'https://local.test' + vars.SITE_PREFIX + '/?x=1');
    assert.equal((await prefixedSite.fetch(request(entry), env)).status, 200);
    assert.equal((await prefixedSite.fetch(request(vars.SITE_PREFIX + '/'), env)).status, 200);
  }
});

test('Portfolio short link redirects only exact reads to the same homepage and keeps encoded queries', async () => {
  assert.equal(validSlug('portfolio'), false);
  const query = '?tag=a%2Bb&tag=two&next=https%3A%2F%2Fexample.org';
  for (const method of ['GET', 'HEAD']) {
    for (const path of ['/portfolio', '/portfolio/']) {
      const response = await personal.fetch(request(path + query, method), {});
      assert.equal(response.status, 302);
      assert.equal(response.headers.get('location'), 'https://local.test/' + query + '#via=portfolio');
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('set-cookie'), null);
    }
  }
  const env = { ASSETS: mockAssets([]) };
  for (const path of ['/portfolio/other', '/portfolio//', '/portfolios', '/PORTFOLIO', '/mit', '/mit/']) {
    assert.equal((await personal.fetch(request(path), env)).status, 404);
  }
  assert.equal((await personal.fetch(request('/portfolio', 'POST'), env)).status, 404);
});

test('Personal redirects exact registered short URLs and preserves the query', async () => {
  const env = { ASSETS: mockAssets([]) };
  for (const slug of ['acl', 'coachella']) {
    for (const slash of ['', '/']) {
      const response = await personal.fetch(request(`/${slug}${slash}?q=a%2Bb&tag=one&tag=two`), env);
      assert.equal(response.status, 302);
      assert.equal(response.headers.get('Location'),
                   `https://${slug}.zanegiordano.com/${slug}/?q=a%2Bb&tag=one&tag=two`);
    }
  }
  for (const path of ['/unknown', '/acl/extra', '/ACL', '/acl//', '/api', '/BuildFest', '/studio', '/admin', '/admin/']) {
    assert.equal((await personal.fetch(request(path), env)).status, 404);
  }
  const staged = await personal.fetch(request('/acl'), {
    ...env, STAGING_PROJECT_ORIGINS: { acl: 'https://staged-acl.example' },
  });
  assert.equal(staged.headers.get('Location'), 'https://staged-acl.example/acl/');
});

test('Club preserves mixed-case Photo Notes, deep links, gallery and www canonicalization', async () => {
  const env = { ...config('club').vars, ASSETS: mockAssets(['/buildfest/gallery.html']) };
  for (const prefix of ['PhotoNotes', 'photonotes', 'photo-notes', 'PHOTO-NOTES']) {
    for (const [suffix, expected] of [['', ''], ['/', ''], ['/INDEX.HTML', ''], ['/Album/Entry', '/Album/Entry']]) {
      const response = await club.fetch(request(`/${prefix}${suffix}?card=a%2Bb`), env);
      assert.equal(response.status, 302);
      assert.equal(response.headers.get('Location'), `${env.PERSONAL_ORIGIN}/PhotoNotes${expected}?card=a%2Bb`);
    }
  }
  const gallery = await club.fetch(request('/buildfest/gallery'), env);
  assert.equal(gallery.status, 200);
  assert.equal(await gallery.text(), '/buildfest/gallery.html');
  const www = await club.fetch(new Request('https://www.coolstrangersclub.com/PHOTO-NOTES/?card=1'), env);
  assert.equal(www.status, 301);
  assert.equal(www.headers.get('Location'), 'https://coolstrangersclub.com/PHOTO-NOTES/?card=1');
  assert.equal((await club.fetch(request('/photo-notes-unrelated'), env)).status, 404);
});

test('Personal gives an existing local directory a short URL and keeps unknown paths local', async () => {
  const env = { ASSETS: { fetch(request) {
    const url = new URL(request.url);
    const found = url.pathname === '/new-page/index.html';
    return new Response(request.method === 'HEAD' ? null : 'page', { status: found ? 200 : 404 });
  } } };
  const short = await personal.fetch(new Request('https://zanegiordano.com/new-page?q=a%2Bb'), env);
  assert.equal(short.status, 302);
  assert.equal(short.headers.get('Location'), 'https://zanegiordano.com/new-page/?q=a%2Bb');
  assert.equal((await personal.fetch(new Request('https://zanegiordano.com/new-page/'), env)).status, 200);
  assert.equal((await personal.fetch(new Request('https://zanegiordano.com/unknown-page'), env)).status, 404);
});
