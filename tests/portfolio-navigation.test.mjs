import test from 'node:test';
import assert from 'node:assert/strict';
import {editorSource} from './portfolio-editor.fixture.mjs';
import {model} from '../sites/personal/src/portfolio/lib/model.mjs';
import {renderer, renderWebsite} from '../sites/personal/src/portfolio/lib/render.mjs';

function links(html) {
  const list = html.match(/<ul class="project-links">([\s\S]*?)<\/ul>/)?.[1] ?? '';
  return [...list.matchAll(/<a href="([^"]+)">/g)].map(match => match[1]);
}

test('project links follow the visible shelves on every page, even with unsaved Studio ordering', async () => {
  const source = await editorSource(), m = model(source);
  const [first, second, third, fourth] = m.projects;
  m.site.projectOrder.reverse(); // Studio moves slugs independently of the project array.
  first.hidden = true;
  second.status = 'draft';
  third.status = 'archived';
  fourth.title = 'A & B <test> $&';
  const pages = renderWebsite(source, m), home = pages['index.html'];
  const order = [...home.matchAll(/<div class="project-shelf" data-project="([^"]+)"/g)].map(m => m[1]);
  assert.equal(order.at(-1), fourth.slug);
  assert(![first, second, third].some(p => order.includes(p.slug)));
  assert.deepEqual(links(home), order.map(slug => '#' + slug));
  assert.match(home, /class="name-contact"[^>]*>Contact<\/button>\s*<details class="project-picker"><summary>Projects<\/summary>/);
  assert.match(home, /Copy link to A &amp; B &lt;test&gt; \$&amp;/);
  for (const slug of order) {
    assert.deepEqual(links(pages[slug + '/index.html']), order.map(slug => '/#' + slug));
  }
  const studio = renderer(source, {studio:true});
  const preview = () => links(studio.home(m, {includeDrafts:true}));
  const publicLink = slug => 'https://zanegiordano.com/#' + slug;
  assert.deepEqual(preview(), order.map(publicLink));
  first.hidden = false;
  assert.deepEqual(preview(), [...order, first.slug].map(publicLink));
  m.projects = m.projects.filter(p => p !== fourth);
  m.site.projectOrder = m.site.projectOrder.filter(slug => slug !== fourth.slug);
  assert(!preview().includes(publicLink(fourth.slug)));
  for (const project of m.projects) project.hidden = true;
  assert.doesNotMatch(renderWebsite(source, m)['index.html'], /class="project-picker"/);
});

test('the pinned name follows title roundness on home, project and Studio pages', async () => {
  const source = await editorSource(), m = model(source);
  const preview = renderer(source, {studio:true});
  const rule = n => `.name-banner .name-line{font-family:Allo,Arial,sans-serif!important;font-variation-settings:"ROND" ${n}!important}`;
  m.site.typography = {...m.site.typography, mode:'allo', roundness:0};
  for(const html of Object.values(renderWebsite(source,m)))assert.ok(html.includes(rule(0)));
  m.site.typography.roundness=39;
  assert.ok(preview.home(m).includes(rule(39)));
  for(const mode of ['original','body']){
    m.site.typography.mode=mode;
    assert.ok(!preview.home(m).includes(rule(39)));
  }
});
