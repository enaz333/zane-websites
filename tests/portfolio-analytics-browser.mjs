// Build first. All sites, including production-looking URLs, are served offline.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {root} from '../scripts/build_portfolio.mjs';
import personal from '../workers/personal.mjs';
import {editorSource} from './portfolio-editor.fixture.mjs';
import {model} from '../sites/personal/src/portfolio/lib/model.mjs';
import {renderWebsite} from '../sites/personal/src/portfolio/lib/render.mjs';

const {chromium} = await import(process.env.PORTFOLIO_BROWSER_MODULE);
const browser = await chromium.launch({executablePath: process.env.PORTFOLIO_CHROME});
const origin = 'https://zanegiordano.com';
const directory = resolve(root, 'sites/personal/public');
const script = process.env.PORTFOLIO_UMAMI_FIXTURE
  ? await readFile(process.env.PORTFOLIO_UMAMI_FIXTURE, 'utf8')
  : `const website = document.currentScript.dataset.websiteId;
     window.umami = {track: fn => fetch('https://gateway.umami.is/api/send', {
       method:'POST', body:JSON.stringify({type:'event',payload:fn({website,url:location.href,referrer:document.referrer})})
     })};`;

// Offline browser routing intercepts only the first URL of a redirect chain.
// Use the Worker's actual Location as the browser's landing URL.
async function portfolioLinkDestination(path) {
  const response = await personal.fetch(new Request(origin + path), {});
  assert.equal(response.status, 302);
  return response.headers.get('location');
}

async function fixture(width, blocked = false, home) {
  const page = await browser.newPage({offline:true, serviceWorkers:'block', reducedMotion:'reduce',
    viewport:{width,height:900}});
  const events = [], errors = [], scripts = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.href === 'https://cloud.umami.is/script.js') {
      scripts.push(url.href);
      if (blocked) return route.abort();
      return route.fulfill({contentType:'text/javascript',body:script});
    }
    if (url.href === 'https://gateway.umami.is/api/send') {
      if (request.method() === 'POST') events.push(request.postDataJSON().payload);
      return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{}});
    }
    if (url.origin !== origin && url.origin !== 'https://stage.example') return route.abort();
    if (home && url.pathname === '/') return route.fulfill({contentType:'text/html',body:home});
    if (url.pathname === '/studio') return route.fulfill({path:directory+'/__studio/index.html'});
    if (url.pathname.startsWith('/studio/')) return route.abort();
    if (!['document','script','stylesheet'].includes(request.resourceType())) return route.abort();
    const file = resolve(directory, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
    assert(file.startsWith(directory + '/'));
    return route.fulfill({path:file,contentType:file.endsWith('.mjs') ? 'text/javascript' : undefined});
  });
  return {page, events, scripts, errors};
}

try {
  // Keep exercising the opt-in event independently of the owner's current settings.
  const source = await editorSource(), m = model(source);
  m.projects.find(p=>p.slug==='social-impact-buildfest').highlightsEnabled = true;
  const home = renderWebsite(source,m)['index.html'];
  for (const width of [390,1440]) {
    const {page, events, scripts, errors} = await fixture(width,false,home);
    await page.goto(origin + '/?private=omit#home', {referer:'https://example.org/private?q=omit'});
    await page.waitForFunction(() => window.umami);
    const id = 'social-impact-buildfest', shelf = page.locator('#'+id);
    const count = name => events.filter(e=>e.name===name && e.data?.project===id).length;
    await shelf.locator('portfolio-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    assert.equal(count('project-seen'),1);
    assert.equal(count('chapter-open'),0);
    await shelf.locator('.track').press('ArrowRight');
    await shelf.locator('.track').press('ArrowRight');
    await shelf.getByRole('button',{name:/What makes it cool/}).click();
    assert.equal(count('project-open'),0);
    await shelf.getByRole('button',{name:/Full project details/}).press('Enter');
    const chapter = shelf.locator('details[data-chapter-id="social-impact-buildfest-design"] > summary');
    await chapter.press('Enter');
    assert(await chapter.evaluate(el=>el.parentElement.open));
    await chapter.press('Enter');
    await page.locator('.name-contact').click();
    await page.locator('.contact-form textarea').fill('omit');
    await page.locator('.contact-close').click();
    await shelf.locator('[data-collapse-project]:visible').first().press('Enter');
    await page.waitForFunction(() => !document.querySelector('#social-impact-buildfest').classList.contains('is-closing'));
    await shelf.getByRole('button',{name:/Full project details/}).press('Space');
    await page.waitForTimeout(150);
    for (const name of ['project-seen','project-open','highlights-open','gallery-use','chapter-open']) {
      assert.equal(count(name),1,name);
    }
    assert.equal(events.find(e=>e.name==='chapter-open').data.chapter,'design');
    assert.equal(events.filter(e=>e.name==='contact-open').length,1);
    assert.equal(events.filter(e=>e.name==='portfolio-link-open').length,0);
    assert.equal(events.filter(e=>!e.name).length,1);
    assert(events.every(e=>e.website==='353a8fe9-edb6-48e6-a309-9cd66868e3de' && e.url==='/' && e.referrer==='https://example.org'));
    assert.doesNotMatch(JSON.stringify(events),/omit|\.jpg|\.webp|\.png/);
    assert.deepEqual(errors,[]);
    await page.goto(origin + '/cicadas/');
    await page.waitForFunction(() => window.umami);
    await page.locator('details[data-chapter-id="collection"] > summary').press('Enter');
    await page.waitForTimeout(150);
    const direct = events.filter(e=>e.url==='/cicadas/');
    assert.deepEqual(direct.map(e=>e.name), [undefined,'chapter-open']);
    assert.deepEqual(direct[1].data, {project:'cicadas',chapter:'collection'});
    assert.equal(scripts.length,2);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('Passed public interactions and direct visits at',width);
  }
  for (const width of [390,1440]) {
    const {page, events, errors} = await fixture(width);
    const query = width === 390 ? '?tag=a%2Bb&tag=omit' : '';
    const destination = await portfolioLinkDestination((width === 390 ? '/portfolio/' : '/portfolio') + query);
    await Promise.all([
      page.waitForRequest(request => request.method() === 'POST' &&
        request.postDataJSON()?.payload?.name === 'portfolio-link-open'),
      page.goto(destination)
    ]);
    assert.equal(page.url(),origin + '/' + query);
    assert(await page.locator('main.home').isVisible());
    await page.reload();
    await page.waitForFunction(() => window.umami);
    await page.waitForTimeout(150);
    assert.equal(events.filter(e=>e.name==='portfolio-link-open').length,1);
    assert.equal(events.filter(e=>!e.name).length,2);
    assert(events.every(e=>e.url==='/'));
    assert.doesNotMatch(JSON.stringify(events),/via=portfolio|omit/);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Passed portfolio redirects, single link events and clean reloads.');
  for (const width of [390,1440]) {
    const {page, events, errors} = await fixture(width);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {value:{
        writeText: async url => {window.copied = url;}
      }});
    });
    const project = width === 390 ? 'cicadas' : 'photography';
    const picker = page.locator('.project-picker');
    await page.goto(origin + (width === 390 ? '/?campaign=omit' : '/cicadas/'));
    await picker.locator('summary').click();
    const row = picker.locator('li').filter({has:page.locator(`a[href$="#${project}"]`)});
    await row.locator('a').hover();
    await row.locator('button').click();
    await row.locator('.copied').waitFor();
    const copied = await page.evaluate(() => window.copied);
    assert.equal(copied, origin + '/?via=project#' + project);
    const linkEvents = () => events.filter(e=>e.name==='project-link-open');
    assert.deepEqual(linkEvents(),[]);
    await Promise.all([
      page.waitForRequest(request => request.method() === 'POST' &&
        request.postDataJSON()?.payload?.name === 'project-link-open'),
      page.goto(copied)
    ]);
    assert.equal(page.url(),origin+'/#'+project);
    await page.locator('#'+project+':target').waitFor();
    await page.reload();
    await page.waitForFunction(() => window.umami);
    await page.waitForTimeout(150);
    assert.deepEqual(linkEvents().map(e=>({url:e.url,data:e.data})), [{url:'/',data:{project}}]);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Passed copied project links, project attribution and clean reloads.');
  for (const first of ['/#analytics-off','/studio']) {
    const {page, scripts, events} = await fixture(390);
    page.on('dialog', dialog=>dialog.accept());
    await page.goto(origin+first);
    await page.waitForFunction(()=>localStorage.getItem('umami.disabled')==='1');
    for (const url of [await portfolioLinkDestination('/portfolio'), origin+'/', origin+'/?via=project#cicadas', origin+'/photography/']) {
      await page.goto(url);
      await page.waitForFunction(()=>document.querySelector('.name-banner'));
      await page.waitForTimeout(100);
    }
    assert.deepEqual(scripts,[]);
    assert.deepEqual(events,[]);
    await page.close();
  }
  for (const preference of ['globalPrivacyControl','doNotTrack','unavailable']) {
    const {page, scripts, errors} = await fixture(390);
    await page.addInitScript(key => {
      if (key==='unavailable') Object.defineProperty(window,'localStorage',{get(){throw new Error('denied')}});
      else Object.defineProperty(navigator,key,{value:key==='doNotTrack'?'1':true});
    },preference);
    await page.goto(origin);
    await page.locator('#cicadas').getByRole('button',{name:/Full project details/}).press('Enter');
    assert.deepEqual(scripts,[]);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  {
    const {page, events, errors} = await fixture(1440);
    await page.addInitScript(()=>localStorage.setItem('zane.exploration.v1.settings',JSON.stringify({goal:2,reveal:2})));
    await page.goto(origin);
    await page.waitForFunction(()=>window.umami);
    await page.locator('#cicadas').getByRole('button',{name:/Full project details/}).press('Enter');
    await page.locator('#photography').getByRole('button',{name:/Full project details/}).press('Enter');
    await page.waitForTimeout(150);
    assert.equal(events.filter(e=>e.name==='invitation-unlocked').length,1);
    await page.reload();
    await page.waitForFunction(()=>window.umami);
    await page.waitForTimeout(150);
    assert.equal(events.filter(e=>e.name==='invitation-unlocked').length,1);
    await page.locator('.invitation-link').press('Enter');
    await page.waitForURL(origin+'/secret-page/');
    await page.locator('#invitation').waitFor();
    assert(await page.locator('#locked').isHidden());
    const before = events.length;
    page.on('dialog', dialog=>dialog.accept());
    await page.goto(origin+'/#analytics-off');
    await page.waitForFunction(()=>localStorage.getItem('umami.disabled')==='1');
    await page.locator('#cicadas').getByRole('button',{name:/Full project details/}).press('Enter');
    await page.waitForTimeout(150);
    assert.equal(events.length,before);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  const {page, scripts, events, errors} = await fixture(1440,true);
  for (const url of ['https://stage.example/', origin+'/?preview=studio', origin+'/secret-page/']) {
    await page.goto(url);
    await page.waitForTimeout(100);
    assert.deepEqual(scripts,[]);
  }
  await page.goto(await portfolioLinkDestination('/portfolio'));
  await page.locator('#cicadas').getByRole('button',{name:/Full project details/}).click();
  assert.equal(page.url(),origin+'/');
  assert.equal(scripts.length,1);
  assert(await page.locator('#cicadas.expanded').isVisible());
  assert.deepEqual(events,[]);
  assert.deepEqual(errors,[]);
  console.log('Passed owner exclusions, preview isolation and blocked tracker checks.');
} finally {
  await browser.close();
}
