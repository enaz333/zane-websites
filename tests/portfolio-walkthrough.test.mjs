import test from 'node:test';
import assert from 'node:assert/strict';
import {stat} from 'node:fs/promises';
import {build} from 'esbuild';
import {Miniflare, convertV4MiniflareOptions} from 'miniflare';

test('only the project walkthrough recovers seeking when Assets ignores Range', async t => {
  // Reproduce the full 200 response from Static Assets, even on a partial GET.
  const bundle = await build({
    stdin: {resolveDir: process.cwd(), contents: `
      import personal from './workers/personal.mjs';
      const ASSETS = {fetch(req) {
        const headers = {'Content-Type':'video/mp4', 'Content-Length':'200000', ETag:'"v1"'};
        if (new URL(req.url).searchParams.has('no-size')) delete headers['Content-Length'];
        const body = req.method === 'HEAD' ? null : Uint8Array.from({length:200000}, (_,i) => i % 251);
        return new Response(body, {headers});
      }};
      export default {fetch: request => personal.fetch(request, {ASSETS})};
    `},
    bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2022',
  });
  const runtime = new Miniflare(convertV4MiniflareOptions({workers: [{
    name: 'walkthrough', compatibilityDate: '2026-11-12', modules: true, script: bundle.outputFiles[0].text,
  }]}));
  t.after(() => runtime.dispose());
  const video = 'https://zanegiordano.com/agentic-studio/assets/web/walkthrough.mp4?v=1';
  const read = (range, headers = {}) => runtime.dispatchFetch(video, {headers: {Range: range, ...headers}});
  const bytes = Uint8Array.from({length: 200000}, (_, i) => i % 251);
  for (const [range, start, end] of [
    ['bytes=0-', 0, 199999], ['bytes=0-1', 0, 1], ['bytes=65530-131077', 65530, 131077],
    ['bytes=175000-', 175000, 199999], ['bytes=-50', 199950, 199999], ['bytes=199999-205000', 199999, 199999],
  ]) {
    const r = await read(range);
    assert.equal(r.status, 206);
    assert.equal(r.headers.get('Accept-Ranges'), 'bytes');
    assert.equal(r.headers.get('Content-Range'), `bytes ${start}-${end}/200000`);
    assert.equal(Number(r.headers.get('Content-Length')), end - start + 1);
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()), bytes.slice(start, end + 1));
  }
  // The real Assets binding can omit the size entirely. Verify the generated
  // size against the actual derivative, including a two-byte playback probe.
  const film = new URL('../sites/personal/src/portfolio/projects/agentic-studio/assets/web/walkthrough.mp4', import.meta.url);
  const probe = await runtime.dispatchFetch(video + '&no-size', {headers: {Range: 'bytes=0-1'}});
  assert.equal(probe.status, 206);
  assert.equal(probe.headers.get('Content-Range'), 'bytes 0-1/' + (await stat(film)).size);
  assert.deepEqual(new Uint8Array(await probe.arrayBuffer()), bytes.slice(0, 2));

  const invalid = await read('bytes=200000-');
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get('Content-Range'), 'bytes */200000');
  const head = await runtime.dispatchFetch(video, {method: 'HEAD'});
  assert.equal(head.headers.get('Accept-Ranges'), 'bytes');
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  for (const full of [
    await runtime.dispatchFetch(video),
    await read('bytes=0-1', {'If-Range': '"old"'}),
    await runtime.dispatchFetch('https://zanegiordano.com/other.mp4', {headers: {Range: 'bytes=0-1'}}),
  ]) {
    assert.equal(full.status, 200);
    assert.deepEqual(new Uint8Array(await full.arrayBuffer()), bytes);
  }
});
